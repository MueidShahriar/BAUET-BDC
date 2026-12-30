import { donorApi } from '../donors/donor-api.js';

const ownerKey = 'bdc-push-owner';
const disabled = 'off';
const supported = () => window.isSecureContext && 'serviceWorker' in navigator &&
    'Notification' in window && 'PushManager' in window;
function owner() {
    try { return localStorage.getItem(ownerKey); } catch { return null; }
}

// Existing permission-only users keep their open-tab alerts until opting in.
// A registered device receives alerts through the worker, not twice via RTDB.
export function useTabAlerts() {
    return !owner();
}

async function removeSubscription(subscription, account) {
    if (!subscription) return;
    const data = subscription.toJSON();
    // Either end can revoke delivery. Don't leave a usable endpoint behind
    // if the phone's provider or our API is temporarily unavailable.
    const removed = await Promise.allSettled([
        subscription.unsubscribe(),
        ...(account && navigator.onLine ? [donorApi('donor/push', account, { subscription: data, remove: true })] : [])
    ]);
    if (removed.every(result => result.status === 'rejected')) throw new Error('Could not unsubscribe');
}

export async function disconnectPush(account) {
    if (!supported() || !owner() || owner() === disabled || (account && owner() !== account.uid)) return;
    const registration = await navigator.serviceWorker.getRegistration();
    if (registration) await removeSubscription(await registration.pushManager.getSubscription(), account);
    localStorage.setItem(ownerKey, disabled);
    if (!registration) return;
    const alerts = await registration.getNotifications();
    alerts.filter(item => item.tag?.startsWith('bdc-')).forEach(item => item.close());
}

export function checkPushAccount(account) {
    const uid = owner();
    if (uid && uid !== disabled && uid !== account?.uid) disconnectPush().catch(() => {});
}

function decodeKey(encoded) {
    const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')), c => c.charCodeAt(0));
}

export function initPushControls(root, getUser) {
    const button = root.querySelector('#donor-browser-notifications');
    const status = root.querySelector('#donor-push-status');
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    let busy = false;

    function render(message) {
        const active = supported() && owner() === getUser()?.uid && Notification.permission === 'granted';
        button.hidden = !supported() || Notification.permission === 'denied';
        button.disabled = busy || !navigator.onLine;
        button.textContent = active ? 'Turn off phone notifications' : 'Enable phone notifications';
        if (ios && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches) {
            status.textContent = 'On iPhone or iPad, use Share → Add to Home Screen, then open the app and enable notifications.';
            button.hidden = true;
        } else if (!supported()) {
            status.textContent = 'Push notifications require a supported browser over HTTPS.';
        } else if (Notification.permission === 'denied') {
            status.textContent = 'Allow notifications in your browser or device settings, then reopen this page.';
        } else if (!navigator.onLine) {
            status.textContent = 'Offline. Pending notifications can arrive after reconnection.';
        } else {
            status.textContent = message || (active
                ? 'Notifications are on for this device. Lock screen visibility depends on your phone settings.'
                : 'Get matching requests, account alerts and website updates even when the site is closed.');
        }
    }

    async function change(enable, restoring = false) {
        const account = getUser();
        if (!account || busy || !supported()) return;
        busy = true;
        let message;
        try {
            if (!enable) {
                render('Turning off notifications…');
                await disconnectPush(account);
                return;
            }
            render('Connecting notifications…');
            if (Notification.permission === 'default' && !restoring) await Notification.requestPermission();
            if (Notification.permission !== 'granted') return;
            const [{ publicKey }, registration] = await Promise.all([
                donorApi('donor/push-key', account),
                Promise.race([navigator.serviceWorker.ready, new Promise((_, reject) =>
                    setTimeout(() => reject(new Error('Worker unavailable')), 10000))])
            ]);
            if (account !== getUser() || (restoring && owner() !== account.uid)) return;
            const applicationServerKey = decodeKey(publicKey);
            let subscription = await registration.pushManager.getSubscription();
            const currentKey = subscription?.options?.applicationServerKey;
            const keyChanged = currentKey && (currentKey.byteLength !== applicationServerKey.length ||
                new Uint8Array(currentKey).some((byte, i) => byte !== applicationServerKey[i]));
            if (subscription && (owner() !== account.uid || keyChanged)) {
                await removeSubscription(subscription);
                subscription = null;
            }
            if (!subscription) {
                subscription = await registration.pushManager.subscribe({
                    userVisibleOnly: true, applicationServerKey
                });
            }
            const result = await donorApi('donor/push', account, { subscription: subscription.toJSON() });
            if (account !== getUser() || (restoring && owner() !== account.uid)) {
                await removeSubscription(subscription, account);
                return;
            }
            if (!result.enabled) throw new Error('Could not register device');
            localStorage.setItem(ownerKey, account.uid);
        } catch {
            message = enable ? 'Could not connect push notifications. Check your connection and retry.'
                : 'Could not disconnect. Check your device notification settings.';
        } finally {
            busy = false;
            render(message);
        }
    }

    function refresh() {
        render();
        if (supported() && navigator.onLine && owner() === getUser()?.uid && Notification.permission === 'granted') {
            change(true, true);
        }
    }
    button.addEventListener('click', () => change(owner() !== getUser()?.uid || Notification.permission !== 'granted'));
    window.addEventListener('online', refresh);
    window.addEventListener('offline', () => render());
    window.addEventListener('storage', event => { if (event.key === ownerKey) render(); });
    return refresh;
}

// Calendar alarms are local to the phone after import, even with no data connection.
export function calendarReminder(date) {
    const start = new Date(date);
    start.setHours(9, 0, 0, 0);
    const stamp = value => value.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const time = stamp(start);
    const calendar = [
        'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BAUET BDC//Donation Reminder//EN',
        'BEGIN:VEVENT', 'UID:bdc-reminder-' + time + '@blood-donation-community.vercel.app',
        'DTSTAMP:' + stamp(new Date()), 'DTSTART:' + time, 'DURATION:PT15M',
        'SUMMARY:BAUET BDC donation reminder', 'DESCRIPTION:Check eligibility with your donation team.',
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:BAUET BDC donation reminder',
        'TRIGGER:PT0S', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''
    ].join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([calendar], { type: 'text/calendar;charset=utf-8' }));
    link.download = 'BAUET-BDC-reminder.ics';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
