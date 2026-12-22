/**
 * @fileoverview Routes de l'interface d'administration et de modération.
 *
 * Adapté du module de Mathéo (adminRoutes.js écrit pour SQLite) pour notre
 * backend MariaDB : mêmes routes, mêmes réponses, mais requêtes `db.query`
 * et contrôle du rôle par jeton JWT (le rôle n'est plus déclaré par le client).
 */

import express from 'express';
import db from './db.js';
import {verifyToken} from './auth.js';

const router = express.Router();

/**
 * Lit le jeton et charge le rôle de l'utilisateur connecté.
 * @param {Object} req Requête Express.
 * @return {Promise<?{id: number, role: string}>} Utilisateur, ou null.
 */
async function utilisateurCourant(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const payload = token ? verifyToken(token) : null;
  // verifyToken renvoie directement l'identifiant numérique de l'utilisateur.
  const userId = typeof payload === 'number' ? payload : payload?.userId;
  if (!userId) return null;

  const [rows] = await db.query(
    'SELECT id_utilisateur, pseudonyme, role FROM Utilisateur WHERE id_utilisateur = ?',
    [userId],
  );
  if (rows.length === 0) return null;
  return {
    id: rows[0].id_utilisateur,
    username: rows[0].pseudonyme,
    role: rows[0].role || 'user',
  };
}

/**
 * Middleware : autorise les rôles modérateur et administrateur.
 * @param {Object} req Requête Express.
 * @param {Object} res Réponse Express.
 * @param {Function} next Suite du traitement.
 * @return {Promise<void>} Répond 401 ou 403, sinon passe la main.
 */
async function requireModOrAdmin(req, res, next) {
  try {
    const user = await utilisateurCourant(req);
    if (!user) {
      res.status(401).json({error: 'Authentification requise'});
      return;
    }
    if (user.role !== 'admin' && user.role !== 'moderateur') {
      res.status(403).json({error: 'Accès refusé. Droits modérateur requis.'});
      return;
    }
    req.admin = user;
    next();
  } catch (err) {
    res.status(500).json({error: err.message});
  }
}

/**
 * Middleware : réservé au rôle administrateur.
 * @param {Object} req Requête Express.
 * @param {Object} res Réponse Express.
 * @param {Function} next Suite du traitement.
 * @return {Promise<void>} Répond 401 ou 403, sinon passe la main.
 */
async function requireAdmin(req, res, next) {
  try {
    const user = await utilisateurCourant(req);
    if (!user) {
      res.status(401).json({error: 'Authentification requise'});
      return;
    }
    if (user.role !== 'admin') {
      res.status(403).json({error: 'Accès refusé. Droits administrateur requis.'});
      return;
    }
    req.admin = user;
    next();
  } catch (err) {
    res.status(500).json({error: err.message});
  }
}

/** GET /api/admin/me — rôle réel de l'utilisateur connecté. */
router.get('/me', async (req, res) => {
  try {
    const user = await utilisateurCourant(req);
    if (!user) {
      res.status(401).json({error: 'Authentification requise'});
      return;
    }
    res.json({username: user.username, role: user.role});
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

/** GET /api/admin/reports — signalements en attente, regroupés. */
router.get('/reports', requireModOrAdmin, async (req, res) => {
  try {
    const [rawReports] = await db.query(`
      SELECT
        s.id_signalement, s.motif, s.date_signalement, s.est_automatique,
        u_plaignant.pseudonyme AS plaignant,
        p.id_publication, p.texte_description, p.nom_fichier_photo,
        u_auteur.pseudonyme AS auteur, u_auteur.id_utilisateur AS id_auteur,
        u_auteur.role AS role_auteur,
        c.id_commentaire, c.contenu AS contenu_commentaire,
        u_auteur_com.pseudonyme AS auteur_com,
        u_auteur_com.id_utilisateur AS id_auteur_com,
        u_auteur_com.role AS role_auteur_com
      FROM Signalement s
      LEFT JOIN Concerner_Com cc ON s.id_signalement = cc.id_signalement
      LEFT JOIN Commentaire c ON cc.id_commentaire = c.id_commentaire
      LEFT JOIN Utilisateur u_auteur_com ON c.id_utilisateur = u_auteur_com.id_utilisateur
      JOIN Publication p ON s.id_publication = p.id_publication
      JOIN Utilisateur u_auteur ON p.id_utilisateur = u_auteur.id_utilisateur
      LEFT JOIN Utilisateur u_plaignant ON s.id_utilisateur = u_plaignant.id_utilisateur
      WHERE s.statut = 'En attente'
      ORDER BY s.date_signalement DESC
    `);

    // Regroupement par publication ou par commentaire.
    const grouped = {};
    for (const r of rawReports) {
      const key = r.id_commentaire ? `com_${r.id_commentaire}` : `pub_${r.id_publication}`;
      if (!grouped[key]) {
        grouped[key] = {
          id_publication: r.id_publication,
          texte_description: r.texte_description,
          nom_fichier_photo: r.nom_fichier_photo,
          auteur: r.auteur,
          id_auteur: r.id_auteur,
          role_auteur: r.role_auteur || 'user',
          id_commentaire: r.id_commentaire,
          contenu_commentaire: r.contenu_commentaire,
          auteur_com: r.auteur_com,
          id_auteur_com: r.id_auteur_com,
          role_auteur_com: r.role_auteur_com || 'user',
          total_reports: 0,
          details_signalements: [],
        };
      }
      grouped[key].total_reports += 1;
      grouped[key].details_signalements.push({
        id_signalement: r.id_signalement,
        motif: r.motif,
        date_signalement: r.date_signalement,
        est_automatique: r.est_automatique,
        plaignant: r.plaignant,
      });
    }

    res.json(Object.values(grouped));
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

/** GET /api/admin/history — signalements déjà traités. */
router.get('/history', requireModOrAdmin, async (req, res) => {
  try {
    const [history] = await db.query(`
      SELECT s.id_signalement, s.motif, s.statut, s.date_signalement, s.est_automatique,
             u_plaignant.pseudonyme AS plaignant, u_auteur.pseudonyme AS auteur
      FROM Signalement s
      JOIN Publication p ON s.id_publication = p.id_publication
      LEFT JOIN Utilisateur u_plaignant ON s.id_utilisateur = u_plaignant.id_utilisateur
      JOIN Utilisateur u_auteur ON p.id_utilisateur = u_auteur.id_utilisateur
      WHERE s.statut != 'En attente'
      ORDER BY s.date_signalement DESC
    `);
    res.json(history);
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

/** GET /api/admin/banned-users — comptes bannis. */
router.get('/banned-users', requireModOrAdmin, async (req, res) => {
  try {
    const [banned] = await db.query(`
      SELECT b.id_bannissement, b.motif, b.duree_jour, b.est_definitif, b.date_debut,
             u.id_utilisateur, u.pseudonyme
      FROM Bannissement b
      JOIN Utilisateur u ON b.id_utilisateur = u.id_utilisateur
      ORDER BY b.est_definitif DESC, b.duree_jour DESC, b.date_debut DESC
    `);
    res.json(banned);
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

/** GET /api/admin/users — liste des comptes et de leurs rôles. */
router.get('/users', requireAdmin, async (req, res) => {
  try {
    const [users] = await db.query(`
      SELECT id_utilisateur, pseudonyme, role, nombre_de_bannissement
      FROM Utilisateur
      ORDER BY CASE role WHEN 'admin' THEN 1 WHEN 'moderateur' THEN 2 ELSE 3 END,
               pseudonyme ASC
    `);
    res.json(users);
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

/** GET /api/admin/user/:id/stats — statistiques d'un compte. */
router.get('/user/:id/stats', requireModOrAdmin, async (req, res) => {
  try {
    const userId = req.params.id;
    const [users] = await db.query(
      'SELECT role FROM Utilisateur WHERE id_utilisateur = ?',
      [userId],
    );
    const [[bans]] = await db.query(
      'SELECT COUNT(*) AS count FROM Bannissement WHERE id_utilisateur = ?',
      [userId],
    );
    const [[deletedPosts]] = await db.query(
      'SELECT COUNT(*) AS count FROM Publication WHERE id_utilisateur = ? AND est_supprimer = 1',
      [userId],
    );
    const [[reports]] = await db.query(
      'SELECT COUNT(*) AS count FROM Signalement WHERE id_utilisateur = ?',
      [userId],
    );

    res.json({
      role: users.length > 0 ? users[0].role : 'Inconnu',
      bans: bans.count,
      deletedPosts: deletedPosts.count,
      reports: reports.count,
    });
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

/** DELETE /api/admin/post/:id — suppression logique d'une publication. */
router.delete('/post/:id', requireModOrAdmin, async (req, res) => {
  try {
    await db.query(
      'UPDATE Publication SET est_supprimer = 1, est_cacher = 1 WHERE id_publication = ?',
      [req.params.id],
    );
    await db.query(
      "UPDATE Signalement SET statut = 'Traité (Supprimé)' WHERE id_publication = ?",
      [req.params.id],
    );
    res.json({message: 'Publication supprimée.'});
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

/** DELETE /api/admin/comment/:id — suppression d'un commentaire signalé. */
router.delete('/comment/:id', requireModOrAdmin, async (req, res) => {
  try {
    await db.query('DELETE FROM Commentaire WHERE id_commentaire = ?', [req.params.id]);
    await db.query(
      `UPDATE Signalement SET statut = 'Traité (Supprimé)'
       WHERE id_signalement IN (
         SELECT id_signalement FROM Concerner_Com WHERE id_commentaire = ?
       )`,
      [req.params.id],
    );
    res.json({message: 'Commentaire supprimé.'});
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

/** PUT /api/admin/post/:id/restore — ignore le signalement, rétablit la publication. */
router.put('/post/:id/restore', requireModOrAdmin, async (req, res) => {
  try {
    await db.query(
      `UPDATE Publication
       SET est_supprimer = 0, est_cacher = 0, nombre_signalement = 0
       WHERE id_publication = ?`,
      [req.params.id],
    );
    await db.query(
      "UPDATE Signalement SET statut = 'Traité (Ignoré)' WHERE id_publication = ?",
      [req.params.id],
    );
    res.json({message: 'Signalement ignoré.'});
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

/** PUT /api/admin/user/:id/ban — bannit un compte. */
router.put('/user/:id/ban', requireAdmin, async (req, res) => {
  const {motif, duree_jour, est_definitif} = req.body || {};
  try {
    // Un administrateur ne peut pas être banni, même par un autre admin.
    const [cibles] = await db.query(
      'SELECT role FROM Utilisateur WHERE id_utilisateur = ?',
      [req.params.id],
    );
    if (cibles.length > 0 && cibles[0].role === 'admin') {
      res.status(403).json({error: 'Un compte administrateur ne peut pas être banni.'});
      return;
    }

    await db.query(
      `INSERT INTO Bannissement
         (motif, duree_jour, est_definitif, date_debut, id_utilisateur)
       VALUES (?, ?, ?, NOW(), ?)`,
      [motif, duree_jour, est_definitif ? 1 : 0, req.params.id],
    );
    await db.query(
      'UPDATE Utilisateur SET nombre_de_bannissement = nombre_de_bannissement + 1 WHERE id_utilisateur = ?',
      [req.params.id],
    );
    res.json({message: 'Utilisateur banni.'});
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

/** DELETE /api/admin/ban/:id — révoque un bannissement. */
router.delete('/ban/:id', requireAdmin, async (req, res) => {
  try {
    await db.query('DELETE FROM Bannissement WHERE id_bannissement = ?', [req.params.id]);
    res.json({message: 'Bannissement révoqué.'});
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

/** PUT /api/admin/user/:id/role — change le rôle d'un compte. */
router.put('/user/:id/role', requireAdmin, async (req, res) => {
  try {
    const {role} = req.body || {};
    const autorises = ['user', 'moderateur', 'admin'];
    if (!autorises.includes(role)) {
      res.status(400).json({error: 'Rôle invalide'});
      return;
    }
    await db.query(
      'UPDATE Utilisateur SET role = ? WHERE id_utilisateur = ?',
      [role, req.params.id],
    );
    res.json({message: 'Le rôle a été mis à jour.'});
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

/** GET /api/admin/moderator-requests — demandes en attente pour devenir modérateur. */
router.get('/moderator-requests', requireAdmin, async (req, res) => {
  try {
    const [demandes] = await db.query(`
      SELECT d.id_demande, d.motivation, d.date_demande, d.id_utilisateur,
             u.pseudonyme, u.role, u.nombre_de_signalement, u.nombre_de_bannissement
      FROM Demande_Moderateur d
      JOIN Utilisateur u ON u.id_utilisateur = d.id_utilisateur
      WHERE d.statut = 'en_attente'
      ORDER BY d.date_demande ASC
    `);
    res.json(demandes);
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

/**
 * PUT /api/admin/moderator-requests/:id — accepte ou refuse une demande.
 * Acceptée : le compte passe modérateur (un admin n'est jamais rétrogradé).
 */
router.put('/moderator-requests/:id', requireAdmin, async (req, res) => {
  try {
    const {decision} = req.body || {};
    if (decision !== 'acceptee' && decision !== 'refusee') {
      res.status(400).json({error: 'Décision invalide'});
      return;
    }
    const [demandes] = await db.query(
      `SELECT id_utilisateur FROM Demande_Moderateur
       WHERE id_demande = ? AND statut = 'en_attente'`,
      [req.params.id],
    );
    if (demandes.length === 0) {
      res.status(404).json({error: 'Demande introuvable ou déjà traitée.'});
      return;
    }

    // Rôle d'abord : si la mise à jour échoue, la demande reste en attente.
    if (decision === 'acceptee') {
      await db.query(
        "UPDATE Utilisateur SET role = 'moderateur' WHERE id_utilisateur = ? AND role = 'user'",
        [demandes[0].id_utilisateur],
      );
    }
    await db.query(
      `UPDATE Demande_Moderateur SET statut = ?, date_traitement = NOW(), id_admin = ?
       WHERE id_demande = ?`,
      [decision, req.admin.id, req.params.id],
    );
    res.json({message: decision === 'acceptee' ? 'Demande acceptée.' : 'Demande refusée.'});
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

export default router;
