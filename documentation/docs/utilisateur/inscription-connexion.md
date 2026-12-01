---
sidebar_position: 2
---

# Inscription et connexion

Cette page décrit comment créer un compte sur LifeInvader et comment s'y
connecter.

## Créer un compte

1. Ouvrir **https://localhost** : la page de connexion s'affiche.
2. Cliquer sur **« S'inscrire »** sous le formulaire.
3. Remplir les quatre champs :

| Champ | Obligatoire | Remarque |
| --- | --- | --- |
| Nom d'utilisateur | oui | Identifiant unique, utilisé partout dans l'application |
| Nom complet | oui | Affiché sur le profil (découpé en prénom + nom en base) |
| Email | oui | Unique lui aussi, sert d'identifiant de connexion |
| Mot de passe | oui | **6 caractères minimum** |

4. Cliquer sur **« Créer un compte »**.

Le compte est créé et la session ouverte immédiatement : l'application
redirige vers le fil d'actualité (`#/feed`).

:::warning Deux erreurs possibles à l'inscription
- **« Pseudonyme ou email déjà utilisé »** : un compte existe déjà avec l'un
  des deux. Choisir un autre identifiant ou se connecter.
- **« Le mot de passe doit faire au moins 6 caractères »** : la vérification
  est faite côté serveur, pas seulement dans le navigateur.
:::

## Se connecter

1. Saisir dans le premier champ **le nom d'utilisateur _ou_ l'email** : les
   deux fonctionnent.
2. Saisir le mot de passe.
3. Cliquer sur **« Se connecter »**.

En cas d'erreur, le message **« Identifiants incorrects »** s'affiche sous le
formulaire. Par sécurité, il ne précise pas si c'est l'identifiant ou le mot
de passe qui est faux.

## Rester connecté

À la connexion, le serveur renvoie un **jeton** que le navigateur conserve.
Il permet de rester connecté après un rechargement de page et d'être reconnu
sur toutes les pages (publication, messages, profil).

La session expire au bout d'un délai fixé côté serveur. Une fois expirée,
les actions protégées (publier, modifier le profil, aimer) ne sont plus
acceptées par l'API. L'enregistrement du profil affiche alors
**« Votre session a expiré. Reconnectez-vous »** ; pour les autres actions,
le plus sûr est de se reconnecter avant de recommencer, afin de ne pas croire
à un succès qui n'aurait pas été enregistré.

## Se déconnecter

Le menu de l'en-tête propose **« Se déconnecter »** : le jeton est effacé du
navigateur et la page de connexion réapparaît.

## Sécurité des mots de passe

- Le mot de passe n'est **jamais stocké en clair** : le serveur le hache avec
  **bcrypt** avant de l'enregistrer en base.
- Il n'est jamais renvoyé par l'API, même au propriétaire du compte.
- La connexion est vérifiée en comparant le mot de passe saisi au hash stocké,
  jamais par une comparaison de texte.

:::info Côté technique
- `POST /api/auth/register` → crée le compte et renvoie `{token, user}` (201).
- `POST /api/auth/login` → accepte `identifiant` (pseudo ou email) et
  `motDePasse`, renvoie `{token, user}` (200).
- Le jeton est signé côté serveur (HMAC) et contient l'identifiant de
  l'utilisateur et sa date d'expiration. Il est envoyé ensuite dans l'en-tête
  `Authorization: Bearer <jeton>`.
- Codes d'erreur : `400` champs manquants ou mot de passe trop court,
  `409` pseudonyme/email déjà pris, `401` identifiants incorrects.
:::

## Questions fréquentes

**J'ai oublié mon mot de passe.**
Il n'existe pas encore de procédure de réinitialisation automatique. En
développement, un administrateur peut modifier le hash directement en base.

**Puis-je changer mon nom d'utilisateur ?**
Oui, depuis **Profil → Modifier le profil**. Attention : la messagerie
identifie les utilisateurs par leur pseudonyme ; les anciens messages restent
associés à l'ancien nom.

**Le compte peut-il être privé ?**
Oui, l'option se trouve dans **Paramètres → Confidentialité**. Un compte privé
ne montre son contenu qu'à ses amis.
