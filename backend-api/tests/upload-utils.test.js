/**
 * @fileoverview Tests unitaires des utilitaires d'upload.
 *
 * Ces fonctions décident du nom et de l'extension des fichiers déposés
 * dans uploads/ : c'est la première barrière contre l'envoi d'un script.
 */

import {describe, expect, test} from '@jest/globals';
import {
  extensionSure,
  nomFichierUnique,
  nomDeFichierValide,
} from '../upload-utils.js';

describe('extensionSure', () => {
  test('accepte les extensions d\'image autorisées', () => {
    expect(extensionSure('photo.jpg')).toBe('.jpg');
    expect(extensionSure('photo.jpeg')).toBe('.jpeg');
    expect(extensionSure('photo.png')).toBe('.png');
    expect(extensionSure('animation.gif')).toBe('.gif');
  });

  test('met l\'extension en minuscules', () => {
    expect(extensionSure('VACANCES.JPG')).toBe('.jpg');
    expect(extensionSure('Photo.PnG')).toBe('.png');
  });

  test('refuse les extensions exécutables ou interprétables', () => {
    expect(() => extensionSure('shell.php')).toThrow();
    expect(() => extensionSure('page.phtml')).toThrow();
    expect(() => extensionSure('script.js')).toThrow();
    expect(() => extensionSure('archive.zip')).toThrow();
  });

  test('ne garde que le dernier segment d\'un chemin piégé', () => {
    // Le nom d'origine ne doit jamais être conservé tel quel.
    expect(extensionSure('../../etc/passwd.jpg')).toBe('.jpg');
    expect(() => extensionSure('../../etc/passwd.php')).toThrow();
  });

  test('retombe sur le type MIME quand le nom n\'a pas d\'extension', () => {
    expect(extensionSure('capture', 'image/jpeg')).toBe('.jpg');
    expect(extensionSure('capture', 'video/mp4', 'video')).toBe('.mp4');
  });

  test('refuse un MIME hors de la catégorie demandée', () => {
    expect(() => extensionSure('fichier', 'application/x-php', 'image')).toThrow();
    expect(() => extensionSure('fichier', 'image/png', 'video')).toThrow();
  });

  test('accepte les catégories vidéo et audio', () => {
    expect(extensionSure('clip.mp4', '', 'video')).toBe('.mp4');
    expect(extensionSure('clip.webm', '', 'video')).toBe('.webm');
    expect(extensionSure('vocal.ogg', '', 'audio')).toBe('.ogg');
  });

  test('refuse un nom vide sans type MIME', () => {
    expect(() => extensionSure('')).toThrow();
    expect(() => extensionSure(null)).toThrow();
  });
});

describe('nomFichierUnique', () => {
  test('produit un UUID v4 suivi de l\'extension', () => {
    const nom = nomFichierUnique('mes vacances.JPG');
    expect(nom).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$/,
    );
  });

  test('ne réutilise jamais le nom d\'origine', () => {
    const nom = nomFichierUnique('hack.php.jpg');
    expect(nom).not.toContain('hack');
    expect(nom.endsWith('.jpg')).toBe(true);
  });

  test('deux appels donnent deux noms différents', () => {
    const premier = nomFichierUnique('photo.jpg');
    const second = nomFichierUnique('photo.jpg');
    expect(premier).not.toBe(second);
  });

  test('refuse une extension interdite', () => {
    expect(() => nomFichierUnique('shell.php')).toThrow();
  });
});

describe('nomDeFichierValide', () => {
  test('accepte un simple nom de fichier', () => {
    expect(nomDeFichierValide('f47ac10b-58cc-4372-a567-0e02b2c3d479.jpg')).toBe(true);
  });

  test('refuse les chemins et remontées de dossier', () => {
    expect(nomDeFichierValide('../secret.jpg')).toBe(false);
    expect(nomDeFichierValide('dossier/photo.jpg')).toBe(false);
    expect(nomDeFichierValide('dossier\\photo.jpg')).toBe(false);
    expect(nomDeFichierValide('..')).toBe(false);
  });

  test('refuse une valeur vide', () => {
    expect(nomDeFichierValide('')).toBe(false);
    expect(nomDeFichierValide(null)).toBe(false);
  });
});
