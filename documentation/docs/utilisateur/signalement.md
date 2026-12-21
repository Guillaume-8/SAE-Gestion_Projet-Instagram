---
title: Signalements et modération
sidebar_label: Signalements & Modération
sidebar_position: 4
---

# Signalements et modération

Ce guide explique comment signaler une publication ou un commentaire sur **LifeInvader**, comment fonctionne la détection automatique par l'IA, quels sont les droits des modérateurs et des administrateurs, et comment utiliser le panneau de modération.

## 1. Signaler un contenu

Tout utilisateur connecté peut signaler un contenu contraire aux règles de la plateforme (insultes, harcèlement, spam, lien suspect, contenu sensible ou usurpation d'identité).

### Signaler une publication

1. Ouvrez la publication concernée.
2. Cliquez sur l'option **Signaler** associée au post.
3. Indiquez le **motif** du signalement, puis validez.

> **Masquage automatique :** lorsqu'une même publication atteint **10 signalements**, elle est automatiquement masquée du fil d'actualité en attendant sa vérification par l'équipe de modération.

### Signaler un commentaire

1. Repérez le commentaire problématique sous une publication.
2. Cliquez sur l'option **Signaler** du commentaire et renseignez le motif.
3. Le signalement est relié à la fois au commentaire et à sa publication d'origine afin que la modération puisse juger dans le bon contexte.

### Signalements automatiques (IA)

En complément des signalements humains, un système de détection automatique analyse les contenus sensibles ou suspects. Lorsqu'une anomalie est détectée, un signalement marqué **Système IA** est créé automatiquement (sans plaignant humain) et ajouté à la file d'attente.

## 2. Rôles : Modérateur et Administrateur

L'accès au panneau de modération (`/admin`) est réservé au staff. Par défaut, un compte sans droits dispose du rôle **Utilisateur** et reçoit un refus d'accès (`403`). Les fonctionnalités affichées s'adaptent automatiquement au rôle connecté :

| Fonctionnalité | Utilisateur | Modérateur | Administrateur |
| :--- | :---: | :---: | :---: |
| Signaler une publication ou un commentaire | Oui | Oui | Oui |
| Consulter la file de signalements (filtres et tris) | Non | Oui | Oui |
| Consulter le détail des signalements regroupés | Non | Oui | Oui |
| Voir la publication d'origine d'un commentaire | Non | Oui | Oui |
| Masquer une publication | Non | Oui | Oui |
| Supprimer une publication ou un commentaire | Non | Oui | Oui |
| Ignorer un signalement (post ou commentaire) | Non | Oui | Oui |
| Consulter l'historique et la liste des bannis | Non | Oui | Oui |
| Consulter le profil de modération (casier) | Non | Oui | Oui |
| Bannir un compte (7 jours, 30 jours ou définitif) | Non | Non | Oui |
| Lever un bannissement (débannir) | Non | Non | Oui |
| Accéder à l'onglet Utilisateurs (annuaire complet) | Non | Non | Oui |
| Nommer ou rétrograder un modérateur | Non | Non | Oui |
| Supprimer définitivement un compte | Non | Non | Oui |

> **Sécurité :** un administrateur ne peut ni se bannir, ni supprimer son propre compte, ni modifier le rôle ou bannir un autre administrateur.

*(En phase de test, un sélecteur **Mode actif** en haut à droite de l'interface permet de basculer entre **Administrateur** et **Modérateur**.)*

## 3. Utiliser le panneau de modération (`/admin`)

En haut de la page, quatre indicateurs récapitulent l'état de la plateforme en temps réel : **En attente** (nombre de contenus distincts et total de signalements), **Alertes IA**, **Comptes bannis** et **Utilisateurs** (dont membres du staff). Le bouton **Actualiser** recharge la vue active.

### Onglet « En attente »

Cet onglet centralise tous les contenus en attente de traitement.

![Vue globale de l'onglet En attente](/img/admin-attente.png)

* **Filtres et tris :**
  * **Source :** *Toutes les sources*, *Alertes IA uniquement* ou *Signalements humains uniquement*.
  * **Type :** *Posts et commentaires*, *Publications uniquement* ou *Commentaires uniquement*.
  * **Tri :** *Plus récents d'abord* ou *Plus signalés d'abord*.
* **Regroupement des signalements multiples :** si un même contenu est signalé plusieurs fois, il apparaît sur une seule carte avec un badge cliquable (`X signalements`). Cliquer dessus ouvre la fenêtre **Détails des signalements** listant chaque plaignant (ou **Système IA**), la date, l'heure et le motif exact.
* **Publications :** affiche l'auteur, le texte, la photo ou la vidéo associée, ainsi que le badge **Masqué** si le post a déjà été caché (manuellement ou au 10e signalement).
* **Commentaires :** affiche un extrait du post parent et un bouton **Voir le post** permettant d'ouvrir la **Publication d'origine** (texte et média) dans une fenêtre dédiée.
* **Actions disponibles :**
  * **Supprimer :** effectue une suppression logique (soft-delete) pour une publication ou supprime définitivement un commentaire, puis clôture les signalements associés.
  * **Masquer** *(publications non masquées uniquement)* : retire la publication du fil d'actualité sans la supprimer.
  * **Bannir** *(Administrateur uniquement)* : ouvre la fenêtre de sanction visant l'auteur du contenu signalé (l'auteur du commentaire s'il s'agit d'un commentaire).
  * **Ignorer :** classe le signalement sans suite et réinitialise le compteur du contenu concerné (ignorer un commentaire n'affecte pas la publication parente).

### Profil de modération (casier)

Cliquer sur le pseudonyme d'un utilisateur (ou sur **Gérer le compte**) ouvre son **Profil de modération** avec son rôle actuel et trois compteurs :

* **Signalements reçus** (sur ses publications et ses commentaires).
* **Posts supprimés** par la modération.
* **Bannissements** enregistrés.

![Profil de modération d'un utilisateur](/img/admin-profil.png)

Les **Administrateurs** y disposent également des actions pour **Nommer modérateur** ou **Rétrograder en utilisateur**, **Bannir le compte** ou **Supprimer définitivement le compte** (avec nettoyage des données liées).

### Bannissement d'un utilisateur *(Administrateur)*

Lors du clic sur **Bannir**, une fenêtre demande obligatoirement :

1. Un **motif officiel**.
2. Une **durée de sanction** : **1 semaine (7 jours)**, **1 mois (30 jours)** ou **Définitif (à vie)**.

### Onglet « Historique »

Conserve la trace d'audit de tous les signalements déjà traités avec leur statut final (**Traité (Supprimé)**, **Traité (Masqué)** ou **Traité (Ignoré)**), le type de contenu, la date et l'heure, le motif, la source (**Système IA** ou pseudo du plaignant) et un lien vers l'auteur ciblé.

![Onglet Historique des signalements](/img/admin-historique.png)

### Onglet « Bannis »

Liste l'ensemble des comptes sanctionnés, triés par sévérité (bannissements définitifs en premier, puis par durée décroissante). Une mention **Expiré** apparaît lorsque la date de fin d'une suspension temporaire est dépassée.

![Onglet Comptes bannis](/img/admin-bannis.png)

Une barre de recherche filtre la liste par pseudonyme ou par motif. Les **Administrateurs** peuvent révoquer une sanction à tout moment via **Lever la restriction**.

### Onglet « Utilisateurs » *(Administrateur)*

Accessible uniquement aux administrateurs, cet onglet affiche l'annuaire complet des membres classés hiérarchiquement (**Administrateurs**, puis **Modérateurs**, puis **Utilisateurs**), avec leur nombre de bannissements et un badge **Banni** en cas de sanction active.

![Onglet Utilisateurs](/img/admin-utilisateurs.png)

Il propose une barre de recherche (par pseudo, nom ou rôle) et un filtre déroulant par rôle. Le bouton **Gérer le compte** ouvre directement le profil de modération de l'utilisateur.
