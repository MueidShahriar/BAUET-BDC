const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { getAdminApp } = require('../blood-request-service');

test('the server starts when CommonJS cannot require ES modules', () => {
    execFileSync(process.execPath, ['--no-experimental-require-module', '-e', "require('./index.js')"]);
});

test('a missing Firebase credential file fails before database reads can start', t => {
    const original = process.env;
    t.after(() => { process.env = original; });
    process.env = { GOOGLE_APPLICATION_CREDENTIALS: __filename + '.missing' };
    assert.throws(getAdminApp, { status: 503, code: 'firebase/credentials-unavailable' });
});
