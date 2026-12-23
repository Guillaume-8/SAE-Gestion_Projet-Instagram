/**
 * @fileoverview Service d'interaction avec l'API REST.
 * Conforme au Google Coding Style (ES6 Modules).
 *
 * Double mode :
 *  - API réelle (MariaDB PhotoVideo via le serveur port 3001) :
 *    utilisateurs, publications, commentaires, likes, signalements,
 *    hashtags. Le jeton d'authentification est envoyé automatiquement.
 *  - Repli mock : si le serveur est arrêté (proxy Apache en 502/503)
 *    ou si aucune session n'est ouverte, le front retombe sur les
 *    données simulées — le site reste utilisable pour les démos.
 */

import {
  MOCK_POSTS,
  MOCK_USER,
  MOCK_CONVERSATIONS,
  MOCK_TRENDING_POSTS,
  MOCK_HASHTAGS,
  MOCK_SAVED_POSTS,
  MOCK_ACTIVITY,
} from './mock-data.js';

/**
 * Active les appels vers l'API réelle (serveur MariaDB, port 3001).
 * Le repli mock reste automatique en cas d'indisponibilité.
 */
const USE_REAL_API = true;

const API_BASE_URL = '/api';

/**
 * Image affichée quand un utilisateur n'a pas importé de photo de profil.
 * Pour changer l'image, remplacer ce fichier (ou modifier ce chemin).
 * @const {string}
 */
export const DEFAULT_AVATAR = 'assets/images/default-avatar.svg';

// Variable globale pour stocker l'utilisateur actuellement connecté
let currentUser = structuredClone(MOCK_USER);

// ============================================================
//  INFRASTRUCTURE API RÉELLE (MariaDB)
// ============================================================

/** Clé de stockage du jeton d'authentification. */
const TOKEN_KEY = 'instaclone-token';

/** Jeton d'authentification courant (ou null). */
let authToken = localStorage.getItem(TOKEN_KEY);

/** Cache de disponibilité de l'API (tri-state). */
let realApiAvailable = null;

/**
 * Erreur signalant que le serveur API est injoignable (proxy Apache
 * en échec) : le front doit retomber en mode mock.
 */
class ApiUnavailable extends Error {}

/**
 * Mémorise (ou efface) le jeton d'authentification.
 * @param {?string} token Jeton signé renvoyé par le serveur.
 */
function setAuthToken(token) {
  authToken = token;
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

/**
 * Déconnecte l'utilisateur : efface le jeton et réinitialise le cache
 * de disponibilité pour permettre une reconnexion au backend.
 */
export function logoutUser() {
  setAuthToken(null);
  localStorage.removeItem('instaclone_user');
  realApiAvailable = null;
}

/**
 * Vérifie si l'API réelle est joignable (avec cache).
 * @return {Promise<boolean>} true si le backend répond.
 */
async function isRealApiAvailable() {
  if (!USE_REAL_API) return false;
  if (realApiAvailable !== null) return realApiAvailable;
  try {
    const response = await fetch(`${API_BASE_URL}/auth/ping`);
    realApiAvailable = response.ok;
  } catch (e) {
    realApiAvailable = false;
  }
  return realApiAvailable;
}

/**
 * Appelle l'API réelle et lève ApiUnavailable si le serveur est
 * absent (502/503/504 du proxy Apache ou échec réseau).
 * @param {string} path Chemin relatif (ex. '/auth/login').
 * @param {Object} options Options fetch.
 * @return {Promise<Response>} Réponse fetch.
 */
async function apiFetch(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, options);
  if ([502, 503, 504].includes(response.status)) {
    throw new ApiUnavailable('Serveur API indisponible');
  }
  return response;
}

/**
 * Normalise un utilisateur renvoyé par l'API réelle vers le format du
 * front (avatar par défaut si absent).
 * @param {Object} user Utilisateur au format serveur.
 * @return {Object} Utilisateur au format front.
 */
function normalizeRealUser(user) {
  return {
    ...user,
    avatar: user.avatar || DEFAULT_AVATAR,
    bio: user.bio || '',
    gender: user.gender || '',
    showGender: Boolean(user.showGender),
  };
}

/**
 * Convertit une date ISO en libellé relatif français.
 * @param {string} isoDate Date au format ISO.
 * @return {string} Libellé lisible ("Il y a 3 h"...).
 */
function timeAgo(isoDate) {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate || '';
  const diffSec = Math.round((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return "À l'instant";
  if (diffSec < 3600) return `Il y a ${Math.floor(diffSec / 60)} min`;
  if (diffSec < 86400) return `Il y a ${Math.floor(diffSec / 3600)} h`;
  if (diffSec < 604800) return `Il y a ${Math.floor(diffSec / 86400)} j`;
  return date.toLocaleDateString('fr-FR');
}

/**
 * Convertit une publication renvoyée par l'API réelle vers le format
 * attendu par les vues du front.
 * @param {Object} row Publication au format serveur.
 * @return {Object} Publication au format front.
 */
function mapRealPost(row) {
  return {
    id: row.id,
    author: row.author,
    avatar: row.avatar || DEFAULT_AVATAR,
    mediaUrl: row.mediaUrl,
    isVideo: Boolean(row.isVideo),
    caption: row.caption || '',
    likesCount: row.likesCount || 0,
    dislikesCount: row.dislikesCount || 0,
    liked: Boolean(row.liked),
    disliked: Boolean(row.disliked),
    republished: Boolean(row.republished),
    visibility: row.visibility || 'public',
    comments: (row.comments || []).map((c) => ({
      id: c.id,
      author: c.author,
      text: c.text,
      createdAt: timeAgo(c.createdAt),
    })),
    createdAt: timeAgo(row.createdAt),
    hashtags: row.hashtags || [],
  };
}

/**
 * Construit les en-têtes d'authentification si une session existe.
 * @return {Object} En-têtes fetch (éventuellement vides).
 */
function authHeaders() {
  return authToken ? {Authorization: `Bearer ${authToken}`} : {};
}

// ============================================================
//  FIL D'ACTUALITÉ
// ============================================================

/**
 * Récupère les publications du fil d'actualité.
 * @return {Promise<Array<Object>>} Liste des publications.
 */
export async function getFeedPosts() {
  // --- API réelle (MariaDB) ---
  if (await isRealApiAvailable()) {
    try {
      const response = await apiFetch('/posts', {headers: authHeaders()});
      if (response.ok) {
        const rows = await response.json();
        return rows.map(mapRealPost);
      }
      console.error('Échec de récupération des publications :', response.status);
    } catch (error) {
      if (error instanceof ApiUnavailable) {
        realApiAvailable = false;
      } else {
        console.error('Échec de récupération des publications :', error);
      }
    }
  }

  // --- Repli mock ---
  return Promise.resolve(structuredClone(MOCK_POSTS));
}

/**
 * Récupère les publications enregistrées de l'utilisateur.
 * (Pas de table dédiée en base : reste en mode mock.)
 * @return {Promise<Array<Object>>} Liste des publications enregistrées.
 */
export async function getSavedPosts() {
  return Promise.resolve(structuredClone(MOCK_SAVED_POSTS));
}

/**
 * Crée une nouvelle publication (upload du média vers le serveur).
 * @param {Object} postData Données de la publication.
 * @return {Promise<Object>} La publication créée.
 */
export async function createPost(postData) {
  // --- API réelle (MariaDB) : session requise ---
  if (authToken && (await isRealApiAvailable())) {
    try {
      const formData = new FormData();
      formData.append('media', postData.mediaFile);
      formData.append('caption', postData.caption);
      formData.append('visibility', postData.visibility);
      // Indication pour le serveur (il doit refaire sa propre analyse).
      formData.append(
        'moderationLabels',
        JSON.stringify((postData.moderationDetections || []).map((z) => z.label)),
      );

      const response = await apiFetch('/posts', {
        method: 'POST',
        headers: authHeaders(), // Content-Type géré par FormData
        body: formData,
      });
      if (response.status === 401) {
        setAuthToken(null); // jeton expiré : repli mock
      } else if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `Erreur: ${response.status}`);
      } else {
        const publication = mapRealPost(await response.json());
        const detections = postData.moderationDetections || [];

        // Contenu repéré : signalement automatique, sans bloquer la publication.
        if (detections.length > 0 && publication && publication.id) {
          const motif = 'Détection automatique : ' +
            detections.map((zone) => zone.label).join(', ');
          reportPost(publication.id, motif, {automatique: true}).catch((erreur) => {
            console.warn('Signalement automatique impossible :', erreur.message);
          });
        }

        return publication;
      }
    } catch (error) {
      if (!(error instanceof ApiUnavailable)) throw error;
      console.warn('API indisponible — repli mock pour la publication');
      realApiAvailable = false;
    }
  }

  // --- Repli mock ---
  const newPost = {
    id: Date.now(),
    author: MOCK_USER.username,
    avatar: MOCK_USER.avatar,
    mediaUrl: postData.mediaFile
      ? URL.createObjectURL(postData.mediaFile)
      : 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=600',
    isVideo: postData.mediaType === 'video',
    caption: postData.caption,
    likesCount: 0,
    dislikesCount: 0,
    visibility: postData.visibility,
    comments: [],
    createdAt: "À l'instant",
  };
  MOCK_POSTS.unshift(newPost);
  return Promise.resolve(newPost);
}

/**
 * Bascule le statut "j'aime" d'une publication.
 * @param {number} postId Identifiant de la publication.
 * @param {boolean} liked État souhaité.
 * @return {Promise<Object>} Nouvel état.
 */
/**
 * Pose ou retire un like sur un commentaire.
 *
 * @param {number} commentId Identifiant du commentaire.
 * @param {boolean} liked Vrai pour aimer, faux pour retirer le like.
 * @return {Promise<{likesCount: number, dislikesCount: number,
 *     liked: boolean, disliked: boolean}>} Nouvel état.
 */
export async function toggleCommentLike(commentId, liked) {
  return envoyerReactionCommentaire(commentId, 'like', {like: liked});
}

/**
 * Pose ou retire un dislike sur un commentaire.
 *
 * @param {number} commentId Identifiant du commentaire.
 * @param {boolean} disliked Vrai pour ne plus aimer, faux pour retirer.
 * @return {Promise<{likesCount: number, dislikesCount: number,
 *     liked: boolean, disliked: boolean}>} Nouvel état.
 */
export async function toggleCommentDislike(commentId, disliked) {
  return envoyerReactionCommentaire(commentId, 'dislike', {dislike: disliked});
}

/**
 * Envoie une réaction de commentaire à l'API, avec repli local.
 *
 * @param {number} commentId Identifiant du commentaire.
 * @param {string} action 'like' ou 'dislike'.
 * @param {Object} corps Corps JSON attendu par la route.
 * @return {Promise<Object>} Compteurs et état renvoyés par le serveur.
 */
async function envoyerReactionCommentaire(commentId, action, corps) {
  if (authToken && (await isRealApiAvailable())) {
    try {
      const response = await apiFetch(`/comments/${commentId}/${action}`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', ...authHeaders()},
        body: JSON.stringify(corps),
      });
      if (response.status === 401) {
        setAuthToken(null); // jeton expiré : repli local
      } else if (response.ok) {
        return await response.json();
      } else {
        throw new Error(`Erreur: ${response.status}`);
      }
    } catch (error) {
      if (!(error instanceof ApiUnavailable)) throw error;
      console.warn('API indisponible — repli local pour la réaction');
      realApiAvailable = false;
    }
  }

  // Repli : le serveur n'est pas joignable, on renvoie un état neutre que
  // l'appelant complète localement.
  return {likesCount: 0, dislikesCount: 0, liked: Boolean(corps.like),
    disliked: Boolean(corps.dislike), horsLigne: true};
}

export async function toggleLike(postId, liked) {
  // --- API réelle (MariaDB) ---
  if (authToken && (await isRealApiAvailable())) {
    try {
      const response = await apiFetch(`/posts/${postId}/like`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', ...authHeaders()},
        body: JSON.stringify({like: liked}),
      });
      if (response.status === 401) {
        setAuthToken(null); // jeton expiré : repli mock
      } else if (response.ok) {
        return await response.json();
      } else {
        throw new Error(`Erreur: ${response.status}`);
      }
    } catch (error) {
      if (!(error instanceof ApiUnavailable)) throw error;
      console.warn('API indisponible — repli mock pour le like');
      realApiAvailable = false;
    }
  }

  // --- Repli mock ---
  const post = MOCK_POSTS.find((p) => p.id === postId);
  if (!post) throw new Error('Publication introuvable');
  if (liked) {
    post.likesCount++;
    if (post.disliked) {
      post.dislikesCount = Math.max(0, post.dislikesCount - 1);
      post.disliked = false;
    }
    post.liked = true;
  } else {
    post.likesCount = Math.max(0, post.likesCount - 1);
    post.liked = false;
  }
  return Promise.resolve({
    likesCount: post.likesCount,
    liked: Boolean(post.liked),
    dislikesCount: post.dislikesCount,
    disliked: Boolean(post.disliked),
  });
}

/**
 * Bascule le statut "je n'aime pas" d'une publication.
 * @param {number} postId Identifiant de la publication.
 * @param {boolean} disliked État souhaité.
 * @return {Promise<Object>} Nouvel état.
 */
export async function toggleDislike(postId, disliked) {
  // --- API réelle (MariaDB) ---
  if (authToken && (await isRealApiAvailable())) {
    try {
      const response = await apiFetch(`/posts/${postId}/dislike`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', ...authHeaders()},
        body: JSON.stringify({dislike: disliked}),
      });
      if (response.status === 401) {
        setAuthToken(null); // jeton expiré : repli mock
      } else if (response.ok) {
        return await response.json();
      } else {
        throw new Error(`Erreur: ${response.status}`);
      }
    } catch (error) {
      if (!(error instanceof ApiUnavailable)) throw error;
      console.warn('API indisponible — repli mock pour le dislike');
      realApiAvailable = false;
    }
  }

  // --- Repli mock ---
  const post = MOCK_POSTS.find((p) => p.id === postId);
  if (!post) throw new Error('Publication introuvable');
  if (disliked) {
    post.dislikesCount++;
    if (post.liked) {
      post.likesCount = Math.max(0, post.likesCount - 1);
      post.liked = false;
    }
    post.disliked = true;
  } else {
    post.dislikesCount = Math.max(0, post.dislikesCount - 1);
    post.disliked = false;
  }
  return Promise.resolve({
    likesCount: post.likesCount,
    liked: Boolean(post.liked),
    dislikesCount: post.dislikesCount,
    disliked: Boolean(post.disliked),
  });
}

/**
 * Repartage une publication (partage externe).
 * @param {number} postId Identifiant de la publication.
 * @return {Promise<Object>} Résultat du partage.
 */
export async function sharePost(postId) {
  // --- API réelle (MariaDB) ---
  if (await isRealApiAvailable()) {
    try {
      const response = await apiFetch(`/posts/${postId}/share`, {
        method: 'POST',
        headers: authHeaders(),
      });
      if (response.ok) {
        return await response.json();
      }
    } catch (error) {
      if (error instanceof ApiUnavailable) {
        realApiAvailable = false;
      } else {
        console.error('Échec du partage :', error);
      }
    }
  }

  // --- Repli mock ---
  return Promise.resolve({
    success: true,
    shareUrl: `${window.location.origin}/post/${postId}`,
  });
}

/**
 * Signale un commentaire (lien écrit dans Concerner_Com côté serveur).
 * @param {number} commentId Identifiant du commentaire.
 * @param {string} reason Motif du signalement.
 * @return {Promise<Object>} Réponse de l'API.
 */
export async function reportComment(commentId, reason) {
  if (authToken && (await isRealApiAvailable())) {
    try {
      const response = await apiFetch(`/comments/${commentId}/report`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', ...authHeaders()},
        body: JSON.stringify({motif: reason}),
      });
      if (response.status === 401) {
        setAuthToken(null);
      } else if (response.ok) {
        return await response.json();
      } else {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `Erreur: ${response.status}`);
      }
    } catch (error) {
      if (!(error instanceof ApiUnavailable)) throw error;
      console.warn('API indisponible — repli mock pour le signalement');
      realApiAvailable = false;
    }
  }

  console.info(`[MOCK] Commentaire ${commentId} signalé : ${reason}`);
  return {success: true};
}

/**
 * Signale une publication.
 * @param {number} postId Identifiant de la publication.
 * @param {string} reason Motif du signalement.
 * @return {Promise<Object>} Résultat du signalement.
 */
/**
 * Signale une publication.
 * @param {number} postId Identifiant de la publication.
 * @param {string} reason Motif du signalement.
 * @param {Object=} options Options.
 * @param {boolean=} options.automatique Vrai si la détection est automatique.
 * @return {Promise<Object>} Réponse de l'API.
 */
export async function reportPost(postId, reason, options = {}) {
  // --- API réelle (MariaDB) : session requise ---
  if (authToken && (await isRealApiAvailable())) {
    try {
      const response = await apiFetch(`/posts/${postId}/report`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', ...authHeaders()},
        body: JSON.stringify({
          motif: reason,
          automatique: Boolean(options.automatique),
        }),
      });
      if (response.status === 401) {
        setAuthToken(null); // jeton expiré : repli mock
      } else if (response.ok) {
        return await response.json();
      } else {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `Erreur: ${response.status}`);
      }
    } catch (error) {
      if (!(error instanceof ApiUnavailable)) throw error;
      console.warn('API indisponible — repli mock pour le signalement');
      realApiAvailable = false;
    }
  }

  // --- Repli mock ---
  console.info(`[MOCK] Publication ${postId} signalée : ${reason}`);
  return Promise.resolve({success: true});
}

/**
 * Récupère les commentaires d'une publication.
 * @param {number} postId Identifiant de la publication.
 * @return {Promise<Array<Object>>} Liste des commentaires.
 */
export async function getComments(postId) {
  // --- API réelle (MariaDB) ---
  if (await isRealApiAvailable()) {
    try {
      const response = await apiFetch(`/posts/${postId}/comments`);
      if (response.ok) {
        const rows = await response.json();
        return rows.map((c) => ({
          id: c.id,
          author: c.author,
          text: c.text,
          createdAt: timeAgo(c.createdAt),
        }));
      }
    } catch (error) {
      if (error instanceof ApiUnavailable) {
        realApiAvailable = false;
      } else {
        console.error('Échec de récupération des commentaires :', error);
      }
    }
  }

  // --- Repli mock ---
  const post = MOCK_POSTS.find((p) => p.id === postId);
  return Promise.resolve(post ? structuredClone(post.comments) : []);
}

/**
 * Ajoute un commentaire à une publication.
 * @param {number} postId Identifiant de la publication.
 * @param {string} text Contenu du commentaire.
 * @return {Promise<Object>} Le commentaire créé.
 */
export async function addComment(postId, text) {
  // --- API réelle (MariaDB) : session requise ---
  if (authToken && (await isRealApiAvailable())) {
    try {
      const response = await apiFetch(`/posts/${postId}/comments`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', ...authHeaders()},
        body: JSON.stringify({text}),
      });
      if (response.status === 401) {
        setAuthToken(null); // jeton expiré : repli mock
      } else if (response.ok) {
        const c = await response.json();
        return {id: c.id, author: c.author, text: c.text, createdAt: timeAgo(c.createdAt)};
      } else {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `Erreur: ${response.status}`);
      }
    } catch (error) {
      if (!(error instanceof ApiUnavailable)) throw error;
      console.warn('API indisponible — repli mock pour le commentaire');
      realApiAvailable = false;
    }
  }

  // --- Repli mock ---
  const post = MOCK_POSTS.find((p) => p.id === postId);
  if (!post) throw new Error('Publication introuvable');
  const newComment = {
    id: Date.now(),
    author: 'moi',
    text: text,
    createdAt: "À l'instant",
  };
  post.comments.push(newComment);
  return Promise.resolve(newComment);
}

// ============================================================
//  AUTHENTIFICATION
// ============================================================

/**
 * Connecte un utilisateur.
 * @param {string} username Nom d'utilisateur ou email.
 * @param {string} password Mot de passe.
 * @return {Promise<Object>} Utilisateur connecté.
 */
export async function loginUser(username, password) {
  // --- API réelle (MariaDB) ---
  if (await isRealApiAvailable()) {
    try {
      const response = await apiFetch('/auth/login', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({identifiant: username, motDePasse: password}),
      });
      if (response.status === 401) {
        throw new Error('Identifiants incorrects');
      }
      if (!response.ok) throw new Error(`Erreur: ${response.status}`);
      const data = await response.json();
      setAuthToken(data.token);
      currentUser = normalizeRealUser(data.user);
      localStorage.setItem('instaclone_user', currentUser.username);
      return {success: true, user: structuredClone(currentUser)};
    } catch (error) {
      if (!(error instanceof ApiUnavailable)) throw error;
      console.warn('API indisponible — repli mock pour la connexion');
      realApiAvailable = false;
    }
  }

  // --- Repli mock ---
  if (!username || !password) {
    throw new Error('Veuillez remplir tous les champs');
  }
  return Promise.resolve({
    success: true,
    user: {
      id: MOCK_USER.id,
      username: MOCK_USER.username,
      avatar: MOCK_USER.avatar,
    },
  });
}

/**
 * Inscrit un nouvel utilisateur.
 * @param {string} username Nom d'utilisateur (pseudonyme).
 * @param {string} name Nom complet (prénom + nom).
 * @param {string} password Mot de passe.
 * @param {string} email Adresse email.
 * @return {Promise<Object>} Utilisateur créé.
 */
export async function registerUser(username, name, password, email) {
  // --- API réelle (MariaDB) ---
  if (await isRealApiAvailable()) {
    try {
      // Découpe "Prenom Nom" en deux colonnes distinctes.
      const parts = (name || '').trim().split(/\s+/);
      const prenom = parts.shift() || username;
      const nom = parts.join(' ');

      const response = await apiFetch('/auth/register', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          pseudonyme: username,
          email,
          motDePasse: password,
          prenom,
          nom,
        }),
      });
      if (response.status === 409) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Pseudonyme ou email déjà utilisé');
      }
      if (response.status === 400) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Champs invalides');
      }
      if (!response.ok) throw new Error(`Erreur: ${response.status}`);
      const data = await response.json();
      setAuthToken(data.token);
      currentUser = normalizeRealUser(data.user);
      localStorage.setItem('instaclone_user', currentUser.username);
      return {success: true, user: structuredClone(currentUser)};
    } catch (error) {
      if (!(error instanceof ApiUnavailable)) throw error;
      console.warn('API indisponible — repli mock pour l\u2019inscription');
      realApiAvailable = false;
    }
  }

  // --- Repli mock ---
  if (!username || !name || !password) {
    throw new Error('Veuillez remplir tous les champs');
  }
  currentUser.username = username;
  currentUser.avatar = MOCK_USER.avatar;
  return Promise.resolve({
    success: true,
    user: {id: Date.now(), username, avatar: MOCK_USER.avatar},
  });
}

// ============================================================
//  PROFIL
// ============================================================

/**
 * Récupère l'utilisateur actuellement connecté.
 * @return {Promise<Object>} Données du profil.
 */
export async function getCurrentUser() {
  // --- API réelle (MariaDB) : jeton présent + serveur joignable ---
  if (authToken && (await isRealApiAvailable())) {
    try {
      const response = await apiFetch('/users/me', {
        headers: authHeaders(),
      });
      if (response.status === 401) {
        // Jeton expiré ou invalide : on l'efface et on retombe en mock.
        setAuthToken(null);
      } else if (response.ok) {
        const user = await response.json();
        currentUser = normalizeRealUser(user);
        localStorage.setItem('instaclone_user', currentUser.username);
        return structuredClone(currentUser);
      }
    } catch (error) {
      if (error instanceof ApiUnavailable) {
        realApiAvailable = false;
      } else {
        console.error('Échec de récupération du profil :', error);
      }
    }
  }

  // --- Repli mock ---
  return Promise.resolve(structuredClone({
    ...currentUser,
    friendsCount: mockFriendNames(currentUser.username).length,
  }));
}

/**
 * Récupère une publication par son identifiant.
 * @param {number} postId Identifiant de la publication.
 * @return {Promise<Object>} Les données fraîches du post.
 */
export async function getPostById(postId) {
  // --- API réelle (MariaDB) ---
  if (await isRealApiAvailable()) {
    try {
      const response = await apiFetch(`/posts/${postId}`, {
        headers: authHeaders(),
      });
      if (response.ok) {
        return mapRealPost(await response.json());
      }
      if (response.status === 404) {
        throw new Error('Publication introuvable');
      }
      throw new Error(`Erreur: ${response.status}`);
    } catch (error) {
      if (!(error instanceof ApiUnavailable)) throw error;
      realApiAvailable = false;
    }
  }

  // --- Repli mock ---
  const post = MOCK_POSTS.find((p) => p.id === postId);
  if (!post) throw new Error('Publication introuvable');
  return Promise.resolve(structuredClone(post));
}

/**
 * Republier une publication sur le profil de l'utilisateur actuel.
 * @param {number} postId Identifiant de la publication à republier.
 * @return {Promise<Object>} La nouvelle publication créée.
 */
export async function republishPost(postId) {
  // --- API réelle (MariaDB) : session requise ---
  if (authToken && (await isRealApiAvailable())) {
    try {
      const response = await apiFetch(`/posts/${postId}/republish`, {
        method: 'POST',
        headers: authHeaders(),
      });
      if (response.status === 401) {
        setAuthToken(null); // jeton expiré : repli mock
      } else if (response.ok) {
        return await response.json();
      } else {
        throw new Error(`Erreur: ${response.status}`);
      }
    } catch (error) {
      if (!(error instanceof ApiUnavailable)) throw error;
      console.warn('API indisponible — repli mock pour la republication');
      realApiAvailable = false;
    }
  }

  // --- Repli mock ---
  const originalPost = MOCK_POSTS.find((p) => p.id === postId);
  if (!originalPost) throw new Error('Publication introuvable');
  if (originalPost.republished) {
    return Promise.resolve({success: true, republished: true, alreadyRepublished: true});
  }
  originalPost.republished = true;
  const newPost = {
    id: Date.now(),
    author: currentUser.username,
    avatar: currentUser.avatar,
    mediaUrl: originalPost.mediaUrl,
    isVideo: originalPost.isVideo,
    caption: '🔄 Republié de ' + originalPost.author + ': ' + originalPost.caption,
    likesCount: 0,
    dislikesCount: 0,
    visibility: 'public',
    comments: [],
    createdAt: "À l'instant",
  };
  MOCK_POSTS.unshift(newPost);
  currentUser.posts.unshift(structuredClone(newPost));
  return Promise.resolve({
    success: true,
    post: newPost,
  });
}

/**
 * Met à jour le profil de l'utilisateur connecté.
 * @param {Object} profileData Données à mettre à jour.
 * @param {string} profileData.username Nom d'utilisateur.
 * @param {string=} profileData.name Nom complet.
 * @param {string=} profileData.bio Biographie.
 * @param {?string} profileData.avatar URL ou data URL de la photo
 *     (vide : l'image par défaut est affichée).
 * @param {string=} profileData.gender 'male', 'female', 'other' ou ''.
 * @param {boolean=} profileData.showGender Afficher le genre sur le profil.
 * @return {Promise<Object>} Utilisateur mis à jour.
 */
export async function updateProfile(profileData) {
  // --- API réelle (MariaDB) ---
  if (await isRealApiAvailable()) {
    // API joignable mais aucun jeton : l'utilisateur n'est pas connecté.
    // Enregistrer en mémoire donnerait un faux succès, on refuse.
    if (!authToken) {
      throw new Error('Vous devez être connecté pour modifier votre profil.');
    }

    try {
      // Le nom complet est facultatif : s'il est vide, on n'envoie ni prénom
      // ni nom, pour ne pas écraser les valeurs existantes en base.
      const nomComplet = (profileData.name || '').trim();
      const corps = {
        pseudonyme: profileData.username,
        bio: profileData.bio || '',
        photoProfil: profileData.avatar || null,
        gender: profileData.gender || '',
        showGender: Boolean(profileData.showGender),
      };

      if (nomComplet) {
        const parts = nomComplet.split(/\s+/);
        corps.prenom = parts.shift();
        corps.nom = parts.join(' ');
      }

      const response = await apiFetch('/users/me', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders(),
        },
        body: JSON.stringify(corps),
      });

      if (response.status === 401) {
        setAuthToken(null);
        throw new Error(
          'Votre session a expiré. Reconnectez-vous pour enregistrer vos modifications.',
        );
      }

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `Erreur ${response.status}`);
      }

      const data = await response.json();
      currentUser = normalizeRealUser(data.user);
      return {success: true, user: structuredClone(currentUser)};
    } catch (error) {
      if (!(error instanceof ApiUnavailable)) throw error;
      console.warn('API indisponible — repli mock pour la mise à jour');
      realApiAvailable = false;
    }
  }

  // --- Repli mock ---
  if (!profileData.username) {
    throw new Error('Veuillez remplir tous les champs obligatoires');
  }
  currentUser.username = profileData.username;
  currentUser.avatar = profileData.avatar || DEFAULT_AVATAR;
  if (profileData.name !== undefined) currentUser.name = profileData.name;
  if (profileData.bio !== undefined) currentUser.bio = profileData.bio;
  currentUser.gender = profileData.gender || '';
  currentUser.showGender = Boolean(profileData.showGender);
  return Promise.resolve({
    success: true,
    user: structuredClone(currentUser),
  });
}

// ============================================================
//  TENDANCES / EXPLORER
// ============================================================

/**
 * Récupère les publications tendance.
 * @return {Promise<Array<Object>>} Liste des publications tendance.
 */
export async function getTrendingPosts() {
  // --- API réelle (MariaDB) ---
  if (await isRealApiAvailable()) {
    try {
      const response = await apiFetch('/posts/trending', {
        headers: authHeaders(),
      });
      if (response.ok) {
        const rows = await response.json();
        return rows.map(mapRealPost);
      }
      console.error('Échec de récupération des tendances :', response.status);
    } catch (error) {
      if (error instanceof ApiUnavailable) {
        realApiAvailable = false;
      } else {
        console.error('Échec de récupération des tendances :', error);
      }
    }
  }

  // --- Repli mock ---
  return Promise.resolve(structuredClone(MOCK_TRENDING_POSTS));
}

/**
 * Récupère les hashtags populaires.
 * @return {Promise<Array<Object>>} Liste des hashtags.
 */
export async function getHashtags() {
  // --- API réelle (MariaDB) ---
  if (await isRealApiAvailable()) {
    try {
      const response = await apiFetch('/hashtags');
      if (response.ok) {
        return await response.json();
      }
    } catch (error) {
      if (error instanceof ApiUnavailable) {
        realApiAvailable = false;
      } else {
        console.error('Échec de récupération des hashtags :', error);
      }
    }
  }

  // --- Repli mock ---
  return Promise.resolve(structuredClone(MOCK_HASHTAGS));
}

/**
 * Recherche globale : profils, hashtags et publications.
 * @param {string} query Terme de recherche (texte libre ou #hashtag).
 * @return {Promise<Object>} Résultats {users, hashtags, posts}.
 */
export async function searchAll(query) {
  const q = (query || '').toLowerCase().trim();
  if (!q) {
    return Promise.resolve({users: [], hashtags: [], posts: []});
  }

  const realAvailable = await isRealApiAvailable();

  // --- Utilisateurs : API réelle (MariaDB) avec repli mock ---
  let users = null;
  if (realAvailable) {
    try {
      const response = await apiFetch(
        `/users/search?q=${encodeURIComponent(q)}`,
      );
      if (response.ok) {
        const data = await response.json();
        users = data.users.map((u) => ({
          ...u,
          avatar: u.avatar || DEFAULT_AVATAR,
        }));
      }
    } catch (error) {
      if (error instanceof ApiUnavailable) {
        realApiAvailable = false;
      } else {
        console.error('Échec de la recherche utilisateurs :', error);
      }
    }
  }

  // --- Publications : API réelle (MariaDB) avec repli mock ---
  let posts = null;
  if (realAvailable) {
    try {
      const response = await apiFetch(
        `/posts/search?q=${encodeURIComponent(q)}`,
        {headers: authHeaders()},
      );
      if (response.ok) {
        posts = (await response.json()).map(mapRealPost);
      }
    } catch (error) {
      if (error instanceof ApiUnavailable) {
        realApiAvailable = false;
      } else {
        console.error('Échec de la recherche publications :', error);
      }
    }
  }

  // --- Hashtags : API réelle (MariaDB) avec repli mock ---
  let hashtags = null;
  if (realAvailable) {
    try {
      const response = await apiFetch('/hashtags');
      if (response.ok) {
        const all = await response.json();
        const tagQuery = q.replace(/^#/, '');
        hashtags = all.filter((h) =>
          h.tag.toLowerCase().includes(tagQuery),
        );
      }
    } catch (error) {
      if (error instanceof ApiUnavailable) {
        realApiAvailable = false;
      } else {
        console.error('Échec de la recherche hashtags :', error);
      }
    }
  }

  // --- Replis mock ---
  if (users === null) {
    const usersMap = new Map();
    for (const post of MOCK_POSTS) {
      if (!usersMap.has(post.author)) {
        usersMap.set(post.author, {
          username: post.author,
          avatar: post.avatar,
          postsCount: MOCK_POSTS.filter((p) => p.author === post.author).length,
        });
      }
    }
    users = [...usersMap.values()].filter((u) =>
      u.username.toLowerCase().includes(q.replace(/^#/, '')),
    );
  }

  if (hashtags === null) {
    const tagQuery = q.replace(/^#/, '');
    hashtags = MOCK_HASHTAGS.filter((h) =>
      h.tag.toLowerCase().includes(tagQuery),
    );
  }

  if (posts === null) {
    posts = MOCK_POSTS.filter((p) =>
      p.author.toLowerCase().includes(q) ||
      (p.caption || '').toLowerCase().includes(q),
    );
  }

  return {users, hashtags, posts};
}

// ============================================================
//  AMIS & PROFILS PUBLICS
// ============================================================

/**
 * Récupère la liste des pseudonymes des utilisateurs.
 * @return {Promise<Array<string>>} Pseudonymes.
 */
export async function getUsers() {
  // --- API réelle (MariaDB) ---
  if (await isRealApiAvailable()) {
    try {
      const response = await apiFetch('/users');
      if (response.ok) {
        return await response.json();
      }
    } catch (error) {
      if (error instanceof ApiUnavailable) {
        realApiAvailable = false;
      } else {
        console.error('Échec du chargement des utilisateurs :', error);
      }
    }
  }

  // --- Repli mock : auteurs des publications ---
  const authors = [...new Set(MOCK_POSTS.map((p) => p.author))];
  return Promise.resolve(authors);
}

/**
 * Récupère la liste d'amis (abonnements) de l'utilisateur.
 * @return {Promise<Array<string>>} Pseudonymes suivis.
 */
export async function getFriendsList() {
  return getUsers();
}

/**
 * Mode mock : pseudonymes des « amis » d'un utilisateur (les autres auteurs).
 * @param {string} self Pseudonyme de l'utilisateur concerné.
 * @return {Array<string>} Pseudonymes.
 */
function mockFriendNames(self) {
  return [...new Set(MOCK_POSTS.map((p) => p.author))]
    .filter((author) => author !== self);
}

/**
 * Récupère la liste d'amis (demandes acceptées) d'un utilisateur.
 * @param {string=} username Pseudonyme consulté ; sans argument, les amis
 *     de l'utilisateur connecté.
 * @return {Promise<Array<{username: string, avatar: string}>>} Amis.
 */
export async function getFriends(username) {
  // --- API réelle (MariaDB) ---
  if (await isRealApiAvailable()) {
    try {
      const response = username ?
        await apiFetch(`/users/${encodeURIComponent(username)}/friends`) :
        authToken ?
          await apiFetch('/users/me/friends', {headers: authHeaders()}) :
          null;
      if (response && response.ok) {
        const friends = await response.json();
        return friends.map((f) => ({
          username: f.username,
          avatar: f.avatar || DEFAULT_AVATAR,
        }));
      }
    } catch (error) {
      if (error instanceof ApiUnavailable) {
        realApiAvailable = false;
      } else {
        console.error("Échec du chargement de la liste d'amis :", error);
      }
    }
  }

  // --- Repli mock : les autres auteurs connus ---
  const self = username || currentUser.username;
  return mockFriendNames(self).map((author) => {
    const post = MOCK_POSTS.find((p) => p.author === author);
    return {username: author, avatar: (post && post.avatar) || DEFAULT_AVATAR};
  });
}

/**
 * Récupère le profil public d'un utilisateur (ses publications,
 * statistiques…). Permet la consultation des profils d'autrui via
 * #/profile?user=pseudonyme.
 * @param {string} username Pseudonyme consulté.
 * @return {Promise<Object>} Profil au format front.
 */
/**
 * S'abonne à un utilisateur.
 * @param {string} username Pseudonyme du compte à suivre.
 * @return {Promise<{following: boolean, followersCount: number}>} Nouvel état.
 */
export async function followUser(username) {
  if (authToken && (await isRealApiAvailable())) {
    try {
      const response = await apiFetch(
        `/users/${encodeURIComponent(username)}/follow`,
        {method: 'POST', headers: authHeaders()},
      );
      if (response.status === 401) {
        setAuthToken(null);
        throw new Error('Votre session a expiré. Reconnectez-vous.');
      }
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `Erreur ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      if (!(error instanceof ApiUnavailable)) throw error;
      realApiAvailable = false;
    }
  }

  // Repli mock : on garde l'état localement.
  const abonnements = new Set(
    JSON.parse(localStorage.getItem('instaclone_following') || '[]'),
  );
  abonnements.add(username);
  localStorage.setItem('instaclone_following', JSON.stringify([...abonnements]));
  return {success: true, following: true, followersCount: 0};
}

/**
 * Se désabonne d'un utilisateur.
 * @param {string} username Pseudonyme du compte à ne plus suivre.
 * @return {Promise<{following: boolean, followersCount: number}>} Nouvel état.
 */
export async function unfollowUser(username) {
  if (authToken && (await isRealApiAvailable())) {
    try {
      const response = await apiFetch(
        `/users/${encodeURIComponent(username)}/follow`,
        {method: 'DELETE', headers: authHeaders()},
      );
      if (response.status === 401) {
        setAuthToken(null);
        throw new Error('Votre session a expiré. Reconnectez-vous.');
      }
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `Erreur ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      if (!(error instanceof ApiUnavailable)) throw error;
      realApiAvailable = false;
    }
  }

  const abonnements = new Set(
    JSON.parse(localStorage.getItem('instaclone_following') || '[]'),
  );
  abonnements.delete(username);
  localStorage.setItem('instaclone_following', JSON.stringify([...abonnements]));
  return {success: true, following: false, followersCount: 0};
}

export async function getUserProfile(username) {
  // --- API réelle (MariaDB) ---
  if (await isRealApiAvailable()) {
    try {
      // Le jeton est nécessaire : sans lui, le serveur ne peut pas dire si
      // l'utilisateur connecté suit déjà ce profil (champ isFollowing).
      const response = await apiFetch(
        `/users/${encodeURIComponent(username)}`,
        {headers: authHeaders()},
      );
      if (response.ok) {
        const user = await response.json();
        return {
          ...user,
          avatar: user.avatar || DEFAULT_AVATAR,
          gender: user.gender || '',
          showGender: Boolean(user.showGender),
          isFollowing: Boolean(user.isFollowing),
          posts: (user.posts || []).map((p) => ({...p})),
        };
      }
      // 404 : utilisateur inconnu côté base → repli mock.
    } catch (error) {
      if (error instanceof ApiUnavailable) {
        realApiAvailable = false;
      } else {
        console.error('Échec de récupération du profil utilisateur :', error);
      }
    }
  }

  // --- Repli mock : reconstruit le profil depuis les données simulées ---
  const authoredPosts = [...MOCK_POSTS, ...MOCK_TRENDING_POSTS].filter(
    (post) => post.author === username,
  );
  // Un même post peut figurer à la fois dans le fil et dans les tendances.
  const posts = authoredPosts.filter(
    (post, index) => authoredPosts.findIndex((item) => item.id === post.id) === index,
  );
  const conversation = MOCK_CONVERSATIONS.find((conv) => conv.name === username);
  const hasCommented = MOCK_POSTS.some((post) =>
    post.comments.some((comment) => comment.author === username),
  );

  if (posts.length === 0 && !conversation && !hasCommented) {
    throw new Error('Utilisateur introuvable');
  }

  const postWithAvatar = posts.find((post) => post.avatar);
  const avatar =
    (postWithAvatar && postWithAvatar.avatar) ||
    (conversation && conversation.avatar) ||
    DEFAULT_AVATAR;

  return Promise.resolve(
    structuredClone({
      username,
      name: '',
      avatar,
      bio: '',
      gender: '',
      showGender: false,
      postsCount: posts.length,
      followersCount: 0,
      followingCount: 0,
      friendsCount: mockFriendNames(username).length,
      posts,
    }),
  );
}

/**
 * Récupère les publications où l'utilisateur est identifié (@pseudo).
 * @param {string} username Pseudonyme recherché.
 * @return {Promise<Array<Object>>} Publications concernées.
 */
export async function getTaggedPosts(username) {
  const mention = new RegExp(`(^|\\s)@${username}(?=\\s|$|[.,!?])`, 'i');
  return Promise.resolve(
    structuredClone(MOCK_POSTS.filter((post) => mention.test(post.caption || ''))),
  );
}

/**
 * Enregistre ou retire une publication des favoris.
 * @param {number} postId Identifiant de la publication.
 * @param {boolean} saved État souhaité.
 * @return {Promise<Object>} Nouvel état.
 */
export async function toggleSavedPost(postId, saved) {
  const post = MOCK_POSTS.find((item) => item.id === postId);
  const savedIndex = MOCK_SAVED_POSTS.findIndex((item) => item.id === postId);

  if (saved && savedIndex === -1) {
    const source = post || currentUser.posts.find((item) => item.id === postId);
    if (!source) throw new Error('Publication introuvable');
    MOCK_SAVED_POSTS.push(structuredClone(source));
  } else if (!saved && savedIndex !== -1) {
    MOCK_SAVED_POSTS.splice(savedIndex, 1);
  }

  if (post) post.saved = saved;
  return Promise.resolve({saved});
}

// ============================================================
//  SUPPORT & COMPTE
// ============================================================

/**
 * Signale un problème technique.
 * @param {Object} data {subject, description}.
 * @return {Promise<Object>} Résultat avec identifiant de ticket.
 */
export async function reportIssue({subject, description}) {
  if (!subject || !description) {
    throw new Error('Veuillez remplir tous les champs');
  }
  const ticketId = `PB-${Date.now().toString().slice(-6)}`;
  console.info(`[MOCK] Signalement "${subject}" enregistré (${ticketId}) : ${description}`);
  return Promise.resolve({success: true, ticketId});
}

/**
 * Contacte le support.
 * @param {Object} data {subject, message}.
 * @return {Promise<Object>} Résultat.
 */
export async function contactSupport({subject, message}) {
  if (!subject || !message) {
    throw new Error('Veuillez remplir tous les champs');
  }
  console.info(`[MOCK] Message support "${subject}" : ${message}`);
  return Promise.resolve({success: true});
}

/**
 * Envoie une suggestion d'amélioration.
 * @param {string} message Contenu de la suggestion.
 * @return {Promise<Object>} Résultat.
 */
export async function sendSuggestion(message) {
  if (!message) {
    throw new Error('Veuillez écrire votre suggestion');
  }
  console.info(`[MOCK] Suggestion reçue : ${message}`);
  return Promise.resolve({success: true});
}

/**
 * Récupère l'historique d'activité du compte.
 * @return {Promise<Array<Object>>} Activités récentes.
 */
export async function getAccountActivity() {
  return Promise.resolve(structuredClone(MOCK_ACTIVITY));
}

/**
 * Bascule le compte en mode restreint (ou actif).
 * @param {boolean} restricted État souhaité.
 * @return {Promise<Object>} Résultat.
 */
export async function setAccountRestricted(restricted) {
  currentUser.accountStatus = restricted ? 'restricted' : 'active';
  return Promise.resolve({success: true, user: structuredClone(currentUser)});
}

/**
 * Désactive le compte de l'utilisateur connecté.
 * @return {Promise<Object>} Résultat.
 */
export async function deactivateAccount() {
  currentUser.accountStatus = 'deactivated';
  return Promise.resolve({success: true});
}

// ============================================================
//  MESSAGERIE
// ============================================================

/**
 * Récupère la liste des conversations (repli hors Socket.io).
 * @return {Promise<Array<Object>>} Liste des conversations.
 */
export async function getConversations() {
  return Promise.resolve(structuredClone(MOCK_CONVERSATIONS));
}

/**
 * Envoie un message dans une conversation (repli hors Socket.io).
 * @param {number} conversationId Identifiant de la conversation.
 * @param {string} text Contenu du message.
 * @return {Promise<Object>} Le message envoyé.
 */
export async function sendMessage(conversationId, text) {
  const conv = MOCK_CONVERSATIONS.find((c) => c.id === conversationId);
  if (!conv) throw new Error('Conversation introuvable');
  const newMessage = {
    id: Date.now(),
    sender: 'me',
    text: text,
    createdAt: "À l'instant",
  };
  conv.messages.push(newMessage);
  return Promise.resolve(newMessage);
}

// ============================================================
//  DEMANDE POUR DEVENIR MODÉRATEUR
// ============================================================

/** Demande simulée en mode mock (null : aucune demande). */
let mockDemandeModerateur = null;

/**
 * Rôle de l'utilisateur connecté et sa dernière demande pour devenir modérateur.
 * @return {Promise<{role: string, demande: ?Object}>} demande : {statut,
 *     date_demande, date_traitement}, ou null s'il n'en a jamais fait.
 */
export async function getMyModeratorRequest() {
  // --- API réelle (MariaDB) : session requise ---
  if (authToken && (await isRealApiAvailable())) {
    try {
      const response = await apiFetch('/users/me/moderator-request', {headers: authHeaders()});
      if (response.status === 401) {
        setAuthToken(null); // jeton expiré : repli mock
      } else if (response.ok) {
        return await response.json();
      } else {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `Erreur: ${response.status}`);
      }
    } catch (error) {
      if (!(error instanceof ApiUnavailable)) throw error;
      console.warn('API indisponible — repli mock pour la demande de modérateur');
      realApiAvailable = false;
    }
  }

  // --- Repli mock ---
  return {role: 'user', demande: mockDemandeModerateur};
}

/**
 * Envoie une demande pour devenir modérateur.
 * @param {string} motivation Motivation (20 à 1000 caractères).
 * @return {Promise<Object>} Résultat.
 */
export async function requestModerator(motivation) {
  // --- API réelle (MariaDB) : session requise ---
  if (authToken && (await isRealApiAvailable())) {
    try {
      const response = await apiFetch('/users/me/moderator-request', {
        method: 'POST',
        headers: {'Content-Type': 'application/json', ...authHeaders()},
        body: JSON.stringify({motivation}),
      });
      if (response.status === 401) {
        // Pas de repli mock ici : la demande ne serait pas réellement envoyée.
        setAuthToken(null);
        throw new Error('Session expirée : reconnectez-vous puis renvoyez la demande.');
      } else if (response.ok) {
        return await response.json();
      } else {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `Erreur: ${response.status}`);
      }
    } catch (error) {
      if (!(error instanceof ApiUnavailable)) throw error;
      console.warn('API indisponible — repli mock pour la demande de modérateur');
      realApiAvailable = false;
    }
  }

  // --- Repli mock ---
  if (mockDemandeModerateur?.statut === 'en_attente') {
    throw new Error('Vous avez déjà une demande en attente.');
  }
  mockDemandeModerateur = {
    statut: 'en_attente',
    date_demande: new Date().toISOString(),
    date_traitement: null,
  };
  console.info(`[MOCK] Demande pour devenir modérateur : ${motivation}`);
  return {success: true};
}
