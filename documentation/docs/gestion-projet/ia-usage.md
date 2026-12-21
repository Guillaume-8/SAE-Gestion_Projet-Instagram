---
sidebar_position: 4
---

# Utilisation de l'IA

Cette page est **obligatoire** selon le sujet de la SAÉ. Elle détaille de façon
transparente les outils d'intelligence artificielle utilisés par l'équipe, leur
rôle dans le projet, l'organisation mise en place pour encadrer leur usage et
un retour d'expérience critique.

## Outils utilisés

Trois assistants d'IA générative ont été mobilisés par les membres de l'équipe
selon les besoins et les préférences de chacun :

| Outil | Usages principaux dans le projet |
| --- | --- |
| **ChatGPT** | Aide à la programmation, débogage, explication de concepts techniques, structuration et relecture de documentation |
| **Gemini** | Aide au code et au débogage, génération de squelettes documentaires et vérification de cohérence rédactionnelle |
| **Claude** | Rédaction structurée, assistance sur le code / débogage et relecture de pages techniques ou utilisateur |

## Comment l'IA a été utilisée

L'usage de l'IA s'est concentré sur deux volets complémentaires :

### 1. Programmation (aide au code et débogage)

- Compréhension et résolution d'erreurs rencontrées lors du développement
  (Front-End, routes API Node, requêtes SQL, intégration Socket.io,
  configuration serveur).
- Déblocage ponctuel sur la logique de certaines fonctionnalités (par exemple
  validation de formulaires, gestion d'upload ou appels `fetch`).
- Refactorisation et propositions d'améliorations ensuite relues et adaptées au
  code réel de LifeInvader.

### 2. Documentation (squelettes et relecture)

- Génération de **squelettes structurés** pour les pages Docusaurus (plan de
  sections `##`, tableaux à compléter, encarts `:::info` / `:::warning`).
- **Remplissage manuel ensuite avec les informations concrètes du projet** :
  noms exacts des routes API, colonnes MariaDB, messages d'erreur affichés dans
  l'interface, règles de gestion et limites réellement observées.
- Relecture orthographique, homogénéisation du style entre les pages et repérage
  d'incohérences rédactionnelles.

## Organisation mise en place

Pour éviter les dérives d'un copier-coller non contrôlé, l'équipe a appliqué
plusieurs règles alignées sur le reste du projet :

- **Pas de branches dédiées à l'IA** : les contributions assistées par IA
  suivent exactement le même circuit que le reste du dépôt (branches
  `feature/` ou `fix/`, commits conventionnels, Pull Request — voir
  [Workflow Git et GitHub](./git.md)).
- **Relecture humaine systématique avant fusion** : chaque bout de code ou de
  documentation généré ou aidé par IA est relu et testé par un membre avant
  d'être validé dans une Pull Request.
- **Vérification systématique sur la réalité du dépôt** : aucune page de
  documentation générée sous forme de squelette n'est publiée telle quelle ; les
  valeurs techniques (ports, routes, tables, formats, tailles maximales) sont
  confrontées au code et à la base de données.
- **Validation technique avant merge** : pour la documentation, passage
  obligatoire de `npm run build` et contrôle des liens et de `sidebars.js`.

:::info Exemple concret de vérification contre le dépôt réel
Dans les pages utilisateur complétées par l'équipe, la vérification manuelle a
permis de documenter l'état réel de l'application plutôt qu'un fonctionnement
idéalisé : écart entre la limite d'upload côté navigateur (**50 Mo**) et celle
du serveur (**20 Mo**), likes de commentaires et publications enregistrées
(`#/saved`) stockés uniquement en local, ou encore route
`POST /api/posts/:id/share` présente côté serveur mais sans bouton dans
l'interface.
:::

## Retour d'expérience critique

### Points positifs

- **Gain de temps sur la structure** : partir d'un squelette clair généré par
  IA accélère la mise en forme des pages Docusaurus et aide à garder une
  présentation homogène entre plusieurs rédacteurs.
- **Aide efficace au débogage** : expliquer un message d'erreur précis ou
  isoler une cause probable fait gagner un temps précieux pendant des sprints
  courts d'une semaine.
- **Amélioration de la clarté** : les reformulations facilitent la séparation
  entre les explications destinées à l'utilisateur final et les encarts
  techniques (`:::info Côté technique`).

### Limites et risques rencontrés

- **Absence de contexte direct du dépôt** : sans accès au code réel (ou face à
  une documentation obsolète), l'IA risque d'inventer des routes, des tables ou
  des comportements inexistants. Par exemple, `installation/database.md`
  décrivait encore l'ancienne base SQLite après la migration vers MariaDB
  `PhotoVideo` — seule une connaissance réelle du projet permet de repérer ce
  type de décalage.
- **Vigilance sur les petits écarts de cohérence** : la relecture humaine reste
  indispensable pour détecter des détails factuels ou arithmétiques (comme un
  décompte de pages incohérent dans l'index documentaire, ou des bandeaux
  `:::note Page à rédiger` restés en haut de pages pourtant complétées).
- **Risque de contenu générique ou trop confiant** : un squelette non retravaillé
  donne une documentation vague qui ne reflète ni les choix de l'équipe ni les
  limites connues de l'application.
- **Temps de vérification à ne pas sous-estimer** : le temps gagné à la
  génération est en partie réinvesti dans la lecture critique, le test et
  l'adaptation aux conventions du groupe.

:::warning Ce que nous retiendrons pour un prochain projet
L'IA est un bon **accélérateur de rédaction et d'analyse**, mais elle ne
remplace ni la compréhension du code ni la communication entre pôles. Fixer
dès le départ une règle simple (« l'IA propose un squelette ou une piste, le
membre responsable vérifie, remplit avec les faits réels et fait relire en PR »)
reste la meilleure manière d'en tirer parti sans dégrader la qualité.
:::

## Récapitulatif

| Critère | Approche retenue sur LifeInvader |
| --- | --- |
| Outils utilisés | ChatGPT, Gemini, Claude |
| Usages principaux | Programmation (aide au code / débogage) et documentation (squelettes + relecture) |
| Intégration Git | Aucune branche dédiée ; Pull Requests classiques avec relecture humaine |
| Contrôle qualité | Remplissage avec les vraies données techniques, tests manuels, `npm run build` |
| Bilan global | Utile pour structurer et déboguer rapidement, mais impose une vérification rigoureuse |
