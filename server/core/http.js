const express = require('express');
const compression = require('compression');
const path = require('path');
const crypto = require('crypto');
const cors = require('cors');
const { recordServerError } = require('../admin/error-monitor');
const { headers: [{ headers: securityHeaders }] } = require('../../vercel.json');

function configureHttp(app) {
  app.disable('x-powered-by');
  if (process.env.VERCEL === '1') app.set('trust proxy', 1);

  app.use((req, res, next) => {
    for (const { key, value } of securityHeaders) {
      const isLocalPolicy = key === 'Content-Security-Policy' && process.env.VERCEL !== '1';
      res.setHeader(key, isLocalPolicy ? `${value} http://localhost:3000` : value);
    }
    if (req.secure && process.env.VERCEL !== '1') res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    next();
  });

  // Allow the existing local Live Server preview to reach the Node API on another port.
  app.use(cors({
    origin: (origin, callback) => callback(null, process.env.VERCEL !== '1' &&
      /^http:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::\d+)?$/.test(origin || ''))
  }));
  app.use(['/api', '/chat'], (req, res, next) => {
    const requestId = crypto.randomUUID();
    const started = performance.now();
    res.setHeader('X-Request-ID', requestId);
    res.once('finish', () => {
      if (res.statusCode >= 500 && !res.locals.maintenance) recordServerError(req, res.statusCode);
      const durationMs = Math.round(performance.now() - started);
      const level = res.statusCode >= 500 ? 'error' : (res.statusCode >= 400 || durationMs > 2000 ? 'warn' : 'info');
      // Log route templates, never tokens, query strings, request bodies or personal data.
      console[level](JSON.stringify({ event: 'api_request', requestId, method: req.method, route: req.route?.path || 'unmatched', status: res.statusCode, durationMs }));
    });
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  const publicDirectory = path.join(__dirname, '../../public');

  // Never expose Firebase Admin service-account files, even if one is copied into public by mistake.
  app.use((req, res, next) => {
    let requestPath = req.path;
    try {
      requestPath = decodeURIComponent(requestPath);
    } catch (_error) {
      res.sendStatus(400);
      return;
    }
    if (/(?:firebase-adminsdk|service[-_ ]?account|credentials?|secret)[^/]*\.json$/i.test(requestPath)) {
      res.setHeader('Cache-Control', 'no-store');
      res.sendStatus(404);
      return;
    }
    next();
  });

  // Keep chatbot responses streaming; compress only the static files and public directory.
  app.use(compression({
    filter: (req, res) => (!/^\/(api|chat)(?:\/|$)/i.test(req.path) || req.path.startsWith('/api/public/')) &&
      compression.filter(req, res)
  }));
  app.use(express.static(publicDirectory, {
    dotfiles: 'deny',
    etag: true,
    lastModified: true,
    setHeaders(res, filePath) {
      const extension = path.extname(filePath).toLowerCase();
      const isDocument = extension === '.html';
      const isServiceWorker = path.basename(filePath) === 'service-worker.js';
      if (isDocument || isServiceWorker) {
        const isPrivatePage = /^(?:admin(?:-.*)?|profile|donor(?:-card)?|certificate|pdf)\.html$/i.test(path.basename(filePath));
        res.setHeader('Cache-Control', isPrivatePage ? 'no-store' : 'no-cache');
        return;
      }
      if (['.css', '.js'].includes(extension)) {
        res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
        return;
      }
      if (['.webp', '.png', '.jpg', '.jpeg', '.svg', '.woff', '.woff2'].includes(extension)) {
        res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
      }
    }
  }));

  const jsonBody = express.json({ limit: '64kb' });
  app.post('/api/blood-requests', express.json({ limit: '8mb', inflate: false }));
  app.post('/api/admin/committee', express.json({ limit: '1mb' }));
  app.use(['/api', '/chat'], jsonBody);
  app.use((error, _req, res, next) => {
    if (!error.type) return next(error);
    const status = error.status || 400;
    res.status(status).json({ error: status === 413 ? 'Request is too large.' : 'Invalid request body.' });
  });
}

module.exports = { configureHttp };
