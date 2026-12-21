# API publications (Node 20 + MariaDB)
FROM node:20-alpine

WORKDIR /app

# Les dépendances d'abord : cette couche est réutilisée tant que
# package.json ne change pas.
COPY package*.json ./
RUN npm install --omit=dev

COPY . .

EXPOSE 3001

CMD ["node", "server.js"]
