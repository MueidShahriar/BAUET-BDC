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

    onAuthStateChanged(auth, user => {
        session?.stop();
        session = undefined;
        if (!user) return;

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
