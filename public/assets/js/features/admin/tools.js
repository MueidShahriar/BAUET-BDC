import state from '../../core/state.js';
import { adminListStatus } from './admin.js?v=30';
import { showModalMessage } from '../../shared/modals.js';
import { adminSection, markInitialAdminDataReady } from './workspace.js';
import { database, auth } from '../../core/firebase-client.js';
import { ref, onValue, update, query, orderByChild, equalTo } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

let donationReport;
function syncDonationReport() {
    donationReport?.setDonations(
        state.currentUser && state.currentUserRole === 'admin' &&
        adminListStatus.recent === 'ready'
            ? state.recentDonationsList : null
    );
}

function loadDonationReport() {
    const form = document.querySelector('[data-donation-report]');
    if (!form || donationReport) return;
    import('../documents/pdf-report.js?v=14')
        .then(({ initDonationReport }) => {
            donationReport = initDonationReport(form, {
                onError: message => showModalMessage('success-modal', message, 'Error')
            });
            syncDonationReport();
        })
        .catch(error => console.error('Failed to load the donation report tools:', error));
}

function loadBloodRequestAdmin() {
    if (!document.getElementById('admin-section-requests') || (adminSection && adminSection !== 'requests')) return;
    import('../requests/blood-request-admin.js?v=10')
        .then(({ initBloodRequestAdmin }) => initBloodRequestAdmin({
            database, auth, ref, onValue, update, query, orderByChild, equalTo,
            overview: !adminSection, onReady: () => markInitialAdminDataReady('requests')
        }))
        .catch(error => {
            markInitialAdminDataReady('requests');
            console.error('Failed to load blood request administration:', error);
            const list = document.getElementById('admin-blood-request-list');
            if (list) list.innerHTML = '<div class="admin-request-empty admin-request-empty--error" role="alert"><strong>Could not open blood request management.</strong><span>Please refresh the dashboard and try again.</span></div>';
        });
}

export { syncDonationReport, loadBloodRequestAdmin, loadDonationReport };
