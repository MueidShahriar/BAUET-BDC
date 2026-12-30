const { getDatabase } = require('firebase-admin/database');
const { getAdminApp } = require('./firebase');

function registerHealthRoute(app) {
  app.get('/api/health', async (req, res) => {
    if (req.query.deep !== 'true') return res.status(200).json({ status: 'ok' });
    // Optional dependency probe for an uptime monitor; no record values are returned.
    let timeout;
    try {
      await Promise.race([
        getDatabase(getAdminApp()).ref('committee/meta').get(),
        new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('Database probe timed out')), 4500); })
      ]);
      res.json({ status: 'ok', database: 'reachable' });
    } catch (error) {
      console.error('Health dependency probe failed:', error.code || error.name);
      res.status(503).json({ status: 'degraded', database: 'unavailable' });
    } finally { clearTimeout(timeout); }
  });
}

module.exports = { registerHealthRoute };
