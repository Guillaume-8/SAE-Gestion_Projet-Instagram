---
sidebar_position: 8
---

# Procédures de tests


**Responsable** : Enes (Responsable Test)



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
