# Docker — mémo de démarrage

Pile complète : Apache (`web`), API publications (`api`), messagerie
(`messagerie`) et base MariaDB (`mariadb`).

## Fichiers à déposer dans le dépôt

```
docker-compose.yml                     (racine)
.env.example                           (racine, à copier en .env)
docker/httpd.conf
backend-api/Dockerfile
backend-api/.dockerignore
backend-api/config.js                  (remplace l'existant)
backend-messagerie/Dockerfile
backend-messagerie/.dockerignore
backend-messagerie/bdd.js              (remplace l'existant)
```

## Démarrage

```bash
docker compose up -d --build
docker compose ps
```

- Application : http://localhost:8080
- Panneau admin : http://localhost:8080/admin.html

## Vérifications

```bash
curl -s http://localhost:8080/api/users | head -c 150
curl -s http://localhost:8080/api/utilisateurs | head -c 150
docker compose exec mariadb mariadb -uroot -proot -e "USE PhotoVideo; SHOW TABLES;"
```

## Commandes utiles

```bash
docker compose logs -f api          # journaux d'un service
docker compose restart web          # recharger Apache
docker compose up -d --build api    # reconstruire après un changement backend
docker compose down                 # arrêter (les volumes restent)
docker compose down -v              # arrêter et effacer la base
```

## Dépannage

| Symptôme | Cause | Solution |
| --- | --- | --- |
| `ECONNREFUSED 127.0.0.1:3306` dans `api` | `DB_HOST` sur `localhost` | doit valoir `mariadb` |
| `502 Proxy Error` | service pas encore prêt | `docker compose logs api` |
| `404` sur `/api/admin` | règle de proxy manquante | vérifier `docker/httpd.conf` |
| Base vide | volume `db-data` déjà créé | `docker compose down -v` |
| `port is already allocated` | port 8080 occupé | arrêter Apache local ou changer le port |

Les fichiers déposés dans `backend-api/uploads` par les conteneurs
appartiennent à `root`. Pour les récupérer : `sudo chown -R $USER backend-api/uploads`.
