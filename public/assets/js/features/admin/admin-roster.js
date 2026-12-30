import { onValue, ref } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { t } from '../../core/i18n/language-ui.js?v=10';
import { escapeHtml } from '../../shared/utils.js?v=1';

export function watchAdminRoster(database, getDonorData, onFlagsChange) {
    const list = document.getElementById('admin-roster-list');
    const count = document.getElementById('admin-roster-count');
    const status = document.getElementById('admin-roster-status');
    const roles = { admins: null, superAdmins: null };
    const failed = new Set();

    function showStatus(key) {
        status.hidden = !key;
        status.dataset.i18n = key;
        status.textContent = key ? t(key) : '';
    }

    function render() {
        if (!list) return;
        const { donors, donorStatus } = getDonorData();
        if (!roles.admins || !roles.superAdmins || donorStatus === 'loading') return;
        const flaggedIds = roles.admins;

        const profiles = new Map((donorStatus === 'ready' ? donors : []).map(donor => [donor.id, donor]));
        const administratorIds = new Set(flaggedIds);
        profiles.forEach(donor => {
            if (donor.role === 'admin') administratorIds.add(donor.id);
        });
        const unlinkedIds = donorStatus === 'ready'
            ? flaggedIds.filter(id => !profiles.has(id)).sort()
            : [];
        list.innerHTML = unlinkedIds.map(id => `
            <li>
                <strong data-i18n="adminRosterUnlinked">${t('adminRosterUnlinked')}</strong>
                <span>${escapeHtml(id)}</span>
            </li>`).join('');
        list.hidden = !unlinkedIds.length;

        const incomplete = failed.size > 0 || donorStatus === 'error';
        count.textContent = String(administratorIds.size);
        count.hidden = incomplete;
        if (failed.size && donorStatus === 'error') {
            showStatus('adminListLoadError');
        } else if (incomplete) {
            showStatus('adminRosterIncomplete');
        } else {
            showStatus(administratorIds.size ? '' : 'adminRosterEmpty');
        }
    }

    function receive(path, snapshot) {
        if (!snapshot) failed.add(path);
        roles[path] = Object.entries(snapshot?.val() || {}).filter(([, value]) => value === true).map(([id]) => id);
        if (!roles.admins || !roles.superAdmins) return;
        onFlagsChange(roles.admins, roles.superAdmins, !failed.size);
        render();
    }
    const subscriptions = Object.keys(roles).map(path =>
        onValue(ref(database, path), snapshot => receive(path, snapshot), () => receive(path)));

    return {
        render,
        stop() {
            subscriptions.forEach(stop => stop());
            onFlagsChange([], [], false);
            if (!list) return;
            list.replaceChildren();
            list.hidden = true;
            count.hidden = true;
            showStatus('adminRosterLoading');
        }
    };
}
