---
sidebar_position: 5
---

# Référence de l'API REST

Cette page recense l'ensemble des points de terminaison (*endpoints*) HTTP exposés par les deux services back-end de **LifeInvader**, accessibles via le reverse proxy Apache (`https://localhost/api/...`) ou directement en local sur leurs ports respectifs.

---

## 1. Conventions générales et authentification

### Points d'entrée

* **Via Apache (recommandé) :** `https://localhost/api/...`
* **Accès local direct (`Backend-API`) :** `http://127.0.0.1:3001`
* **Accès local direct (`Backend-messagerie`) :** `http://127.0.0.1:3000`

### Authentification par jeton (`Bearer Token`)

Les routes protégées exigent un jeton signé HMAC (obtenu via `/api/auth/login` ou `/api/auth/register`) transmis dans l'en-tête HTTP `Authorization` :

```http
Authorization: Bearer <votre_jeton_hmac>
```

| Niveau d'accès | Signification |
|---|---|
| **Public** | Accessible sans jeton. |
| **Optionnel** | Accessible sans jeton ; si un jeton valide est fourni, enrichit la réponse (ex. état `liked` / `disliked`). |
| **Requis (`Bearer`)** | Rejette la requête en `401 Non authentifié` en l'absence de jeton valide. |

### Codes de statut HTTP standards

| Code | Signification | Cas d'usage |
|---|---|---|
| `200 OK` | Succès | Lecture, mise à jour ou action validée. |
| `201 Created` | Ressource créée | Inscription, nouvelle publication ou nouveau commentaire. |
| `400 Bad Request` | Requête invalide | Champs obligatoires manquants, mot de passe < 6 caractères, fichier absent. |
| `401 Unauthorized` | Non authentifié | Jeton manquant, expiré, altéré ou identifiants de connexion invalides. |
| `404 Not Found` | Introuvable | Utilisateur, publication ou groupe inexistant. |
| `409 Conflict` | Conflit | Pseudonyme ou adresse e-mail déjà enregistré en base. |
| `500 Internal Server Error` | Erreur serveur | Erreur SQL ou échec de traitement côté Node.js. |

---

# 2. API Principale — `Backend-API` (Port `3001`)

### Authentification (`/api/auth`)

| Méthode | Route | Auth | Paramètres / Corps (`JSON`) | Réponse type |
|---|---|---|---|---|
| `GET` | `/api/auth/ping` | Public | *Aucun* | `200` : `{"status": "ok", "service": "instaclone-api", "database": "PhotoVideo"}` |
| `POST` | `/api/auth/register` | Public | `{"pseudonyme", "email", "motDePasse", "prenom?", "nom?"}` | `201` : `{"token": "...", "user": {...}}` |
| `POST` | `/api/auth/login` | Public | `{"identifiant", "motDePasse"}` *(pseudo ou email)* | `200` : `{"token": "...", "user": {...}}` |

### Utilisateurs et Profils (`/api/users`)

| Méthode | Route | Auth | Paramètres / Corps (`JSON`) | Réponse type |
|---|---|---|---|---|
| `GET` | `/api/users` | Public | *Aucun* | `200` : `["pseudo1", "pseudo2", ...]` |
| `GET` | `/api/users/search?q=` | Public | Query `q` (terme recherché, max 20 résultats) | `200` : `{"users": [{"username", "avatar", "postsCount"}]}` |
| `GET` | `/api/users/me` | **Requis** | *Aucun* | `200` : Profil complet, statistiques et liste `posts` |
| `PUT` | `/api/users/me` | **Requis** | `{"pseudonyme", "prenom?", "nom?", "bio?", "photoProfil?"}` | `200` : `{"success": true, "user": {...}}` |
| `GET` | `/api/users/:pseudonyme` | Public | Paramètre URL `:pseudonyme` | `200` : Profil public, compteurs et publications actives |
| `GET` | `/api/users/media/:fichier` | Public | Nom de fichier UUID (ex. `f47ac10b-...jpg`) | Fichier image ou vidéo servi en statique |

### Publications (`/api/posts`)

| Méthode | Route | Auth | Paramètres / Corps | Réponse type |
|---|---|---|---|---|
| `GET` | `/api/posts` | Optionnel | *Aucun* (fil d'actualité, 50 derniers posts visibles) | `200` : Tableau d'objets `Post` |
| `GET` | `/api/posts/trending` | Optionnel | *Aucun* (top 20 des posts publics triés par likes) | `200` : Tableau d'objets `Post` |
| `GET` | `/api/posts/search?q=` | Optionnel | Query `q` (recherche par légende, auteur ou `#hashtag`) | `200` : Tableau d'objets `Post` (max 20) |
| `GET` | `/api/posts/:id` | Optionnel | Paramètre URL `:id` (ID de la publication) | `200` : Objet `Post` détaillé |
| `POST` | `/api/posts` | **Requis** | `multipart/form-data` : fichier `media` (max 20 Mo), `caption?`, `visibility?` (`"public"` ou `"friends"`) | `201` : Objet `Post` créé avec URL UUID et hashtags liés |

#### Exemple d'objet `Post` retourné par l'API

```json
{
  "id": 12,
  "author": "michael_desanta",
  "avatar": null,
  "mediaUrl": "/api/users/media/f47ac10b-58cc-4372-a567-0e02b2c3d479.jpg",
  "isVideo": false,
  "caption": "Vue sur Vinewood #LosSantos",
  "createdAt": "2026-11-30T11:30:00.000Z",
  "visibility": "public",
  "likesCount": 4,
  "dislikesCount": 0,
  "liked": true,
  "disliked": false,
  "comments": [],
  "hashtags": ["#LosSantos"]
}
```

### Interactions et Modération (`/api/posts/:id/...`)

| Méthode | Route | Auth | Corps (`JSON`) | Réponse type |
|---|---|---|---|---|
| `POST` | `/api/posts/:id/like` | **Requis** | `{"like": true \| false}` | `200` : `{"likesCount", "dislikesCount", "liked", "disliked"}` |
| `POST` | `/api/posts/:id/dislike` | **Requis** | `{"dislike": true \| false}` | `200` : `{"likesCount", "dislikesCount", "liked", "disliked"}` |
| `POST` | `/api/posts/:id/share` | Optionnel | *Aucun* (incrémente `nombre_repost`) | `200` : `{"success": true, "shareUrl": "..."}` |
| `POST` | `/api/posts/:id/republish` | **Requis** | *Aucun* (enregistre dans `Repartager`) | `200` : `{"success": true}` |
| `POST` | `/api/posts/:id/report` | **Requis** | `{"motif": "Contenu inapproprié"}` | `200` : `{"success": true}` |

### Commentaires et Hashtags

| Méthode | Route | Auth | Paramètres / Corps (`JSON`) | Réponse type |
|---|---|---|---|---|
| `GET` | `/api/posts/:id/comments` | Public | Paramètre URL `:id` | `200` : `[{"id", "author", "text", "createdAt"}]` |
| `POST` | `/api/posts/:id/comments` | **Requis** | `{"text": "Super photo !"}` | `201` : `{"id", "author", "text", "createdAt"}` |
| `GET` | `/api/hashtags` | Public | *Aucun* | `200` : `[{"tag": "#LosSantos", "count": 5}]` |

---

## 3. API Messagerie — `Backend-messagerie` (Port `3000`)

En complément des événements temps réel **Socket.io** (détaillés dans la page [WebSockets](./websockets.md)), le serveur de messagerie expose des routes REST pour l'initialisation des salons, l'historique et l'envoi de fichiers volumineux (jusqu'à `200 Mo`).

### Conversations et Groupes

| Méthode | Route | Paramètres / Corps | Réponse type |
|---|---|---|---|
| `GET` | `/` | *Aucun* (vérification de disponibilité) | `200` : `{"status": "ok", "message": "API Messagerie SAE502 en cours d execution"}` |
| `GET` | `/api/utilisateurs` | *Aucun* | `200` : Liste des pseudonymes enregistrés dans SQLite |
| `GET` | `/api/conversations/:pseudonyme` | Paramètre URL `:pseudonyme` | `200` : Liste des salons (`DM` ou `GROUPE`) avec dernier message |
| `POST` | `/api/dm` | `JSON` : `{"pseudo1", "pseudo2"}` | `200` : `{"idGroupe": 4512, "conv": {...}}` |
| `POST` | `/api/groupe` | `JSON` : `{"createur", "membres": [...]}` | `200` : `{"idGroupe": 7821, "conv": {...}}` |
| `GET` | `/api/groupe/:idGroupe/details` | Paramètre URL `:idGroupe` | `200` : `{"nom_groupe", "photo_groupe", "membres", "media"}` |
| `DELETE` | `/api/conversations/:idGroupe` | `JSON` : `{"pseudonyme"}` | `200` : `{"success": true}` (retire l'utilisateur du groupe) |

### Messages, Historique et Médias de chat

| Méthode | Route | Paramètres / Corps | Réponse type |
|---|---|---|---|
| `GET` | `/api/messages/:idGroupe` | Paramètre URL `:idGroupe` | `200` : Historique complet des messages du salon avec réactions |
| `GET` | `/api/message-history/:idMessage` | Paramètre URL `:idMessage` | `200` : Les 3 dernières versions éditées du message |
| `POST` | `/api/upload` | `multipart/form-data` : `media`, `pseudonyme`, `idGroupe`, `mediaType`, `replyData?` | `200` : `{"success": true, "message": {...}}` + diffusion Socket.io |
| `POST` | `/api/upload-group-photo` | `multipart/form-data` : `photo`, `idGroupe` | `200` : `{"success": true, "photo": "/uploads/<uuid>"}` |
| `GET` | `/uploads/:fichier` | Nom de fichier UUID | Image, vidéo ou message vocal servi en statique |
