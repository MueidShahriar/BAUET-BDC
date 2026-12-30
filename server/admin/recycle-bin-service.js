const { getDatabase } = require('firebase-admin/database');
const { getStorage } = require('firebase-admin/storage');
const { getAdminApp, verifyAdmin, isAdministrator } = require('../core/firebase');
const { validateRequestId } = require('../requests/validation');
const { profileChangesOnArchive, profileChangesOnRestore } = require('../donors/donation-profile');

// Only server-created snapshots may be restored. Never take database paths,
// replacement data, role or the identity of the deleting admin from a client.
const collections = {
  members: 'donors',
  donations: 'recentDonations',
  events: 'events',
  feedback: 'feedback',
  committeeMembers: 'executiveCommittee/members',
  committeePositions: 'executiveCommittee/positions',
  requests: 'bloodRequests'
};
const bin = 'adminRecycleBin';
const read = async (db, path) => (await db.ref(path).get()).val();

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

function key(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 160 ||
      /[.#$[\]/\u0000-\u001f\u007f]/.test(value) || Object.hasOwn(Object.prototype, value)) {
    fail(400, 'Invalid record ID.');
  }
  return value;
}

function labelFor(type, record) {
  if (type === 'requests') return record.requestId;
  const name = record.title || record.fullName || record.name || record.donorName || 'Untitled';
  const detail = type === 'members' ? record.donorId : type === 'donations' ? record.date : '';
  return [name, detail].filter(Boolean).join(' · ').slice(0, 150);
}

// Serialize bin operations per source, including two administrators trying to
// restore and permanently remove the same item. Never lock the entire database.
async function withLock(db, type, id, action) {
  const lock = db.ref(bin + '/locks/' + type + '/' + key(id));
  const token = lock.push().key;
  const now = Date.now();
  const result = await lock.transaction(current => {
    if (current?.expiresAt > now && current.completed !== true) return;
    return { token, expiresAt: now + 120000, completed: false };
  }, undefined, false);
  if (!result.committed) fail(409, 'This record is still being processed. Please retry shortly.');
  let completed = false;
  try {
    const value = await action();
    completed = true;
    return value;
  } finally {
    if (completed) {
      await lock.transaction(current => current?.token === token
        ? { ...current, completed: true }
        : undefined, undefined, false).catch(error => {
        console.error('Recycle Bin lock completion update failed:', error.code || error.name);
      });
    }
    await lock.transaction(current => current?.token === token ? null : undefined, undefined, false).catch(error => {
      console.error('Recycle Bin lock release failed:', error.code || error.name);
    });
  }
}

async function requestLinks(db, request) {
  const id = request.requestId;
  if (!['Fulfilled', 'Cancelled', 'Expired'].includes(request.status)) {
    fail(409, 'Only closed blood requests can be moved to the Recycle Bin.');
  }
  const links = [];
  const add = (path, value) => { if (value != null) links.push({ path, value }); };
  const paths = ['bloodRequestTracking/' + id];
  if (request.trackingTokenHash) paths.push('bloodRequestTracking/' + key(request.trackingTokenHash));
  for (const [uid, notification] of Object.entries(request.donorNotificationRefs || {})) {
    paths.push('donorNotifications/' + key(uid) + '/' + key(notification));
  }
  await Promise.all(paths.map(async path => {
    const value = await read(db, path);
    if (value && (!value.requestId || value.requestId === id)) add(path, value);
  }));
  for (const root of ['adminNotifications', 'bloodRequestIdempotency']) {
    const entries = (await db.ref(root).orderByChild('requestId').equalTo(id).get()).val();
    for (const [itemId, value] of Object.entries(entries || {})) add(root + '/' + key(itemId), value);
  }
  return links;
}

async function archive(db, admin, type, inputId) {
  if (!Object.hasOwn(collections, type)) fail(400, 'Unsupported record type.');
  const id = type === 'requests' ? validateRequestId(inputId) : key(inputId);
  return withLock(db, type, id, async () => {
    const sourceKey = type === 'requests' ? key(await read(db, 'bloodRequestLookup/' + id) || id) : id;
    const path = collections[type] + '/' + sourceKey;
    const record = await read(db, path);
    if (!record || typeof record !== 'object') fail(404, 'Record not found. Refresh the list.');
    if (type === 'members' && (admin.uid === id || await isAdministrator(db, id))) {
      fail(409, 'Administrator accounts cannot be moved to the Recycle Bin.');
    }
    let links = [];
    if (type === 'requests') {
      if (record.requestId !== id) fail(409, 'The request ID does not match.');
      links = await requestLinks(db, record);
    } else if (type === 'committeeMembers') {
      const photoPath = 'executiveCommittee/photos/' + id;
      const photo = await read(db, photoPath);
      if (photo) links.push({ path: photoPath, value: photo });
    } else if (type === 'committeePositions') {
      const members = await read(db, 'executiveCommittee/members');
      if (Object.values(members || {}).some(member => member.positionId === id)) {
        fail(409, 'Move the committee members to another position first.');
      }
    }
    const entryId = db.ref(bin + '/index').push().key;
    const summary = { type, label: labelFor(type, record), deletedAt: Date.now() };
    const changes = {
      [path]: null,
      [bin + '/index/' + entryId]: summary,
      [bin + '/records/' + entryId]: { type, id, sourceKey, record, links, deletedBy: admin.uid }
    };
    for (const link of links) changes[link.path] = null;
    if (type === 'donations') {
      const profile = await profileChangesOnArchive(db, id, record);
      Object.assign(changes, profile.changes);
      changes[bin + '/records/' + entryId].totalReduced = profile.totalReduced;
    }
    if (type === 'requests') {
      // Reserve the public ID, but remove its data and keep the private slip
      // until the admin explicitly purges it. Don't touch newer dedup reservations.
      changes['bloodRequestLookup/' + id] = sourceKey;
      changes['approvedBloodRequests/' + id] = null;
    }
    await db.ref().update(changes);
    return { entryId, archived: true };
  });
}

async function finish(db, entryId, restore) {
  const source = bin + '/records/' + key(entryId);
  const entry = await read(db, source);
  if (!entry) fail(404, 'This item is no longer in the Recycle Bin.');
  const { type, id, sourceKey, record, links = [] } = entry;
  return withLock(db, type, id, async () => {
    if (!(await read(db, bin + '/index/' + entryId))) fail(409, 'This item has already been handled.');
    const path = collections[type] + '/' + key(sourceKey);
    const changes = { [source]: null, [bin + '/index/' + entryId]: null };
    if (type === 'requests' && await read(db, 'bloodRequestLookup/' + id) !== sourceKey) {
      fail(409, 'This request ID has been reassigned.');
    }
    if (restore) {
      if (type === 'committeeMembers' && !(await read(db, 'executiveCommittee/positions/' + key(record.positionId)))) {
        fail(409, 'Restore this committee position first.');
      }
      if (type === 'committeePositions') {
        const positions = await read(db, 'executiveCommittee/positions');
        if (Object.values(positions || {}).some(item => item.title?.toLowerCase() === record.title?.toLowerCase())) {
          fail(409, 'A position with this title already exists.');
        }
      }
      const targets = [{ path, value: record }, ...links];
      await Promise.all(targets.map(async target => {
        if (await read(db, target.path) !== null) fail(409, 'Restore stopped: a current record would be overwritten.');
        changes[target.path] = target.value;
      }));
      if (type === 'donations') Object.assign(changes, await profileChangesOnRestore(db, record, entry.totalReduced === true));
    } else if (type === 'requests') {
      if (await read(db, path)) fail(409, 'The request is still active.');
      const file = record.requisitionSlip?.storagePath;
      if (file) {
        if (!file.startsWith('blood-requests/' + id + '/requisition/')) fail(409, 'Unexpected document location.');
        await getStorage(getAdminApp()).bucket().file(file).delete({ ignoreNotFound: true });
      }
      changes['bloodRequestLookup/' + id] = null;
    }
    await db.ref().update(changes);
    return { restored: restore, purged: !restore };
  });
}

function registerRecycleBinRoutes(app) {
  const route = action => async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    try {
      const admin = await verifyAdmin(req);
      res.json(await action(getDatabase(getAdminApp()), admin, req));
    } catch (error) {
      const status = Number.isInteger(error.status) && error.status >= 400 && error.status <= 599 ? error.status : 500;
      res.status(status).json({ error: status < 500 ? error.message : 'Recycle Bin unavailable. Please retry.' });
    }
  };
  const url = '/api/admin/recycle-bin';
  app.get(url, route(async db => {
    const entries = await read(db, bin + '/index');
    return { items: Object.entries(entries || {}).map(([entryId, item]) => ({ entryId, ...item }))
      .sort((a, b) => b.deletedAt - a.deletedAt) };
  }));
  app.post(url, route((db, admin, req) => archive(db, admin, req.body?.type, req.body?.id)));
  app.post(url + '/:entryId/restore', route((db, admin, req) => finish(db, req.params.entryId, true)));
  app.delete(url + '/:entryId', route((db, admin, req) => finish(db, req.params.entryId, false)));
  app.delete('/api/blood-requests/:requestId', route((db, admin, req) => archive(db, admin, 'requests', req.params.requestId)));
}

module.exports = { registerRecycleBinRoutes };
