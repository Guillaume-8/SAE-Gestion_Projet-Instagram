---
sidebar_position: 3
---

# Publications

Cette page explique comment publier une photo ou une vidéo, appliquer un
filtre et choisir qui peut voir la publication.

## Publier une photo

1. Dans la barre de navigation, cliquer sur **« Publier »** (`#/publish`).
2. Ajouter l'image de deux façons :
   - **glisser-déposer** le fichier dans la zone d'upload ;
   - ou **cliquer sur la zone** pour ouvrir le sélecteur de fichiers.
3. L'aperçu s'affiche. Sous l'aperçu, une **bande de filtres** apparaît :

   | Filtre | Effet |
   | --- | --- |
   | Original | Aucun filtre (par défaut) |
   | Noir & blanc | Moyenne des trois composantes de couleur |
   | Sépia | Teinte brune façon photo ancienne |
   | Contraste | Écarte les couleurs de la valeur médiane |
   | Luminosité | Éclaircit l'image |
   | Négatif | Inverse les couleurs |
   | Saturation | Rend les couleurs plus vives |
   | Chaud | Renforce les rouges, atténue les bleus |

   Un clic sur une vignette applique le filtre à l'aperçu. Les filtres ne se
   cumulent pas : cliquer sur « Sépia » puis « Noir & blanc » donne du noir et
   blanc, pas un mélange.

4. Écrire une **légende** (2 200 caractères maximum). Les **hashtags** peuvent
   être saisis dans le champ dédié ou directement dans la légende : ils sont
   détectés automatiquement et rattachés à la publication.
5. Choisir la **visibilité** (voir plus bas).
6. Cliquer sur **« Publier »**. Un message confirme la création et le fil
   d'actualité s'ouvre avec la nouvelle publication.

:::info Le filtre est appliqué définitivement
L'image est « cuite » avec son filtre dans le navigateur **avant** l'envoi :
le serveur reçoit une image déjà filtrée. Le filtre ne peut donc pas être
retiré après publication — il faut republier une autre image.
:::

## Publier une vidéo

Le même écran accepte les vidéos (`MP4`, `WebM`). Deux différences :

- **pas de filtres** : la bande de filtres n'apparaît pas pour une vidéo ;
- l'aperçu est un lecteur vidéo avec les contrôles du navigateur.

La vidéo est envoyée telle quelle, sans réencodage.

## Choisir la visibilité

| Option | Effet en base | Qui voit la publication |
| --- | --- | --- |
| **Public** (par défaut) | `est_public = 1` | Tout le monde |
| **Amis uniquement** | `est_public = 0` | Uniquement les amis acceptés |

Quand « Amis uniquement » est sélectionné, la liste des amis concernés
s'affiche sous l'option, pour savoir précisément qui verra la publication.
Sans ami, un message prévient que personne ne la verra.

## Formats et tailles

| Type | Formats | Taille |
| --- | --- | --- |
| Image | JPG, PNG, GIF, WebP | 20 Mo maximum (voir remarque) |
| Vidéo | MP4, WebM | 20 Mo maximum (voir remarque) |

:::warning Écart entre l'interface et le serveur
L'interface accepte les fichiers jusqu'à **50 Mo**, mais le serveur refuse
au-delà de **20 Mo** (limite de l'upload). Un fichier entre 20 et 50 Mo passe
la vérification du navigateur puis échoue à l'envoi. En pratique, rester sous
20 Mo.
:::

## Ce qui se passe côté serveur

Cette partie est gérée par l'API (Pierre & Mathias) ; elle est utile pour
comprendre où sont stockés les médias.

1. Le navigateur envoie une requête `POST /api/posts` en
   `multipart/form-data`, avec le fichier (`media`), la légende (`caption`) et
   la visibilité (`visibility`). La requête doit porter le jeton de session.
2. Le serveur vérifie le type MIME (image ou vidéo uniquement) et la taille.
3. **Le nom d'origine du fichier n'est jamais conservé** : le serveur génère
   un **UUID v4** suivi de l'extension validée (par exemple
   `f47ac10b-58cc-4372-a567-0e02b2c3d479.jpg`). Cela évite les collisions
   entre deux fichiers homonymes et empêche le dépôt d'un script exécutable.
4. Le fichier est écrit dans `backend-api/uploads/`, et **seul son nom** est
   enregistré en base :

   | Colonne | Contenu |
   | --- | --- |
   | `nom_fichier_photo` | Nom du fichier image (ou `NULL`) |
   | `nom_fichier_video` | Nom du fichier vidéo (ou `NULL`) |
   | `texte_description` | Légende (hashtags inclus) |
   | `est_public` | `1` public, `0` amis uniquement |
   | `id_utilisateur` | Auteur de la publication |

5. Les hashtags de la légende sont extraits et reliés dans la table
   `Contient_Tag` (création du tag s'il n'existe pas).
6. L'API renvoie la publication complète, prête à être affichée. Le média est
   ensuite servi par Apache sur `/api/users/media/<uuid>.<ext>`.

:::info Images et filtres
Les images importées sont **redimensionnées à 1 080 px** dans le navigateur
avant l'envoi, et le filtre éventuel est appliqué à ce moment-là. Une photo de
téléphone de 12 Mpx ne part donc jamais en pleine résolution.
:::

## Erreurs fréquentes

| Message | Cause | Solution |
| --- | --- | --- |
| « Format non supporté » | Fichier qui n'est ni image ni vidéo | Choisir un format de la liste |
| « Le fichier dépasse 50 Mo » | Fichier trop lourd pour l'interface | Compresser avant l'envoi |
| « Erreur serveur lors de la publication » | Fichier refusé par le serveur (type ou taille) | Vérifier le format et rester sous 20 Mo |
| Publication absente après rechargement | Jeton expiré : l'envoi a échoué et l'affichage était local | Se reconnecter, puis republier |
| Publication absente du fil | Publication en « Amis uniquement » et vous n'êtes pas ami | Changer la visibilité |

## Supprimer ou modifier une publication

La suppression et l'édition d'une publication ne sont pas encore disponibles
depuis l'interface. Les champs `est_supprimer` et `est_cacher` existent en base
pour la modération (soft-delete), mais aucune route utilisateur ne les expose.
