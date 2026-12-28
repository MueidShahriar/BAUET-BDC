const { getDatabase } = require('firebase-admin/database');
const { getAdminApp, verifyAdmin } = require('./blood-request-service');

const DAY = 86400000;
const PAGES = new Set(('home 404 about admin admin-committee admin-events admin-feedback admin-members admin-recent ' +
    'admin-search certificate committee donationGuide donor donor-card events join leaderboard pdf preloader ' +
    'profile request-blood search verify visitor-stats').split(' '));
const KINDS = new Set(['Error', 'TypeError', 'ReferenceError', 'SyntaxError', 'RangeError', 'Promise', 'Script', 'Style', 'Startup']);
const sources = new Map();
let resetAt = 0;

// Error data is a small set of counters, not a log of user-supplied text.
// Reuse seven daily slots per group so total storage stays bounded.
async function countError(source, page, kind, line = 0) {
    const now = Date.now();
    const day = Math.floor(now / DAY);
    const key = [source, page.replace(/[^a-zA-Z0-9-]/g, '_').slice(0, 90), kind, day % 7].join('_');
    const db = getDatabase(getAdminApp());
    await db.ref('siteErrors/' + key).transaction(previous => ({
        source, page, kind, day, line,
        count: (previous?.day === day ? previous.count : 0) + 1,
        lastSeen: now
    }), undefined, false);
}

function recordServerError(req, status) {
    if (status < 500 || req.originalUrl.startsWith('/api/diagnostics') || req.originalUrl.startsWith('/api/admin/errors')) return;
    // The route template comes from Express, never the URL or request parameters.
    const route = req.route?.path;
    const page = typeof route === 'string' && route.startsWith('/api/') ? route : '/api';
    return countError('api', page, String(status)).catch(() => {});
}

function registerMonitorRoutes(app) {
    app.post('/api/diagnostics', async (req, res) => {
        const { page, kind, line = 0 } = req.body || {};
        if (!PAGES.has(page) || !KINDS.has(kind) || !Number.isInteger(line) || line < 0 || line > 100000 ||
            Object.keys(req.body).some(field => !['page', 'kind', 'line'].includes(field))) {
            return res.sendStatus(400);
        }
        if (req.get('Sec-Fetch-Site') === 'cross-site') return res.sendStatus(403);
        if (Date.now() >= resetAt) {
            sources.clear();
            resetAt = Date.now() + 60000;
        }
        const hits = sources.get(req.ip) || 0;
        if (hits >= 12 || (!hits && sources.size >= 500)) return res.sendStatus(429);
        sources.set(req.ip, hits + 1);
        try {
            await countError('browser', page, kind, line);
            res.sendStatus(204);
        } catch {
            res.sendStatus(503);
        }
    });
    app.get('/api/admin/errors', async (req, res) => {
        res.set('Cache-Control', 'private, no-store');
        try {
            await verifyAdmin(req);
            const entries = (await getDatabase(getAdminApp()).ref('siteErrors').get()).val() || {};
            const firstDay = Math.floor(Date.now() / DAY) - 6;
            const groups = new Map();
            for (const item of Object.values(entries)) {
                if (item.day < firstDay) continue;
                const id = [item.source, item.page, item.kind].join(':');
                const prev = groups.get(id);
                const latest = prev?.lastSeen > item.lastSeen ? prev : item;
                groups.set(id, { ...latest, count: (prev?.count || 0) + item.count });
            }
            res.json({ items: [...groups.values()].sort((a, b) => b.lastSeen - a.lastSeen) });
        } catch (error) {
            const denied = error.status === 401 || error.status === 403;
            res.status(denied ? error.status : 503).json({ error: denied ? 'Admin access required.' : 'Diagnostics unavailable.' });
        }
    });
}

module.exports = { registerMonitorRoutes, recordServerError };
