/**
 * @fileoverview Démarrage des deux serveurs Node en une seule commande.
 *
 * Lancé par « npm start » à la racine du projet :
 *   - backend-api          (port 3001, base MariaDB)
 *   - backend-messagerie   (port 3000, base SQLite)
 *
 * Les sorties sont préfixées et colorées pour distinguer les deux services.
 * Ctrl+C arrête proprement les deux processus.
 */

const {spawn} = require('child_process');
const path = require('path');

const RACINE = path.resolve(__dirname, '..');

const SERVICES = [
  {
    nom: 'api',
    dossier: 'backend-api',
    script: 'server.js',
    couleur: '\x1b[36m', // cyan
  },
  {
    nom: 'msg',
    dossier: 'backend-messagerie',
    script: 'index.js',
    couleur: '\x1b[35m', // magenta
  },
];

const RAZ = '\x1b[0m';
const enfants = [];
let arretEnCours = false;

/**
 * Écrit une ligne préfixée par le nom du service.
 * @param {string} nom Nom du service.
 * @param {string} couleur Couleur ANSI.
 * @param {string} texte Ligne à afficher.
 * @return {void}
 */
function ecrire(nom, couleur, texte) {
  const prefixe = `${couleur}[${nom}]${RAZ}`;
  process.stdout.write(`${prefixe} ${texte}\n`);
}

/**
 * Arrête tous les services puis quitte.
 * @param {number=} code Code de sortie.
 * @return {void}
 */
function arreterTout(code = 0) {
  if (arretEnCours) return;
  arretEnCours = true;

  enfants.forEach((enfant) => {
    if (!enfant.killed) enfant.kill('SIGTERM');
  });

  setTimeout(() => process.exit(code), 300);
}

SERVICES.forEach((service) => {
  const dossier = path.join(RACINE, service.dossier);
  ecrire(service.nom, service.couleur, `démarrage dans ${service.dossier}/`);

  const enfant = spawn(process.execPath, [service.script], {
    cwd: dossier,
    env: process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  enfant.stdout.on('data', (donnees) => {
    String(donnees)
      .split('\n')
      .filter((ligne) => ligne.trim() !== '')
      .forEach((ligne) => ecrire(service.nom, service.couleur, ligne));
  });

  enfant.stderr.on('data', (donnees) => {
    String(donnees)
      .split('\n')
      .filter((ligne) => ligne.trim() !== '')
      .forEach((ligne) => ecrire(service.nom, service.couleur, ligne));
  });

  enfant.on('exit', (code) => {
    if (arretEnCours) return;
    ecrire(service.nom, service.couleur, `arrêté (code ${code})`);
    // Un service tombé emporte l'autre : sinon on garde un serveur orphelin.
    arreterTout(code === 0 ? 0 : 1);
  });

  enfant.on('error', (erreur) => {
    ecrire(service.nom, service.couleur, `impossible de démarrer : ${erreur.message}`);
    arreterTout(1);
  });

  enfants.push(enfant);
});

process.on('SIGINT', () => {
  ecrire('npm', '\x1b[33m', 'arrêt demandé (Ctrl+C)');
  arreterTout(0);
});

process.on('SIGTERM', () => arreterTout(0));

ecrire('npm', '\x1b[33m', 'API sur http://localhost:3001 — messagerie sur http://localhost:3000');
