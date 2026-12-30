import { checkPushAccount, useTabAlerts } from '../profile/push-notifications.js?v=1';
import { donorApi } from "./donor-api.js";
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { onValue, ref, runTransaction, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

const ACTIVITY_WRITE_INTERVAL_MS = 15 * 60 * 1000;
const ACTIVITY_CHECK_INTERVAL_MS = 60 * 1000;
const trackedDatabases = new WeakSet();

export function initDonorActivity(database) {
    if (trackedDatabases.has(database)) return;
    trackedDatabases.add(database);

    const auth = getAuth(database.app);
    let session;
    let connected = false;
    let serverTimeOffset = 0;

    function needsUpdate(donor) {
        // Donor availability does not determine whether an account can use the site.
        if (!donor || typeof donor !== 'object') return false;
        const lastActive = new Date(donor.lastActiveAt ?? '').getTime();
        const age = Date.now() + serverTimeOffset - lastActive;
        return !Number.isFinite(age) || age >= ACTIVITY_WRITE_INTERVAL_MS || age < -ACTIVITY_WRITE_INTERVAL_MS;
    }

    function recordActivity() {
        const current = session;
        if (!current || current.saving || !connected || document.visibilityState !== 'visible' ||
            !needsUpdate(current.donor)) return;

        current.saving = true;
        // Recheck the current record on retry so a concurrent edit or deletion is never overwritten.
        runTransaction(current.ref, donor => {
            if (session !== current || auth.currentUser?.uid !== current.uid || !needsUpdate(donor)) return;
            return { ...donor, lastActiveAt: serverTimestamp() };
        }, { applyLocally: false }).catch(error => {
            console.warn('Could not record donor activity:', error.code || error.name);
        }).finally(() => {
            current.saving = false;
        });
    }

    async function reportDevice(user) {
        try {
            let device = localStorage.getItem('bdc-device-id');
            if (!device) { device = crypto.randomUUID(); localStorage.setItem('bdc-device-id', device); }
            const token = await user.getIdTokenResult();
            const sessionId = `${user.uid}:${token.authTime}`;
            if (sessionStorage.getItem('bdc-reported-session') === sessionId) return;
            await donorApi('donor/session', user, { device });
            sessionStorage.setItem('bdc-reported-session', sessionId);
        } catch (error) { console.warn('Could not check browser sign-in:', error.message); }
    }
    window.addEventListener('online', () => { if (auth.currentUser) reportDevice(auth.currentUser); });
    let stopAlerts;
    function watchBrowserAlerts(user) {
        return onValue(ref(database, `donorAlerts/${user.uid}`), async snapshot => {
            if (!useTabAlerts() || !('Notification' in window) || Notification.permission !== 'granted' || !navigator.serviceWorker?.controller) return;
            for (const [id, alert] of Object.entries(snapshot.val() || {})) {
                if (alert.read || auth.currentUser?.uid !== user.uid) continue;
                const tag = `bdc-alert-${user.uid}-${id}`;
                try {
                    if (localStorage.getItem(tag)) continue;
                    const registration = await navigator.serviceWorker.ready;
                    if (auth.currentUser?.uid !== user.uid) return;
                    localStorage.setItem(tag, 'shown');
                    await registration.showNotification(alert.type === 'login' ? 'New browser sign-in' : 'Donation reminder', {
                        body: 'Open your BAUET BDC profile to review this notification.',
                        icon: '/image/pwa-192.png', tag, data: { url: '/pages/profile.html' }
                    });
                } catch (_) { localStorage.removeItem(tag); }
            }
        }, () => {});
    }
    onAuthStateChanged(auth, user => {
        checkPushAccount(user);
        stopAlerts?.();
        session?.stop();
        session = undefined;
        if (!user) return;
        reportDevice(user);
        stopAlerts = watchBrowserAlerts(user);

        const current = { uid: user.uid, ref: ref(database, `donors/${user.uid}`) };
        session = current;
        // Keep this reference synced so the transaction starts with the member's actual record.
        current.stop = onValue(current.ref, snapshot => {
            current.donor = snapshot.val();
            if (session === current) recordActivity();
        }, () => { current.donor = null; });
    });

    onValue(ref(database, '.info/serverTimeOffset'), snapshot => {
        serverTimeOffset = snapshot.val() || 0;
    });
    onValue(ref(database, '.info/connected'), snapshot => {
        connected = snapshot.val() === true;
        if (connected) recordActivity();
    });

    document.addEventListener('visibilitychange', recordActivity);
    window.addEventListener('pageshow', recordActivity);
    window.setInterval(recordActivity, ACTIVITY_CHECK_INTERVAL_MS);
}
