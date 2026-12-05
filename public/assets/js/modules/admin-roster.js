import { onValue, ref } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { t } from './language-ui.js?v=8';
import { escapeHtml, getTextValue } from './utils.js?v=1';

export function watchAdminRoster(database, getDonorData) {
    const list = document.getElementById('admin-roster-list');
    const count = document.getElementById('admin-roster-count');
    const status = document.getElementById('admin-roster-status');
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

        const rows = Array.from(administratorIds, id => {
            const profile = profiles.get(id);
            return {
                name: getTextValue(profile?.fullName) || getTextValue(profile?.name),
                identifier: getTextValue(profile?.donorId, id)
            };
        });
        rows.sort((a, b) => a.name.localeCompare(b.name) || a.identifier.localeCompare(b.identifier));

        list.innerHTML = rows.map(({ name, identifier }) => `
            <li>
                <strong${name ? '' : ' data-i18n="adminRosterUnlinked"'}>${escapeHtml(name || t('adminRosterUnlinked'))}</strong>
                <span>${escapeHtml(identifier)}</span>
            </li>`).join('');
        list.hidden = !rows.length;

        const incomplete = flagStatus === 'error' || donorStatus === 'error';
        count.textContent = String(rows.length);
        count.hidden = incomplete;
        if (flagStatus === 'error' && donorStatus === 'error') {
            showStatus('adminListLoadError');
        } else if (incomplete) {
            showStatus('adminRosterIncomplete');
        } else {
            showStatus(rows.length ? '' : 'adminRosterEmpty');
        }
    }

    const unsubscribe = onValue(ref(database, 'admins'), snapshot => {
        flaggedIds = Object.entries(snapshot.val() || {})
            .filter(([, enabled]) => enabled === true)
            .map(([id]) => id);
        flagStatus = 'ready';
        render();
    }, () => {
        flaggedIds = [];
        flagStatus = 'error';
        render();
    });

    return {
        render,
        stop() {
            unsubscribe();
            list.replaceChildren();
            list.hidden = true;
            count.hidden = true;
            showStatus('adminRosterLoading');
        }
    };
}
