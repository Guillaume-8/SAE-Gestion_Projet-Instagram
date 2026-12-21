---
sidebar_position: 4
---

# Interactions

Cette page décrit les actions possibles sur une publication : aimer, ne pas
aimer, commenter, republier et signaler.

Toutes les interactions se font depuis le **fil d'actualité** ou depuis la
**fenêtre de détail** d'une publication (clic sur la carte).

## Aimer / ne pas aimer une publication

Sous chaque publication, deux boutons : **👍 J'aime** et **👎 Je n'aime pas**.

- Cliquer sur **👍** enregistre un like et incrémente le compteur.
- Cliquer sur **👎** enregistre un avis négatif.
- **Les deux sont exclusifs** : aimer une publication déjà dislikée remplace
  l'avis précédent. Un utilisateur ne peut pas cumuler un like et un dislike
  sur la même publication.
- Recliquer sur le bouton actif **retire** l'avis et décrémente le compteur.

Le compteur affiché est recalculé par le serveur après chaque action : il ne
peut pas se désynchroniser.

:::info Côté technique
- `POST /api/posts/:id/like` avec `{like: true|false}`
- `POST /api/posts/:id/dislike` avec `{dislike: true|false}`

Les deux routes suppriment d'abord l'avis existant de l'utilisateur dans
`Like_Publication`, puis insèrent le nouveau avec `est_un_like = 1` (like) ou
`0` (dislike). Le compteur `Publication.nombre_like` est recalculé par un
`COUNT`.
:::

## Commenter une publication

1. Ouvrir la publication (clic sur la carte).
2. Saisir le texte dans le champ **« Ajouter un commentaire »**.
3. Valider : le commentaire apparaît immédiatement sous la publication.

Un commentaire vide est refusé. L'auteur affiché est le pseudonyme du compte
connecté, et la date est enregistrée côté serveur.

Sous chaque commentaire, trois boutons sont proposés : 👍, 👎 et 🚩
(signalement).

:::warning Limite connue sur les commentaires
Les boutons 👍 / 👎 d'un commentaire modifient l'affichage **localement**
uniquement : le compteur n'est pas enregistré en base. Seul l'ajout de
commentaire est persisté (`POST /api/posts/:id/comments`).
:::

## Republier une publication

Le bouton **🔄 Republier** repartage une publication dans son propre fil.

- Un utilisateur ne peut republier **qu'une seule fois** la même publication :
  le bouton disparaît ensuite.
- Le compteur de repartages (`nombre_repost`) n'augmente que lors de la
  première republication.

:::info Côté technique
`POST /api/posts/:id/republish` insère une ligne dans la table `Repartager`
avec `INSERT IGNORE`. Si la ligne existait déjà, `affectedRows` vaut `0` et le
compteur n'est pas incrémenté : l'API renvoie alors
`{success: true, republished: true, alreadyRepublished: true}`.
:::

## Signaler une publication

Le bouton **« Signaler »** ouvre un menu de motifs (contenu inapproprié,
spam, harcèlement, etc.). Après confirmation, un signalement est enregistré
avec le statut « En attente » et le compteur de signalements de la publication
augmente.

Le traitement des signalements par un administrateur est décrit dans
[Signalement et modération](./signalement.md).

## Enregistrer une publication

Le bouton **🔖 Enregistrer** conserve la publication dans l'onglet
**« Enregistrées »** du profil. Le bouton devient « 🔖 Enregistrée » lorsque
la publication est déjà sauvegardée ; un clic la retire.

:::info Côté technique
L'enregistrement est pour l'instant **local** (aucune table dédiée en base) :
les publications enregistrées sont conservées côté navigateur. La page
`#/saved` les affiche.
:::

## Partager hors de l'application

Une route de partage existe côté serveur (`POST /api/posts/:id/share`) : elle
incrémente le compteur de repartages et renvoie un lien vers la publication.
**Aucun bouton ne l'utilise encore dans l'interface** ; le partage se fait
donc aujourd'hui par copie manuelle de l'URL.

## Récapitulatif

| Action | Enregistrée en base | Table / colonne |
| --- | --- | --- |
| Aimer une publication | oui | `Like_Publication.est_un_like = 1` |
| Ne pas aimer | oui | `Like_Publication.est_un_like = 0` |
| Commenter | oui | `Commentaire` |
| Aimer un commentaire | **non** (local) | — |
| Republier | oui | `Repartager`, `Publication.nombre_repost` |
| Signaler | oui | `Signalement`, `Publication.nombre_signalement` |
| Enregistrer | **non** (local) | — |
| Partager (lien) | oui via l'API, pas d'interface | `Publication.nombre_repost` |
