---
sidebar_position: 6
---

# Filtres et retouche photo

LifeInvader propose huit rendus photo (l'original et sept filtres) que l'on
peut appliquer à une publication ou à sa photo de profil. Les deux écrans
utilisent le même moteur, `frontend/js/filters.js` : ce que vous voyez dans
l'aperçu est exactement ce qui sera envoyé au serveur.

## Appliquer un filtre à une publication

1. Ouvrir **« Publier »** (`#/publish`) depuis la barre de navigation.
2. Choisir une photo, ou la glisser dans la zone d'upload.
3. L'aperçu s'affiche et la bande des huit vignettes apparaît en dessous.
4. Cliquer sur une vignette : l'aperçu est recalculé immédiatement.
5. Changer de filtre autant de fois que nécessaire : chaque choix repart de
   l'image d'origine, les filtres ne s'empilent pas.
6. Cliquer sur **« Original »** pour revenir à la photo de départ.
7. Renseigner la légende et la visibilité, puis publier.

Une fois la publication envoyée, le filtre est **cuit dans l'image** : il ne
s'agit pas d'un réglage que l'on peut retirer plus tard, mais d'une photo
déjà transformée. C'est ce qui garantit que tous les navigateurs affichent
la même chose, y compris sur mobile.

### Ce qui se passe techniquement

| Étape | Détail |
| --- | --- |
| Redimensionnement | l'image est ramenée à **1080 × 1080 px** au maximum |
| Application | le filtre est appliqué au canvas, pixel par pixel |
| Export | JPEG qualité **0,82**, soit environ 150 Ko |
| Envoi | le fichier filtré part vers l'API, avec un nom en UUID |

Ce traitement évite d'envoyer une photo de téléphone de 8 Mo : le fil reste
rapide et le stockage serveur reste maîtrisé.

## Les huit rendus

| Vignette | Effet |
| --- | --- |
| Original | aucune modification |
| Noir & blanc | désaturation complète |
| Sépia | teinte chaude façon photo ancienne |
| Contraste | noirs plus profonds, blancs plus francs |
| Luminosité | image éclaircie |
| Négatif | inversion des couleurs |
| Saturation | couleurs plus vives |
| Chaud | balance des couleurs vers l'orange |

## Filtre sur la photo de profil

1. Ouvrir **« Modifier le profil »**.
2. Choisir un fichier image : la bande de vignettes apparaît sous le champ.
3. Sélectionner un filtre, puis enregistrer.

L'avatar est enregistré en **512 px**, JPEG qualité 0,85 : assez net pour
être affiché en grand sur un profil, assez léger pour rester en base.

Si vous renseignez une **URL d'image** au lieu d'un fichier, la bande de
vignettes est masquée : on ne peut pas filtrer une image hébergée ailleurs,
seulement la recadrer à la taille d'un avatar.

## Ce que la retouche ne fait pas

- **Pas de cumul** : on choisit un rendu, pas une combinaison.
- **Pas de réglage fin** (exposition, contraste manuel) : les filtres sont
  des préréglages.
- **Pas de recadrage ni de rotation** : l'image est simplement ramenée dans
  un carré de 1080 px.
- **Pas de filtre sur les vidéos** : la bande est masquée dès qu'un fichier
  vidéo est sélectionné.

## Vérifier les filtres sans publier

Une page de démonstration autonome est fournie dans
`frontend/demo-filtres/` : elle applique les huit rendus à une image de
votre choix, sans connexion ni envoi au serveur. Pratique pour juger un
filtre avant de publier, ou pour une démonstration en soutenance.

## En cas de problème

| Symptôme | Cause probable | Solution |
| --- | --- | --- |
| La bande de vignettes n'apparaît pas | fichier vidéo, ou format non lisible par le navigateur | utiliser un JPEG ou un PNG |
| L'aperçu reste vide | fichier trop volumineux ou corrompu | essayer une autre image |
| Le filtre n'apparaît pas dans le fil | ancienne version du JS en cache | `Ctrl+Shift+R` |
| L'image publiée semble floue | photo d'origine plus petite que 1080 px | utiliser une source de meilleure résolution |
| Le filtre n'est plus modifiable après publication | comportement normal | le filtre est appliqué définitivement |
