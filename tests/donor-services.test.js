const { test, mock } = require('node:test');
const assert = require('node:assert/strict');
const webpush = require('web-push');
const { broadcastRelease, checkDeployment, pushBloodRequest } = require('../server/notifications/web-push-service');

const data = {
    donors: {
        member: { donorId: 'BDC-301', fullName: 'Test Donor', bloodGroup: 'A+', phone: '01234567890', totalDonations: 2, lastDonateDate: '2020-10-31', donationReminderEnabled: true },
        hidden: { donorId: 'BDC-302', fullName: 'Hidden Donor', phone: '01900000000', isPhoneHidden: true },
        paused: { donorId: 'BDC-303', fullName: 'Paused Donor', phone: '01800000000', availableForDonation: false },
        localized: { donorId: 'BDC-304', fullName: 'Localized Donor', gender: 'মহিলা', phone: '01700000000', contact: '01700000000', isPhoneHidden: false },
    },
    recentDonations: { a: { donorId: 301, date: '2020-10-31', location: 'Campus' }, b: { donorId: 'bdc 301', date: '2019-01-01' }, c: { donorId: 'BDC-302', date: '2021-01-01' } }
};
const read = path => path.split('/').reduce((node, key) => node?.[key], data) ?? null;
function write(path, value) {
    const keys = path.split('/');
    const last = keys.pop();
    const parent = keys.reduce((node, key) => node[key] ||= {}, data);
    parent[last] = value;
}
const snapshot = value => ({ val: () => structuredClone(value) });
const db = { ref(path) {
    return {
        get: async () => snapshot(read(path)),
        set: async value => write(path, value),
        remove: async () => {
            const fields = path.split('/');
            const key = fields.pop();
            delete read(fields.join('/'))[key];
        },
        transaction: async callback => {
            const next = callback(structuredClone(read(path)));
            if (next !== undefined) write(path, next);
            return { committed: next !== undefined, snapshot: snapshot(read(path)) };
        },
        orderByChild(child) { return { equalTo(value) { return { get: async () => snapshot(Object.fromEntries(Object.entries(read(path) || {}).filter(([, item]) => item[child] === value))) }; } }; }
    };
} };

mock.method(require('firebase-admin/database'), 'getDatabase', () => db);
mock.method(require('firebase-admin/auth'), 'getAuth', () => ({ verifyIdToken: async token => {
    if (!/^member-\d+$/.test(token)) throw Error('Unauthorized');
    return { uid: 'member', auth_time: Number(token.split('-')[1]) };
} }));
mock.method(require('../server/core/firebase'), 'getAdminApp', () => ({}));
const { nextReminderDate, normalizeId, todayInDhaka } = require('../server/donors/donor-services');
const app = require('../backend');

test('date arithmetic and legacy identifiers', () => {
    assert.equal(nextReminderDate('2024-10-31'), '2025-02-28');
    assert.equal(nextReminderDate('2023-10-31'), '2024-02-29');
    assert.equal(nextReminderDate('invalid'), null);
    assert.equal(todayInDhaka(new Date('2026-12-20T20:00:00Z')), '2026-12-21');
    assert.equal(normalizeId('bdc 0301'), 'BDC-301');
    assert.equal(normalizeId('invalid'), '');
});

test('only main deployments and their version commit can trigger release alerts', () => {
    const sha = 'a'.repeat(40);
    const claims = {
        repository: 'MueidShahriar/BAUET-BDC', ref: 'refs/heads/main', event_name: 'push', sha,
        workflow_ref: 'MueidShahriar/BAUET-BDC/.github/workflows/notify.yml@refs/heads/main'
    };
    const env = { VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_REF: 'main', VERCEL_GIT_COMMIT_SHA: sha };
    assert.equal(checkDeployment(claims, env), sha);
    assert.throws(() => checkDeployment({ ...claims, event_name: 'pull_request' }, env), { status: 403 });
    assert.throws(() => checkDeployment({ ...claims, workflow_ref: 'other' }, env), { status: 403 });
    assert.throws(() => checkDeployment(claims, { ...env, VERCEL_ENV: 'preview' }), { status: 409 });
    env.VERCEL_GIT_COMMIT_SHA = 'b'.repeat(40);
    assert.throws(() => checkDeployment(claims, env), { status: 409 });
    env.VERCEL_GIT_COMMIT_MESSAGE = 'Release v1.2.3 [skip ci]\n\nSource: ' + sha;
    assert.equal(checkDeployment(claims, env), sha);
});

test('private history, idempotent reminders, device alerts, document verification and public contact privacy', async t => {
    const deliveries = [];
    t.mock.method(webpush, 'sendNotification', async (subscription, payload, options) => {
        const request = webpush.generateRequestDetails(subscription, payload, options);
        assert.ok(request.body.length && !request.body.includes('donorAlerts'));
        deliveries.push({ ...JSON.parse(payload), ttl: options.TTL });
        if (subscription.endpoint.endsWith('expired')) throw Object.assign(Error(), { statusCode: 410 });
    });
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    async function call(path, token, body) {
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        if (body !== undefined) headers['Content-Type'] = 'application/json';
        const response = await fetch(origin + path, { method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body) });
        assert.ok(response.headers.get('x-request-id'));
        return { status: response.status, data: await response.json() };
    }
    try {
        assert.equal((await call('/api/health?deep=true')).data.database, 'reachable');
        assert.equal((await call('/api/donor/history')).status, 401);
        assert.equal((await call('/api/push/release', null, {})).status, 401);
        assert.equal((await call('/api/donor/push', null, {})).status, 401);
        const publicKey = (await call('/api/donor/push-key', 'member-1')).data;
        assert.deepEqual(Object.keys(publicKey), ['publicKey']);
        assert.equal(publicKey.publicKey, data.webPush.keys.publicKey);
        const subscription = {
            endpoint: 'https://fcm.googleapis.com/fcm/send/fixture',
            keys: { p256dh: webpush.generateVAPIDKeys().publicKey, auth: Buffer.alloc(16, 7).toString('base64url') }
        };
        assert.equal((await call('/api/donor/push', 'member-1', { subscription: { ...subscription, endpoint: 'https://example.org/invalid' } })).status, 400);
        for (let i = 0; i < 2; i++) assert.equal((await call('/api/donor/push', 'member-1', { subscription })).data.enabled, true);
        assert.equal(Object.keys(data.webPush.subscriptions.member).length, 1);
        const proof = { adminUid: 'reviewer', donorUid: 'member', donorId: 'BDC-301',
            date: '2020-10-31', bloodGroup: 'A+', location: 'Campus', at: Date.now() };
        Object.assign(data.recentDonations.a, { bloodGroup: 'A+', verification: proof });
        Object.assign(data.recentDonations.b, { bloodGroup: 'A+', location: 'Campus', verification: proof });
        const history = await call('/api/donor/history', 'member-1');
        assert.equal(history.status, 200);
        assert.equal(history.data.records.length, 2);
        assert.doesNotMatch(JSON.stringify(history.data), /reviewer|donorUid|adminUid|verification/);
        assert.doesNotMatch(JSON.stringify((await call('/api/public/recent-donations')).data), /reviewer|donorUid|adminUid|verification/);
        await call('/api/donor/reminder', 'member-1', {});
        await call('/api/donor/reminder', 'member-1', {});
        assert.equal(Object.keys(data.donorAlerts.member).length, 1);
        await call('/api/donor/session', 'member-1', { device: '11111111-1111-1111-1111-111111111111' });
        assert.equal(Object.keys(data.donorAlerts.member).length, 1);
        await call('/api/donor/session', 'member-2', { device: '22222222-2222-2222-2222-222222222222' });
        await call('/api/donor/session', 'member-2', { device: '22222222-2222-2222-2222-222222222222' });
        assert.equal(Object.values(data.donorAlerts.member).filter(alert => alert.type === 'login').length, 1);
        assert.deepEqual(deliveries.map(item => item.type), ['reminder', 'login']);
        await pushBloodRequest(db, [['member']], 'fixture', Date.now() + 120000);
        await pushBloodRequest(db, [['member']], 'past', Date.now() - 60000);
        assert.equal(deliveries.length, 3);
        assert.ok(deliveries[2].type === 'request' && deliveries[2].ttl > 0 && deliveries[2].ttl <= 120);
        assert.ok(deliveries[0].ttl === 259200);
        await call('/api/donor/push', 'member-1', { subscription: { ...subscription, endpoint: subscription.endpoint + '-expired' } });
        const sha = 'c'.repeat(40);
        assert.deepEqual(await broadcastRelease(db, sha), { sent: 1, expired: 1, failed: 0 });
        assert.deepEqual(await broadcastRelease(db, sha), { duplicate: true });
        assert.equal(Object.keys(data.webPush.subscriptions.member).length, 1);
        assert.deepEqual(deliveries.slice(3).map(item => item.type), ['release', 'release']);
        assert.equal((await call('/api/donor/push', 'member-1', { subscription, remove: true })).data.enabled, false);
        assert.deepEqual(data.webPush.subscriptions.member, {});
        data.donors.member.totalDonations = 40; // Two recorded donations, not forty.
        const issued = await call('/api/donor/documents', 'member-2', { type: 'certificate' });
        assert.equal(issued.status, 200);
        const repeated = await call('/api/donor/documents', 'member-2', { type: 'certificate' });
        assert.equal(issued.data.id, repeated.data.id);
        const verified = await call(`/api/verify-document/${issued.data.id}`);
        assert.equal(verified.status, 200);
        assert.equal(verified.data.name, 'Test Donor');
        assert.equal(verified.data.total, 2);
        assert.equal(verified.data.uid, undefined);
        assert.equal(verified.data.phone, undefined);
        data.donors.member.isActive = false;
        assert.equal((await call(`/api/verify-document/${issued.data.id}`)).status, 404);
        data.donors.member.isVerifiedAdmin = true; // User-written marks must be ignored.
        data.donors.hidden.role = 'admin';
        data.donors.paused.role = 'admin';
        data.superAdmins = { paused: true };
        data.admins = { localized: true };
        data.donors.member.totalDonations = 40;
        data.donors.member.donationCount = 50; // Ignore donor-written badge counts.
        data.donors.hidden.totalDonations = 3; // One recorded donation, not three.
        const directory = (await call('/api/public/donors')).data;
        assert.equal(directory[0].donationCount, 2);
        assert.equal(directory[1].donationCount, 1);
        assert.equal(directory[2].donationCount, 0);
        assert.deepEqual(directory.map(donor => donor.isVerifiedAdmin === true), [false, true, true, true]);
        assert.ok(directory.every(record => !('uid' in record || 'role' in record || 'superAdmin' in record)));
        const page = await call('/api/public/donors?limit=2&offset=1');
        assert.equal(page.status, 200);
        assert.equal(page.data.total, 4);
        assert.equal(page.data.records.length, 2);
        assert.equal(page.data.nextOffset, 3);
        assert.ok(page.data.records.every(record => !record.phone));
        const next = await call(`/api/public/donors?limit=2&offset=${page.data.nextOffset}`);
        assert.equal(next.data.nextOffset, null);
        const [localized] = next.data.records;
        assert.equal(localized.gender, 'Female');
        assert.equal(localized.isPhoneHidden, true);
        assert.equal(localized.phone, undefined);
        assert.equal(localized.contact, undefined);
        const searched = await call('/api/public/donors/search?limit=2&sort=donations');
        assert.equal(searched.status, 200);
        assert.equal(searched.data.total, 4);
        assert.equal(searched.data.records.length, 2);
        assert.equal(searched.data.records[0].donationCount, 1);
        assert.equal(searched.data.records[0].isVerifiedAdmin, true);
        assert.ok(searched.data.records.every(record => !record.phone && !record.uid && !record.role));
        // A private phone must not leak even through the result count.
        for (const hiddenPhone of ['01900000000', '01800000000', '01700000000', '01234567890']) {
            assert.equal((await call(`/api/public/donors/search?phone=${hiddenPhone}`)).data.total, 0);
        }
        assert.equal((await call('/api/donor/reminders/run')).status, 401);
    } finally { await new Promise(resolve => server.close(resolve)); }
});
