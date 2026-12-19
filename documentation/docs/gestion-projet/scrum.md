---
sidebar_position: 1
---

# Méthode Scrum

Cette page présente l'organisation agile adoptée pour le développement de
LifeInvader : répartition des rôles, rythme des sprints, suivi quotidien et
gestion du backlog.

## Rôles de l'équipe

Le projet réunit 10 membres organisés autour des rôles Scrum et de pôles
techniques complémentaires :

| Membre | Rôle / pôle principal | Responsabilités documentaires et techniques |
| --- | --- | --- |
| Yanis | Chef de projet | Suivi global, gestion de projet (`scrum.md`, `trello.md`, `git.md`, `ia-usage.md`), co-responsable WebSockets / messagerie |
| Thomas | Scrum Master | Animation des sprints et du suivi, co-responsable `scrum.md`, base de données (`database-schema.md`, `database.md`) |
| Eren | Front-End | Architecture, Apache, interface web, vues/modules, parcours utilisateur (`inscription-connexion.md`, `publications.md`, `interactions.md`), versions, co-responsable tests/dépannage |
| Mathias | Back-End / Base de données | API REST, référence technique, schéma et documentation BDD (`back-end.md`, `api-reference.md`, `documentation-db.md`, `database-schema.md`, `database.md`), publications |
| Pierre | Back-End / Base de données | Documentation et migration de la base de données (`documentation-db.md`, `database-schema.md`, `database.md`), publications |
| Guillaume | Sécurité | Authentification, hachage bcrypt, protection SQL/XSS, HTTPS/SSL (`securite.md`, `ssl.md`) |
| Enes | Messagerie / Tests | Événements Socket.io, messagerie en temps réel, tests et dépannage (`websockets.md`, `messagerie.md`, `tests.md`, `depannage.md`) |
| Tanguy | Front-End (Filtres) | Filtres photo avant publication et photo de profil (`utilisateur/filtres.md`) |
| Jonathan | Front-End (Filtres) | Filtres photo avant publication et photo de profil (`utilisateur/filtres.md`) |
| Mathéo | Modération | Signalement des publications/commentaires et rôle administrateur (`utilisateur/signalement.md`) |

:::info Product Owner
La priorisation fonctionnelle s'appuie sur le cahier des charges de la SAÉ.
Yanis (chef de projet) centralise la validation interne des priorités du
backlog en lien avec les retours réguliers de l'équipe et des encadrants.
:::

## Organisation des sprints

Le projet suit un **format court adapté à la SAÉ avec des sprints d'une
semaine**. Ce rythme permet de livrer des incréments testables rapidement et de
réajuster les priorités d'une semaine sur l'autre.

- **Progression des sprints** : les sprints hebdomadaires s'enchaînent sur
  toute la durée de la SAÉ autour d'objectifs successifs : cadrage et mise en
  place technique, développement des fonctionnalités cœur (authentification,
  publications, interactions, messagerie), sécurisation et intégration, puis
  tests, stabilisation et finalisation de la documentation.
- **Début de sprint** : sélection des cartes prioritaires depuis le backlog et
  répartition par pôle.
- **Milieu de sprint** : développement sur des branches dédiées à chaque tâche
  (voir [Workflow Git et GitHub](./git.md)) et relecture via Pull Requests.
- **Fin de sprint** : revue de l'avancement, mise à jour du tableau Trello et
  ajustement du reste à faire (fonctionnalités, correctifs, documentation).

:::info Avantage des sprints courts
Un découpage hebdomadaire limite les retards détectés trop tard : un blocage
technique (par exemple lors de la migration de SQLite vers MariaDB `PhotoVideo`
ou sur la configuration HTTPS/Apache) est identifié et réaffecté dès le sprint
suivant.
:::

## Daily stand-up

Un point court (10 à 15 minutes) est réalisé en début de chaque séance de
travail en présentiel, complété par des échanges écrits asynchrones entre deux
séances sur le canal du groupe (Discord). Il s'articule autour de trois
questions simples :

1. **Ce qui a été fait** depuis le dernier point (cartes terminées, Pull Requests ouvertes).
2. **Ce qui est prévu** jusqu'au prochain point.
3. **Les blocages éventuels** (dépendance entre Front-End et Back-End, erreur serveur, base de données, conflits Git).

## Backlog et planning

Le backlog centralise l'ensemble des tâches fonctionnelles, techniques et
documentaires sous forme de cartes Trello (voir
[Organisation Trello](./trello.md)).

- Chaque tâche est étiquetée selon son **pôle** et son **niveau de priorité ou d'urgence**.
- Les tâches complexes sont découpées avec des **checklists** et associées à une
  **date d'échéance** calée sur la fin du sprint.
- La documentation Docusaurus est traitée comme une tâche à part entière du
  backlog (11 pages restant à finaliser dans le suivi documentaire), afin
  d'éviter qu'elle soit repoussée à la toute fin du projet.

## Récapitulatif des cérémonies

| Cérémonie | Fréquence | Objectif principal |
| --- | --- | --- |
| Planification de sprint | 1 fois par semaine (début de sprint) | Choisir les cartes du sprint et assigner les responsables |
| Daily stand-up | À chaque séance + suivi asynchrone (Discord) | Suivre l'avancement et lever rapidement les blocages |
| Revue de sprint | 1 fois par semaine (fin de sprint) | Vérifier les fonctionnalités livrées et valider les Pull Requests |
| Rétrospective | 1 fois par semaine (fin de sprint) | Identifier ce qui fonctionne et ajuster l'organisation |
