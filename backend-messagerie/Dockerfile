# Messagerie temps réel (Socket.io + SQLite)
FROM node:20-alpine

# sqlite3 est un module natif : on le compile dans l'image. Cela évite les
# binaires précompilés qui exigent une version récente de GLIBC.
RUN apk add --no-cache --virtual .build-deps python3 make g++

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev --build-from-source \
    && apk del .build-deps

COPY . .

RUN mkdir -p uploads data

EXPOSE 3000

CMD ["node", "index.js"]
