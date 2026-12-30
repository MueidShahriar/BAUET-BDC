const { submitRequest } = require('./submission');
const { expireRequests, updateStatus } = require('./status');
const { trackRequest, getApprovedRequest, getRequisitionUrl } = require('./lookup');

function asyncRoute(handler) {
  return async (req, res) => {
    try {
      const result = await handler(req, res);
      if (!res.headersSent) res.status(200).json(result);
    } catch (error) {
      const status = Number(error.status) || 500;
      if (status >= 500) console.error('Blood request API failed:', error);
      if (!res.headersSent) res.status(status).json({
        error: status === 503
          ? error.message
          : (status >= 500 ? 'The blood request service is temporarily unavailable.' : error.message),
        code: error.code || ''
      });
    }
  };
}

function registerBloodRequestRoutes(app) {
  app.get('/api/blood-requests/config', (_req, res) => {
    res.status(200).json({
      appCheckSiteKey: process.env.FIREBASE_APP_CHECK_SITE_KEY || '',
      appCheckEnforced: process.env.FIREBASE_APP_CHECK_ENFORCED === 'true'
    });
  });
  app.post('/api/blood-requests', asyncRoute(submitRequest));
  app.post('/api/blood-requests/expire', asyncRoute(expireRequests));
  app.get('/api/blood-requests/:requestId/track', asyncRoute(trackRequest));
  app.get('/api/blood-requests/:requestId/approved', asyncRoute(getApprovedRequest));
  app.post('/api/blood-requests/:requestId/status', asyncRoute(updateStatus));
  app.get('/api/blood-requests/:requestId/requisition', asyncRoute(getRequisitionUrl));
}

module.exports = { registerBloodRequestRoutes };
