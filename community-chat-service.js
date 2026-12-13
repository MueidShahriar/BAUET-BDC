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
const CHAT_REACTIONS = new Set(['👍', '❤️', '😂', '😮', '😢', '🙏']);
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

function checkActionRate(key, now, limit, label) {
  if (now >= sendWindowEndsAt) {
    sendsByIp.clear();
    sendWindowEndsAt = now + SWEEP_INTERVAL_MS;
  }
  const count = sendsByIp.get(key) || 0;
  if (count >= limit || (!count && sendsByIp.size >= 4096)) {
    throw httpError(429, `Too many ${label}. Please wait a minute and try again.`);
  }
  sendsByIp.set(key, count + 1);
}

function ownerKeyFor(key) {
  return createHash('sha256').update(key).digest('hex');
}

function displayName(value) {
  if (typeof value !== 'string' || value.includes('@')) return '';
  return value.trim().replace(/\s+/g, ' ').slice(0, 100);
}

function publicSender({ role, name }) {
  const publicName = role === 'member' || role === 'admin' ? displayName(name) : '';
  return publicName ? { role, name: publicName } : { role };
}

function isLiveMessage(record, now) {
  return typeof record?.text === 'string' && Number.isSafeInteger(record.createdAt) &&
    Number.isSafeInteger(record.expiresAt) && record.expiresAt > now;
}

function reactionSummary(record, ownerKey) {
  const reactions = {};
  for (const emoji of Object.values(record.reactions || {})) {
    if (CHAT_REACTIONS.has(emoji)) reactions[emoji] = (reactions[emoji] || 0) + 1;
  }
  const own = ownerKey && record.reactions?.[ownerKey];
  return { reactions, viewerReaction: CHAT_REACTIONS.has(own) ? own : null };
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
  const records = new Map();
  if (!cursor || cursor.expiresAt > now) {
    const active = root.orderByChild('expiresAt').startAfter(now);
    const query = cursor ? active.endBefore(cursor.expiresAt, cursor.id) : active;
    const snapshot = await query.limitToLast(PAGE_SIZE + 1).get();
    snapshot.forEach(child => {
      const record = child.val();
      if (isLiveMessage(record, now)) records.set(child.key, record);
    });
  }
  const olderTargets = new Set([...records.values()].map(record => record.replyTo)
    .filter(id => typeof id === 'string' && MESSAGE_ID.test(id) && !records.has(id)));
  const quotes = new Map(records);
  await Promise.all([cleanup, ...[...olderTargets].map(async id => {
    const snapshot = await root.child(id).get();
    quotes.set(id, snapshot.val());
  })]);
  const serverTime = Date.now();
  const page = [...records].filter(([, record]) => record.expiresAt > serverTime);
  const hasOlder = page.length > PAGE_SIZE;
  const items = page.slice(-PAGE_SIZE).map(([id, record]) => {
    const { text, color, createdAt, expiresAt, replyTo } = record;
    const message = { id, text, ...publicSender(record), createdAt, expiresAt };
    if (ownerKey && ownerKey === record.ownerKey) message.own = true;
    if (Number.isInteger(color) && color >= 0 && color < SENDER_COLOR_COUNT) message.color = color;
    if (record.reactions) Object.assign(message, reactionSummary(record, ownerKey));
    if (typeof replyTo === 'string' && MESSAGE_ID.test(replyTo)) {
      const original = quotes.get(replyTo);
      message.reply = isLiveMessage(original, serverTime)
        ? { id: replyTo, ...publicSender(original), text: original.text.slice(0, 140) }
        : { id: replyTo };
    }
    return message;
  });
  const first = items[0];
  return { messages: items, nextCursor: hasOlder ? `${first.expiresAt}:${first.id}` : null, serverTime };
}

async function postMessage(req) {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text || text.length > MAX_MESSAGE_LENGTH) throw httpError(400, 'Enter a message between 1 and 1,500 characters.');
  const replyTo = req.body?.replyTo;
  if (replyTo !== undefined && (typeof replyTo !== 'string' || !MESSAGE_ID.test(replyTo))) {
    throw httpError(400, 'Invalid reply target.');
  }
  checkActionRate(`message:${req.ip}`, Date.now(), 12, 'messages');
  const adminApp = getAdminApp();
  const db = getDatabase(adminApp);
  const root = db.ref(MESSAGES);
  const sender = await messageSender(db, await chatIdentity(req, adminApp));
  if (replyTo) {
    const target = await root.child(replyTo).get();
    if (!isLiveMessage(target.val(), Date.now())) throw httpError(404, 'The original message is no longer available.');
  }
  const createdAt = Date.now();
  const record = { text, ...sender, createdAt, expiresAt: createdAt + RETENTION_MS };
  // Only keep the reference, so deleting or expiring a message removes its quoted text too.
  if (replyTo) record.replyTo = replyTo;
  await root.push().set(record);
  return { ok: true };
}

async function setReaction(req) {
  if (!MESSAGE_ID.test(req.params.id)) throw httpError(400, 'Invalid message ID.');
  const emoji = req.body?.emoji;
  if (emoji !== null && !CHAT_REACTIONS.has(emoji)) throw httpError(400, 'Invalid reaction.');
  const { ownerKey } = await chatIdentity(req, getAdminApp());
  if (!ownerKey) throw httpError(400, 'Refresh Public Chat and try reacting again.');
  checkActionRate(`reaction:${req.ip}`, Date.now(), 40, 'reactions');
  const result = await messageRef().child(req.params.id).transaction(record => {
    // A cold transaction may initially see null and retry with the server's value.
    if (record === null) return null;
    if (!isLiveMessage(record, Date.now())) return undefined;
    const reactions = { ...record.reactions };
    if (emoji === null) delete reactions[ownerKey];
    else reactions[ownerKey] = emoji;
    return { ...record, reactions };
  }, undefined, false);
  const record = result.snapshot.val();
  if (!result.committed || !isLiveMessage(record, Date.now())) throw httpError(404, 'This message is no longer available.');
  return reactionSummary(record, ownerKey);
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
  app.put(`${PATH}/:id/reaction`, route(setReaction));
  app.delete(`${PATH}/:id`, route(deleteMessage));
  app.get(`${PATH}/purge-expired`, route(purgeScheduled));
}

module.exports = { registerCommunityChatRoutes };
