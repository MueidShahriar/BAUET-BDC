import state from '../../core/state.js';
import { fetchWithLocalFallback } from '../requests/blood-request-api.js?v=4';
import { escapeHtml } from '../../shared/utils.js?v=1';
import { t } from '../../core/i18n/language-ui.js?v=10';

const text = (en, bn) => document.documentElement.lang === 'bn' ? bn : en;
const types = {
    members: ['Member', 'সদস্য'], events: ['Event', 'ইভেন্ট'], donations: ['Donation', 'রক্তদান'],
    feedback: ['Feedback', 'মতামত'], requests: ['Blood request', 'রক্তের আবেদন'],
    committeeMembers: ['Committee member', 'কমিটির সদস্য'], committeePositions: ['Committee position', 'কমিটির পদ']
};

async function request(path = '', method = 'GET', data) {
    const user = state.currentUser;
    if (state.currentUserRole !== 'admin' || !user) throw new Error('Admin sign-in required.');
    const response = await fetchWithLocalFallback('/api/admin/recycle-bin' + path, {
        method, cache: 'no-store',
        headers: { Authorization: 'Bearer ' + await user.getIdToken(), 'Content-Type': 'application/json' },
        body: data ? JSON.stringify(data) : undefined
    }, true);
    const result = await response.json().catch(() => null);
    if (!response.ok || !result || user !== state.currentUser || state.currentUserRole !== 'admin') {
        throw new Error(result?.error || text('Recycle Bin unavailable. Please retry.', 'রিসাইকেল বিন খোলা যায়নি। আবার চেষ্টা করুন।'));
    }
    return result;
}

export async function archiveRecord(type, id) {
    const result = await request('', 'POST', { type, id });
    if (!result.archived) throw new Error('Move could not be confirmed. Refresh the list.');
}

export function initRecycleBin() {
    if (document.getElementById('admin-recycle-bin') || state.currentUserRole !== 'admin') return;
    const dialog = document.createElement('dialog');
    dialog.id = 'admin-recycle-bin';
    dialog.className = 'admin-tools-dialog';
    dialog.setAttribute('aria-labelledby', 'bin-title');
    dialog.innerHTML = `<div class="bin-header">
        <h2 id="bin-title"><i class="fa-solid fa-trash-arrow-up" aria-hidden="true"></i> <span data-i18n="recycleBin">${t('recycleBin')}</span></h2>
        <button type="button" data-close autofocus><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
    </div>
    <div class="bin-tools"><input type="search"><button type="button" data-reload><i class="fa-solid fa-rotate" aria-hidden="true"></i></button></div>
    <p role="status"></p><ul></ul>`;
    document.body.append(dialog);
    const list = dialog.querySelector('ul');
    const status = dialog.querySelector('[role=status]');
    const search = dialog.querySelector('input');
    const close = dialog.querySelector('[data-close]');
    const reload = dialog.querySelector('[data-reload]');
    let items = [];
    let revision = 0;

    function render(notice = '') {
        const query = search.value.trim().toLowerCase();
        const filtered = items.filter(item => [item.label, ...types[item.type]].join(' ').toLowerCase().includes(query));
        status.textContent = notice || (filtered.length
            ? text('Deleted records · ', 'সরানো রেকর্ড · ') + filtered.length
            : items.length ? text('No matches.', 'কোনো মিল নেই।') : text('Recycle Bin is empty.', 'রিসাইকেল বিন খালি।'));
        const date = new Intl.DateTimeFormat(text('en-GB', 'bn-BD'), { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dhaka' });
        list.innerHTML = filtered.map(item => `<li data-entry="${escapeHtml(item.entryId)}">
            <div><small>${text(...types[item.type])}</small><strong>${escapeHtml(item.label)}</strong>
            <time>${date.format(item.deletedAt)}</time></div>
            <div class="bin-actions">
                <button type="button" data-restore><i class="fa-solid fa-rotate-left" aria-hidden="true"></i> ${text('Restore', 'ফেরান')}</button>
                <button type="button" data-purge>${text('Delete forever', 'স্থায়ীভাবে মুছুন')}</button>
            </div></li>`).join('');
    }

    function busy(active) {
        reload.disabled = active;
        search.disabled = active;
        list.querySelectorAll('button').forEach(button => { button.disabled = active; });
        dialog.setAttribute('aria-busy', String(active));
    }

    async function load() {
        const current = ++revision;
        busy(true);
        list.replaceChildren();
        status.textContent = text('Loading…', 'লোড হচ্ছে…');
        try {
            const result = await request();
            if (current !== revision) return;
            if (!Array.isArray(result.items)) throw new Error('Could not load deleted records.');
            items = result.items;
            render();
        } catch (error) {
            if (current === revision) status.textContent = error.message;
        } finally {
            if (current === revision) busy(false);
        }
    }

    list.addEventListener('click', async event => {
        const button = event.target.closest('button');
        if (!button || button.disabled) return;
        const item = items.find(row => row.entryId === button.closest('li').dataset.entry);
        if (!item) return;
        const restore = button.hasAttribute('data-restore');
        if (!restore && !window.confirm(text(
            'Permanently delete “' + item.label + '”? This cannot be undone.',
            '“' + item.label + '” স্থায়ীভাবে মুছবেন? এটি আর ফেরানো যাবে না।'
        ))) return;
        const current = ++revision;
        busy(true);
        status.textContent = text('Saving…', 'সংরক্ষণ হচ্ছে…');
        try {
            const path = '/' + encodeURIComponent(item.entryId);
            const result = await request(restore ? path + '/restore' : path, restore ? 'POST' : 'DELETE');
            if (!(restore ? result.restored : result.purged)) throw new Error('Refresh the Recycle Bin to check this item.');
            if (restore) window.dispatchEvent(new CustomEvent('recycle-restored', { detail: { type: item.type } }));
            if (current !== revision) return;
            items = items.filter(row => row !== item);
            render(restore ? text('Record restored.', 'রেকর্ড ফেরানো হয়েছে।') : text('Permanently deleted.', 'স্থায়ীভাবে মুছে ফেলা হয়েছে।'));
            close.focus();
        } catch (error) {
            if (current === revision) status.textContent = error.message;
        } finally {
            if (current === revision) busy(false);
        }
    });
    search.addEventListener('input', () => render());
    reload.addEventListener('click', load);
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
        if (dialog.open) return;
        revision++;
        items = [];
        search.value = '';
        list.replaceChildren();
        status.textContent = '';
    });
    new MutationObserver(() => {
        if (!document.body.classList.contains('admin-mode')) dialog.close();
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

    for (const header of document.querySelectorAll('#admin-panel .admin-dashboard-header')) {
        const opener = document.createElement('button');
        opener.type = 'button';
        opener.className = 'admin-bin-open';
        opener.setAttribute('aria-haspopup', 'dialog');
        opener.innerHTML = `<i class="fa-solid fa-trash-arrow-up" aria-hidden="true"></i> <span data-i18n="recycleBin">${t('recycleBin')}</span>`;
        opener.addEventListener('click', () => {
            if (state.currentUserRole !== 'admin') return;
            const placeholder = text('Search deleted records', 'বিনে খুঁজুন');
            search.placeholder = placeholder;
            search.setAttribute('aria-label', placeholder);
            reload.setAttribute('aria-label', text('Refresh', 'রিফ্রেশ'));
            close.setAttribute('aria-label', text('Close', 'বন্ধ করুন'));
            dialog.showModal();
            load();
        });
        header.append(opener);
    }
}
