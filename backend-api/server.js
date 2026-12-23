/**
 * @fileoverview Serveur API InstaClone (SAÉ 5.02) — base MariaDB PhotoVideo.
 *
 * Écoute sur le port 3001 ; Apache route /api/auth, /api/users, /api/posts
 * et /api/hashtags vers ce serveur (la messagerie garde le 3000).
 *
 * Endpoints Utilisateurs :
 *   GET  /api/auth/ping           Disponibilité (sans authentification)
 *   POST /api/auth/register        Inscription
 *   POST /api/auth/login           Connexion (pseudonyme ou email)
 *   GET  /api/users                Liste des pseudonymes (public)
 *   GET  /api/users/search?q=      Recherche d'utilisateurs (public)
 *   GET  /api/users/me             Profil complet + statistiques (auth)
 *   PUT  /api/users/me             Mise à jour du profil (auth)
 *   GET  /api/users/me/friends     Liste d'amis de l'utilisateur connecté (auth)
 *   GET  /api/users/:pseudonyme/friends  Liste d'amis d'un utilisateur (public)
 *
 * Endpoints Publications / Commentaires / Signalements :
 *   GET  /api/posts                Fil d'actualité (public, état like si auth)
 *   GET  /api/posts/trending       Publications populaires (public)
 *   GET  /api/posts/search?q=      Recherche de publications (public)
 *   GET  /api/posts/:id            Détail d'une publication (public)
 *   POST /api/posts                Création avec média — multipart (auth)
 *   POST /api/posts/:id/like       Like / dé-like (auth)
 *   POST /api/posts/:id/dislike    Dislike / dé-dislike (auth)
 *   POST /api/posts/:id/share      Partage — incrémente nombre_repost
 *   POST /api/posts/:id/republish  Repartage (table Repartager) (auth)
 *   POST /api/posts/:id/report     Signalement (table Signalement) (auth)
 *   POST /api/comments/:id/like    Like d'un commentaire (auth)
 *   POST /api/comments/:id/dislike Dislike d'un commentaire (auth)
 *   GET  /api/posts/:id/comments   Commentaires d'une publication (public)
 *   POST /api/posts/:id/comments   Ajout d'un commentaire (auth)
 *   GET  /api/hashtags             Hashtags avec compteurs (public)
 *   GET  /api/users/media/...      Fichiers médias servis en statique
 */

import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import {fileURLToPath} from 'url';
import config from './config.js';
import db from './db.js';
import adminRoutes from './admin-routes.js';
import {extensionSure, nomFichierUnique} from './upload-utils.js';
import {hashPassword, verifyPassword, signToken, verifyToken} from './auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({limit: '20mb'})); // photo_profil peut être un data URL

// Interface d'administration / modération (rôle vérifié par jeton).
app.use('/api/admin', adminRoutes);

const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir);
}

// ============================================================
//  MIDDLEWARES
// ============================================================

/**
 * Authentification obligatoire : rejette en 401 sans jeton valide.
 * @param {express.Request} req Requête Express.
 * @param {express.Response} res Réponse Express.
 * @param {Function} next Suite du traitement.
 */
function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const userId = verifyToken(token);
  if (!userId) {
    res.status(401).json({error: 'Non authentifié'});
    return;
  }
  req.userId = userId;
  next();
}

/**
 * Authentification optionnelle : renseigne req.userId si un jeton
 * valide est présent, sans bloquer la requête sinon.
 * @param {express.Request} req Requête Express.
 * @param {express.Response} res Réponse Express.
 * @param {Function} next Suite du traitement.
 */
function authOptional(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  req.userId = verifyToken(token) || null;
  next();
}

/**
 * Upload de médias (photos/vidéos) vers le dossier uploads/.
 */
const upload = multer({
  storage: multer.diskStorage({
    destination: uploadsDir,
    filename: (req, file, cb) => {
      // Le nom d'origine n'est jamais conservé : UUID v4 + extension validée.
      try {
        const categorie = /^video\//.test(file.mimetype) ? 'video' : 'image';
        cb(null, nomFichierUnique(file.originalname, file.mimetype, categorie));
      } catch (err) {
        cb(err);
      }
    },
  }),
  limits: {fileSize: 20 * 1024 * 1024},
  fileFilter: (req, file, cb) => {
    const estMedia = /^(image\/|video\/)/.test(file.mimetype);
    if (!estMedia) {
      cb(new Error('Type de fichier non autorisé'));
      return;
    }
    // Double contrôle : le MIME peut mentir, l'extension doit être autorisée.
    try {
      const categorie = /^video\//.test(file.mimetype) ? 'video' : 'image';
      extensionSure(file.originalname, file.mimetype, categorie);
      cb(null, true);
    } catch (err) {
      cb(err);
    }
  },
});

// ============================================================
//  HELPERS COMMUNS
// ============================================================

/**
 * Convertit une ligne Utilisateur au format attendu par le front-end.
 * @param {Object} row Ligne de la table Utilisateur.
 * @param {Object=} extras Champs additionnels (stats, posts).
 * @return {Object} Utilisateur au format front.
 */
function userToFront(row, extras = {}) {
  const name = [row.prenom, row.nom].filter(Boolean).join(' ').trim();
  return {
    id: row.id_utilisateur,
    username: row.pseudonyme,
    name: name || row.pseudonyme,
    avatar: row.photo_profil || null,
    bio: row.bio || '',
    gender: row.genre || '',
    showGender: Boolean(row.afficher_genre),
    role: row.role || 'user',
    ...extras,
  };
}

/**
 * Valeurs de genre acceptées en base (colonne Utilisateur.genre).
 * @const {Set<string>}
 */
const GENRES_AUTORISES = new Set(['male', 'female', 'other']);

/**
 * Limites de longueur des champs du profil (alignées sur le schéma).
 * @const {Object<string, number>}
 */
const LIMITES_PROFIL = {
  pseudonyme: 50,
  prenom: 50,
  nom: 50,
  bio: 500,
  avatar: 300000,
};

/**
 * Schémas d'URL acceptés pour la photo de profil.
 * On refuse tout le reste : une chaîne libre permettrait d'injecter des
 * attributs HTML (XSS stocké) dans les pages qui affichent l'avatar.
 * @const {RegExp}
 */
const AVATAR_URL_VALIDE = /^(https?:\/\/[^\s"'<>]+|data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+)$/i;

/**
 * Valide les champs du profil avant l'UPDATE.
 *
 * @param {Object} champs Champs reçus du client.
 * @param {Object} utilisateur Ligne actuelle (pour les valeurs par défaut).
 * @return {{erreur: ?string, valeurs: Object}} Message d'erreur éventuel et
 *     valeurs normalisées à écrire.
 */
function validerProfil(champs, utilisateur) {
  const erreurs = [];

  const pseudonyme = String(champs.pseudonyme || '').trim();
  if (!pseudonyme) {
    erreurs.push('Le pseudonyme est obligatoire');
  } else if (pseudonyme.length > LIMITES_PROFIL.pseudonyme) {
    erreurs.push('Le pseudonyme ne peut pas dépasser ' +
      LIMITES_PROFIL.pseudonyme + ' caractères');
  } else if (!/^[\p{L}\p{N}._-]+$/u.test(pseudonyme)) {
    erreurs.push('Le pseudonyme ne peut contenir que des lettres, chiffres, ' +
      'points, tirets et underscores');
  }

  const texte = (valeur, defaut, limite, libelle) => {
    if (valeur === undefined) return defaut;
    const propre = String(valeur).replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (propre.length > limite) {
      erreurs.push(libelle + ' ne peut pas dépasser ' + limite + ' caractères');
    }
    return propre;
  };

  const prenom = texte(champs.prenom, utilisateur.prenom, LIMITES_PROFIL.prenom, 'Le prénom');
  const nom = texte(champs.nom, utilisateur.nom, LIMITES_PROFIL.nom, 'Le nom');
  const bio = texte(champs.bio, utilisateur.bio || '', LIMITES_PROFIL.bio, 'La biographie');

  let photoProfil = utilisateur.photo_profil || null;
  if (champs.photoProfil !== undefined) {
    const brut = champs.photoProfil === null ? '' : String(champs.photoProfil).trim();
    if (brut === '') {
      photoProfil = null;
    } else if (brut.length > LIMITES_PROFIL.avatar) {
      erreurs.push('La photo de profil est trop volumineuse (200 Ko maximum)');
    } else if (!AVATAR_URL_VALIDE.test(brut)) {
      erreurs.push('La photo de profil doit être une URL http(s) ou une image importée');
    } else {
      photoProfil = brut;
    }
  }

  return {
    erreur: erreurs.length ? erreurs[0] : null,
    valeurs: {pseudonyme, prenom, nom, bio, photoProfil},
  };
}

/**
 * S'assure que les colonnes ajoutées après le dump initial existent
 * (genre et visibilité du genre). Idempotent : MariaDB ignore
 * l'ajout si la colonne est déjà là, ce qui évite de réimporter le dump.
 * @return {Promise<void>}
 */
async function ensureSchema() {
  const migrations = [
    'ALTER TABLE Utilisateur ADD COLUMN IF NOT EXISTS genre VARCHAR(10) DEFAULT NULL',
    'ALTER TABLE Utilisateur ADD COLUMN IF NOT EXISTS afficher_genre TINYINT(1) NOT NULL DEFAULT 0',
    `CREATE TABLE IF NOT EXISTS Demande_Moderateur (
       id_demande INT AUTO_INCREMENT PRIMARY KEY,
       id_utilisateur INT NOT NULL,
       motivation TEXT NOT NULL,
       statut VARCHAR(20) NOT NULL DEFAULT 'en_attente',
       date_demande DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
       date_traitement DATETIME DEFAULT NULL,
       id_admin INT DEFAULT NULL,
       FOREIGN KEY (id_utilisateur) REFERENCES Utilisateur (id_utilisateur) ON DELETE CASCADE,
       FOREIGN KEY (id_admin) REFERENCES Utilisateur (id_utilisateur) ON DELETE SET NULL
     )`,
  ];
  for (const sql of migrations) {
    try {
      await db.query(sql);
    } catch (err) {
      console.warn('Migration ignorée :', err.message);
    }
  }
}

/**
 * Compte les amis (demandes acceptées, dans les deux sens).
 * @param {number} userId Identifiant de l'utilisateur.
 * @return {Promise<number>} Nombre d'amis.
 */
async function countFriends(userId) {
  const [[row]] = await db.query(
    `SELECT COUNT(DISTINCT CASE WHEN id_demandeur = ? THEN id_receveur
                                ELSE id_demandeur END) AS c
     FROM Ami
     WHERE statut = 'accepte' AND (id_demandeur = ? OR id_receveur = ?)`,
    [userId, userId, userId],
  );
  return row.c;
}

/**
 * Liste les amis d'un utilisateur (demandes acceptées, dans les deux sens).
 * @param {number} userId Identifiant de l'utilisateur.
 * @return {Promise<Array<{username: string, avatar: ?string}>>} Amis.
 */
async function listFriends(userId) {
  const [rows] = await db.query(
    `SELECT DISTINCT u.pseudonyme, u.photo_profil
     FROM Ami a
     JOIN Utilisateur u ON u.id_utilisateur =
          CASE WHEN a.id_demandeur = ? THEN a.id_receveur
               ELSE a.id_demandeur END
     WHERE a.statut = 'accepte' AND (a.id_demandeur = ? OR a.id_receveur = ?)
     ORDER BY u.pseudonyme`,
    [userId, userId, userId],
  );
  return rows.map((r) => ({
    username: r.pseudonyme,
    avatar: r.photo_profil || null,
  }));
}

/**
 * Récupère une ligne Utilisateur par son id.
 * @param {number} userId Identifiant.
 * @return {Promise<?Object>} Ligne ou null.
 */
async function findUserById(userId) {
  const [rows] = await db.query(
    'SELECT * FROM Utilisateur WHERE id_utilisateur = ?',
    [userId],
  );
  return rows[0] || null;
}

/**
 * Sélecteur SQL commun pour les publications (compteurs inclus).
 * @type {string}
 */
const POST_SELECT = `
  SELECT p.id_publication AS id,
         u.pseudonyme AS author,
         u.photo_profil AS avatar,
         p.nom_fichier_photo,
         p.nom_fichier_video,
         p.texte_description AS caption,
         p.date_publication AS createdAt,
         p.est_public,
         (SELECT COUNT(*) FROM Like_Publication lp
           WHERE lp.id_publication = p.id_publication AND lp.est_un_like = 1) AS likesCount,
         (SELECT COUNT(*) FROM Like_Publication lp
           WHERE lp.id_publication = p.id_publication AND lp.est_un_like = 0) AS dislikesCount,
         (SELECT GROUP_CONCAT(CONCAT('#', h.nom_hashtag) SEPARATOR ' ')
            FROM Contient_Tag ct
            JOIN Hashtag h ON ct.id_hashtag = h.id_hashtag
           WHERE ct.id_publication = p.id_publication) AS hashtagsStr
  FROM Publication p
  JOIN Utilisateur u ON p.id_utilisateur = u.id_utilisateur
`;

/**
 * Convertit une ligne publication SQL au format front.
 * @param {Object} row Ligne de publication.
 * @return {Object} Publication au format front.
 */
function rowToFrontPost(row) {
  const filename = row.nom_fichier_photo || row.nom_fichier_video;
  return {
    id: row.id,
    author: row.author,
    avatar: row.avatar || null,
    mediaUrl: filename ? '/api/users/media/' + encodeURIComponent(filename) : '',
    isVideo: !row.nom_fichier_photo && Boolean(row.nom_fichier_video),
    caption: row.caption || '',
    createdAt: row.createdAt,
    visibility: row.est_public ? 'public' : 'friends',
    likesCount: row.likesCount,
    dislikesCount: row.dislikesCount,
    liked: false,
    disliked: false,
    republished: false,
    comments: [],
    hashtags: row.hashtagsStr ? row.hashtagsStr.split(' ') : [],
  };
}

/**
 * Attache les commentaires à une liste de publications.
 * @param {Array<Object>} posts Publications (mutées en place).
 */
async function attachComments(posts) {
  if (posts.length === 0) return;
  const ids = posts.map((p) => p.id);
  const placeholders = ids.map(() => '?').join(',');
  const [rows] = await db.query(
    `SELECT c.id_commentaire AS id, c.id_publication AS postId,
            c.contenu AS text, c.date_commentaire AS createdAt,
            u.pseudonyme AS author
     FROM Commentaire c
     JOIN Utilisateur u ON c.id_utilisateur = u.id_utilisateur
     WHERE c.id_publication IN (${placeholders})
     ORDER BY c.date_commentaire ASC`,
    ids,
  );
  const byPost = new Map();
  for (const c of rows) {
    if (!byPost.has(c.postId)) byPost.set(c.postId, []);
    byPost.get(c.postId).push({
      id: c.id,
      author: c.author,
      text: c.text,
      createdAt: c.createdAt,
    });
  }
  for (const post of posts) {
    post.comments = byPost.get(post.id) || [];
  }
}

/**
 * Attache l'état like/dislike de l'utilisateur courant.
 * @param {Array<Object>} posts Publications (mutées en place).
 * @param {?number} userId Identifiant utilisateur (null si anonyme).
 */
async function attachUserLikes(posts, userId) {
  if (!userId || posts.length === 0) return;
  const ids = posts.map((p) => p.id);
  const placeholders = ids.map(() => '?').join(',');
  const [rows] = await db.query(
    `SELECT id_publication AS postId, est_un_like
     FROM Like_Publication
     WHERE id_utilisateur = ? AND id_publication IN (${placeholders})`,
    [userId, ...ids],
  );
  const byPost = new Map(rows.map((r) => [r.postId, r.est_un_like]));
  for (const post of posts) {
    const state = byPost.get(post.id);
    post.liked = state === 1;
    post.disliked = state === 0;
  }
}

/**
 * Indique, pour chaque publication, si l'utilisateur courant l'a déjà
 * republiée (table Repartager) : le front masque alors « Republier ».
 * @param {Array<Object>} posts Publications (mutées en place).
 * @param {?number} userId Identifiant utilisateur (null si anonyme).
 */
async function attachUserRepublished(posts, userId) {
  if (!userId || posts.length === 0) return;
  const ids = posts.map((p) => p.id);
  const placeholders = ids.map(() => '?').join(',');
  const [rows] = await db.query(
    `SELECT id_publication AS postId
     FROM Repartager
     WHERE id_utilisateur = ? AND id_publication IN (${placeholders})`,
    [userId, ...ids],
  );
  const done = new Set(rows.map((r) => r.postId));
  for (const post of posts) {
    post.republished = done.has(post.id);
  }
}

/**
 * Exécute une requête de sélection de publications et la met en forme.
 * @param {string} suffix Clause WHERE/ORDER/LIMIT à concaténer.
 * @param {Array<*>} params Paramètres de la requête.
 * @param {?number} userId Identifiant utilisateur (état like).
 * @return {Promise<Array<Object>>} Publications au format front.
 */
async function queryPosts(suffix, params, userId) {
  const [rows] = await db.query(POST_SELECT + suffix, params);
  const posts = rows.map(rowToFrontPost);
  await attachComments(posts);
  await attachUserLikes(posts, userId);
  await attachUserRepublished(posts, userId);
  return posts;
}

/**
 * Retourne les compteurs like/dislike d'une publication.
 * @param {number} postId Identifiant de la publication.
 * @return {Promise<Object>} {likesCount, dislikesCount}.
 */
async function getLikeCounts(postId) {
  const [[row]] = await db.query(
    `SELECT (SELECT COUNT(*) FROM Like_Publication
              WHERE id_publication = ? AND est_un_like = 1) AS likesCount,
            (SELECT COUNT(*) FROM Like_Publication
              WHERE id_publication = ? AND est_un_like = 0) AS dislikesCount`,
    [postId, postId],
  );
  return row;
}

/**
 * Extrait les hashtags d'un texte (#mot), les enregistre dans la table
 * Hashtag et les lie à la publication dans Contient_Tag.
 * @param {number} postId Identifiant de la publication.
 * @param {string} caption Texte de la publication.
 */
async function linkHashtags(postId, caption) {
  const tags = (caption || '').match(/#[\wàâäéèêëîïôöùûüç]+/gi) || [];
  const unique = [...new Set(tags.map((t) => t.slice(1)))];
  for (const tag of unique) {
    const [rows] = await db.query(
      'SELECT id_hashtag FROM Hashtag WHERE nom_hashtag = ?',
      [tag],
    );
    let hashtagId = rows.length > 0 ? rows[0].id_hashtag : null;
    if (!hashtagId) {
      const [result] = await db.query(
        'INSERT INTO Hashtag (nom_hashtag) VALUES (?)',
        [tag],
      );
      hashtagId = result.insertId;
    }
    await db.query(
      'INSERT IGNORE INTO Contient_Tag (id_publication, id_hashtag) VALUES (?, ?)',
      [postId, hashtagId],
    );
  }
}

// ============================================================
//  DISPONIBILITÉ & AUTHENTIFICATION
// ============================================================

app.get('/api/auth/ping', (req, res) => {
  res.json({status: 'ok', service: 'instaclone-api', database: config.db.database});
});

app.post('/api/auth/register', async (req, res) => {
  try {
    const {pseudonyme, email, motDePasse, prenom, nom} = req.body || {};

    if (!pseudonyme || !email || !motDePasse) {
      res.status(400).json({error: 'Champs obligatoires manquants'});
      return;
    }
    if (String(motDePasse).length < 6) {
      res.status(400).json({error: 'Le mot de passe doit faire au moins 6 caractères'});
      return;
    }

    const [existing] = await db.query(
      'SELECT id_utilisateur FROM Utilisateur WHERE pseudonyme = ? OR email = ?',
      [pseudonyme, email],
    );
    if (existing.length > 0) {
      res.status(409).json({error: 'Pseudonyme ou email déjà utilisé'});
      return;
    }

    const hash = await hashPassword(String(motDePasse));
    const [result] = await db.query(
      `INSERT INTO Utilisateur
         (prenom, nom, pseudonyme, email, mot_de_passe)
       VALUES (?, ?, ?, ?, ?)`,
      [prenom || '', nom || '', pseudonyme, email, hash],
    );

    const user = await findUserById(result.insertId);
    res.status(201).json({token: signToken(result.insertId), user: userToFront(user)});
  } catch (err) {
    console.error('Erreur inscription :', err.message);
    res.status(500).json({error: 'Erreur serveur lors de l\'inscription'});
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const {identifiant, motDePasse} = req.body || {};
    if (!identifiant || !motDePasse) {
      res.status(400).json({error: 'Identifiant et mot de passe requis'});
      return;
    }

    const [rows] = await db.query(
      'SELECT * FROM Utilisateur WHERE pseudonyme = ? OR email = ?',
      [identifiant, identifiant],
    );
    const user = rows[0];

    if (!user || !(await verifyPassword(String(motDePasse), user.mot_de_passe))) {
      res.status(401).json({error: 'Identifiants incorrects'});
      return;
    }

    res.json({token: signToken(user.id_utilisateur), user: userToFront(user)});
  } catch (err) {
    console.error('Erreur connexion :', err.message);
    res.status(500).json({error: 'Erreur serveur lors de la connexion'});
  }
});

// ============================================================
//  UTILISATEURS (PUBLIC)
// ============================================================

app.get('/api/users', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT pseudonyme FROM Utilisateur');
    res.json(rows.map((r) => r.pseudonyme));
  } catch (err) {
    console.error('Erreur liste utilisateurs :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

app.get('/api/users/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().replace(/^#/, '');
    if (!q) {
      res.json({users: []});
      return;
    }
    const [rows] = await db.query(
      `SELECT u.id_utilisateur, u.pseudonyme, u.photo_profil,
              (SELECT COUNT(*) FROM Publication p
                WHERE p.id_utilisateur = u.id_utilisateur
                  AND p.est_supprimer = 0 AND p.est_cacher = 0) AS postsCount
       FROM Utilisateur u
       WHERE u.pseudonyme LIKE ?
       ORDER BY u.pseudonyme
       LIMIT 20`,
      [`%${q}%`],
    );
    res.json({
      users: rows.map((r) => ({
        username: r.pseudonyme,
        avatar: r.photo_profil || null,
        postsCount: r.postsCount,
      })),
    });
  } catch (err) {
    console.error('Erreur recherche utilisateurs :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

// ============================================================
//  PROFIL (AUTHENTIFIÉ)
// ============================================================

app.get('/api/users/me', authRequired, async (req, res) => {
  try {
    const user = await findUserById(req.userId);
    if (!user) {
      res.status(404).json({error: 'Utilisateur introuvable'});
      return;
    }

    const stats = {
      postsCount: 0, followersCount: 0, followingCount: 0, friendsCount: 0,
    };
    try {
      const [[p]] = await db.query(
        `SELECT COUNT(*) AS c FROM Publication
         WHERE id_utilisateur = ? AND est_supprimer = 0 AND est_cacher = 0`,
        [req.userId],
      );
      const [[f]] = await db.query(
        'SELECT COUNT(*) AS c FROM Ami WHERE id_receveur = ?',
        [req.userId],
      );
      const [[g]] = await db.query(
        'SELECT COUNT(*) AS c FROM Ami WHERE id_demandeur = ?',
        [req.userId],
      );
      stats.postsCount = p.c;
      stats.followersCount = f.c;
      stats.followingCount = g.c;
      stats.friendsCount = await countFriends(req.userId);
    } catch (statErr) {
      console.warn('Statistiques indisponibles :', statErr.message);
    }

    let posts = [];
    try {
      const [rows] = await db.query(
        `SELECT id_publication, nom_fichier_photo, nom_fichier_video
         FROM Publication
         WHERE id_utilisateur = ? AND est_supprimer = 0 AND est_cacher = 0
         ORDER BY date_publication DESC`,
        [req.userId],
      );
      posts = rows
        .filter((r) => r.nom_fichier_photo || r.nom_fichier_video)
        .map((r) => ({
          id: r.id_publication,
          mediaUrl: '/api/users/media/' +
            encodeURIComponent(r.nom_fichier_photo || r.nom_fichier_video),
          isVideo: !r.nom_fichier_photo && Boolean(r.nom_fichier_video),
        }));
    } catch (postErr) {
      console.warn('Publications indisponibles :', postErr.message);
    }

    res.json(userToFront(user, {...stats, posts}));
  } catch (err) {
    console.error('Erreur profil :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

app.put('/api/users/me', authRequired, async (req, res) => {
  try {
    const {pseudonyme, prenom, nom, bio, photoProfil, gender, showGender} =
        req.body || {};

    const user = await findUserById(req.userId);
    if (!user) {
      res.status(404).json({error: 'Utilisateur introuvable'});
      return;
    }

    // Validation centralisée : longueurs, caractères, schéma de l'avatar.
    const validation = validerProfil(
      {pseudonyme, prenom, nom, bio, photoProfil}, user);
    if (validation.erreur) {
      res.status(400).json({error: validation.erreur});
      return;
    }

    const [taken] = await db.query(
      'SELECT id_utilisateur FROM Utilisateur WHERE pseudonyme = ? AND id_utilisateur != ?',
      [validation.valeurs.pseudonyme, req.userId],
    );
    if (taken.length > 0) {
      res.status(409).json({error: 'Ce nom d\'utilisateur est déjà pris'});
      return;
    }

    // Genre : valeur connue ou vide (non renseigné) ; visibilité 0/1.
    const genre = gender === undefined ?
      user.genre || null :
      (GENRES_AUTORISES.has(gender) ? gender : null);
    const afficherGenre = showGender === undefined ?
      (user.afficher_genre ? 1 : 0) :
      (showGender ? 1 : 0);

    await db.query(
      `UPDATE Utilisateur
       SET pseudonyme = ?, prenom = ?, nom = ?, bio = ?, photo_profil = ?,
           genre = ?, afficher_genre = ?
       WHERE id_utilisateur = ?`,
      [
        validation.valeurs.pseudonyme,
        validation.valeurs.prenom,
        validation.valeurs.nom,
        validation.valeurs.bio,
        validation.valeurs.photoProfil,
        genre,
        afficherGenre,
        req.userId,
      ],
    );

    const updated = await findUserById(req.userId);
    res.json({success: true, user: userToFront(updated)});
  } catch (err) {
    console.error('Erreur mise à jour :', err.message);
    res.status(500).json({error: 'Erreur serveur lors de la mise à jour'});
  }
});

// ============================================================
//  DEMANDE POUR DEVENIR MODÉRATEUR
// ============================================================

const MOTIVATION_MIN = 20;
const MOTIVATION_MAX = 1000;

/**
 * GET /api/users/me/moderator-request — rôle de l'utilisateur connecté et
 * sa dernière demande (null s'il n'en a jamais fait).
 */
app.get('/api/users/me/moderator-request', authRequired, async (req, res) => {
  try {
    const [[user]] = await db.query(
      'SELECT role FROM Utilisateur WHERE id_utilisateur = ?',
      [req.userId],
    );
    if (!user) {
      res.status(404).json({error: 'Utilisateur introuvable'});
      return;
    }
    const [demandes] = await db.query(
      `SELECT statut, date_demande, date_traitement FROM Demande_Moderateur
       WHERE id_utilisateur = ? ORDER BY id_demande DESC LIMIT 1`,
      [req.userId],
    );
    res.json({role: user.role || 'user', demande: demandes[0] || null});
  } catch (err) {
    console.error('Erreur demande modérateur :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

/** POST /api/users/me/moderator-request — envoie une demande. */
app.post('/api/users/me/moderator-request', authRequired, async (req, res) => {
  try {
    const motivation = String(req.body?.motivation ?? '').trim();
    if (motivation.length < MOTIVATION_MIN || motivation.length > MOTIVATION_MAX) {
      res.status(400).json({
        error: `La motivation doit faire entre ${MOTIVATION_MIN} et ${MOTIVATION_MAX} caractères.`,
      });
      return;
    }

    const [[user]] = await db.query(
      'SELECT role FROM Utilisateur WHERE id_utilisateur = ?',
      [req.userId],
    );
    if (!user) {
      res.status(404).json({error: 'Utilisateur introuvable'});
      return;
    }
    if (user.role === 'moderateur' || user.role === 'admin') {
      res.status(409).json({error: 'Vous êtes déjà modérateur ou administrateur.'});
      return;
    }
    const [enAttente] = await db.query(
      `SELECT id_demande FROM Demande_Moderateur
       WHERE id_utilisateur = ? AND statut = 'en_attente'`,
      [req.userId],
    );
    if (enAttente.length > 0) {
      res.status(409).json({error: 'Vous avez déjà une demande en attente.'});
      return;
    }

    await db.query(
      'INSERT INTO Demande_Moderateur (id_utilisateur, motivation) VALUES (?, ?)',
      [req.userId, motivation],
    );
    res.status(201).json({success: true});
  } catch (err) {
    console.error('Erreur demande modérateur :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

/** GET /api/users/me/friends — amis de l'utilisateur connecté. */
app.get('/api/users/me/friends', authRequired, async (req, res) => {
  try {
    res.json(await listFriends(req.userId));
  } catch (err) {
    console.error('Erreur liste d\'amis :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

// ============================================================
//  PROFIL PUBLIC D'UN UTILISATEUR
// ============================================================

/** GET /api/users/:pseudonyme/friends — amis d'un utilisateur. */
app.get('/api/users/:pseudonyme/friends', async (req, res) => {
  try {
    const pseudo = String(req.params.pseudonyme || '').trim();
    const [rows] = await db.query(
      'SELECT id_utilisateur FROM Utilisateur WHERE pseudonyme = ?',
      [pseudo],
    );
    if (rows.length === 0) {
      res.status(404).json({error: 'Utilisateur introuvable'});
      return;
    }
    res.json(await listFriends(rows[0].id_utilisateur));
  } catch (err) {
    console.error('Erreur liste d\'amis :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

/** GET /api/users/:pseudonyme — profil public + publications. */
/** POST /api/users/:pseudonyme/follow — s'abonner à un utilisateur. */
app.post('/api/users/:pseudonyme/follow', authRequired, async (req, res) => {
  try {
    const pseudo = String(req.params.pseudonyme || '').trim();
    const [rows] = await db.query(
      'SELECT id_utilisateur FROM Utilisateur WHERE pseudonyme = ?',
      [pseudo],
    );
    if (rows.length === 0) {
      res.status(404).json({error: 'Utilisateur introuvable'});
      return;
    }

    const cible = rows[0].id_utilisateur;
    if (cible === req.userId) {
      res.status(400).json({error: 'Impossible de s\'abonner à soi-même'});
      return;
    }

    // Pas de contrainte UNIQUE sur (demandeur, receveur) : on vérifie d'abord.
    await db.query(
      `INSERT INTO Ami (statut, date_creation, id_demandeur, id_receveur)
       SELECT 'accepte', NOW(), ?, ?
       WHERE NOT EXISTS (
         SELECT 1 FROM Ami WHERE id_demandeur = ? AND id_receveur = ?
       )`,
      [req.userId, cible, req.userId, cible],
    );

    const [[f]] = await db.query(
      'SELECT COUNT(*) AS c FROM Ami WHERE id_receveur = ?',
      [cible],
    );
    res.json({success: true, following: true, followersCount: f.c});
  } catch (err) {
    console.error('Erreur abonnement :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

/** DELETE /api/users/:pseudonyme/follow — se désabonner. */
app.delete('/api/users/:pseudonyme/follow', authRequired, async (req, res) => {
  try {
    const pseudo = String(req.params.pseudonyme || '').trim();
    const [rows] = await db.query(
      'SELECT id_utilisateur FROM Utilisateur WHERE pseudonyme = ?',
      [pseudo],
    );
    if (rows.length === 0) {
      res.status(404).json({error: 'Utilisateur introuvable'});
      return;
    }

    const cible = rows[0].id_utilisateur;
    await db.query(
      'DELETE FROM Ami WHERE id_demandeur = ? AND id_receveur = ?',
      [req.userId, cible],
    );

    const [[f]] = await db.query(
      'SELECT COUNT(*) AS c FROM Ami WHERE id_receveur = ?',
      [cible],
    );
    res.json({success: true, following: false, followersCount: f.c});
  } catch (err) {
    console.error('Erreur désabonnement :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

app.get('/api/users/:pseudonyme', authOptional, async (req, res) => {
  try {
    const pseudo = String(req.params.pseudonyme || '').trim();
    const [rows] = await db.query(
      'SELECT * FROM Utilisateur WHERE pseudonyme = ?',
      [pseudo],
    );
    const user = rows[0];
    if (!user) {
      res.status(404).json({error: 'Utilisateur introuvable'});
      return;
    }

    const [[p]] = await db.query(
      `SELECT COUNT(*) AS c FROM Publication
       WHERE id_utilisateur = ? AND est_supprimer = 0 AND est_cacher = 0`,
      [user.id_utilisateur],
    );
    const [[f]] = await db.query(
      'SELECT COUNT(*) AS c FROM Ami WHERE id_receveur = ?',
      [user.id_utilisateur],
    );
    const [[g]] = await db.query(
      'SELECT COUNT(*) AS c FROM Ami WHERE id_demandeur = ?',
      [user.id_utilisateur],
    );

    let posts = [];
    try {
      const [prows] = await db.query(
        `SELECT id_publication, nom_fichier_photo, nom_fichier_video
         FROM Publication
         WHERE id_utilisateur = ? AND est_supprimer = 0 AND est_cacher = 0
         ORDER BY date_publication DESC`,
        [user.id_utilisateur],
      );
      posts = prows
        .filter((r) => r.nom_fichier_photo || r.nom_fichier_video)
        .map((r) => ({
          id: r.id_publication,
          mediaUrl: '/api/users/media/' +
            encodeURIComponent(r.nom_fichier_photo || r.nom_fichier_video),
          isVideo: !r.nom_fichier_photo && Boolean(r.nom_fichier_video),
        }));
    } catch (postErr) {
      console.warn('Publications indisponibles :', postErr.message);
    }

    // L'utilisateur connecté suit-il ce profil ?
    let isFollowing = false;
    if (req.userId && req.userId !== user.id_utilisateur) {
      const [suivi] = await db.query(
        'SELECT 1 FROM Ami WHERE id_demandeur = ? AND id_receveur = ? LIMIT 1',
        [req.userId, user.id_utilisateur],
      );
      isFollowing = suivi.length > 0;
    }

    // Le genre n'est exposé que si son propriétaire a choisi de l'afficher.
    const genderVisible = Boolean(user.afficher_genre) && Boolean(user.genre);
    res.json({
      username: user.pseudonyme,
      name: [user.prenom, user.nom].filter(Boolean).join(' ').trim(),
      avatar: user.photo_profil || null,
      bio: user.bio || '',
      gender: genderVisible ? user.genre : '',
      showGender: genderVisible,
      postsCount: p.c,
      followersCount: f.c,
      followingCount: g.c,
      friendsCount: await countFriends(user.id_utilisateur),
      isFollowing,
      posts,
    });
  } catch (err) {
    console.error('Erreur profil public :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

// ============================================================
//  PUBLICATIONS
// ============================================================

/** GET /api/posts — fil d'actualité. */
app.get('/api/posts', authOptional, async (req, res) => {
  try {
    const posts = await queryPosts(
      'WHERE p.est_supprimer = 0 AND p.est_cacher = 0 ' +
      'ORDER BY p.date_publication DESC LIMIT 50',
      [],
      req.userId,
    );
    res.json(posts);
  } catch (err) {
    console.error('Erreur fil :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

/** GET /api/posts/trending — publications populaires. */
app.get('/api/posts/trending', authOptional, async (req, res) => {
  try {
    const posts = await queryPosts(
      'WHERE p.est_supprimer = 0 AND p.est_cacher = 0 AND p.est_public = 1 ' +
      'ORDER BY likesCount DESC, p.date_publication DESC LIMIT 20',
      [],
      req.userId,
    );
    res.json(posts);
  } catch (err) {
    console.error('Erreur tendances :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

/** GET /api/posts/search?q= — recherche par texte, auteur ou hashtag. */
app.get('/api/posts/search', authOptional, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().replace(/^#/, '');
    if (!q) {
      res.json([]);
      return;
    }
    const posts = await queryPosts(
      `WHERE p.est_supprimer = 0 AND p.est_cacher = 0
         AND (p.texte_description LIKE ? OR u.pseudonyme LIKE ?
              OR EXISTS (SELECT 1 FROM Contient_Tag ct
                         JOIN Hashtag h ON ct.id_hashtag = h.id_hashtag
                         WHERE ct.id_publication = p.id_publication
                           AND h.nom_hashtag LIKE ?))
       ORDER BY p.date_publication DESC LIMIT 20`,
      [`%${q}%`, `%${q}%`, `%${q}%`],
      req.userId,
    );
    res.json(posts);
  } catch (err) {
    console.error('Erreur recherche publications :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

/** GET /api/posts/:id — détail d'une publication. */
app.get('/api/posts/:id', authOptional, async (req, res) => {
  try {
    const postId = parseInt(req.params.id, 10);
    const posts = await queryPosts(
      'WHERE p.id_publication = ?',
      [postId],
      req.userId,
    );
    if (posts.length === 0) {
      res.status(404).json({error: 'Publication introuvable'});
      return;
    }
    res.json(posts[0]);
  } catch (err) {
    console.error('Erreur publication :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

/** POST /api/posts — création avec média (multipart : champ "media"). */
app.post('/api/posts', authRequired, upload.single('media'), async (req, res) => {
  try {
    const {caption, visibility} = req.body || {};
    if (!req.file) {
      res.status(400).json({error: 'Aucun fichier média fourni'});
      return;
    }

    const isVideo = /^video\//.test(req.file.mimetype);
    const estPublic = visibility === 'friends' ? 0 : 1;

    const [result] = await db.query(
      `INSERT INTO Publication
         (texte_description, nom_fichier_photo, nom_fichier_video,
          date_publication, est_public, id_utilisateur)
       VALUES (?, ?, ?, NOW(), ?, ?)`,
      [
        caption || '',
        isVideo ? null : req.file.filename,
        isVideo ? req.file.filename : null,
        estPublic,
        req.userId,
      ],
    );

    await linkHashtags(result.insertId, caption || '');

    const posts = await queryPosts(
      'WHERE p.id_publication = ?',
      [result.insertId],
      req.userId,
    );
    res.status(201).json(posts[0]);
  } catch (err) {
    console.error('Erreur création publication :', err.message);
    res.status(500).json({error: 'Erreur serveur lors de la publication'});
  }
});

/** POST /api/posts/:id/like — bascule le like. */
app.post('/api/posts/:id/like', authRequired, async (req, res) => {
  try {
    const postId = parseInt(req.params.id, 10);
    const {like} = req.body || {};

    await db.query(
      'DELETE FROM Like_Publication WHERE id_utilisateur = ? AND id_publication = ?',
      [req.userId, postId],
    );
    if (like) {
      await db.query(
        'INSERT INTO Like_Publication (id_utilisateur, id_publication, est_un_like) VALUES (?, ?, 1)',
        [req.userId, postId],
      );
    }
    await db.query(
      `UPDATE Publication
       SET nombre_like = (SELECT COUNT(*) FROM Like_Publication
                           WHERE id_publication = ? AND est_un_like = 1)
       WHERE id_publication = ?`,
      [postId, postId],
    );

    const counts = await getLikeCounts(postId);
    res.json({...counts, liked: Boolean(like), disliked: false});
  } catch (err) {
    console.error('Erreur like :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

/** POST /api/posts/:id/dislike — bascule le dislike. */
app.post('/api/posts/:id/dislike', authRequired, async (req, res) => {
  try {
    const postId = parseInt(req.params.id, 10);
    const {dislike} = req.body || {};

    await db.query(
      'DELETE FROM Like_Publication WHERE id_utilisateur = ? AND id_publication = ?',
      [req.userId, postId],
    );
    if (dislike) {
      await db.query(
        'INSERT INTO Like_Publication (id_utilisateur, id_publication, est_un_like) VALUES (?, ?, 0)',
        [req.userId, postId],
      );
    }

    const counts = await getLikeCounts(postId);
    res.json({...counts, liked: false, disliked: Boolean(dislike)});
  } catch (err) {
    console.error('Erreur dislike :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

/** POST /api/posts/:id/share — partage (incrémente le compteur). */
app.post('/api/posts/:id/share', authOptional, async (req, res) => {
  try {
    const postId = parseInt(req.params.id, 10);
    await db.query(
      'UPDATE Publication SET nombre_repost = nombre_repost + 1 WHERE id_publication = ?',
      [postId],
    );
    if (req.userId) {
      await db.query(
        'INSERT IGNORE INTO Repartager (id_utilisateur, id_publication, date_partage) VALUES (?, ?, NOW())',
        [req.userId, postId],
      );
    }
    res.json({
      success: true,
      shareUrl: `${req.protocol}://${req.get('host')}/post/${postId}`,
    });
  } catch (err) {
    console.error('Erreur partage :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

/** POST /api/posts/:id/republish — repartage (table Repartager). */
app.post('/api/posts/:id/republish', authRequired, async (req, res) => {
  try {
    const postId = parseInt(req.params.id, 10);
    const [inserted] = await db.query(
      'INSERT IGNORE INTO Repartager (id_utilisateur, id_publication, date_partage) VALUES (?, ?, NOW())',
      [req.userId, postId],
    );
    // Une publication ne se republie qu'une fois par utilisateur : le
    // compteur n'augmente que si la ligne vient réellement d'être créée.
    const alreadyRepublished = inserted.affectedRows === 0;
    if (!alreadyRepublished) {
      await db.query(
        'UPDATE Publication SET nombre_repost = nombre_repost + 1 WHERE id_publication = ?',
        [postId],
      );
    }
    res.json({success: true, republished: true, alreadyRepublished});
  } catch (err) {
    console.error('Erreur republication :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

/** POST /api/posts/:id/report — signalement de la publication. */
app.post('/api/posts/:id/report', authRequired, async (req, res) => {
  try {
    const postId = parseInt(req.params.id, 10);
    const {motif, automatique} = req.body || {};
    const texteMotif = motif || 'Signalement utilisateur';

    // Une détection automatique (modération d'image) est signalée comme telle :
    // le panneau d'administration peut alors l'identifier.
    const estAutomatique = automatique === true ||
      /^d[ée]tection automatique/i.test(texteMotif) ? 1 : 0;

    const [insertion] = await db.query(
      `INSERT INTO Signalement
         (motif, statut, date_signalement, est_automatique, id_utilisateur, id_publication)
       VALUES (?, 'En attente', NOW(), ?, ?, ?)`,
      [texteMotif, estAutomatique, req.userId, postId],
    );

    await db.query(
      'UPDATE Publication SET nombre_signalement = nombre_signalement + 1 WHERE id_publication = ?',
      [postId],
    );

    // Contenu détecté automatiquement : masqué jusqu'à la décision d'un modérateur.
    if (estAutomatique) {
      await db.query(
        'UPDATE Publication SET est_cacher = 1 WHERE id_publication = ?',
        [postId],
      );
    }

    res.json({
      success: true,
      idSignalement: insertion.insertId,
      estAutomatique: Boolean(estAutomatique),
    });
  } catch (err) {
    console.error('Erreur signalement :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

/**
 * Compte les réactions d'un commentaire.
 * @param {number} commentId Identifiant du commentaire.
 * @return {Promise<{likesCount: number, dislikesCount: number}>} Compteurs.
 */
async function getCommentLikeCounts(commentId) {
  const [[likes]] = await db.query(
    `SELECT COUNT(*) AS c FROM Like_Commentaire
     WHERE id_commentaire = ? AND est_un_like = 1`,
    [commentId],
  );
  const [[dislikes]] = await db.query(
    `SELECT COUNT(*) AS c FROM Like_Commentaire
     WHERE id_commentaire = ? AND est_un_like = 0`,
    [commentId],
  );
  return {likesCount: Number(likes.c) || 0, dislikesCount: Number(dislikes.c) || 0};
}

/**
 * Enregistre ou retire la réaction d'un utilisateur sur un commentaire.
 *
 * Une seule ligne par couple (utilisateur, commentaire) : la contrainte de
 * clé primaire garantit qu'on ne peut pas aimer et ne pas aimer en même temps.
 *
 * @param {number} commentId Identifiant du commentaire.
 * @param {number} userId Identifiant de l'utilisateur.
 * @param {?boolean} estUnLike true pour un like, false pour un dislike,
 *     null pour retirer la réaction.
 * @return {Promise<void>}
 */
async function enregistrerReactionCommentaire(commentId, userId, estUnLike) {
  await db.query(
    'DELETE FROM Like_Commentaire WHERE id_utilisateur = ? AND id_commentaire = ?',
    [userId, commentId],
  );
  if (estUnLike !== null) {
    await db.query(
      `INSERT INTO Like_Commentaire (id_utilisateur, id_commentaire, est_un_like)
       VALUES (?, ?, ?)`,
      [userId, commentId, estUnLike ? 1 : 0],
    );
  }
}

/** POST /api/comments/:id/like — like ou retrait du like d'un commentaire. */
app.post('/api/comments/:id/like', authRequired, async (req, res) => {
  try {
    const commentId = parseInt(req.params.id, 10);
    const {like} = req.body || {};

    await enregistrerReactionCommentaire(commentId, req.userId, like ? true : null);
    const counts = await getCommentLikeCounts(commentId);
    res.json({...counts, liked: Boolean(like), disliked: false});
  } catch (err) {
    console.error('Erreur like commentaire :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

/** POST /api/comments/:id/dislike — dislike ou retrait du dislike. */
app.post('/api/comments/:id/dislike', authRequired, async (req, res) => {
  try {
    const commentId = parseInt(req.params.id, 10);
    const {dislike} = req.body || {};

    await enregistrerReactionCommentaire(commentId, req.userId, dislike ? false : null);
    const counts = await getCommentLikeCounts(commentId);
    res.json({...counts, liked: false, disliked: Boolean(dislike)});
  } catch (err) {
    console.error('Erreur dislike commentaire :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

/**
 * POST /api/comments/:id/report — signalement d'un commentaire.
 *
 * Le signalement porte sur la publication du commentaire (colonne
 * obligatoire dans Signalement) et le lien vers le commentaire est écrit
 * dans Concerner_Com : c'est ce que lit le panneau d'administration.
 */
app.post('/api/comments/:id/report', authRequired, async (req, res) => {
  try {
    const commentId = parseInt(req.params.id, 10);
    const {motif} = req.body || {};

    const [comments] = await db.query(
      'SELECT id_publication FROM Commentaire WHERE id_commentaire = ?',
      [commentId],
    );
    if (comments.length === 0) {
      res.status(404).json({error: 'Commentaire introuvable'});
      return;
    }

    const postId = comments[0].id_publication;
    const [insertion] = await db.query(
      `INSERT INTO Signalement
         (motif, statut, date_signalement, est_automatique, id_utilisateur, id_publication)
       VALUES (?, 'En attente', NOW(), 0, ?, ?)`,
      [motif || 'Signalement de commentaire', req.userId, postId],
    );

    await db.query(
      'INSERT IGNORE INTO Concerner_Com (id_commentaire, id_signalement) VALUES (?, ?)',
      [commentId, insertion.insertId],
    );

    res.json({success: true, idSignalement: insertion.insertId});
  } catch (err) {
    console.error('Erreur signalement commentaire :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

// ============================================================
//  COMMENTAIRES
// ============================================================

/** GET /api/posts/:id/comments — liste des commentaires. */
app.get('/api/posts/:id/comments', authOptional, async (req, res) => {
  try {
    const postId = parseInt(req.params.id, 10);
    const [rows] = await db.query(
      `SELECT c.id_commentaire AS id, c.contenu AS text,
              c.date_commentaire AS createdAt, u.pseudonyme AS author,
              (SELECT COUNT(*) FROM Like_Commentaire lc
                WHERE lc.id_commentaire = c.id_commentaire
                  AND lc.est_un_like = 1) AS likesCount,
              (SELECT COUNT(*) FROM Like_Commentaire lc
                WHERE lc.id_commentaire = c.id_commentaire
                  AND lc.est_un_like = 0) AS dislikesCount,
              moi.est_un_like AS maReaction
       FROM Commentaire c
       JOIN Utilisateur u ON c.id_utilisateur = u.id_utilisateur
       LEFT JOIN Like_Commentaire moi
              ON moi.id_commentaire = c.id_commentaire
             AND moi.id_utilisateur = ?
       WHERE c.id_publication = ?
       ORDER BY c.date_commentaire ASC`,
      [req.userId || 0, postId],
    );

    res.json(rows.map((ligne) => ({
      ...ligne,
      likesCount: Number(ligne.likesCount) || 0,
      dislikesCount: Number(ligne.dislikesCount) || 0,
      liked: ligne.maReaction === 1,
      disliked: ligne.maReaction === 0,
    })));
  } catch (err) {
    console.error('Erreur commentaires :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

/** POST /api/posts/:id/comments — ajout d'un commentaire. */
app.post('/api/posts/:id/comments', authRequired, async (req, res) => {
  try {
    const postId = parseInt(req.params.id, 10);
    const {text} = req.body || {};
    if (!text || !String(text).trim()) {
      res.status(400).json({error: 'Le commentaire est vide'});
      return;
    }

    const [result] = await db.query(
      `INSERT INTO Commentaire (contenu, date_commentaire, id_publication, id_utilisateur)
       VALUES (?, NOW(), ?, ?)`,
      [String(text).trim(), postId, req.userId],
    );

    const user = await findUserById(req.userId);
    res.status(201).json({
      id: result.insertId,
      author: user ? user.pseudonyme : 'inconnu',
      text: String(text).trim(),
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Erreur ajout commentaire :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

// ============================================================
//  HASHTAGS
// ============================================================

/** GET /api/hashtags — hashtags avec compteurs de publications. */
app.get('/api/hashtags', async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT h.nom_hashtag, COUNT(ct.id_publication) AS count
       FROM Hashtag h
       LEFT JOIN Contient_Tag ct ON ct.id_hashtag = h.id_hashtag
       GROUP BY h.id_hashtag, h.nom_hashtag
       ORDER BY count DESC, h.nom_hashtag ASC`,
    );
    res.json(rows.map((r) => ({tag: '#' + r.nom_hashtag, count: r.count})));
  } catch (err) {
    console.error('Erreur hashtags :', err.message);
    res.status(500).json({error: 'Erreur serveur'});
  }
});

// Médias servis en statique (chemin sous /api/users pour passer
// par le même proxy Apache que l'API).
app.use('/api/users/media', express.static(uploadsDir));

await ensureSchema();

app.listen(config.port, () => {
  console.log(`API InstaClone démarrée sur http://localhost:${config.port}`);
  console.log(`Base : ${config.db.database} @ ${config.db.host}:${config.db.port}`);
});
