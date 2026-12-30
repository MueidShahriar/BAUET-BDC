const crypto = require('node:crypto');
const { createHttpError } = require('../core/http-error');

const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_SUBMISSIONS = 5;
const LOOKUP_RATE_MAX = 20;
const rateBuckets = new Map();
const lookupRateBuckets = new Map();

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function clientIp(req) {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function enforceRateLimit(req) {
  const now = Date.now();
  const key = sha256(clientIp(req));
  const existing = rateBuckets.get(key);
  const bucket = !existing || now - existing.startedAt >= RATE_WINDOW_MS
    ? { startedAt: now, count: 0 }
    : existing;
  bucket.count += 1;
  rateBuckets.set(key, bucket);
  if (bucket.count > RATE_MAX_SUBMISSIONS) {
    throw createHttpError(429, 'Too many requests. Please wait before trying again.');
  }
  if (rateBuckets.size > 2000) {
    for (const [bucketKey, value] of rateBuckets) {
      if (now - value.startedAt >= RATE_WINDOW_MS) rateBuckets.delete(bucketKey);
    }
  }
}

function enforceLookupRateLimit(req) {
  const now = Date.now();
  const key = sha256(`lookup|${clientIp(req)}`);
  const existing = lookupRateBuckets.get(key);
  const bucket = !existing || now - existing.startedAt >= RATE_WINDOW_MS
    ? { startedAt: now, count: 0 }
    : existing;
  bucket.count += 1;
  lookupRateBuckets.set(key, bucket);
  if (bucket.count > LOOKUP_RATE_MAX) {
    throw createHttpError(429, 'Too many status checks. Please wait before trying again.');
  }
  if (lookupRateBuckets.size > 2000) {
    for (const [bucketKey, value] of lookupRateBuckets) {
      if (now - value.startedAt >= RATE_WINDOW_MS) lookupRateBuckets.delete(bucketKey);
    }
  }
}

async function enforceDistributedRateLimit(db, req, now) {
  const ipHash = sha256(`bauet-bdc-blood-request|${clientIp(req)}`);
  const result = await db.ref(`bloodRequestRateLimits/${ipHash}`).transaction(current => {
    const windowStartedAt = Number(current?.windowStartedAt || 0);
    if (!current || now - windowStartedAt >= RATE_WINDOW_MS) {
      return { windowStartedAt: now, count: 1, expiresAt: now + RATE_WINDOW_MS };
    }
    if (Number(current.count || 0) >= RATE_MAX_SUBMISSIONS) return;
    return { ...current, count: Number(current.count || 0) + 1 };
  }, undefined, false);
  if (!result.committed) throw createHttpError(429, 'Too many requests. Please wait before trying again.');
}

module.exports = { enforceRateLimit, sha256, enforceDistributedRateLimit, enforceLookupRateLimit };
