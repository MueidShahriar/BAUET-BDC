import state from '../../core/state.js';
import { fetchWithLocalFallback } from '../requests/blood-request-api.js?v=4';
import { escapeHtml } from '../../shared/utils.js?v=1';
import { t } from '../../core/i18n/language-ui.js?v=10';

const bn = () => document.documentElement.lang === 'bn';
const text = (english, bangla) => bn() ? bangla : english;
const retry = () => text('Could not load or save. Please retry.', 'তথ্য লোড বা সংরক্ষণ হয়নি। আবার চেষ্টা করুন।');

async function adminRequest(path, data) {
    const user = state.currentUser;
    if (!user || state.currentUserRole !== 'admin') throw new Error();
    const response = await fetchWithLocalFallback('/api/admin/' + path, {
        method: data ? 'PUT' : 'GET', cache: 'no-store',
        headers: { Authorization: 'Bearer ' + await user.getIdToken(), 'Content-Type': 'application/json' },
        body: data ? JSON.stringify(data) : undefined
    }, true);
    if (user !== state.currentUser || state.currentUserRole !== 'admin') throw new Error();
    if (!response.ok) throw Object.assign(new Error(), {status: response.status});
    return response.json();
}

function reportRows(items, view, status) {
    const week = text('Last 7 days', 'গত ৭ দিন');
    if (view === 'performance') {
        status.textContent = week + text(' · Sampled page loads · Mean times (ms)', ' · নমুনা ভিজিট · গড় সময় (মি.সে.)');
        return items.map(row => `<li><div><strong>${escapeHtml(row.page)} · ${row.views} ${text('visits', 'ভিজিট')}</strong>
            <small>TTFB ${row.ttfb ?? '—'} · FCP ${row.fcp ?? '—'} · LCP ${row.lcp ?? '—'} · ${text('Load', 'লোড')} ${row.load ?? '—'}</small></div></li>`).join('')
            || '<li>' + text('No performance samples yet.', 'এখনও কোনো নমুনা নেই।') + '</li>';
    }
    const count = source => items.filter(item => item.source === source).reduce((n, item) => n + item.count, 0);
    status.textContent = week + text(' · Browser: ', ' · ব্রাউজার: ') + count('browser') + text(' · API: ', ' · এপিআই: ') + count('api');
    const dates = new Intl.DateTimeFormat(bn() ? 'bn-BD' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dhaka' });
    return items.filter(item => item.status === view).map(item => `
        <li data-id="${escapeHtml(item.id)}" data-seen="${item.lastSeen}">
            <div><strong>${item.source === 'api' ? 'HTTP ' : ''}${escapeHtml(item.kind)} · ${escapeHtml(item.page)} × ${item.count}</strong>
                <small>${item.line ? text('Line ', 'লাইন ') + item.line + ' · ' : ''}${dates.format(item.lastSeen)}</small></div>
            <div class="bin-actions">${view === 'open'
                ? '<button data-state="resolved">' + text('Resolve', 'সমাধান হয়েছে') + '</button><button data-state="ignored">' + text('Ignore', 'উপেক্ষা করুন') + '</button>'
                : '<button data-state="open">' + text('Reopen', 'আবার খুলুন') + '</button>'}</div>
        </li>`).join('') || '<li>' + text('No errors in this view.', 'এই তালিকায় কোনো ত্রুটি নেই।') + '</li>';
}

function showReports(dialog) {
    dialog.insertAdjacentHTML('beforeend', `<div class="report-filters">
        <button data-view="open" aria-pressed="true">${text('Open', 'সক্রিয়')}</button>
        <button data-view="resolved" aria-pressed="false">${text('Resolved', 'সমাধান হয়েছে')}</button>
        <button data-view="ignored" aria-pressed="false">${text('Ignored', 'উপেক্ষিত')}</button>
        <button data-view="performance" aria-pressed="false">${text('Performance', 'পারফরম্যান্স')}</button>
        </div><div class="bin-tools"><p role="status"></p><button data-refresh>${text('Refresh', 'রিফ্রেশ')}</button></div>
        <ul></ul>`);
    const status = dialog.querySelector('[role=status]');
    const list = dialog.querySelector('ul');
    let view = 'open';
    async function refresh(action) {
        const controls = dialog.querySelectorAll('button:not([data-close])');
        controls.forEach(button => { button.disabled = true; });
        status.textContent = text('Loading…', 'লোড হচ্ছে…');
        try {
            if (action) {
                const {id, seen} = action.closest('li').dataset;
                await adminRequest('errors/' + encodeURIComponent(id), { status: action.dataset.state, lastSeen: Number(seen) });
            }
            const { items } = await adminRequest(view === 'performance' ? 'performance' : 'errors');
            if (!list.isConnected) return;
            list.innerHTML = reportRows(items, view, status);
            if (action) dialog.querySelector('[aria-pressed=true]').focus();
        } catch (error) {
            status.textContent = error.status === 409 ? text('New errors arrived. Refresh first.', 'নতুন ত্রুটি এসেছে। রিফ্রেশ করুন।') : retry();
        } finally {
            controls.forEach(button => { button.disabled = false; });
        }
    }
    dialog.onclick = event => {
        const button = event.target.closest('button');
        if (!button || button.hasAttribute('data-close')) return;
        if (button.dataset.view) {
            view = button.dataset.view;
            dialog.querySelectorAll('[data-view]').forEach(el => el.setAttribute('aria-pressed', String(el === button)));
            list.replaceChildren();
        }
        refresh(button.dataset.state ? button : null);
    };
    refresh();
}

async function showSettings(dialog) {
    dialog.insertAdjacentHTML('beforeend', `<p role="status">${text('Loading…', 'লোড হচ্ছে…')}</p>`);
    const status = dialog.querySelector('[role=status]');
    let settings;
    try { settings = await adminRequest('site-status'); }
    catch { status.textContent = retry(); return; }
    if (!status.isConnected) return;
    const form = document.createElement('form');
    form.innerHTML = `<label><input type="checkbox" name="maintenance"> ${text('Maintenance mode', 'রক্ষণাবেক্ষণ মোড')}</label>
        <small>${text('Pauses public services. Admin access, emergency contacts and the donation guide stay available.', 'সাধারণ সেবা বন্ধ থাকবে। অ্যাডমিন, জরুরি যোগাযোগ ও রক্তদান নির্দেশিকা চালু থাকবে।')}</small>
        <label><input type="checkbox" name="announcement"> ${text('Publish announcement', 'ঘোষণা প্রকাশ করুন')}</label>
        <label>English<textarea maxlength="280" rows="3" name="en" lang="en"></textarea></label>
        <label>বাংলা<textarea maxlength="280" rows="3" name="bn" lang="bn"></textarea></label>
        <small>${text('If only one language is provided, everyone sees that version.', 'একটি ভাষায় লিখলে সবাই সেই ভাষাতেই দেখবেন।')}</small>
        <button type="submit">${text('Save changes', 'সংরক্ষণ করুন')}</button>`;
    const {maintenance, announcement, en, bn: bangla} = form.elements;
    maintenance.checked = settings.maintenance;
    announcement.checked = settings.announcement;
    en.value = settings.en;
    bangla.value = settings.bn;
    status.textContent = '';
    status.before(form);
    form.onsubmit = async event => {
        event.preventDefault();
        const next = { maintenance: maintenance.checked, announcement: announcement.checked,
            en: en.value.trim(), bn: bangla.value.trim(), revision: settings.revision };
        if (next.announcement && !next.en && !next.bn) {
            status.textContent = text('Enter an announcement first.', 'আগে ঘোষণা লিখুন।');
            en.focus();
            return;
        }
        if (next.maintenance && !settings.maintenance && !confirm(text('Pause public services now?', 'সাধারণ সেবা এখন বন্ধ করবেন?'))) return;
        const save = form.querySelector('button');
        save.disabled = true;
        status.textContent = text('Saving…', 'সংরক্ষণ হচ্ছে…');
        try {
            settings = await adminRequest('site-status', next);
            status.textContent = text('Saved. Open pages update automatically.', 'সংরক্ষিত হয়েছে। খোলা পেজগুলো স্বয়ংক্রিয়ভাবে আপডেট হবে।');
        } catch (error) {
            status.textContent = error.status === 409 ? text('Settings changed elsewhere. Reopen this dialog.', 'অন্য কোথাও পরিবর্তন হয়েছে। আবার খুলুন।') : retry();
        } finally { save.disabled = false; }
    };
}

export function initErrorDashboard() {
    const header = document.querySelector('#admin-panel > .admin-dashboard-header');
    if (!header || state.currentUserRole !== 'admin' || document.getElementById('admin-errors')) return;
    const actions = document.createElement('div');
    actions.className = 'dashboard-tools';
    header.append(actions);
    for (const [key, title, icon, render] of [
        ['errors', 'errorDashboard', 'chart-line', showReports],
        ['site', 'siteSettings', 'sliders', showSettings]
    ]) {
        const button = document.createElement('button');
        button.className = 'admin-bin-open admin-' + key + '-open';
        button.type = 'button';
        button.setAttribute('aria-haspopup', 'dialog');
        button.innerHTML = `<i class="fa-solid fa-${icon}" aria-hidden="true"></i><span data-i18n="${title}">${t(title)}</span>`;
        actions.append(button);
        const dialog = document.createElement('dialog');
        dialog.id = 'admin-' + key;
        dialog.className = 'admin-tools-dialog';
        dialog.setAttribute('aria-labelledby', key + '-title');
        document.body.append(dialog);
        button.onclick = () => {
            if (state.currentUserRole !== 'admin') return;
            dialog.innerHTML = `<div class="bin-header"><h2 id="${key}-title">${t(title)}</h2>
                <button type="button" data-close aria-label="${text('Close', 'বন্ধ করুন')}" autofocus>×</button></div>`;
            dialog.querySelector('[data-close]').onclick = () => dialog.close();
            dialog.showModal();
            render(dialog);
        };
        dialog.onclose = () => {
            if (dialog.open) return;
            dialog.onclick = null;
            dialog.replaceChildren();
        };
        new MutationObserver(() => {
            if (!document.body.classList.contains('admin-mode')) dialog.close();
        }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }
    const bin = header.querySelector(':scope > .admin-bin-open');
    if (bin) actions.append(bin);
}
