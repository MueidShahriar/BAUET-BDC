const { createHash } = require('node:crypto');
const webpush = require('web-push');

// jose v6 is ESM-only. Keep this CommonJS service compatible with Vercel's
// Node 24 runtime by loading it dynamically instead of requiring it at startup.
const joseModule = import('jose');

const hash = value => createHash('sha256').update(value).digest('hex');
const DAY = 86400;
const issuer = 'https://token.actions.githubusercontent.com';
const repository = 'MueidShahriar/BAUET-BDC';
const fail = (status, message) => Object.assign(new Error(message), { status });
const keyPromises = new WeakMap();

// One persistent signing identity for all serverless instances. Only Firebase
// Admin can read this node; never return the private key to the browser.
function signingKeys(db) {
    if (!keyPromises.has(db)) {
        const pending = (async () => {
            const ref = db.ref('webPush/keys');
            const saved = (await ref.get()).val();
            if (saved) return saved;
            const generated = webpush.generateVAPIDKeys();
            return (await ref.transaction(current => current || generated)).snapshot.val();
        })().catch(error => { keyPromises.delete(db); throw error; });
        keyPromises.set(db, pending);
    }
    return keyPromises.get(db);
}

function validEndpoint(value) {
    if (typeof value !== 'string' || value.length > 2048) return false;
    let url;
    try { url = new URL(value); } catch { return false; }
    if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash ||
        url.href !== value || url.pathname.length < 2) return false;
    return ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com'].includes(url.hostname)
        || url.hostname.endsWith('.notify.windows.com');
}

async function saveSubscription(db, uid, body) {
    const { endpoint, keys } = body?.subscription || {};
    if (!validEndpoint(endpoint)) throw fail(400, 'Unsupported push endpoint.');
    const key = hash(endpoint);
    const ref = db.ref('webPush/subscriptions/' + uid);
    if (body.remove === true) {
        await db.ref('webPush/subscriptions/' + uid + '/' + key).remove();
        return { enabled: false };
    }
    const { auth, p256dh } = keys || {};
    if (typeof auth !== 'string' || typeof p256dh !== 'string' ||
        !/^[\w-]{22}$/.test(auth) || !/^[\w-]{87}$/.test(p256dh) || Buffer.from(p256dh, 'base64url')[0] !== 4) {
        throw fail(400, 'Invalid subscription keys.');
    }
    const record = { endpoint, keys: { auth, p256dh }, savedAt: Date.now() };
    await ref.transaction(current => {
        const devices = { ...current, [key]: record };
        return Object.fromEntries(Object.entries(devices).sort((a, b) => b[1].savedAt - a[1].savedAt).slice(0, 10));
    });
    return { enabled: true };
}

async function inBatches(items, task, size = 12) {
    for (let i = 0; i < items.length; i += size) {
        await Promise.all(items.slice(i, i + size).map(task));
    }
}

async function deliver(db, devices, type, eventId, ttl) {
    const summary = { sent: 0, expired: 0, failed: 0 };
    if (!devices.length || ttl <= 0) return summary;
    const keys = await signingKeys(db);
    const tag = hash(type + ':' + eventId).slice(0, 32);
    // Do not include identifiers, names, locations or contact data on a lock screen.
    const payload = JSON.stringify({ type, tag });
    await inBatches(devices, async ([uid, key, subscription]) => {
        if (!validEndpoint(subscription?.endpoint)) { summary.failed++; return; }
        const options = {
            TTL: ttl, urgency: type === 'release' ? 'normal' : 'high',
            topic: type === 'release' ? 'bdc-release' : tag, timeout: 5000,
            vapidDetails: { ...keys, subject: 'mailto:bauet.bdc@gmail.com' }
        };
        for (let attempt = 0; attempt < 2; attempt++) {
            try {
                await webpush.sendNotification(subscription, payload, options);
                summary.sent++;
                return;
            } catch (error) {
                if ([404, 410].includes(error.statusCode)) {
                    summary.expired++;
                    await db.ref(`webPush/subscriptions/${uid}/${key}`).remove()
                        .catch(() => console.warn('Push subscription cleanup failed'));
                    return;
                }
                if (attempt || error.statusCode < 500) {
                    summary.failed++;
                    console.warn('Push delivery failed:', error.statusCode || 'network');
                    return;
                }
            }
        }
    });
    return summary;
}

function devicesFor(uid, records) {
    return Object.entries(records || {}).map(([key, record]) => [uid, key, record]);
}

// In-app alerts are already committed. A provider outage must not undo the
// blood request or block sign-in, and the unread message remains in the inbox.
async function pushAlert(db, uid, type, id, ttl = 3 * DAY) {
    try {
        const snapshot = await db.ref('webPush/subscriptions/' + uid).get();
        return await deliver(db, devicesFor(uid, snapshot.val()), type, id, ttl);
    } catch { console.warn('Push service unavailable:', type); }
}

async function pushBloodRequest(db, donors, requestId, requiredAt) {
    const ttl = Math.min(DAY, Math.floor((Number(requiredAt) - Date.now()) / 1000));
    if (!(ttl > 0)) return;
    await inBatches(donors, ([uid]) => pushAlert(db, uid, 'request', requestId, ttl), 6);
}

function checkDeployment(claims, env) {
    const { sha } = claims;
    if (claims.repository !== repository || claims.ref !== 'refs/heads/main' || claims.event_name !== 'push' ||
        claims.workflow_ref !== repository + '/.github/workflows/notify.yml@refs/heads/main' ||
        !/^[0-9a-f]{40}$/.test(sha)) throw fail(403, 'Unexpected workflow.');
    const release = /^Release v\d+\.\d+\.\d+ \[skip ci\]\s+Source: ([0-9a-f]{40})\s*$/.exec(env.VERCEL_GIT_COMMIT_MESSAGE || '');
    if (env.VERCEL_ENV !== 'production' || env.VERCEL_GIT_COMMIT_REF !== 'main' ||
        (env.VERCEL_GIT_COMMIT_SHA !== sha && release?.[1] !== sha)) {
        throw fail(409, 'Waiting for the main deployment.');
    }
    return sha;
}

async function broadcastRelease(db, sha) {
    const ref = db.ref('webPush/releases/' + sha);
    const claim = await ref.transaction(previous => {
        if (previous?.completedAt || previous?.startedAt > Date.now() - 300000) return;
        return { startedAt: Date.now() };
    });
    if (!claim.committed) {
        if (claim.snapshot.val()?.completedAt) return { duplicate: true };
        throw fail(409, 'Notification delivery is already in progress.');
    }
    const subscriptions = (await db.ref('webPush/subscriptions').get()).val() || {};
    const devices = Object.entries(subscriptions).flatMap(([uid, records]) => devicesFor(uid, records));
    const result = await deliver(db, devices, 'release', sha, 3 * DAY);
    await ref.set({ completedAt: Date.now(), ...result });
    return result;
}

async function notifyRelease(req, getDb) {
    const token = /^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1];
    if (!token) throw fail(401, 'Missing workflow token.');
    const { createRemoteJWKSet, jwtVerify } = await joseModule;
    const githubKeys = createRemoteJWKSet(new URL(issuer + '/.well-known/jwks'));
    const { payload } = await jwtVerify(token, githubKeys, {
        algorithms: ['RS256'], issuer, audience: 'bauet-bdc-release', requiredClaims: ['exp', 'iat']
    }).catch(() => { throw fail(401, 'Invalid workflow token.'); });
    const sha = checkDeployment(payload, process.env);
    return broadcastRelease(getDb(), sha);
}

module.exports = { signingKeys, saveSubscription, pushAlert, pushBloodRequest, notifyRelease, checkDeployment, broadcastRelease, inBatches };
