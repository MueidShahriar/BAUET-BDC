const { getDatabase } = require('firebase-admin/database');
const { getAdminApp, verifyAdmin } = require('./blood-request-service');

const defaults = { maintenance: false, announcement: false, en: '', bn: '', revision: 0 };

function registerSiteRoutes(app) {
    const settings = () => getDatabase(getAdminApp()).ref('siteSettings');
    let cached, expires = 0;
    function readStatus() {
        if (!cached || Date.now() >= expires) {
            const task = settings().get().then(snapshot => ({ ...defaults, ...snapshot.val() }));
            cached = task;
            expires = Date.now() + 15000;
            task.catch(() => { if (cached === task) cached = null; });
        }
        return cached;
    }

    app.get('/api/site-status', async (_req, res) => {
        res.set('Cache-Control', 'no-store');
        try {
            const status = await readStatus();
            res.json(status.announcement ? status : { ...status, en: '', bn: '' });
        }
        catch { res.status(503).json({ error: 'Site status unavailable.' }); }
    });

    app.get('/api/admin/site-status', async (req, res) => {
        res.set('Cache-Control', 'private, no-store');
        try {
            await verifyAdmin(req);
            res.json({ ...defaults, ...(await settings().get()).val() });
        } catch (error) {
            res.status([401, 403].includes(error.status) ? error.status : 503).json({ error: 'Site settings unavailable.' });
        }
    });

    app.put('/api/admin/site-status', async (req, res) => {
        res.set('Cache-Control', 'private, no-store');
        try {
            await verifyAdmin(req);
            const { maintenance, announcement, en, bn, revision } = req.body || {};
            if (typeof maintenance !== 'boolean' || typeof announcement !== 'boolean' ||
                !Number.isSafeInteger(revision) || [en, bn].some(value => typeof value !== 'string' || value.length > 280) ||
                (announcement && !en.trim() && !bn.trim())) {
                return res.status(400).json({ error: 'Invalid site settings.' });
            }
            // On a cold client RTDB first proposes null, then retries with server data.
            const ref = settings();
            const next = { maintenance, announcement, en: en.trim(), bn: bn.trim(), revision: revision + 1 };
            const result = await ref.transaction(current => {
                if (current && current.revision !== revision) return;
                return next;
            }, undefined, false);
            if (!result.committed) return res.status(409).json({ error: 'Settings changed. Refresh before saving.' });
            cached = Promise.resolve(next);
            expires = Date.now() + 15000;
            res.json(next);
        } catch (error) {
            res.status([401, 403].includes(error.status) ? error.status : 503).json({ error: 'Could not save site settings.' });
        }
    });

    // Leave admin, scheduled jobs, tracking, emergency information and diagnostics available.
    app.use(async (req, res, next) => {
        const path = req.path;
        const paused = /^\/(?:api\/)?chat\/?$/i.test(path) ||
            /^\/api\/(?:signup-otp|public\/(?:donors|recent-donations)|community-chat)(?:\/|$)/i.test(path) ||
            (req.method === 'POST' && /^\/api\/(?:blood-requests|donor\/(?:documents|reminder|push))\/?$/i.test(path));
        if (!paused || /\/purge-expired\/?$/i.test(path)) return next();
        try {
            if (!(await readStatus()).maintenance) return next();
        } catch {
            // An unavailable status service must not disable the entire site.
            return next();
        }
        res.set('Retry-After', '60');
        res.locals.maintenance = true;
        res.status(503).json({ error: 'Site maintenance in progress. Please try again later.' });
    });
}
module.exports = { registerSiteRoutes };
