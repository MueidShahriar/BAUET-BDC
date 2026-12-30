const { test, mock } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');
const service = require('../server/core/firebase');

test('duplicate review normalizes Bangladesh phone formats, names, email and IDs without matching empty fields', async () => {
    const { findDuplicateDonors } = await import('../public/assets/js/features/donors/duplicate-donors.mjs');
    const donors = [
        { id: 'a', phone: '+880 1712-345678', fullName: 'A Donor', dateOfBirth: '2000-04-02', donorId: 'BDC-334' },
        { id: 'b', contact: '০১৭১২৩৪৫৬৭৮', email: 'Test@Example.ORG' },
        { id: 'c', phone: '01834567890', email: ' test@example.org ', donorId: 'bdc 0334' },
        { id: 'd', fullName: ' A  donor ', dob: '2000-04-02' },
        { id: 'e', fullName: 'A Donor', phone: '000', email: '-' },
        { id: 'f', phone: '000', email: '-' }
    ];
    const matches = findDuplicateDonors(donors);
    assert.equal(matches.size, 4);
    assert.deepEqual(matches.get('a').map(group => group.reason).sort(), ['donorId', 'identity', 'phone']);
    assert.deepEqual(matches.get('b').map(group => group.reason).sort(), ['email', 'phone']);
    assert.equal(findDuplicateDonors([donors[1]]).size, 0);
    assert.equal(donors[0].phone, '+880 1712-345678');
});

const data = { donors: { root: { role: 'admin' }, alice: { fullName: 'Alice', donorId: 'BDC-302', email: 'private@example.org' } },
    admins: { root: true }, events: { e: { title: 'Blood drive' } }, feedback: { f: { name: 'Visitor', message: 'Private feedback' } },
    recentDonations: { d: { donorName: 'A donor', date: '2025-01-01' } },
    executiveCommittee: { members: { m: { name: 'Officer', positionId: 'p' } }, positions: { p: { title: 'Secretary' } }, photos: { m: 'private photo' } }
};
const read = path => structuredClone(path.split('/').reduce((object, key) => object?.[key], data) ?? null);
function write(path, value) {
    const fields = path.split('/');
    const key = fields.pop();
    const parent = fields.reduce((object, child) => object[child] ||= {}, data);
    const step = value?.['.sv']?.increment;
    if (step) parent[key] = (Number(parent[key]) || 0) + step;
    else if (value === null) delete parent[key];
    else parent[key] = structuredClone(value);
}
let counter = 0;
let failNextWrite = false;
let failNextLockRelease = false;
const snapshot = value => ({ val: () => value });
const db = { ref(path) {
    return {
        get: async () => snapshot(read(path)),
        push: () => ({ key: 'k' + (++counter) }),
        transaction: async fn => {
            const next = fn(read(path));
            if (path.startsWith('adminRecycleBin/locks/') && next === null && failNextLockRelease) {
                failNextLockRelease = false;
                throw Error('Offline');
            }
            if (next !== undefined) write(path, next);
            return { committed: next !== undefined };
        },
        update: async changes => {
            if (failNextWrite) { failNextWrite = false; throw Error('Offline'); }
            for (const [field, value] of Object.entries(changes)) write(field, value);
        },
        orderByChild: key => ({ equalTo: match => ({ get: async () => snapshot(
            Object.fromEntries(Object.entries(read(path) || {}).filter(([, item]) => item[key] === match))
        ) }) })
    };
} };
const deletedFiles = [];
mock.method(require('firebase-admin/database'), 'getDatabase', () => db);
mock.method(require('firebase-admin/storage'), 'getStorage', () => ({
    bucket: () => ({ file: path => ({ delete: async () => deletedFiles.push(path) }) })
}));
mock.method(service, 'getAdminApp', () => ({}));
mock.method(service, 'verifyAdmin', async req => {
    if (req.headers.authorization !== 'Bearer root') throw Object.assign(Error('Not authorized'), { status: 403 });
    return { uid: 'root' };
});

test('admin-only archive and recovery: authorization, safe failures, conflicts and linked data', async t => {
    const app = express();
    app.use(express.json());
    require('../server/admin/recycle-bin-service').registerRecycleBinRoutes(app);
    const server = app.listen(0, '127.0.0.1');
    t.after(() => server.close());
    await once(server, 'listening');
    const api = async (method, path = '', body, status = 200, token = 'root') => {
        const url = path.startsWith('/api/') ? path : '/api/admin/recycle-bin' + path;
        const res = await fetch('http://127.0.0.1:' + server.address().port + url, {
            method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
            body: body ? JSON.stringify(body) : undefined
        });
        const json = await res.json();
        assert.equal(res.status, status, JSON.stringify(json));
        assert.match(res.headers.get('cache-control'), /no-store/);
        return json;
    };
    const move = (type, id, status) => api('POST', '', { type, id }, status);
    const restore = (entry, status) => api('POST', '/' + entry.entryId + '/restore', null, status);
    const purge = entry => api('DELETE', '/' + entry.entryId);
    await api('GET', '', null, 403, 'member');
    await api('POST', '', { type: 'members', id: 'alice' }, 403, 'member');
    await move('admins', 'root', 400);
    await move('members', 'alice/email', 400);
    await move('members', 'root', 409);
    await move('events', 'missing', 404);
    failNextWrite = true;
    await move('events', 'e', 500);
    assert.equal(read('events/e/title'), 'Blood drive');
    assert.deepEqual((await api('GET')).items, []);
    for (const [type, id, path] of [['members', 'alice', 'donors/alice'], ['events', 'e', 'events/e'],
        ['donations', 'd', 'recentDonations/d'], ['feedback', 'f', 'feedback/f']]) {
        const before = read(path);
        if (type === 'members') failNextLockRelease = true;
        const entry = await move(type, id);
        assert.equal(read(path), null);
        const { items } = await api('GET');
        assert.equal(items.length, 1);
        assert.deepEqual(Object.keys(items[0]).sort(), ['deletedAt', 'entryId', 'label', 'type']);
        write(path, { name: 'New data' });
        await restore(entry, 409);
        assert.equal(read(path).name, 'New data');
        write(path, null);
        if (type === 'members') failNextLockRelease = true;
        await restore(entry);
        assert.deepEqual(read(path), before);
        if (type === 'members') {
            const archivedAgain = await move(type, id);
            assert.equal(read(path), null);
            await restore(archivedAgain);
            assert.deepEqual(read(path), before);
        }
        await restore(entry, 404);
    }
    await move('committeePositions', 'p', 409);
    const member = await move('committeeMembers', 'm');
    assert.equal(read('executiveCommittee/photos/m'), null);
    const position = await move('committeePositions', 'p');
    await restore(member, 409);
    await restore(position);
    await restore(member);
    assert.equal(read('executiveCommittee/photos/m'), 'private photo');
    const id = 'BAUET BDC-4132';
    const storagePath = 'blood-requests/' + id + '/requisition/test.png';
    const request = { requestId: id, status: 'Pending', donorNotificationRefs: { alice: 'n' }, requisitionSlip: { storagePath } };
    write('bloodRequestLookup/' + id, 'q');
    write('bloodRequests/q', request);
    const paths = ['bloodRequestTracking/' + id, 'donorNotifications/alice/n', 'adminNotifications/a', 'bloodRequestIdempotency/key'];
    for (const path of paths) write(path, { requestId: id });
    const endpoint = '/api/blood-requests/' + encodeURIComponent(id);
    await api('DELETE', endpoint, null, 409);
    write('bloodRequests/q/status', 'Fulfilled');
    const archived = await api('DELETE', endpoint);
    for (const path of paths) assert.equal(read(path), null);
    assert.equal(read('bloodRequestLookup/' + id), 'q');
    assert.equal(read('bloodRequests/q'), null);
    assert.deepEqual(deletedFiles, []);
    await restore(archived);
    for (const path of paths) assert.equal(read(path).requestId, id);
    assert.equal(read('bloodRequests/q/status'), 'Fulfilled');
    const final = await api('DELETE', endpoint);
    await purge(final);
    assert.equal(read('bloodRequestLookup/' + id), null);
    assert.deepEqual(deletedFiles, [storagePath]);
    await restore(final, 404);
    assert.deepEqual((await api('GET')).items, []);
});

test('archiving and restoring a donation keeps the donor profile in step', async t => {
    const api = await testApi(t, require('../server/admin/recycle-bin-service').registerRecycleBinRoutes);
    const move = id => api('admin/recycle-bin', { method:'POST', body:{ type:'donations', id }, admin:true });
    const restore = entry => api('admin/recycle-bin/' + entry.entryId + '/restore', { method:'POST', admin:true });
    const info = date => ({ date, donorId:'BDC-350', location:'Campus', bloodGroup:'A+', department:'CSE', batch:'10', age:'22', weight:'60' });
    const donation = date => ({ ...info(date), name:'Bob' });
    write('recentDonations', { one: donation('2026-01-05'), two: { ...donation('2026-09-01'), donorId:'350' }, other: { ...donation('2026-12-01'), donorId:'BDC-351' } });
    const bob = { fullName:'Bob', donorId:'BDC-350', totalDonations:2, lastDonateDate:'2026-09-01', lastDonationInfo:info('2026-09-01') };
    write('donors/bob', bob);
    const newest = await move('two');
    assert.deepEqual(read('donors/bob'), { ...bob, totalDonations:1, lastDonateDate:'2026-01-05', lastDonationInfo:info('2026-01-05') });
    const last = await move('one');
    assert.equal(read('donors/bob/totalDonations'), 0);
    assert.equal(read('donors/bob/lastDonateDate'), '');
    assert.equal(read('donors/bob/lastDonationInfo'), null);
    await restore(newest);
    await restore(last);
    assert.deepEqual(read('donors/bob'), bob, 'An older restored donation must not move the date back');

    // A later date set on the profile is kept, and a failed save changes nothing.
    write('donors/bob/lastDonateDate', '2026-11-01');
    const later = await move('two');
    assert.equal(read('donors/bob/lastDonateDate'), '2026-11-01');
    await restore(later);
    failNextWrite = true;
    await api('admin/recycle-bin', { method:'POST', body:{ type:'donations', id:'two' }, admin:true, status:500 });
    assert.equal(read('donors/bob/totalDonations'), 2);
    assert.ok(read('recentDonations/two'));

    // Items archived before this correction existed were never subtracted.
    const old = await move('one');
    write('adminRecycleBin/records/' + old.entryId + '/totalReduced', null);
    await restore(old);
    assert.equal(read('donors/bob/totalDonations'), 1);

    // Two members sharing an ID: change neither.
    write('donors/twin', { ...bob, totalDonations:5 });
    await restore(await move('two'));
    await move('two');
    assert.equal(read('donors/twin/totalDonations'), 5);
    assert.equal(read('donors/bob/totalDonations'), 1);
});

test('error dashboard groups browser and HTTP failures, disallows personal data and requires admin access', async t => {
    const { registerMonitorRoutes, recordServerError } = require('../server/admin/error-monitor');
    const app = express();
    app.use(express.json());
    registerMonitorRoutes(app);
    const server = app.listen(0, '127.0.0.1');
    t.after(() => server.close());
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;
    const report = body => fetch(base + '/api/diagnostics', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    const payload = { kind: 'TypeError', page: 'home', line: 17 };
    assert.equal((await report({ ...payload, message: 'personal text' })).status, 400);
    assert.equal((await report({ ...payload, page: 'profile?contact=personal' })).status, 400);
    assert.equal((await report(payload)).status, 204);
    assert.equal((await report(payload)).status, 204);
    const req = { route: { path: '/api/donors/:id' }, originalUrl: '/api/donors/personal?private' };
    await recordServerError(req, 503);
    await recordServerError(req, 200);
    await recordServerError({ originalUrl: '/api/diagnostics' }, 503);
    const page = base + '/api/admin/errors';
    assert.equal((await fetch(page)).status, 403);
    const res = await fetch(page, { headers: { Authorization: 'Bearer root' } });
    assert.equal(res.status, 200);
    const { items } = await res.json();
    assert.equal(items.length, 2);
    assert.equal(items.find(row => row.source === 'browser').count, 2);
    assert.equal(items.find(row => row.source === 'api').page, req.route.path);
    assert.doesNotMatch(JSON.stringify(items), /personal|private/);
    for (let n = 0; n < 10; n++) assert.equal((await report(payload)).status, 204);
    assert.equal((await report(payload)).status, 429);
});

async function testApi(t, setup) {
    const app = express();
    app.use(express.json());
    setup(app);
    const server = app.listen(0, '127.0.0.1');
    t.after(() => server.close());
    await once(server, 'listening');
    return async (path, {method = 'GET', body, admin = false, status = 200} = {}) => {
        const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
            method, headers: { 'Content-Type': 'application/json', ...(admin ? { Authorization: 'Bearer root' } : {}) },
            body: body ? JSON.stringify(body) : undefined
        });
        assert.equal(response.status, status, path);
        return response.headers.get('content-type')?.includes('application/json') ? response.json() : null;
    };
}

test('performance reports accept bounded metrics only and aggregate by page over seven days', async t => {
    const api = await testApi(t, require('../server/admin/error-monitor').registerMonitorRoutes);
    const sample = { page: 'home', ttfb: 20, load: 120, fcp: 90 };
    for (const invalid of [{url:'?private'}, {page:'profile/user'}, {load:120001}, {fcp:-1}, {ttfb:'1'}]) {
        await api('performance', {method:'POST', body:{...sample,...invalid}, status:400});
    }
    for (const body of [sample, {page:'home',ttfb:60,load:240}]) {
        await api('performance', {method:'POST',body,status:204});
    }
    write('sitePerformance/old', {day:0,page:'home',views:100});
    await api('admin/performance', {status:403});
    const report = await api('admin/performance', {admin:true});
    assert.deepEqual(report.items, [{page:'home',views:2,ttfb:40,load:180,fcp:90}]);
});

test('triage requires an admin; new occurrences reopen resolved errors but keep ignored groups muted', async t => {
    const api = await testApi(t, require('../server/admin/error-monitor').registerMonitorRoutes);
    const item = async () => (await api('admin/errors', {admin:true})).items.find(row => row.page === 'join');
    const incident = { source:'browser',page:'join',kind:'Startup',day:Math.floor(Date.now()/86400000),count:1,lastSeen:101 };
    write('siteErrors/join', incident);
    const {id} = await item();
    const change = (status, lastSeen, code = 200, admin = true) => api('admin/errors/' + id, {
        method:'PUT',body:{status,lastSeen},status:code,admin
    });
    await change('resolved',101,403,false);
    await change('bogus',101,400);
    await change('ignored',99,409);
    await change('resolved',101);
    assert.equal((await item()).status,'resolved');
    write('siteErrors/join',{...incident,lastSeen:102});
    assert.equal((await item()).status,'open');
    await change('ignored',102);
    write('siteErrors/join',{...incident,lastSeen:103});
    assert.equal((await item()).status,'ignored');
    await change('open',103);
    assert.equal((await item()).status,'open');
});

test('maintenance, private drafts, admin recovery and stale site settings', async t => {
    const api = await testApi(t, app => {
        require('../server/admin/site-settings').registerSiteRoutes(app);
        app.post('/api/blood-requests', (_req, res) => res.json({ok:true}));
        app.get('/api/public/donors', (_req, res) => res.json([]));
        app.get('/api/blood-requests/:id/track', (_req, res) => res.json({ok:true}));
    });
    const settings = {maintenance:true,announcement:false,en:'Private draft',bn:'',revision:0};
    const save = (values,status=200,admin=true) => api('admin/site-status',{method:'PUT',body:values,status,admin});
    await api('admin/site-status',{status:403});
    await save(settings,403,false);
    await save({...settings,announcement:true,en:' '},400);
    await save({...settings,bn:'a'.repeat(281)},400);
    await save(settings);
    await save(settings,409);
    assert.equal((await api('site-status')).en,'');
    assert.equal((await api('admin/site-status',{admin:true})).en,settings.en);
    await api('public/donors',{status:503});
    await api('blood-requests',{method:'POST',status:503});
    await api('blood-requests/req/track');
    await save({...settings,revision:1,maintenance:false,announcement:true,bn:'নতুন ঘোষণা'});
    assert.equal((await api('site-status')).bn,'নতুন ঘোষণা');
    await api('public/donors');
    await api('blood-requests',{method:'POST'});
});
