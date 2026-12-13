const { createHash } = require('node:crypto');
const { getAuth } = require('firebase-admin/auth');
const { getDatabase } = require('firebase-admin/database');
const { getAdminApp, isAdministrator, verifyAdmin } = require('./blood-request-service');

const PATH = '/api/community-chat';
const MESSAGES = 'communityChatMessages';
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const PAGE_SIZE = 40;
const MESSAGE_ID = /^[A-Za-z0-9_-]{20}$/;
const MAX_MESSAGE_LENGTH = 1500;
const GUEST_KEY = /^[a-f0-9]{32}$/;
const SENDER_COLOR_COUNT = 8;
const SWEEP_INTERVAL_MS = 60 * 1000;
const SWEEP_BATCH_SIZE = 250;
let nextSweepAt = 0;
let sweepInProgress;
let sendWindowEndsAt = 0;
const sendsByIp = new Map();

function messageRef() {
  return getDatabase(getAdminApp()).ref(MESSAGES);
}

function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}

function checkSendRate(ip, now) {
  if (now >= sendWindowEndsAt) {
    sendsByIp.clear();
    sendWindowEndsAt = now + SWEEP_INTERVAL_MS;
  }
  const count = sendsByIp.get(ip) || 0;
  if (count >= 12 || (!count && sendsByIp.size >= 4096)) {
    throw httpError(429, 'Too many messages. Please wait a minute and try again.');
  }
  sendsByIp.set(ip, count + 1);
}

function ownerKeyFor(key) {
  return createHash('sha256').update(key).digest('hex');
}

function displayName(value) {
  if (typeof value !== 'string' || value.includes('@')) return '';
  return value.trim().replace(/\s+/g, ' ').slice(0, 100);
}

async function chatIdentity(req, adminApp) {
  const authorization = req.headers.authorization;
  if (!authorization) {
    const guestKey = req.headers['x-chat-guest'] ?? req.body?.guestKey;
    const ownerKey = typeof guestKey === 'string' && GUEST_KEY.test(guestKey)
      ? ownerKeyFor(`guest:${guestKey}`)
      : null;
    return { user: null, ownerKey };
  }
  if (!authorization.startsWith('Bearer ')) throw httpError(401, 'Your session is invalid. Sign in again.');
  try {
    const user = await getAuth(adminApp).verifyIdToken(authorization.slice(7));
    return { user, ownerKey: ownerKeyFor(`account:${user.uid}`) };
  } catch {
    throw httpError(401, 'Your session is invalid or expired. Sign in again.');
  }
}

async function messageSender(db, { user, ownerKey }) {
  const sender = { role: 'guest' };
  // Store the ownership marker privately; only the small color index is public.
  if (ownerKey) {
    sender.ownerKey = ownerKey;
    sender.color = Number.parseInt(ownerKey.slice(0, 2), 16) % SENDER_COLOR_COUNT;
  }
  if (!user || user.firebase?.sign_in_provider === 'anonymous') return sender;
  const [admin, profileSnapshot] = await Promise.all([
    isAdministrator(db, user.uid),
    db.ref(`donors/${user.uid}`).get()
  ]);
  const profile = profileSnapshot.val();
  const name = displayName(profile?.fullName) || displayName(profile?.name) || displayName(user.name);
  sender.role = admin ? 'admin' : 'member';
  if (name) sender.name = name;
  return sender;
}

async function sweepExpired(root, now) {
  const expired = await root.orderByChild('expiresAt').endAt(now).limitToFirst(SWEEP_BATCH_SIZE).get();
  const keys = [];
  expired.forEach(child => { keys.push(child.key); });
  if (keys.length) await root.update(Object.fromEntries(keys.map(key => [key, null])));
  return keys.length;
}

async function purgePeriodic(root, now) {
  if (now < nextSweepAt || sweepInProgress) return;
  nextSweepAt = now + SWEEP_INTERVAL_MS;
  sweepInProgress = sweepExpired(root, now);
  try {
    await sweepInProgress;
  } catch (error) {
    console.error('Community chat background cleanup failed:', error.code || error.name);
  } finally {
    sweepInProgress = undefined;
  }
}

function parseCursor(value) {
  if (value === undefined) return null;
  const [timestamp, id, extra] = typeof value === 'string' ? value.split(':') : [];
  const expiresAt = Number(timestamp);
  if (extra !== undefined || !Number.isSafeInteger(expiresAt) || expiresAt <= 0 || !MESSAGE_ID.test(id || '')) {
    throw httpError(400, 'Invalid message history cursor.');
  }
  return { expiresAt, id };
}

async function listMessages(req) {
  const cursor = parseCursor(req.query.before);
  const { ownerKey } = await chatIdentity(req, getAdminApp());
  const now = Date.now();
  const root = messageRef();
  const cleanup = purgePeriodic(root, now);
  const messages = [];
  if (!cursor || cursor.expiresAt > now) {
    const active = root.orderByChild('expiresAt').startAfter(now);
    const query = cursor ? active.endBefore(cursor.expiresAt, cursor.id) : active;
    const snapshot = await query.limitToLast(PAGE_SIZE + 1).get();
    snapshot.forEach(child => {
      const record = child.val();
      const { text, role, name, color, createdAt, expiresAt } = record;
      if (typeof text === 'string' && Number.isSafeInteger(createdAt) && Number.isSafeInteger(expiresAt)) {
        const message = { id: child.key, text, role, createdAt, expiresAt };
        if (ownerKey && ownerKey === record.ownerKey) message.own = true;
        const publicName = role === 'member' || role === 'admin' ? displayName(name) : '';
        if (publicName) message.name = publicName;
        if (Number.isInteger(color) && color >= 0 && color < SENDER_COLOR_COUNT) message.color = color;
        messages.push(message);
      }
    });
  }
  await cleanup;
  const serverTime = Date.now();
  const page = messages.filter(message => message.expiresAt > serverTime);
  const hasOlder = page.length > PAGE_SIZE;
  const items = page.slice(-PAGE_SIZE);
  const first = items[0];
  return { messages: items, nextCursor: hasOlder ? `${first.expiresAt}:${first.id}` : null, serverTime };
}

async function postMessage(req) {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text || text.length > MAX_MESSAGE_LENGTH) throw httpError(400, 'Enter a message between 1 and 1,500 characters.');
  checkSendRate(req.ip, Date.now());
  const adminApp = getAdminApp();
  const db = getDatabase(adminApp);
  const sender = await messageSender(db, await chatIdentity(req, adminApp));
  const createdAt = Date.now();
  const ref = db.ref(MESSAGES).push();
  await ref.set({ text, ...sender, createdAt, expiresAt: createdAt + RETENTION_MS });
  return { ok: true };
}

async function deleteMessage(req) {
  if (!MESSAGE_ID.test(req.params.id)) throw httpError(400, 'Invalid message ID.');
  await verifyAdmin(req);
  await messageRef().child(req.params.id).remove();
  return { ok: true };
}

async function purgeScheduled(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) throw httpError(401, 'Unauthorized.');
  const root = messageRef();
  const now = Date.now();
  let deletionCount = 0;
  let deleted;
  do {
    deleted = await sweepExpired(root, now);
    deletionCount += deleted;
  } while (deleted === SWEEP_BATCH_SIZE);
  return { deleted: deletionCount };
}

function route(handler, successStatus = 200) {
  return async (req, res) => {
    try {
      res.status(successStatus).json(await handler(req));
    } catch (error) {
      const status = Number(error.status) || 500;
      if (status >= 500) console.error('Community chat API failed:', error.code || error.name);
      res.status(status).json({ error: status >= 500 ? 'Public Chat is temporarily unavailable.' : error.message });
    }
  };
}

function registerCommunityChatRoutes(app) {
  app.get(PATH, route(listMessages));
  app.post(PATH, route(postMessage, 201));
  app.delete(`${PATH}/:id`, route(deleteMessage));
  app.get(`${PATH}/purge-expired`, route(purgeScheduled));
}

module.exports = { registerCommunityChatRoutes };
