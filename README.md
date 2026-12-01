# Documentation LifeInvader (Docusaurus)

Site Docusaurus 3 regroupant la documentation du projet **LifeInvader**
(SAÉ 5.02, BUT R&T) : partie front-end, installation, technique, guide
utilisateur, base de données et gestion de projet.

Branche `docs` du dépôt : ce dossier ne contient que la documentation.
Le code du site (front, backends) vit sur les autres branches.

## Lancer le site

```bash
cd documentation
npm install
npm run start        # → http://localhost:3000
```

La page d'accueil est à la racine `/`, la documentation sous `/docs`.

## Construire la version statique

```bash
npm run build        # génère build/
npm run serve        # prévisualise le résultat
```

## Organisation

```
documentation/
├── docs/                  # une page Markdown par sujet (49 pages)
│   ├── intro.md
│   ├── demarrage/         # prérequis, lancement, Apache
│   ├── architecture/      # vue d'ensemble, routeur, conventions
│   ├── developpement/     # api.js, vues, composants, CSS, messagerie, censure
│   ├── reference/         # endpoints API, socket, localStorage
│   ├── exploitation/      # tests, dépannage
│   ├── historique/        # versions, décisions techniques
│   ├── installation/      # installation par composant
│   ├── technique/         # architecture, API, schéma, sécurité, tests
│   ├── utilisateur/       # guide utilisateur
│   ├── database_user/     # documentation de la base
│   └── gestion-projet/    # Scrum, Trello, Git, usage de l'IA
├── sidebars.js            # navigation (49 pages)
├── docusaurus.config.js   # configuration du site
├── src/                   # page d'accueil + thème
├── static/                # favicon et fichiers publics
└── GUIDE-INSTALLATION.md  # installation détaillée (Node, nvm, WSL)
```

## État de la documentation

**49 pages publiées, dont 11 restent à compléter** (bloc
`:::note Page à rédiger` présent dans le fichier).

| Page | État | Responsable | Contenu attendu |
| --- | --- | --- | --- |
| `gestion-projet/scrum.md` | À rédiger | Yanis, Thomas | Rôles, sprints, daily, backlog |
| `gestion-projet/trello.md` | À rédiger | Yanis | Organisation des tableaux et colonnes |
| `gestion-projet/git.md` | À rédiger | Yanis | Nommage des branches, commits, pull requests |
| `gestion-projet/ia-usage.md` | À rédiger (**obligatoire**) | Yanis | Outil utilisé, usage, organisation, retour critique |
| `installation/ssl.md` | À rédiger | Guillaume | CA locale, certificat avec SAN, activation HTTPS |
| `installation/docker.md` | À rédiger | à définir | Image, `docker-compose up`, ports et volumes |
| `technique/securite.md` | À rédiger | Guillaume | Auth, bcrypt, injections SQL, XSS, HTTPS |
| `technique/database-schema.md` | À compléter | Thomas, Pierre, Mathias | MCD à jour + dictionnaire des données |
| `installation/database.md` | À réécrire | Thomas, Pierre, Mathias | Décrit encore l'ancienne base SQLite (voir bannière) |
| `utilisateur/filtres.md` | À rédiger | Tanguy, Jonathan | Appliquer un filtre, retoucher avant publication |
| `utilisateur/signalement.md` | À rédiger | Mathéo | Signalement publication/commentaire, rôle admin |

### Pages rédigées et à maintenir

Les 35 autres pages sont complètes. Elles doivent être mises à jour à chaque
changement fonctionnel, en priorité :

| Page | Responsable | Quand la mettre à jour |
| --- | --- | --- |
| `technique/apache-config.md`, `technique/architecture.md` | Eren | Changement de ports, de routes ou d'architecture |
| `technique/front-end.md`, `developpement/*` | Eren | Nouvelle vue, nouveau module, changement de style |
| `technique/back-end.md`, `technique/api-reference.md` | Mathias | Nouvelle route ou modification d'un endpoint |
| `database_user/documentation-db.md` | Pierre, Mathias | Migration ou nouvelle table |
| `technique/websockets.md`, `utilisateur/messagerie.md` | Yanis, Enes | Nouvel événement Socket.io |
| `reference/*` | Eren, Mathias | Ajout d'endpoint, d'événement ou de clé locale |
| `utilisateur/inscription-connexion.md`, `utilisateur/publications.md`, `utilisateur/interactions.md` | Eren | Changement du parcours d'inscription, d'upload ou d'interaction |
| `exploitation/tests.md`, `exploitation/depannage.md` | Enes, Eren | Nouvelle procédure ou nouveau bug connu |
| `historique/versions.md` | Eren | Chaque fusion de branche |

## Répartition des tâches (cartes Trello)

### Yanis — Gestion de projet (4 cartes)

- [ ] Rédiger `gestion-projet/scrum.md` (rôles, sprints, daily, backlog)
- [ ] Rédiger `gestion-projet/trello.md` (tableaux, colonnes, règles)
- [ ] Rédiger `gestion-projet/git.md` (branches, commits, PR)
- [ ] Rédiger `gestion-projet/ia-usage.md` — **page obligatoire du sujet**

### Thomas, Pierre & Mathias — Base de données (2 cartes)

- [ ] Compléter `technique/database-schema.md` (MCD à jour + dictionnaire)
- [ ] Réécrire `installation/database.md` : la page décrit encore l'ancienne
      base SQLite, elle doit couvrir MariaDB `PhotoVideo` et la migration
      `migration-genre-visibilite.sql`

### Guillaume — Sécurité (2 cartes)

- [ ] Rédiger `technique/securite.md` (auth, bcrypt, SQL, XSS, HTTPS)
- [ ] Rédiger `installation/ssl.md` (CA locale, certificat SAN, Apache)

### Tanguy & Jonathan — Filtres (1 carte)

- [ ] Rédiger `utilisateur/filtres.md` (7 filtres, application avant
      publication, filtres sur la photo de profil)

### Mathéo — Modération (1 carte)

- [ ] Rédiger `utilisateur/signalement.md` (signalement, rôle admin)

### À attribuer — Docker (1 carte)

- [ ] Rédiger `installation/docker.md`, ou la retirer si la conteneurisation
      est abandonnée

## Ajouter une page

1. Créer le fichier dans `docs/<section>/ma-page.md` avec un titre `#`.
2. L'ajouter dans `sidebars.js` (sinon elle reste hors navigation).
3. Recharger : Docusaurus reconstruit automatiquement en mode `start`.

## Vérifier avant de committer

```bash
npm run build          # doit passer sans erreur
```

- La page est déclarée dans `sidebars.js`
- Un seul titre `#` par page
- Les liens relatifs entre pages fonctionnent
- Aucun `node_modules/`, `build/` ou `.docusaurus/` dans le diff
