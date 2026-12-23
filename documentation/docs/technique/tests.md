---
sidebar_position: 8
---

# Procédures de tests


**Responsable** : Enes (Responsable Test)



Tests sur le front-end (campagnes du rapport de tests LifeInvader) :

# Tests fonctionnels du front-end — campagnes T1 à T12

Cette page présente les campagnes de tests réalisées sur la partie front-end, du premier écran statique jusqu'aux fonctionnalités actuelles (publications, filtres, profil, amis, messagerie temps réel, modération). Les tests ont été menés sous WSL (Ubuntu), avec Apache en frontal (port 443), l'API publications (Node, port 3001), la messagerie (Node, port 3000) et MariaDB.

## Démarrage des services (T1)

Les quatre services démarrent et se parlent : MariaDB, l'API publications (3001), la messagerie (3000) et Apache. La page de connexion s'affiche sans erreur 502 dans les journaux Apache. Fonctionnel.

![Terminaux : MariaDB, API 3001 et messagerie 3000 démarrés](./images/services_terminaux.png)

## Inscription et connexion (T2)

Inscription avec les quatre champs (nom complet, nom d'utilisateur, email, mot de passe de 6 caractères minimum), puis redirection vers le fil. La connexion fonctionne par pseudo ou par email, et un mot de passe erroné affiche le message « Identifiants incorrects ». Fonctionnel.

![Formulaire d'inscription](./images/inscription_formulaire.png)

![Profil créé après inscription](./images/inscription_profil_cree.png)

![Message « Identifiants incorrects »](./images/connexion_identifiants_incorrects.png)

## Fil d'actualité et affichage des médias (T3)

Les six publications de démonstration affichent leur image (servie par `/api/users/media/<uuid>.<ext>`), et la grille « Publications » du profil ne contient aucune icône cassée. Les compteurs de likes sont visibles. Fonctionnel.

![Fil avec les publications et leurs images](./images/fil_publications_images.png)

![Profil : section Publications sans image manquante](./images/profil_publications_grille.png)

## Publication d'une photo avec filtre (T4)

Après le glisser-déposer d'une photo, l'aperçu et la bande de 8 vignettes (Original + 7 filtres) s'affichent. Le filtre choisi est appliqué définitivement (image redimensionnée à 1080 px), le hashtag de la légende est détecté et la visibilité choisie est enregistrée. Fonctionnel.

![Aperçu et vignettes de filtres](./images/publication_filtres_apercu.png)

![Publication visible dans le fil avec le filtre appliqué](./images/publication_filtre_fil.png)

## Publication d'une vidéo (T5)

Pour un fichier MP4 ou WebM, la bande de filtres est masquée et l'aperçu devient un lecteur. La vidéo est envoyée sans réencodage et se lit depuis le fil avec les contrôles natifs. Fonctionnel.

![Publication d'une vidéo, pas de bande de filtres](./images/publication_video.png)

## Interactions sur une publication (T6)

Like et dislike sont exclusifs, le commentaire s'affiche, la republication est unique (le bouton disparaît ensuite) et le signalement est enregistré avec le statut « En attente ». Fonctionnel : le like et le dislike d'un commentaire sont enregistrés en base (table `Like_Commentaire`), et les deux réactions restent exclusives.

![Boutons like / dislike et compteurs](./images/interaction_like_dislike.png)

![Menu de motifs de signalement](./images/signalement_motifs.png)

## Édition du profil (T7)

Les champs sont préremplis, la photo de profil propose les vignettes de filtres pour l'avatar (512 px enregistré avec le filtre). Un pseudo déjà utilisé renvoie 409 et un pseudo de plus de 50 caractères renvoie 400, avec des messages d'erreur explicites. Fonctionnel.

![Formulaire d'édition avec filtres d'avatar](./images/edition_profil_filtres_avatar.png)

![Profil après enregistrement : avatar filtré et genre](./images/edition_profil_resultat.png)

## Gestion des amis (T8)

La liste d'amis et les suggestions s'affichent, le compteur « amis » est calculé sur la table Ami (statut « accepte », dans les deux sens). Une demande en attente (JojoSteelBall) n'est pas comptée. Fonctionnel.

![Amis et suggestions](./images/amis_suggestions.png)

![Profil avec le compteur d'amis](./images/amis_compteur.png)

## Messagerie : réactions, modification et groupes (T9)

Le temps réel et l'envoi de fichiers sont présentés dans la section Tests fonctionnels de la messagerie. Ici : les réactions, la modification et la suppression d'un de ses messages fonctionnent, et le panneau de détails permet de renommer une conversation de groupe. L'enregistrement vocal nécessite HTTPS. Fonctionnel.

![Réactions et message modifié](./images/messagerie_reactions_modification.png)

![Panneau de détails et renommage du groupe](./images/messagerie_details_groupe.png)

## Modération des images (T10)

Sur « Publier », la ligne de statut sous la zone d'upload indique « Image analysée », ou un avertissement si un contenu est repéré. Sans le modèle (`frontend/models/nudenet-320n.onnx`), le statut affiche « Vérification automatique indisponible » et l'envoi reste possible : l'analyse ne bloque jamais l'envoi. Un contenu repéré déclenche un signalement automatique (publication) ou une pixellisation (avatar, messagerie). Fonctionnel.

![Ligne de statut sous la zone d'upload](./images/moderation_statut_upload.png)

## Sécurité des uploads (T11)

Les fichiers envoyés sont nommés avec un UUID + extension, et un envoi avec l'extension `.php` est refusé (400/500) : aucun exécutable n'est déposé dans les dossiers uploads. Fonctionnel.

![Fichiers nommés en UUID dans uploads/](./images/uploads_uuid.png)

![Réponse d'erreur pour un fichier .php](./images/uploads_refus_php.png)

## Interface d'administration et modération (T12)

L'accès au panneau d'administration est filtré par le rôle : 401 sans jeton, 403 pour un compte simple (l'entrée « Administration » est absente du menu et `/api/admin/reports` répond 403). Connecté avec le compte administrateur, le panneau affiche « Mode Administrateur » avec le rôle en lecture seule. L'onglet « En attente » regroupe les signalements par publication ou par commentaire avec leur compteur, « Voir le post d'origine » affiche le texte et l'image (servie par `/api/users/media/`), et « Suppr. Post » supprime la publication : elle disparaît du fil et est marquée « Traité (Supprimé) » dans l'historique. Un commentaire signalé depuis le fil apparaît dans le panneau avec le bouton « Suppr. Com ». Fonctionnel.

![Signalements en attente dans le panneau d'administration](./images/admin_signalements_attente.png)

![Onglet comptes : rôles et bannissements](./images/admin_onglet_comptes.png)

## Synthèse des résultats

| Campagne | Statut | Remarque |
| --- | --- | --- |
| T1 — Démarrage | OK | Quatre services, aucun 502 |
| T2 — Inscription / connexion | OK | Pseudo ou email acceptés |
| T3 — Fil et médias | OK | Six images servies par l'API |
| T4 — Publication photo | OK | Filtre appliqué avant envoi |
| T5 — Publication vidéo | OK | Pas de filtres sur vidéo |
| T6 — Interactions | OK | Like et dislike de commentaire persistés |
| T7 — Édition du profil | OK | Validations serveur actives |
| T8 — Amis | OK | Calcul sur la table Ami |
| T9 — Messagerie | OK | Temps réel + médias |
| T10 — Modération | OK | `frontend/models/nudenet-320n.onnx` |
| T11 — Uploads | OK | UUID + refus .php |
| T12 — Administration | OK | Rôles vérifiés par jeton, actions répercutées dans le fil |

Tests sur la messagerie:



# Tests fonctionnels de la messagerie

Cette page présente des captures d'écran démontrant le bon fonctionnement des principales fonctionnalités de la messagerie.

## Interface générale

Interface de messagerie fonctionnelle, affichant plusieurs discussions.

![Interface de la messagerie](./images/interface_messagerie.png)

## Création de discussion

Interface de création de discussion, permettant de créer une conversation 1 à 1 ou un groupe. Fonctionnel.

![Création de discussion](./images/creation_dm_grp.png)

## Discussion à deux

Deux personnes sur une discussion : les messages s'envoient et se reçoivent correctement. Fonctionnel.

![Discussion 1 à 1](./images/discussion_1a1.png)

## Discussion de groupe

Discussion de groupe à trois personnes, fonctionnelle.

![Discussion de groupe](./images/discussion_grp.png)

## Émojis

Sélecteur et envoi d'émojis fonctionnels.

![Émojis](./images/emojis.png)

## Indicateur de frappe

Lorsqu'un utilisateur écrit dans la discussion, la notification « est en train d'écrire » s'affiche.

![Indicateur de frappe](./images/typing.png)

## Ajout de fichiers

Ajout de fichiers (pièces jointes) fonctionnel.

![Ajout de fichiers](./images/ajout_fichier.png)

## GIFs

Recherche et envoi de GIFs fonctionnels.

![GIFs](./images/gif.png)

Tests sur la censure des images et les profils :

# Tests fonctionnels de la censure des images

Cette page présente des captures d'écran démontrant le bon fonctionnement de la censure automatique des images. Chaque image envoyée est analysée directement dans le navigateur, sans service extérieur, par deux détecteurs : NudeNet pour la nudité et MediaPipe Hands pour reconnaître le doigt d'honneur (fonction `isMiddleFingerGesture`). Selon l'écran, la publication est signalée aux modérateurs, ou l'image est pixellisée (photo de profil, messagerie).

## Publier une image normale

Après l'analyse, le message « Image analysée : rien à signaler » s'affiche sous le formulaire et le bouton Publier est actif. L'image est publiée telle quelle. Fonctionnel.

![Publier une image normale](./images/censure_publier_ok.png)

## Publier une image avec un doigt d'honneur

Le message « Votre contenu enfreint peut-être nos règles d'utilisation » s'affiche : l'utilisateur peut publier, mais la publication sera vérifiée par un modérateur et ne sera visible que par lui en attendant. L'image n'est pas pixellisée : on garde l'original pour que le modérateur puisse juger. Fonctionnel.

![Publier un doigt d'honneur](./images/censure_publier_doigt.png)

## Publication signalée : vue de l'auteur

L'auteur voit sa publication en haut du fil, avec la notification « Publication envoyée pour vérification : elle n'est visible que par vous en attendant la décision d'un modérateur. » Fonctionnel.

![Publication signalée, vue de l'auteur](./images/censure_publier_vu_auteur.png)

## Publication signalée : vue des autres utilisateurs

Le même fil vu par un autre utilisateur : la publication signalée n'y apparaît pas, le fil commence par la publication précédente. Fonctionnel.

![Publication invisible pour les autres](./images/censure_publier_vu_autre.png)

## Photo de profil : contenu sensible détecté

Sur la photo de profil, il n'y a pas de modérateur : la zone repérée est pixellisée directement. Après avoir choisi le fichier, le message « contenu sensible détecté : image pixellisée » s'affiche et l'aperçu montre déjà l'image censurée. Fonctionnel.

![Choix du fichier, aperçu pixellisé](./images/censure_profil_choix_fichier.png)

## Photo de profil : avant / après

Seule la zone de la main repérée par MediaPipe (avec une marge de 30 px) est pixellisée par `pixelateBox` : chaque carreau prend la couleur moyenne des pixels qu'il couvre, le reste de l'image est intact. Fonctionnel.

![Avant](./images/censure_profil_avant.png)

![Après](./images/censure_profil_apres.png)

## Photo de profil : résultat enregistré

Après enregistrement, l'avatar affiché sur le profil est bien la version pixellisée. Fonctionnel.

![Avatar pixellisé](./images/censure_profil_avatar.png)

## Messagerie : côté expéditeur

Dans la messagerie non plus, il n'y a pas de modérateur : l'image est analysée au clic sur le trombone, et si quelque chose est détecté, c'est la version pixellisée qui est envoyée. Ici, la première image (normale) part telle quelle, la seconde (doigt d'honneur) est pixellisée avant l'envoi avec la notification « Contenu sensible détecté : image pixellisée ». Fonctionnel.

![Messagerie, côté expéditeur](./images/censure_messagerie_expediteur.png)

## Messagerie : côté destinataire

Le destinataire ne reçoit que la version pixellisée : l'original n'a jamais quitté le navigateur de l'expéditeur. Fonctionnel.

![Messagerie, côté destinataire](./images/censure_messagerie_destinataire.png)

## Résumé du comportement

| Écran | Rien détecté | Nudité ou doigt d'honneur détecté |
| --- | --- | --- |
| Publier | « Image analysée : rien à signaler », publication normale | Avertissement, image d'origine gardée, publication signalée et visible seulement par l'auteur et les modérateurs |
| Photo de profil | Image utilisée telle quelle | Zones pixellisées, message « contenu sensible détecté : image pixellisée » |
| Messagerie | Image envoyée telle quelle | Zones pixellisées avant l'envoi, message « Contenu sensible détecté : image pixellisée » |

# Tests fonctionnels des profils accessibles depuis les publications

Cette page présente des captures d'écran démontrant qu'on peut ouvrir le profil d'un utilisateur en cliquant sur son nom partout où il apparaît dans une publication (route `#/profile?user=nom_utilisateur`, construite par `getProfileHref` dans `feed.js` et `post-modal.js`).

## Depuis le fil d'actualité

On clique sur la photo ou le nom de l'auteur en haut de la publication, ici `guillaume_rt`. Le nom devant la légende, les @mentions et l'auteur d'un commentaire sont aussi cliquables. Fonctionnel.

![Fil d'actualité, clic sur le nom de l'auteur](./images/profil_depuis_fil.png)

## Résultat : profil de l'auteur

Le profil de `guillaume_rt` s'ouvre avec son avatar, ses statistiques et ses publications. Comme ce n'est pas notre profil, il n'y a pas de bouton « Modifier le profil ». Fonctionnel.

![Profil de guillaume_rt](./images/profil_depuis_fil_resultat.png)

## Depuis une publication ouverte en grand

Depuis Tendances, un clic sur une vignette ouvre la publication en grand ; on clique sur le nom de l'auteur (`pierre_rt`). Fonctionnel.

![Publication ouverte en grand depuis Tendances](./images/profil_depuis_tendances.png)

## Résultat : la fenêtre se ferme

Le profil de `pierre_rt` s'ouvre et la fenêtre de la publication se ferme toute seule (elle est fermée à chaque changement d'adresse, sinon elle resterait affichée par-dessus le profil). Fonctionnel.

![Profil de pierre_rt](./images/profil_depuis_tendances_resultat.png)

## Clic sur son propre nom

Clic sur `eren_rt` (l'utilisateur connecté) dans le fil : c'est son propre profil qui s'affiche, cette fois avec le bouton « Modifier le profil ». Fonctionnel.

![Propre profil avec bouton Modifier](./images/profil_proprie_nom.png)

# Tests fonctionnels du genre sur le profil

Cette page présente des captures d'écran démontrant le choix du genre et son affichage sur le profil (champs `gender` et `showGender` enregistrés par `updateProfile`).

## Valeur par défaut

Par défaut, « Je préfère ne pas le préciser » est sélectionné. La case « Afficher mon genre sur mon profil » est grisée : il n'y a rien à afficher. Fonctionnel.

![Genre non précisé, case grisée](./images/genre_defaut.png)

## Choix d'un genre

Dès qu'un genre est choisi (ici « Homme »), la case devient cochable. On la coche puis on clique sur « Enregistrer les modifications ». Fonctionnel.

![Genre choisi, case cochable](./images/genre_choisi.png)

## Résultat sur le profil

Le genre « Homme » s'affiche sous le nom d'utilisateur. Si la case n'est pas cochée, ou si le genre n'est pas précisé, rien n'est affiché. Fonctionnel.

![Genre affiché sur le profil](./images/genre_resultat.png)

Tests sur la base de données :

# Tests fonctionnels de la base de données

Cette page présente des captures d'écran démontrant que la base de données est bien construite et créée : le schéma conceptuel (MCD) d'une part, et la liste des tables réellement créées dans MariaDB d'autre part.

## Schéma conceptuel (MCD)

Le schéma graphique présente l'ensemble des entités (Utilisateur, Publication, Commentaire, Message, Groupe, Ami, Signalement, Bannissement, Hashtag…) et leurs relations (Publier, Commenter, Like Publication, Republier, Recevoir Msg, Appartient Groupe, etc.), avec leurs cardinalités et leurs attributs. Fonctionnel.

![Schéma graphique de la base de données](./images/db_schema_mcd.png)

## Tables créées dans la base

La liste des tables confirme que tout le schéma a été créé dans MariaDB : chaque table (`Utilisateur`, `Publication`, `Commentaire`, `Like_Publication`, `Recevoir_Msg`, `Appartient_Groupe`, `Bannissement`, `Hashtag`, `Tag_Publication`…) existe avec son instruction `CREATE TABLE`, ses clés primaires et ses clés étrangères (références `Utilisateur(id_utilisateur)` et `Publication(id_publication)`). Fonctionnel.

![Liste des tables créées](./images/db_liste_tables.png)

## Vérification dans MariaDB (`SHOW TABLES`)

Capture du terminal MariaDB, connecté à la base `PhotoVideo` : la commande `SHOW TABLES;` confirme la présence des 18 tables du schéma (Ami, Appartient_Groupe, Bannissement, Commentaire, Groupe, Hashtag, Like_Publication, Message, Notification, Publication, Signalement, Utilisateur…). Fonctionnel.

![Capture d'écran de MariaDB : SHOW TABLES](./images/db_show_tables.png)
Tests sur la base de donnees (requetes SQL) :

# Tests de la base de donnees — requetes SQL photo-video et signalement

Cette page presente les captures des resultats obtenus directement dans le terminal MariaDB pour les principales requetes SQL du projet : fil d'actualite, interactions, hashtags, amis et messagerie, puis moderation (signalements, masquage, suppression, bannissements). Chaque requete est executee dans MariaDB et son resultat affiche. Fonctionnel.

## Fil d'actualite global

La requete selectionne les publications publiques (`est_public = 1`), non masquees (`est_cacher = 0`) et non supprimees (`est_supprimer = 0`), jointes a leur auteur, triees de la plus recente a la plus ancienne : c'est le fil d'actualite global. Fonctionnel.

![Fil d'actualite global dans MariaDB](./images/bdd_fil_global.png)

## Publications et reposts d'un utilisateur

Une `UNION ALL` entre la table Publication et la table Repartager recupere, pour un `id_utilisateur` donne, ses publications et ses repartages avec la date d'action et le type d'action, tries par date decroissante. Fonctionnel.

![Publications et reposts d'un utilisateur](./images/bdd_fil_utilisateur.png)

## Interactions : likes, dislikes et commentaires

L'ajout d'un like est une transaction (`BEGIN` ... `COMMIT`) : insertion dans `Like_Publication` (`est_un_like = 1`) puis mise a jour du compteur `nombre_like` dans Publication. Le retrait supprime la ligne et decremente le compteur, le dislike est exclusif du like. Fonctionnel.

![Ajout d'un like](./images/bdd_like_ajout.png)

![Retrait d'un like](./images/bdd_like_retrait.png)

![Transaction : insertion du like](./images/bdd_like_transaction_inserer.png)

![Transaction : annulation (rollback)](./images/bdd_like_transaction_annuler.png)

![Transaction : validation (commit) et compteurs](./images/bdd_like_commit.png)

![Resultat des interactions like / dislike](./images/bdd_interactions_resultat.png)

![Resultat final : dislike exclusif du like](./images/bdd_dislike_resultat_final.png)

## Hashtags

La requete `INSERT INTO Contient_Tag` associe un hashtag existant a une publication, et la recherche dans le fil joint `Contient_Tag` et `Hashtag` pour afficher les publications d'un hashtag precis (`WHERE h.nom_hashtag = :nom_hashtag`). Fonctionnel.

![Lier un hashtag a une publication et rechercher par hashtag](./images/bdd_hashtag.png)

## Amis, messagerie et groupes

La demande d'ami est un `INSERT INTO Ami` (statut, date, demandeur, receveur) ; l'envoi d'un message dans un groupe ou un MP insere dans Message puis le `SELECT ... ORDER BY date_envoie ASC` liste la conversation ; la reaction associe un emoji a un message via `Reaction_Msg`. Fonctionnel.

![Envoi d'une demande d'ami](./images/bdd_ami_demande.png)

![Envoi d'un message dans un groupe / MP](./images/bdd_message_envoi.png)

![Liste des messages d'une conversation](./images/bdd_messages_liste.png)

![Reaction associee a un message](./images/bdd_reaction_message.png)

## Moderation : signalements et bannissements

Un signalement sur une publication (utilisateur humain) insere dans `Signalement` lie a la publication ; un signalement sur un commentaire passe par la table `Concerner_Com` pour ne pas melanger les identifiants. Le tableau de bord de moderation affiche les signalements « En attente » (avec le plaignant, ou « [Systeme Automatique] » pour les signalements automatiques), puis le moderateur passe le statut a « Traite ». Fonctionnel.

![Signalement sur une publication](./images/bdd_signalement_publication.png)

![Signalement sur un commentaire](./images/bdd_signalement_commentaire.png)

![Dashboard moderation : signalements en attente](./images/bdd_moderation_attente.png)

![Modification du statut d'un signalement](./images/bdd_signalement_statut.png)

La moderation masque une publication (`est_cacher = 1`) ou la supprime en soft delete (`est_supprimer = 1`), et prononce un bannissement via `INSERT INTO Bannissement` (motif, duree en jours, caractere definitif, date de debut, utilisateur). Fonctionnel.

![Masquage d'une publication (est_cacher = 1)](./images/bdd_publication_masquer.png)

![Suppression logique d'une publication (est_supprimer = 1)](./images/bdd_publication_supprimer.png)

![Bannissement d'un utilisateur](./images/bdd_bannissement.png)
