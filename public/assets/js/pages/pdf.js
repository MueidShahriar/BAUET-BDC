import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getDatabase, ref, onValue } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig } from "../core/firebase-config.js";
import { initVisitorTracker } from "../features/community/visitor-tracker.js?v=3";
import { finishPreloader as hideLoader } from "../shared/layout/preloader.js?v=14";

import { initDonationReport } from "../features/documents/pdf-report.js?v=14";
import { watchAccountRole } from "../features/auth/auth.js?v=27";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const database = getDatabase(app);
initVisitorTracker(database);

const content = document.getElementById('pdf-content');
const access = document.getElementById('not-logged-in');
const status = document.getElementById('pdf-status');
let stopRole;
let stopDonations;
let statusTimer;
const report = initDonationReport(document.querySelector('[data-donation-report]'), {
    onError: message => {
        clearTimeout(statusTimer);
        status.textContent = message;
        status.classList.add('show');
    },
    onSuccess: () => {
        clearTimeout(statusTimer);
        status.textContent = 'PDF generated successfully!';
        status.classList.add('show');
        statusTimer = setTimeout(() => status.classList.remove('show'), 4000);
    },
    onPeriodChange: summary => {
        const [year, month] = summary.period.split('-');
        const label = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' });
        document.getElementById('pdf-period').textContent = label.format(new Date(Date.UTC(Number(year), Number(month) - 1)));
        document.getElementById('pdf-total-count').textContent = summary.entries.length;
        document.getElementById('pdf-unique-donors').textContent = summary.uniqueDonors;
        document.getElementById('pdf-blood-groups').textContent =
            Object.entries(summary.groupCounts).filter(([group, count]) => group !== 'Unknown' && count > 0).length;
    }
});

function showAccessMessage(title, message) {
    hideLoader();
    content.classList.add('hidden');
    access.querySelector('h2').textContent = title;
    access.querySelector('p').textContent = message;
    access.classList.remove('hidden');
}

onAuthStateChanged(auth, user => {
    stopRole?.();
    stopDonations?.();
    stopRole = stopDonations = undefined;
    content.classList.add('hidden');
    access.classList.add('hidden');
    status.classList.remove('show');
    report.setDonations(null);
    if (!user) {
        showAccessMessage("You're not logged in", 'Please log in to generate reports.');
        return;
    }
    stopRole = watchAccountRole(database, ref, onValue, user.uid, {
        onRole(role) {
            if (auth.currentUser?.uid !== user.uid) return;
            if (role !== 'admin') {
                showAccessMessage('Admin Access Required', 'Only admins can generate monthly PDF reports.');
                return;
            }
            stopDonations = onValue(ref(database, 'recentDonations'), snapshot => {
                if (auth.currentUser?.uid !== user.uid) return;
                report.setDonations(Object.values(snapshot.val() || {}).filter(Boolean));
                content.classList.remove('hidden');
                hideLoader();
            }, () => {
                report.setDonations(null);
                showAccessMessage('Donation records unavailable', 'Refresh to try loading the report again.');
            });
        },
        onError() {
            showAccessMessage('Unable to verify admin access', 'Refresh to try loading the report again.');
        }
    });
});
