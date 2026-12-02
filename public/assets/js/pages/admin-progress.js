function createProgressBar() {
    const progress = document.createElement('div');
    progress.className = 'admin-page-progress';
    progress.setAttribute('role', 'progressbar');
    progress.setAttribute('aria-label', 'Page loading');
    progress.setAttribute('aria-valuemin', '0');
    progress.setAttribute('aria-valuemax', '100');
    progress.setAttribute('aria-valuenow', '0');

    const fill = document.createElement('span');
    fill.className = 'admin-page-progress__fill';
    progress.append(fill);
    document.body.prepend(progress);

    let timer;
    let completionTimeout;
    let hideTimeout;
    let value = 0;
    let target = 82;
    let loadReady = false;
    let routeReady = false;
    let dataReady = document.documentElement.dataset.adminInitialDataReady === 'true';

    function finishIfReady() {
        if (!loadReady || !routeReady || !dataReady) return;
        window.clearInterval(timer);
        value = 100;
        progress.setAttribute('aria-valuenow', '100');
        fill.style.width = '100%';
        completionTimeout = window.setTimeout(() => {
            progress.classList.add('is-complete');
            hideTimeout = window.setTimeout(() => {
                progress.classList.remove('is-visible', 'is-complete');
                fill.style.width = '0%';
                progress.setAttribute('aria-valuenow', '0');
                value = 0;
            }, 250);
        }, 160);
    }

    function start() {
        window.clearInterval(timer);
        window.clearTimeout(completionTimeout);
        window.clearTimeout(hideTimeout);
        value = 8;
        target = 82;
        progress.classList.remove('is-complete');
        progress.classList.add('is-visible');
        progress.setAttribute('aria-valuenow', String(value));
        fill.style.width = `${value}%`;
        timer = window.setInterval(() => {
            if (value >= target) return;
            value = Math.min(target, value + Math.max(0.2, (target - value) * 0.025));
            progress.setAttribute('aria-valuenow', String(Math.round(value)));
            fill.style.width = `${value}%`;
        }, 100);
    }

    function markLoaded() {
        loadReady = true;
        target = 92;
        finishIfReady();
    }

    function markRouteReady() {
        routeReady = true;
        target = 97;
        finishIfReady();
    }

    function markDataReady() {
        dataReady = true;
        target = 99;
        finishIfReady();
    }

    return { start, markLoaded, markRouteReady, markDataReady };
}

function isAdminPageLink(link) {
    if (!link || link.target || link.hasAttribute('download')) return false;
    const url = new URL(link.href, window.location.href);
    return url.origin === window.location.origin
        && (url.pathname !== window.location.pathname || url.search !== window.location.search);
}

function revealAdminHome() {
    const loader = document.getElementById('page-loader');
    if (loader) {
        loader.hidden = true;
        loader.setAttribute('aria-hidden', 'true');
        loader.style.display = 'none';
    }
    document.body.classList.remove('loading');
    document.dispatchEvent(new Event('preloader:done'));
}

function skeletonCardsMarkup(label = 'Loading data...', i18nKey = '') {
    const cards = Array.from({ length: 3 }, () => `
        <div class="admin-skeleton-card" aria-hidden="true">
            <span class="admin-skeleton-avatar"></span>
            <span class="admin-skeleton-lines">
                <span class="admin-skeleton-line admin-skeleton-line--title"></span>
                <span class="admin-skeleton-line"></span>
                <span class="admin-skeleton-line admin-skeleton-line--short"></span>
            </span>
            <span class="admin-skeleton-action"></span>
        </div>
    `).join('');
    const translationAttribute = i18nKey ? ` data-i18n="${i18nKey}"` : '';
    return `<span class="admin-skeleton-status"${translationAttribute}>${label}</span>${cards}`;
}

function initAdminSkeletons(isAdminRoute) {
    const scope = isAdminRoute ? document : document.querySelector('#admin-panel');
    if (!scope) return;

    scope.querySelectorAll('.admin-list-message').forEach(message => {
        const statusText = message.querySelector('.loading-banner__text');
        const label = statusText?.textContent.trim() || 'Loading data...';
        const i18nKey = statusText?.dataset.i18n || '';
        message.classList.add('admin-skeleton-list');
        message.setAttribute('aria-live', 'polite');
        message.innerHTML = skeletonCardsMarkup(label, i18nKey);
    });

    scope.querySelectorAll('#search-loading').forEach(message => {
        const statusText = message.querySelector('.search-loading__text');
        const label = statusText?.textContent.trim() || 'Loading donors...';
        const i18nKey = statusText?.dataset.i18n || '';
        message.classList.add('admin-skeleton-list');
        message.setAttribute('role', 'status');
        message.innerHTML = skeletonCardsMarkup(label, i18nKey);
    });

    scope.querySelectorAll('#admin-feedback-list').forEach(list => {
        if (list.childElementCount) return;
        const placeholder = document.createElement('div');
        placeholder.className = 'admin-list-message admin-skeleton-list';
        placeholder.setAttribute('role', 'status');
        placeholder.setAttribute('aria-live', 'polite');
        placeholder.innerHTML = skeletonCardsMarkup('Loading feedback...');
        list.append(placeholder);
    });
}

function showAdminRouteSkeleton() {
    const panel = document.getElementById('admin-panel');
    const main = panel?.closest('main');
    if (!panel || !main) return;

    let skeleton;
    if (panel.hidden) {
        const requestedSection = new URLSearchParams(window.location.search).get('section');
        const section = document.body.dataset.adminSection || requestedSection || 'events';
        const isDashboard = document.body.classList.contains('admin-dashboard-page') && !requestedSection;
        const fieldCount = {
            events: 5,
            recent: 10,
            members: 6,
            search: 2,
            feedback: 0,
            requests: 6
        }[section] ?? 2;
        const overviewCards = Array.from({ length: 6 }, () => `
            <div class="admin-route-skeleton__overview-card" aria-hidden="true">
                <span class="admin-skeleton-avatar"></span>
                <span class="admin-skeleton-lines">
                    <span class="admin-skeleton-line admin-skeleton-line--title"></span>
                    <span class="admin-skeleton-line admin-skeleton-line--short"></span>
                </span>
                <span class="admin-skeleton-value"></span>
            </div>
        `).join('');
        const fields = Array.from({ length: fieldCount }, (_, index) => `
            <span class="admin-route-skeleton__field${section === 'events' && index === fieldCount - 1 ? ' admin-route-skeleton__field--wide' : ''}" aria-hidden="true">
                <span class="admin-skeleton-line"></span>
            </span>
        `).join('');

        skeleton = document.createElement('div');
        skeleton.className = 'admin-route-skeleton';
        skeleton.setAttribute('role', 'status');
        skeleton.innerHTML = `
            <div class="admin-route-skeleton__sidebar" aria-hidden="true">
                ${Array.from({ length: 8 }, (_, index) => `
                    <div class="admin-route-skeleton__sidebar-item${index === 0 ? ' is-active' : ''}">
                        <span class="admin-skeleton-avatar"></span>
                        <span class="admin-skeleton-line"></span>
                    </div>
                `).join('')}
            </div>
            <div class="admin-route-skeleton__content">
                <div class="admin-route-skeleton__heading">
                    <span class="admin-skeleton-avatar"></span>
                    <span class="admin-skeleton-lines">
                        <span class="admin-skeleton-line admin-skeleton-line--title"></span>
                        <span class="admin-skeleton-line admin-skeleton-line--short"></span>
                    </span>
                </div>
                ${isDashboard ? '<div class="admin-route-skeleton__report" aria-hidden="true"><span class="admin-skeleton-line"></span></div>' : ''}
                ${isDashboard ? `<div class="admin-route-skeleton__overview">${overviewCards}</div>` : ''}
                <div class="admin-route-skeleton__panel">
                    <div class="admin-route-skeleton__panel-header" aria-hidden="true">
                        <span class="admin-skeleton-avatar"></span>
                        <span class="admin-skeleton-lines">
                            <span class="admin-skeleton-line admin-skeleton-line--title"></span>
                            <span class="admin-skeleton-line admin-skeleton-line--short"></span>
                        </span>
                    </div>
                    ${fields ? `<div class="admin-route-skeleton__fields">${fields}</div>` : ''}
                    <div class="admin-skeleton-list">${skeletonCardsMarkup('Loading dashboard...')}</div>
                </div>
            </div>
        `;
        main.prepend(skeleton);
    } else {
        document.dispatchEvent(new Event('admin:auth-ready'));
        document.dispatchEvent(new Event('preloader:done'));
        return;
    }

    const observer = new MutationObserver(() => {
        if (panel.hidden) return;
        skeleton.remove();
        observer.disconnect();
        document.dispatchEvent(new Event('admin:auth-ready'));
        document.dispatchEvent(new Event('preloader:done'));
    });
    observer.observe(panel, { attributes: true, attributeFilter: ['hidden', 'class'] });
}

function initAdminProgress() {
    const isAdminRoute = document.body.matches('.admin-dashboard-page, .admin-section-page');
    const isHomePage = document.body.classList.contains('home-page');
    if (!isAdminRoute && !isHomePage) return;

    if (isAdminRoute) initAdminSkeletons(true);
    let progress = isAdminRoute ? createProgressBar() : null;
    let adminMode = isAdminRoute;

    if (isAdminRoute) {
        progress.start();
        document.addEventListener('admin:auth-ready', progress.markRouteReady, { once: true });
        document.addEventListener('admin:data-ready', progress.markDataReady, { once: true });
        showAdminRouteSkeleton();
        if (document.readyState === 'complete') progress.markLoaded();
        else window.addEventListener('load', progress.markLoaded, { once: true });
        if (document.documentElement.dataset.adminInitialDataReady === 'true') progress.markDataReady();
    } else {
        const revealWhenAdmin = () => {
            if (adminMode || !document.body.classList.contains('admin-mode')) return;
            adminMode = true;
            initAdminSkeletons(false);
            progress = createProgressBar();
            revealAdminHome();
            progress.start();
            progress.markRouteReady();
            document.addEventListener('admin:data-ready', progress.markDataReady, { once: true });
            if (document.documentElement.dataset.adminInitialDataReady === 'true') progress.markDataReady();
            if (document.readyState === 'complete') progress.markLoaded();
            else window.addEventListener('load', progress.markLoaded, { once: true });
        };
        new MutationObserver(revealWhenAdmin).observe(document.body, {
            attributes: true,
            attributeFilter: ['class']
        });
        revealWhenAdmin();
    }

    document.addEventListener('click', event => {
        const link = event.target.closest('a[href]');
        if (!link || !progress || (!isAdminRoute && !adminMode) || !isAdminPageLink(link)) return;
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        progress.start();
    });
}

if (document.body) initAdminProgress();
else document.addEventListener('DOMContentLoaded', initAdminProgress, { once: true });
