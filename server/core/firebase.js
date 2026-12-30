const { createHttpError } = require('./http-error');

const fs = require('node:fs');
const {
  getApps,
  initializeApp,
  applicationDefault,
  cert
} = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getDatabase } = require('firebase-admin/database');
const { getAppCheck } = require('firebase-admin/app-check');

const FIREBASE_DEFAULTS = Object.freeze({
  databaseURL: 'https://blood-donation-community-a1eb2-default-rtdb.firebaseio.com',
  storageBucket: 'blood-donation-community-a1eb2.appspot.com'
});
function parseServiceAccount() {
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    const parsed = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    if (parsed.private_key) parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
    return parsed;
  }
  if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
    return {
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n')
    };
  }
  return null;
}

function getAdminApp() {
  if (getApps().length) return getApps()[0];
  const serviceAccount = parseServiceAccount();
  const supportsApplicationDefault = Boolean(
    process.env.GOOGLE_APPLICATION_CREDENTIALS
    || process.env.K_SERVICE
    || process.env.FUNCTION_TARGET
    || process.env.FIREBASE_CONFIG
  );
  if (!serviceAccount && !supportsApplicationDefault) {
    throw createHttpError(503, 'Firebase Admin is not configured on the server. Add the Firebase service account environment variables.');
  }
  // The SDK resolves file credentials lazily. A missing file otherwise leaves
  // database reads retrying indefinitely, even after the HTTP client times out.
  const credentialPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!serviceAccount && credentialPath) {
    try {
      fs.accessSync(credentialPath, fs.constants.R_OK);
      if (!fs.statSync(credentialPath).isFile()) throw new Error('Not a file');
    } catch {
      throw createHttpError(503, 'Firebase Admin credentials are unavailable. Check GOOGLE_APPLICATION_CREDENTIALS on the server.', 'firebase/credentials-unavailable');
    }
  }
  return initializeApp({
    credential: serviceAccount ? cert(serviceAccount) : applicationDefault(),
    databaseURL: process.env.FIREBASE_DATABASE_URL || FIREBASE_DEFAULTS.databaseURL,
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET || FIREBASE_DEFAULTS.storageBucket
  });
}

async function verifyAppCheck(req) {
  if (process.env.FIREBASE_APP_CHECK_ENFORCED !== 'true') return;
  const token = req.headers['x-firebase-appcheck'];
  if (!token) throw createHttpError(401, 'App verification failed. Please refresh and try again.');
  try {
    await getAppCheck(getAdminApp()).verifyToken(token);
  } catch (_) {
    throw createHttpError(401, 'App verification failed. Please refresh and try again.');
  }
}

async function isAdministrator(db, uid) {
  const [adminSnapshot, donorSnapshot] = await Promise.all([
    db.ref(`admins/${uid}`).get(),
    db.ref(`donors/${uid}/role`).get()
  ]);
  return adminSnapshot.val() === true || donorSnapshot.val() === 'admin';
}

async function verifyAdmin(req) {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) throw createHttpError(401, 'Admin sign-in is required.');
  let decoded;
  try {
    decoded = await getAuth(getAdminApp()).verifyIdToken(authHeader.slice(7));
  } catch (_) {
    throw createHttpError(401, 'Your admin session is invalid or expired.');
  }
  const db = getDatabase(getAdminApp());
  if (!(await isAdministrator(db, decoded.uid))) {
    throw createHttpError(403, 'Administrator permission is required.');
  }
  return decoded;
}

module.exports = { getAdminApp, verifyAppCheck, getDatabase, verifyAdmin, isAdministrator };
