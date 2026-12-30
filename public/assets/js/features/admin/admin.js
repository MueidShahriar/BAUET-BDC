import state from '../../core/state.js';
import { t } from '../../core/i18n/language-ui.js?v=10';

export const adminListStatus = { members: 'loading', recent: 'loading', events: 'loading' };

function canRenderAdminList(list, section) {
    if (!list || state.currentUserRole !== 'admin') return false;
    const status = adminListStatus[section];
    if (status === 'loading') return false;
    if (status === 'error') {
        list.innerHTML = `<div class="loading-banner admin-list-message" role="status" data-i18n="adminListLoadError">${t('adminListLoadError')}</div>`;
        return false;
    }
    return true;
}

function focusEditForm(form) {
    if (!form) return;
    form.querySelector('input:not([type="hidden"])')?.focus({ preventScroll: true });
    form.scrollIntoView({
        block: 'start',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    });
}

export function initAdminTabs(onTabChange) {
    const adminPanel = document.getElementById('admin-panel');
    if (!adminPanel) return;
    const tabs = adminPanel.querySelectorAll('.admin-tab');
    const panels = Array.from(adminPanel.querySelectorAll('[data-panel]'));
    const dashboardLink = adminPanel.querySelector('.admin-sidebar-link--dashboard');
    const standaloneSection = document.body.dataset.adminSection;
    const isDashboard = document.body.classList.contains('admin-dashboard-page');
    const selectSection = (section, { navigate = true } = {}) => {
        const targetPanel = panels.find(panel => panel.dataset.panel === section);
        const showAdminOnly = section === 'members' && state.memberSearchRole === 'admin';
        if (navigate) {
            const prefix = window.location.pathname.includes('/pages/') ? '' : 'pages/';
            const destination = section === 'requests'
                ? `${prefix}admin.html?section=requests`
                : `${prefix}admin-${section}.html${showAdminOnly ? '?role=admin' : ''}`;
            window.location.assign(destination);
            return;
        }
        if (!targetPanel) {
            return;
        }
        if (isDashboard) {
            document.body.classList.toggle('admin-section-view', Boolean(section));
            dashboardLink?.classList.toggle('active', !section);
            if (section) dashboardLink?.removeAttribute('aria-current');
            else dashboardLink?.setAttribute('aria-current', 'page');
        }
        tabs.forEach(tab => {
            const active = tab.dataset.tab === section;
            tab.classList.toggle('active', active);
            tab.setAttribute('aria-pressed', String(active));
        });
        panels.forEach(panel => panel.classList.toggle('hidden', panel !== targetPanel));
        onTabChange?.();
    };
    tabs.forEach(tab => {
        tab.addEventListener('click', () => selectSection(tab.dataset.tab));
    });
    if (isDashboard) {
        document.querySelector('.site-navbar')?.addEventListener('click', event => {
            if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            const link = event.target.closest('.admin-mobile-sections a');
            const section = link?.pathname.match(/\/admin-([a-z]+)\.html$/)?.[1];
            if (!section || !panels.some(panel => panel.dataset.panel === section)) return;
            event.preventDefault();
            selectSection(section);
        });
    }
    const requestedSection = standaloneSection || new URLSearchParams(window.location.search).get('section');
    if (requestedSection) selectSection(requestedSection, { navigate: false });
    return selectSection;
}

export { canRenderAdminList, focusEditForm };
