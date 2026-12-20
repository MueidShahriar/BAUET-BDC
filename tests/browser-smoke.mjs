import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';

// All Firebase traffic is replaced with a local deterministic fixture; tests never
// sign into, write to or require credentials for the production Firebase project.
const donor = { uid: 'fixture', email: 'fixture@example.test', fullName: 'Fixture Donor', donorId: 'BDC-301', role: 'member', gender: 'Male', bloodGroup: 'A+', phone: '01700000000', location: 'Campus', lastDonateDate: '2024-06-01', totalDonations: 10 };
const history = Array.from({ length: 10 }, (_, i) => ({ donorId: donor.donorId, date: `2024-${String(i + 1).padStart(2, '0')}-01`, location: 'Campus', bloodGroup: 'A+' }));
const donors = Array.from({ length: 45 }, (_, i) => ({ ...donor, donorId: `BDC-${301 + i}`, fullName: `Fixture Donor ${i + 1}`, availableForDonation: i !== 0 }));
const documentId = 'a'.repeat(36);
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
        const auth = {currentUser: user};
        export const getAuth = () => auth;
        export const onAuthStateChanged = (a, fn) => {queueMicrotask(() => fn(user)); return () => {};};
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
    'firebase-database.js': `const profile=${JSON.stringify(donor)}; const data={ 'donors/fixture':profile,'admins/fixture':false,'.info/connected':true,'.info/serverTimeOffset':0,'donorAlerts/fixture':{one:{type:'login',createdAt:Date.now(),read:false}}}; const db={app:{}}; const snap=v=>({val:()=>v??null,exists:()=>v!=null}); export const getDatabase=()=>db,ref=(db,path)=>({path}),onValue=(r,fn)=>{queueMicrotask(()=>fn(snap(data[r.path])));return ()=>{};},get=async r=>snap(data[r.path]),update=async(r,v)=>{Object.assign(data[r.path]||{},v);window.__fixtureUpdates={...window.__fixtureUpdates,...v};},set=async(r,v)=>{data[r.path]=v;},remove=async()=>{},runTransaction=async(r,fn)=>({snapshot:snap(fn(data[r.path])),committed:true}),serverTimestamp=()=>Date.now(),onDisconnect=()=>({remove:async()=>{}}),query=r=>r,orderByChild=x=>x,equalTo=x=>x,limitToLast=x=>x,push=()=>({key:'mock'});`,
    'firebase-app-check.js': `export const initializeAppCheck=()=>({}),ReCaptchaV3Provider=class{},getToken=async()=>({token:'fixture'});`,
    'firebase-analytics.js': `export const getAnalytics=()=>({}),isSupported=async()=>false;`
};
const publicRoot = resolve('public');
const pushRegistrations = [];
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    const json = value => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(value)); };
    if (path === '/api/public/donors') return json(donors);
    if (path === '/api/public/recent-donations') return json(history);
    if (path === '/api/donor/documents') return json({ id: documentId, name: donor.fullName, donorId: donor.donorId, bloodGroup: donor.bloodGroup, total: 10, lastDonation: donor.lastDonateDate, issuedAt: Date.now() });
    if (path === '/api/donor/history') return json({ records: history });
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
    socket.onmessage = event => { const packet = JSON.parse(event.data); if (packet.id) pending.get(packet.id)?.(packet); };
    const cdp = (method, params = {}) => new Promise((resolve, reject) => { const id = ++nextId; pending.set(id, packet => { pending.delete(id); packet.error ? reject(Error(packet.error.message)) : resolve(packet.result); }); socket.send(JSON.stringify({ id, method, params })); });
    const evaluate = async expression => { const response = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (response.exceptionDetails) throw Error(response.exceptionDetails.text); return response.result.value; };
    async function waitFor(expression) {
        for (let i = 0; i < 100; i++) { if (await evaluate(expression)) return; await delay(100); }
        throw Error(`Timed out: ${expression}`);
    }
    await cdp('Page.enable');
    await cdp('Network.enable');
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
    await navigate('/pages/profile.html', 'document.querySelector("#donation-timeline")?.children.length === 8 && !document.querySelector("#profile-upgrades").hidden');
    await viewports('Profile');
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
    await evaluate(`import('/assets/js/modules/push-notifications.js?v=1').then(module => module.checkPushAccount({uid:'different'}))`);
    await waitFor("window.__unsubscribed && localStorage.getItem('bdc-push-owner') === 'off'");
    const reminder = await evaluate(`(async () => {
        const {calendarReminder} = await import('/assets/js/modules/push-notifications.js?v=1');
        const original = HTMLAnchorElement.prototype.click;
        let contents;
        HTMLAnchorElement.prototype.click = function () { contents = fetch(this.href).then(res => res.text()); };
        try { calendarReminder(new Date(2030, 4, 1)); } finally { HTMLAnchorElement.prototype.click = original; }
        return contents;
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
    assert.equal(await evaluate('document.querySelectorAll(".donor-achievement.earned").length'), 3);
    assert.equal(await evaluate('document.querySelectorAll(".donor-chart-column").length'), 12);
    if (process.env.TEST_QR_CDN === '1') {
        const documents = await evaluate(`(async () => {
            const module = await import('/assets/js/modules/certificate.js?v=15');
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
    await navigate('/pages/search.html?bloodGroup=A%2B', 'document.querySelectorAll("#search-results .donor-card").length === 20');
    await viewports('Search');
    assert.equal(await evaluate('getComputedStyle(document.querySelector("#search-blood")).appearance'), 'none');
    await evaluate('document.querySelector(".record-pagination button:last-child").click()');
    await waitFor('document.querySelector(".record-pagination span").textContent.includes("Page 2")');
    await waitFor('!!navigator.serviceWorker.controller');
    await cdp('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await waitFor('!navigator.onLine && document.documentElement.classList.contains("is-offline")');
    await cdp('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await waitFor('navigator.onLine && !document.documentElement.classList.contains("is-offline")');
    await evaluate('navigator.serviceWorker.controller.postMessage({type:"REFRESH_PUBLIC_SHELL"})');
    await waitFor(`(async () => {
        const cacheName = (await caches.keys()).find(name => name.startsWith('bdc-runtime-'));
        return !!cacheName && !!(await caches.match('/offline.html', { cacheName }));
    })()`);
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
    console.log('Passed responsive checks, control alignment, push enrollment and recovery, calendar alarm, verified email changes, preferences, timeline, analytics, pagination and document verification.');
} finally {
    socket?.close();
    chrome?.kill();
    server.close();
    await delay(200);
    await rm(browserDir, { recursive: true, force: true }).catch(() => {});
}
