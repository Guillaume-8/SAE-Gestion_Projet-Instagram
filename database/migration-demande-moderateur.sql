-- Migration : demandes pour devenir modérateur.
-- À exécuter UNE fois sur une base PhotoVideo déjà importée :
--   mysql -u root -p PhotoVideo < database/migration-demande-moderateur.sql
-- (Le serveur backend-api crée aussi cette table tout seul au démarrage ;
--  ce script sert si vous préférez migrer à la main. Il est idempotent.)

CREATE TABLE IF NOT EXISTS Demande_Moderateur (
  id_demande INT AUTO_INCREMENT PRIMARY KEY,
  id_utilisateur INT NOT NULL,
  motivation TEXT NOT NULL,
  statut VARCHAR(20) NOT NULL DEFAULT 'en_attente', -- en_attente | acceptee | refusee
  date_demande DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  date_traitement DATETIME DEFAULT NULL,
  id_admin INT DEFAULT NULL,
  FOREIGN KEY (id_utilisateur) REFERENCES Utilisateur (id_utilisateur) ON DELETE CASCADE,
  FOREIGN KEY (id_admin) REFERENCES Utilisateur (id_utilisateur) ON DELETE SET NULL
);
