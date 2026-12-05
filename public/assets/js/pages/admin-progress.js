import { getCurrentLanguage, t } from '../modules/language-config.js?v=7';

const ADMIN_STARTUP_TIMEOUT_MS = 12000;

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
    const target = 82;

    function hide() {
        window.clearInterval(timer);
        window.clearTimeout(completionTimeout);
        window.clearTimeout(hideTimeout);
        progress.classList.remove('is-visible', 'is-complete');
        fill.style.width = '0%';
        progress.setAttribute('aria-valuenow', '0');
    }

    function finish() {
        window.clearInterval(timer);
        window.clearTimeout(hideTimeout);
        if (!progress.classList.contains('is-visible')) return;
        progress.setAttribute('aria-valuenow', '100');
        fill.style.width = '100%';
        completionTimeout = window.setTimeout(() => {
            progress.classList.add('is-complete');
            hideTimeout = window.setTimeout(hide, 250);
        }, 160);
    }

    function start() {
        hide();
        value = 8;
        progress.classList.add('is-visible');
        progress.setAttribute('aria-valuenow', String(value));
        fill.style.width = `${value}%`;
        timer = window.setInterval(() => {
            if (value >= target) return;
            value = Math.min(target, value + Math.max(0.2, (target - value) * 0.025));
            progress.setAttribute('aria-valuenow', String(Math.round(value)));
            fill.style.width = `${value}%`;
        }, 100);
        hideTimeout = window.setTimeout(hide, ADMIN_STARTUP_TIMEOUT_MS);
    }

    return { start, finish, hide };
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

function skeletonCardMarkup(section) {
    const line = modifier => `<span class="admin-skeleton-line${modifier ? ` ${modifier}` : ''}"></span>`;
    const action = '<span class="admin-skeleton-action"></span>';

    if (section === 'events') {
        return `
            <article class="admin-event-card admin-skeleton-card--event" aria-hidden="true">
                <div class="admin-event-card__date-badge">${line('admin-skeleton-line--badge')}${line('admin-skeleton-line--day')}</div>
                <div class="admin-event-card__body">
                    ${line('admin-skeleton-line--title')}
                    <div class="admin-event-card__meta">${line('admin-skeleton-line--meta')}${line('admin-skeleton-line--meta')}</div>
                    <div class="admin-event-card__meta">${line('admin-skeleton-line--wide')}</div>
                    ${line('admin-skeleton-line--description')}
                </div>
                <div class="admin-event-card__actions">${action}${action}</div>
            </article>
        `;
    }

    if (section === 'recent') {
        return `
            <article class="admin-event-card admin-skeleton-card--recent" aria-hidden="true">
                <div class="admin-event-card__body">
                    <div class="recent-donor-info">
                        <div class="admin-event-card__title admin-recent-donor-heading">
                            ${line('admin-skeleton-line--title')}
                            <span class="admin-recent-blood-badge admin-skeleton-pill"></span>
                        </div>
                        <div class="admin-event-card__meta">${line('admin-skeleton-line--meta')}${line('admin-skeleton-line--meta')}</div>
                        <div class="admin-event-card__meta">${line('admin-skeleton-line--wide')}</div>
                        <div class="admin-event-card__meta">${line('admin-skeleton-line--wide')}</div>
                    </div>
                    <div class="recent-patient-info">
                        <div class="admin-event-card__meta">${line('admin-skeleton-line--subheading')}</div>
                        <div class="admin-event-card__meta">${line('admin-skeleton-line--meta')}${line('admin-skeleton-line--meta')}</div>
                        <div class="admin-event-card__meta">${line('admin-skeleton-line--wide')}${line('admin-skeleton-line--meta')}</div>
                    </div>
                </div>
                <div class="admin-event-card__actions">${action}${action}</div>
            </article>
        `;
    }

    if (section === 'members') {
        const copy = text => `<b class="admin-skeleton-copy">${text}</b>`;
        const detailRows = [
            ['Email', 'name@example.test'],
            ['Mobile No.', '01000 000000'],
            ['Gender', 'Donor gender'],
            ['Current Location', 'Donor location'],
            ['Department', 'Department'],
            ['Batch', 'Batch'],
            ['Last Active', '00/00/0000'],
            ['Donations', '00'],
            ['Age', '00']
        ].map(([label, value]) => `
            <div class="admin-member-card__detail-row">
                <i class="admin-skeleton-avatar admin-skeleton-icon"></i>
                <strong>${copy(label)}</strong>
                <span>${copy(value)}</span>
            </div>
        `).join('');
        const memberAction = '<span class="admin-action-btn admin-skeleton-action"></span>';
        return `
            <div class="admin-member-card admin-skeleton-card--member" aria-hidden="true">
                <div class="admin-member-card__summary">
                    <div class="admin-member-card__avatar"><span class="admin-skeleton-avatar"></span></div>
                    <div class="admin-member-card__body">
                        <div class="admin-member-card__top">
                            <h4 class="admin-member-card__name">${copy('Member name')}</h4>
                            <span class="admin-member-card__blood">${copy('A+')}</span>
                        </div>
                        <div class="admin-member-card__status-row">
                            <span class="admin-member-badge admin-member-badge--eligible">${copy('Eligible')}</span>
                            <span class="admin-member-badge admin-member-badge--member">${copy('Member')}</span>
                        </div>
                        <div class="admin-member-card__id">${copy('Donor ID: BDC-000')}</div>
                    </div>
                </div>
                <div class="admin-member-card__info">${detailRows}</div>
                <div class="admin-member-card__actions">${memberAction.repeat(4)}</div>
            </div>
        `;
    }

    if (section === 'search') {
        const infoRows = Array.from({ length: 4 }, () => `
            <div class="info-row">
                <i class="admin-skeleton-avatar admin-skeleton-icon"></i>
                <div class="info-text">${line('admin-skeleton-line--wide')}</div>
            </div>
        `).join('');
        return `
            <article class="donor-card admin-skeleton-card--search" aria-hidden="true">
                <div class="donor-card__content flex flex-col sm:flex-row sm:items-center justify-between">
                    <div class="flex-1 min-w-0 mb-2 sm:mb-0">
                        <div class="flex items-center gap-2 mb-1">
                            <span class="admin-skeleton-avatar admin-skeleton-avatar--search"></span>
                            <div class="donor-card__name-row">
                                ${line('admin-skeleton-line--member-name')}
                                <span class="admin-skeleton-dot"></span>
                            </div>
                        </div>
                        <div class="info-stack sm:hidden">${infoRows}</div>
                        <div class="hidden sm:flex sm:flex-col text-xs text-gray-600 gap-1 mt-1">
                            ${line('admin-skeleton-line--meta')}${line('admin-skeleton-line--wide')}
                        </div>
                    </div>
                    <div class="flex-shrink-0 hidden sm:flex flex-col items-start md:items-end justify-end text-xs text-gray-500 mt-2 sm:mt-0 whitespace-nowrap">
                        ${line('admin-skeleton-line--meta')}
                        ${line('admin-skeleton-line--meta')}
                    </div>
                </div>
            </article>
        `;
    }

    if (section === 'feedback') {
        return `
            <article class="admin-event-card admin-skeleton-card--feedback" aria-hidden="true">
                <div class="admin-event-card__date-badge">${line('admin-skeleton-line--badge')}${line('admin-skeleton-line--day')}</div>
                <div class="admin-event-card__body">
                    ${line('admin-skeleton-line--title')}
                    <div class="admin-event-card__meta">${line('admin-skeleton-line--meta')}${line('admin-skeleton-line--meta')}</div>
                    ${line('admin-skeleton-line--description')}${line('admin-skeleton-line--wide')}
                </div>
                <div class="admin-event-card__actions">${action}</div>
            </article>
        `;
    }

    if (section === 'requests') {
        const control = '<span class="admin-skeleton-control"></span>';
        return `
            <article class="admin-request-card admin-skeleton-card--request" aria-hidden="true">
                <div class="admin-request-card__head">
                    <div class="admin-request-blood">${line('admin-skeleton-line--blood')}</div>
                    <div class="admin-request-card__title">
                        <div>${line('admin-skeleton-line--request-title')}<span class="admin-request-status admin-skeleton-pill"></span></div>
                        <p>${line('admin-skeleton-line--wide')}${line('admin-skeleton-line--meta')}</p>
                    </div>
                    <div class="admin-request-card__controls">${control}${control}</div>
                </div>
                <div class="admin-request-card__quick">${line('admin-skeleton-line--quick')}${line('admin-skeleton-line--quick')}${line('admin-skeleton-line--quick')}</div>
            </article>
        `;
    }

    return `
        <div class="admin-skeleton-card" aria-hidden="true">
            <span class="admin-skeleton-avatar"></span>
            <span class="admin-skeleton-lines">
                ${line('admin-skeleton-line--title')}
                ${line('admin-skeleton-line--wide')}
                ${line('admin-skeleton-line--short')}
            </span>
            ${action}
        </div>
    `;
}

function skeletonCardsMarkup(label = 'Loading data...', i18nKey = '', section = 'generic') {
    const cards = Array.from({ length: 3 }, () => skeletonCardMarkup(section)).join('');
    const translationAttribute = i18nKey ? ` data-i18n="${i18nKey}"` : '';
    return `<span class="admin-skeleton-status"${translationAttribute}>${label}</span>${cards}`;
}

function routeSectionSkeletonMarkup(section) {
    const line = modifier => `<span class="admin-skeleton-line${modifier ? ` ${modifier}` : ''}"></span>`;
    const field = (wide = false) => `
        <div class="admin-route-skeleton__form-field${wide ? ' admin-route-skeleton__form-field--wide' : ''}" aria-hidden="true">
            ${line('admin-route-skeleton__form-label')}
            ${line('admin-route-skeleton__form-input')}
        </div>
    `;
    const formActions = `
        <div class="admin-form-actions admin-route-skeleton__form-actions" aria-hidden="true">
            <span class="admin-skeleton-control"></span>
            <span class="admin-skeleton-control admin-skeleton-control--secondary"></span>
        </div>
    `;
    const requestFilter = () => `
        <label aria-hidden="true">
            ${line('admin-route-skeleton__form-label')}
            ${line('admin-route-skeleton__form-input')}
        </label>
    `;
    const listHeading = `
        <div class="admin-list-section__title" aria-hidden="true">
            <span class="admin-skeleton-avatar admin-skeleton-icon"></span>
            ${line('admin-skeleton-line--subheading')}
        </div>
    `;
    const loadingLabels = {
        events: 'Loading events...',
        recent: 'Loading recent donations...',
        members: 'Loading members...',
        search: 'Loading donors...',
        feedback: 'Loading feedback...',
        requests: 'Loading blood requests...'
    };
    const list = `<div class="admin-skeleton-list">${skeletonCardsMarkup(loadingLabels[section] || 'Loading data...', '', section)}</div>`;
    let content = list;

    if (section === 'events') {
        content = `
            <div class="admin-panel-card">
                <div class="admin-form-grid admin-route-skeleton__form" aria-hidden="true">
                    ${Array.from({ length: 4 }, () => field()).join('')}
                    ${field(true)}
                    ${formActions}
                </div>
                <div class="admin-list-section">${listHeading}${list}</div>
            </div>
        `;
    } else if (section === 'recent') {
        content = `
            <div class="admin-panel-card">
                <div class="admin-form-grid admin-route-skeleton__form" aria-hidden="true">
                    <div class="admin-form-section-title admin-form-section-title--patient">${line('admin-skeleton-line--subheading')}</div>
                    ${Array.from({ length: 5 }, () => field()).join('')}
                    <div class="admin-form-section-title admin-form-section-title--donor">${line('admin-skeleton-line--subheading')}</div>
                    ${Array.from({ length: 10 }, () => field()).join('')}
                    ${formActions}
                </div>
                <div class="admin-list-section">${listHeading}${list}</div>
            </div>
        `;
    } else if (section === 'members') {
        content = `
            <div>
                <div class="admin-member-search-panel">
                    <div class="admin-member-search-panel__header" aria-hidden="true">
                        <div class="admin-member-search-panel__title">
                            <span class="admin-member-search-panel__icon"><span class="admin-skeleton-avatar admin-skeleton-icon"></span></span>
                            <div>
                                <p class="admin-member-search-panel__label">${line('admin-skeleton-line--subheading')}</p>
                                <p class="admin-member-search-panel__hint">${line('admin-skeleton-line--wide')}</p>
                            </div>
                        </div>
                    </div>
                    <div class="admin-member-search-panel__grid" aria-hidden="true">
                        ${Array.from({ length: 3 }, () => field()).join('')}
                        <div class="admin-member-search-panel__actions">
                            <span class="admin-member-search-panel__btn admin-member-search-panel__btn--primary admin-skeleton-control"></span>
                            <span class="admin-member-search-panel__btn admin-member-search-panel__btn--ghost admin-skeleton-control"></span>
                        </div>
                    </div>
                </div>
                <div class="admin-form-grid admin-route-skeleton__form" aria-hidden="true">
                    ${Array.from({ length: 9 }, () => field()).join('')}
                    ${formActions}
                </div>
                <div class="admin-list-section">${listHeading}${list}</div>
            </div>
        `;
    } else if (section === 'search') {
        content = `
            <div class="admin-route-skeleton__search-card">
                <div class="admin-route-skeleton__search-heading" aria-hidden="true">
                    <span class="admin-skeleton-avatar admin-skeleton-icon"></span>
                    ${line('admin-skeleton-line--subheading')}
                </div>
                <div class="admin-route-skeleton__search-filters" aria-hidden="true">
                    ${field()}
                    <div class="admin-route-skeleton__checkbox">
                        <span class="admin-skeleton-control admin-skeleton-control--checkbox"></span>
                        ${line('admin-skeleton-line--wide')}
                    </div>
                </div>
                ${list}
            </div>
        `;
    } else if (section === 'feedback') {
        content = `<div class="admin-panel-card"><div class="admin-list-section">${list}</div></div>`;
    } else if (section === 'requests') {
        content = `
            <div class="admin-panel-card admin-request-panel">
                <div class="admin-request-filters" aria-hidden="true">
                    ${Array.from({ length: 6 }, requestFilter).join('')}
                    <span class="admin-skeleton-control admin-skeleton-control--secondary"></span>
                </div>
                <div class="admin-request-summary" aria-hidden="true">
                    <span>${line('admin-skeleton-line--meta')}${line('admin-skeleton-line--meta')}</span>
                    <span>${line('admin-skeleton-line--meta')}${line('admin-skeleton-line--meta')}</span>
                </div>
                <div class="admin-blood-request-list">${list}</div>
            </div>
        `;
    }

    return `<div class="admin-route-skeleton__panel admin-route-skeleton__panel--${section}">${content}</div>`;
}

function getAdminListSkeletonSection(list) {
    const sectionByListId = {
        'admin-events-list': 'events',
        'admin-recent-donations-list': 'recent',
        'admin-members-list': 'members',
        'admin-feedback-list': 'feedback',
        'admin-blood-request-list': 'requests',
        'search-loading': 'search',
        'search-results': 'search'
    };
    if (sectionByListId[list.id]) return sectionByListId[list.id];

    const section = list.closest('[data-panel]')?.dataset.panel;
    return ['events', 'recent', 'members', 'search', 'feedback', 'requests'].includes(section)
        ? section
        : 'generic';
}

function initAdminSkeletons(isAdminRoute) {
    const scope = isAdminRoute ? document : document.querySelector('#admin-panel');
    if (!scope) return;

    scope.querySelectorAll('.admin-list-message').forEach(message => {
        const statusText = message.querySelector('.loading-banner__text');
        const label = statusText?.textContent.trim() || 'Loading data...';
        const i18nKey = statusText?.dataset.i18n || '';
        const section = getAdminListSkeletonSection(message);
        const list = message.closest('#admin-members-list');
        if (list) {
            // The placeholders use the same list grid as the registered member cards.
            list.innerHTML = skeletonCardsMarkup(label, i18nKey, section);
            list.querySelector('.admin-skeleton-status').setAttribute('role', 'status');
            return;
        }
        message.classList.add('admin-skeleton-list');
        message.setAttribute('aria-live', 'polite');
        message.innerHTML = skeletonCardsMarkup(label, i18nKey, section);
    });

    scope.querySelectorAll('#search-loading').forEach(message => {
        const statusText = message.querySelector('.search-loading__text');
        const label = statusText?.textContent.trim() || 'Loading donors...';
        const i18nKey = statusText?.dataset.i18n || '';
        const section = getAdminListSkeletonSection(message);
        message.classList.add('admin-skeleton-list');
        message.setAttribute('role', 'status');
        message.innerHTML = skeletonCardsMarkup(label, i18nKey, section);
    });

    scope.querySelectorAll('#admin-feedback-list').forEach(list => {
        if (list.childElementCount) return;
        const placeholder = document.createElement('div');
        placeholder.className = 'admin-list-message admin-skeleton-list';
        placeholder.setAttribute('role', 'status');
        placeholder.setAttribute('aria-live', 'polite');
        placeholder.innerHTML = skeletonCardsMarkup('Loading feedback...', '', 'feedback');
        list.append(placeholder);
    });
}

function showAdminRouteSkeleton(progress) {
    const panel = document.getElementById('admin-panel');
    const main = panel?.closest('main');
    if (!panel || !main) return;
    if (!panel.hidden) {
        progress.finish();
        document.dispatchEvent(new Event('preloader:done'));
        return;
    }

    const useMemberLayout = document.body.dataset.adminSection === 'members';
    let skeleton;
    if (useMemberLayout) {
        // Only the static form and member placeholders are painted until auth resolves.
        panel.inert = true;
        panel.setAttribute('aria-hidden', 'true');
        panel.setAttribute('data-member-loading', '');
        document.body.classList.add('admin-member-layout');
    } else {
        const requestedSection = new URLSearchParams(window.location.search).get('section');
        const section = document.body.dataset.adminSection || requestedSection || 'events';
        const isDashboard = document.body.classList.contains('admin-dashboard-page') && !requestedSection;
        const sectionClass = ['events', 'recent', 'members', 'search', 'feedback', 'requests'].includes(section)
            ? section
            : 'default';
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

        skeleton = document.createElement('div');
        skeleton.className = 'admin-route-skeleton';
        skeleton.setAttribute('role', 'status');
        skeleton.innerHTML = `
            <div class="admin-route-skeleton__sidebar" aria-hidden="true">
                ${Array.from({ length: 6 }, (_, index) => `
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
                ${isDashboard ? '' : routeSectionSkeletonMarkup(sectionClass)}
            </div>
        `;
        main.prepend(skeleton);
    }

    function clearSkeleton() {
        skeleton?.remove();
        if (!useMemberLayout) return;
        document.body.classList.remove('admin-member-layout');
        panel.removeAttribute('data-member-loading');
        panel.removeAttribute('aria-hidden');
        panel.inert = false;
    }

    let failure;
    function showStartupError() {
        if (!panel.hidden || failure) return;
        window.clearTimeout(startupTimeout);
        progress.hide();
        clearSkeleton();

        failure = document.createElement('div');
        failure.className = 'admin-startup-error admin-panel-card mx-auto mt-6 max-w-xl';
        failure.innerHTML = `
            <p role="alert"></p>
            <div class="admin-form-actions flex-wrap">
                <button type="button" class="admin-btn admin-btn--primary"></button>
                <a href="../index.html" class="admin-btn admin-btn--ghost"></a>
            </div>
        `;
        failure.querySelector('p').textContent = t('authNetworkError');
        const retry = failure.querySelector('button');
        retry.textContent = getCurrentLanguage() === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry';
        retry.addEventListener('click', () => window.location.reload());
        failure.querySelector('a').textContent = t('navHome');
        main.prepend(failure);
    }

    const startupTimeout = window.setTimeout(showStartupError, ADMIN_STARTUP_TIMEOUT_MS);
    document.addEventListener('admin:auth-error', showStartupError, { once: true });
    const observer = new MutationObserver(() => {
        if (panel.hidden) return;
        window.clearTimeout(startupTimeout);
        document.removeEventListener('admin:auth-error', showStartupError);
        clearSkeleton();
        failure?.remove();
        observer.disconnect();
        // Auth is done. Each section already has its own data loading state.
        progress.finish();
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
        showAdminRouteSkeleton(progress);
    } else {
        const revealWhenAdmin = () => {
            if (adminMode || !document.body.classList.contains('admin-mode')) return;
            adminMode = true;
            initAdminSkeletons(false);
            progress = createProgressBar();
            revealAdminHome();
            progress.start();
            progress.finish();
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
    window.addEventListener('pageshow', event => {
        if (event.persisted) progress?.hide();
    });
}

if (document.body) initAdminProgress();
else document.addEventListener('DOMContentLoaded', initAdminProgress, { once: true });
