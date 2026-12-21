---
sidebar_position: 9
---

# Sécurité

**Responsable** : Guillaume

Cette page décrit les mesures de sécurité mises en place dans **LifeInvader** : authentification, contrôle d'accès, protection des données, sécurisation des fichiers envoyés, HTTPS et modération. Elle se termine par les **limites connues**, pour documenter l'état réel du projet plutôt qu'un fonctionnement idéalisé.

## 1. Vue d'ensemble

| Domaine | Mesure | Où |
| --- | --- | --- |
| Mots de passe | Hachage et salage **bcrypt** (coût 10) | `backend-api/auth.js` |
| Sessions | Jeton signé **HMAC-SHA256**, valide 24 h | `backend-api/auth.js` |
| Autorisations | Middlewares `authRequired`, `authOptional`, rôles `user` / `moderateur` / `admin` | `server.js`, `admin-routes.js` |
| Injections SQL | Requêtes **préparées** exclusivement | `db.js`, `bdd.js` |
| XSS | Échappement HTML côté client, validation des champs côté serveur | `escapeHtml()`, `validerProfil()` |
| Fichiers envoyés | Renommage **UUID v4**, liste blanche d'extensions, limites de taille | `upload-utils.js` |
| Transport | **HTTPS** avec autorité de certification locale | Apache |
| Modération | Signalements, masquage, bannissement, détection d'images | `admin-routes.js`, `moderation.js` |

## 2. Authentification

### Hachage des mots de passe

Les mots de passe ne sont **jamais stockés en clair** ni renvoyés par l'API. Ils sont hachés avec `bcryptjs` (sel aléatoire intégré, coût 10) à l'inscription :

```js
export function hashPassword(password) {
  return bcrypt.hash(password, 10);
}

export function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}
```

À la connexion, le serveur compare le mot de passe saisi au hash stocké. Le message d'erreur est volontairement identique que l'identifiant ou le mot de passe soit faux (`Identifiants incorrects`, code `401`), pour ne pas révéler quels comptes existent.

### Jeton de session

À la connexion, le serveur délivre un jeton de la forme :

```text
userId.expiration.signature
```

La signature est un **HMAC-SHA256** calculé avec un secret connu du seul serveur. Le jeton est donc vérifiable **sans état** : il survit à un redémarrage du serveur et il n'y a pas de table de sessions.

| Contrôle | Détail |
| --- | --- |
| Intégrité | La signature est recalculée à chaque requête |
| Comparaison | `crypto.timingSafeEqual`, qui évite les attaques par mesure du temps de réponse |
| Expiration | 24 heures (`tokenTtlHours`), vérifiée côté serveur |
| Format | Tout jeton mal formé ou altéré est refusé (`null`) |

Le client envoie le jeton dans l'en-tête `Authorization: Bearer <jeton>`.

## 3. Contrôle d'accès

### Niveaux d'accès

| Middleware | Comportement |
| --- | --- |
| `authRequired` | Rejette en `401 Non authentifié` sans jeton valide |
| `authOptional` | Laisse passer, mais identifie l'utilisateur s'il fournit un jeton valide (état `liked`, profil suivi…) |
| `requireModOrAdmin` | `401` sans jeton, `403` si le rôle n'est ni `moderateur` ni `admin` |
| `requireAdmin` | `401` sans jeton, `403` si le rôle n'est pas `admin` |

:::info Le rôle n'est jamais déclaré par le client
Le rôle est **relu en base** à chaque requête d'administration, à partir de l'identifiant contenu dans le jeton. Un utilisateur ne peut donc pas s'attribuer un rôle en modifiant une requête ou le stockage du navigateur.
:::

### Répartition des droits

| Action | Utilisateur | Modérateur | Administrateur |
| --- | :---: | :---: | :---: |
| Publier, commenter, liker, signaler | Oui | Oui | Oui |
| Consulter les signalements, masquer ou supprimer un contenu | Non | Oui | Oui |
| Bannir, lever un bannissement | Non | Non | Oui |
| Changer le rôle d'un compte, traiter les demandes de modération | Non | Non | Oui |

### Règles de protection supplémentaires

- Un compte **administrateur ne peut pas être banni** (réponse `403`), même par un autre administrateur.
- La **demande pour devenir modérateur** est validée côté serveur : motivation de 20 à 1000 caractères, une seule demande en attente par compte, refus si le compte est déjà modérateur ou administrateur.
- Le changement de rôle n'accepte qu'une **liste blanche** : `user`, `moderateur`, `admin`.
- La suppression d'une publication est une **suppression logique** (`est_supprimer = 1`) : la trace est conservée pour l'audit.

## 4. Protection contre les injections SQL

Toutes les requêtes, MariaDB comme SQLite, utilisent des **paramètres liés** : aucune donnée utilisateur n'est concaténée dans le texte SQL.

```js
// MariaDB (mysql2)
const [rows] = await db.query(
  'SELECT id_utilisateur FROM Utilisateur WHERE pseudonyme = ? OR email = ?',
  [pseudonyme, email],
);

// SQLite (sqlite / sqlite3)
const user = await database.get(
  'SELECT id_utilisateur FROM Utilisateur WHERE pseudonyme = ?',
  [pseudonyme],
);
```

Les seules chaînes SQL construites dynamiquement sont les listes de `?` pour les clauses `IN (...)`, générées à partir du **nombre** d'éléments et non de leur contenu.

Côté base, `PRAGMA foreign_keys = ON` est activé à l'ouverture de SQLite, et les contraintes `UNIQUE` sur `pseudonyme` et `email` garantissent l'unicité même en cas de requêtes simultanées.

## 5. Protection contre le XSS

Le XSS consiste à faire exécuter du JavaScript dans le navigateur d'un autre utilisateur, par exemple via un pseudo ou un commentaire piégé.

| Couche | Mesure |
| --- | --- |
| Affichage | Toute donnée venant du serveur est passée par `escapeHtml()` avant injection dans le HTML |
| Pseudonyme | Caractères autorisés : lettres, chiffres, point, tiret, underscore (50 max) |
| Champs du profil | Caractères de contrôle supprimés, longueurs limitées (prénom, nom : 50, bio : 500) |
| Photo de profil | Uniquement une URL `http(s)` ou une image `data:image/(png\|jpeg\|webp\|gif);base64` de 300 000 caractères au plus |

```js
const AVATAR_URL_VALIDE =
  /^(https?:\/\/[^\s"'<>]+|data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+)$/i;
```

:::warning Pourquoi valider l'avatar
Une chaîne libre pour la photo de profil permettrait d'injecter des attributs HTML (`" onerror="…`) dans toutes les pages qui l'affichent : c'est un **XSS stocké**. La validation par expression régulière côté serveur le rend impossible, quel que soit le client utilisé.
:::

## 6. Sécurité des fichiers envoyés

L'envoi de photos, vidéos et messages vocaux est un vecteur d'attaque classique. Trois barrières s'appliquent avant toute écriture sur disque (`upload-utils.js`).

1. **Renommage systématique en UUID v4.** Le nom d'origine n'est jamais conservé : `photo de vacances.JPG` devient `f47ac10b-58cc-4372-a567-0e02b2c3d479.jpg`. Cela évite les écrasements, les noms piégés (`shell.php`) et l'énumération séquentielle des médias (faille **IDOR**).
2. **Liste blanche par catégorie.** Le nom est réduit à son dernier segment (`path.basename`, ce qui neutralise `../../`), puis l'extension est comparée à une liste autorisée (`image`, `video`, `audio`). À défaut, le type MIME est utilisé, et sinon le fichier est refusé.
3. **Validation à la lecture.** `nomDeFichierValide()` rejette tout nom contenant `..`, `/` ou `\`.

| Service | Types acceptés | Taille maximale |
| --- | --- | --- |
| `backend-api` | Image, vidéo (MIME **et** extension contrôlés) | 20 Mo |
| `backend-messagerie` | Image, vidéo, audio | 200 Mo |

Pour les médias envoyés en base64 par Socket.io (`send_media`, `send_audio`), l'extension fournie par le client est elle aussi validée par `nomFichierUnique`, jamais utilisée telle quelle.

Test réalisé : l'envoi d'un fichier `.php` est refusé et aucun exécutable n'est déposé dans `uploads/` (voir [Procédures de tests](./tests.md), campagne T11).

## 7. HTTPS et reverse proxy

Apache est le **point d'entrée unique** : le navigateur ne parle qu'à `https://localhost`, jamais directement aux serveurs Node.

| Élément | Intérêt sécurité |
| --- | --- |
| Redirection HTTP vers HTTPS | Aucun échange en clair |
| Une seule origine | Pas de CORS ouvert, pas de contenu mixte |
| Ports 3000 et 3001 | Écoutés en local, non exposés directement |
| HTTPS | Obligatoire pour `getUserMedia` (messages vocaux, photo) |

### Certificats

Le projet utilise une **autorité de certification locale** et un certificat serveur avec **SAN** (`DNS:localhost, IP:127.0.0.1`) : sans SAN, les navigateurs récents rejettent le certificat. La génération est détaillée dans [Configuration Apache](./apache-config.md).

:::info Secrets hors du dépôt
Les certificats et clés privées sont exclus par le `.gitignore` (`certs/`, `.env`) et ne sont **jamais versionnés**. Les mots de passe des comptes de démonstration sont distribués séparément du dépôt.
:::

## 8. Modération et protection des utilisateurs

| Mécanisme | Fonctionnement |
| --- | --- |
| Signalement | Un utilisateur connecté signale une publication ou un commentaire avec un motif |
| Détection automatique | Analyse des images dans le navigateur (NudeNet pour la nudité, MediaPipe pour le geste insultant) |
| Publication détectée | Masquée jusqu'à la décision d'un modérateur : visible seulement par son auteur et les modérateurs |
| Photo de profil, messagerie | Zones sensibles **pixellisées** avant l'envoi |
| Sanctions | Bannissement de 7 jours, 30 jours ou définitif, avec motif obligatoire |

Le détail est dans la page [Censure de contenu](../developpement/censure-et-profils.md).

## 9. Limites connues et améliorations

Cette section est volontairement franche : elle sert de feuille de route de sécurisation.

| Limite | Risque | Amélioration envisagée |
| --- | --- | --- |
| **La messagerie n'est pas authentifiée par jeton.** Le pseudonyme est fourni par le client dans les événements Socket.io et les routes REST | Usurpation d'identité : un client malveillant peut écrire sous un autre pseudonyme | Vérifier le jeton Bearer à la connexion Socket.io et dans chaque route, et déduire l'identité du jeton |
| **Secrets écrits dans `config.js`** (mot de passe MariaDB, `tokenSecret` par défaut) | Fuite si le dépôt est public | Lire les valeurs dans des variables d'environnement (`process.env`) et générer un secret aléatoire |
| **Analyse des images uniquement côté navigateur** | Contournable en appelant l'API directement | Refaire l'analyse côté serveur ; le champ `moderationLabels` reçu du client n'est qu'indicatif |
| **Pas de limitation de débit** (`rate limiting`) | Force brute sur la connexion, spam | Ajouter `express-rate-limit` sur `/api/auth/login` et `/api/auth/register` |
| **Pas d'en-têtes de sécurité HTTP côté Node** | Clickjacking, détection de type de contenu | Ajouter `helmet` et une politique `Content-Security-Policy` |
| **Mots de passe de 6 caractères minimum** | Mots de passe faibles | Allonger la longueur minimale, ajouter une vérification de robustesse |
| **Pas de réinitialisation de mot de passe** | Compte perdu | Procédure par e-mail avec jeton à usage unique |
| **Pas de révocation de jeton avant expiration** | Un jeton volé reste valable 24 h | Liste de révocation ou jetons courts avec renouvellement |
| **`multer` 1.x** dans `backend-api` | Versions signalées comme vulnérables | Passer à `multer` 2.x, déjà utilisé par la messagerie |
| **Le fichier SQLite `.db` est versionné** | Fuite de données de test | Le retirer de Git et le recréer par script |

## 10. Récapitulatif

| Menace | Protection en place | Niveau |
| --- | --- | :---: |
| Vol de mots de passe en base | bcrypt + sel | Bon |
| Falsification de session | Jeton HMAC, `timingSafeEqual`, expiration | Bon |
| Élévation de privilèges | Rôle relu en base, liste blanche des rôles | Bon |
| Injection SQL | Requêtes préparées | Bon |
| XSS stocké | `escapeHtml` + validation serveur de l'avatar | Bon |
| Fichier malveillant | UUID, liste blanche, limites de taille | Bon |
| Écoute du trafic | HTTPS (CA locale) | Correct (local) |
| Usurpation dans la messagerie | Aucune | À corriger |
| Force brute | Aucune | À corriger |
