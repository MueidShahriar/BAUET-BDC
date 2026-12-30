const express = require('express');
const { configureHttp } = require('./core/http');
const { registerHealthRoute } = require('./core/health');
const { registerDirectoryRoutes } = require('./donors/public-directory');
const { handleChat } = require('./community/assistant');
const { registerBloodRequestRoutes } = require('./requests/routes');
const { registerSiteRoutes } = require('./admin/site-settings');
const { registerMonitorRoutes } = require('./admin/error-monitor');
const { registerRecycleBinRoutes } = require('./admin/recycle-bin-service');
const { registerCommunityChatRoutes } = require('./community/community-chat-service');
const { registerDonorRoutes } = require('./donors/donor-services');
const { registerCommitteeRoutes } = require('./community/committee-service');
const { registerSignupOtpRoutes } = require('./auth/signup-otp-service');
const { registerCleanupRoute } = require('./maintenance/database-cleanup');

const app = express();
configureHttp(app);

registerSiteRoutes(app);
registerBloodRequestRoutes(app);
registerRecycleBinRoutes(app);
registerMonitorRoutes(app);
registerCommunityChatRoutes(app);
registerCommitteeRoutes(app);
registerDonorRoutes(app);
registerSignupOtpRoutes(app);
registerCleanupRoute(app);
registerHealthRoute(app);
registerDirectoryRoutes(app);
app.post(['/chat', '/api/chat'], handleChat);

// Export the Express app for the Vercel function and local integration tests.
module.exports = app;

module.exports.handleChat = handleChat;
