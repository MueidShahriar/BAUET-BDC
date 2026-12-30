require('dotenv').config();
const app = require('./server/app');

if (require.main === module) {
  const isEditorPreview = process.argv.includes('--editor-preview');
  const port = isEditorPreview ? 3010 : process.env.PORT || 3000;
  const host = isEditorPreview ? '127.0.0.1' : undefined;
  app.listen(port, host, () => {
    console.log(`Server running on ${host ? `${host}:` : 'port '}${port}`);
  });
}

module.exports = app;
