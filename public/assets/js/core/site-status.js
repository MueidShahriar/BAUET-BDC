import { getCurrentLanguage } from './i18n/language-config.js?v=18';
import { fetchWithLocalFallback } from '../features/requests/blood-request-api.js?v=4';

// One anonymous sample for roughly 1 in 5 visible visits. Send only the
// allowlisted route name and integer milliseconds, never resource URLs.
function monitor(page) {
    if (document.hidden || Math.random() >= 0.2) return;
    let observer, lcp, sent = false;
    if (window.PerformanceObserver?.supportedEntryTypes?.includes('largest-contentful-paint')) {
        observer = new PerformanceObserver(list => { lcp = list.getEntries().at(-1)?.startTime; });
        observer.observe({ type: 'largest-contentful-paint', buffered: true });
    }
    const finish = () => {
        if (sent) return;
        sent = true;
        observer?.disconnect();
        document.removeEventListener('visibilitychange', onVisibility);
        clearTimeout(timer);
        const nav = performance.getEntriesByType('navigation')[0];
        if (!nav || !navigator.onLine) return;
        const sample = { page };
        const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime;
        for (const [key, value] of Object.entries({ttfb: nav.responseStart, fcp, load: nav.loadEventEnd, lcp})) {
            if (value > 0 && value <= 120000) sample[key] = Math.round(value);
        }
        if (Object.keys(sample).length === 1) return;
        fetch('/api/performance', {
            method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
            headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sample)
        }).catch(() => {});
    };
    const onVisibility = () => { if (document.hidden) finish(); };
    const timer = setTimeout(finish, 10000);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', finish, { once: true });
}

export function startSiteServices(page) {
    monitor(page);
    if (page.startsWith('admin') || page === 'verify' || page === '404') return;
    const guide = page === 'donationGuide';
    if (guide && location.hash === '#admin-login') {
        const login = () => {
            const button = document.querySelector('#login-btn');
            if (button?.dataset.state === 'loggedin') location.assign('admin.html');
            else button?.click();
        };
        if (document.readyState === 'complete') setTimeout(login);
        else window.addEventListener('load', () => setTimeout(login), { once: true });
    }
    let last, loading, timer, status, dismissed;
    try { dismissed = sessionStorage.getItem('bdc-announcement'); } catch { /* optional */ }
    const base = location.pathname.includes('/pages/') ? '../' : './';
    function render() {
        if (!status) return;
        const bn = getCurrentLanguage() === 'bn';
        const text = (en, bangla) => bn ? bangla : en;
        const announcement = status.announcement && ((bn ? status.bn : status.en) || status.en || status.bn);
        const paused = status.maintenance && !guide;
        const key = [status.revision, bn, dismissed, paused].join(':');
        if (key === last) return;
        last = key;
        document.getElementById('bdc-notice')?.remove();
        const previous = document.getElementById('bdc-maintenance');
        previous?.close();
        previous?.remove();
        if (paused) {
            const dialog = document.createElement('dialog');
            dialog.id = 'bdc-maintenance';
            dialog.setAttribute('aria-labelledby', 'maintenance-title');
            dialog.innerHTML = `<img src="${base}image/bauet-bdc-logo.webp" alt="" width="60" height="60">
                <h1 id="maintenance-title">${text('Site maintenance', 'সাইটের রক্ষণাবেক্ষণ চলছে')}</h1>
                <p>${text('Online services are temporarily paused. Please try again shortly.', 'অনলাইন সেবা সাময়িক বন্ধ। কিছুক্ষণ পর আবার চেষ্টা করুন।')}</p>
                <p data-message></p>
                <a href="${base}offline.html">${text('Emergency contacts', 'জরুরি যোগাযোগ')}</a>
                <a href="${base}pages/donationGuide.html">${text('Donation guide', 'রক্তদান নির্দেশিকা')}</a>
                <button type="button" autofocus>${text('Check again', 'আবার দেখুন')}</button>
                <a href="${base}pages/donationGuide.html#admin-login">${text('Admin login', 'অ্যাডমিন লগইন')}</a>
                <small role="status"></small>`;
            dialog.querySelector('[data-message]').textContent = announcement || '';
            dialog.addEventListener('cancel', event => event.preventDefault());
            dialog.querySelector('button').onclick = async () => {
                await refresh();
                dialog.querySelector('small').textContent = text('Services are not yet available.', 'সেবা এখনও চালু হয়নি।');
            };
            document.body.append(dialog);
            dialog.showModal();
        } else if (announcement && String(status.revision) !== dismissed) {
            const notice = document.createElement('aside');
            notice.id = 'bdc-notice';
            notice.innerHTML = '<strong></strong><span role="status"></span><button type="button">×</button>';
            notice.querySelector('strong').textContent = text('Announcement', 'ঘোষণা');
            notice.querySelector('span').textContent = announcement;
            const close = notice.querySelector('button');
            close.setAttribute('aria-label', text('Dismiss announcement', 'ঘোষণা বন্ধ করুন'));
            close.onclick = () => {
                dismissed = String(status.revision);
                try { sessionStorage.setItem('bdc-announcement', dismissed); } catch { /* optional */ }
                notice.remove();
            };
            document.body.append(notice);
        }
    }

    async function refresh() {
        if (loading) return;
        clearTimeout(timer);
        if (!navigator.onLine || document.hidden) return;
        loading = true;
        try {
            const response = await fetchWithLocalFallback('/api/site-status', {
                cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout?.(7000)
            }, true);
            if (!response.ok) return;
            const value = await response.json();
            if (typeof value.maintenance !== 'boolean') return;
            const changed = Boolean(status?.maintenance) !== value.maintenance;
            status = value;
            render();
            if (changed) {
                document.documentElement.toggleAttribute('data-maintenance', status.maintenance);
                window.dispatchEvent(new Event('bdc:maintenance-change'));
            }
        } catch { /* A failed status request must not hide a working page. */ }
        finally {
            loading = false;
            if (navigator.onLine && !document.hidden) timer = setTimeout(refresh, 60000);
        }
    }
    window.addEventListener('languageChanged', render);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    refresh();
}
