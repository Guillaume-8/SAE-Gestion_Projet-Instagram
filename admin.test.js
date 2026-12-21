const request = require('supertest');
const express = require('express');
const adminRoutes = require('./adminRoutes');
const { getDb } = require('./bdd');

const app = express();
app.use(express.json());
app.use('/api/admin', adminRoutes);

const ADMIN_HEADERS = { 'x-user-role': 'admin', 'x-user-id': '1' };
const MOD_HEADERS = { 'x-user-role': 'moderateur', 'x-user-id': '2' };
const USER_HEADERS = { 'x-user-role': 'user', 'x-user-id': '3' };

afterAll(async () => {
    const db = await getDb();
    if (db && typeof db.close === 'function') {
        await db.close();
    }
});

describe("API d'Administration et de Modération", () => {
    describe('Contrôle d’accès (RBAC)', () => {
        it('refuse l’accès sans header de rôle (rôle par défaut = user)', async () => {
            const res = await request(app).get('/api/admin/reports');
            expect(res.statusCode).toBe(403);
        });

        it('refuse l’accès à un utilisateur standard', async () => {
            const res = await request(app).get('/api/admin/reports').set(USER_HEADERS);
            expect(res.statusCode).toBe(403);
        });

        it('autorise un modérateur à consulter les signalements', async () => {
            const res = await request(app).get('/api/admin/reports').set(MOD_HEADERS);
            expect(res.statusCode).toBe(200);
            expect(Array.isArray(res.body)).toBe(true);
        });

        it('interdit à un modérateur d’accéder aux actions administrateur', async () => {
            const r1 = await request(app).get('/api/admin/users').set(MOD_HEADERS);
            const r2 = await request(app).put('/api/admin/user/5/ban').set(MOD_HEADERS).send({ motif: 'Test', duree_jour: 7 });
            const r3 = await request(app).put('/api/admin/user/7/role').set(MOD_HEADERS).send({ role: 'moderateur' });
            const r4 = await request(app).delete('/api/admin/user/7').set(MOD_HEADERS);

            expect(r1.statusCode).toBe(403);
            expect(r2.statusCode).toBe(403);
            expect(r3.statusCode).toBe(403);
            expect(r4.statusCode).toBe(403);
        });
    });

    describe('Signalements (Humain, IA et masquage automatique)', () => {
        it('rejette un signalement sans motif', async () => {
            const res = await request(app).post('/api/admin/report').send({ id_publication: 1, id_utilisateur: 3 });
            expect(res.statusCode).toBe(400);
        });

        it('crée un signalement humain avec succès', async () => {
            const res = await request(app).post('/api/admin/report').send({
                id_publication: 1,
                motif: 'Spam',
                id_utilisateur: 4
            });
            expect(res.statusCode).toBe(200);
            expect(res.body.message).toBe('Signalement ajouté avec succès.');
            expect(res.body.est_automatique).toBe(0);
        });

        it('marque automatiquement un signalement comme IA quand id_utilisateur est NULL', async () => {
            const res = await request(app).post('/api/admin/report').send({
                id_publication: 1,
                motif: 'Détection IA : Toxicité',
                id_utilisateur: null
            });
            expect(res.statusCode).toBe(200);
            expect(res.body.est_automatique).toBe(1);
        });

        it('masque automatiquement une publication au 10e signalement', async () => {
            const db = await getDb();
            const inserted = await db.run(
                `INSERT INTO Publication (texte_description, nombre_signalement, est_cacher, est_supprimer, id_utilisateur)
                 VALUES ('Post test auto-hide', 9, 0, 0, 5)`
            );
            const postId = inserted.lastID;

            const res = await request(app).post('/api/admin/report').send({
                id_publication: postId,
                motif: 'Abus répété',
                id_utilisateur: 3
            });
            expect(res.statusCode).toBe(200);

            const post = await db.get(`SELECT est_cacher, nombre_signalement FROM Publication WHERE id_publication = ?`, [postId]);
            expect(post.nombre_signalement).toBe(10);
            expect(post.est_cacher).toBe(1);
        });

        it('regroupe les signalements multiples par publication', async () => {
            const res = await request(app).get('/api/admin/reports').set(ADMIN_HEADERS);
            expect(res.statusCode).toBe(200);
            const post1 = res.body.find((r) => r.id_publication === 1 && !r.id_commentaire);
            expect(post1).toBeDefined();
            expect(post1.total_reports).toBeGreaterThanOrEqual(5);
            expect(post1.has_ia).toBe(true);
            expect(post1.has_human).toBe(true);
        });
    });

    describe('Historique et statistiques utilisateur', () => {
        it('renvoie l’historique avec les identifiants cibles', async () => {
            const res = await request(app).get('/api/admin/history').set(MOD_HEADERS);
            expect(res.statusCode).toBe(200);
            expect(res.body.length).toBeGreaterThan(0);
            expect(res.body[0].id_cible).toBeDefined();
        });

        it('compte les signalements reçus et non envoyés', async () => {
            // PhantomJoker (id 3) a envoyé des signalements, mais n'en a reçu aucun
            const resClean = await request(app).get('/api/admin/user/3/stats').set(MOD_HEADERS);
            expect(resClean.statusCode).toBe(200);
            expect(resClean.body.reports).toBe(0);

            // Troll_Toxique (id 5) a reçu plusieurs signalements sur ses posts et commentaires
            const resTroll = await request(app).get('/api/admin/user/5/stats').set(MOD_HEADERS);
            expect(resTroll.statusCode).toBe(200);
            expect(resTroll.body.reports).toBeGreaterThanOrEqual(5);
        });
    });

    describe('Modération des contenus', () => {
        it('ignore le signalement d’un commentaire sans supprimer le post parent', async () => {
            const res = await request(app).put('/api/admin/comment/2/restore').set(MOD_HEADERS);
            expect(res.statusCode).toBe(200);

            const db = await getDb();
            const post = await db.get(`SELECT est_supprimer FROM Publication WHERE id_publication = 3`);
            expect(post.est_supprimer).toBe(0);
        });

        it('supprime un commentaire proprement sans erreur de clé étrangère', async () => {
            const res = await request(app).delete('/api/admin/comment/1').set(MOD_HEADERS);
            expect(res.statusCode).toBe(200);
        });

        it('masque puis supprime une publication', async () => {
            const hide = await request(app).put('/api/admin/post/1/hide').set(MOD_HEADERS);
            expect(hide.statusCode).toBe(200);

            const del = await request(app).delete('/api/admin/post/1').set(ADMIN_HEADERS);
            expect(del.statusCode).toBe(200);
        });
    });

    describe('Administration des comptes et rôles', () => {
        it('empêche l’auto-bannissement et le bannissement d’un admin', async () => {
            const selfBan = await request(app).put('/api/admin/user/1/ban').set(ADMIN_HEADERS).send({ motif: 'Test', duree_jour: 7 });
            expect(selfBan.statusCode).toBe(400);

            const otherAdmin = await request(app)
                .put('/api/admin/user/1/ban')
                .set({ 'x-user-role': 'admin', 'x-user-id': '99' })
                .send({ motif: 'Test', duree_jour: 7 });
            expect(otherAdmin.statusCode).toBe(403);
        });

        it('bannit puis débannit un utilisateur', async () => {
            const ban = await request(app).put('/api/admin/user/4/ban').set(ADMIN_HEADERS).send({
                motif: 'Comportement inapproprié',
                duree_jour: 7,
                est_definitif: false
            });
            expect(ban.statusCode).toBe(200);
            expect(ban.body.id_bannissement).toBeDefined();

            const unban = await request(app).delete(`/api/admin/ban/${ban.body.id_bannissement}`).set(ADMIN_HEADERS);
            expect(unban.statusCode).toBe(200);
        });

        it('promeut un utilisateur en modérateur et bloque les rôles invalides', async () => {
            const invalid = await request(app).put('/api/admin/user/7/role').set(ADMIN_HEADERS).send({ role: 'supergod' });
            expect(invalid.statusCode).toBe(400);

            const adminEdit = await request(app).put('/api/admin/user/1/role').set(ADMIN_HEADERS).send({ role: 'user' });
            expect(adminEdit.statusCode).toBe(403);

            const promote = await request(app).put('/api/admin/user/7/role').set(ADMIN_HEADERS).send({ role: 'moderateur' });
            expect(promote.statusCode).toBe(200);
        });

        it('empêche l’auto-suppression et supprime un compte standard', async () => {
            const selfDel = await request(app).delete('/api/admin/user/1').set(ADMIN_HEADERS);
            expect(selfDel.statusCode).toBe(400);

            const del = await request(app).delete('/api/admin/user/7').set(ADMIN_HEADERS);
            expect(del.statusCode).toBe(200);

            const check = await request(app).get('/api/admin/user/7/stats').set(ADMIN_HEADERS);
            expect(check.statusCode).toBe(404);
        });
    });
});
