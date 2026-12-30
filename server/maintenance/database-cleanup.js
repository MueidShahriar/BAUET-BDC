const { isDeepStrictEqual } = require('node:util');
const { getDatabase } = require('firebase-admin/database');
const { getAdminApp } = require('../core/firebase');
const { validateRequestId } = require('../requests/validation');
const { nextReminderDate } = require('../donors/donor-services');
const { inBatches } = require('../notifications/web-push-service');

const DAY = 86400000;
const PAGE = 100;
const CLOSED = new Set(['Fulfilled', 'Cancelled', 'Expired']);
const old = (value, cutoff) => Number.isSafeInteger(value) && value > 0 && value <= cutoff;

// The candidate may have been replaced since the scan (especially a resent OTP).
async function removeUnchanged(ref, expected) {
  let matched = false;
  const result = await ref.transaction(current => {
    matched = isDeepStrictEqual(current, expected);
    // The SDK can start with an empty cache. A null write is checked against
    // the server version and retried with the real value on conflict.
    if (current === null || matched) return null;
    return undefined;
  }, undefined, false);
  return result.committed && matched;
}

async function cleanupDatabase(db, { now = Date.now(), dryRun = false } = {}) {
  const counts = {};
  const cutoff = now - 30 * DAY;

  async function prune(root, candidates) {
    counts[root] = 0;
    await inBatches(candidates.slice(0, PAGE), async ([key, value]) => {
      if (dryRun || await removeUnchanged(db.ref(root).child(key), value)) counts[root]++;
    }, 8);
  }

  // These short-lived collections can be drained oldest-first using indexes.
  for (const [root, field, until] of [
    ['signupOtp', 'expiresAt', now - 1],
    ['bloodRequestRateLimits', 'expiresAt', now - 1],
    ['bloodRequestDedup', 'createdAt', now - DAY]
  ]) {
    const page = await db.ref(root).orderByChild(field).startAt(1).endAt(until).limitToFirst(PAGE).get();
    await prune(root, Object.entries(page.val() || {}).filter(([, item]) => old(item?.[field], until)));
  }

  // Rotate through mixed collections so retained rows cannot block later ones.
  async function scan(root, inspect) {
    const cursor = db.ref('cleanupCursors/' + root);
    const after = (await cursor.get()).val();
    let query = db.ref(root).orderByKey();
    if (after) query = query.startAfter(after);
    const snapshot = await query.limitToFirst(PAGE).get();
    const rows = [];
    snapshot.forEach(child => { rows.push([child.key, child.val()]); });
    const candidates = [];
    await inBatches(rows, ([key, item]) => inspect(key, item, candidates), 6);
    await prune(root, candidates);
    if (!dryRun) await cursor.set(rows.length === PAGE ? rows.at(-1)[0] : null);
  }

  await scan('bloodRequestIdempotency', (key, item, candidates) => {
    if (item?.state === 'processing' && !item.requestId && old(item.createdAt, now - DAY)) {
      candidates.push([key, item]);
    }
  });

  await scan('adminNotifications', async (key, item, candidates) => {
    if (item?.type !== 'bloodRequest' || item.read !== true || !old(item.createdAt, cutoff)) return;
    // The admin notification itself keeps its original Pending status.
    let id;
    try { id = validateRequestId(item.requestId); } catch { return; }
    const tracking = (await db.ref('bloodRequestTracking/' + id).get()).val();
    if (tracking?.requestId === id && CLOSED.has(tracking.status) && old(tracking.updatedAt, cutoff)) {
      candidates.push([key, item]);
    }
  });

  await scan('donorNotifications', (uid, entries, candidates) => {
    for (const [id, item] of Object.entries(entries || {})) {
      if (item?.type === 'verifiedBloodRequest' && item.read === true && CLOSED.has(item.status)
          && old(item.createdAt, cutoff) && old(item.updatedAt, cutoff)) {
        candidates.push([uid + '/' + id, item]);
      }
    }
  });

  await scan('donorAlerts', async (uid, entries, candidates) => {
    const alerts = Object.entries(entries || {}).filter(([, item]) =>
      item?.read === true && old(item.createdAt, now - 90 * DAY));
    if (!alerts.length) return;
    // Current reminder and device IDs also prevent duplicate push delivery.
    const lastDate = (await db.ref('donors/' + uid + '/lastDonateDate').get()).val();
    const devices = (await db.ref('donorSecurity/' + uid + '/devices').get()).val();
    const protectedIds = new Set(Object.entries(devices || {}).map(([key, device]) =>
      'login-' + key + '-' + device?.newDeviceSession));
    const reminder = nextReminderDate(lastDate);
    for (const [id, item] of alerts) {
      if ((item.type === 'login' && !protectedIds.has(id)) ||
          (item.type === 'reminder' && reminder && item.date < reminder && id === 'reminder-' + item.date)) {
        candidates.push([uid + '/' + id, item]);
      }
    }
  });
  return { dryRun, counts };
}

function registerCleanupRoute(app) {
  app.get('/api/maintenance/cleanup', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const secret = process.env.CRON_SECRET;
    if (!secret || req.headers.authorization !== 'Bearer ' + secret) {
      return res.status(401).json({ error: 'Unauthorized.' });
    }
    try {
      const dryRun = req.method !== 'GET' || Object.keys(req.query).length > 0;
      res.json(await cleanupDatabase(getDatabase(getAdminApp()), { dryRun }));
    } catch (error) {
      console.error('Database cleanup failed:', error.code || error.name);
      res.status(503).json({ error: 'Database cleanup incomplete.' });
    }
  });
}

module.exports = { cleanupDatabase, registerCleanupRoute };
