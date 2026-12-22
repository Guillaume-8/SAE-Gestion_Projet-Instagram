---
sidebar_position: 6
---

# Configuration SSL / Certificats

**Responsable** : Guillaume (Certificats)

Cette page explique comment mettre en place le **HTTPS** pour LifeInvader en local : génération d'une autorité de certification (CA) locale, d'un certificat serveur, installation dans le système, activation dans Apache et vérification.

## 1. Pourquoi du HTTPS en local

| Raison | Détail |
| --- | --- |
| Fonctions du navigateur | `getUserMedia` (messages vocaux, capture photo) n'est autorisé qu'en contexte sécurisé |
| Cohérence avec la production | Même chaîne de configuration qu'un vrai déploiement |
| Une seule origine | Apache sert le front et proxifie les deux backends : pas de contenu mixte |

## 2. Fichiers attendus

Le VirtualHost (`frontend/instaclone.conf`) attend ces trois fichiers :

| Fichier | Rôle | Directive Apache |
| --- | --- | --- |
| `/etc/ssl/certs/instaclone-web.crt` | Certificat du serveur | `SSLCertificateFile` |
| `/etc/ssl/private/instaclone-web.key` | Clé privée du serveur | `SSLCertificateKeyFile` |
| `/usr/local/share/ca-certificates/instaclone-ca.crt` | Certificat de l'autorité locale | `SSLCACertificateFile` |

:::danger Ne jamais versionner ces fichiers
Les certificats et surtout les **clés privées** ne doivent jamais être poussés sur GitHub. Le `.gitignore` exclut `certs/` et `.env`. Générez les fichiers **hors du dépôt**, ou dans `certs/`.
:::

## 3. Prérequis

```bash
openssl version                       # 1.1.1 ou supérieur
sudo a2enmod ssl proxy proxy_http proxy_wstunnel rewrite headers
```

## 4. Génération des certificats

On crée d'abord une **autorité de certification locale**, puis un certificat serveur signé par elle. Le navigateur fera confiance au serveur dès qu'il fera confiance à la CA.

### 4.1. Autorité de certification locale

```bash
mkdir -p ~/certs && cd ~/certs

openssl req -x509 -newkey rsa:4096 -days 365 -nodes \
  -keyout instaclone-ca.key -out instaclone-ca.crt \
  -subj "/CN=InstaClone Local CA"
```

### 4.2. Certificat serveur avec SAN

```bash
openssl req -newkey rsa:2048 -nodes \
  -keyout instaclone-web.key -out instaclone-web.csr \
  -subj "/CN=localhost"

openssl x509 -req -in instaclone-web.csr -CA instaclone-ca.crt \
  -CAkey instaclone-ca.key -CAcreateserial -days 365 \
  -out instaclone-web.crt \
  -extfile <(printf "subjectAltName=DNS:localhost,IP:127.0.0.1")
```

:::warning Le SAN est obligatoire
Les navigateurs récents ignorent le champ `CN` et exigent un **SAN** (*Subject Alternative Name*). Sans `subjectAltName=DNS:localhost,IP:127.0.0.1`, le certificat est rejeté même signé par une CA de confiance.
:::

La syntaxe `<(...)` fonctionne avec **bash**. Sous un autre interpréteur, écrivez le contenu dans un fichier `san.cnf` et utilisez `-extfile san.cnf`.

## 5. Installation

### 5.1. Copier les fichiers

```bash
sudo cp instaclone-web.crt /etc/ssl/certs/
sudo cp instaclone-web.key /etc/ssl/private/
sudo chmod 640 /etc/ssl/private/instaclone-web.key
sudo cp instaclone-ca.crt /usr/local/share/ca-certificates/
```

### 5.2. Déclarer la CA dans le système

```bash
sudo update-ca-certificates
```

La commande doit indiquer `1 added`. Sous WSL, cela concerne le système Linux ; le navigateur Windows a besoin de son propre import (voir section 7).

## 6. Activation dans Apache

La section HTTPS du VirtualHost est déjà fournie dans `frontend/instaclone.conf` :

```apache
<VirtualHost *:80>
    ServerName localhost
    Redirect permanent / https://localhost/
</VirtualHost>

<VirtualHost *:443>
    ServerName localhost
    SSLEngine on
    SSLCertificateFile    /etc/ssl/certs/instaclone-web.crt
    SSLCertificateKeyFile /etc/ssl/private/instaclone-web.key
    SSLCACertificateFile  /usr/local/share/ca-certificates/instaclone-ca.crt
    # ... DocumentRoot, ProxyPass : voir la page Configuration Apache
</VirtualHost>
```

Le port 80 redirige définitivement vers le 443. Les règles de proxy sont détaillées dans [Configuration Apache](../technique/apache-config.md).

Activez le site et redémarrez :

```bash
sudo cp frontend/instaclone.conf /etc/apache2/sites-available/
sudo a2ensite instaclone
sudo apache2ctl configtest          # doit afficher « Syntax OK »
sudo service apache2 restart
```

:::info Sous WSL
`systemctl` n'existe pas : utilisez `sudo service apache2 restart`.
:::

## 7. Faire confiance à la CA dans le navigateur

Sans cette étape, le navigateur affiche un avertissement de sécurité.

| Méthode | Procédure |
| --- | --- |
| Rapide (démonstration) | Cliquer sur **Avancé**, puis **Continuer vers localhost** |
| Propre (Windows) | Copier `instaclone-ca.crt` côté Windows, double-clic, **Installer le certificat**, magasin **Autorités de certification racines de confiance** |
| Firefox | Paramètres, **Certificats**, **Afficher les certificats**, **Autorités**, **Importer** `instaclone-ca.crt` |

Redémarrez le navigateur après l'import.

## 8. Vérification

```bash
# Inspecter le certificat : doit afficher le SAN et la bonne période de validité
openssl x509 -in /etc/ssl/certs/instaclone-web.crt -noout -subject -dates -ext subjectAltName

# Vérifier que le certificat est bien signé par la CA
openssl verify -CAfile /usr/local/share/ca-certificates/instaclone-ca.crt /etc/ssl/certs/instaclone-web.crt

# Tester la redirection et le HTTPS
curl -I http://localhost
curl --cacert /usr/local/share/ca-certificates/instaclone-ca.crt -I https://localhost
```

Résultats attendus : `OK` pour `openssl verify`, une redirection `301` vers `https://localhost/` pour la première requête `curl`, et une réponse `200` pour la seconde sans erreur de certificat.

## 9. Renouvellement

Les certificats sont valables **365 jours**. Pour les renouveler, relancez les commandes de la section 4 (la CA peut être conservée), recopiez les fichiers, puis redémarrez Apache.

## 10. Problèmes fréquents

| Problème | Cause | Solution |
| --- | --- | --- |
| `NET::ERR_CERT_AUTHORITY_INVALID` | CA non importée dans le navigateur | Importer `instaclone-ca.crt` (section 7) |
| `NET::ERR_CERT_COMMON_NAME_INVALID` | Certificat sans SAN | Régénérer avec `subjectAltName` |
| `SSLCertificateFile: file does not exist` | Mauvais chemin ou fichier non copié | Vérifier les trois chemins de la section 2 |
| `Permission denied` sur la clé | Droits insuffisants sur `/etc/ssl/private` | `sudo chmod 640` et vérifier le groupe `ssl-cert` |
| `Invalid command 'SSLEngine'` | Module absent | `sudo a2enmod ssl` |
| Port 443 déjà utilisé | Autre service | `sudo lsof -i :443` |
| Page blanche en HTTPS | Certificat refusé par le navigateur | Accepter ou importer le certificat |
| Messages vocaux inutilisables | Accès en HTTP ou par IP du réseau | Ouvrir `https://localhost` |
| `process substitution` : erreur de syntaxe | Interpréteur autre que bash | Utiliser un fichier `san.cnf` |

## 11. Limites

- Cette configuration est prévue pour le **développement local** : une CA auto-signée n'est pas reconnue par les autres machines.
- En production, utilisez un certificat émis par une autorité publique (par exemple **Let's Encrypt** avec `certbot --apache`) et un vrai nom de domaine.
- Avec Docker, le conteneur Apache de [Installation avec Docker](./docker.md) tourne en **HTTP sur le port 8080** : le HTTPS n'y est pas configuré.
