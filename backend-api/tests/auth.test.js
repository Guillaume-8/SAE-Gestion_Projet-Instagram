/**
 * @fileoverview Tests unitaires de l'authentification : mots de passe et jetons.
 *
 * Aucune base de données n'est nécessaire : tout repose sur bcrypt et sur
 * la signature HMAC du jeton.
 */

import {describe, expect, test} from '@jest/globals';
import config from '../config.js';
import {
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
} from '../auth.js';

describe('mots de passe', () => {
  test('le hachage ne contient pas le mot de passe en clair', async () => {
    const hash = await hashPassword('motdepasse');
    expect(hash).not.toBe('motdepasse');
    expect(hash.length).toBeGreaterThan(20);
  });

  test('le bon mot de passe est accepté', async () => {
    const hash = await hashPassword('motdepasse');
    expect(await verifyPassword('motdepasse', hash)).toBe(true);
  });

  test('un mot de passe erroné est refusé', async () => {
    const hash = await hashPassword('motdepasse');
    expect(await verifyPassword('motdepasse2', hash)).toBe(false);
  });

  test('deux hachages du même mot de passe sont différents (sel)', async () => {
    const premier = await hashPassword('motdepasse');
    const second = await hashPassword('motdepasse');
    expect(premier).not.toBe(second);
  });
});

describe('jetons', () => {
  test('un jeton signé est relu avec le bon identifiant', () => {
    const jeton = signToken(42);
    expect(verifyToken(jeton)).toBe(42);
  });

  test('un jeton modifié est rejeté', () => {
    const jeton = signToken(42);
    const parties = jeton.split('.');
    const falsifie = `43.${parties[1]}.${parties[2]}`;
    expect(verifyToken(falsifie)).toBeNull();
  });

  test('une signature altérée est rejetée', () => {
    const jeton = signToken(42);
    const parties = jeton.split('.');
    const signature = parties[2].slice(0, -1) + (parties[2].endsWith('a') ? 'b' : 'a');
    expect(verifyToken(`${parties[0]}.${parties[1]}.${signature}`)).toBeNull();
  });

  test('les jetons malformés sont rejetés', () => {
    expect(verifyToken('')).toBeNull();
    expect(verifyToken(null)).toBeNull();
    expect(verifyToken('abc')).toBeNull();
    expect(verifyToken('a.b.c.d')).toBeNull();
  });

  test('un jeton expiré est rejeté', () => {
    const dureeInitiale = config.tokenTtlHours;
    try {
      config.tokenTtlHours = -1; // jeton déjà expiré
      const jeton = signToken(42);
      expect(verifyToken(jeton)).toBeNull();
    } finally {
      config.tokenTtlHours = dureeInitiale;
    }
  });
});
