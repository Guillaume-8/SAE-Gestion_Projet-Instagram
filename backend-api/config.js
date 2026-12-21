/**
 * @fileoverview Configuration du serveur API Utilisateurs.
 *
 * Chaque valeur peut être surchargée par une variable d'environnement :
 * le serveur fonctionne ainsi en local (WSL) comme dans un conteneur.
 *
 * Ne jamais commit de vrais identifiants : utiliser un fichier .env local
 * ou les variables du docker-compose.
 */

export default {
  /** Port d'écoute (3001 : la messagerie occupe déjà le 3000). */
  port: Number(process.env.PORT) || 3001,

  /** Connexion MariaDB (base PhotoVideo). */
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'root',
    database: process.env.DB_NAME || 'PhotoVideo',
  },

  /** Secret de signature des jetons (à changer pour la production). */
  tokenSecret: process.env.TOKEN_SECRET || 'sae502-instaclone-secret-a-changer',

  /** Durée de validité d'un jeton en heures. */
  tokenTtlHours: Number(process.env.TOKEN_TTL_HOURS) || 24,
};
