const crypto = require('node:crypto');
const { createHttpError } = require('../core/http-error');
const { safeFileStem, validateSubmission, parseUpload, cleanText } = require('./validation');
const { getStorage } = require('firebase-admin/storage');
const { getAdminApp, verifyAppCheck, getDatabase } = require('../core/firebase');
const { enforceRateLimit, sha256, enforceDistributedRateLimit } = require('./rate-limit');
const { trackingProjection } = require('./projections');

const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;
function requestIdFor() {
  return `BAUET BDC-${crypto.randomInt(1000, 10000)}`;
}

async function reserveUniqueRequestId(db, requestKey) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const requestId = requestIdFor();
    const result = await db.ref(`bloodRequestLookup/${requestId}`).transaction(current => {
      if (current) return;
      return requestKey;
    }, undefined, false);
    if (result.committed) return requestId;
  }
  throw createHttpError(503, 'Could not allocate a unique request ID. Please retry.');
}

async function storeUpload(requestId, upload) {
  if (!upload) return null;
  const storagePath = `blood-requests/${requestId}/requisition/${Date.now()}-${safeFileStem(upload.name)}.${upload.extension}`;
  const file = getStorage(getAdminApp()).bucket().file(storagePath);
  await file.save(upload.buffer, {
    resumable: false,
    contentType: upload.mimeType,
    metadata: {
      cacheControl: 'private, max-age=0, no-store',
      metadata: { requestId }
    }
  });
  return {
    originalName: upload.name,
    contentType: upload.mimeType,
    size: upload.buffer.length,
    storagePath,
    uploadedAt: Date.now()
  };
}

async function reserveDuplicate(db, fingerprint, idempotencyKey, now) {
  const result = await db.ref(`bloodRequestDedup/${fingerprint}`).transaction(current => {
    if (current && now - Number(current.createdAt || 0) < DUPLICATE_WINDOW_MS && current.idempotencyKey !== idempotencyKey) {
      return;
    }
    return { createdAt: now, idempotencyKey };
  }, undefined, false);
  if (!result.committed) {
    throw createHttpError(409, 'A similar request was submitted recently. Use the tracking details from that submission or wait 10 minutes.');
  }
}

async function submitRequest(req) {
  enforceRateLimit(req);
  await verifyAppCheck(req);
  const data = validateSubmission(req.body || {});
  const upload = parseUpload(req.body?.requisitionSlip);
  const idempotencyKey = cleanText(req.headers['x-idempotency-key'], 100, { required: true });
  if (!/^[a-zA-Z0-9_-]{16,100}$/.test(idempotencyKey)) throw createHttpError(400, 'Invalid submission key.');

  const app = getAdminApp();
  const db = getDatabase(app);
  const idempotencyKeyHash = sha256(idempotencyKey);
  const idempotencyRef = db.ref(`bloodRequestIdempotency/${idempotencyKeyHash}`);
  const now = Date.now();
  await enforceDistributedRateLimit(db, req, now);
  const reservationOwner = crypto.randomBytes(12).toString('hex');
  const idempotencyReservation = await idempotencyRef.transaction(current => {
    if (current) return;
    return { state: 'processing', owner: reservationOwner, createdAt: now };
  }, undefined, false);
  if (!idempotencyReservation.committed) {
    const previous = idempotencyReservation.snapshot.val();
    if (previous?.requestId) {
      return { requestId: previous.requestId, status: previous.status || 'Pending', duplicate: true };
    }
    throw createHttpError(409, 'This submission is already being processed. Please wait a moment before retrying.');
  }

  const fingerprint = sha256([
    data.requesterInformation.primaryContact,
    data.bloodGroup,
    data.requiredDate,
    data.requiredTime,
    data.hospitalInformation.name.toLowerCase()
  ].join('|'));
  const requestKey = db.ref('bloodRequests').push().key;
  let requestId = '';
  let requisitionSlip = null;
  let duplicateReserved = false;
  try {
    requestId = await reserveUniqueRequestId(db, requestKey);
    await reserveDuplicate(db, fingerprint, idempotencyKey, now);
    duplicateReserved = true;
    requisitionSlip = await storeUpload(requestId, upload);
    const request = {
      requestId,
      ...data,
      requisitionSlip,
      status: 'Pending',
      createdAt: now,
      updatedAt: now,
      verifiedAt: null,
      verifiedBy: null,
      idempotencyKeyHash,
      duplicateFingerprint: fingerprint,
      statusHistory: {
        [db.ref().push().key]: {
          from: null,
          to: 'Pending',
          changedAt: now,
          changedBy: 'requester',
          note: 'Request submitted'
        }
      }
    };
    const notificationId = db.ref('adminNotifications').push().key;
    const updates = {
      [`bloodRequests/${requestKey}`]: request,
      [`bloodRequestLookup/${requestId}`]: requestKey,
      [`bloodRequestTracking/${requestId}`]: trackingProjection(request),
      [`adminNotifications/${notificationId}`]: {
        type: 'bloodRequest',
        title: 'New Blood Request Received',
        requestId,
        bloodGroup: request.bloodGroup,
        requiredUnits: request.requiredUnits,
        urgency: request.urgency,
        hospitalName: request.hospitalInformation.name,
        district: request.hospitalInformation.district,
        status: 'Pending',
        createdAt: now,
        read: false
      },
      [`bloodRequestIdempotency/${idempotencyKeyHash}`]: {
        state: 'complete',
        requestId,
        status: 'Pending',
        createdAt: now
      }
    };
    await db.ref().update(updates);
    return { requestId, status: 'Pending', createdAt: now };
  } catch (error) {
    if (duplicateReserved) await db.ref(`bloodRequestDedup/${fingerprint}`).remove().catch(() => {});
    if (requestId) {
      await db.ref(`bloodRequestLookup/${requestId}`).transaction(current => current === requestKey ? null : current).catch(() => {});
    }
    await idempotencyRef.transaction(current => current?.owner === reservationOwner ? null : current).catch(() => {});
    if (requisitionSlip?.storagePath) {
      await getStorage(app).bucket().file(requisitionSlip.storagePath).delete({ ignoreNotFound: true }).catch(() => {});
    }
    throw error;
  }
}

module.exports = { submitRequest };
