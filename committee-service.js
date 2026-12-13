// Executive committee API.
// The pages talk to Firebase directly when the database rules allow it. When the
// live rules do not cover the committee yet, they fall back to these routes,
// which use Firebase Admin and therefore apply the same checks as
// firebase-rules/realtime-database.rules.json here on the server.
const { getDatabase } = require('firebase-admin/database');
const { getAdminApp, verifyAdmin } = require('./blood-request-service');

const ROOT = 'executiveCommittee';
const KEY_PATTERN = /^[A-Za-z0-9_-]{1,40}$/;
const DATE_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const PHOTO_PATTERN = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/;
const PHOTO_MAX_LENGTH = 140000;
const STAT_KEYS = ['advisors', 'students', 'positions', 'departments'];
const MAX_UPDATE_PATHS = 400;

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

const isPlainObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const isText = (value, max, min = 0) => typeof value === 'string' && value.length >= min && value.length <= max;
const isNumber = value => typeof value === 'number' && Number.isFinite(value);
const isStat = value => Number.isInteger(value) && value >= 0 && value <= 9999;
const onlyKeys = (value, allowed) => Object.keys(value).every(key => allowed.includes(key));

function validMetaField(field, value) {
  switch (field) {
    case 'session':
    case 'reference':
      return isText(value, 60);
    case 'effectiveDate':
      return typeof value === 'string' && DATE_PATTERN.test(value);
    case 'initialized':
      return typeof value === 'boolean';
    case 'stats':
      return isPlainObject(value) && Object.entries(value).every(([key, stat]) => STAT_KEYS.includes(key) && isStat(stat));
    default:
      return false;
  }
}

function validPosition(value) {
  return isPlainObject(value)
    && onlyKeys(value, ['title', 'group', 'order', 'featured'])
    && isText(value.title, 80, 1)
    && (value.group === 'advisory' || value.group === 'executive')
    && isNumber(value.order)
    && (value.featured === undefined || typeof value.featured === 'boolean');
}

function validMember(value) {
  return isPlainObject(value)
    && onlyKeys(value, ['name', 'positionId', 'order', 'department', 'batch', 'designation', 'hasPhoto', 'photoVersion'])
    && isText(value.name, 100, 1)
    && isText(value.positionId, 40)
    && isNumber(value.order)
    && (value.department === undefined || isText(value.department, 20))
    && (value.batch === undefined || isText(value.batch, 20))
    && (value.designation === undefined || isText(value.designation, 80))
    && (value.hasPhoto === undefined || typeof value.hasPhoto === 'boolean')
    && (value.photoVersion === undefined || isNumber(value.photoVersion));
}

/** Checks one "path: value" pair of a multi-path update, relative to executiveCommittee. */
function validUpdate(path, value) {
  const parts = String(path).split('/');
  const [kind, id, field, extra] = parts;
  if (parts.some(part => !part) || parts.length > 4) return false;
  const remove = value === null;

  if (kind === 'meta') {
    if (parts.length === 1) {
      return remove || (isPlainObject(value) && Object.entries(value).every(([key, item]) => validMetaField(key, item)));
    }
    if (parts.length === 2) return remove || validMetaField(id, value);
    if (parts.length === 3 && id === 'stats' && STAT_KEYS.includes(field)) return remove || isStat(value);
    return false;
  }
  if (!KEY_PATTERN.test(id || '') || extra !== undefined) return false;
  if (kind === 'photos') {
    return parts.length === 2 && (remove || (isText(value, PHOTO_MAX_LENGTH) && PHOTO_PATTERN.test(value)));
  }
  if (kind === 'positions' || kind === 'members') {
    if (parts.length === 2) return remove || (kind === 'positions' ? validPosition(value) : validMember(value));
    // Reordering writes only the order of an existing entry.
    return parts.length === 3 && field === 'order' && isNumber(value);
  }
  return false;
}

function committeeRef(path = '') {
  return getDatabase(getAdminApp()).ref(path ? `${ROOT}/${path}` : ROOT);
}

async function readCommittee() {
  const [meta, positions, members] = await Promise.all(
    ['meta', 'positions', 'members'].map(path => committeeRef(path).get().then(snapshot => snapshot.val()))
  );
  return { meta: meta || null, positions: positions || {}, members: members || {} };
}

function sendError(res, error, action) {
  const status = Number(error.status) || 500;
  if (status >= 500) console.error(`Committee API failed to ${action}:`, error.name, error.code || '', error.message);
  res.status(status).json({ error: status >= 500 && status !== 503 ? 'The committee service is temporarily unavailable.' : error.message });
}

function registerCommitteeRoutes(app) {
  app.get('/api/public/committee', async (_req, res) => {
    try {
      res.json(await readCommittee());
    } catch (error) {
      sendError(res, error, 'load the committee');
    }
  });

  app.get('/api/public/committee/photos/:memberId', async (req, res) => {
    const { memberId } = req.params;
    if (!KEY_PATTERN.test(memberId)) {
      res.sendStatus(404);
      return;
    }
    try {
      const snapshot = await committeeRef(`photos/${memberId}`).get();
      const match = PHOTO_PATTERN.exec(String(snapshot.val() || ''));
      if (!match) {
        res.sendStatus(404);
        return;
      }
      // The page asks with ?v=<photoVersion>, so a changed photo gets a new URL.
      res.setHeader('Cache-Control', req.query.v ? 'public, max-age=31536000, immutable' : 'no-cache');
      res.type(`image/${match[1]}`).send(Buffer.from(match[2], 'base64'));
    } catch (error) {
      sendError(res, error, 'load a photo');
    }
  });

  app.post('/api/admin/committee', async (req, res) => {
    try {
      await verifyAdmin(req);
      const updates = req.body?.updates;
      if (!isPlainObject(updates)) throw httpError(400, 'Send the changes as { updates: { path: value } }.');
      const entries = Object.entries(updates);
      if (!entries.length || entries.length > MAX_UPDATE_PATHS) throw httpError(400, 'Too many or too few changes in one request.');
      const invalid = entries.find(([path, value]) => !validUpdate(path, value));
      if (invalid) throw httpError(400, `This change is not allowed: ${String(invalid[0]).slice(0, 80)}`);
      // An order-only change must not create a half-empty entry.
      for (const [path] of entries.filter(([path]) => path.endsWith('/order') && path.split('/').length === 3)) {
        const [kind, id] = path.split('/');
        if (!(`${kind}/${id}` in updates) && !(await committeeRef(`${kind}/${id}`).get()).exists()) {
          throw httpError(400, 'That entry no longer exists. Refresh the page and try again.');
        }
      }
      await committeeRef().update(updates);
      res.json({ ok: true });
    } catch (error) {
      sendError(res, error, 'save the committee');
    }
  });
}

module.exports = { registerCommitteeRoutes, validUpdate };
