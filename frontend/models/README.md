# Modèles de détection — modération des images

Ce dossier contient les fichiers nécessaires à la modération automatique des
images (voir `frontend/js/moderation.js`).

## Contenu attendu

| Fichier | Rôle |

| `nudenet-320n.onnx` | Modèle NudeNet v3 (détection de nudité), chargé par `js/vendor/nudity-guard.js`
| `NUDENET-LICENSE-AGPL-3.0.md` | Licence du modèle (AGPL-3.0)

## Comportement si le modèle est absent

L'application ne bloque pas : la vérification est simplement signalée comme
indisponible dans l'interface (publication, photo de profil, messagerie), et
l'envoi reste possible. C'est volontaire, pour qu'une démo ou un poste sans le
modèle reste utilisable.

## Détection de gestes (doigt d'honneur)

Elle utilise MediaPipe Hands, chargé depuis un CDN (`cdn.jsdelivr.net`) et
nécessite WebGL. Sans WebGL ou sans accès au CDN, seule la détection de nudité
fonctionne ; l'interface l'indique aussi.

## Licence

Le modèle NudeNet est distribué sous **AGPL-3.0** : voir
`NUDENET-LICENSE-AGPL-3.0.md`. Cette licence impose des obligations si le
service est mis à disposition sur un réseau — à mentionner dans le rapport de
projet.
