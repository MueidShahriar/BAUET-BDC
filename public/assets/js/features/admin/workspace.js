import { renderAdminMembersList, clearAdminMemberForm, applyAdminMemberSearchFilters, resetAdminMemberSearchFilters } from './members.js';
import { deleteMember, deleteRecentDonation, deleteEvent, deleteFeedback } from './record-actions.js';
import { promoteMemberToAdmin, demoteAdminToMember, toggleMemberStatus } from './member-actions.js';
import { renderAdminRecentDonationsList, bindRecentDonationFilters } from './donations.js';
import { renderAdminEventsList } from './events.js';
import { renderAdminFeedbackList } from './feedback.js';
import state from '../../core/state.js';
import { canManageMember } from './roles.js';
import { showModalMessage } from '../../shared/modals.js';
import { update, ref } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { database } from '../../core/firebase-client.js';
import { showAdminSuccessToast } from './admin-toast.js?v=1';

const isAdminRoute = /\/(?:pages\/)?admin(?:-(?:events|recent|members|search|feedback|committee))?\.html$/i.test(window.location.pathname || '');
const standaloneAdminSources = {
    events: ['events'],
    recent: ['donors', 'recentDonations'],
    members: ['donors', 'recentDonations'],
    search: ['donors', 'recentDonations'],
    feedback: ['feedback'],
    committee: ['committee']
};
const sectionName = document.body.dataset.adminSection || new URLSearchParams(location.search).get('section');
const adminSection = isAdminRoute && document.getElementById('admin-section-' + sectionName) &&
    (Object.hasOwn(standaloneAdminSources, sectionName) || sectionName === 'requests')
    ? sectionName : '';
// A dashboard request only needs its own feed. Do not stream all donor profiles,
// donations and feedback into hidden panels on each admin navigation.
const adminSources = !isAdminRoute || adminSection === 'requests' ? [] :
    standaloneAdminSources[adminSection] || ['donors', 'events', 'recentDonations'];
const initialAdminDataPending = new Set(adminSection === 'requests' ? ['requests'] : adminSources);
function markInitialAdminDataReady(source) {
    if (!initialAdminDataPending.delete(source) || initialAdminDataPending.size) return;
    document.documentElement.dataset.adminInitialDataReady = 'true';
    document.dispatchEvent(new Event('admin:data-ready'));
}
function updateAdminOverviewCounts({ donors, donations, events } = {}) {
    const donorsEl = document.getElementById('admin-overview-donors');
    const donationsEl = document.getElementById('admin-overview-donations');
    const eventsEl = document.getElementById('admin-overview-events');
    if (donorsEl && donors != null) donorsEl.textContent = String(donors);
    if (donationsEl && donations != null) donationsEl.textContent = String(donations);
    if (eventsEl && events != null) eventsEl.textContent = String(events);
}

const adminListRenderers = {
    members: () => renderAdminMembersList(deleteMember, promoteMemberToAdmin, demoteAdminToMember, toggleMemberStatus),
    recent: () => renderAdminRecentDonationsList(deleteRecentDonation),
    events: () => renderAdminEventsList(deleteEvent),
    feedback: () => {
        if (!initialAdminDataPending.has('feedback')) renderAdminFeedbackList(deleteFeedback);
    }
};
const dirtyAdminLists = new Set(Object.keys(adminListRenderers));
const ADMIN_EDIT_FORMS = '#admin-recent-donor-form, #admin-recent-filters, #admin-member-form, .admin-member-search-panel';
const ADMIN_EDIT_BUTTONS = '.edit-member-btn, .edit-recent-btn';
let adminListRenderScheduled = false;

function getActiveAdminSection() {
    return document.querySelector('#admin-panel [data-panel]:not(.hidden)')?.dataset.panel;
}

function scheduleAdminListRender(section) {
    if (section) dirtyAdminLists.add(section);
    if (state.currentUserRole !== 'admin' || adminListRenderScheduled || !dirtyAdminLists.has(getActiveAdminSection())) return;
    adminListRenderScheduled = true;
    // Give the selected form a paint before building the cards below it.
    requestAnimationFrame(() => requestAnimationFrame(() => {
        adminListRenderScheduled = false;
        if (state.currentUserRole !== 'admin') return;
        const activeSection = getActiveAdminSection();
        const focusedField = document.activeElement;
        // Keep live list updates pending while an admin is editing or searching.
        if ((activeSection === 'members' || activeSection === 'recent') &&
            (focusedField?.matches(ADMIN_EDIT_BUTTONS) ||
                (focusedField?.matches('input, select, textarea') && focusedField.closest(ADMIN_EDIT_FORMS)))) return;
        if (dirtyAdminLists.delete(activeSection)) adminListRenderers[activeSection]();
    }));
}

function resetAdminMemberSearchInputs() {
    const nameInput = document.getElementById('admin-member-search-name');
    const phoneInput = document.getElementById('admin-member-search-phone');
    const bloodSelect = document.getElementById('admin-member-search-blood');
    if (nameInput) nameInput.value = '';
    if (phoneInput) phoneInput.value = '';
    if (bloodSelect) bloodSelect.value = '';
}

function applyAdminMemberRoleFilter(role) {
    state.memberDuplicatesOnly = false;
    state.memberSearchRole = role || '';
    state.memberSearchName = '';
    state.memberSearchPhone = '';
    state.memberSearchBlood = '';
    resetAdminMemberSearchInputs();
    scheduleAdminListRender('members');
}

function initAdminOverviewActions(selectSection) {
    const adminPanel = document.getElementById('admin-panel');
    if (!adminPanel || !selectSection) return;
    const params = new URLSearchParams(location.search);
    const section = document.body.dataset.adminSection || params.get('section');
    if (section === 'members' && params.get('role') === 'admin') {
        applyAdminMemberRoleFilter('admin');
    }
    const cards = adminPanel.querySelectorAll('.admin-overview-card[data-admin-action]');
    cards.forEach(card => {
        const handler = () => {
            const action = card.dataset.adminAction;
            if (action === 'members') {
                applyAdminMemberRoleFilter(card.dataset.adminRole === 'admin' ? 'admin' : '');
            }
            selectSection(action);
        };
        card.addEventListener('click', handler);
        card.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter' || ev.key === ' ') {
                ev.preventDefault();
                handler();
            }
        });
    });
}

function bindMemberControls() {
    const adminPanel = document.getElementById('admin-panel');
    adminPanel?.addEventListener('mousedown', event => {
        // The click moves focus to the form. Avoid a native focus scroll before it fires.
        if (event.button === 0 && event.target.closest(ADMIN_EDIT_BUTTONS)) event.preventDefault();
    });
    adminPanel?.addEventListener('focusout', event => {
        if (event.target.closest(`${ADMIN_EDIT_FORMS}, ${ADMIN_EDIT_BUTTONS}`)) scheduleAdminListRender();
    });

    bindRecentDonationFilters(() => { if (state.currentUserRole === 'admin') adminListRenderers.recent(); });

    const adminMemberForm = document.getElementById('admin-member-form');
    adminMemberForm?.addEventListener('submit', ev => {
        ev.preventDefault();
        if (!state.currentUser || state.currentUserRole !== 'admin') return;
        const fd = new FormData(adminMemberForm);
        const memberId = fd.get('id');
        if (!canManageMember(state.donorsList.find(member => member.id === memberId))) {
            clearAdminMemberForm();
            showModalMessage('success-modal', 'You cannot edit this account.', 'Permission denied');
            return;
        }
        const updatedData = {
            fullName: fd.get('fullName'), email: fd.get('email') || '', phone: fd.get('phone'), bloodGroup: fd.get('bloodGroup'), gender: fd.get('gender') || 'Other',
            location: fd.get('location'), department: fd.get('department'), batch: fd.get('batch'), lastDonateDate: fd.get('lastDonateDate'),
            isPhoneHidden: fd.get('gender') === 'Female' || fd.get('isPhoneHidden') === 'on', publicComment: fd.get('publicComment')
        };
        if (memberId) {
            update(ref(database, 'donors/' + memberId), updatedData)
                .then(() => { showAdminSuccessToast('Member profile updated successfully!'); clearAdminMemberForm(); })
                .catch(error => showModalMessage('success-modal', `Failed to update member: ${error.message}`, 'Error'));
        }
    });
    document.getElementById('clear-member-btn')?.addEventListener('click', clearAdminMemberForm);

    document.getElementById('admin-duplicate-toggle')?.addEventListener('click', () => {
        if (state.currentUserRole !== 'admin') return;
        state.memberDuplicatesOnly = !state.memberDuplicatesOnly;
        applyAdminMemberSearchFilters(deleteMember, promoteMemberToAdmin, demoteAdminToMember, toggleMemberStatus);
        document.getElementById('admin-members-list')?.scrollIntoView({ block: 'start' });
    });

    document.getElementById('admin-roster-toggle')?.addEventListener('click', () => {
        if (state.currentUserRole !== 'admin') return;
        const showAdmins = state.memberSearchRole !== 'admin';
        applyAdminMemberRoleFilter(showAdmins ? 'admin' : '');
        if (!showAdmins) return;
        const registeredMembers = document.getElementById('registered-members');
        registeredMembers.querySelector('h4').focus({ preventScroll: true });
        registeredMembers.scrollIntoView({
            behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
            block: 'start'
        });
    });

    document.getElementById('admin-member-search-btn')?.addEventListener('click', () => applyAdminMemberSearchFilters(deleteMember, promoteMemberToAdmin, demoteAdminToMember, toggleMemberStatus));
    document.getElementById('admin-member-search-reset')?.addEventListener('click', () => resetAdminMemberSearchFilters(deleteMember, promoteMemberToAdmin, demoteAdminToMember, toggleMemberStatus));
    document.getElementById('admin-member-search-blood')?.addEventListener('change', () => applyAdminMemberSearchFilters(deleteMember, promoteMemberToAdmin, demoteAdminToMember, toggleMemberStatus));
    ['admin-member-search-name', 'admin-member-search-phone'].forEach(id => document.getElementById(id)?.addEventListener('keydown', ev => {
        if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); applyAdminMemberSearchFilters(deleteMember, promoteMemberToAdmin, demoteAdminToMember, toggleMemberStatus); }
    }));
}

export { adminSection, markInitialAdminDataReady, isAdminRoute, adminSources, scheduleAdminListRender, updateAdminOverviewCounts, initAdminOverviewActions, bindMemberControls };
