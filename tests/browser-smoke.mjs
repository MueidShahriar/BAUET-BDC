import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const { searchPublicDonors } = createRequire(import.meta.url)('../server/donors/search');
const searchRequests = [];
let failNextSearch = false;
let delayNextSearch = false;

// All Firebase traffic is replaced with a local deterministic fixture; tests never
// sign into, write to or require credentials for the production Firebase project.
const donor = { uid: 'fixture', email: 'fixture@example.test', fullName: 'Fixture Donor', donorId: 'BDC-301', role: 'member', gender: 'Male', bloodGroup: 'A+', phone: '01700000000', location: 'Campus', lastDonateDate: '2024-06-01', totalDonations: 10 };
let noRecords = false;
const history = Array.from({ length: 10 }, (_, i) => ({ donorId: donor.donorId, date: `2024-${String(i + 1).padStart(2, '0')}-01`, location: 'Campus', bloodGroup: 'A+' }));
const donors = Array.from({ length: 45 }, (_, i) => ({ ...donor, donationCount: 10, donorId: `BDC-${301 + i}`, fullName: `Fixture Donor ${i + 1}`, availableForDonation: i !== 0 }));
donors.at(-3).totalDonations = 3;
donors.at(-3).donationCount = 1;
const documentId = 'a'.repeat(36);
donors.at(-1).isVerifiedAdmin = true;
donors.at(-2).isVerifiedAdmin = true;
donors[9].isVerifiedAdmin = true;
donor.lastDonationInfo = {
    date: donor.lastDonateDate, bloodGroup: donor.bloodGroup, location: 'Rajshahi Medical College Hospital, Rajshahi',
    department: 'Computer Science and Engineering', batch: '16th', age: 25, weight: 78
};
const stubs = {
    'firebase-app.js': `const app={};export const initializeApp=()=>app,getApps=()=>[app],getApp=()=>app;`,
    'firebase-auth.js': `
        const user = {
            uid: 'fixture', email: 'fixture@example.test', metadata: {},
            getIdToken: async () => 'fixture',
            getIdTokenResult: async () => ({authTime:'fixture'}),
            async reload() {
                if (!window.__verifiedEmail) return;
                this.email = window.__verifiedEmail;
                this.emailVerified = true;
            }
        };
        const auth = {currentUser: location.hash === '#admin-login' ? null : user};
        export const getAuth = () => auth;
        export const onAuthStateChanged = (a, fn) => {queueMicrotask(() => fn(auth.currentUser)); return () => {};};
        export const EmailAuthProvider = {credential: (email, password) => ({email, password})};
        export async function reauthenticateWithCredential(account, credential) {
            if (credential.email !== account.email || credential.password !== 'fixture-password') {
                throw {code: 'auth/invalid-credential'};
            }
            window.__reauthenticated = true;
        }
        export async function verifyBeforeUpdateEmail(account, email) {
            if (!window.__reauthenticated || account !== user) throw Error('Reauthentication required');
            window.__verificationTarget = email;
        }
        export const signOut=async()=>{},deleteUser=async()=>{},updatePassword=async()=>{},
            signInWithEmailAndPassword=async()=>({user}),sendPasswordResetEmail=async()=>{},
            createUserWithEmailAndPassword=async()=>({user});`,
    'firebase-database.js': `const profile=${JSON.stringify(donor)}; const data={ 'donors/fixture':profile,'admins/fixture':location.pathname.includes('/admin') || location.search === '?fixture-admin','stats':{livesHelped:3},'recentDonations':${JSON.stringify(Object.fromEntries(history.map((record, index) => [`donation-${index}`, record])))},'.info/connected':true,'.info/serverTimeOffset':0,'donorAlerts/fixture':{one:{type:'login',createdAt:Date.now(),read:false}},'adminNotifications':{},'bloodRequests':{fixture:{requestId:'BAUET BDC-1234',status:'Pending',bloodGroup:'O+',requiredUnits:1,urgency:'Scheduled',requiredDate:'2030-05-01',requiredTime:'18:00',createdAt:Date.now(),updatedAt:Date.now(),hospitalInformation:{name:'Fixture Hospital',district:'Rajshahi'},requesterInformation:{name:'Fixture Requester',primaryContact:'+8801712345678'}}}}; const listeners={}; window.__fixtureSubscriptions=[]; window.__fixtureDatabaseData=data; const db={app:{}}; const snap=v=>({val:()=>v??null,exists:()=>v!=null}); window.__notifyFixturePath=path=>(listeners[path]||[]).forEach(fn=>queueMicrotask(()=>fn(snap(data[path])))); export const getDatabase=()=>db,ref=(db,path)=>({path}),onValue=(r,fn)=>{window.__fixtureSubscriptions.push([r.path,...(r.filters||[])]);(listeners[r.path]||=[]).push(fn);queueMicrotask(()=>fn(snap(data[r.path])));return ()=>{};},get=async r=>{
            if (location.search === '?fixture-read-error' && r.path === 'donors/fixture') throw Error('Fixture read failed');
            return snap(data[r.path]);
        },update=async(r,v)=>{Object.assign(data[r.path]||{},v);window.__fixtureUpdates={...window.__fixtureUpdates,...v};},set=async(r,v)=>{
            if (r.path === 'donors/fixture') sessionStorage.setItem('fixture-registration', JSON.stringify(v));
            data[r.path]=v;
            window.__notifyFixturePath(r.path);
        },remove=async()=>{},runTransaction=async(r,fn)=>{
            if (!r.path.startsWith('recentDonations/')) return {snapshot:snap(fn(data[r.path])),committed:true};
            const key = r.path.split('/')[1];
            const next = fn(data.recentDonations[key]);
            if (next === undefined) return {committed:false};
            data.recentDonations[key] = next;
            window.__notifyFixturePath('recentDonations');
            return {snapshot:snap(next),committed:true};
        },serverTimestamp=()=>Date.now(),onDisconnect=()=>({remove:async()=>{}}),query=(r,...filters)=>({...r,filters}),orderByChild=x=>x,equalTo=x=>x,limitToLast=x=>x,push=()=>({key:'mock'}),increment=n=>({increment:n});`,
    'firebase-app-check.js': `export const initializeAppCheck=()=>({}),ReCaptchaV3Provider=class{},getToken=async()=>({token:'fixture'});`,
    'firebase-analytics.js': `export const getAnalytics=()=>({}),isSupported=async()=>false;`
};
const publicRoot = resolve('public');
const config = JSON.parse(await readFile('vercel.json', 'utf8'));
const siteHeaders = config.headers.find(rule => rule.source === '/(.*)').headers;
const serviceWorkerSource = await readFile(resolve(publicRoot, 'service-worker.js'), 'utf8');
const cacheVersion = /const CACHE_VERSION = '([^']+)'/.exec(serviceWorkerSource)?.[1];
assert.ok(cacheVersion, 'Service worker cache version is defined');
const pushRegistrations = [];
const bloodRequestId = 'BAUET BDC-1234';
const legacyRequestId = 'BR-20241231-123456ABCD';
const diagnostics = [];
const performanceSamples = [];
const issue = {id:'issue', status:'open', source:'browser', kind:'TypeError', page:'home', count:2, line:17, lastSeen:Date.now()};
let site = {maintenance:false, announcement:false, en:'', bn:'', revision:0};
const binActions = [];
const binItems = [];
const otpRequests = [];
const bloodRequestAttempts = [];
const bloodRequestStatusChanges = [];
let failNextBloodRequest = true;
let bloodRequestStatus = 'Pending';
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
let disconnected = false;
let sharedReads = 0;
const server = createServer(async (req, res) => {
    if (disconnected) return req.socket.destroy();
    const path = new URL(req.url, 'http://localhost').pathname;
    const json = value => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(value)); };
    if (path === '/__fixture/fail-next-blood-request') { failNextBloodRequest = true; return json({ ok: true }); }
    if (path === '/api/diagnostics') {
        let body = '';
        for await (const chunk of req) body += chunk;
        diagnostics.push(JSON.parse(body));
        return json({ ok: true });
    }
    if (path === '/api/performance') {
        let body = '';
        for await (const chunk of req) body += chunk;
        performanceSamples.push(JSON.parse(body));
        return json({ok:true});
    }
    if (path === '/api/site-status') return json(site);
    if (path === '/api/community-chat' && req.method === 'GET') {
        const serverTime = Date.now();
        const messages = ['admin', 'member', 'guest', 'admin'].map((role, index) => ({
            id: 'chat' + index, role, name: index < 2 ? 'Same Name' : '', text: 'Hello',
            createdAt: serverTime, expiresAt: serverTime + 60000
        }));
        return json({ messages, serverTime });
    }
    if (['/api/admin/errors', '/api/admin/errors/issue', '/api/admin/performance', '/api/admin/site-status'].includes(path)) {
        if (req.headers.authorization !== 'Bearer fixture') { res.writeHead(403); return res.end(); }
        if (req.method === 'PUT') {
            let body = '';
            for await (const chunk of req) body += chunk;
            const data = JSON.parse(body);
            if (path.endsWith('/issue')) issue.status = data.status;
            if (path.endsWith('/site-status')) site = {...data, revision:site.revision+1};
        }
        if (path.endsWith('/site-status')) return json(site);
        if (path.endsWith('/performance')) return json({ items: [{page:'home', views:3, load:427, fcp:193, ttfb:60}] });
        return json({ items: [issue] });
    }
    if (path.startsWith('/api/admin/recycle-bin')) {
        let body = '';
        for await (const chunk of req) body += chunk;
        binActions.push({ path, method: req.method, token: req.headers.authorization, body: body && JSON.parse(body) });
        if (req.method === 'GET') return json({ items: binItems });
        if (path.endsWith('/restore') || req.method === 'DELETE') {
            binItems.pop();
            return json({ restored: req.method === 'POST', purged: req.method === 'DELETE' });
        }
        binItems.push({ entryId: 'bin1', label: 'Fixture Donor · BDC-302', deletedAt: Date.now(), type: 'members' });
        return json({ archived: true });
    }
    if (path === '/api/signup-otp/send' || path === '/api/signup-otp/verify') {
        let body = '';
        for await (const chunk of req) body += chunk;
        const request = JSON.parse(body);
        otpRequests.push(request);
        if (path.endsWith('/send')) return json({ ok: true, expiresIn: 120 });
        return json(request.otp === '123456' ? { ok: true } : {});
    }
    if (path === '/api/blood-requests/config') return json({ appCheckSiteKey: '', appCheckEnforced: false });
    if (path === '/api/blood-requests' && req.method === 'POST') {
        let body = '';
        for await (const chunk of req) body += chunk;
        bloodRequestAttempts.push({ key: req.headers['x-idempotency-key'], body: JSON.parse(body) });
        if (failNextBloodRequest) {
            failNextBloodRequest = false;
            res.writeHead(503, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ error: 'Fixture temporary failure. Please retry.' }));
        }
        if (bloodRequestAttempts.length === 2) return json({ status: 'Pending' });
        bloodRequestStatus = 'Pending';
        return json({ requestId: bloodRequestId, status: bloodRequestStatus });
    }
    const decodedPath = decodeURIComponent(path);
    if (decodedPath === `/api/blood-requests/${legacyRequestId}/track`) {
        return json({ requestId: legacyRequestId, status: 'Fulfilled', updatedAt: Date.now() });
    }
    if (decodedPath === `/api/blood-requests/${bloodRequestId}/track`) {
        return json({ requestId: bloodRequestId, status: bloodRequestStatus, bloodGroup: 'O+', requiredUnits: 1, requiredDate: '2030-05-01', requiredTime: '18:00', updatedAt: Date.now() });
    }
    if (decodedPath === `/api/blood-requests/${bloodRequestId}/status` && req.method === 'POST') {
        let body = '';
        for await (const chunk of req) body += chunk;
        bloodRequestStatus = JSON.parse(body).status;
        bloodRequestStatusChanges.push({ id: bloodRequestId, status: bloodRequestStatus, authorization: req.headers.authorization });
        return json({ requestId: bloodRequestId, status: bloodRequestStatus, matchedDonorCount: 0 });
    }
    if (path === '/api/public/donors/search') {
        const query = Object.fromEntries(new URL(req.url, 'http://fixture').searchParams);
        searchRequests.push(query);
        if (failNextSearch) {
            failNextSearch = false;
            res.writeHead(503, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ error: 'Temporary fixture failure' }));
        }
        if (delayNextSearch) {
            delayNextSearch = false;
            await new Promise(resolve => setTimeout(resolve, 700));
        }
        return json(await searchPublicDonors(donors, query));
    }
    if (path === '/api/public/donors') {
        if (req.url.endsWith('?shared')) sharedReads++;
        return json(donors);
    }
    if (path === '/api/public/recent-donations') return json(history);
    if (path === '/api/donor/documents') {
        const lastDonation = req.headers.referer?.endsWith('/donor-card.html') ? '2099-10-31' : donor.lastDonateDate;
        return json({ id: documentId, name: donor.fullName, donorId: donor.donorId, bloodGroup: donor.bloodGroup, total: 10, lastDonation, issuedAt: Date.now() });
    }
    if (path === '/api/donor/history') return json({ records: (noRecords ? [] : history).map(item => item.date === donor.lastDonationInfo.date
        ? { ...item, location: donor.lastDonationInfo.location } : item) });
    if (path === '/api/donor/push-key') return json({ publicKey: Buffer.alloc(65, 4).toString('base64url') });
    if (path === '/api/donor/push') {
        let body = '';
        for await (const chunk of req) body += chunk;
        const record = JSON.parse(body);
        pushRegistrations.push(record);
        return json({ enabled: !record.remove });
    }
    if (path === '/api/donor/session' || path === '/api/donor/reminder') return json({ ok: true });
    if (path === `/api/verify-document/${documentId}`) return json({ id: documentId, type: 'certificate', name: donor.fullName, donorId: donor.donorId, bloodGroup: donor.bloodGroup, total: 10, lastDonation: donor.lastDonateDate, issuedAt: Date.now() });
    if (path.startsWith('/api/')) return json({ messages: [] });
    if (path.startsWith('/__firebase/')) { res.setHeader('Content-Type', 'text/javascript'); return res.end(stubs[path.split('/').pop()] || ''); }
    const file = resolve(publicRoot, '.' + (path === '/' ? '/index.html' : path));
    if (!file.startsWith(publicRoot + '/')) { res.writeHead(404); return res.end(); }
    try {
        let body = await readFile(file);
        const ext = extname(file);
        if (ext === '.html') {
            for (const { key, value } of siteHeaders) res.setHeader(key, value);
        }
        if (['.html', '.js'].includes(ext)) body = body.toString().replaceAll('https://www.gstatic.com/firebasejs/10.12.2/', '/__firebase/');
        res.setHeader('Content-Type', mime[ext] || 'application/octet-stream');
        res.end(body);
    } catch { res.writeHead(404); res.end(); }
});
const chromeBin = process.env.CHROME_BIN || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
if (!chromeBin) throw Error('Chrome not found. Set CHROME_BIN to run responsive tests.');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const browserDir = await mkdtemp(`${tmpdir()}/bdc-browser-`);
let chrome, socket;
try {
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    const origin = `http://127.0.0.1:${server.address().port}`;
    chrome = spawn(chromeBin, ['--headless=new', '--no-first-run', '--disable-gpu', '--disable-background-networking', '--remote-debugging-port=0', `--user-data-dir=${browserDir}`, 'about:blank'], { stdio: 'ignore' });
    let debugPort;
    for (let i = 0; i < 80; i++) { try { debugPort = (await readFile(`${browserDir}/DevToolsActivePort`, 'utf8')).split('\n')[0]; break; } catch { await delay(100); } }
    assert.ok(debugPort, 'Chrome debugging port');
    const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
    socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    let nextId = 0;
    const pending = new Map();
    const runtimeExceptions = [];
    const consoleErrors = [];
    const assetErrors = new Set();
    socket.addEventListener('message', event => {
        const packet = JSON.parse(event.data);
        if (packet.method === 'Log.entryAdded') {
            const { source, level, text, url } = packet.params.entry;
            if (source === 'security' && level === 'error') assetErrors.add(`${url}: ${text}`);
        } else if (packet.method === 'Network.responseReceived') {
            const { url, status } = packet.params.response;
            if (url.startsWith(origin + '/') && !url.startsWith(origin + '/api/') && status >= 400) {
                assetErrors.add(`${status} ${url}`);
            }
        } else if (packet.method === 'Runtime.exceptionThrown') {
            const exception = packet.params.exceptionDetails;
            if (exception.exception?.description?.includes('ViewTransition opt-in disabled')) return;
            const frames = (exception.stackTrace?.callFrames || []).slice(0, 3).map(frame => `${frame.functionName || '(anonymous)'}@${frame.url}:${frame.lineNumber + 1}`).join(' <- ');
            runtimeExceptions.push(`${exception.url || '(unknown script)'}: ${exception.text}; ${exception.exception?.description || ''}; ${frames}`);
        } else if (packet.method === 'Runtime.consoleAPICalled' && packet.params.type === 'error') {
            const message = packet.params.args.map(arg => arg.value || arg.description || '').join(' ');
            consoleErrors.push(message || 'Console error without message');
        }
    });
    socket.onmessage = event => { const packet = JSON.parse(event.data); if (packet.id) pending.get(packet.id)?.(packet); };
    const cdp = (method, params = {}) => new Promise((resolve, reject) => {
        const id = ++nextId;
        const timeout = setTimeout(() => { pending.delete(id); reject(Error('Chrome did not respond to ' + method)); }, 25000);
        pending.set(id, packet => {
            clearTimeout(timeout);
            pending.delete(id);
            packet.error ? reject(Error(packet.error.message)) : resolve(packet.result);
        });
        socket.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async expression => { const response = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (response.exceptionDetails) throw Error(response.exceptionDetails.text); return response.result.value; };
    async function waitFor(expression) {
        for (let i = 0; i < 100; i++) { if (await evaluate(expression)) return; await delay(100); }
        throw Error(`Timed out: ${expression}`);
    }
    await cdp('Page.enable');
    await cdp('Log.enable');
    await cdp('Runtime.enable');
    await cdp('Network.enable', { maxPostDataSize: 1024 });
    // Use actual local site assets and block unrelated remote requests in fixtures.
    await cdp('Network.setBlockedURLs', { urls: ['https://www.gstatic.com/*','https://fonts.googleapis.com/*','https://fonts.gstatic.com/*','https://www.googletagmanager.com/*','https://www.google-analytics.com/*','https://*.firebaseio.com/*','https://*.googleapis.com/*'] });
    async function navigate(path, ready) { await cdp('Page.navigate', { url: origin + path }); await waitFor(ready); }
    async function viewports(label) {
        for (const width of [320, 390, 768, 1440]) {
            await cdp('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
            await delay(200);
            const measured = await evaluate('({ width: innerWidth, scroll: document.documentElement.scrollWidth })');
            assert.ok(measured.scroll <= measured.width + 2, `${label} overflow: ${JSON.stringify(measured)}`);
        }
    }
    const routes = [
        '/', '/offline.html', '/pages/404.html', '/pages/about.html', '/pages/admin.html',
        '/pages/admin-committee.html', '/pages/admin-events.html', '/pages/admin-feedback.html',
        '/pages/admin-members.html', '/pages/admin-recent.html', '/pages/admin-search.html',
        '/pages/certificate.html', '/pages/committee.html', '/pages/donationGuide.html',
        '/pages/donor-card.html', '/pages/donor.html', '/pages/events.html', '/pages/join.html',
        '/pages/leaderboard.html', '/pages/pdf.html', '/pages/preloader.html',
        '/pages/profile.html?route-audit=1', '/pages/request-blood.html', '/pages/search.html',
        '/pages/verify.html', '/pages/visitor-stats.html'
    ];

    if (process.argv.includes('--accessibility')) {
        const { audit } = await import('./accessibility.mjs');
        await audit({ cdp, evaluate, waitFor, routes, origin, delay,
            setSite: changes => { site = { ...site, ...changes, revision:site.revision + 1 }; }
        });
        assert.deepEqual(runtimeExceptions, []);
        assert.deepEqual([...assetErrors], []);
    } else await runFunctionalChecks();

    async function runFunctionalChecks() {
    await navigate('/pages/profile.html', 'document.querySelector("#donation-timeline")?.children.length === 8 && !document.querySelector("#profile-upgrades").hidden');
    await viewports('Profile');
    assert.ok(await evaluate('!!document.querySelector("#profile-photo-remove .fa-trash-can") && !document.querySelector("#profile-photo-remove .fa-xmark")'));
    assert.equal(await evaluate('document.querySelectorAll("#profile-display-name .admin-verified-badge").length'), 0);
    const nameBadges = () => evaluate('[...document.querySelectorAll("#profile-display-name .profile-earned-badge")].map(b => b.title)');
    assert.deepEqual(await nameBadges(), ['Blood Hero · 10 donations']);
    assert.equal(await evaluate('document.querySelector("#profile-completion-bar").value'), 69);
    assert.ok(await evaluate('document.querySelector("#profile-next-field").offsetWidth > 0 && !document.querySelector("#profile-completion-count")'));
    assert.equal(await evaluate('document.querySelector("#profile-avatar #profile-completion-arc").getAttribute("stroke-dashoffset")'), '31');
    assert.ok(await evaluate(`(() => {
        const a = document.querySelector("#profile-avatar").getBoundingClientRect();
        const b = document.querySelector(".profile-completion-ring").getBoundingClientRect();
        const label = document.querySelector("#profile-completion-percent");
        return b.width > a.width && Math.abs(b.width - b.height) < 1 &&
            Math.abs(b.left + b.right - a.left - a.right) < 2 &&
            Math.abs(b.top + b.bottom - a.top - a.bottom) < 2 &&
            label.offsetHeight < 30 && label.textContent === "69%";
    })()`), 'Completion ring surrounds the picture with a single-line label');
    assert.equal(await evaluate('document.querySelector("#milestone-count").textContent'), '10 / 20');
    assert.equal(await evaluate('document.querySelector("#achievement-summary").textContent'), '4 of 8 badges earned');
    assert.equal(await evaluate('document.querySelectorAll(".donor-achievement").length'), 8);
    assert.match(await evaluate('document.querySelector(".donor-achievement.earned:nth-child(2)").textContent'), /Rising Star\s*3 donations/);
    assert.equal(await evaluate('document.querySelector("#profile-eligibility-tile").dataset.state'), 'eligible');
    await evaluate('document.querySelector("#profile-next-field").click()');
    assert.equal(await evaluate('document.activeElement.id'), 'profile-dateOfBirth');
    await evaluate(`for (const [id, value] of [['dateOfBirth', '2000-05-09'], ['age', '25'], ['weight', '78'], ['notes', '   ']]) {
        const field = document.getElementById('profile-' + id);
        field.value = value;
        field.dispatchEvent(new Event('input', {bubbles:true}));
    }`);
    assert.equal(await evaluate('document.querySelector("#profile-completion-percent").textContent'), '92%');
    await evaluate('document.querySelector("#profile-next-field").click()');
    assert.equal(await evaluate('document.activeElement.id'), 'profile-notes');
    await evaluate('document.querySelector("#profile-notes").value = "Available on weekends"; document.querySelector("#profile-notes").dispatchEvent(new Event("input", {bubbles:true}))');
    assert.ok(await evaluate('document.querySelector("#profile-completion-bar").value === 100 && document.querySelector("#profile-next-field").hidden'));
    assert.equal(await evaluate('document.querySelector("#profile-completion").offsetHeight'), 0);
    assert.equal(await evaluate('document.querySelector("#profile-completion-arc").getAttribute("stroke-dashoffset")'), '0');
    const singleMissing = await evaluate(`[...document.querySelectorAll('#profile-form .pf-input')].map(field => {
        const value = field.value;
        const clear = field.parentElement.querySelector('.pf-clear-date');
        if (clear) clear.click();
        else {
            field.value = '';
            field.dispatchEvent(new Event('input', {bubbles:true}));
        }
        const percent = document.querySelector('#profile-completion-bar').value;
        field.value = value;
        field.dispatchEvent(new Event('input', {bubbles:true}));
        return percent;
    })`);
    assert.deepEqual(singleMissing, Array(13).fill(92));
    const today = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Dhaka'}).format(new Date());
    const updateDonor = (lastDonateDate, totalDonations) => evaluate(`{
        Object.assign(window.__fixtureDatabaseData['donors/fixture'], ${JSON.stringify({lastDonateDate, totalDonations})});
        window.__notifyFixturePath('donors/fixture');
    }`);
    await evaluate("window.__fixtureDatabaseData['donors/fixture'].notes = 'Saved notes'");
    await updateDonor(donor.lastDonateDate, donor.totalDonations);
    await waitFor('document.querySelector("#profile-notes").value === "Saved notes"');
    assert.equal(await evaluate('document.querySelector("#profile-completion-bar").value'), 77);
    await evaluate("window.__fixtureDatabaseData['donors/fixture'].notes = ''");
    // Without records the profile total counts; with records it never does.
    noRecords = true;
    await updateDonor(today, 19);
    await waitFor('document.querySelector("#milestone-remaining").textContent.startsWith("1 more donation to")');
    await waitFor('document.querySelector("#profile-eligibility-tile").dataset.state === "waiting"');
    assert.match(await evaluate('document.querySelector("#profile-stat-eligible").textContent'), /^12[0-3] days left$/);
    assert.match(await evaluate('document.querySelector("#milestone-remaining").textContent'), /^1 more donation to/);
    await evaluate('window.toggleLanguage()');
    assert.match(await evaluate('document.querySelector("#profile-stat-eligible").textContent'), /দিন বাকি/);
    assert.equal(await evaluate('document.querySelector("#profile-completion-percent").textContent'), '৬৯%');
    assert.equal(await evaluate('document.querySelector("#milestone-count").textContent'), '১৯ / ২০');
    assert.equal((await nameBadges()).at(-1), 'রক্তদানের নায়ক · ১০ বার রক্তদান');
    assert.match(await evaluate('document.querySelector(".donor-achievement.earned:nth-child(2)").textContent'), /উদীয়মান তারকা\s*৩ বার রক্তদান/);
    await viewports('Bengali donor progress');
    await updateDonor(today, 29);
    await waitFor('document.querySelector("#milestone-count").textContent === "২৯ / ৩০"');
    assert.equal(await evaluate('document.querySelector(".donor-achievement.next strong").textContent'), 'জীবনপ্রহরী');
    await updateDonor(today, 30);
    await waitFor('document.querySelector("#milestone-count").textContent === "৩০ / ৪০"');
    assert.equal(await evaluate('document.querySelectorAll(".donor-achievement.earned").length'), 6);
    assert.equal(await evaluate('document.querySelector(".donor-achievement.next strong").textContent'), 'আশার আলো');
    await evaluate('window.toggleLanguage()');
    await updateDonor(today, 40);
    await waitFor('document.querySelector("#milestone-count").textContent === "40 / 50"');
    assert.deepEqual(await evaluate('[...document.querySelectorAll(".donor-achievement.earned strong")].slice(-2).map(el => el.textContent)'), ['Life Guardian', 'Beacon of Hope']);
    await updateDonor('', 51);
    await waitFor('document.querySelector("#milestone-title").textContent === "All milestones reached"');
    assert.equal(await evaluate('document.querySelectorAll(".donor-achievement.earned").length'), 8);
    assert.deepEqual(await nameBadges(), ['Legacy Donor · 50 donations']);
    assert.equal(await evaluate('document.querySelectorAll(".donor-achievement.next").length'), 0);
    assert.ok(await evaluate('document.querySelector("#profile-eligibility-meter").hidden && document.querySelector("#profile-stat-eligible-date").hidden'));
    noRecords = false;
    await updateDonor(donor.lastDonateDate, 40);
    await waitFor('document.querySelector("#milestone-count").textContent === "10 / 20" && document.querySelector("#profile-stat-donations").textContent === "10"');
    await updateDonor(donor.lastDonateDate, donor.totalDonations);
    await waitFor('document.querySelector("#milestone-count").textContent === "10 / 20"');
    assert.deepEqual(await nameBadges(), ['Blood Hero · 10 donations']);
    await evaluate(`{
        window.__fixtureDatabaseData['donorNotifications/fixture'] = Object.fromEntries(
            ['Verified','In Progress','Fulfilled','Cancelled','Expired'].map((status,index) => [String(index), {
                type:'verifiedBloodRequest',requestId:'BAUET BDC-1234',status,requiredUnits:1,
                bloodGroup:'A+',createdAt:index===4?'invalid':Date.now(),read:false
            }]));
        window.__notifyFixturePath('donorNotifications/fixture');
    }`);
    await waitFor('document.querySelectorAll(".profile-request-notification").length === 5');
    const notificationLinks = await evaluate(`[...document.querySelectorAll('.profile-request-notification')].map(card=>({
        closed: /Fulfilled|Cancelled|Expired/.test(card.textContent),
        href: card.querySelector('a').getAttribute('href')
    }))`);
    assert.ok(notificationLinks.every(item => item.href.includes(item.closed ? '?track=' : '?approved=')));
    await evaluate(`window.__fixtureDatabaseData['donorNotifications/fixture']={};window.__notifyFixturePath('donorNotifications/fixture')`);
    await waitFor('document.querySelector("#profile-blood-request-notifications").hidden');
    async function choosePhoto(selector) {
        await evaluate(`(async () => {
            const input = document.querySelector(${JSON.stringify(selector)});
            const file = await (await fetch('/image/blood-drop.png')).blob();
            const transfer = new DataTransfer();
            transfer.items.add(new File([file], 'photo.png', {type: 'image/png'}));
            input.files = transfer.files;
            input.dispatchEvent(new Event('change'));
        })()`);
    }
    await choosePhoto('#profile-photo-input');
    await waitFor('window.__fixtureDatabaseData["donors/fixture/profilePhoto"]?.startsWith("data:image/jpeg;base64,")');
    assert.ok(await evaluate('window.__fixtureDatabaseData["donors/fixture/profilePhoto"].length < 140000'));
    // Exercise the real settings UI and HTTP flow without subscribing a real phone.
    await waitFor('!!navigator.serviceWorker.controller');
    await evaluate(`{
        let permission = 'default';
        Object.defineProperty(window, 'Notification', {configurable:true, value:{
            get permission(){ return permission; },
            requestPermission: async () => permission = 'granted'
        }});
        let current = null;
        PushManager.prototype.getSubscription = async () => current;
        PushManager.prototype.subscribe = async options => {
            if (!options.userVisibleOnly || options.applicationServerKey.length !== 65) throw Error('Missing VAPID key');
            return current = {
                toJSON: () => ({endpoint:'https://fcm.googleapis.com/fcm/send/fixture'}),
                unsubscribe: async () => { current = null; window.__unsubscribed = true; return true; }
            };
        };
        document.querySelector('#donor-browser-notifications').click();
    }`);
    await waitFor("document.querySelector('#donor-browser-notifications').textContent.startsWith('Turn off')");
    assert.equal(pushRegistrations[0].subscription.endpoint, 'https://fcm.googleapis.com/fcm/send/fixture');
    await cdp('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await waitFor("document.querySelector('#donor-push-status').textContent.startsWith('Offline')");
    await cdp('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await waitFor("navigator.onLine && !document.querySelector('#donor-browser-notifications').disabled");
    assert.equal(pushRegistrations.length, 2);
    assert.deepEqual(pushRegistrations[1], pushRegistrations[0]);
    await evaluate("document.querySelector('#donor-browser-notifications').click()");
    await waitFor("window.__unsubscribed && document.querySelector('#donor-browser-notifications').textContent.startsWith('Enable')");
    assert.equal(pushRegistrations.at(-1).remove, true);
    await evaluate("window.__unsubscribed = false; document.querySelector('#donor-browser-notifications').click()");
    await waitFor("localStorage.getItem('bdc-push-owner') === 'fixture'");
    await evaluate(`import('/assets/js/features/profile/push-notifications.js?v=1').then(module => module.checkPushAccount({uid:'different'}))`);
    await waitFor("window.__unsubscribed && localStorage.getItem('bdc-push-owner') === 'off'");
    const reminder = await evaluate(`(async () => {
        const {calendarReminder} = await import('/assets/js/features/profile/push-notifications.js?v=1');
        const originalClick = HTMLAnchorElement.prototype.click;
        const originalUrl = URL.createObjectURL;
        let calendar;
        HTMLAnchorElement.prototype.click = () => {};
        URL.createObjectURL = blob => { calendar = blob; return originalUrl(blob); };
        try { calendarReminder(new Date(2030, 4, 1)); } finally {
            HTMLAnchorElement.prototype.click = originalClick;
            URL.createObjectURL = originalUrl;
        }
        return calendar.text();
    })()`);
    assert.match(reminder, /BEGIN:VALARM\r\nACTION:DISPLAY/);
    assert.match(reminder, /TRIGGER:PT0S/);
    // Horizontal overflow checks miss sticky cards covering the next row on scroll.
    for (const width of [320, 390, 430, 640, 767, 768, 1024, 1280, 1440, 1920]) {
        await cdp('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false });
        if (width <= 640) {
            const fits = await evaluate(`(() => {
                const grid = document.querySelector('#profile-recent-grid');
                const cards = [...grid.children];
                const location = document.querySelector('#profile-recent-location').parentElement;
                return grid.clientWidth > 0 && location.offsetWidth === grid.clientWidth &&
                    cards.every(card => card.scrollWidth <= card.clientWidth + 1) &&
                    [0, 3, 5].every(i => cards[i].offsetTop === cards[i + 1].offsetTop &&
                        cards[i].getBoundingClientRect().right < cards[i + 1].getBoundingClientRect().left);
            })()`);
            assert.ok(fits, `Recent donation cards misaligned or overflowing at ${width}px`);
        }
        const fields = await evaluate(`[...document.querySelectorAll('.profile-editor select')].map(select => {
            const style = getComputedStyle(select);
            const box = select.getBoundingClientRect();
            const icon = select.parentElement.querySelector('.pf-control-icon').getBoundingClientRect();
            const textStart = box.left + parseFloat(style.paddingLeft);
            return {
                id: select.id,
                clear: style.appearance === 'none' && textStart > icon.right,
                height: box.height,
                inputHeight: document.querySelector('#profile-age').getBoundingClientRect().height
            };
        })`);
        assert.equal(fields.length, 2);
        for (const field of fields) {
            assert.ok(field.clear && field.height >= field.inputHeight - 1, `${field.id} alignment at ${width}px: ${JSON.stringify(field)}`);
        }
        const gap = await evaluate(`(async () => {
            const settings = document.querySelector('.profile-account');
            const notifications = document.querySelector('[aria-labelledby="donor-alerts-title"]');
            notifications.scrollIntoView({ block: 'start', behavior: 'instant' });
            await new Promise(requestAnimationFrame);
            return notifications.getBoundingClientRect().top - settings.getBoundingClientRect().bottom;
        })()`);
        const offset = await evaluate(`(() => {
            const robot = document.querySelector('#chatbot-toggle .chatbot-robot').getBoundingClientRect();
            const top = document.querySelector('#back-to-top').getBoundingClientRect();
            return Math.abs(robot.x + robot.width / 2 - top.x - top.width / 2);
        })()`);
        assert.ok(offset < 1, `Floating controls misaligned by ${offset}px at ${width}px`);
        assert.ok(gap > 0, `Account Settings overlaps notifications at ${width}px (gap: ${gap}px)`);
    }
    await evaluate('window.scrollTo({ top: 0, behavior: "instant" })');
    await evaluate('document.querySelector("#pf-change-email").click()');
    await waitFor('document.querySelector("#email-change-modal").open');
    for (const width of [320, 390, 1440]) {
        await cdp('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false });
        const fits = await evaluate(`(() => {
            const dialog = document.querySelector('#email-change-modal');
            const box = dialog.getBoundingClientRect();
            const buttons = [...dialog.querySelectorAll('button')].map(button => button.getBoundingClientRect());
            return box.left >= 0 && box.right <= innerWidth && dialog.scrollWidth <= dialog.clientWidth &&
                buttons.every(button => button.width > 0 && button.left >= box.left && button.right <= box.right);
        })()`);
        assert.ok(fits, `Email dialog controls overflow at ${width}px`);
    }
    await evaluate('document.querySelector("#ec-cancel").click()');
    await waitFor('!document.querySelector("#email-change-modal").open');
    await evaluate(`document.querySelector('#profile-email').value = 'new@std.bauet.ac.bd';
        document.querySelector('#profile-notes').value = 'Updated notes';
        document.querySelector('#profile-form').requestSubmit();`);
    await waitFor('document.querySelector("#email-change-modal").open && document.querySelector("#ec-new-email").value === "new@std.bauet.ac.bd"');
    await evaluate('document.querySelector("#ec-password").value = "wrong"; document.querySelector("#email-change-form").requestSubmit()');
    await waitFor('!document.querySelector("#ec-error").hidden');
    assert.ok(await evaluate('!window.__verificationTarget && !window.__fixtureUpdates?.email'));
    await evaluate('document.querySelector("#ec-password").value = "fixture-password"; document.querySelector("#email-change-form").requestSubmit()');
    await waitFor('window.__verificationTarget === "new@std.bauet.ac.bd" && window.__fixtureUpdates?.notes === "Updated notes"');
    assert.equal(await evaluate('document.querySelector("#profile-display-email").textContent'), donor.email);
    assert.ok(await evaluate('!window.__fixtureUpdates.email'));
    await evaluate('window.__verifiedEmail = window.__verificationTarget; window.dispatchEvent(new Event("focus"))');
    await waitFor('window.__fixtureUpdates.email === "new@std.bauet.ac.bd" && document.querySelector("#profile-display-email").textContent === window.__verifiedEmail');
    await evaluate('document.querySelector("#donor-available").click()');
    await waitFor('window.__fixtureUpdates?.availableForDonation === false');
    await evaluate('document.querySelector("#donor-reminder").click()');
    await waitFor('window.__fixtureUpdates?.donationReminderEnabled === true');
    await evaluate('const v=document.querySelector("#donor-contact-visibility");v.value="club";v.dispatchEvent(new Event("change"));');
    await waitFor('window.__fixtureUpdates?.isPhoneHidden === true');
    await evaluate('document.querySelector("#donation-history-more").click()');
    await waitFor('document.querySelector("#donation-timeline").children.length === 10');
    assert.equal(await evaluate('document.querySelectorAll(".donor-achievement.earned").length'), 4);
    assert.equal(await evaluate('document.querySelectorAll(".donor-chart-column").length'), 12);
    assert.equal(await evaluate(`(async () => {
        const signature = new Image();
        signature.src = '/image/sign.webp';
        await signature.decode();
        return signature.naturalWidth === 543 && signature.naturalHeight === 460;
    })()`), true);
    if (process.env.TEST_QR_CDN === '1') {
        const documents = await evaluate(`(async () => {
            const module = await import('/assets/js/features/documents/certificate.js?v=16');
            const donor = ${JSON.stringify(donor)};
            const certificate = await module.generateCertificate(donor);
            await module.showDonorCardModal(donor);
            const card = document.querySelector('#donor-card-image');
            if (card.hidden) await new Promise((resolve, reject) => { card.onload = resolve; card.onerror = reject; });
            await card.decode();
            // Both original document frames must contain a QR, not a separate strip below.
            function inspect(image, x, y, size) {
                const canvas = document.createElement('canvas');
                canvas.width = canvas.height = size;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(image, -x, -y);
                const pixels = ctx.getImageData(0, 0, size, size).data;
                let black = 0, white = 0;
                for (let i = 0; i < pixels.length; i += 4) {
                    if (pixels[i] < 10 && pixels[i + 3] === 255) black++;
                    if (pixels[i] > 245) white++;
                }
                return [image.naturalWidth || image.width, image.naturalHeight || image.height,
                    black > size * size / 4 && white > size * size / 4];
            }
            return [inspect(certificate, 990, 613, 112), inspect(card, 853, 1528, 150)];
        })()`);
        assert.deepEqual(documents, [[1200, 850, true], [1080, 1760, true]]);
    }
    await navigate('/', 'document.querySelector("#chatbot-fab") && !document.body.classList.contains("loading")');
    assert.equal(await evaluate('!!document.querySelector("#admin-panel, .admin-errors-open")'), false);
    assert.ok(await evaluate(`(async () => {
        const { readPublicRecords } = await import('/assets/js/core/public-records.js?v=8');
        const [list, chat] = await Promise.all([readPublicRecords('donors?shared'), readPublicRecords('donors?shared')]);
        list[0].fullName = 'local change';
        return chat[0].fullName !== list[0].fullName;
    })()`));
    assert.equal(sharedReads, 1, 'Concurrent reads share the network request but not mutable donor objects');
    await evaluate(`for (let n=0;n<2;n++) window.dispatchEvent(new ErrorEvent('error', {
        error:new TypeError('sensitive detail'),lineno:17,filename:'https://example.test/?key=private'
    }));`);
    for (let i = 0; i < 30 && !diagnostics.some(item => item.kind === 'TypeError'); i++) await delay(100);
    assert.deepEqual(diagnostics.filter(item => item.kind === 'TypeError'), [{page:'home',kind:'TypeError',line:17}]);
    const chatPosition = () => evaluate(`(() => {
        const r = document.querySelector('#chatbot-fab').getBoundingClientRect();
        return [document.documentElement.clientWidth - r.right, innerHeight - r.bottom];
    })()`);
    const positions = new Map();
    await evaluate('window.dispatchEvent(new Event("beforeinstallprompt", {cancelable:true}))');
    for (const width of [320, 375, 430, 768, 1440]) {
        await cdp('Emulation.setDeviceMetricsOverride', {width,height:850,deviceScaleFactor:1,mobile:false});
        await delay(350);
        positions.set(width, await chatPosition());
        await evaluate('window.scrollTo({top:420,behavior:"instant"})');
        await delay(80);
        assert.deepEqual(await chatPosition(), positions.get(width), 'Home chat stays fixed while scrolling');
        const center = await evaluate(`(() => {
            const button = document.querySelector('#chatbot-toggle').getBoundingClientRect();
            const notice = document.querySelector('#site-app-notice').getBoundingClientRect();
            return {x: button.left + button.width / 2, y: button.top + button.height / 2,
                clear: notice.width > 0 && notice.right < button.left && notice.left >= 0};
        })()`);
        assert.ok(center.clear, 'Install notice must not cover the assistant at ' + width);
        const {x,y} = center;
        for (const type of ['mousePressed', 'mouseReleased']) {
            await cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
        }
        assert.ok(await evaluate('document.querySelector("#chatbot-toggle").getAttribute("aria-expanded") === "true" && !document.querySelector("#site-app-notice").offsetWidth'));
        if (width === 320) {
            await evaluate('document.querySelector("#chatbot-public-mode").click()');
            await waitFor('document.querySelectorAll(".community-chat-message__head").length === 4');
            assert.deepEqual(await evaluate(`[...document.querySelectorAll(".community-chat-message__head")].map(head =>
                head.querySelector(".admin-verified-badge svg")?.getBoundingClientRect().width > 0)`), [true, false, false, true]);
            await evaluate('document.querySelector("#chatbot-agent-mode").click()');
            await evaluate('document.querySelector("#chatbot-find-donors").click()');
            await waitFor('!!document.querySelector(\'[data-chat-group="A+"]\')');
            await evaluate('document.querySelector(\'[data-chat-group="A+"]\').click()');
            await waitFor('document.querySelectorAll(".chatbot-donor").length === 5');
            assert.equal(await evaluate('document.querySelectorAll(".chatbot-donor .admin-verified-badge").length'), 1);
        }
        await evaluate('document.querySelector("#chatbot-close").click()');
        await evaluate('window.scrollTo({top:0,behavior:"instant"})');
    }
    await navigate('/pages/search.html?bloodGroup=A%2B', 'document.querySelectorAll("#search-results .donor-card").length === 20');
    assert.equal(await evaluate(`performance.getEntriesByType('resource').filter(entry => new URL(entry.name).pathname === '/api/public/donors').length`), 0, 'Find Donors must not download the full directory');
    assert.equal(searchRequests.at(-1).limit, '20');
    await viewports('Search');
    const availabilityReply = await evaluate(`(async () => {
        const { getDonorReply } = await import('/assets/js/features/chat/donors.js');
        const { default: state } = await import('/assets/js/core/state.js');
        const original = state.donorsList;
        try {
            state.donorsList = [
                {fullName:'Available fixture',bloodGroup:'A+',availableForDonation:true,lastDonateDate:'2020-01-01'},
                {fullName:'Unavailable fixture',bloodGroup:'A+',availableForDonation:false,lastDonateDate:'2020-01-01'},
                {fullName:'Inactive fixture',bloodGroup:'A+',isActive:false,lastDonateDate:'2020-01-01'}
            ];
            return await getDonorReply('A+', '', 'english', false);
        } finally { state.donorsList = original; }
    })()`);
    assert.ok(availabilityReply.includes('Available fixture'));
    assert.ok(!availabilityReply.includes('Unavailable fixture') && !availabilityReply.includes('Inactive fixture'));

    const sortDonors = async value => { await evaluate(`{
        const select = document.querySelector('.record-sort select');
        select.value = '${value}';
        select.dispatchEvent(new Event('change'));
    }`); await waitFor('document.querySelector("#search-results").getAttribute("aria-busy") === "false"'); };
    const cardNames = () => evaluate('[...document.querySelectorAll("#search-results .donor-card__name-text")].map(el => el.textContent)');
    const newest = await cardNames();
    assert.ok(newest.includes('Fixture Donor 43'));
    await sortDonors('donations');
    assert.ok(!(await cardNames()).includes('Fixture Donor 43'), 'The donor with one donation sorts last');
    await sortDonors('eligible');
    assert.equal((await cardNames()).length, 20);
    await sortDonors('newest');
    assert.deepEqual(await cardNames(), newest);
    await evaluate('window.toggleLanguage()');
    await waitFor('document.querySelector("#search-results").getAttribute("aria-busy") === "false"');
    assert.ok(await evaluate('document.querySelector("#search-results .donor-card").textContent.includes("মোট রক্তদান:") && document.querySelector(".record-pagination__status").textContent === "পৃষ্ঠা ১ / ৩"'));
    await viewports('Bengali search');
    await evaluate('window.toggleLanguage()');
    await waitFor('document.querySelector("#search-results").getAttribute("aria-busy") === "false"');
    assert.equal(await evaluate(`new Set(['blood', 'district', 'upazila'].map(id =>
        getComputedStyle(document.querySelector('#search-' + id)).fontSize)).size`), 1);
    assert.ok(await evaluate(`(() => {
        const card = [...document.querySelectorAll('#search-results .donor-card')].find(card => card.querySelector('.donor-card__name-text').textContent === 'Fixture Donor 43');
        const badge = card.querySelector('.profile-earned-badge');
        return badge.dataset.milestone === '1' && !!badge.querySelector('.fa-droplet') &&
            !card.querySelector('.fa-star') &&
            getComputedStyle(card.querySelector('.donor-achievement-avatar')).outlineColor === 'rgb(225, 29, 72)';
    })()`));
    // Every card shows its count: 10 recorded, except donor 43 whose legacy total must not win over 1 record.
    assert.ok(await evaluate(`[...document.querySelectorAll('#search-results .donor-card')].every(card => {
        const expected = card.querySelector('.donor-card__name-text').textContent === 'Fixture Donor 43' ? '1' : '10';
        const counts = [...card.querySelectorAll('.donor-donation-count')];
        return counts.length === 2 && counts.every(count => count.textContent === expected);
    })`));
    assert.ok(await evaluate(`[...document.querySelectorAll("#search-results .donor-card")].every(card =>
        card.querySelector(".admin-verified-badge") ? !card.querySelector(".profile-earned-badge") :
        card.querySelectorAll(".profile-earned-badge").length === 1)`));
    assert.equal(await evaluate('document.querySelectorAll("#search-results .donor-admin-avatar .admin-verified-badge").length'), 2);
    assert.ok(await evaluate(`[...document.querySelectorAll("#search-results .donor-admin-avatar")].every(avatar => {
        const mark = avatar.querySelector(".admin-verified-badge");
        const a = avatar.getBoundingClientRect(), b = mark.getBoundingClientRect();
        return getComputedStyle(avatar).outlineColor === 'rgb(225, 29, 72)' &&
            mark.querySelector("path").getAttribute("fill") === '#e11d48' &&
            b.width > 0 && b.left < a.right && b.top < a.bottom && Math.abs(a.width - a.height) < 1;
    })`));
    // Pagination sends only the requested page; filtering resets to page one.
    await evaluate(`document.querySelector('.record-pagination button[data-page="2"]').click()`);
    await waitFor('document.querySelector("#search-results").getAttribute("aria-busy") === "false"');
    assert.equal(searchRequests.at(-1).offset, '20');
    assert.ok(!(await cardNames()).includes('Fixture Donor 43'));
    const beforeTyping = searchRequests.length;
    await evaluate(`{
        const district = document.querySelector('#search-district');
        for (const value of ['Ca', 'Cam', 'Campus']) { district.value = value; district.dispatchEvent(new Event('input')); }
    }`);
    await waitFor('document.querySelector("#search-results").getAttribute("aria-busy") === "false"');
    assert.equal(searchRequests.length, beforeTyping + 1, 'Typing is debounced');
    assert.equal(searchRequests.at(-1).offset, '0');
    assert.equal(searchRequests.at(-1).district, 'Campus');
    delayNextSearch = true;
    const beforeSlow = searchRequests.length;
    await evaluate(`document.querySelector('#search-district').value = '999'; document.querySelector('#search-form').requestSubmit()`);
    while (searchRequests.length === beforeSlow) await delay(10);
    await evaluate(`document.querySelector('#search-district').value = ''; document.querySelector('#search-form').requestSubmit()`);
    await waitFor('document.querySelectorAll("#search-results .donor-card").length === 20');
    await delay(800);
    assert.equal((await cardNames()).length, 20, 'A delayed old query cannot replace new results');
    failNextSearch = true;
    await evaluate(`document.querySelector('#search-form').requestSubmit()`);
    await waitFor('!!document.querySelector("#search-results [role=alert] button")');
    await evaluate('document.querySelector("#search-results [role=alert] button").click()');
    await waitFor('document.querySelectorAll("#search-results .donor-card").length === 20');
    await evaluate(`{
        const select = document.querySelector('.record-page-size:not(.record-sort) select');
        select.value = '10'; select.dispatchEvent(new Event('change'));
    }`);
    await waitFor('document.querySelectorAll("#search-results .donor-card").length === 10');
    assert.equal(searchRequests.at(-1).limit, '10');
    await evaluate(`document.querySelector('#search-district').value = 'No such place'; document.querySelector('#search-form').requestSubmit()`);
    await waitFor('!!document.querySelector("#search-results .search-empty-state")');
    await evaluate(`document.querySelector('#search-district').value = ''; document.querySelector('#search-form').requestSubmit()`);
    await waitFor('document.querySelectorAll("#search-results .donor-card").length === 10');
    await waitFor('!!document.querySelector("#chatbot-fab")');
    for (const [width, position] of positions) {
        await cdp('Emulation.setDeviceMetricsOverride', {width,height:850,deviceScaleFactor:1,mobile:false});
        await delay(350);
        assert.deepEqual(await chatPosition(), position, 'Home and search chat position at ' + width);
    }
    assert.equal(await evaluate('getComputedStyle(document.querySelector("#search-blood")).appearance'), 'none');
    await evaluate('document.querySelector(".record-pagination > button:last-child").click()');
    await waitFor('document.querySelector(".record-pagination__status").textContent.includes("Page 2")');
    await waitFor('!!navigator.serviceWorker.controller');
    const expectedCaches = [`bdc-runtime-${cacheVersion}`, `bdc-static-${cacheVersion}`].sort();
    await waitFor(`(async () => {
        const names = await caches.keys();
        return ${JSON.stringify(expectedCaches)}.every(name => names.includes(name));
    })()`);
    const currentCaches = await evaluate('(async () => JSON.stringify((await caches.keys()).filter(name => /^(bdc-static-|bdc-runtime-)/.test(name)).sort()))()');
    assert.equal(currentCaches, JSON.stringify(expectedCaches));
    const updateAction = await evaluate(`(async () => {
        const messages = [];
        const waitingWorker = { postMessage: message => messages.push(message) };
        const module = await import('/assets/js/features/pwa/pwa-ui.js?v=8');
        module.offerServiceWorkerUpdate({ waiting: null }, waitingWorker);
        return {
            messages,
            updateNoticeVisible: document.querySelector('#site-app-notice[data-kind="update"]:not([hidden])') !== null
        };
    })()`);
    assert.deepEqual(updateAction.messages, [{ type: 'SKIP_WAITING' }], 'Waiting worker activates automatically');
    assert.equal(updateAction.updateNoticeVisible, false, 'Website update does not show an in-page prompt');
    await cdp('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await waitFor('!navigator.onLine && document.documentElement.classList.contains("is-offline")');
    const offlineCached = await evaluate(`(async () => ({
        retry: !!(await caches.match('/assets/js/pages/offline.js?v=2')),
        private: !!(await caches.match('/pages/profile.html')),
        contacts: !!(await caches.match('/api/public/donors'))
    }))()`);
    assert.deepEqual(offlineCached, {retry: true, private: false, contacts: false});
    await cdp('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await waitFor('navigator.onLine && !document.documentElement.classList.contains("is-offline")');
    await evaluate('navigator.serviceWorker.controller.postMessage({type:"REFRESH_PUBLIC_SHELL"})');
    await waitFor(`(async () => {
        const cacheName = (await caches.keys()).find(name => name.startsWith('bdc-runtime-'));
        return !!cacheName && !!(await caches.match('/offline.html', { cacheName }));
    })()`);
    // Disconnect the origin as well as the page: service-worker fetches can
    // run in a different Chrome target from the tab with emulated networking.
    await evaluate("localStorage.setItem('language','bn')");
    await cdp('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    disconnected = true;
    await navigate('/pages/admin.html?section=requests', 'document.querySelector("#offline-retry")?.textContent === "আবার চেষ্টা করুন"');
    assert.equal(await evaluate('!!document.querySelector("#admin-panel")'), false);
    await navigate('/pages/donationGuide.html', 'document.querySelector(".donation-guide-page:not(.loading) .how-card")');
    await waitFor('getComputedStyle(document.querySelector(".how-card")).opacity === "1"');
    disconnected = false;
    await cdp('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await evaluate("localStorage.setItem('language','en')");
    await navigate(`/pages/verify.html?id=${documentId}`, 'document.querySelector("#verify-result").dataset.state === "valid"');
    await viewports('Verification');
    assert.ok(await evaluate('document.querySelector("#verify-result").textContent.includes("Fixture Donor")'));
    // Render the committee form without running admin authentication or loading any live data.
    await cdp('Network.setBypassServiceWorker', { bypass: true });
    await cdp('Network.setBlockedURLs', { urls: ['*/assets/js/*', 'https://fonts.googleapis.com/*'] });
    await navigate('/pages/admin-committee.html', '!!document.querySelector("#committee-position-group") && document.readyState === "complete"');
    await evaluate(`{
        const panel = document.querySelector('#admin-panel');
        document.body.classList.add('admin-mode', 'admin-section-view');
        panel.hidden = false;
        panel.classList.remove('hidden');
        document.querySelector('#committee-position-group').add(new Option('Executive Body', 'executive'));
    }`);
    for (const width of [901, 1024, 1200, 1440, 1920]) {
        await cdp('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
        const aligned = await evaluate(`(async () => {
            await document.fonts.ready;
            await new Promise(requestAnimationFrame);
            const select = document.querySelector('#committee-position-group');
            const style = getComputedStyle(select);
            const box = select.getBoundingClientRect();
            const icon = select.previousElementSibling.getBoundingClientRect();
            const title = document.querySelector('#committee-position-title').getBoundingClientRect();
            return {
                appearance: style.appearance, arrow: style.backgroundImage !== 'none',
                gap: box.left + parseFloat(style.paddingLeft) - icon.right,
                height: box.height, titleHeight: title.height,
                space: box.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
            };
        })()`);
        assert.ok(aligned.appearance === 'none' && aligned.arrow && aligned.gap > 4 && aligned.height >= 44 &&
            Math.abs(aligned.height - aligned.titleHeight) < 1 && aligned.space >= 110,
            `Section select misaligned at ${width}px: ${JSON.stringify(aligned)}`);
    }
    // The committee layout check blocks application JavaScript; restore the normal fixture policy for route smoke checks.
    await cdp('Network.setBlockedURLs', { urls: ['https://www.gstatic.com/*','https://fonts.googleapis.com/*','https://fonts.gstatic.com/*','https://www.googletagmanager.com/*','https://www.google-analytics.com/*','https://*.firebaseio.com/*','https://*.googleapis.com/*'] });
    for (const route of routes) {
        const previousTimeOrigin = await evaluate('performance.timeOrigin');
        await cdp('Page.navigate', { url: origin + route });
        await waitFor(`document.readyState === 'complete' && performance.timeOrigin > ${previousTimeOrigin} && location.origin === ${JSON.stringify(origin)}`);
        await delay(250);
        assert.deepEqual([...assetErrors], [], `Asset or policy errors on ${route}: ${[...assetErrors].join('; ')}`);
        const hasNavbar = await evaluate('!!document.querySelector(".site-navbar")');
        if (hasNavbar) {
            if (route.startsWith('/pages/admin')) await waitFor('document.body.classList.contains("admin-mode")');
            const languages = await evaluate(`(() => {
                const buttons = document.querySelectorAll('.navbar-actions > #navbar-language');
                const state = () => [buttons[0].textContent, document.documentElement.lang,
                    document.querySelector('#nav-home-link').textContent.trim(),
                    document.querySelector('#mobile-request-link').textContent.trim()];
                const english = state();
                buttons[0].click();
                const bengali = state();
                buttons[0].click();
                return [buttons.length, english, bengali, state()];
            })()`);
            const english = ['BN', 'en', 'Home', 'Request Blood'];
            assert.deepEqual(languages, [1, english, ['EN', 'bn', 'হোম', 'রক্তের আবেদন'], english], `Language switch on ${route}`);
        }
        if (route === '/pages/pdf.html') {
            await waitFor('!document.body.classList.contains("loading") && !document.querySelector("#not-logged-in").classList.contains("hidden")');
            assert.equal(await evaluate('document.querySelector("#not-logged-in h2").textContent'), 'Admin Access Required');
        }
        if (route === '/pages/events.html') {
            assert.equal(await evaluate('document.querySelector("label[for=event-search]").textContent'), 'Search events');
        }
        if (process.env.TEST_QR_CDN === '1' && route === '/pages/donor-card.html') {
            await waitFor('document.querySelector("#dc-name")?.textContent === "FIXTURE DONOR" && !document.body.classList.contains("loading")');
            assert.ok(await evaluate('!!document.querySelector(".dc-footer canvas.dc-verification")'));
            const nextDate = await evaluate('document.querySelector("#dc-next-eligible").textContent');
            assert.equal(nextDate, '28/02/2100');
            await evaluate(`(async () => {
                const file = await (await fetch('/image/blood-drop.png')).blob();
                const transfer = new DataTransfer();
                transfer.items.add(new File([file], 'photo.png', { type: 'image/png' }));
                const input = document.querySelector('#dc-photo-input');
                input.files = transfer.files;
                input.dispatchEvent(new Event('change'));
                const draw = CanvasRenderingContext2D.prototype.fillText;
                window.__cardText = [];
                CanvasRenderingContext2D.prototype.fillText = function(...args) {
                    window.__cardText.push(args[0]);
                    return draw.apply(this, args);
                };
                HTMLAnchorElement.prototype.click = function() {
                    window.__cardDownloaded = this.href.startsWith('data:image/png') && this.download.endsWith('.png');
                };
            })()`);
            await waitFor('document.querySelector("#dc-download-btn:enabled")');
            await evaluate('document.querySelector("#dc-download-btn").click()');
            await waitFor('window.__cardDownloaded');
            assert.ok((await evaluate('window.__cardText')).includes(nextDate), 'Downloaded card must match the preview date');
        }
        if (route === '/pages/search.html') {
            const eagerAdminModules = await evaluate('JSON.stringify(performance.getEntriesByType("resource").map(item => item.name).filter(name => /(?:pdf-report|blood-request-admin)\.js/.test(name)))');
            assert.equal(eagerAdminModules, '[]', 'Public search should not download admin-only modules');
        }
        const skipTarget = await evaluate(`(() => {
            const main = document.querySelector('main');
            const link = document.querySelector('.home-skip-link, .verify-skip-link, .offline-skip-link');
            return { ok: !main || Boolean(link && link.hash === '#' + main.id && main.hasAttribute('tabindex')),
                path: location.pathname, main: main && { id:main.id, tabindex:main.getAttribute('tabindex') },
                link: link && { className:link.className, href:link.getAttribute('href') },
                scripts:[...document.querySelectorAll('script[type=module]')].map(script=>script.src) };
        })()`);
        assert.ok(skipTarget.ok, `${route} is missing a keyboard skip-to-content link: ${JSON.stringify(skipTarget)}`);
        if (route === '/') {
            await waitFor('document.querySelector("#lives-helped-count")?.dataset.countTo === "10"');
            const banner = await evaluate(`(() => {
                const toggle = document.querySelector('#navbar-language');
                const card = document.querySelector('.home-emergency-banner');
                const copy = () => [...card.querySelectorAll('p, h2, a')].map(el => el.textContent.trim());
                toggle.click();
                const bn = copy();
                toggle.click();
                const links = [...card.querySelectorAll('a')].map(a => [a.getAttribute('href'), !!a.querySelector('i')]);
                return { bn, en: copy(), links };
            })()`);
            assert.deepEqual(banner.bn, ['জরুরি ভিত্তিতে রক্ত প্রয়োজন?', 'আরবিসির জন্য আবেদন করুন ও নিরাপদে আবেদনের অগ্রগতি দেখুন', 'রক্তের আবেদন করুন', 'আবেদনের অবস্থা দেখুন']);
            assert.deepEqual(banner.en, ['Need blood urgently?', 'Submit and securely track an RBC blood request', 'Request Blood', 'Track Request']);
            assert.deepEqual(banner.links, [['pages/request-blood.html', true], ['pages/request-blood.html#track-request', true]]);
            for (let attempt = 0; attempt < 25 && await evaluate('document.body.classList.contains("loading")'); attempt++) await delay(100);
            const homePreloader = await evaluate('({loading:document.body.classList.contains("loading"),finishing:document.querySelector("#page-loader")?.dataset.finishing,ready:document.readyState,linkVisible:getComputedStyle(document.querySelector(".home-skip-link")).visibility,scripts:[...document.querySelectorAll("script[type=module]")].map(s=>s.src),resources:performance.getEntriesByType("resource").filter(r=>r.name.includes("home-preloader")||r.name.includes("preloader.js")).map(r=>({name:r.name,duration:r.duration,size:r.transferSize}))})');
            if (homePreloader.loading) console.log(`Homepage preloader still active during keyboard audit: ${JSON.stringify({ ...homePreloader, runtimeExceptions, consoleErrors })}`);
        }
        if (route === '/offline.html') {
            await evaluate('document.activeElement.blur()');
            await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
            await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
            const firstTab = await evaluate('({ tag: document.activeElement.tagName, className: document.activeElement.className })');
            assert.ok(firstTab.className === 'offline-skip-link', `The first keyboard Tab should reach skip-to-content: ${JSON.stringify(firstTab)}`);
        }
        for (const width of [320, 390, 768, 1024, 1440]) {
            await cdp('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
            const measured = await evaluate('({ width: innerWidth, scroll: document.documentElement.scrollWidth })');
            assert.ok(measured.scroll <= measured.width + 2, `${route} overflow: ${JSON.stringify(measured)}`);
            if (hasNavbar) {
                const readable = await evaluate(`(() => {
                    const button = document.querySelector('#navbar-language');
                    const brand = document.querySelector('.navbar-brand');
                    const rect = button.getBoundingClientRect();
                    return rect.width >= 40 && rect.height >= 40 && rect.left >= 0 && rect.right <= innerWidth &&
                        getComputedStyle(button).color === getComputedStyle(brand).color;
                })()`);
                assert.ok(readable, `Language toggle should be visible in the navbar accent color on ${route} at ${width}px`);
            }
            if (route === '/') {
                const placement = await evaluate(`(() => {
                    const rect = selector => document.querySelector(selector).getBoundingClientRect();
                    const language = rect('#navbar-language');
                    const profile = rect(innerWidth >= 1024 ? '#login-btn' : '#mobile-profile-btn');
                    return language.width >= 40 && profile.width > 0 && language.right < profile.left &&
                        Math.abs(language.top - profile.top) < 2 && rect('#desktop-nav-menu').right < language.left;
                })()`);
                assert.ok(placement, `Language button must be visible immediately left of profile at ${width}px`);
            }
        }
    }
    for (const page of ['certificate', 'donor', 'donor-card']) {
        await navigate(`/pages/${page}.html?fixture-read-error`, 'document.querySelector("main [role=alert]")?.textContent.includes("donor profile") && !document.body.classList.contains("loading")');
    }
    await navigate('/pages/pdf.html?fixture-admin', 'document.querySelector("#pdf-content:not(.hidden) #pdf-generate-btn:enabled") && !document.body.classList.contains("loading")');
    const pdfSummary = await evaluate(`(() => {
        const form = document.querySelector('[data-donation-report]');
        form.elements.year.value = '2024';
        form.elements.month.value = '03';
        form.dispatchEvent(new Event('change'));
        return ['pdf-period', 'pdf-total-count', 'pdf-unique-donors', 'pdf-blood-groups']
            .map(id => document.getElementById(id).textContent);
    })()`);
    assert.deepEqual(pdfSummary, ['March 2024', '1', '1', '1']);
    await viewports('Admin PDF report');
    if (process.env.TEST_QR_CDN === '1') {
        await evaluate(`(async () => {
            const { loadJsPdf } = await import('/assets/js/features/documents/pdf-report.js?v=14');
            const Pdf = await loadJsPdf();
            window.__downloads = [];
            Pdf.API.save = function (name) {
                if (this.output().startsWith('%PDF-')) window.__downloads.push(name);
            };
            document.querySelector('#pdf-generate-btn').click();
        })()`);
        await waitFor('window.__downloads.length === 1');
        await evaluate('document.querySelector("[data-report-all-time]").click()');
        await waitFor('window.__downloads.length === 2');
        assert.deepEqual(await evaluate('window.__downloads'), ['monthly-donation-report-march-2024.pdf', 'all-time-donation-report.pdf']);
    }
    await navigate('/pages/admin.html', 'document.querySelector(".admin-errors-open") && !document.body.classList.contains("loading")');
    await waitFor('performance.getEntriesByType("resource").some(entry => entry.name.includes("pdf-report.js"))');
    await waitFor('window.__fixtureSubscriptions.some(([path]) => path === "bloodRequests")');
    assert.deepEqual(await evaluate('window.__fixtureSubscriptions.filter(([path]) => ["bloodRequests","adminNotifications","feedback"].includes(path))'),
        [['bloodRequests', 'status', 'Pending'], ['adminNotifications', 'read', false]]);
    await evaluate('document.querySelector(".admin-errors-open").click()');
    await waitFor('document.querySelector("#admin-errors li")?.textContent.includes("TypeError")');
    assert.ok(await evaluate('document.querySelector("#admin-errors [role=status]").textContent.includes("Browser: 2")'));
    await viewports('Error dashboard');
    for (const [action, target] of [['resolved','resolved'], ['open','open'], ['ignored','ignored'], ['open','open']]) {
        await evaluate('document.querySelector("#admin-errors [data-state=' + action + ']").click()');
        await waitFor('document.querySelector("#admin-errors [data-refresh]:enabled") && !document.querySelector("#admin-errors [data-id]")');
        assert.equal(issue.status, target);
        await evaluate('document.querySelector("#admin-errors [data-view=' + target + ']").click()');
        await waitFor('!!document.querySelector("#admin-errors [data-id=issue]")');
    }
    await evaluate('document.querySelector("#admin-errors [data-view=performance]").click()');
    await waitFor('document.querySelector("#admin-errors li")?.textContent.includes("427")');
    await evaluate('document.querySelector("#admin-errors [data-close]").click()');
    async function updateWebsite(maintenance, announcement) {
        await evaluate('document.querySelector(".admin-site-open").click()');
        await waitFor('!!document.querySelector("#admin-site[open] form")');
        await evaluate(`{
            window.confirm = () => true;
            const form = document.querySelector('#admin-site form');
            form.elements.maintenance.checked = ${maintenance};
            form.elements.announcement.checked = ${announcement};
            form.elements.en.value = 'Test <b>notice</b>';
            form.elements.bn.value = 'নতুন ঘোষণা';
            form.requestSubmit();
        }`);
        await waitFor('document.querySelector("#admin-site [role=status]").textContent.startsWith("Saved")');
        assert.equal(site.maintenance, maintenance);
        await evaluate('document.querySelector("#admin-site [data-close]").click()');
    }
    await updateWebsite(false, true);
    const script = await cdp('Page.addScriptToEvaluateOnNewDocument', {source:'Math.random = () => 0.1;'});
    await navigate('/pages/about.html?test=private', '!!document.querySelector("#bdc-notice span") && !document.body.classList.contains("loading")');
    await cdp('Page.removeScriptToEvaluateOnNewDocument', {identifier:script.identifier});
    assert.equal(await evaluate('document.querySelector("#bdc-notice span").textContent'), 'Test <b>notice</b>');
    assert.equal(await evaluate('!!document.querySelector("#bdc-notice b")'), false);
    await evaluate('document.querySelector("#navbar-language").click()');
    await waitFor('document.querySelector("#bdc-notice span").textContent === "নতুন ঘোষণা"');
    await evaluate('document.querySelector("#bdc-notice button").click();document.querySelector("#navbar-language").click()');
    assert.equal(await evaluate('!!document.querySelector("#bdc-notice")'), false);
    await navigate('/pages/admin.html', 'document.querySelector(".admin-site-open") && !document.body.classList.contains("loading")');
    assert.ok(performanceSamples.some(row => row.page === 'about' && row.load >= 0));
    assert.ok(performanceSamples.every(row => Object.keys(row).every(k => ['page','load','ttfb','lcp','fcp'].includes(k))));
    await updateWebsite(true, true);
    await navigate('/', '!!document.querySelector("#bdc-maintenance[open]")');
    await viewports('Maintenance');
    assert.equal(await evaluate('document.querySelector("#bdc-maintenance [data-message]").textContent'), 'Test <b>notice</b>');
    site = {...site, maintenance:false, revision:site.revision+1};
    await evaluate('document.querySelector("#bdc-maintenance button").click()');
    await waitFor('!document.querySelector("#bdc-maintenance") && !!document.querySelector("#bdc-notice")');
    site = {...site, maintenance:true, revision:site.revision+1};
    await evaluate('window.dispatchEvent(new Event("online"))');
    await waitFor('!!document.querySelector("#bdc-maintenance[open]")');
    await evaluate('document.querySelector("#bdc-maintenance a[href*=admin-login]").click()');
    await waitFor('document.querySelector(".donation-guide-page:not(.loading) #login-modal:not(.hidden)") && !document.querySelector("#bdc-maintenance")');
    await evaluate(`{
        window.__fixtureDatabaseData['admins/fixture'] = true;
        document.querySelector('#login-email').value = 'admin@example.test';
        document.querySelector('#login-password').value = 'fixture-only';
        document.querySelector('#login-form').requestSubmit();
    }`);
    await waitFor('document.querySelector(".admin-site-open") && !document.body.classList.contains("loading")');
    await updateWebsite(false, false);
    await navigate('/pages/admin-committee.html', 'document.querySelector(".admin-bin-open") && !document.body.classList.contains("loading")');
    await choosePhoto('#committee-photo-input');
    await waitFor('document.querySelector("#committee-photo-note")?.textContent.startsWith("Ready:")');
    assert.ok(await evaluate('document.querySelector("#committee-photo-preview img").src.length < 140000'));

    await navigate('/pages/admin-search.html', 'window.__fixtureSubscriptions?.some(([path]) => path === "admins") && !document.body.classList.contains("loading")');
    await evaluate(`{
        const data = window.__fixtureDatabaseData;
        const base = data['donors/fixture'];
        data.donors = {
            admin: {...base, role:'admin'}, owner: {...base, role:'admin', donorId:'BDC-302'},
            legacy: {...base, donorId:'BDC-303'}, member: {...base, donorId:'BDC-304', isVerifiedAdmin:true}
        };
        data.admins = {legacy:true};
        data.superAdmins = {owner:true};
        document.querySelector('#search-blood').value = 'A+';
        for (const path of ['donors','admins','superAdmins']) window.__notifyFixturePath(path);
    }`);
    await waitFor('document.querySelectorAll("#search-results .donor-card").length === 4');
    assert.equal(await evaluate('document.querySelectorAll("#search-results .donor-admin-avatar .admin-verified-badge").length'), 3);
    await evaluate('window.__fixtureDatabaseData.admins = {}; window.__notifyFixturePath("admins")');
    await waitFor('document.querySelectorAll("#search-results .donor-admin-avatar").length === 2');
    await viewports('Admin donor search');
    assert.equal(await evaluate(`new Set(['blood', 'district', 'upazila'].map(id =>
        getComputedStyle(document.querySelector('#search-' + id)).fontSize)).size`), 1);
    // Donations arriving after the donors must refresh the counts already on screen.
    await evaluate(`{
        window.__fixtureDatabaseData.recentDonations = {
            first: {donorId:'BDC-303', date:'2024-01-01'}, second: {donorId:'303', date:'2024-05-01'}
        };
        window.__notifyFixturePath('recentDonations');
    }`);
    await waitFor(`[...document.querySelectorAll('#search-results .donor-card')][1].querySelector('.donor-donation-count').textContent === '2'`);
    await navigate('/pages/admin-members.html', 'document.querySelector(".admin-bin-open") && !document.body.classList.contains("loading")');
    await evaluate(`{
        const base = window.__fixtureDatabaseData['donors/fixture'];
        window.__fixtureDatabaseData.donors = {
            fixture: base,
            second: {...base, donorId: 'BDC-302', phone: '+88' + base.phone, email: 'second@example.org'},
            third: {...base, donorId: 'BDC-303', phone: '01800000000', email: 'third@example.org'}
        };
        window.__notifyFixturePath('donors');
    }`);
    await waitFor('document.querySelector("#admin-duplicate-toggle output").textContent === "2"');
    await evaluate(`{
        window.__fixtureDatabaseData.recentDonations.singleSecond = {donorId:'BDC-302', date:'2024-05-01', bloodGroup:'A+'};
        window.__notifyFixturePath('recentDonations');
    }`);
    await waitFor('document.querySelector(".admin-member-card:has([data-member-id=second]) .profile-earned-badge")?.dataset.milestone === "1"');
    assert.equal(await evaluate('document.querySelectorAll(".admin-member-card:has([data-member-id=second]) .profile-earned-badge").length'), 1);
    await evaluate('document.querySelector("#admin-duplicate-toggle").click()');
    assert.equal(await evaluate('document.querySelectorAll("#admin-members-list .admin-member-card").length'), 2);
    assert.ok(await evaluate('document.querySelector(".member-duplicate-note").textContent.includes("Same phone")'));
    await viewports('Duplicate review');
    await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false });
    assert.ok(await evaluate(`(() => {
        const panel = document.querySelector('.admin-member-search-panel');
        const hint = document.querySelector('.admin-member-search-panel__hint');
        const title = document.querySelector('.admin-member-search-panel__title');
        const duplicates = document.querySelector('.member-duplicate-filter');
        return hint.scrollWidth <= hint.clientWidth + 1 &&
            title.getBoundingClientRect().right <= panel.getBoundingClientRect().right &&
            duplicates.getBoundingClientRect().right <= panel.getBoundingClientRect().right;
    })()`), 'Member search header and duplicate filter fit on narrow screens');
    await evaluate('document.querySelector(".delete-member-btn[data-member-id=second]").click(); document.querySelector("#delete-confirm").click()');
    await waitFor('!document.querySelector("#delete-confirm").disabled');
    assert.deepEqual(binActions[0]?.body, { type: 'members', id: 'second' });
    await evaluate('document.querySelector(".admin-bin-open").click()');
    await waitFor('document.querySelector("#admin-recycle-bin[open] [data-restore]")');
    await viewports('Recycle Bin');
    assert.ok(await evaluate('document.querySelector("#admin-recycle-bin").scrollWidth <= document.querySelector("#admin-recycle-bin").clientWidth'));
    await evaluate('document.querySelector("#admin-recycle-bin [data-restore]").click()');
    await waitFor('document.querySelector("#admin-recycle-bin [role=status]").textContent.includes("restored")');
    assert.equal(binActions.at(-1).path, '/api/admin/recycle-bin/bin1/restore');
    assert.ok(binActions.every(action => action.token === 'Bearer fixture'));
    await evaluate('document.querySelector("#admin-recycle-bin [data-close]").click(); document.querySelector("#admin-member-search-reset").click()');
    assert.equal(await evaluate('document.querySelectorAll("#admin-members-list .admin-member-card").length'), 3);

    // Role-based, flag-only and Super Admin targets must all be protected.
    await evaluate(`{
        const data = window.__fixtureDatabaseData;
        data.donors.third.role = 'admin';
        data.donors.legacy = {...data.donors.third, role: 'member', donorId: 'BDC-304'};
        data.donors.owner = {...data.donors.third, donorId: 'BDC-305'};
        data.admins = { fixture: true, legacy: true };
        data.superAdmins = { owner: true };
        for (const path of ['donors','admins','superAdmins']) window.__notifyFixturePath(path);
    }`);
    await waitFor('document.querySelector("#admin-members-list").textContent.includes("Super Admin")');
    assert.equal(await evaluate('document.querySelectorAll("#admin-members-list .admin-member-card__name .admin-verified-badge").length'), 4);
    assert.ok(await evaluate(`[...document.querySelectorAll("#admin-members-list .admin-member-card")].every(card =>
        card.querySelector(".admin-verified-badge") ? !card.querySelector(".profile-earned-badge") :
        card.querySelectorAll(".profile-earned-badge").length === 1)`));
    assert.ok(await evaluate(`[...document.querySelectorAll('#admin-members-list .admin-member-card')].every(card =>
        !!card.querySelector('.admin-member-badge--admin') === !!card.querySelector('.admin-verified-badge'))`));
    const editable = () => evaluate('[...document.querySelectorAll(".edit-member-btn")].map(b => b.dataset.memberId).sort()');
    assert.deepEqual(await editable(), ['second']);
    assert.equal(await evaluate('document.querySelectorAll(".demote-member-btn").length'), 0);
    await evaluate('window.__fixtureDatabaseData.superAdmins.fixture = true; window.__notifyFixturePath("superAdmins")');
    await waitFor('document.querySelectorAll(".demote-member-btn").length === 2');
    assert.deepEqual(await editable(), ['legacy', 'second', 'third']);
    assert.equal(await evaluate('document.querySelectorAll(".delete-member-btn").length'), 1);
    await viewports('Super Admin member controls');
    await evaluate('document.querySelector(".edit-member-btn[data-member-id=third]").click()');
    assert.equal(await evaluate('document.querySelector("#admin-member-id").value'), 'third');
    await evaluate('window.__fixtureDatabaseData.superAdmins = {owner:true}; window.__notifyFixturePath("superAdmins")');
    await evaluate('document.querySelector("#admin-member-form").dispatchEvent(new Event("submit", { cancelable:true }))');
    await waitFor('document.querySelector("#admin-member-id").value === ""');
    assert.ok(await evaluate('!window.__fixtureUpdates?.fullName'));
    await navigate('/pages/profile.html?fixture-admin', 'document.querySelector("body.admin-mode #profile-stat-role") && window.__fixtureSubscriptions?.some(([path]) => path === "superAdmins/fixture")');
    await waitFor('document.querySelector("#profile-display-name .admin-verified-badge svg")?.getBoundingClientRect().width > 0');
    assert.deepEqual(await nameBadges(), []);
    await evaluate('window.__fixtureDatabaseData["superAdmins/fixture"] = true; window.__notifyFixturePath("superAdmins/fixture")');
    await waitFor('document.querySelector("#profile-role-badge").textContent.includes("Super Admin") && document.querySelector("#profile-stat-role").textContent === "Super Admin"');
    await viewports('Super Admin profile');
    assert.equal(await evaluate('document.querySelectorAll("#profile-display-name .admin-verified-badge[aria-label]").length'), 1);
    assert.deepEqual(await nameBadges(), []);

    await navigate('/pages/admin-recent.html', 'document.querySelector("#admin-recent-donations-list .admin-event-card")');
    const adminDonationCount = await evaluate('document.querySelector("#admin-recent-donations-list .admin-event-card")?.textContent');
    assert.match(adminDonationCount || '', /Donations by donor:\s*10/, `Admin recent donations should show the donor's full recorded count: ${adminDonationCount}`);
    await evaluate(`{
        window.__fixtureDatabaseData.donors = { other: window.__fixtureDatabaseData['donors/fixture'] };
        window.__notifyFixturePath('donors');
    }`);
    assert.equal(await evaluate('document.querySelectorAll("[data-verify-donation]").length'), 0);
    await evaluate(`{
        const id = document.querySelector('#admin-recent-search');
        document.querySelector('#admin-recent-from').value = '2024-09-01';
        id.value = '301';
        id.dispatchEvent(new Event('input', { bubbles:true }));
    }`);
    assert.equal(await evaluate('document.querySelector("#admin-recent-filter-status").textContent'), '2 of 10 donations');
    await viewports('Recent donation search');
    await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 1, mobile: false });
    assert.equal(await evaluate('getComputedStyle(document.querySelector("#admin-recent-from")).paddingLeft'), '12px', 'Phone styles must not crop the dates');
    await evaluate('document.querySelector("#admin-recent-filters").reset()');
    await waitFor('document.querySelectorAll("#admin-recent-donations-list .admin-event-card").length === 10');
    const addDonation = date => evaluate(`(async () => {
        window.__fixtureUpdates = undefined;
        document.querySelector('#donor-id').value = 'BDC-301';
        document.querySelector('#donor-id').dispatchEvent(new Event('change'));
        document.querySelector('#donation-date').value = '${date}';
        document.querySelector('#admin-recent-donor-form').dispatchEvent(new Event('submit', { cancelable:true }));
        await new Promise(resolve => setTimeout(resolve, 100));
        return window.__fixtureUpdates;
    })()`);
    const older = await addDonation('2023-01-01');
    assert.equal(older['recentDonations/mock'].date, '2023-01-01');
    assert.deepEqual(older['donors/other/totalDonations'], { increment: 1 });
    assert.equal(older['donors/other/lastDonateDate'], '2024-10-01', 'An older entry keeps the latest recorded date');
    const newer = await addDonation('2025-02-01');
    assert.equal(newer['donors/other/lastDonateDate'], '2025-02-01');
    assert.equal(newer['donors/other/lastDonationInfo'].date, '2025-02-01');
    const reportChecks = await evaluate(`(async () => {
        const { getDonationReportData, getDonationReportFilename } = await import(${JSON.stringify(`${origin}/assets/js/features/documents/pdf-report.js?v=14`)});
        const donations = [
            { date: '2026-03-05', donorId: 'BDC-301', bloodGroup: 'A+', totalDonations: 8 },
            { date: '2026-03-20', donorId: 301, bloodGroup: 'A+' },
            { date: '2026-04-02', donorId: 'BDC-301', bloodGroup: 'A+' }
        ];
        const monthly = getDonationReportData(donations, '2026-03');
        const allTime = getDonationReportData(donations);
        return JSON.stringify({
            monthlyEntries: monthly.entries.length,
            monthlyTotalDonations: monthly.totalDonations,
            monthlyDonorCount: monthly.totalsByDonor.get(301),
            allTimeEntries: allTime.entries.length,
            allTimeTotalDonations: allTime.totalDonations,
            allTimeDonorCount: allTime.totalsByDonor.get(301),
            filename: getDonationReportFilename('2026-03')
        });
    })()`);
    assert.deepEqual(JSON.parse(reportChecks), {
        monthlyEntries: 2,
        monthlyTotalDonations: 2,
        monthlyDonorCount: 3,
        allTimeEntries: 3,
        allTimeTotalDonations: 3,
        allTimeDonorCount: 3,
        filename: 'monthly-donation-report-march-2026.pdf'
    });
    await navigate('/pages/admin.html?section=requests', 'document.querySelector("#admin-section-requests:not(.hidden)") && document.querySelector("#admin-blood-request-list .admin-request-card")');
    assert.equal(await evaluate('document.documentElement.dataset.adminInitialDataReady'), 'true');
    assert.deepEqual(await evaluate('window.__fixtureSubscriptions.filter(([path]) => ["donors","recentDonations","events","feedback"].includes(path))'), []);
    const requestedAdminModules = await evaluate('JSON.stringify(performance.getEntriesByType("resource").map(item => item.name).filter(name => /(?:pdf-report|blood-request-admin)\.js/.test(name)))');
    assert.ok(!requestedAdminModules.includes('pdf-report.js') && requestedAdminModules.includes('blood-request-admin.js?v=10'), `Request section should load request tools without the PDF dashboard: ${requestedAdminModules}`);
    await evaluate(`{
        const search = document.querySelector('#admin-request-search');
        search.value = 'NO-SUCH-REQUEST'; search.dispatchEvent(new Event('input', { bubbles: true }));
    }`);
    await waitFor('document.querySelector("#admin-blood-request-list .admin-request-empty")');
    await evaluate('document.querySelector("#admin-request-reset").click()');
    await waitFor('document.querySelector("#admin-blood-request-list .admin-request-card")');
    await evaluate(`window.confirm = () => true;
        document.querySelector('[data-request-action="status"][data-next-status="Verified"]').click();`);
    for (let attempt = 0; attempt < 50 && !bloodRequestStatusChanges.length; attempt++) await delay(100);
    assert.equal(bloodRequestStatusChanges.length, 1, 'Admin status action reaches the protected request API');
    assert.equal(bloodRequestStatusChanges[0].authorization, 'Bearer fixture');
    await evaluate(`window.__fixtureDatabaseData.bloodRequests.fixture.status = 'Verified';
        window.__notifyFixturePath('bloodRequests');`);
    await waitFor('document.querySelector("#admin-blood-request-list .admin-request-status").textContent === "Verified"');

    await navigate('/pages/request-blood.html', 'document.querySelector("#blood-request-form") && document.querySelector("#request-submit")');
    await waitFor('performance.getEntriesByType("resource").some(entry => entry.name.includes("/api/blood-requests/config"))');
    await evaluate(`{
        const form = document.querySelector('#blood-request-form');
        const set = (name, value) => { form.elements.namedItem(name).value = value; };
        form.querySelector('input[name="bloodGroup"][value="O+"]').checked = true;
        set('requiredUnits', '1'); set('urgency', 'Scheduled');
        set('requiredDate', new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date(Date.now() + 86400000)));
        set('requiredTime', '18:00'); set('reason', 'Fixture browser flow');
        set('hospitalName', 'Fixture Hospital'); set('district', 'Rajshahi'); set('hospitalAddress', 'Campus Road');
        set('requesterName', 'Fixture Requester'); set('relationship', 'Family'); set('primaryContact', '01000000000');
        form.elements.consent.checked = true;
    }`);
    await evaluate('document.querySelector("#blood-request-form").requestSubmit()');
    await waitFor('document.querySelector("#blood-request-form [name=primaryContact]").getAttribute("aria-invalid") === "true" && document.querySelector("#request-form-message").textContent.trim().length > 0');
    const slip = await evaluate(`(async () => {
        const { prepareRequisition } = await import('/assets/js/shared/image-compression.js?v=1');
        const pdf = await prepareRequisition(new File(['%PDF-test'], 'slip.pdf', {type:'application/pdf'}));
        const canvas = document.createElement('canvas');
        canvas.width = 2200;
        canvas.height = 1200;
        const ctx = canvas.getContext('2d');
        const pixels = ctx.createImageData(canvas.width, canvas.height);
        for (let i = 0; i < pixels.data.length; i += 65536) crypto.getRandomValues(pixels.data.subarray(i, i + 65536));
        ctx.putImageData(pixels, 0, 0);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        const input = document.querySelector('#requisition-slip');
        const transfer = new DataTransfer();
        transfer.items.add(new File([blob], 'slip.png', {type: 'image/png'}));
        input.files = transfer.files;
        input.dispatchEvent(new Event('change'));
        return [blob.size, atob(pdf.data.split(',')[1])];
    })()`);
    assert.ok(slip[0] > 5 * 1024 * 1024);
    assert.equal(slip[1], '%PDF-test');
    await waitFor('document.querySelector("#requisition-file-name").textContent.includes("→")');
    await evaluate('document.querySelector("#blood-request-form").elements.primaryContact.value = "01712345678"; document.querySelector("#blood-request-form").requestSubmit()');
    await waitFor('document.querySelector("#request-form-message").textContent.includes("Fixture temporary failure") && !document.querySelector("#request-submit").disabled');
    const attachment = bloodRequestAttempts[0].body.requisitionSlip;
    assert.equal(attachment.type, 'image/jpeg');
    assert.equal(attachment.name, 'slip.jpg');
    assert.ok(attachment.size < 2.5 * 1024 * 1024);
    const dimensions = await evaluate(`(async () => {
        const { prepareRequisition } = await import('/assets/js/shared/image-compression.js?v=1');
        const file = document.querySelector('#requisition-slip').files[0];
        const image = new Image();
        image.src = (await prepareRequisition(file)).data;
        await image.decode();
        return [image.width, image.height];
    })()`);
    assert.ok(Math.abs(dimensions[0] / dimensions[1] - 2200 / 1200) < 0.01, 'Do not crop the slip');
    const firstIdempotencyKey = bloodRequestAttempts[0]?.key;
    assert.ok(firstIdempotencyKey, 'Failed request carries an idempotency key');
    await evaluate('document.querySelector("#blood-request-form").requestSubmit()');
    await waitFor('document.querySelector("#request-form-message").textContent.includes("No valid Request ID") && !document.querySelector("#request-submit").disabled');
    assert.equal(await evaluate('document.querySelector("#blood-request-form").elements.hospitalName.value'), 'Fixture Hospital');
    assert.ok(await evaluate('document.querySelector("#request-success").hidden'));
    await evaluate('document.querySelector("#blood-request-form").requestSubmit()');
    await waitFor('!document.querySelector("#request-success").hidden && document.querySelector("#success-request-id").textContent === "BAUET BDC-1234"');
    assert.equal(bloodRequestAttempts.length, 3);
    assert.ok(bloodRequestAttempts.every(attempt => attempt.key === firstIdempotencyKey), 'Retries reuse the original idempotency key');
    await evaluate(`document.querySelector('#tracking-request-id').value = 'BAUET BDC-1234';
        document.querySelector('#request-tracking-form').requestSubmit();`);
    await waitFor('document.querySelector("#tracking-result .status-pill")?.textContent === "Pending"');
    await navigate(`/pages/request-blood.html?track=${legacyRequestId}`, 'document.querySelector("#tracking-result .status-pill")?.textContent === "Fulfilled"');

    await evaluate('document.querySelector("#navbar-language").click()');
    await navigate('/pages/join.html', 'document.querySelector("#gender")?.options[2].textContent === "মহিলা" && !document.body.classList.contains("loading")');
    assert.equal(await evaluate('document.querySelector("#navbar-language").textContent'), 'EN');
    await evaluate(`{
        const form = document.querySelector('#join-form');
        for (const [key, value] of Object.entries({
            fullName:'Fixture Donor', email:'fixture@gmail.com', gender:'Female', phone:'01700000000',
            bloodGroup:'A+', locationDistrict:'Natore', locationUpazila:'Baraigram',
            password:'fixture-password', confirmPassword:'fixture-password'
        })) {
            const field = form.elements.namedItem(key);
            field.value = value;
            field.dispatchEvent(new Event('input', { bubbles:true }));
        }
        form.requestSubmit();
    }`);
    await waitFor('document.querySelector("#email-otp-feedback").textContent === "A verification code was sent."');
    assert.deepEqual(otpRequests[0], { email: 'fixture@gmail.com', name: 'Fixture Donor' });
    await evaluate('const now = Date.now(); Date.now = () => now + 121000;');
    await waitFor('document.querySelector("#email-otp-feedback").textContent.includes("expired") && !document.querySelector("#resend-email-otp").disabled');
    await evaluate('document.querySelector("#resend-email-otp").click()');
    await waitFor('document.querySelector("#email-otp-feedback").textContent.includes("new verification code")');
    assert.deepEqual(otpRequests[1], otpRequests[0]);
    await evaluate('document.querySelector("#email-otp").value="000000"; document.querySelector("#verify-email-otp").click()');
    await waitFor('document.querySelector("#email-otp-feedback")?.textContent.includes("could not be confirmed")');
    assert.equal(await evaluate('sessionStorage.getItem("fixture-registration")'), null);
    await evaluate('document.querySelector("#email-otp").value="123456"; document.querySelector("#verify-email-otp").click()');
    await waitFor('location.pathname === "/pages/profile.html" && document.querySelector("label[for=profile-department]")?.textContent === "বিভাগ"');
    const saved = JSON.parse(await evaluate('sessionStorage.getItem("fixture-registration")'));
    assert.equal(saved.gender, 'Female');
    assert.equal(saved.isPhoneHidden, true);
    assert.equal(saved.donorId, 'BDC-301');
    assert.deepEqual(runtimeExceptions, [], `Uncaught browser exceptions: ${runtimeExceptions.join('; ')}`);
    assert.deepEqual([...assetErrors], []);
    console.log(`Passed ${routes.length} routes at 5 widths with site headers, BN/EN navigation, chatbot placement, Bengali signup and OTP, blood request retry/tracking, duplicate review, recycle and restore, image compression, scoped reads, error triage, performance, announcements, maintenance recovery, offline access, admin actions, PDF controls, document loading, keyboard navigation, push, email and pagination.`);
    if (consoleErrors.length) console.log(`Console error diagnostics (${consoleErrors.length}):\n${consoleErrors.join('\n')}`);
    }
} finally {
    socket?.close();
    chrome?.kill();
    server.close();
    await delay(200);
    await rm(browserDir, { recursive: true, force: true }).catch(() => {});
}
