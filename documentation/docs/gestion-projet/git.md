---
sidebar_position: 3
---

# Workflow Git et GitHub

Cette page décrit l'organisation du dépôt GitHub
(`Guillaume-8/SAE-Gestion_Projet-Instagram`) : nommage des branches,
convention de commits et processus de Pull Request avant fusion.

## Stratégie de branches

L'équipe utilise un modèle simple articulé autour de quatre types de branches,
**sans branches dédiées permanentes** par membre ni par outil :

| Type de branche | Usage | Durée de vie |
| --- | --- | --- |
| `main` | Version stable du projet (rendus et démonstrations) | Permanente |
| `dev` | Branche d'intégration commune des nouvelles fonctionnalités et correctifs | Permanente |
| `feature/<nom-court>` | Développement d'une nouvelle fonctionnalité ou ajout important | Temporaire (supprimée après fusion) |
| `fix/<nom-court>` | Correction d'un bug ou d'une régression | Temporaire (supprimée après fusion) |

Exemples de noms de branches :

- `feature/filtres-photo`
- `feature/messagerie-socket`
- `fix/limite-upload`
- `fix/recalcul-likes`

:::info Aucune branche dédiée permanente
Personne ne travaille durablement sur une branche personnelle ou sur une
branche dédiée à l'IA. Chaque évolution part d'une branche temporaire issue de
`dev`, puis revient dans `dev` via une Pull Request. Une branche de travail
ponctuelle `docs` a toutefois été utilisée pour regrouper la mise en place et
la revue de la documentation Docusaurus avant intégration.
:::

## Convention de commits

Les messages de commit suivent le format des **commits conventionnels** :

```text
<type>: <description courte à l'impératif ou au présent>
```

| Préfixe | Quand l'utiliser | Exemple concret (LifeInvader) |
| --- | --- | --- |
| `feat:` | Ajout d'une nouvelle fonctionnalité | `feat: ajout des filtres photo avant publication` |
| `fix:` | Correction d'un bug | `fix: empêche le cumul like et dislike sur un post` |
| `docs:` | Ajout ou modification de documentation | `docs: rédige les pages scrum, trello, git et ia-usage` |
| `style:` | Mise en forme visuelle ou formatage sans changement de logique | `style: ajuste l'espacement des cartes du fil` |
| `refactor:` | Réorganisation du code sans changement de comportement | `refactor: découpe les appels API dans api.js` |
| `test:` | Ajout ou mise à jour de tests | `test: vérifie l'unicité de la republication` |
| `chore:` | Maintenance, configuration ou dépendances | `chore: met à jour la configuration Docusaurus` |

## Workflow de Pull Requests

Aucune fonctionnalité ni page de documentation finale n'est fusionnée sans
relecture. Le déroulement standard est le suivant :

1. **Synchroniser la base** : se placer sur `dev` et récupérer les derniers changements (`git pull origin dev`).
2. **Créer une branche temporaire** : `git checkout -b feature/<nom>` ou `fix/<nom>`.
3. **Développer et committer** par étapes cohérentes avec des messages conventionnels (`feat:`, `fix:`, `docs:`, etc.).
4. **Pousser la branche** sur GitHub : `git push -u origin <nom-de-la-branche>`.
5. **Ouvrir une Pull Request** vers `dev` (ou vers `main` lors d'une stabilisation) en précisant ce qui a été modifié et ce qu'il faut vérifier.
6. **Relecture avant fusion** : au moins un autre membre relit le diff, teste la fonctionnalité (ou vérifie les pages Markdown) et demande des ajustements si nécessaire.
7. **Fusionner la PR** une fois validée, puis mettre à jour la carte correspondante dans [Trello](./trello.md) (colonne **Terminé**).

:::warning Vérifications avant de committer de la documentation
Avant toute Pull Request touchant `documentation/`, vérifier les points suivants :

```bash
npm run build   # doit passer sans erreur
```

- Chaque nouvelle page est déclarée dans `sidebars.js`.
- Un seul titre `#` par page.
- Les liens relatifs entre pages fonctionnent.
- Aucun dossier `node_modules/`, `build/` ou `.docusaurus/` n'apparaît dans le diff.
:::

## Erreurs fréquentes

| Situation | Cause | Solution |
| --- | --- | --- |
| Conflit lors de la fusion | Deux branches ont modifié les mêmes lignes (ex. `sidebars.js`) | Récupérer `dev`, résoudre les conflits localement, tester puis pousser |
| Page absente du menu latéral | Fichier créé dans `docs/` mais non déclaré | L'ajouter dans `sidebars.js` et relancer `npm run build` |
| Fichiers générés dans le diff | `node_modules/`, `build/` ou `.docusaurus/` ajoutés par erreur | Retirer ces dossiers du suivi Git et vérifier le `.gitignore` |
| Commit peu explicite | Message libre de type « maj » ou « fix » | Reformuler selon `<type>: <résumé précis>` |
