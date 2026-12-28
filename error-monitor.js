const { getDatabase } = require('firebase-admin/database');
const { getAdminApp, verifyAdmin } = require('./blood-request-service');

const DAY = 86400000;
const PAGES = new Set(('home 404 about admin admin-committee admin-events admin-feedback admin-members admin-recent ' +
    'admin-search certificate committee donationGuide donor donor-card events join leaderboard pdf preloader ' +
    'profile request-blood search verify visitor-stats').split(' '));
const KINDS = new Set(['Error', 'TypeError', 'ReferenceError', 'SyntaxError', 'RangeError', 'Promise', 'Script', 'Style', 'Startup']);
const sources = new Map();
const samples = new Map();
const timings = ['ttfb', 'fcp', 'load', 'lcp'];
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
        lastSeen: previous?.day === day ? Math.max(now, previous.lastSeen + 1) : now
    }), undefined, false);
}

function recordServerError(req, status) {
    if (status < 500 || /^\/api\/(?:diagnostics|performance|site-status|admin\/(?:errors|performance|site-status))/.test(req.originalUrl)) return;
    // The route template comes from Express, never the URL or request parameters.
    const route = req.route?.path;
    const page = typeof route === 'string' && route.startsWith('/api/') ? route : '/api';
    return countError('api', page, String(status)).catch(() => {});
}

function acceptReport(req, res, bucket, limit) {
    if (req.get('Sec-Fetch-Site') === 'cross-site') {
        res.sendStatus(403);
        return false;
    }
    if (Date.now() >= resetAt) {
        sources.clear();
        samples.clear();
        resetAt = Date.now() + 60000;
    }
    const hits = bucket.get(req.ip) || 0;
    if (hits >= limit || (!hits && bucket.size >= 500)) {
        res.sendStatus(429);
        return false;
    }
    bucket.set(req.ip, hits + 1);
    return true;
}

async function errorGroups(db) {
    const [entries, states] = await Promise.all(['siteErrors', 'siteErrorStates'].map(async path =>
        (await db.ref(path).get()).val() || {}));
    const firstDay = Math.floor(Date.now() / DAY) - 6;
    const groups = new Map();
    for (const item of Object.values(entries)) {
        if (item.day < firstDay) continue;
        const id = Buffer.from([item.source, item.page, item.kind].join(':')).toString('base64url');
        const prev = groups.get(id);
        const latest = prev?.lastSeen > item.lastSeen ? prev : item;
        const state = states[id];
        const status = state?.status === 'ignored' ? 'ignored' :
            state?.status === 'resolved' && latest.lastSeen <= state.lastSeen ? 'resolved' : 'open';
        groups.set(id, { ...latest, id, status, count: (prev?.count || 0) + item.count });
    }
    return [...groups.values()].sort((a, b) => b.lastSeen - a.lastSeen);
}

function adminReport(handler) {
    return async (req, res) => {
        res.set('Cache-Control', 'private, no-store');
        try {
            await verifyAdmin(req);
            await handler(req, res, getDatabase(getAdminApp()));
        } catch (error) {
            const denied = [401, 403].includes(error.status);
            res.status(denied ? error.status : 503).json({ error: denied ? 'Admin access required.' : 'Diagnostics unavailable.' });
        }
    };
}

function registerMonitorRoutes(app) {
    app.post('/api/diagnostics', async (req, res) => {
        const { page, kind, line = 0 } = req.body || {};
        if (!PAGES.has(page) || !KINDS.has(kind) || !Number.isInteger(line) || line < 0 || line > 100000 ||
            Object.keys(req.body).some(field => !['page', 'kind', 'line'].includes(field))) {
            return res.sendStatus(400);
        }
        if (!acceptReport(req, res, sources, 12)) return;
        try {
            await countError('browser', page, kind, line);
            res.sendStatus(204);
        } catch {
            res.sendStatus(503);
        }
    });
    app.get('/api/admin/errors', adminReport(async (_req, res, db) => {
        res.json({ items: await errorGroups(db) });
    }));
    app.put('/api/admin/errors/:id', adminReport(async (req, res, db) => {
        const { status, lastSeen } = req.body || {};
        if (!['resolved', 'ignored', 'open'].includes(status)) return res.sendStatus(400);
        const item = (await errorGroups(db)).find(entry => entry.id === req.params.id);
        if (!item) return res.sendStatus(404);
        if (item.lastSeen !== lastSeen) return res.sendStatus(409);
        await db.ref().update({ ['siteErrorStates/' + item.id]: status === 'open' ? null : { status, lastSeen } });
        res.json({ status });
    }));

    app.post('/api/performance', async (req, res) => {
        const { page, ...metrics } = req.body || {};
        if (!PAGES.has(page) || !Object.keys(metrics).length || Object.entries(metrics).some(([key, value]) =>
            !timings.includes(key) || !Number.isInteger(value) || value < 0 || value > 120000)) return res.sendStatus(400);
        if (!acceptReport(req, res, samples, 30)) return;
        const day = Math.floor(Date.now() / DAY);
        try {
            const ref = getDatabase(getAdminApp()).ref('sitePerformance/' + page + '_' + day % 7);
            await ref.transaction(old => {
                const row = old?.day === day ? { ...old } : { day, page, views: 0 };
                row.views++;
                for (const [key, value] of Object.entries(metrics)) {
                    row[key] = { sum: (row[key]?.sum || 0) + value, n: (row[key]?.n || 0) + 1 };
                }
                return row;
            }, undefined, false);
            res.sendStatus(204);
        } catch { res.sendStatus(503); }
    });
    app.get('/api/admin/performance', adminReport(async (_req, res, db) => {
        const rows = (await db.ref('sitePerformance').get()).val() || {};
        const pages = new Map();
        for (const row of Object.values(rows)) {
            if (row.day < Math.floor(Date.now() / DAY) - 6) continue;
            const totals = pages.get(row.page) || { page: row.page, views: 0 };
            totals.views += row.views;
            for (const key of timings) {
                if (!row[key]) continue;
                const total = totals[key] ||= { sum: 0, n: 0 };
                total.sum += row[key].sum;
                total.n += row[key].n;
            }
            pages.set(row.page, totals);
        }
        const items = [...pages.values()];
        for (const row of items) {
            for (const key of timings) if (row[key]) row[key] = Math.round(row[key].sum / row[key].n);
        }
        res.json({ items: items.sort((a, b) => (b.load || 0) - (a.load || 0)) });
    }));
}

module.exports = { registerMonitorRoutes, recordServerError };
