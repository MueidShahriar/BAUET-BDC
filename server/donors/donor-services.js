const crypto = require('node:crypto');
const { getAuth } = require('firebase-admin/auth');
const { getDatabase } = require('firebase-admin/database');
const { getAdminApp } = require('../core/firebase');
const { signingKeys, saveSubscription, pushAlert, notifyRelease, inBatches } = require('../notifications/web-push-service');

function httpError(status, message) {
    return Object.assign(new Error(message), { status });
}

function normalizeId(value) {
    const match = /^(?:BDC[\s-]*)?(\d+)$/i.exec(String(value ?? '').trim());
    const number = Number(match?.[1]);
    return Number.isSafeInteger(number) && number >= 301 ? `BDC-${number}` : '';
}

function nextReminderDate(value) {
    if (!value) return null;
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return null;
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth() + 4;
    const day = Math.min(date.getUTCDate(), new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
    return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
}

function todayInDhaka(now = new Date()) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

async function account(req) {
    const token = /^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1];
    if (!token) throw httpError(401, 'Please sign in.');
    const app = getAdminApp();
    const user = await getAuth(app).verifyIdToken(token, true).catch(() => { throw httpError(401, 'Please sign in again.'); });
    const db = getDatabase(app);
    const donor = (await db.ref(`donors/${user.uid}`).get()).val();
    if (!donor) throw httpError(404, 'Donor profile not found.');
    return { user, db, donor };
}

// Keep history compatible with older numeric and prefixed donor IDs. One shared
// short-lived read is reused by all callers; do not expose the private archive.
let historyCache;
let historyExpiry = 0;
async function getHistory(db, donor, uid) {
    const id = normalizeId(donor.donorId || donor.rawDonorId);
    if (!id) return [];
    if (!historyCache || Date.now() >= historyExpiry) {
        historyExpiry = Infinity;
        historyCache = db.ref('recentDonations').get().then(snapshot => {
            const byDonor = new Map();
            for (const [key, entry] of Object.entries(snapshot.val() || {})) {
                const entryId = normalizeId(entry?.donorId);
                if (!entryId) continue;
                if (!byDonor.has(entryId)) byDonor.set(entryId, []);
                const date = entry.date || entry.donationDate || '';
                const bloodGroup = entry.bloodGroup || entry.blood || '';
                const location = entry.location || '';
                // Only the admin-written donation can attest to an event. Never
                // take verification flags from a donor's editable profile.
                const v = entry.verification;
                const verifiedUid = v?.adminUid && Number.isSafeInteger(v.at) && v.at > 0 &&
                    v.donorId === entryId && v.date === date && date && v.bloodGroup === bloodGroup &&
                    bloodGroup && v.location === location && location ? v.donorUid : null;
                byDonor.get(entryId).push({ id: key, donorId: entryId, date, bloodGroup, location, verifiedUid });
            }
            historyExpiry = Date.now() + 15000;
            return byDonor;
        }).catch(error => { historyExpiry = 0; throw error; });
    }
    // Project per account after the shared cache; do not return either Firebase UID.
    return ((await historyCache).get(id) || []).map(({ verifiedUid, ...record }) =>
        ({ ...record, verified: Boolean(uid && verifiedUid === uid) }));
}

async function createReminder(db, uid, donor) {
    const eligibleDate = nextReminderDate(donor.lastDonateDate);
    if (!donor.donationReminderEnabled || donor.isActive === false || !eligibleDate || eligibleDate > todayInDhaka()) return false;
    const result = await db.ref(`donorAlerts/${uid}/reminder-${eligibleDate}`).transaction(existing => existing ? undefined : {
        type: 'reminder', date: eligibleDate, createdAt: Date.now(), read: false
    });
    if (result.committed) await pushAlert(db, uid, 'reminder', eligibleDate);
    return result.committed;
}

async function recordDevice(req) {
    const { db, user, donor } = await account(req);
    const device = String(req.body?.device || '');
    if (!/^[a-f0-9-]{36}$/i.test(device)) throw httpError(400, 'Invalid device identifier.');
    const key = crypto.createHash('sha256').update(device).digest('hex');
    const session = Number(user.auth_time);
    const now = Date.now();
    // A transaction prevents two simultaneous tabs from producing duplicate warnings.
    const result = await db.ref(`donorSecurity/${user.uid}`).transaction(previous => {
        const devices = previous?.devices || {};
        const known = devices[key];
        if (known?.session === session) return;
        const newDevice = !known && Object.keys(devices).length > 0;
        const entry = { ...known, session, lastSeen: now };
        if (newDevice) { entry.newDeviceSession = session; entry.newDeviceAt = now; }
        const nextDevices = { ...devices, [key]: entry };
        const newest = Object.entries(nextDevices).sort((a, b) => b[1].lastSeen - a[1].lastSeen).slice(0, 20);
        return { devices: Object.fromEntries(newest) };
    });
    const event = result.snapshot.val()?.devices?.[key];
    if (event?.newDeviceSession) {
        const id = `login-${key}-${event.newDeviceSession}`;
        const alert = await db.ref(`donorAlerts/${user.uid}/${id}`).transaction(existing => existing ? undefined : { type: 'login', createdAt: event.newDeviceAt, read: false });
        if (alert.committed) await pushAlert(db, user.uid, 'login', id);
    }
    await createReminder(db, user.uid, donor);
    return { ok: true };
}

async function issueDocument(req) {
    const { db, donor, user } = await account(req);
    const type = req.body?.type;
    if (!['card', 'certificate'].includes(type)) throw httpError(400, 'Invalid document type.');
    if (!normalizeId(donor.donorId)) throw httpError(409, 'A registered donor ID is required.');
    if (donor.isActive === false) throw httpError(403, 'This donor account is inactive.');
    const history = await getHistory(db, donor, user.uid);
    const total = Math.max(Number(donor.totalDonations) || 0, history.length);
    if (type === 'certificate' && total < 1) throw httpError(409, 'A recorded donation is required for a verified certificate.');
    const recordedDates = history.map(item => item.date).filter(value => /^\d{4}-\d{2}-\d{2}$/.test(value)).sort();
    const lastDonation = type === 'certificate' && recordedDates.length ? recordedDates.at(-1) : donor.lastDonateDate;
    const details = { type, name: String(donor.fullName || donor.name || 'Donor'), donorId: normalizeId(donor.donorId), bloodGroup: String(donor.bloodGroup || ''), lastDonation: String(lastDonation || ''), total };
    // Opaque ID is stable for the same saved details; only the server can create it.
    const digest = crypto.createHash('sha256').update(JSON.stringify(details)).digest('hex');
    const index = db.ref(`donorDocumentIndex/${user.uid}/${digest}`);
    const reservation = await index.transaction(existing => existing || crypto.randomBytes(18).toString('hex'));
    const id = reservation.snapshot.val();
    const record = await db.ref(`donorDocuments/${id}`).transaction(existing => existing || { ...details, uid: user.uid, issuedAt: Date.now() });
    return { id, ...details, issuedAt: record.snapshot.val().issuedAt };
}

async function verifyDocument(req) {
    if (!/^[a-f0-9]{36}$/.test(req.params.id)) throw httpError(404, 'Document not found.');
    const db = getDatabase(getAdminApp());
    const document = (await db.ref(`donorDocuments/${req.params.id}`).get()).val();
    if (!document) throw httpError(404, 'Document not found.');
    const donor = (await db.ref(`donors/${document.uid}`).get()).val();
    if (!donor || donor.isActive === false || normalizeId(donor.donorId) !== document.donorId) throw httpError(404, 'Document is no longer valid.');
    const { uid, ...details } = document;
    return { id: req.params.id, ...details };
}

function route(handler) {
    return async (req, res) => {
        try { res.json(await handler(req)); }
        catch (error) {
            const status = error.status || 503;
            if (status >= 500) console.error('Donor API failed:', error.code || error.name);
            res.status(status).json({ error: status >= 500 ? 'Service temporarily unavailable.' : error.message });
        }
    };
}

function registerDonorRoutes(app) {
    app.get('/api/donor/push-key', route(async req => {
        const { db } = await account(req);
        return { publicKey: (await signingKeys(db)).publicKey };
    }));
    app.post('/api/donor/push', route(async req => {
        const { db, user } = await account(req);
        return saveSubscription(db, user.uid, req.body);
    }));
    app.post('/api/push/release', route(req => notifyRelease(req, () => getDatabase(getAdminApp()))));
    app.get('/api/donor/history', route(async req => {
        const { db, donor, user } = await account(req);
        return { records: await getHistory(db, donor, user.uid) };
    }));
    app.post('/api/donor/session', route(recordDevice));
    app.post('/api/donor/reminder', route(async req => {
        const { db, user, donor } = await account(req);
        await createReminder(db, user.uid, donor);
        return { ok: true };
    }));
    app.post('/api/donor/documents', route(issueDocument));
    app.get('/api/verify-document/:id', route(verifyDocument));
    app.get('/api/donor/reminders/run', route(async req => {
        if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) throw httpError(401, 'Unauthorized.');
        const db = getDatabase(getAdminApp());
        const snapshot = await db.ref('donors').orderByChild('donationReminderEnabled').equalTo(true).get();
        const donors = Object.entries(snapshot.val() || {});
        await inBatches(donors, ([uid, donor]) => createReminder(db, uid, donor), 6);
        return { checked: donors.length };
    }));
}

module.exports = { registerDonorRoutes, nextReminderDate, normalizeId, todayInDhaka };
