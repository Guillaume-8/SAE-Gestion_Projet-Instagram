/**
 * @fileoverview Adaptateur de modération : enveloppe `moderation.js` pour que
 * l'application reste utilisable quand l'analyse n'est pas disponible.
 *
 * Trois cas produisent une indisponibilité :
 *   - le modèle `models/nudenet-320n.onnx` n'est pas installé ;
 *   - le navigateur n'a pas de WebGL (détection de gestes) ;
 *   - le CDN MediaPipe est inaccessible (poste hors ligne).
 *
 * Dans ces cas, l'analyse renvoie « indisponible » au lieu de lever une erreur :
 * l'envoi reste possible et l'interface le signale à l'utilisateur.
 */

import {moderateImageFile, preloadModeration} from './moderation.js';

/** Vrai dès que le chargement a réussi une première fois. */
let moderationPrete = false;
/** Vrai dès qu'un chargement a échoué : évite de réessayer à chaque image. */
let moderationIndisponible = false;

/**
 * Charge les détecteurs en arrière-plan, sans bloquer l'interface.
 *
 * @return {Promise<boolean>} Vrai si la modération est utilisable.
 */
export async function preparerModeration() {
  if (moderationPrete) return true;
  if (moderationIndisponible) return false;

  try {
    await preloadModeration();
    moderationPrete = true;
    return true;
  } catch (erreur) {
    moderationIndisponible = true;
    console.warn('Modération indisponible :', erreur.message);
    return false;
  }
}

/**
 * Analyse une image avant envoi.
 *
 * Ne lève jamais : en cas d'indisponibilité, renvoie le fichier d'origine et
 * une liste de détections vide, avec `disponible: false`.
 *
 * @param {File} fichier Image choisie par l'utilisateur.
 * @return {Promise<{disponible: boolean, fichier: File, detections: Array<Object>,
 *     censoredFile: ?File, gestureDetectionAvailable: boolean}>} Résultat.
 */
export async function analyserImage(fichier) {
  const disponible = await preparerModeration();

  if (!disponible) {
    return {
      disponible: false,
      fichier,
      detections: [],
      censoredFile: null,
      gestureDetectionAvailable: false,
    };
  }

  try {
    const resultat = await moderateImageFile(fichier);
    return {
      disponible: true,
      fichier: resultat.file || fichier,
      detections: resultat.detections || [],
      censoredFile: resultat.censoredFile || null,
      gestureDetectionAvailable: resultat.gestureDetectionAvailable !== false,
    };
  } catch (erreur) {
    moderationIndisponible = true;
    console.warn('Analyse impossible :', erreur.message);
    return {
      disponible: false,
      fichier,
      detections: [],
      censoredFile: null,
      gestureDetectionAvailable: false,
    };
  }
}

/**
 * Construit le message affiché sous le champ d'upload.
 *
 * @param {{disponible: boolean, detections: Array<Object>,
 *     gestureDetectionAvailable: boolean}} resultat Résultat d'analyse.
 * @return {string} Texte à afficher.
 */
export function messageModeration(resultat) {
  if (!resultat.disponible) {
    return 'ℹ️ Vérification automatique indisponible sur ce poste : ' +
      'l\'envoi reste possible.';
  }

  const reserve = resultat.gestureDetectionAvailable ?
    '' :
    ' (gestes non vérifiés : WebGL indisponible)';

  if (resultat.detections.length > 0) {
    return '⚠️ Votre contenu enfreint peut-être nos règles. Il sera vérifié ' +
      'par un modérateur.' + reserve;
  }

  return '✅ Image analysée : rien à signaler' + reserve;
}
