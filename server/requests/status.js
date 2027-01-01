const { createHttpError } = require('../core/http-error');
const { getDatabase, getAdminApp, verifyAdmin } = require('../core/firebase');
const { trackingProjection, approvedProjection } = require('./projections');
const { pushBloodRequest } = require('../notifications/web-push-service');
const { validateRequestId, cleanText } = require('./validation');
const crypto = require('node:crypto');
const { nextReminderDate, todayInDhaka } = require('../donors/donor-services');

const REQUEST_STATUSES = new Set(['Pending', 'Verified', 'In Progress', 'Fulfilled', 'Cancelled', 'Expired']);
const STATUS_TRANSITIONS = Object.freeze({
  Pending: new Set(['Verified', 'Cancelled', 'Expired']),
  Verified: new Set(['In Progress', 'Fulfilled', 'Cancelled', 'Expired']),
  'In Progress': new Set(['Fulfilled', 'Cancelled', 'Expired']),
  Fulfilled: new Set(),
  Cancelled: new Set(),
  Expired: new Set()
});
async function findEligibleDonors(db, request) {
  const snapshot = await db.ref('donors').orderByChild('bloodGroup').equalTo(request.bloodGroup).get();
  const donors = snapshot.val() || {};
  const district = String(request.hospitalInformation?.district || '').toLowerCase();
  const today = todayInDhaka();
  return Object.entries(donors).filter(([, donor]) => {
    if (!donor || donor.isActive === false || donor.availableForDonation === false || donor.bloodGroup !== request.bloodGroup) return false;
    // Use the same existing calendar-month waiting rule as donor reminders.
    const eligibleDate = nextReminderDate(donor.lastDonateDate);
    if (eligibleDate && eligibleDate > today) return false;
    const location = [donor.district, donor.location, donor.currentLocation, donor.address]
      .filter(Boolean).join(' ').toLowerCase();
    return !district || location.includes(district);
  });
}

async function changeStatus({ requestId, nextStatus, actorUid, actorLabel = '' }) {
  if (!REQUEST_STATUSES.has(nextStatus)) throw createHttpError(400, 'Select a valid request status.');
  const db = getDatabase(getAdminApp());
  const requestKey = (await db.ref(`bloodRequestLookup/${requestId}`).get()).val() || requestId;
  const requestRef = db.ref(`bloodRequests/${requestKey}`);
  const snapshot = await requestRef.get();
  const request = snapshot.val();
  if (!request) throw createHttpError(404, 'Blood request was not found.');
  if (request.status === nextStatus) return { requestId, status: nextStatus, unchanged: true, matchedDonorCount: 0 };
  if (!STATUS_TRANSITIONS[request.status]?.has(nextStatus)) {
    throw createHttpError(409, `A ${request.status} request cannot be changed to ${nextStatus}.`);
  }
  const now = Date.now();
  const historyKey = db.ref().push().key;
  const updatedRequest = {
    ...request,
    status: nextStatus,
    updatedAt: now,
    verifiedAt: nextStatus === 'Verified' ? now : (request.verifiedAt || null),
    verifiedBy: nextStatus === 'Verified' ? actorUid : (request.verifiedBy || null)
  };
  const updates = {
    [`bloodRequests/${requestKey}/status`]: nextStatus,
    [`bloodRequests/${requestKey}/updatedAt`]: now,
    [`bloodRequests/${requestKey}/statusHistory/${historyKey}`]: {
      from: request.status,
      to: nextStatus,
      changedAt: now,
      changedBy: actorUid,
      changedByLabel: actorLabel || 'Administrator'
    },
    [`bloodRequestTracking/${request.requestId}`]: trackingProjection(updatedRequest)
  };
  if (nextStatus === 'Verified') {
    updates[`bloodRequests/${requestKey}/verifiedAt`] = now;
    updates[`bloodRequests/${requestKey}/verifiedBy`] = actorUid;
  }

  const isPublic = nextStatus === 'Verified' || nextStatus === 'In Progress';
  updates[`approvedBloodRequests/${requestId}`] = isPublic ? approvedProjection(updatedRequest) : null;

  const previousNotificationRefs = request.donorNotificationRefs || {};
  for (const [uid, notificationId] of Object.entries(previousNotificationRefs)) {
    if (!uid || !notificationId) continue;
    updates[`donorNotifications/${uid}/${notificationId}/status`] = nextStatus;
    updates[`donorNotifications/${uid}/${notificationId}/updatedAt`] = now;
  }

  let eligibleDonors = [];
  if (nextStatus === 'Verified') {
    eligibleDonors = await findEligibleDonors(db, request);
    for (const [uid] of eligibleDonors) {
      const notificationId = db.ref(`donorNotifications/${uid}`).push().key;
      updates[`donorNotifications/${uid}/${notificationId}`] = {
        type: 'verifiedBloodRequest',
        requestId,
        bloodGroup: request.bloodGroup,
        requiredUnits: request.requiredUnits,
        requiredDate: request.requiredDate,
        requiredTime: request.requiredTime,
        urgency: request.urgency,
        hospitalName: request.hospitalInformation?.name || '',
        district: request.hospitalInformation?.district || '',
        status: 'Verified',
        createdAt: now,
        read: false
      };
      updates[`bloodRequests/${requestKey}/donorNotificationRefs/${uid}`] = notificationId;
    }
  }
  await db.ref().update(updates);
  if (eligibleDonors.length) await pushBloodRequest(db, eligibleDonors, requestId, request.requiredAt);
  return { requestId, status: nextStatus, matchedDonorCount: eligibleDonors.length };
}

async function updateStatus(req) {
  const admin = await verifyAdmin(req);
  const requestId = validateRequestId(req.params.requestId);
  const nextStatus = cleanText(req.body?.status, 24, { required: true });
  return changeStatus({
    requestId,
    nextStatus,
    actorUid: admin.uid,
    actorLabel: admin.email || 'Administrator'
  });
}

async function markExpiredRequests() {
  const db = getDatabase(getAdminApp());
  const now = Date.now();
  // The status index excludes historical requests and their full status logs.
  const snapshots = await Promise.all(['Pending', 'Verified', 'In Progress'].map(status =>
    db.ref('bloodRequests').orderByChild('status').equalTo(status).get()
  ));
  const candidates = new Map();
  for (const snapshot of snapshots) {
    for (const [id, request] of Object.entries(snapshot.val() || {})) {
      if (request?.requestId && Number(request.requiredAt || 0) < now) candidates.set(id, request);
    }
  }
  for (const [, request] of candidates) {
    await changeStatus({ requestId: request.requestId, nextStatus: 'Expired', actorUid: 'system', actorLabel: 'Automatic expiry' });
  }
  return { expired: candidates.size };
}

async function expireRequests(req) {
  const bearer = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const suppliedSecret = Buffer.from(bearer || '');
  const expectedSecret = Buffer.from(process.env.CRON_SECRET || '');
  const isCron = expectedSecret.length > 0
    && suppliedSecret.length === expectedSecret.length
    && crypto.timingSafeEqual(suppliedSecret, expectedSecret);
  if (!isCron) await verifyAdmin(req);
  return markExpiredRequests();
}

module.exports = { expireRequests, updateStatus, findEligibleDonors };
