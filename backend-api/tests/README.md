# Tests unitaires — backend-api

## Installation (une seule fois)

```bash
cd backend-api
npm install --save-dev jest supertest
```

## Lancement

```bash
npm test
```

Les tests ne nécessitent **aucune base de données** : la couche MariaDB est
simulée (`jest.unstable_mockModule` sur `db.js`).

## Contenu

| Fichier | Ce qui est vérifié |
| --- | --- |
| `upload-utils.test.js` | extensions autorisées, refus de `.php`, noms UUID, chemins piégés |
| `auth.test.js` | hachage des mots de passe, signature et vérification des jetons, expiration |
| `admin-routes.test.js` | 401 sans jeton, 403 par rôle, refus de bannir un administrateur, rôles valides |

## Note technique

`backend-api` est en ESM (`"type": "module"`) : Jest doit être lancé avec
`--experimental-vm-modules`, ce que fait déjà le script `test` du
`package.json`.
