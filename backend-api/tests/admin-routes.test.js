/**
 * @fileoverview Tests des routes d'administration.
 *
 * La base est simulée (jest.unstable_mockModule sur db.js) : les tests
 * vérifient uniquement le contrôle d'accès par rôle et le refus de bannir
 * un administrateur, sans MariaDB.
 */

import {beforeAll, beforeEach, describe, expect, jest, test} from '@jest/globals';
import express from 'express';
import request from 'supertest';
import {signToken} from '../auth.js';

// Rôles simulés : 1 = utilisateur simple, 3 = modérateur, 5 = admin.
const roles = {1: 'user', 3: 'moderateur', 5: 'admin'};
const query = jest.fn();

jest.unstable_mockModule('../db.js', () => ({
  default: {query},
}));

let app;

beforeAll(async () => {
  const {default: adminRoutes} = await import('../admin-routes.js');
  app = express();
  app.use(express.json());
  app.use('/api/admin', adminRoutes);
});

beforeEach(() => {
  query.mockReset();
  query.mockImplementation(async (sql, params = []) => {
    const requete = sql.replace(/\s+/g, ' ').trim();

    if (requete.startsWith('SELECT id_utilisateur, pseudonyme, role FROM Utilisateur WHERE')) {
      const role = roles[params[0]];
      return [role ? [{id_utilisateur: params[0], pseudonyme: 'test', role}] : []];
    }
    if (requete.startsWith('SELECT role FROM Utilisateur WHERE id_utilisateur = ?')) {
      return [[{role: roles[params[0]] || 'user'}]];
    }
    // Signalements, historique, bannis, comptes : listes vides.
    return [[]];
  });
});

const jeton = (id) => `Bearer ${signToken(id)}`;

describe('contrôle d\'accès', () => {
  test('sans jeton, /me répond 401', async () => {
    const reponse = await request(app).get('/api/admin/me');
    expect(reponse.status).toBe(401);
  });

  test('/me renvoie le rôle réel du compte', async () => {
    const reponse = await request(app).get('/api/admin/me').set('Authorization', jeton(5));
    expect(reponse.status).toBe(200);
    expect(reponse.body.role).toBe('admin');
  });

  test('un utilisateur simple ne peut pas lire les signalements (403)', async () => {
    const reponse = await request(app)
      .get('/api/admin/reports')
      .set('Authorization', jeton(1));
    expect(reponse.status).toBe(403);
  });

  test('un modérateur peut lire les signalements (200)', async () => {
    const reponse = await request(app)
      .get('/api/admin/reports')
      .set('Authorization', jeton(3));
    expect(reponse.status).toBe(200);
  });

  test('un administrateur peut lire les signalements (200)', async () => {
    const reponse = await request(app)
      .get('/api/admin/reports')
      .set('Authorization', jeton(5));
    expect(reponse.status).toBe(200);
  });

  test('la liste des comptes est réservée à l\'administrateur', async () => {
    const moderateur = await request(app)
      .get('/api/admin/users')
      .set('Authorization', jeton(3));
    expect(moderateur.status).toBe(403);

    const admin = await request(app)
      .get('/api/admin/users')
      .set('Authorization', jeton(5));
    expect(admin.status).toBe(200);
  });
});

describe('bannissement', () => {
  test('un administrateur ne peut pas être banni (403)', async () => {
    const reponse = await request(app)
      .put('/api/admin/user/5/ban')
      .set('Authorization', jeton(5))
      .send({motif: 'test', duree_jour: 7, est_definitif: false});
    expect(reponse.status).toBe(403);
    expect(reponse.body.error).toMatch(/administrateur/i);
  });

  test('un utilisateur simple peut être banni (200)', async () => {
    const reponse = await request(app)
      .put('/api/admin/user/1/ban')
      .set('Authorization', jeton(5))
      .send({motif: 'spam', duree_jour: 7, est_definitif: false});
    expect(reponse.status).toBe(200);
  });

  test('un modérateur ne peut pas bannir (403)', async () => {
    const reponse = await request(app)
      .put('/api/admin/user/1/ban')
      .set('Authorization', jeton(3))
      .send({motif: 'spam', duree_jour: 7, est_definitif: false});
    expect(reponse.status).toBe(403);
  });
});

describe('changement de rôle', () => {
  test('un rôle inconnu est refusé (400)', async () => {
    const reponse = await request(app)
      .put('/api/admin/user/1/role')
      .set('Authorization', jeton(5))
      .send({role: 'super-admin'});
    expect(reponse.status).toBe(400);
  });

  test('un rôle valide est accepté (200)', async () => {
    const reponse = await request(app)
      .put('/api/admin/user/1/role')
      .set('Authorization', jeton(5))
      .send({role: 'moderateur'});
    expect(reponse.status).toBe(200);
  });
});
