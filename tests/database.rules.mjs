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
        database: { host: '127.0.0.1', port: 9100, rules: await readFile(process.env.BDC_RULES_FILE || 'firebase-rules/realtime-database.rules.json', 'utf8') }
    });
    await seed('/', {
        admins: { root: true }, donors: { alice: member }, stats: { donorIdCounter: 314 },
        donorAlerts: { alice: { one: { read: false } } }
    });
    guest = env.unauthenticatedContext().database();
    [alice, bob, admin] = ['alice', 'bob', 'root'].map(uid => env.authenticatedContext(uid).database());
});
after(async () => env?.cleanup());

test('Super Admin access: protect role and flag admins while preserving member edits', async () => {
    const db = uid => env.authenticatedContext(uid).database();
    const owner = db('owner'), manager = db('manager');
    await seed('superAdmins', { owner: true, coowner: true });
    for (const uid of ['owner', 'coowner', 'manager', 'peer']) await seed('donors/' + uid, { ...member, role: 'admin' });
    await seed('donors/legacy', member);
    await seed('admins/legacy', true);
    await assertSucceeds(manager.ref('superAdmins').once('value'));
    await assertFails(alice.ref('superAdmins').once('value'));
    for (const user of [guest, alice, admin, manager, owner]) {
        await assertFails(user.ref('superAdmins/manager').set(true));
        await assertFails(user.ref('superAdmins/owner').remove());
    }
    for (const user of [admin, manager]) {
        await assertSucceeds(user.ref('donors/alice/fullName').set('Updated'));
        for (const uid of ['peer', 'legacy', 'owner']) {
            await assertFails(user.ref('donors/' + uid).update({ fullName: 'Blocked' }));
            await assertFails(user.ref('donors/' + uid + '/role').set('member'));
            await assertFails(user.ref('donors/' + uid + '/isActive').set(false));
            await assertFails(user.ref('donors/' + uid).remove());
            await assertFails(user.ref('admins/' + uid).remove());
        }
        await assertFails(user.ref('donors').set({ peer: member }));
        await assertFails(user.ref().update({ 'admins/legacy': null, 'donors/legacy/role': 'member' }));
        await assertFails(user.ref('admins').set({ manager: true }));
    }
    await assertSucceeds(manager.ref('donors/manager/fullName').set('Self'));
    await assertSucceeds(owner.ref('donors/alice/fullName').set('Updated'));
    await assertSucceeds(owner.ref('donors/manager/fullName').set('Updated'));
    await assertSucceeds(db('coowner').ref('donors/legacy/fullName').set('Updated'));
    await assertFails(owner.ref('donors/coowner/role').set('member'));
    await assertFails(owner.ref('donors/manager').remove());
    await assertSucceeds(owner.ref().update({ 'donors/legacy/role': 'member', 'admins/legacy': null }));
    await assertSucceeds(manager.ref('donors/legacy/role').set('admin'));
    await assertFails(manager.ref('donors/legacy/fullName').set('Blocked'));
    await assertSucceeds(owner.ref('donors/legacy/role').set('member'));
});

test('public events and private records', async () => {
    await assertSucceeds(admin.ref('events/e1').set({ title: 'Event' }));
    await assertSucceeds(guest.ref('events').once('value'));
    await assertFails(guest.ref('events/e1').remove());
    for (const path of ['donors', 'bloodRequests', 'feedback', 'recentDonations']) {
        for (const user of [guest, alice]) await assertFails(user.ref(path).once('value'));
        await assertSucceeds(admin.ref(path).once('value'));
    }
    await assertFails(admin.ref('bloodRequests/r1').set({ status: 'Fulfilled' }));
    const receipt = { adminUid: 'root', donorUid: 'alice', donorId: 'BDC-314', at: Date.now(),
        date: '2025-10-01', bloodGroup: 'A+', location: 'Campus' };
    const path = 'recentDonations/d1/verification';
    await assertFails(alice.ref(path).set(receipt));
    await assertSucceeds(admin.ref(path).set(receipt));
    await assertFails(alice.ref(path).remove());
    await assertSucceeds(admin.ref(path).remove());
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
    for (const path of ['siteSettings', 'sitePerformance', 'siteErrors', 'siteErrorStates', 'adminRecycleBin', 'webPush', 'signupOtp', 'cleanupCursors', 'bloodRequestRateLimits', 'bloodRequestDedup']) {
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
    const { default: service } = await import('../server/core/firebase.js');
    const { default: express } = await import('express');
    const { once } = await import('node:events');
    const instance = initializeApp({projectId, databaseURL:'http://127.0.0.1:9100?ns=' + projectId});
    t.after(() => deleteApp(instance));
    // Only identity is stubbed. Both the Admin SDK and the signed-in member use the local emulator.
    t.mock.method(service, 'verifyAdmin', async () => ({uid:'root'}));
    const { registerSiteRoutes } = await import('../server/admin/site-settings.js');
    const { registerMonitorRoutes } = await import('../server/admin/error-monitor.js');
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

test('scheduled cleanup previews and prunes only stale data, preserving alert delivery guards', {timeout:20000}, async t => {
    const { initializeApp, deleteApp } = await import('firebase-admin/app');
    const { getDatabase } = await import('firebase-admin/database');
    const { default: express } = await import('express');
    const { once } = await import('node:events');
    const { registerCleanupRoute, cleanupDatabase } = await import('../server/maintenance/database-cleanup.js');
    const instance = initializeApp({ projectId, databaseURL: 'http://127.0.0.1:9100?ns=' + projectId });
    t.after(() => deleteApp(instance));
    const db = getDatabase(instance);
    const now = Date.now();
    const old = now - 100 * 86400000;
    const requestId = 'BAUET BDC-1234';
    const closed = { type: 'verifiedBloodRequest', requestId, read: true, status: 'Fulfilled', createdAt: old, updatedAt: old };
    const adminNotice = { type: 'bloodRequest', requestId, read: true, status: 'Pending', createdAt: old };
    const account = { type: 'login', read: true, createdAt: old };
    const expires = { stale: { expiresAt: old }, active: { expiresAt: now + 60000 } };
    const fixture = {
        signupOtp: expires, bloodRequestRateLimits: expires,
        bloodRequestDedup: { stale: { createdAt: old }, active: { createdAt: now } },
        bloodRequestIdempotency: {
            stale: { state: 'processing', createdAt: old }, active: { state: 'processing', createdAt: now },
            saved: { state: 'complete', requestId, createdAt: old }
        },
        bloodRequestTracking: { [requestId]: { requestId, status: 'Fulfilled', updatedAt: old } },
        adminNotifications: { stale: adminNotice, unread: { ...adminNotice, read: false }, unknown: { ...adminNotice, requestId: 'BAUET BDC-1235' } },
        donorNotifications: { alice: {
            stale: closed, open: { ...closed, status: 'Verified' }, recent: { ...closed, updatedAt: now },
            unread: { ...closed, read: false }, malformed: { ...closed, updatedAt: 0 }
        } },
        donors: { alice: { ...member, lastDonateDate: '2025-01-01' } },
        donorSecurity: { alice: { devices: { phone: { newDeviceSession: 4 } } } },
        donorAlerts: { alice: {
            'login-old-1': account, 'login-phone-4': account, unread: { ...account, read: false },
            'reminder-2024-01-01': { ...account, type: 'reminder', date: '2024-01-01' },
            'reminder-2025-05-01': { ...account, type: 'reminder', date: '2025-05-01' }
        } }
    };
    await seed('/', fixture);
    const app = express();
    registerCleanupRoute(app);
    const server = app.listen(0, '127.0.0.1');
    t.after(() => server.close());
    await once(server, 'listening');
    const original = process.env;
    process.env = { ...original, CRON_SECRET: 'local-test' };
    t.after(() => { process.env = original; });
    const url = 'http://127.0.0.1:' + server.address().port + '/api/maintenance/cleanup';
    const headers = { authorization: 'Bearer local-test' };
    assert.equal((await fetch(url)).status, 401);
    const preview = await (await fetch(url + '?dryRun=1', { headers })).json();
    assert.equal(preview.dryRun, true);
    assert.deepEqual(preview.counts, { signupOtp: 1, bloodRequestRateLimits: 1, bloodRequestDedup: 1,
        bloodRequestIdempotency: 1, adminNotifications: 1, donorNotifications: 1, donorAlerts: 2 });
    assert.deepEqual((await db.ref().get()).val(), fixture);
    const applied = await (await fetch(url, { headers })).json();
    assert.deepEqual(applied, { ...preview, dryRun: false });
    const expected = structuredClone(fixture);
    for (const root of ['signupOtp','bloodRequestRateLimits','bloodRequestDedup','bloodRequestIdempotency','adminNotifications']) {
        delete expected[root].stale;
    }
    delete expected.donorNotifications.alice.stale;
    delete expected.donorAlerts.alice['login-old-1'];
    delete expected.donorAlerts.alice['reminder-2024-01-01'];
    assert.deepEqual((await db.ref().get()).val(), expected);
    await assertFails(alice.ref('donorNotifications/alice/stale/read').set(true));
    await assertSucceeds(alice.ref('donorNotifications/alice/unread/read').set(true));
    await seed('bloodRequestIdempotency', Object.fromEntries(Array.from({ length: 101 }, (_, i) =>
        ['k' + String(i).padStart(3, '0'), { state: i === 100 ? 'processing' : 'complete', createdAt: old }])));
    assert.equal((await cleanupDatabase(db)).counts.bloodRequestIdempotency, 0);
    assert.equal((await cleanupDatabase(db)).counts.bloodRequestIdempotency, 1);
    assert.equal((await db.ref('cleanupCursors').get()).val(), null);
    assert.ok(Object.values((await cleanupDatabase(db)).counts).every(count => count === 0));

    // Simulate a resend after the expired OTP snapshot but before its delete.
    await seed('signupOtp/resent', { expiresAt: old });
    const renewed = { expiresAt: now + 120000, attempts: 0 };
    const racingDb = {
        ref(path) {
            const ref = db.ref(path);
            if (path !== 'signupOtp') return ref;
            return {
                orderByChild: field => ref.orderByChild(field),
                child: key => ({
                    async transaction(...args) {
                        await ref.child(key).set(renewed);
                        return ref.child(key).transaction(...args);
                    }
                })
            };
        }
    };
    assert.equal((await cleanupDatabase(racingDb, { now })).counts.signupOtp, 0);
    assert.deepEqual((await db.ref('signupOtp/resent').get()).val(), renewed);
});
