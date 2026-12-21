---
sidebar_position: 4
---

# Installation avec Docker

Cette page décrit une installation **entièrement conteneurisée** de
LifeInvader : Apache, l'API publications (MariaDB), la messagerie
(SQLite) et la base de données, lancés ensemble par Docker Compose.

Elle est utile pour :

- tester le projet sur une machine sans installer MariaDB, Node.js ni Apache ;
- vérifier que tout démarre de la même façon pour tout le monde ;
- présenter une démonstration reproductible lors de la soutenance.

L'installation native sous WSL reste décrite dans les pages
**Prérequis**, **Base de données** et **Back-end** : les deux méthodes
coexistent, il ne faut simplement pas lancer les deux en même temps.

## Principe

Quatre conteneurs, sur un réseau Docker interne :

| Conteneur | Image / build | Port interne | Rôle |
| --- | --- | --- | --- |
| `web` | `httpd:2.4` | 80 → **8080** sur la machine | Fichiers statiques + reverse proxy |
| `api` | `./backend-api` (Node 20) | 3001 | API publications, MariaDB |
| `messagerie` | `./backend-messagerie` (Node 20) | 3000 | Socket.io, médias, SQLite |
| `mariadb` | `mariadb:11.4` | 3306 | Base `PhotoVideo` |

Les conteneurs se joignent par leur **nom de service** : depuis `api`,
la base n'est pas sur `localhost` mais sur `mariadb`. C'est le point qui
fait échouer la plupart des premières tentatives.

## Prérequis

- Docker Engine 24 ou plus récent, avec le plugin **Compose v2**
  (`docker compose version` doit répondre).
- Sous Windows, Docker Desktop avec l'intégration WSL2 activée : les
  commandes se lancent depuis le terminal Ubuntu, dans le dossier du projet.
- Environ 2 Go de RAM libre pour la base et les deux serveurs Node.

```bash
docker --version
docker compose version
```

## Arborescence attendue

```
sae502-instagram/
├── docker-compose.yml          ← à créer
├── docker/
│   ├── httpd.conf              ← à créer
│   └── .dockerignore
├── database/
│   └── photovideo-dump.sql     ← déjà présent
├── backend-api/
│   ├── Dockerfile              ← à créer
│   └── ...
├── backend-messagerie/
│   ├── Dockerfile              ← à créer
│   └── ...
└── frontend/                   ← dossier servi par Apache
    ├── index.html
    ├── admin.html
    ├── css/
    ├── js/
    └── assets/
```

Si les fichiers du front sont à la racine du dépôt, adapte le volume de
`web` (`./frontend` → `.`) en gardant uniquement `index.html`, `admin.html`,
`css/`, `js/` et `assets/` exposés.

## 1. Rendre la configuration lisible par l'environnement

`backend-api/config.js` contient aujourd'hui des valeurs en dur. Pour que
le conteneur joigne la base par son nom de service, lis les variables
d'environnement en gardant les valeurs actuelles par défaut :

```js title="backend-api/config.js"
export default {
  port: Number(process.env.PORT) || 3001,

  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'root',
    database: process.env.DB_NAME || 'PhotoVideo',
  },

  tokenSecret: process.env.TOKEN_SECRET || 'sae502-instaclone-secret-a-changer',
  tokenTtlHours: 24,
};
```

Côté messagerie, le chemin de la base SQLite est écrit en dur dans
`bdd.js`. Rends-le paramétrable pour pouvoir le placer sur un volume :

```js title="backend-messagerie/bdd.js"
const DB_FILE = process.env.DB_FILE || './database_lifeinvader.db';
```

Ces deux modifications restent compatibles avec l'installation native :
sans variable d'environnement, le comportement ne change pas.

## 2. Les Dockerfile

```dockerfile title="backend-api/Dockerfile"
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY . .

# Les médias envoyés sont écrits ici : ce dossier doit être un volume.
RUN mkdir -p uploads

EXPOSE 3001
CMD ["node", "server.js"]
```

```dockerfile title="backend-messagerie/Dockerfile"
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY . .

RUN mkdir -p uploads data

EXPOSE 3000
CMD ["node", "index.js"]
```

Ajoute un `.dockerignore` dans chaque backend pour ne pas envoyer les
fichiers inutiles au build :

```text title="backend-api/.dockerignore"
node_modules
uploads
*.db
.env
```

## 3. La configuration Apache du conteneur

L'image `httpd:2.4` ne charge pas de reverse proxy par défaut : on
remplace son `httpd.conf` par une version minimale qui active les modules
nécessaires et déclare les mêmes règles que le VirtualHost natif.

```apache title="docker/httpd.conf"
ServerRoot "/usr/local/apache2"
Listen 80

LoadModule mpm_event_module modules/mod_mpm_event.so
LoadModule authz_core_module modules/mod_authz_core.so
LoadModule authz_host_module modules/mod_authz_host.so
LoadModule dir_module modules/mod_dir.so
LoadModule mime_module modules/mod_mime.so
LoadModule log_config_module modules/mod_log_config.so
LoadModule unixd_module modules/mod_unixd.so
LoadModule alias_module modules/mod_alias.so
LoadModule headers_module modules/mod_headers.so
LoadModule proxy_module modules/mod_proxy.so
LoadModule proxy_http_module modules/mod_proxy_http.so

User www-data
Group www-data
ServerName localhost

DocumentRoot "/usr/local/apache2/htdocs"
<Directory "/usr/local/apache2/htdocs">
    Options Indexes FollowSymLinks
    AllowOverride None
    Require all granted
</Directory>

DirectoryIndex index.html
TypesConfig conf/mime.types

ErrorLog /proc/self/fd/2
CustomLog /proc/self/fd/1 common

ProxyPreserveHost On

# API publications (MariaDB)
ProxyPass        /api/auth      http://api:3001/api/auth
ProxyPassReverse /api/auth      http://api:3001/api/auth
ProxyPass        /api/users     http://api:3001/api/users
ProxyPassReverse /api/users     http://api:3001/api/users
ProxyPass        /api/posts     http://api:3001/api/posts
ProxyPassReverse /api/posts     http://api:3001/api/posts
ProxyPass        /api/hashtags  http://api:3001/api/hashtags
ProxyPassReverse /api/hashtags  http://api:3001/api/hashtags
ProxyPass        /api/comments  http://api:3001/api/comments
ProxyPassReverse /api/comments  http://api:3001/api/comments
ProxyPass        /api/admin     http://api:3001/api/admin
ProxyPassReverse /api/admin     http://api:3001/api/admin

# Messagerie : temps réel, médias, reste de l'API
ProxyPass        /socket.io     http://messagerie:3000/socket.io
ProxyPassReverse /socket.io     http://messagerie:3000/socket.io
ProxyPass        /uploads       http://messagerie:3000/uploads
ProxyPassReverse /uploads       http://messagerie:3000/uploads
ProxyPass        /api           http://messagerie:3000/api
ProxyPassReverse /api           http://messagerie:3000/api
```

L'ordre compte : `/api/auth`, `/api/users`, `/api/posts`, `/api/hashtags`,
`/api/comments` et `/api/admin` doivent être déclarés **avant** `/api`,
sinon ils sont captés par la règle générale et partent vers la messagerie
(réponse 404).

## 4. Le fichier docker-compose.yml

```yaml title="docker-compose.yml"
services:
  mariadb:
    image: mariadb:11.4
    container_name: lifeinvader-db
    environment:
      MARIADB_ROOT_PASSWORD: root
      MARIADB_DATABASE: PhotoVideo
    volumes:
      - db-data:/var/lib/mysql
      - ./database/photovideo-dump.sql:/docker-entrypoint-initdb.d/01-dump.sql:ro
    healthcheck:
      test: ["CMD", "healthcheck.sh", "--connect", "--innodb_initialized"]
      interval: 10s
      timeout: 5s
      retries: 10
    networks: [lifeinvader]

  api:
    build: ./backend-api
    container_name: lifeinvader-api
    environment:
      PORT: 3001
      DB_HOST: mariadb
      DB_USER: root
      DB_PASSWORD: root
      DB_NAME: PhotoVideo
      TOKEN_SECRET: sae502-instaclone-secret-a-changer
    volumes:
      - api-uploads:/app/uploads
    depends_on:
      mariadb:
        condition: service_healthy
    networks: [lifeinvader]

  messagerie:
    build: ./backend-messagerie
    container_name: lifeinvader-messagerie
    environment:
      PORT: 3000
      DB_FILE: /app/data/database_lifeinvader.db
    volumes:
      - msg-uploads:/app/uploads
      - msg-data:/app/data
    networks: [lifeinvader]

  web:
    image: httpd:2.4
    container_name: lifeinvader-web
    ports:
      - "8080:80"
    volumes:
      - ./frontend:/usr/local/apache2/htdocs:ro
      - ./docker/httpd.conf:/usr/local/apache2/conf/httpd.conf:ro
    depends_on:
      - api
      - messagerie
    networks: [lifeinvader]

volumes:
  db-data:
  api-uploads:
  msg-uploads:
  msg-data:

networks:
  lifeinvader:
    driver: bridge
```

Le fichier SQL monté dans `/docker-entrypoint-initdb.d` n'est exécuté
qu'**au premier démarrage**, quand le volume `db-data` est vide : le dump
crée la base `PhotoVideo`, ses 18 tables et les données de démonstration.

## 5. Démarrer

```bash
# Construction des images Node et démarrage de l'ensemble
docker compose up --build

# En arrière-plan
docker compose up -d --build

# Suivre les journaux d'un service
docker compose logs -f api
```

L'application est ensuite disponible sur **http://localhost:8080**, et le
panneau d'administration sur **http://localhost:8080/admin.html**.

Pour le message vocal, ouvre bien `http://localhost:8080` et non l'adresse
IP de la machine : le micro n'est autorisé que sur `localhost` ou en HTTPS.

## 6. Vérifier que tout répond

```bash
# Les quatre conteneurs sont « Up » (et la base « healthy »)
docker compose ps

# L'API publications répond
curl -s http://localhost:8080/api/users | head -c 200

# La messagerie répond
curl -s http://localhost:8080/api/utilisateurs | head -c 200

# Les tables sont créées
docker compose exec mariadb mariadb -uroot -proot -e "USE PhotoVideo; SHOW TABLES;"
```

Attendu : une liste JSON de pseudos pour les deux premières commandes, et
18 tables pour la troisième.

## 7. Volumes et persistance

| Volume | Contenu | Conséquence si supprimé |
| --- | --- | --- |
| `db-data` | Données MariaDB | Base recréée au prochain démarrage (dump rejoué) |
| `api-uploads` | Images des publications, avatars | Médias des publications perdus |
| `msg-uploads` | Images, vidéos et vocaux de la messagerie | Médias des conversations perdus |
| `msg-data` | Fichier SQLite de la messagerie | Conversations perdues |

Les volumes survivent à `docker compose down`. Pour repartir de zéro :

```bash
docker compose down -v     # supprime aussi les volumes
docker compose up --build
```

## 8. Différences avec l'installation native

| Point | Natif (WSL) | Docker |
| --- | --- | --- |
| Adresse | `https://localhost` | `http://localhost:8080` |
| Apache | `service apache2 restart` | `docker compose restart web` |
| Base | MariaDB installée sur la machine | conteneur `mariadb` |
| Médias | `backend-messagerie/uploads/` | volumes Docker |
| Certificat HTTPS | auto-signé, à accepter | non configuré (HTTP local) |
| Recharger un fichier modifié | `Ctrl+Shift+R` | idem, le volume est monté en direct |

Le front étant monté en volume (`./frontend`), une modification de
`js/` ou `css/` est visible après un simple `Ctrl+Shift+R`, sans rebuild.
En revanche, toute modification dans `backend-api` ou `backend-messagerie`
demande `docker compose up -d --build api` (ou `messagerie`).

## 9. Dépannage

| Symptôme | Cause probable | Solution |
| --- | --- | --- |
| `ECONNREFUSED 127.0.0.1:3306` dans les logs de `api` | `DB_HOST` vaut encore `localhost` | Mettre `DB_HOST: mariadb` et rebuild |
| `502 Proxy Error` sur `http://localhost:8080` | L'API ou la messagerie n'est pas prête | `docker compose logs api` puis attendre le healthcheck |
| `404` sur `/api/admin` ou `/api/comments` | Règles de proxy absentes ou mal ordonnées | Vérifier `docker/httpd.conf` (ordre des `ProxyPass`) |
| Page blanche, CSS absent | `DocumentRoot` pointe sur le mauvais dossier | Le volume `web` doit contenir `index.html`, `css/`, `js/` |
| Base vide au premier lancement | Volume `db-data` déjà existant | `docker compose down -v` puis relancer |
| `port is already allocated` | Le port 8080 est pris (souvent Apache natif) | Arrêter Apache ou changer `"8080:80"` |
| Les images envoyées disparaissent après `down` | Volume non déclaré | Vérifier `api-uploads` et `msg-uploads` dans `volumes:` |

## 10. À ne pas faire

- Ne pas mettre de vrais mots de passe dans `docker-compose.yml` s'il est
  versionné : utilise un fichier `.env` non commité et `env_file:`.
- Ne pas exposer MariaDB sur la machine (`ports: 3306:3306`) : les autres
  conteneurs la joignent par le réseau interne.
- Ne pas utiliser cette configuration telle quelle en production : pas de
  HTTPS, secret de jeton par défaut, aucun quota sur les uploads.
