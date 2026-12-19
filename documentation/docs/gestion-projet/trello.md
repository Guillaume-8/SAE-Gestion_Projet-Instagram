---
sidebar_position: 2
---

# Organisation Trello

Trello sert d'outil de pilotage visuel pour répartir et suivre les tâches de
l'équipe en complément de GitHub (voir [Méthode Scrum](./scrum.md) et
[Workflow Git et GitHub](./git.md)).

## Colonnes du tableau

Le tableau suit un flux de travail progressif de gauche à droite :

| Colonne | Rôle |
| --- | --- |
| Backlog | Toutes les idées, fonctionnalités et pages de documentation à traiter |
| À faire | Tâches sélectionnées pour le sprint d'une semaine en cours |
| En cours | Tâches activement prises en charge par un ou plusieurs membres |
| En revue | Tâches terminées en attente de validation ou de relecture (Pull Request ouverte) |
| Terminé | Tâches validées, fusionnées sur `dev` / `main` et vérifiées |

:::info Vue d'ensemble en séance
Ce découpage en cinq colonnes permet de repérer immédiatement pendant les
points d'équipe les tâches bloquées ou en attente de relecture afin de ne pas
ralentir les fusions sur `dev`.
:::

## Étiquettes utilisées

Deux familles d'étiquettes permettent de filtrer rapidement le tableau lors de
la planification de sprint ou des points quotidiens :

### Étiquettes par pôle

| Étiquette | Périmètre couvert |
| --- | --- |
| `Front` | Interface utilisateur, vues, CSS, filtres photo, ergonomie |
| `Back` | API REST, routes serveur, upload média, WebSockets / Socket.io |
| `BDD` | Schéma relationnel, MCD, migrations MariaDB (`PhotoVideo`), dictionnaire de données |
| `Sécurité` | Authentification, bcrypt, protection injections SQL / XSS, SSL / HTTPS |
| `Doc` | Pages Docusaurus (`documentation/docs/`), `sidebars.js`, guides d'installation |

### Étiquettes par priorité ou urgence

Chaque carte porte également une étiquette indiquant son niveau d'urgence
(**Critique / Bloquant**, **Haute**, **Moyenne**, **Basse**). Les tâches
bloquantes pour d'autres pôles (comme la mise à jour d'un endpoint ou du schéma
BDD) ainsi que les livrables obligatoires du sujet (comme la page
[Utilisation de l'IA](./ia-usage.md)) sont priorisés en haut des colonnes.

## Contenu des cartes : checklists et dates d'échéance

Pour qu'une carte soit directement exploitable par toute l'équipe, elle
regroupe :

- **Un titre clair** décrivant l'action attendue.
- **Un ou plusieurs membres assignés** selon le pôle concerné.
- **Des étiquettes** (pôle + priorité/urgence).
- **Une checklist** découpant la carte en sous-tâches vérifiables (critères de
  complétion, points à documenter, tests à effectuer).
- **Une date d'échéance** alignée sur la fin du sprint d'une semaine.

## Exemple concret : répartition des cartes de documentation

À titre d'illustration, les 11 cartes de rédaction ou de mise à jour de la
documentation ont été organisées par pôle de la façon suivante :

| Responsable(s) | Étiquette principale | Nombre de cartes | Contenu couvert |
| --- | --- | --- | --- |
| Yanis | `Doc` | 4 | `scrum.md`, `trello.md`, `git.md`, `ia-usage.md` (obligatoire) |
| Thomas, Pierre, Mathias | `BDD` / `Doc` | 2 | `database-schema.md` (MCD + dictionnaire) et réécriture de `installation/database.md` (MariaDB `PhotoVideo`) |
| Guillaume | `Sécurité` / `Doc` | 2 | `securite.md` (auth, bcrypt, SQL, XSS, HTTPS) et `ssl.md` (CA locale, SAN, Apache) |
| Tanguy, Jonathan | `Front` / `Doc` | 1 | `utilisateur/filtres.md` (filtres avant publication et photo de profil) |
| Mathéo | `Front` / `Back` / `Doc` | 1 | `utilisateur/signalement.md` (signalement et rôle administrateur) |
| À attribuer | `Doc` | 1 | `installation/docker.md` (à rédiger ou retirer si abandonné) |

## Règles de déplacement

1. **Au démarrage d'une tâche**, le membre s'assigne sur la carte et la déplace
   dans **En cours** (tout en créant la branche correspondante sur GitHub).
2. **À l'ouverture de la Pull Request**, la carte passe dans **En revue**.
3. **Après validation, fusion et build sans erreur** (`npm run build` pour la
   doc), la carte passe dans **Terminé** et sa checklist est entièrement cochée.

:::warning Synchronisation Trello / GitHub
Déplacer une carte trop tôt dans **Terminé** masque un travail encore non
fusionné ou cassé. Une carte ne doit être considérée comme finie qu'après la
fusion effective de sa Pull Request.
:::
