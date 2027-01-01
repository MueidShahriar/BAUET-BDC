const crypto = require('node:crypto');
const { getDatabase } = require('firebase-admin/database');
const { getAdminApp } = require('../core/firebase');
const { normalizeId } = require('./donor-services');
const { searchPublicDonors } = require('./search');

const publicDonorFields = [
  'donorId', 'fullName', 'name', 'bloodGroup', 'blood', 'blood_group', 'location', 'area', 'address',
  'lastDonateDate', 'gender', 'isActive', 'availableForDonation', 'publicComment', 'profilePhoto', 'totalDonations',
  'lastActiveAt', 'lastLoginAt', 'updatedAt', 'createdAt', 'responseRate', 'response_rate',
  'responseTimeMinutes', 'avgResponseMinutes', 'responseSpeedMinutes', 'responseTimeHours', 'avgResponseHours'
];
const publicDonationFields = [
  'name', 'donorName', 'fullName', 'donorId', 'date', 'donationDate', 'bloodGroup', 'blood_group',
  'blood', 'location', 'department', 'dept', 'batch', 'batchNo', 'age', 'donorAge',
  'weight', 'gender', 'profilePhoto'
];

function pickPublicFields(source, fields) {
  const record = {};
  for (const field of fields) {
    if (['string', 'number', 'boolean'].includes(typeof source[field])) record[field] = source[field];
  }
  return record;
}

// The public chart needs a bucket, not a donor's exact age or birth date.
function getPublicAgeGroup(donor) {
  const group = String(donor.ageGroup || donor.AgeGroup || '').replace(/\s+/g, '');
  if (group.includes('18') && group.includes('25')) return '18-25';
  if (group.includes('26') && group.includes('35')) return '26-35';
  if (group.includes('36') && group.includes('45')) return '36-45';
  if (group.includes('46') || group.includes('50') || group.includes('+')) return '46+';

  let age = [donor.age, donor.Age, donor.donorAge].map(Number).find(value => Number.isFinite(value) && value > 0);
  if (age === undefined) {
    const birthDate = new Date(donor.dateOfBirth || donor.dob || donor.birthDate || '');
    const birthYear = Number(donor.birthYear || donor.birth_year);
    const yearsFromDate = Math.floor((Date.now() - birthDate.getTime()) / (365.25 * 86400000));
    age = yearsFromDate > 0 ? yearsFromDate :
      (birthYear > 1900 ? new Date().getFullYear() - birthYear : 0);
  }
  if (age < 18) return null;
  if (age <= 25) return '18-25';
  if (age <= 35) return '26-35';
  if (age <= 45) return '36-45';
  return '46+';
}

function servePublicRecords(databasePath, project, selectRecords = records => records) {
  let pending;
  let expiresAt = 0;
  return async (req, res) => {
    if (!pending || Date.now() >= expiresAt) {
      expiresAt = Infinity;
      pending = Promise.resolve().then(async () => {
        // The Vercel CommonJS runtime cannot require an ES module directly.
        const { normalizeDonorGender } = await import('../../public/assets/js/features/donors/donor-gender.mjs');
        const db = getDatabase(getAdminApp());
        const [snapshot, flags, history] = await Promise.all([
          db.ref(databasePath).get(),
          databasePath === 'donors' ? db.ref('admins').get() : null,
          databasePath === 'donors' ? db.ref('recentDonations').get() : null
        ]);
        const admins = flags?.val();
        // Match Member Management: recorded donations take precedence over a
        // legacy profile total. Count once per refresh, not once per donor.
        const counts = new Map();
        for (const entry of Object.values(history?.val() || {})) {
          const id = normalizeId(entry?.donorId);
          if (id) counts.set(id, (counts.get(id) || 0) + 1);
        }
        const records = Object.entries(snapshot.val() || {})
          .filter(([, record]) => record && typeof record === 'object' && !Array.isArray(record))
          .map(([key, record]) => {
            if (record.gender) record.gender = normalizeDonorGender(record.gender);
            return project(record, key, admins?.[key] === true, counts);
          });
        expiresAt = Date.now() + 15000;
        return records;
      }).catch(error => {
        expiresAt = 0;
        throw error;
      });
    }
    try {
      const records = await selectRecords(await pending, req);
      // Pages poll this every 30 seconds: let the browser revalidate (ETag -> 304) instead of re-downloading.
      res.setHeader('Cache-Control', 'no-cache');
      if (!Array.isArray(records)) return res.json(records);
      const requestedLimit = Number(req.query.limit);
      if (Number.isInteger(requestedLimit) && requestedLimit > 0) {
        const limit = Math.min(requestedLimit, 100);
        const offset = Math.max(0, Math.min(records.length, Number.parseInt(req.query.offset, 10) || 0));
        return res.json({ records: records.slice(offset, offset + limit), total: records.length, nextOffset: offset + limit < records.length ? offset + limit : null });
      }
      res.json(records);
    } catch (error) {
      console.error('Public data unavailable:', databasePath, error.name, error.code || '');
      res.status(503).json({ error: 'Could not load data right now.' });
    }
  };
}

const DONOR_KEY_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const PHOTO_DATA_URL = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/;

// Photos are sent as links, not inline base64: the donor list stays small (it is
// re-fetched every 30 seconds) and each photo is downloaded once, then cached.
function getPublicPhotoUrl(photo, key) {
  if (!DONOR_KEY_PATTERN.test(key) || !PHOTO_DATA_URL.test(String(photo || ''))) return photo;
  const version = crypto.createHash('sha1').update(photo).digest('hex').slice(0, 12);
  return `/api/public/donors/photos/${key}?v=${version}`;
}

function registerDirectoryRoutes(app) {
  app.get('/api/public/donors/photos/:key', async (req, res) => {
    const { key } = req.params;
    if (!DONOR_KEY_PATTERN.test(key)) {
      res.sendStatus(404);
      return;
    }
    try {
      const snapshot = await getDatabase(getAdminApp()).ref(`donors/${key}/profilePhoto`).get();
      const match = PHOTO_DATA_URL.exec(String(snapshot.val() || ''));
      if (!match) {
        res.sendStatus(404);
        return;
      }
      // The list links with ?v=<content hash>, so a changed photo gets a new URL.
      res.setHeader('Cache-Control', req.query.v ? 'public, max-age=31536000, immutable' : 'no-cache');
      res.type(`image/${match[1]}`).send(Buffer.from(match[2], 'base64'));
    } catch (error) {
      console.error('Donor photo unavailable:', error.name, error.code || '');
      res.sendStatus(503);
    }
  });

  // Both routes share one 15-second snapshot, including concurrent requests.
  const donorsHandler = servePublicRecords('donors', (donor, key, adminFlag, counts) => {
    const record = pickPublicFields(donor, publicDonorFields);
    const legacyTotal = Number(donor.totalDonations);
    record.donationCount = counts.get(normalizeId(donor.donorId || donor.rawDonorId)) ||
      (Number.isFinite(legacyTotal) && legacyTotal > 0 ? Math.floor(legacyTotal) : 0);
    // Both admin tiers use the same public mark. Never publish UIDs or the private roster.
    if (donor.role === 'admin' || adminFlag) record.isVerifiedAdmin = true;
    if (record.profilePhoto) record.profilePhoto = getPublicPhotoUrl(record.profilePhoto, key);
    // Public leaderboard scoring needs recency, not an exact last-seen time.
    const lastActive = new Date(record.lastActiveAt ?? '').getTime();
    if (Number.isFinite(lastActive)) {
      const dayMs = 24 * 60 * 60 * 1000;
      record.lastActiveAt = Math.floor(lastActive / dayMs) * dayMs;
    }
    const ageGroup = getPublicAgeGroup(donor);
    if (ageGroup) record.ageGroup = ageGroup;
    record.isPhoneHidden = donor.availableForDonation === false || Boolean(donor.isPhoneHidden) || record.gender === 'Female';
    if (!record.isPhoneHidden && donor.isActive !== false && donor.availableForDonation !== false) {
      Object.assign(record, pickPublicFields(donor, ['phone', 'contact']));
    }
    return record;
  }, (records, req) => req.path.endsWith('/search') ? searchPublicDonors(records, req.query) : req.query.activeOnly === 'true'
    ? records.filter(donor => donor.isActive !== false)
    : records);
  app.get('/api/public/donors', donorsHandler);
  app.get('/api/public/donors/search', donorsHandler);
  app.get('/api/public/recent-donations', servePublicRecords('recentDonations', donation =>
    pickPublicFields(donation, publicDonationFields)
  ));
}

module.exports = { registerDirectoryRoutes };
