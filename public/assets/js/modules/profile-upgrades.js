import { ref, update, onValue, set } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { getNextEligibleDate, parseDonationDate, escapeHtml, formatDateDisplay } from './utils.js?v=1';
import { initPushControls, calendarReminder } from './push-notifications.js?v=1';
import { donorApi } from './donor-api.js';
import { getCurrentLanguage } from './language-config.js?v=18';

const milestones = [
    [1, 'First Donation', 'প্রথম রক্তদান', 'fa-droplet'],
    [5, 'Life Saver', 'জীবনরক্ষক', 'fa-heart'],
    [10, 'Blood Hero', 'রক্তদানের নায়ক', 'fa-medal'],
    [20, 'Club Champion', 'ক্লাব চ্যাম্পিয়ন', 'fa-trophy'],
    [50, 'Legacy Donor', 'কিংবদন্তি রক্তদাতা', 'fa-crown']
];

function renderMilestones(root, total) {
    const bn = getCurrentLanguage() === 'bn';
    const number = value => value.toLocaleString(bn ? 'bn-BD' : 'en');
    const next = milestones.find(([count]) => count > total);
    const goal = next ? next[0] : milestones.at(-1)[0];
    const remaining = goal - total;
    const bar = root.querySelector('#milestone-bar');
    bar.max = goal;
    bar.value = Math.min(total, goal);
    root.querySelector('#milestone-title').textContent = next
        ? (bn ? 'পরবর্তী মাইলফলক: ' + next[2] : 'Next milestone: ' + next[1])
        : (bn ? 'সব মাইলফলক অর্জিত' : 'All milestones reached');
    root.querySelector('#milestone-count').textContent = next
        ? number(total) + ' / ' + number(goal)
        : number(milestones.length) + ' / ' + number(milestones.length);
    root.querySelector('#milestone-remaining').textContent = next
        ? (bn ? 'আরও ' + number(remaining) + ' বার রক্তদান বাকি'
            : number(remaining) + (remaining === 1 ? ' more donation' : ' more donations') + ' to earn this badge')
        : (bn ? 'মোট রক্তদান: ' + number(total) + ' বার' : number(total) + ' recorded donations');
    root.querySelector('#milestone-progress').hidden = false;
    root.querySelector('#donor-achievements').innerHTML = milestones.map(([count, en, name, icon]) => {
        const earned = total >= count;
        const detail = earned ? (bn ? 'অর্জিত' : 'Earned')
            : number(count) + (bn ? ' বার রক্তদান' : count === 1 ? ' donation' : ' donations');
        return `<div class="donor-achievement${earned ? ' earned' : count === goal ? ' next' : ''}"><i class="fa-solid ${icon}" aria-hidden="true"></i><strong>${bn ? name : en}</strong><small>${detail}</small></div>`;
    }).join('');
}

export function initProfileUpgrades(database, notify, onHistory, onPreference) {
    const root = document.getElementById('profile-upgrades');
    const available = root.querySelector('#donor-available');
    const reminder = root.querySelector('#donor-reminder');
    const visibility = root.querySelector('#donor-contact-visibility');
    const years = root.querySelector('#donation-year');
    const timeline = root.querySelector('#donation-timeline');
    const loadMore = root.querySelector('#donation-history-more');
    const status = root.querySelector('#donation-history-status');
    let user, donor, history, stopAlerts, generation = 0, visibleCount = 8;
    let historyLoading = false;
    let historyStale = false;

    const calendarButton = root.querySelector('#donor-calendar-reminder');
    calendarButton.addEventListener('click', () => {
        const date = getNextEligibleDate(donor?.lastDonateDate);
        if (date) calendarReminder(date);
    });

    function renderSettings() {
        if (!donor) return;
        available.checked = donor.availableForDonation !== false;
        available.disabled = donor.isActive === false;
        reminder.checked = donor.donationReminderEnabled === true;
        const female = String(donor.gender || '').trim().toLowerCase() === 'female';
        visibility.value = female || donor.isPhoneHidden ? 'club' : 'public';
        visibility.disabled = female;
        root.querySelector('#donor-privacy-note').textContent = female ? 'Club-managed contact protection is enabled for this profile.' : 'Club-only contact keeps your number out of public search.';
        const date = getNextEligibleDate(donor.lastDonateDate);
        calendarButton.hidden = !date || date <= new Date();
        root.querySelector('#donor-reminder-date').textContent = date ? `Next eligibility date: ${formatDateDisplay(date)}` : 'Add your last donation date to schedule a reminder.';
    }

    async function save(field, value, control) {
        const account = user;
        if (!account || !donor) return;
        control.disabled = true;
        try {
            await update(ref(database, `donors/${account.uid}`), { [field]: value });
            if (user !== account) return;
            donor = { ...donor, [field]: value };
            onPreference?.(field, value);
            notify('Preference saved.', 'success');
            if (field === 'donationReminderEnabled' && value) donorApi('donor/reminder', account, {}).catch(() => {});
        } catch (error) {
            if (user === account) notify('Could not save preference. Please try again.', 'error');
        } finally {
            if (user === account) {
                control.disabled = false;
                renderSettings();
            }
        }
    }
    available.addEventListener('change', () => save('availableForDonation', available.checked, available));
    reminder.addEventListener('change', () => save('donationReminderEnabled', reminder.checked, reminder));
    visibility.addEventListener('change', () => save('isPhoneHidden', visibility.value === 'club', visibility));

    function renderHistory() {
        if (!donor) return;
        const records = history || [];
        const total = Math.max(Number(donor.totalDonations) || 0, records.length);
        renderMilestones(root, total);
        const entries = records.map(item => ({ ...item, parsed: parseDonationDate(item.date) })).sort((a, b) => (b.parsed?.getTime() || 0) - (a.parsed?.getTime() || 0));
        const dated = entries.filter(item => item.parsed);
        const selected = years.value;
        const options = [...new Set([new Date().getFullYear(), ...dated.map(item => item.parsed.getFullYear())])].sort((a, b) => b - a);
        years.replaceChildren(...options.map(year => new Option(String(year), String(year))));
        if (options.includes(Number(selected))) years.value = selected;
        const year = Number(years.value);
        const counts = Array(12).fill(0);
        dated.filter(item => item.parsed.getFullYear() === year).forEach(item => counts[item.parsed.getMonth()]++);
        const monthLabels = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
        const max = Math.max(1, ...counts);
        root.querySelector('#donor-year-count').textContent = `${counts.reduce((a, b) => a + b, 0)} recorded in ${year} · ${total} total`;
        root.querySelector('#donor-month-chart').innerHTML = counts.map((count, month) => `<div class="donor-chart-column" aria-label="${monthLabels[month]}: ${count}"><small>${count}</small><span class="donor-chart-track"><span style="height:${count / max * 100}%"></span></span><small>${monthLabels[month]}</small></div>`).join('');
        const bn = getCurrentLanguage() === 'bn';
        const badge = `<i class="fa-solid fa-circle-check" aria-hidden="true"></i>${bn ? 'যাচাইকৃত রক্তদান' : 'Verified donation'}`;
        const recent = donor.lastDonationInfo;
        const recentBadge = root.ownerDocument.getElementById('recent-verified-badge');
        recentBadge.hidden = historyStale || !recent || !records.some(item => item.verified === true &&
            item.date === recent.date && item.bloodGroup === recent.bloodGroup && item.location === recent.location);
        recentBadge.innerHTML = recentBadge.hidden ? '' : badge;
        timeline.innerHTML = entries.slice(0, visibleCount).map(item => `
            <li><span class="donor-history-dot"><i class="fa-solid fa-droplet" aria-hidden="true"></i></span>
                <div><div class="donation-badge-row">
                    <strong>${escapeHtml(item.parsed ? formatDateDisplay(item.parsed) : 'Date not recorded')}</strong>
                    ${item.verified === true && !historyStale ? `<span class="verified-donation">${badge}</span>` : ''}
                </div><p>${escapeHtml(item.location || 'Location not recorded')} · ${escapeHtml(item.bloodGroup || 'Blood group not recorded')}</p></div>
            </li>`).join('');
        status.textContent = historyLoading ? 'Loading donation history…' : history === undefined ? 'Donation history unavailable. Retry to load your records.' : entries.length ? `${entries.length} donation records${dated.length < entries.length ? ` · ${entries.length - dated.length} without dates` : ''}${records.length < total ? ' · older totals may not have individual records' : ''}` : 'No individual donation records yet.';
        loadMore.hidden = historyLoading || (history !== undefined && entries.length <= visibleCount);
        loadMore.textContent = history === undefined ? 'Retry' : 'Load more';
    }

    async function refreshHistory() {
        if (!user || historyLoading) return;
        const request = ++generation;
        historyLoading = true;
        renderHistory();
        try {
            const result = await donorApi('donor/history', user);
            if (request === generation) { history = result.records; historyStale = false; onHistory?.(history); }
        } catch { if (request === generation) historyStale = true; }
        finally { if (request === generation) { historyLoading = false; renderHistory(); } }
    }
    window.addEventListener('languageChanged', renderHistory);
    years.addEventListener('change', renderHistory);
    loadMore.addEventListener('click', () => { if (history === undefined) refreshHistory(); else { visibleCount += 8; renderHistory(); } });
    window.addEventListener('online', refreshHistory);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshHistory(); });
    window.setInterval(() => { if (!document.hidden) refreshHistory(); }, 60000);
    const alertList = root.querySelector('#donor-alerts');
    const refreshPushControls = initPushControls(root, () => user);
    alertList.addEventListener('click', async event => {
        const button = event.target.closest('[data-alert-id]');
        if (!button || !user) return;
        try { await set(ref(database, `donorAlerts/${user.uid}/${button.dataset.alertId}/read`), true); }
        catch { notify('Could not dismiss notification.', 'error'); }
    });
    function listenAlerts(account) {
        stopAlerts?.();
        alertList.replaceChildren();
        if (!account) return;
        stopAlerts = onValue(ref(database, `donorAlerts/${account.uid}`), snapshot => {
            const alerts = Object.entries(snapshot.val() || {}).filter(([, item]) => !item.read).sort((a, b) => b[1].createdAt - a[1].createdAt);
            alertList.innerHTML = alerts.length ? alerts.map(([id, item]) => `<article class="donor-alert"><div><strong>${item.type === 'login' ? 'New browser sign-in detected' : 'Donation reminder'}</strong><p>${item.type === 'login' ? 'If this was not you, change your password and review your account.' : `Your recorded eligibility date (${escapeHtml(item.date)}) has arrived. Confirm eligibility with the donation team.`}</p><small>${escapeHtml(new Date(item.createdAt).toLocaleString())}</small></div><button type="button" data-alert-id="${escapeHtml(id)}" aria-label="Dismiss notification">Dismiss</button></article>`).join('') : '<p class="donor-muted">No unread account notifications.</p>';
        }, () => { alertList.textContent = 'Notifications unavailable. Reconnect to retry.'; });
    }
    return {
        show(account, data) {
            const changed = user?.uid !== account?.uid;
            const profileChanged = donor?.lastDonateDate !== data.lastDonateDate || donor?.totalDonations !== data.totalDonations;
            user = account;
            donor = data;
            root.hidden = !account;
            if (changed) {
                generation++; history = undefined; historyLoading = false; visibleCount = 8; listenAlerts(account); refreshPushControls();
            }
            renderSettings();
            renderHistory();
            if (changed || profileChanged) refreshHistory();
            if (profileChanged && data.donationReminderEnabled) donorApi('donor/reminder', account, {}).catch(() => {});
        },
        clear() { generation++; stopAlerts?.(); stopAlerts = undefined; user = donor = history = undefined; historyLoading = false; root.hidden = true; alertList.replaceChildren(); }
    };
}
