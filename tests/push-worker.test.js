const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

test('worker receives pushes without an open page; taps use fixed local destinations', async () => {
    const events = {}, notices = [], opened = [];
    const self = {
        registration: {
            showNotification: async (title, options) => notices.push({ title, ...options }),
            update: async () => {}
        },
        clients: { matchAll: async () => [], openWindow: async url => opened.push(url) },
        addEventListener: (type, callback) => { events[type] = callback; }
    };
    vm.runInNewContext(readFileSync('public/service-worker.js', 'utf8'), { self, URL });
    function dispatch(type, event) {
        let work;
        events[type]({ ...event, waitUntil: promise => { work = promise; } });
        return work;
    }
    const tag = 'a'.repeat(32);
    for (const type of ['release', 'login', 'request', 'reminder', 'invalid']) {
        await dispatch('push', { data: { json: () => ({ type, tag, url: 'https://example.org/', body: 'private' }) } });
    }
    assert.equal(notices.length, 4);
    for (const notice of notices) {
        assert.ok(!notice.body.includes('private'));
        await dispatch('notificationclick', { notification: { ...notice, close() {} } });
    }
    assert.deepEqual(opened, ['/', '/pages/profile.html', '/pages/profile.html', '/pages/profile.html']);
});
