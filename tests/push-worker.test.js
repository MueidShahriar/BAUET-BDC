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

test('slow navigation serves public shells, refreshes them, and never stores private or query URLs', async () => {
    const events = {}, writes = [], timers = new Map();
    const self = {
        location: new URL('https://bdc.example/'),
        addEventListener: (type, callback) => { events[type] = callback; }
    };
    const caches = {
        match: async path => new Response(path === '/offline.html' ? 'emergency' : 'cached'),
        open: async () => ({
            match: async () => undefined, keys: async () => [],
            put: async (request, response) => writes.push([request.url, await response.text()])
        })
    };
    let reply;
    vm.runInNewContext(readFileSync('public/service-worker.js', 'utf8'), {
        self, URL, caches, fetch: () => new Promise(resolve => { reply = resolve; }),
        setTimeout: (fn, ms) => { timers.set(ms, fn); return ms; },
        clearTimeout: ms => timers.delete(ms)
    });
    const background = [];
    function visit(path, options = {}) {
        let result;
        events.fetch({
            request: { mode: 'navigate', url: new URL(path, self.location).href, method: 'GET', headers: new Headers(), ...options },
            waitUntil: work => background.push(work),
            respondWith: response => { result = response; }
        });
        return result;
    }
    assert.equal(visit('/api/public/donors'), undefined);
    assert.equal(visit('/pages/join.html', { method: 'POST' }), undefined);
    assert.equal(visit('/', { headers: new Headers({ Authorization: 'Bearer fixture' }) }), undefined);
    const home = visit('/');
    timers.get(3500)();
    assert.equal(await (await home).text(), 'cached');
    reply(new Response('updated'));
    await Promise.all(background);
    const privatePage = visit('/pages/profile.html');
    timers.get(3500)();
    await new Promise(resolve => setImmediate(resolve));
    reply(new Response('online profile'));
    assert.equal(await (await privatePage).text(), 'online profile');
    const tracking = visit('/pages/request-blood.html?id=private');
    reply(new Response('tracking'));
    assert.equal(await (await tracking).text(), 'tracking');
    const uncached = visit('/pages/about.html');
    reply(new Response('about', { headers: { 'Cache-Control': 'no-store' } }));
    await uncached;
    await Promise.all(background);
    assert.deepEqual(writes, [['https://bdc.example/', 'updated']]);
});
