const { getDatabase, getAdminApp, verifyAdmin } = require('../core/firebase');
const { createHttpError } = require('../core/http-error');
const { enforceLookupRateLimit } = require('./rate-limit');
const { validateRequestId } = require('./validation');
const { trackingProjection, approvedProjection } = require('./projections');
const { getStorage } = require('firebase-admin/storage');

async function getRequestForPublicLookup(requestId) {
  const db = getDatabase(getAdminApp());
  const requestKey = (await db.ref(`bloodRequestLookup/${requestId}`).get()).val();
  if (!requestKey) throw createHttpError(404, 'Blood request was not found.');
  const request = (await db.ref(`bloodRequests/${requestKey}`).get()).val();
  if (!request) throw createHttpError(404, 'Blood request was not found.');
  return request;
}

async function trackRequest(req) {
  enforceLookupRateLimit(req);
  const requestId = validateRequestId(req.params.requestId);
  const request = await getRequestForPublicLookup(requestId);
  return trackingProjection(request);
}

async function getApprovedRequest(req) {
  enforceLookupRateLimit(req);
  const requestId = validateRequestId(req.params.requestId);
  const request = await getRequestForPublicLookup(requestId);
  if (!['Verified', 'In Progress'].includes(request.status)) {
    throw createHttpError(404, 'Approved blood request was not found.');
  }
  return approvedProjection(request);
}

async function getRequisitionUrl(req) {
  await verifyAdmin(req);
  const requestId = validateRequestId(req.params.requestId);
  const db = getDatabase(getAdminApp());
  const requestKey = (await db.ref(`bloodRequestLookup/${requestId}`).get()).val() || requestId;
  const snapshot = await db.ref(`bloodRequests/${requestKey}/requisitionSlip`).get();
  const metadata = snapshot.val();
  if (!metadata?.storagePath) throw createHttpError(404, 'No requisition slip is attached.');
  const [url] = await getStorage(getAdminApp()).bucket().file(metadata.storagePath).getSignedUrl({
    action: 'read',
    expires: Date.now() + 5 * 60 * 1000
  });
  return { url, expiresIn: 300 };
}

module.exports = { trackRequest, getApprovedRequest, getRequisitionUrl };
