import { isAdminRoute, adminSection, markInitialAdminDataReady } from '../admin/workspace.js';
import { onValue, ref } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { database } from '../../core/firebase-client.js';

function initCommitteeDashboard() {
    const committeeCountEl = document.getElementById('admin-overview-committee');
    if (committeeCountEl && isAdminRoute && !adminSection) {
        const showCommitteeCount = members => {
            committeeCountEl.textContent = String(Object.keys(members || {}).length);
        };
        // When the database rules refuse the read, count from the site's server instead.
        let countFromServer = null;
        const loadCommitteeCountFromServer = () => {
            countFromServer ??= import('./committee-api.js?v=2');
            countFromServer
                .then(({ fetchCommitteeFromServer }) => fetchCommitteeFromServer())
                .then(committee => showCommitteeCount(committee?.members))
                .catch(error => {
                    console.warn('Committee count unavailable:', error);
                    committeeCountEl.textContent = '—';
                });
        };
        // The committee list is public, so the dashboard card can count it without waiting for the role check.
        onValue(ref(database, 'executiveCommittee/members'), snapshot => showCommitteeCount(snapshot.val()), () => {
            loadCommitteeCountFromServer();
            // Pick up changes made on the committee page when coming back to this tab.
            window.addEventListener('focus', loadCommitteeCountFromServer);
        });
    }

    if (document.body.dataset.adminSection === 'committee') {
        import("./admin-committee.js?v=13")
            .then(({ initAdminCommittee }) => initAdminCommittee({
                database,
                onReady: () => markInitialAdminDataReady('committee')
            }))
            .catch(error => {
                console.error('Failed to load the committee admin:', error);
                markInitialAdminDataReady('committee');
            });
    }
}

export { initCommitteeDashboard };
