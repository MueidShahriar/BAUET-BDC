const pagePrefix = window.location.pathname.includes('/pages/') ? '' : 'pages/';

function createNotice() {
    if (document.getElementById('site-app-notice')) return document.getElementById('site-app-notice');
    const notice = document.createElement('aside');
    notice.id = 'site-app-notice';
    notice.className = 'site-app-notice';
    notice.hidden = true;
    notice.setAttribute('role', 'status');
    notice.setAttribute('aria-live', 'polite');
    notice.innerHTML = `
        <span class="site-app-notice__icon" aria-hidden="true"><i class="fa-solid fa-mobile-screen-button"></i></span>
        <span class="site-app-notice__copy"><strong></strong><small></small></span>
        <button class="site-app-notice__action" type="button"></button>
        <button class="site-app-notice__close" type="button" aria-label="Dismiss"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
        <span class="site-app-notice__progress" role="progressbar" aria-label="Installing website update" aria-valuetext="Update in progress" hidden><span></span></span>`;
    document.body.appendChild(notice);
    notice.querySelector('.site-app-notice__close').addEventListener('click', () => {
        notice.hidden = true;
    });
    return notice;
}

function showNotice({ title, detail, actionLabel, icon, onAction, persistent = false }) {
    const notice = createNotice();
    notice.dataset.kind = icon || 'app';
    notice.querySelector('.site-app-notice__copy strong').textContent = title;
    notice.querySelector('.site-app-notice__copy small').textContent = detail;
    const action = notice.querySelector('.site-app-notice__action');
    action.textContent = actionLabel || '';
    action.hidden = !actionLabel;
    action.onclick = onAction || null;
    notice.querySelector('.site-app-notice__close').hidden = persistent;
    notice.hidden = false;
    return notice;
}

export function initMobileQuickActions() {
    if (document.querySelector('.mobile-quick-actions')) return;
    const path = window.location.pathname;
    const actions = [
        ['search', 'fa-magnifying-glass', 'Search', `${pagePrefix}search.html`],
        ['request', 'fa-droplet', 'Request', `${pagePrefix}request-blood.html`],
        ['profile', 'fa-user', 'Profile', `${pagePrefix}profile.html`]
    ];
    const nav = document.createElement('nav');
    nav.className = 'mobile-quick-actions';
    nav.setAttribute('aria-label', 'Quick actions');
    nav.innerHTML = actions.map(([key, icon, label, href]) => {
        const active = path.endsWith(`/${key === 'request' ? 'request-blood' : key}.html`);
        return `<a href="${href}"${active ? ' aria-current="page"' : ''}><i class="fa-solid ${icon}" aria-hidden="true"></i><span>${label}</span></a>`;
    }).join('');
    document.body.appendChild(nav);
}

function initInstallPrompt() {
    let installEvent = null;
    window.addEventListener('beforeinstallprompt', (event) => {
        event.preventDefault();
        installEvent = event;
        showNotice({
            title: 'Install BAUET BDC',
            detail: 'Open donor search and request tracking faster from your home screen.',
            actionLabel: 'Install',
            icon: 'install',
            onAction: async () => {
                if (!installEvent) return;
                await installEvent.prompt();
                await installEvent.userChoice;
                installEvent = null;
                createNotice().hidden = true;
            }
        });
    });
    window.addEventListener('appinstalled', () => {
        installEvent = null;
        createNotice().hidden = true;
    });
}

async function requestBackgroundRefresh() {
    if (!navigator.serviceWorker?.controller) return;
    try {
        const registration = await navigator.serviceWorker.ready;
        if (registration.sync) await registration.sync.register('bdc-refresh-public-shell');
        else if (navigator.onLine) registration.active?.postMessage({ type: 'REFRESH_PUBLIC_SHELL' });
    } catch (_) {
        if (navigator.onLine) navigator.serviceWorker.controller?.postMessage({ type: 'REFRESH_PUBLIC_SHELL' });
    }
}

function initNetworkStatus() {
    let previouslyOffline = !navigator.onLine;
    const sync = () => {
        document.documentElement.classList.toggle('is-offline', !navigator.onLine);
        if (navigator.onLine) {
            const notice = document.getElementById('site-app-notice');
            if (notice?.dataset.kind === 'offline') notice.hidden = true;
            if (previouslyOffline) {
                previouslyOffline = false;
                requestBackgroundRefresh();
                showNotice({ title: 'Connection restored', detail: 'Refreshing available information.', icon: 'online' });
                setTimeout(() => { const current = document.getElementById('site-app-notice'); if (current?.dataset.kind === 'online') current.hidden = true; }, 4000);
            }
            return;
        }
        previouslyOffline = true;
        requestBackgroundRefresh();
        showNotice({
            title: 'You are offline',
            detail: 'Emergency contact and donation guidance remain available.',
            actionLabel: 'View info',
            icon: 'offline',
            persistent: true,
            onAction: () => { window.location.href = '/offline.html'; }
        });
    };
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    sync();
}

export function offerServiceWorkerUpdate(registration, waitingWorker = registration.waiting) {
    if (!waitingWorker) return;
    const notice = showNotice({
        title: 'Website update ready',
        detail: 'Refresh once to use the latest BAUET BDC improvements.',
        actionLabel: 'Update',
        icon: 'update',
        onAction: () => {
            const action = notice.querySelector('.site-app-notice__action');
            action.disabled = true;
            action.textContent = 'Updating…';
            notice.dataset.updating = 'true';
            notice.querySelector('.site-app-notice__progress').hidden = false;
            waitingWorker.postMessage({ type: 'SKIP_WAITING' });
        }
    });
}

async function registerServiceWorker() {
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(window.location.protocol)) return;
    if (window.location.pathname.startsWith('/public/')) return;
    try {
        const registration = await navigator.serviceWorker.register('/service-worker.js', { updateViaCache: 'none' });
        let controller = navigator.serviceWorker.controller;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
            const nextController = navigator.serviceWorker.controller;
            const updated = controller && nextController && controller !== nextController;
            controller = nextController;
            if (updated) window.location.reload();
        });

        offerServiceWorkerUpdate(registration);
        registration.addEventListener('updatefound', () => {
            const worker = registration.installing;
            worker?.addEventListener('statechange', () => {
                if (worker.state === 'installed' && navigator.serviceWorker.controller) {
                    offerServiceWorkerUpdate(registration, worker);
                }
            });
        });
        if (!navigator.onLine) requestBackgroundRefresh();
        await registration.update();
    } catch (error) {
        console.warn('Service worker registration failed:', error);
    }
}

export function initPwaExperience() {
    initInstallPrompt();
    initNetworkStatus();
    if (document.readyState === 'complete') registerServiceWorker();
    else window.addEventListener('load', registerServiceWorker, { once: true });
}
