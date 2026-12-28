import { before, after, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import assert from 'node:assert/strict';

const projectId = 'demo-bauet-bdc';
let env, guest, alice, bob, admin;
const member = { role: 'member', totalDonations: 0, donorId: 'BDC-314' };
const seed = (path, value) => env.withSecurityRulesDisabled(ctx => ctx.database().ref(path).set(value));

before(async () => {
    assert.equal(process.env.FIREBASE_DATABASE_EMULATOR_HOST, '127.0.0.1:9100', 'Use npm run test:rules with the local emulator');
    env = await initializeTestEnvironment({
        projectId,
        database: { host: '127.0.0.1', port: 9100, rules: await readFile('firebase-rules/realtime-database.rules.json', 'utf8') }
    });
    await seed('/', {
        admins: { root: true }, donors: { alice: member }, stats: { donorIdCounter: 314 },
        donorAlerts: { alice: { one: { read: false } } }
    });
    guest = env.unauthenticatedContext().database();
    [alice, bob, admin] = ['alice', 'bob', 'root'].map(uid => env.authenticatedContext(uid).database());
});
after(async () => env?.cleanup());

test('public events and private records', async () => {
    await assertSucceeds(admin.ref('events/e1').set({ title: 'Event' }));
    await assertSucceeds(guest.ref('events').once('value'));
    await assertFails(guest.ref('events/e1').remove());
    for (const path of ['donors', 'bloodRequests', 'feedback', 'recentDonations']) {
        for (const user of [guest, alice]) await assertFails(user.ref(path).once('value'));
        await assertSucceeds(admin.ref(path).once('value'));
    }
    await assertFails(admin.ref('bloodRequests/r1').set({ status: 'Fulfilled' }));
});

test('registration and profile changes preserve role, ID, status and donations', async () => {
    await assertFails(bob.ref('donors/bob').set({ ...member, role: 'admin' }));
    await assertSucceeds(bob.ref('stats/donorIdCounter').set(315));
    await assertSucceeds(bob.ref('donors/bob').set({ ...member, donorId: 'BDC-315' }));
    await assertFails(bob.ref('donors/alice').once('value'));
    await assertFails(bob.ref('donors/alice/fullName').set('Other'));
    await assertSucceeds(alice.ref('donors/alice').update({ fullName: 'Alice', availableForDonation: false }));
    for (const [key, value] of Object.entries({ role: 'admin', donorId: 'BDC-999', totalDonations: 4, isActive: true, availableForDonation: 'yes' })) {
        await assertFails(alice.ref('donors/alice/' + key).set(value));
    }
    await assertFails(alice.ref('admins/alice').set(true));
    await assertSucceeds(admin.ref('donors/alice/isActive').set(true));
});

test('only the alert owner can mark read; server data stays private even for admin clients', async () => {
    await assertFails(bob.ref('donorAlerts/alice').once('value'));
    await assertSucceeds(alice.ref('donorAlerts/alice/one/read').set(true));
    await assertFails(alice.ref('donorAlerts/alice/one/read').set(false));
    for (const path of ['siteSettings', 'sitePerformance', 'siteErrors', 'siteErrorStates', 'adminRecycleBin', 'webPush']) {
        for (const user of [guest, alice, admin]) {
            await assertFails(user.ref(path).once('value'));
            await assertFails(user.ref(path + '/test').set(true));
        }
    }
});

test('maintenance pauses member edits, signup and public feedback, not admin operations', async () => {
    const feedback = { name: 'Visitor', email: 'test@example.org', message: 'Fixture message', submittedAt: '2026-12-01' };
    await seed('siteSettings/maintenance', true);
    await assertFails(guest.ref('feedback/entry').set(feedback));
    await assertFails(alice.ref('donors/alice/fullName').set('Test'));
    await assertFails(env.authenticatedContext('new').database().ref('donors/new').set(member));
    await assertSucceeds(admin.ref('events/e1/title').set('Updated'));
    await seed('siteSettings/maintenance', false);
    await assertSucceeds(guest.ref('feedback/entry').set(feedback));
    await assertSucceeds(alice.ref('donors/alice/fullName').set('Test'));
});

test('admin API changes affect live emulator rules and performance aggregates', {timeout:15000}, async t => {
    const { initializeApp, deleteApp } = await import('firebase-admin/app');
    const { default: service } = await import('../blood-request-service.js');
    const { default: express } = await import('express');
    const { once } = await import('node:events');
    const instance = initializeApp({projectId, databaseURL:'http://127.0.0.1:9100?ns=' + projectId});
    t.after(() => deleteApp(instance));
    // Only identity is stubbed. Both the Admin SDK and the signed-in member use the local emulator.
    t.mock.method(service, 'verifyAdmin', async () => ({uid:'root'}));
    const { registerSiteRoutes } = await import('../site-settings.js');
    const { registerMonitorRoutes } = await import('../error-monitor.js');
    const app = express();
    app.use(express.json());
    registerSiteRoutes(app);
    registerMonitorRoutes(app);
    const server = app.listen(0, '127.0.0.1');
    t.after(() => server.close());
    await once(server, 'listening');
    const api = (path, method, body) => fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
        method, headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)
    });
    await seed('siteSettings', null);
    const initial = {revision:0,maintenance:true,announcement:false,en:'',bn:''};
    assert.equal((await api('admin/site-status','PUT',initial)).status,200);
    await assertFails(alice.ref('donors/alice/fullName').set('Blocked'));
    assert.equal((await api('admin/site-status','PUT',initial)).status,409);
    assert.equal((await api('admin/site-status','PUT',{...initial,revision:1,maintenance:false})).status,200);
    await assertSucceeds(alice.ref('donors/alice/fullName').set('Allowed'));
    const results = await Promise.all([100,200].map(load => api('performance','POST',{page:'home',load})));
    assert.deepEqual(results.map(response => response.status), [204,204]);
    const report = await (await api('admin/performance','GET')).json();
    assert.deepEqual(report.items,[{page:'home',views:2,load:150}]);
});
