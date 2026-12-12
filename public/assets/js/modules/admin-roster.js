import { onValue, ref } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { t } from './language-ui.js?v=8';
import { escapeHtml } from './utils.js?v=1';

export function watchAdminRoster(database, getDonorData, onFlagsChange, onCountsChange) {
    const list = document.getElementById('admin-roster-list');
    const count = document.getElementById('admin-roster-count');
    const status = document.getElementById('admin-roster-status');
    const showRoster = Boolean(list && count && status);
    let flagStatus = 'loading';
    let flaggedIds = [];

    function showStatus(key) {
        status.hidden = !key;
        status.dataset.i18n = key;
        status.textContent = key ? t(key) : '';
    }

    function render() {
        const { donors, donorStatus } = getDonorData();
        if (flagStatus === 'loading' || donorStatus === 'loading') return;

        const profiles = new Map((donorStatus === 'ready' ? donors : []).map(donor => [donor.id, donor]));
        const administratorIds = new Set(flaggedIds);
        profiles.forEach(donor => {
            if (donor.role === 'admin') administratorIds.add(donor.id);
        });
        const incomplete = flagStatus === 'error' || donorStatus === 'error';
        if (incomplete) {
            onCountsChange({ donors: '—', admins: '—' });
        } else {
            const memberCount = donors.filter(donor => !administratorIds.has(donor.id)).length;
            onCountsChange({ donors: memberCount, admins: administratorIds.size });
        }
        if (!showRoster) return;

        const unlinkedIds = donorStatus === 'ready'
            ? flaggedIds.filter(id => !profiles.has(id)).sort()
            : [];
        list.innerHTML = unlinkedIds.map(id => `
            <li>
                <strong data-i18n="adminRosterUnlinked">${t('adminRosterUnlinked')}</strong>
                <span>${escapeHtml(id)}</span>
            </li>`).join('');
        list.hidden = !unlinkedIds.length;

        count.textContent = String(administratorIds.size);
        count.hidden = incomplete;
        if (flagStatus === 'error' && donorStatus === 'error') {
            showStatus('adminListLoadError');
        } else if (incomplete) {
            showStatus('adminRosterIncomplete');
        } else {
            showStatus(administratorIds.size ? '' : 'adminRosterEmpty');
        }
    }

    const unsubscribe = onValue(ref(database, 'admins'), snapshot => {
        flaggedIds = Object.entries(snapshot.val() || {})
            .filter(([, enabled]) => enabled === true)
            .map(([id]) => id);
        flagStatus = 'ready';
        onFlagsChange(flaggedIds);
        render();
    }, () => {
        flaggedIds = [];
        flagStatus = 'error';
        onFlagsChange(flaggedIds);
        render();
    });

    return {
        render,
        stop() {
            unsubscribe();
            onFlagsChange([]);
            onCountsChange({ donors: '—', admins: '—' });
            if (!showRoster) return;
            list.replaceChildren();
            list.hidden = true;
            count.hidden = true;
            showStatus('adminRosterLoading');
        }
    };
}
