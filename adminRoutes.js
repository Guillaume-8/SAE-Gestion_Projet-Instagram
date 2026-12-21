const express = require('express');
const router = express.Router();
const { getDb } = require('./bdd');

let cachedMediaCols = null;

/**
 * Détecte automatiquement les noms de colonnes média de la table Publication
 * afin de rester compatible avec url_photo/url_video et nom_fichier_photo/nom_fichier_video.
 */
async function getMediaColumns(db) {
    if (cachedMediaCols) return cachedMediaCols;
    try {
        const cols = await db.all(`PRAGMA table_info(Publication)`);
        const names = cols.map((c) => c.name);
        cachedMediaCols = {
            photo: names.includes('url_photo') ? 'url_photo' : 'nom_fichier_photo',
            video: names.includes('url_video') ? 'url_video' : 'nom_fichier_video'
        };
    } catch {
        cachedMediaCols = { photo: 'url_photo', video: 'url_video' };
    }
    return cachedMediaCols;
}

/** Exécute une requête de nettoyage uniquement si la table existe (utile entre mock et BDD complète). */
async function runIfTableExists(db, tableName, sql, params = []) {
    const exists = await db.get(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`,
        [tableName]
    );
    if (exists) {
        await db.run(sql, params);
    }
}

function parseId(value) {
    const num = Number.parseInt(value, 10);
    return Number.isInteger(num) && num > 0 ? num : null;
}

// --- SYSTÈME DE DROITS ---
// En production, remplacer le fallback sur les headers par le vrai middleware d'auth (req.user).
const getRole = (req) => req.user?.role || req.headers['x-user-role'] || 'user';
const getCurrentUserId = (req) => parseId(req.user?.id_utilisateur ?? req.headers['x-user-id']);

const requireModOrAdmin = (req, res, next) => {
    const role = getRole(req);
    if (role === 'admin' || role === 'moderateur') return next();
    return res.status(403).json({ error: 'Accès refusé. Droits modérateur requis.' });
};

const requireAdmin = (req, res, next) => {
    if (getRole(req) === 'admin') return next();
    return res.status(403).json({ error: 'Accès refusé. Droits administrateur requis.' });
};

// --- CRÉATION D'UN SIGNALEMENT (HUMAIN OU IA) ---
router.post('/report', async (req, res) => {
    const { motif, est_automatique } = req.body;
    let idPublication = parseId(req.body.id_publication);
    const idCommentaire = parseId(req.body.id_commentaire);
    const idUtilisateur = req.body.id_utilisateur == null ? null : parseId(req.body.id_utilisateur);

    if (!motif || typeof motif !== 'string' || !motif.trim()) {
        return res.status(400).json({ error: 'Le motif du signalement est obligatoire.' });
    }
    if (!idPublication && !idCommentaire) {
        return res.status(400).json({ error: 'Une publication ou un commentaire cible est requis.' });
    }

    try {
        const db = await getDb();

        if (idCommentaire) {
            const comment = await db.get(
                `SELECT id_publication FROM Commentaire WHERE id_commentaire = ?`,
                [idCommentaire]
            );
            if (!comment) return res.status(404).json({ error: 'Commentaire introuvable.' });
            idPublication = comment.id_publication;
        } else {
            const post = await db.get(
                `SELECT id_publication FROM Publication WHERE id_publication = ?`,
                [idPublication]
            );
            if (!post) return res.status(404).json({ error: 'Publication introuvable.' });
        }

        const isAuto = idUtilisateur === null || est_automatique === true || est_automatique === 1 ? 1 : 0;

        const result = await db.run(
            `INSERT INTO Signalement (motif, statut, est_automatique, date_signalement, id_publication, id_utilisateur)
             VALUES (?, 'En attente', ?, ?, ?, ?)`,
            [motif.trim(), isAuto, new Date().toISOString(), idPublication, idUtilisateur]
        );

        if (idCommentaire) {
            await db.run(
                `INSERT INTO Concerner_Com (id_commentaire, id_signalement) VALUES (?, ?)`,
                [idCommentaire, result.lastID]
            );
            await db.run(
                `UPDATE Commentaire SET nombre_report = nombre_report + 1 WHERE id_commentaire = ?`,
                [idCommentaire]
            );
        } else {
            await db.run(
                `UPDATE Publication SET nombre_signalement = nombre_signalement + 1 WHERE id_publication = ?`,
                [idPublication]
            );
            const post = await db.get(
                `SELECT nombre_signalement FROM Publication WHERE id_publication = ?`,
                [idPublication]
            );
            if (post && post.nombre_signalement >= 10) {
                await db.run(
                    `UPDATE Publication SET est_cacher = 1 WHERE id_publication = ?`,
                    [idPublication]
                );
            }
        }

        return res.status(200).json({
            message: 'Signalement ajouté avec succès.',
            id_signalement: result.lastID,
            est_automatique: isAuto
        });
    } catch (err) {
        console.error('Erreur POST /report :', err);
        return res.status(500).json({ error: err.message });
    }
});

// --- STATISTIQUES GLOBALES (KPI) ---
router.get('/stats', requireModOrAdmin, async (req, res) => {
    try {
        const db = await getDb();
        const pendingRows = await db.all(`
            SELECT s.id_publication, cc.id_commentaire, s.est_automatique, s.id_utilisateur
            FROM Signalement s
            LEFT JOIN Concerner_Com cc ON s.id_signalement = cc.id_signalement
            WHERE s.statut = 'En attente'
        `);

        const uniqueTargets = new Set();
        const iaTargets = new Set();
        for (const row of pendingRows) {
            const key = row.id_commentaire ? `com_${row.id_commentaire}` : `pub_${row.id_publication}`;
            uniqueTargets.add(key);
            if (row.est_automatique == 1 || row.id_utilisateur === null) {
                iaTargets.add(key);
            }
        }

        const banned = await db.get(`SELECT COUNT(*) AS count FROM Bannissement`);
        const users = await db.get(`SELECT COUNT(*) AS count FROM Utilisateur`);
        const staff = await db.get(
            `SELECT COUNT(*) AS count FROM Utilisateur WHERE role IN ('admin', 'moderateur')`
        );
        const history = await db.get(
            `SELECT COUNT(*) AS count FROM Signalement WHERE statut != 'En attente'`
        );

        return res.json({
            pending: uniqueTargets.size,
            pendingRaw: pendingRows.length,
            iaPending: iaTargets.size,
            banned: banned.count,
            users: users.count,
            staff: staff.count,
            history: history.count
        });
    } catch (err) {
        console.error('Erreur GET /stats :', err);
        return res.status(500).json({ error: err.message });
    }
});

// --- SIGNALEMENTS EN ATTENTE (REGROUPÉS EN JS) ---
router.get('/reports', requireModOrAdmin, async (req, res) => {
    try {
        const db = await getDb();
        const media = await getMediaColumns(db);

        const rawReports = await db.all(`
            SELECT
                s.id_signalement, s.motif, s.date_signalement, s.est_automatique, s.id_utilisateur AS id_plaignant,
                u_plaignant.pseudonyme AS plaignant,
                p.id_publication, p.texte_description, p.est_cacher, p.nombre_signalement,
                p.${media.photo} AS url_photo, p.${media.video} AS url_video,
                u_auteur.pseudonyme AS auteur, u_auteur.id_utilisateur AS id_auteur,
                c.id_commentaire, c.contenu AS contenu_commentaire,
                u_auteur_com.pseudonyme AS auteur_com, u_auteur_com.id_utilisateur AS id_auteur_com
            FROM Signalement s
            LEFT JOIN Concerner_Com cc ON s.id_signalement = cc.id_signalement
            LEFT JOIN Commentaire c ON cc.id_commentaire = c.id_commentaire
            LEFT JOIN Utilisateur u_auteur_com ON c.id_utilisateur = u_auteur_com.id_utilisateur
            LEFT JOIN Publication p ON s.id_publication = p.id_publication
            LEFT JOIN Utilisateur u_auteur ON p.id_utilisateur = u_auteur.id_utilisateur
            LEFT JOIN Utilisateur u_plaignant ON s.id_utilisateur = u_plaignant.id_utilisateur
            WHERE s.statut = 'En attente'
            ORDER BY s.date_signalement DESC
        `);

        const grouped = {};
        for (const r of rawReports) {
            const key = r.id_commentaire ? `com_${r.id_commentaire}` : `pub_${r.id_publication}`;
            if (!grouped[key]) {
                grouped[key] = {
                    id_publication: r.id_publication,
                    texte_description: r.texte_description,
                    url_photo: r.url_photo,
                    url_video: r.url_video,
                    est_cacher: r.est_cacher,
                    nombre_signalement: r.nombre_signalement,
                    auteur: r.auteur,
                    id_auteur: r.id_auteur,
                    id_commentaire: r.id_commentaire,
                    contenu_commentaire: r.contenu_commentaire,
                    auteur_com: r.auteur_com,
                    id_auteur_com: r.id_auteur_com,
                    id_cible: r.id_commentaire ? r.id_auteur_com : r.id_auteur,
                    auteur_cible: r.id_commentaire ? r.auteur_com : r.auteur,
                    total_reports: 0,
                    has_ia: false,
                    has_human: false,
                    details_signalements: []
                };
            }

            const isIA = r.est_automatique == 1 || r.id_plaignant === null;
            grouped[key].total_reports += 1;
            if (isIA) grouped[key].has_ia = true;
            else grouped[key].has_human = true;

            grouped[key].details_signalements.push({
                id_signalement: r.id_signalement,
                motif: r.motif,
                date_signalement: r.date_signalement,
                est_automatique: isIA ? 1 : 0,
                plaignant: isIA ? null : r.plaignant
            });
        }

        return res.json(Object.values(grouped));
    } catch (err) {
        console.error('Erreur GET /reports :', err);
        return res.status(500).json({ error: err.message });
    }
});

// --- HISTORIQUE DES SIGNALEMENTS ---
router.get('/history', requireModOrAdmin, async (req, res) => {
    try {
        const db = await getDb();
        const rows = await db.all(`
            SELECT
                s.id_signalement, s.motif, s.statut, s.date_signalement, s.est_automatique,
                s.id_utilisateur AS id_plaignant, u_plaignant.pseudonyme AS plaignant,
                p.id_publication, u_auteur.id_utilisateur AS id_auteur, u_auteur.pseudonyme AS auteur,
                c.id_commentaire, u_auteur_com.id_utilisateur AS id_auteur_com, u_auteur_com.pseudonyme AS auteur_com
            FROM Signalement s
            LEFT JOIN Concerner_Com cc ON s.id_signalement = cc.id_signalement
            LEFT JOIN Commentaire c ON cc.id_commentaire = c.id_commentaire
            LEFT JOIN Utilisateur u_auteur_com ON c.id_utilisateur = u_auteur_com.id_utilisateur
            LEFT JOIN Publication p ON s.id_publication = p.id_publication
            LEFT JOIN Utilisateur u_auteur ON p.id_utilisateur = u_auteur.id_utilisateur
            LEFT JOIN Utilisateur u_plaignant ON s.id_utilisateur = u_plaignant.id_utilisateur
            WHERE s.statut != 'En attente'
            ORDER BY s.date_signalement DESC
        `);

        const history = rows.map((item) => ({
            ...item,
            est_automatique: item.est_automatique == 1 || item.id_plaignant === null ? 1 : 0,
            id_cible: item.id_commentaire ? item.id_auteur_com : item.id_auteur,
            auteur_cible: item.id_commentaire ? item.auteur_com : item.auteur
        }));

        return res.json(history);
    } catch (err) {
        console.error('Erreur GET /history :', err);
        return res.status(500).json({ error: err.message });
    }
});

// --- UTILISATEURS BANNIS ---
router.get('/banned-users', requireModOrAdmin, async (req, res) => {
    try {
        const db = await getDb();
        const banned = await db.all(`
            SELECT
                b.id_bannissement, b.motif, b.duree_jour, b.est_definitif, b.date_debut,
                u.id_utilisateur, u.pseudonyme, u.role
            FROM Bannissement b
            JOIN Utilisateur u ON b.id_utilisateur = u.id_utilisateur
            ORDER BY b.est_definitif DESC, b.duree_jour DESC, b.date_debut DESC
        `);
        return res.json(banned);
    } catch (err) {
        console.error('Erreur GET /banned-users :', err);
        return res.status(500).json({ error: err.message });
    }
});

// --- LISTE DE TOUS LES UTILISATEURS (ADMIN UNIQUEMENT) ---
router.get('/users', requireAdmin, async (req, res) => {
    try {
        const db = await getDb();
        const users = await db.all(`
            SELECT
                u.id_utilisateur, u.prenom, u.nom, u.pseudonyme, u.email,
                u.role, u.nombre_de_bannissement,
                (SELECT COUNT(*) FROM Bannissement b WHERE b.id_utilisateur = u.id_utilisateur) AS active_bans
            FROM Utilisateur u
            ORDER BY CASE u.role WHEN 'admin' THEN 1 WHEN 'moderateur' THEN 2 ELSE 3 END, u.pseudonyme ASC
        `);
        return res.json(users);
    } catch (err) {
        console.error('Erreur GET /users :', err);
        return res.status(500).json({ error: err.message });
    }
});

// --- FICHE / CASIER D'UN UTILISATEUR ---
router.get('/user/:id/stats', requireModOrAdmin, async (req, res) => {
    const userId = parseId(req.params.id);
    if (!userId) return res.status(400).json({ error: 'Identifiant utilisateur invalide.' });

    try {
        const db = await getDb();
        const user = await db.get(
            `SELECT id_utilisateur, pseudonyme, prenom, nom, role FROM Utilisateur WHERE id_utilisateur = ?`,
            [userId]
        );
        if (!user) return res.status(404).json({ error: 'Utilisateur introuvable.' });

        const bans = await db.get(
            `SELECT COUNT(*) AS count FROM Bannissement WHERE id_utilisateur = ?`,
            [userId]
        );
        const deletedPosts = await db.get(
            `SELECT COUNT(*) AS count FROM Publication WHERE id_utilisateur = ? AND est_supprimer = 1`,
            [userId]
        );
        // Compte uniquement les signalements REÇUS (sur ses posts ou ses commentaires)
        const reportsReceived = await db.get(
            `SELECT COUNT(DISTINCT s.id_signalement) AS count
             FROM Signalement s
             LEFT JOIN Concerner_Com cc ON s.id_signalement = cc.id_signalement
             LEFT JOIN Commentaire c ON cc.id_commentaire = c.id_commentaire
             LEFT JOIN Publication p ON s.id_publication = p.id_publication
             WHERE (c.id_commentaire IS NOT NULL AND c.id_utilisateur = ?)
                OR (c.id_commentaire IS NULL AND p.id_utilisateur = ?)`,
            [userId, userId]
        );

        return res.json({
            id_utilisateur: user.id_utilisateur,
            pseudonyme: user.pseudonyme,
            prenom: user.prenom,
            nom: user.nom,
            role: user.role || 'user',
            bans: bans.count,
            deletedPosts: deletedPosts.count,
            reports: reportsReceived.count
        });
    } catch (err) {
        console.error('Erreur GET /user/:id/stats :', err);
        return res.status(500).json({ error: err.message });
    }
});

// --- ACTIONS MODÉRATEUR & ADMIN (CONTENUS) ---
router.put('/post/:id/hide', requireModOrAdmin, async (req, res) => {
    const postId = parseId(req.params.id);
    if (!postId) return res.status(400).json({ error: 'Identifiant publication invalide.' });

    try {
        const db = await getDb();
        const result = await db.run(
            `UPDATE Publication SET est_cacher = 1 WHERE id_publication = ?`,
            [postId]
        );
        if (result.changes === 0) return res.status(404).json({ error: 'Publication introuvable.' });

        await db.run(
            `UPDATE Signalement
             SET statut = 'Traité (Masqué)'
             WHERE id_publication = ?
               AND statut = 'En attente'
               AND id_signalement NOT IN (SELECT id_signalement FROM Concerner_Com)`,
            [postId]
        );
        return res.json({ message: 'Publication masquée.' });
    } catch (err) {
        console.error('Erreur PUT /post/:id/hide :', err);
        return res.status(500).json({ error: err.message });
    }
});

router.delete('/post/:id', requireModOrAdmin, async (req, res) => {
    const postId = parseId(req.params.id);
    if (!postId) return res.status(400).json({ error: 'Identifiant publication invalide.' });

    try {
        const db = await getDb();
        const result = await db.run(
            `UPDATE Publication SET est_supprimer = 1, est_cacher = 1 WHERE id_publication = ?`,
            [postId]
        );
        if (result.changes === 0) return res.status(404).json({ error: 'Publication introuvable.' });

        await db.run(
            `UPDATE Signalement SET statut = 'Traité (Supprimé)' WHERE id_publication = ? AND statut = 'En attente'`,
            [postId]
        );
        return res.json({ message: 'Publication supprimée.' });
    } catch (err) {
        console.error('Erreur DELETE /post/:id :', err);
        return res.status(500).json({ error: err.message });
    }
});

router.put('/post/:id/restore', requireModOrAdmin, async (req, res) => {
    const postId = parseId(req.params.id);
    if (!postId) return res.status(400).json({ error: 'Identifiant publication invalide.' });

    try {
        const db = await getDb();
        const result = await db.run(
            `UPDATE Publication SET est_supprimer = 0, est_cacher = 0, nombre_signalement = 0 WHERE id_publication = ?`,
            [postId]
        );
        if (result.changes === 0) return res.status(404).json({ error: 'Publication introuvable.' });

        // Ne clôture que les signalements du post (pas ceux des commentaires associés)
        await db.run(
            `UPDATE Signalement
             SET statut = 'Traité (Ignoré)'
             WHERE id_publication = ?
               AND statut = 'En attente'
               AND id_signalement NOT IN (SELECT id_signalement FROM Concerner_Com)`,
            [postId]
        );
        return res.json({ message: 'Signalement ignoré et publication restaurée.' });
    } catch (err) {
        console.error('Erreur PUT /post/:id/restore :', err);
        return res.status(500).json({ error: err.message });
    }
});

router.put('/comment/:id/restore', requireModOrAdmin, async (req, res) => {
    const commentId = parseId(req.params.id);
    if (!commentId) return res.status(400).json({ error: 'Identifiant commentaire invalide.' });

    try {
        const db = await getDb();
        const comment = await db.get(
            `SELECT id_commentaire FROM Commentaire WHERE id_commentaire = ?`,
            [commentId]
        );
        if (!comment) return res.status(404).json({ error: 'Commentaire introuvable.' });

        await db.run(
            `UPDATE Commentaire SET nombre_report = 0 WHERE id_commentaire = ?`,
            [commentId]
        );
        await db.run(
            `UPDATE Signalement
             SET statut = 'Traité (Ignoré)'
             WHERE statut = 'En attente'
               AND id_signalement IN (SELECT id_signalement FROM Concerner_Com WHERE id_commentaire = ?)`,
            [commentId]
        );
        return res.json({ message: 'Signalement de commentaire ignoré.' });
    } catch (err) {
        console.error('Erreur PUT /comment/:id/restore :', err);
        return res.status(500).json({ error: err.message });
    }
});

router.delete('/comment/:id', requireModOrAdmin, async (req, res) => {
    const commentId = parseId(req.params.id);
    if (!commentId) return res.status(400).json({ error: 'Identifiant commentaire invalide.' });

    try {
        const db = await getDb();
        const comment = await db.get(
            `SELECT id_commentaire FROM Commentaire WHERE id_commentaire = ?`,
            [commentId]
        );
        if (!comment) return res.status(404).json({ error: 'Commentaire introuvable.' });

        // 1. Clôturer les signalements AVANT de supprimer le lien Concerner_Com
        await db.run(
            `UPDATE Signalement
             SET statut = 'Traité (Supprimé)'
             WHERE statut = 'En attente'
               AND id_signalement IN (SELECT id_signalement FROM Concerner_Com WHERE id_commentaire = ?)`,
            [commentId]
        );
        // 2. Supprimer les dépendances (respect des clés étrangères)
        await db.run(`DELETE FROM Concerner_Com WHERE id_commentaire = ?`, [commentId]);
        await runIfTableExists(db, 'Like_Commentaire', `DELETE FROM Like_Commentaire WHERE id_commentaire = ?`, [commentId]);
        // 3. Supprimer le commentaire
        await db.run(`DELETE FROM Commentaire WHERE id_commentaire = ?`, [commentId]);

        return res.json({ message: 'Commentaire supprimé.' });
    } catch (err) {
        console.error('Erreur DELETE /comment/:id :', err);
        return res.status(500).json({ error: err.message });
    }
});

// --- ACTIONS ADMINISTRATEUR (COMPTES & RÔLES) ---
router.put('/user/:id/ban', requireAdmin, async (req, res) => {
    const targetId = parseId(req.params.id);
    if (!targetId) return res.status(400).json({ error: 'Identifiant utilisateur invalide.' });

    if (getCurrentUserId(req) === targetId) {
        return res.status(400).json({ error: 'Vous ne pouvez pas vous bannir vous-même.' });
    }

    const { motif, duree_jour, est_definitif } = req.body;
    if (!motif || typeof motif !== 'string' || !motif.trim()) {
        return res.status(400).json({ error: 'Le motif du bannissement est obligatoire.' });
    }

    const isLife = est_definitif === true || est_definitif === 1;
    const duration = isLife ? 9999 : Number.parseInt(duree_jour, 10);
    if (!isLife && (!Number.isInteger(duration) || duration <= 0)) {
        return res.status(400).json({ error: 'La durée de bannissement est invalide.' });
    }

    try {
        const db = await getDb();
        const target = await db.get(
            `SELECT role FROM Utilisateur WHERE id_utilisateur = ?`,
            [targetId]
        );
        if (!target) return res.status(404).json({ error: 'Utilisateur introuvable.' });
        if (target.role === 'admin') {
            return res.status(403).json({ error: 'Impossible de bannir un administrateur.' });
        }

        const result = await db.run(
            `INSERT INTO Bannissement (motif, duree_jour, est_definitif, date_debut, id_utilisateur)
             VALUES (?, ?, ?, ?, ?)`,
            [motif.trim(), duration, isLife ? 1 : 0, new Date().toISOString(), targetId]
        );
        await db.run(
            `UPDATE Utilisateur SET nombre_de_bannissement = nombre_de_bannissement + 1 WHERE id_utilisateur = ?`,
            [targetId]
        );
        return res.json({
            message: isLife ? 'Utilisateur banni définitivement.' : `Utilisateur banni pour ${duration} jours.`,
            id_bannissement: result.lastID
        });
    } catch (err) {
        console.error('Erreur PUT /user/:id/ban :', err);
        return res.status(500).json({ error: err.message });
    }
});

router.delete('/ban/:id', requireAdmin, async (req, res) => {
    const banId = parseId(req.params.id);
    if (!banId) return res.status(400).json({ error: 'Identifiant bannissement invalide.' });

    try {
        const db = await getDb();
        const result = await db.run(`DELETE FROM Bannissement WHERE id_bannissement = ?`, [banId]);
        if (result.changes === 0) return res.status(404).json({ error: 'Bannissement introuvable.' });
        return res.json({ message: 'Bannissement révoqué.' });
    } catch (err) {
        console.error('Erreur DELETE /ban/:id :', err);
        return res.status(500).json({ error: err.message });
    }
});

router.put('/user/:id/role', requireAdmin, async (req, res) => {
    const targetId = parseId(req.params.id);
    if (!targetId) return res.status(400).json({ error: 'Identifiant utilisateur invalide.' });

    const { role } = req.body;
    if (!['user', 'moderateur'].includes(role)) {
        return res.status(400).json({ error: "Rôle invalide. Valeurs autorisées : 'user' ou 'moderateur'." });
    }

    try {
        const db = await getDb();
        const target = await db.get(
            `SELECT role FROM Utilisateur WHERE id_utilisateur = ?`,
            [targetId]
        );
        if (!target) return res.status(404).json({ error: 'Utilisateur introuvable.' });
        if (target.role === 'admin') {
            return res.status(403).json({ error: 'Impossible de modifier le rôle d’un administrateur.' });
        }

        await db.run(`UPDATE Utilisateur SET role = ? WHERE id_utilisateur = ?`, [role, targetId]);
        return res.json({ message: `Rôle mis à jour en ${role}.` });
    } catch (err) {
        console.error('Erreur PUT /user/:id/role :', err);
        return res.status(500).json({ error: err.message });
    }
});

router.delete('/user/:id', requireAdmin, async (req, res) => {
    const targetId = parseId(req.params.id);
    if (!targetId) return res.status(400).json({ error: 'Identifiant utilisateur invalide.' });

    if (getCurrentUserId(req) === targetId) {
        return res.status(400).json({ error: 'Vous ne pouvez pas supprimer votre propre compte.' });
    }

    try {
        const db = await getDb();
        const target = await db.get(
            `SELECT role FROM Utilisateur WHERE id_utilisateur = ?`,
            [targetId]
        );
        if (!target) return res.status(404).json({ error: 'Utilisateur introuvable.' });
        if (target.role === 'admin') {
            return res.status(403).json({ error: 'Impossible de supprimer un administrateur.' });
        }

        // Nettoyage ordonné pour respecter les clés étrangères de la BDD complète
        await runIfTableExists(
            db,
            'Concerner_Com',
            `DELETE FROM Concerner_Com
             WHERE id_commentaire IN (SELECT id_commentaire FROM Commentaire WHERE id_utilisateur = ?)
                OR id_commentaire IN (SELECT c.id_commentaire FROM Commentaire c JOIN Publication p ON c.id_publication = p.id_publication WHERE p.id_utilisateur = ?)
                OR id_signalement IN (SELECT id_signalement FROM Signalement WHERE id_utilisateur = ?)
                OR id_signalement IN (SELECT id_signalement FROM Signalement WHERE id_publication IN (SELECT id_publication FROM Publication WHERE id_utilisateur = ?))`,
            [targetId, targetId, targetId, targetId]
        );
        await runIfTableExists(
            db,
            'Signalement',
            `DELETE FROM Signalement
             WHERE id_utilisateur = ?
                OR id_publication IN (SELECT id_publication FROM Publication WHERE id_utilisateur = ?)`,
            [targetId, targetId]
        );
        await runIfTableExists(
            db,
            'Like_Commentaire',
            `DELETE FROM Like_Commentaire
             WHERE id_utilisateur = ?
                OR id_commentaire IN (SELECT id_commentaire FROM Commentaire WHERE id_utilisateur = ?)
                OR id_commentaire IN (SELECT c.id_commentaire FROM Commentaire c JOIN Publication p ON c.id_publication = p.id_publication WHERE p.id_utilisateur = ?)`,
            [targetId, targetId, targetId]
        );
        await runIfTableExists(
            db,
            'Like_Publication',
            `DELETE FROM Like_Publication
             WHERE id_utilisateur = ?
                OR id_publication IN (SELECT id_publication FROM Publication WHERE id_utilisateur = ?)`,
            [targetId, targetId]
        );
        await runIfTableExists(
            db,
            'Repartager',
            `DELETE FROM Repartager
             WHERE id_utilisateur = ?
                OR id_publication IN (SELECT id_publication FROM Publication WHERE id_utilisateur = ?)`,
            [targetId, targetId]
        );
        await runIfTableExists(
            db,
            'Contient_Tag',
            `DELETE FROM Contient_Tag
             WHERE id_publication IN (SELECT id_publication FROM Publication WHERE id_utilisateur = ?)`,
            [targetId]
        );
        await runIfTableExists(
            db,
            'Reaction_Msg',
            `DELETE FROM Reaction_Msg
             WHERE id_utilisateur = ?
                OR id_message IN (SELECT id_message FROM Message WHERE id_expediteur = ?)`,
            [targetId, targetId]
        );
        await runIfTableExists(
            db,
            'Recevoir_Msg',
            `DELETE FROM Recevoir_Msg
             WHERE id_utilisateur = ?
                OR id_message IN (SELECT id_message FROM Message WHERE id_expediteur = ?)`,
            [targetId, targetId]
        );
        await runIfTableExists(db, 'Message', `DELETE FROM Message WHERE id_expediteur = ?`, [targetId]);
        await runIfTableExists(db, 'Appartient_Groupe', `DELETE FROM Appartient_Groupe WHERE id_utilisateur = ?`, [targetId]);
        await runIfTableExists(db, 'Notification', `DELETE FROM Notification WHERE id_utilisateur = ?`, [targetId]);
        await runIfTableExists(db, 'Ami', `DELETE FROM Ami WHERE id_demandeur = ? OR id_receveur = ?`, [targetId, targetId]);
        await runIfTableExists(db, 'Bannissement', `DELETE FROM Bannissement WHERE id_utilisateur = ?`, [targetId]);
        await runIfTableExists(
            db,
            'Commentaire',
            `DELETE FROM Commentaire
             WHERE id_utilisateur = ?
                OR id_publication IN (SELECT id_publication FROM Publication WHERE id_utilisateur = ?)`,
            [targetId, targetId]
        );
        await runIfTableExists(db, 'Publication', `DELETE FROM Publication WHERE id_utilisateur = ?`, [targetId]);

        await db.run(`DELETE FROM Utilisateur WHERE id_utilisateur = ?`, [targetId]);
        return res.json({ message: 'Compte utilisateur supprimé définitivement.' });
    } catch (err) {
        console.error('Erreur DELETE /user/:id :', err);
        return res.status(500).json({ error: err.message });
    }
});

module.exports = router;
