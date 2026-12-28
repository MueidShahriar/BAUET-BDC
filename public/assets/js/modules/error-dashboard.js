import state from './state.js';
import { fetchWithLocalFallback } from './blood-request-api.js?v=4';
import { escapeHtml } from './utils.js?v=1';
import { t } from './language-ui.js?v=10';

export function initErrorDashboard() {
    const header = document.querySelector('#admin-panel > .admin-dashboard-header');
    if (!header || state.currentUserRole !== 'admin' || document.getElementById('admin-errors')) return;
    const actions = document.createElement('div');
    actions.className = 'dashboard-tools';
    const bin = header.querySelector('.admin-bin-open');
    if (bin) actions.append(bin);
    const button = document.createElement('button');
    button.className = 'admin-bin-open admin-errors-open';
    button.type = 'button';
    button.setAttribute('aria-haspopup', 'dialog');
    button.innerHTML = `<i class="fa-solid fa-chart-line" aria-hidden="true"></i><span data-i18n="errorDashboard">${t('errorDashboard')}</span>`;
    actions.prepend(button);
    header.append(actions);
    const dialog = document.createElement('dialog');
    dialog.id = 'admin-errors';
    dialog.className = 'admin-tools-dialog';
    dialog.setAttribute('aria-labelledby', 'error-title');
    document.body.append(dialog);
    let sequence = 0;
    async function refresh() {
        const current = ++sequence;
        const user = state.currentUser;
        const bn = document.documentElement.lang === 'bn';
        const status = dialog.querySelector('[role="status"]');
        const reload = dialog.querySelector('[data-refresh]');
        status.textContent = bn ? 'লোড হচ্ছে…' : 'Loading…';
        reload.disabled = true;
        try {
            const response = await fetchWithLocalFallback('/api/admin/errors', {
                cache: 'no-store', headers: { Authorization: 'Bearer ' + await user.getIdToken() }
            }, true);
            const { items } = await response.json();
            if (!response.ok || !Array.isArray(items)) throw new Error();
            if (current !== sequence || user !== state.currentUser || state.currentUserRole !== 'admin') return;
            const count = source => items.filter(item => item.source === source).reduce((total, item) => total + item.count, 0);
            status.textContent = bn
                ? 'গত ৭ দিন · ব্রাউজার: ' + count('browser') + ' · এপিআই: ' + count('api')
                : 'Last 7 days · Browser: ' + count('browser') + ' · API: ' + count('api');
            const dates = new Intl.DateTimeFormat(bn ? 'bn-BD' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dhaka' });
            dialog.querySelector('ul').innerHTML = items.length ? items.map(item => `
                <li><div><strong>${item.source === 'api' ? 'HTTP ' : ''}${escapeHtml(item.kind)} · ${escapeHtml(item.page)}</strong>
                    <small>${item.line ? (bn ? 'লাইন ' : 'Line ') + item.line + ' · ' : ''}${dates.format(item.lastSeen)}</small></div>
                    <b>× ${Number(item.count)}</b></li>`).join('')
                : '<li>' + (bn ? 'কোনো ত্রুটি রেকর্ড হয়নি।' : 'No errors recorded.') + '</li>';
        } catch {
            status.textContent = bn ? 'তথ্য লোড হয়নি। আবার চেষ্টা করুন।' : 'Could not load diagnostics. Please retry.';
        } finally {
            reload.disabled = false;
        }
    }
    button.addEventListener('click', () => {
        if (state.currentUserRole !== 'admin') return;
        const bn = document.documentElement.lang === 'bn';
        dialog.innerHTML = `<div class="bin-header"><h2 id="error-title">${t('errorDashboard')}</h2>
            <button type="button" data-close aria-label="${bn ? 'বন্ধ করুন' : 'Close'}" autofocus>×</button></div>
            <div class="bin-tools"><p role="status"></p><button type="button" data-refresh>${bn ? 'রিফ্রেশ' : 'Refresh'}</button></div>
            <ul></ul>`;
        dialog.querySelector('[data-close]').onclick = () => dialog.close();
        dialog.querySelector('[data-refresh]').onclick = refresh;
        dialog.showModal();
        refresh();
    });
    dialog.addEventListener('close', () => {
        if (dialog.open) return;
        sequence++;
        dialog.replaceChildren();
    });
    new MutationObserver(() => {
        if (!document.body.classList.contains('admin-mode')) dialog.close();
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
}
