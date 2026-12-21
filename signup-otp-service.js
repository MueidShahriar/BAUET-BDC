const crypto = require('crypto');
const { getDatabase } = require('firebase-admin/database');
const { getAdminApp } = require('./blood-request-service');

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_WAIT_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function emailKey(email) {
  return crypto.createHash('sha256').update(email).digest('hex');
}

function validEmail(email) {
  return /^[a-z0-9._%+-]+@(gmail\.com|std\.bauet\.ac\.bd)$/i.test(email);
}

function registerSignupOtpRoutes(app) {
  app.post('/api/signup-otp/send', async (req, res) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      if (!validEmail(email)) throw httpError(400, 'Enter a valid Gmail or BAUET student email address.');
      const db = getDatabase(getAdminApp());
      const key = emailKey(email);
      const recordRef = db.ref(`signupOtp/${key}`);
      const previous = (await recordRef.get()).val();
      if (previous?.sentAt && Date.now() - previous.sentAt < RESEND_WAIT_MS) {
        throw httpError(429, 'Please wait before requesting another code.');
      }
      const privateKey = process.env.EMAILJS_PRIVATE_KEY;
      const emailJsConfig = {
        service_id: process.env.EMAILJS_SERVICE_ID || 'service_lxyr0nf',
        template_id: process.env.EMAILJS_TEMPLATE_ID || 'template_7xeh4za',
        user_id: process.env.EMAILJS_PUBLIC_KEY || 'NSV6rX89rpmmd_Rhq',
        accessToken: privateKey
      };
      const missingConfig = Object.entries(emailJsConfig).filter(([, value]) => !value).map(([key]) => key);
      if (missingConfig.length) {
        throw httpError(503, `EmailJS configuration is missing: ${missingConfig.join(', ')}. Add the EmailJS values to the server environment.`);
      }
      const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
      const salt = crypto.randomBytes(16).toString('hex');
      const digest = crypto.createHash('sha256').update(`${salt}:${otp}`).digest('hex');
      const sentAt = Date.now();
      const response = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...emailJsConfig,
          template_params: { to_email: email, otp }
        }),
        signal: AbortSignal.timeout(12000)
      });
      if (!response.ok) {
        const details = (await response.text()).replace(/\s+/g, ' ').trim().slice(0, 180);
        throw httpError(502, details
          ? `EmailJS rejected the request (${response.status}): ${details}`
          : `EmailJS rejected the request (${response.status}). Check the template settings.`);
      }
      await recordRef.set({ salt, digest, sentAt, expiresAt: sentAt + OTP_TTL_MS, attempts: 0 });
      res.json({ ok: true, expiresIn: OTP_TTL_MS / 1000 });
    } catch (error) {
      res.status(error.status || 503).json({ error: error.status ? error.message : 'Email verification is temporarily unavailable.' });
    }
  });

  app.post('/api/signup-otp/verify', async (req, res) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const otp = String(req.body?.otp || '').trim();
      if (!validEmail(email) || !/^\d{6}$/.test(otp)) throw httpError(400, 'Enter the six-digit code sent to your email.');
      const recordRef = getDatabase(getAdminApp()).ref(`signupOtp/${emailKey(email)}`);
      let result = 'invalid';
      await recordRef.transaction(record => {
        if (!record || record.expiresAt < Date.now() || record.attempts >= MAX_ATTEMPTS) {
          result = 'expired';
          return null;
        }
        const digest = crypto.createHash('sha256').update(`${record.salt}:${otp}`).digest('hex');
        const matches = crypto.timingSafeEqual(Buffer.from(digest, 'hex'), Buffer.from(record.digest, 'hex'));
        if (matches) {
          result = 'verified';
          return null;
        }
        result = 'invalid';
        return { ...record, attempts: record.attempts + 1 };
      });
      if (result !== 'verified') throw httpError(400, result === 'expired' ? 'The code expired. Request a new one.' : 'That code is incorrect.');
      res.json({ ok: true });
    } catch (error) {
      res.status(error.status || 503).json({ error: error.status ? error.message : 'Email verification is temporarily unavailable.' });
    }
  });
}

module.exports = { registerSignupOtpRoutes };
