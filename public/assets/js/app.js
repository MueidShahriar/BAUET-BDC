
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
    getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
    signOut, onAuthStateChanged, sendPasswordResetEmail, deleteUser
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
    getDatabase, ref, push, set, onValue, update, query, orderByChild, equalTo, runTransaction, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

import { firebaseConfig } from "./modules/firebase-config.js";
import { initLanguageSystem, t } from "./modules/language-ui.js?v=10";

import state from "./modules/state.js";
import { finishPreloader } from "./modules/preloader.js?v=14";
import { initHeader, initMobileMenu } from "./modules/header.js?v=24";
import { initFloatObserver } from "./modules/float-observer.js";
import { initBackToTop } from "./modules/back-to-top.js?v=11";
import {
    openModal, closeModal, showModalMessage, attachConfirmHandler
} from "./modules/modals.js";
import {
    buildDonorIndex,
    normalizeDonorId, getDonorIdNumber, getMaxDonorIdNumber, DONOR_ID_COUNTER_SEED,
    formatPhoneForDisplay, getEventDateValue, parseDonationDate
} from "./modules/utils.js?v=1";
import { setCountTarget, initStatsCounter } from "./modules/stats-counter.js?v=3";
import {
    refreshDashboardCharts,
    setupStatsVisibilityObserver, initDashboardRefreshTimer
} from "./modules/dashboard.js?v=15";
import { renderPublicEvents, initEventControls } from "./modules/events-render.js?v=1";
import {
    renderRecentDonorsCarousel, setRecentLoading, initCarousel
} from "./modules/carousel.js?v=8";
import {
    setSearchLoading, runSearch, initSearch
} from "./modules/search.js?v=50";
import {
    adminListStatus, setAdminRosterIds,
    renderAdminMembersList, renderAdminEventsList,
    clearAdminEventForm, clearAdminRecentDonorForm, clearAdminMemberForm,
    applyAdminMemberSearchFilters, resetAdminMemberSearchFilters, initAdminTabs,
    renderAdminRecentDonationsList, renderAdminFeedbackList, hasDonationVerification
} from "./modules/admin.js?v=28";
import { updateLoginButtonState, initAuth } from "./modules/auth.js?v=27";
import { initJoinForm } from "./modules/join-form.js?v=18";
import { normalizeDonorGender } from "./modules/donor-gender.mjs";
import { initVisitorTracker } from "./modules/visitor-tracker.js?v=2";
import { initLeaderboardFilters, renderDonorLeaderboard, renderDonorTicker } from "./modules/leaderboard.js?v=12";
import { showAdminSuccessToast } from "./modules/admin-toast.js?v=1";
import { watchAdminRoster } from "./modules/admin-roster.js?v=4";
import { watchPublicRecords } from "./modules/public-records.js?v=8";

const app = initializeApp(firebaseConfig);
const loadAnalytics = () => {
    import("https://www.gstatic.com/firebasejs/10.12.2/firebase-analytics.js")
        .then(async ({ getAnalytics, isSupported }) => {
            if (await isSupported()) getAnalytics(app);
        })
        .catch(() => {}); // Analytics must not block the site or sign-in.
};
if (document.readyState === 'complete') loadAnalytics();
else window.addEventListener('load', loadAnalytics, { once: true });
const auth = getAuth(app);
const database = getDatabase(app);

const donorsRef        = ref(database, 'donors');
const eventsRef        = ref(database, 'events');
const recentDonationsRef = ref(database, 'recentDonations');
const feedbackRef      = ref(database, 'feedback');
const DEFAULT_RECENT_DONATION_CENTER = 'Mojumdar Clinic, Bagatipara';
const isAdminRoute = /\/(?:pages\/)?admin(?:-(?:events|recent|members|search|feedback|committee))?\.html$/i.test(window.location.pathname || '');
const isLeaderboardRoute = /\/pages\/leaderboard\.html$/i.test(window.location.pathname || '');
const standaloneAdminSources = {
    events: ['events'],
    recent: ['donors', 'recentDonations'],
    members: ['donors', 'recentDonations'],
    search: ['donors'],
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
let stopAdminDonors;
let stopAdminRecent;
let stopAdminFeedback;
let adminRoster;
let donationReport;
function markInitialAdminDataReady(source) {
    if (!initialAdminDataPending.delete(source) || initialAdminDataPending.size) return;
    document.documentElement.dataset.adminInitialDataReady = 'true';
    document.dispatchEvent(new Event('admin:data-ready'));
}
function syncDonationReport() {
    donationReport?.setDonations(
        state.currentUser && state.currentUserRole === 'admin' &&
        adminListStatus.recent === 'ready'
            ? state.recentDonationsList : null
    );
}

function loadDonationReport() {
    const form = document.querySelector('[data-donation-report]');
    if (!form || donationReport) return;
    import('./modules/pdf-report.js?v=14')
        .then(({ initDonationReport }) => {
            donationReport = initDonationReport(form, {
                onError: message => showModalMessage('success-modal', message, 'Error')
            });
            syncDonationReport();
        })
        .catch(error => console.error('Failed to load the donation report tools:', error));
}

function loadBloodRequestAdmin() {
    if (!document.getElementById('admin-section-requests') || (adminSection && adminSection !== 'requests')) return;
    import('./modules/blood-request-admin.js?v=10')
        .then(({ initBloodRequestAdmin }) => initBloodRequestAdmin({
            database, auth, ref, onValue, update, query, orderByChild, equalTo,
            overview: !adminSection, onReady: () => markInitialAdminDataReady('requests')
        }))
        .catch(error => {
            markInitialAdminDataReady('requests');
            console.error('Failed to load blood request administration:', error);
            const list = document.getElementById('admin-blood-request-list');
            if (list) list.innerHTML = '<div class="admin-request-empty admin-request-empty--error" role="alert"><strong>Could not open blood request management.</strong><span>Please refresh the dashboard and try again.</span></div>';
        });
}

function updateAdminOverviewCounts({ donors, donations, events } = {}) {
    const donorsEl = document.getElementById('admin-overview-donors');
    const donationsEl = document.getElementById('admin-overview-donations');
    const eventsEl = document.getElementById('admin-overview-events');
    if (donorsEl && donors != null) donorsEl.textContent = String(donors);
    if (donationsEl && donations != null) donationsEl.textContent = String(donations);
    if (eventsEl && events != null) eventsEl.textContent = String(events);
}

function setDonationCount(count) {
    setCountTarget('lives-helped-count', count);
    updateAdminOverviewCounts({ donations: count });
}

function setDonationCountUnavailable() {
    const count = document.getElementById('lives-helped-count');
    if (count) count.textContent = '—';
    updateAdminOverviewCounts({ donations: '—' });
}

function refreshPublicDonorViews() {
    runInitStep('donor charts', refreshDashboardCharts);
    const loading = adminListStatus.members === 'loading' || adminListStatus.recent === 'loading';
    const unavailable = adminListStatus.members === 'error' || adminListStatus.recent === 'error';

    if (isLeaderboardRoute && document.getElementById('leaderboard-filters')) {
        if (!loading) initLeaderboardFilters(state.donorsList || [], state.recentDonationsList || []);
        return;
    }
    const container = document.getElementById('leaderboard-list');
    const rawLimit = container?.dataset?.limit || '';
    let limit = 5;
    if (rawLimit === 'all') {
        limit = Math.max(0, state.donorsList?.length || 0);
    } else if (rawLimit) {
        const parsed = Number(rawLimit);
        if (Number.isFinite(parsed) && parsed > 0) limit = parsed;
    }
    if (!loading) {
        renderDonorLeaderboard(state.donorsList || [], state.recentDonationsList || [], { limit, unavailable });
    }
    renderDonorTicker(state.donorsList || [], state.recentDonationsList || [], { loading, unavailable });
}

function getRecentDonationCenterForDonor(donor) {
    const lastInfo = donor?.lastDonationInfo || {};
    return (
        lastInfo.location?.toString().trim()
        || DEFAULT_RECENT_DONATION_CENTER
    );
}

function findDonorForRecentDonationInput(rawId) {
    const trimmedInput = (rawId || '').toString().trim();
    const normalizedInput = normalizeDonorId(trimmedInput);
    if (!trimmedInput && !normalizedInput) return null;
    return state.donorsList.find(donor => {
        const normalizedDonorId = normalizeDonorId(donor?.donorId || donor?.rawDonorId);
        return (
            (normalizedInput && normalizedDonorId === normalizedInput)
            || donor?.donorId === trimmedInput
            || donor?.rawDonorId === trimmedInput
            || donor?.id === trimmedInput
        );
    }) || null;
}

function fillRecentDonorFromId({ onlyEmpty = false } = {}) {
    const idField = document.getElementById('donor-id');
    const rawId = idField?.value.trim();
    if (!rawId || (onlyEmpty && (document.activeElement === idField || document.getElementById('admin-recent-donor-id')?.value))) return;
    const normalizedId = normalizeDonorId(rawId);
    if (normalizedId && rawId !== normalizedId) idField.value = normalizedId;

    const match = findDonorForRecentDonationInput(rawId);
    if (!match) return;
    const lastInfo = match.lastDonationInfo || {};
    const fieldValues = {
        'donor-name': match.fullName || match.name || '',
        'donor-blood-group': match.bloodGroup || '',
        'donor-location': getRecentDonationCenterForDonor(match),
        'donor-department': match.department || lastInfo.department || '',
        'donor-batch': match.batch || lastInfo.batch || '',
        'donor-age': match.age || lastInfo.age || '',
        'donor-number': formatPhoneForDisplay(match.phone || ''),
        'donor-weight': match.weight || lastInfo.weight || ''
    };
    for (const [id, value] of Object.entries(fieldValues)) {
        const field = document.getElementById(id);
        if (field && (!onlyEmpty || !field.value.trim())) field.value = value;
    }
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
const ADMIN_EDIT_FORMS = '#admin-recent-donor-form, #admin-member-form, .admin-member-search-panel';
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

function saveEvent(eventData) {
    if (!state.currentUser || state.currentUserRole !== 'admin') {
        showModalMessage('success-modal', 'You do not have permission to perform this action.', 'Permission Denied');
        return;
    }
    const eventId = eventData.id;
    delete eventData.id;
    if (eventId) {
        update(ref(database, 'events/' + eventId), eventData)
            .then(() => showAdminSuccessToast('Event updated successfully!'))
            .catch(error => showModalMessage('success-modal', `Failed to update event: ${error.message}`, 'Error'));
    } else {
        set(push(eventsRef), eventData)
            .then(() => showAdminSuccessToast('New event created successfully!'))
            .catch(error => showModalMessage('success-modal', `Failed to create event: ${error.message}`, 'Error'));
    }
    clearAdminEventForm();
}

const recycleTools = () => import('./modules/recycle-bin.js?v=2');

function confirmArchive(type, id, label) {
    if (state.currentUserRole !== 'admin') return;
    const bn = document.documentElement.lang === 'bn';
    attachConfirmHandler(async () => {
        const modal = document.getElementById('delete-confirm-modal');
        document.getElementById('delete-confirm').disabled = true;
        try {
            const { archiveRecord } = await recycleTools();
            await archiveRecord(type, id);
            if (type === 'members' && document.getElementById('admin-member-id')?.value === id) clearAdminMemberForm();
            if (type === 'events' && document.getElementById('admin-event-id')?.value === id) clearAdminEventForm();
            if (type === 'donations' && document.getElementById('admin-recent-donor-id')?.value === id) clearAdminRecentDonorForm();
            closeModal(modal);
            showAdminSuccessToast(bn ? 'রিসাইকেল বিনে সরানো হয়েছে।' : label + ' moved to the Recycle Bin.');
        } catch (error) {
            closeModal(modal);
            showModalMessage('success-modal', error.message, bn ? 'সরানো যায়নি' : 'Could not move record');
        } finally {
            document.getElementById('delete-confirm').disabled = false;
        }
    }, {
        title: bn ? 'রিসাইকেল বিনে সরাবেন?' : 'Move ' + label + ' to Recycle Bin?',
        message: bn ? 'পরে রিসাইকেল বিন থেকে এটি ফিরিয়ে আনতে পারবেন।' : 'You can restore this record from the Recycle Bin later.',
        confirmText: bn ? 'বিনে সরান' : 'Move to bin'
    });
}

const deleteEvent = id => confirmArchive('events', id, 'Event');
const deleteMember = id => confirmArchive('members', id, 'Member');
const deleteRecentDonation = id => confirmArchive('donations', id, 'Donation');
const deleteFeedback = id => confirmArchive('feedback', id, 'Feedback');

function confirmDonationVerification(record) {
    const adminUid = state.currentUser?.uid;
    if (!record || !adminUid || state.currentUserRole !== 'admin') return;
    const bn = document.documentElement.lang === 'bn';
    const revoke = hasDonationVerification(record);
    const donorId = normalizeDonorId(record.donorId);
    const matches = state.donorsList.filter(donor => donor.donorId === donorId);
    const date = record.date || record.donationDate;
    const bloodGroup = record.bloodGroup || record.blood;
    const location = record.location;
    const title = revoke ? (bn ? 'যাচাই সরাবেন?' : 'Remove verification?') : (bn ? 'রক্তদান যাচাই করবেন?' : 'Verify donation?');
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Dhaka' }).format(new Date());
    if (!revoke && (!donorId || matches.length !== 1 || !bloodGroup || !location ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
        !new Date(date).toISOString().startsWith(date) || date > today)) {
        showModalMessage('success-modal', bn ? 'সঠিক সদস্য আইডি, তারিখ, রক্তের গ্রুপ ও স্থান নিশ্চিত করুন।'
            : 'Check that the ID matches one registered donor and the donation has a valid date, blood group and location.', title);
        return;
    }
    const details = [donorId, matches[0]?.fullName || record.name, date, bloodGroup, location].filter(Boolean);
    attachConfirmHandler(async () => {
        const modal = document.getElementById('delete-confirm-modal');
        const button = document.getElementById('delete-confirm');
        button.disabled = true;
        try {
            // The admin list is subscribed to this record. Abort on removal or a concurrent edit.
            const result = await runTransaction(ref(database, 'recentDonations/' + record.id), current => {
                if (!current || normalizeDonorId(current.donorId) !== donorId ||
                    (current.date || current.donationDate) !== date || (current.bloodGroup || current.blood) !== bloodGroup ||
                    current.location !== location || current.verification?.at !== record.verification?.at) return;
                return { ...current, verification: revoke ? null : {
                    adminUid, at: serverTimestamp(), donorUid: matches[0].id, donorId, date, bloodGroup, location
                } };
            }, { applyLocally: false });
            if (!result.committed) throw new Error('Donation changed');
            closeModal(modal);
            showAdminSuccessToast(revoke ? (bn ? 'যাচাই সরানো হয়েছে।' : 'Verification removed.')
                : (bn ? 'রক্তদান যাচাই হয়েছে।' : 'Donation verified.'));
        } catch {
            closeModal(modal);
            showModalMessage('success-modal', bn ? 'তথ্যটি আবার দেখে চেষ্টা করুন।' : 'Could not save verification. Review the latest record and try again.', title);
        } finally { button.disabled = false; }
    }, {
        title, message: details.join(' · '),
        confirmText: revoke ? (bn ? 'সরান' : 'Remove') : (bn ? 'যাচাই করুন' : 'Verify')
    });
}

function toggleMemberStatus(memberId, memberData) {
    if (!state.currentUser || state.currentUserRole !== 'admin') {
        showModalMessage('success-modal', 'You do not have permission to perform this action.', 'Permission Denied');
        return;
    }
    if (!memberId || !memberData) return;
    const isActive = memberData.isActive !== false;
    const memberName = memberData.fullName || memberData.name || 'this member';
    const nextStatus = !isActive;
    attachConfirmHandler(() => {
        const modal = document.getElementById('delete-confirm-modal');
        update(ref(database, 'donors/' + memberId), { isActive: nextStatus })
            .then(() => {
                closeModal(modal);
                showAdminSuccessToast(`${memberName} has been ${nextStatus ? 'activated' : 'deactivated'}.`);
            })
            .catch(error => {
                closeModal(modal);
                showModalMessage('success-modal', `Failed to update member status: ${error.message}`, 'Error');
            });
    }, {
        title: nextStatus ? 'Activate Member' : 'Deactivate Member',
        message: nextStatus
            ? `Activate ${memberName} and show this donor in public search?`
            : `Deactivate ${memberName}? The record will remain in the admin dashboard but disappear from public donor search.`,
        confirmText: nextStatus ? 'Activate' : 'Deactivate',
        confirmClass: nextStatus
            ? 'px-5 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700'
            : 'px-5 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600'
    });
}

function promoteMemberToAdmin(memberId, memberData) {
    if (!state.currentUser || state.currentUserRole !== 'admin') {
        showModalMessage('success-modal', 'You do not have permission to perform this action.', 'Permission Denied');
        return;
    }

    if (!memberId) return;

    if ((memberData?.role || 'member') === 'admin') {
        showModalMessage('success-modal', 'This member is already an admin.', 'No Changes Needed');
        return;
    }

    const memberName = memberData?.fullName || memberData?.name || 'this member';

    attachConfirmHandler(() => {

        const modal = document.getElementById('delete-confirm-modal');

        update(ref(database, 'donors/' + memberId), { role: 'admin' })

            .then(() => {
                closeModal(modal);

                showAdminSuccessToast(`${memberName} is now an admin.`);

                clearAdminMemberForm();
            })

            .catch(error => {
                closeModal(modal);

                showModalMessage(
                    'success-modal',
                    `Failed to update role: ${error.message}`,
                    'Error'
                );
            });

    }, {
        title: 'Promote Member to Admin',

        message:
            `Are you sure you want to make ${memberName} an admin?`,

        confirmText: 'Promote to Admin',

        confirmClass:
            'px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700'
    });
}

function demoteAdminToMember(memberId, memberData) {

    if (!state.currentUser || state.currentUserRole !== 'admin') {
        showModalMessage(
            'success-modal',
            'You do not have permission to perform this action.',
            'Permission Denied'
        );

        return;
    }

    if (!memberId) return;

    if ((memberData?.role || 'member') !== 'admin') {
        showModalMessage(
            'success-modal',
            'This member is already a member.',
            'No Changes Needed'
        );

        return;
    }

    const memberName =
        memberData?.fullName || memberData?.name || 'this member';

    attachConfirmHandler(() => {

        const modal = document.getElementById('delete-confirm-modal');

        update(ref(database, 'donors/' + memberId), { role: 'member' })

            .then(() => {
                closeModal(modal);

                showAdminSuccessToast(`${memberName} is now a member.`);

                clearAdminMemberForm();
            })

            .catch(error => {
                closeModal(modal);

                showModalMessage(
                    'success-modal',
                    `Failed to update role: ${error.message}`,
                    'Error'
                );
            });

    }, {
        title: 'Make Admin to Member',

        message:
            `Are you sure you want to make ${memberName} to member?`,

        confirmText: 'Make Member',

        confirmClass:
            'px-5 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600'
    });
}

function callUpdateLogin() {
    if (!state.currentUser) syncDonationReport();
    if (!state.currentUser && adminRoster) {
        adminRoster.stop();
        adminRoster = undefined;
    }
    updateLoginButtonState(database, ref, onValue, (role) => {
        if (isAdminRoute && role === 'admin') {
            finishPreloader();
            if (adminSources.includes('donors') && !stopAdminDonors) {
                stopAdminDonors = onValue(donorsRef, snapshot => handleDonors(snapshot.val()), handleDonorLoadError);
            }
            if (adminSources.includes('recentDonations') && !stopAdminRecent) {
                stopAdminRecent = onValue(recentDonationsRef, snapshot => handleRecentDonations(snapshot.val()), handleRecentLoadError);
            }
            if (adminSources.includes('feedback') && !stopAdminFeedback) {
                stopAdminFeedback = onValue(feedbackRef, handleFeedback, handleFeedbackLoadError);
            }
            if (document.body.dataset.adminSection === 'members' && !adminRoster) {
                adminRoster = watchAdminRoster(database, () => ({
                    donors: state.donorsList,
                    donorStatus: adminListStatus.members
                }), ids => {
                    setAdminRosterIds(ids);
                    if (state.memberSearchRole === 'admin') scheduleAdminListRender('members');
                });
            }
            loadBloodRequestAdmin();
            recycleTools().then(module => {
                module.initRecycleBin();
                if (!adminSection) return import('./modules/error-dashboard.js?v=2').then(({ initErrorDashboard }) => initErrorDashboard());
            }).catch(error => console.error('Admin tools unavailable:', error));
        } else if (stopAdminDonors || stopAdminRecent || stopAdminFeedback) {
            adminRoster?.stop();
            adminRoster = undefined;
            stopAdminDonors?.();
            stopAdminRecent?.();
            stopAdminFeedback?.();
            stopAdminDonors = stopAdminRecent = stopAdminFeedback = undefined;
            state.donorsList = [];
            state.donorsByGroup.clear();
            state.feedbackList = [];
            state.recentDonationsList = [];
            adminListStatus.members = 'loading';
            adminListStatus.recent = 'loading';
            updateAdminOverviewCounts({ donors: '—' });
        }
        syncDonationReport();
        scheduleAdminListRender();
        requestAnimationFrame(() => ensureUniqueDonorIds());
    });
}

function setSearchErrorState(message) {
    const searchResults = document.getElementById('search-results');
    if (searchResults) {
        searchResults.innerHTML = `<div class="text-gray-500 italic">${message}</div>`;
    }
    setSearchLoading(false);
}

function runInitStep(label, callback) {
    try {
        callback();
    } catch (error) {
        window.dispatchEvent(new Event('bdc:startup-error'));
        console.error(`Failed to initialize ${label}:`, error);
    }
}

function scheduleChatbotInit() {
    const loadChatbot = () => {
        import("./modules/chatbot.js?v=32")
            .then(({ initChatbot }) => initChatbot({ adminWorkspace: isAdminRoute }))
            .catch(error => console.error('Failed to load chatbot:', error));
    };

    if (isAdminRoute) {
        loadChatbot();
    } else if ('requestIdleCallback' in window) {
        window.requestIdleCallback(loadChatbot, { timeout: 1500 });
    } else {
        window.setTimeout(loadChatbot, 500);
    }
}

function getDonorIdRepairPlan() {
    const donors = [...state.donorsList]
        .filter(donor => donor?.id)
        .sort((a, b) => {
            const aDate = a.createdAt ? new Date(a.createdAt).getTime() : 0;
            const bDate = b.createdAt ? new Date(b.createdAt).getTime() : 0;
            if (aDate !== bDate) return aDate - bDate;
            return String(a.id).localeCompare(String(b.id));
        });
    const used = new Set();
    const formatUpdates = [];
    const needsNewId = [];
    let maxUsed = getMaxDonorIdNumber(donors);

    donors.forEach((donor) => {
        const rawDonorId = donor.rawDonorId ?? donor.donorId;
        const normalized = normalizeDonorId(rawDonorId);
        const numericId = getDonorIdNumber(normalized);
        if (normalized && numericId && !used.has(numericId)) {
            used.add(numericId);
            maxUsed = Math.max(maxUsed, numericId);
            if (String(rawDonorId || '').trim() !== normalized) {
                formatUpdates.push({ donor, donorId: normalized });
            }
            return;
        }
        needsNewId.push(donor);
    });

    const signature = [
        ...formatUpdates.map(item => `format:${item.donor.id}:${item.donorId}`),
        ...needsNewId.map(donor => `new:${donor.id}`)
    ].join('|');
    return { formatUpdates, needsNewId, maxUsed, signature };
}

async function ensureUniqueDonorIds() {
    // Public lists are arrays: their numeric positions are not Firebase user keys.
    if (!isAdminRoute || state.currentUserRole !== 'admin' || state.donorIdRepairInFlight || !state.donorsList.length) return;
    const plan = getDonorIdRepairPlan();
    if (!plan.signature || plan.signature === state.donorIdRepairSignature) return;

    state.donorIdRepairInFlight = true;
    try {
        const updates = {};
        plan.formatUpdates.forEach(({ donor, donorId }) => {
            updates[`/donors/${donor.id}/donorId`] = donorId;
        });

        if (plan.needsNewId.length) {
            const result = await runTransaction(ref(database, 'stats/donorIdCounter'), (current) => {
                const currentNum = getDonorIdNumber(current);
                const safeCurrent = Math.max(
                    Number.isFinite(currentNum) ? currentNum : DONOR_ID_COUNTER_SEED,
                    plan.maxUsed,
                    DONOR_ID_COUNTER_SEED
                );
                return safeCurrent + plan.needsNewId.length;
            });
            if (!result.committed) throw new Error('Donor ID repair transaction was not committed.');
            const finalCounter = getDonorIdNumber(result.snapshot.val());
            if (!finalCounter) throw new Error('Donor ID repair did not return a valid counter.');
            const firstNewId = finalCounter - plan.needsNewId.length + 1;
            plan.needsNewId.forEach((donor, index) => {
                updates[`/donors/${donor.id}/donorId`] = normalizeDonorId(firstNewId + index);
            });
        }

        if (Object.keys(updates).length) {
            await update(ref(database), updates);
        }
        state.donorIdRepairSignature = plan.signature;
    } catch (error) {
        console.error('Failed to repair donor IDs:', error);
    } finally {
        state.donorIdRepairInFlight = false;
    }
}

function handleDonors(data) {
    try {
        const firstDonorLoad = adminListStatus.members === 'loading';
        state.donorsList = Object.entries(data || {})
            .filter(([, donor]) => donor && typeof donor === 'object' && !Array.isArray(donor))
            .map(([key, donor]) => ({ ...donor, id: key }));
        state.donorsList.forEach((donor) => {
            donor.gender = normalizeDonorGender(donor.gender);
            donor.rawDonorId = donor.donorId;
            donor.donorId = normalizeDonorId(donor.rawDonorId);
        });
        buildDonorIndex(state.donorsList, state);
        if (isAdminRoute) runSearch();
        adminListStatus.members = 'ready';
        scheduleAdminListRender('members');
        if (firstDonorLoad && state.currentUserRole === 'admin') fillRecentDonorFromId({ onlyEmpty: true });
        if (firstDonorLoad && !isAdminRoute && state.recentDonationsList.length) {
            renderRecentDonorsCarousel(state.recentDonationsList);
        }
        setCountTarget('donor-count', state.donorsList.length);
        if (isAdminRoute) updateAdminOverviewCounts({ donors: state.donorsList.length });
        refreshPublicDonorViews();
        ensureUniqueDonorIds();
    } catch (error) {
        console.error('Failed to process donors:', error);
        adminListStatus.members = 'error';
        if (isAdminRoute) updateAdminOverviewCounts({ donors: '—' });
        scheduleAdminListRender('members');
        setSearchErrorState('Donor data could not be shown right now. Please refresh and try again.');
        refreshPublicDonorViews();
    } finally {
        adminRoster?.render();
        syncDonationReport();
        markInitialAdminDataReady('donors');
    }
}

function handleDonorLoadError(err) {
    console.error("Failed to load donors:", err);
    adminListStatus.members = 'error';
    if (isAdminRoute) updateAdminOverviewCounts({ donors: '—' });
    scheduleAdminListRender('members');
    try {
        setSearchErrorState('Donor data could not be loaded right now.');
        const donorCount = document.getElementById('donor-count');
        if (donorCount && !donorCount.hasAttribute('data-count-to')) donorCount.textContent = '—';
        state.donorsList = [];
        state.donorsByGroup.clear();
        refreshPublicDonorViews();
    } catch (error) {
        console.error('Failed to render empty leaderboard:', error);
    } finally {
        adminRoster?.render();
        syncDonationReport();
        markInitialAdminDataReady('donors');
    }
}

if (!isAdminRoute) {
    watchPublicRecords('donors', handleDonors, handleDonorLoadError);
    watchPublicRecords('recent-donations', handleRecentDonations, handleRecentLoadError);
}

const homeEventCount = document.querySelector('#event-count[data-count-animate]');

function getEventRecords(data) {
    return Object.entries(data || {})
        .filter(([, event]) => event && typeof event === 'object')
        .map(([id, event]) => ({ id, ...event }));
}

function updateEventCount(events) {
    if (homeEventCount) {
        setCountTarget('event-count', events.length);
        return;
    }

    const currentYear = new Date().getFullYear();
    const eventsThisYear = events.filter((event) => {
        // Admin event dates are calendar dates, not UTC instants that can shift to the previous year.
        const year = /^\d{4}-\d{2}-\d{2}$/.test(event?.date)
            ? new Date(event.date).getUTCFullYear()
            : getEventDateValue(event)?.getFullYear();
        return year === currentYear;
    }).length;
    setCountTarget('event-count', eventsThisYear);
}

let usingLiveEvents = false;
// The realtime connection can stall without calling either subscription callback.
let eventCountFallback = homeEventCount ? window.setTimeout(loadHomeEventCount, 2500) : null;

async function loadHomeEventCount() {
    eventCountFallback = null;
    try {
        const response = await fetch(new URL('/events.json?shallow=true', firebaseConfig.databaseURL), {
            signal: AbortSignal.timeout(5000)
        });
        if (!response.ok) throw new Error(`Events request failed (HTTP ${response.status}).`);
        const data = await response.json();
        if (data !== null && typeof data !== 'object') throw new Error('Invalid events response.');
        if (!usingLiveEvents) setCountTarget('event-count', Object.keys(data || {}).length);
    } catch (error) {
        if (!usingLiveEvents && homeEventCount.querySelector('.home-metric-skeleton')) {
            console.warn('Failed to load the homepage event count:', error);
            homeEventCount.textContent = '—';
        }
    } finally {
        if (!usingLiveEvents) eventCountFallback = window.setTimeout(loadHomeEventCount, 30000);
    }
}

if (homeEventCount || adminSources.includes('events')) onValue(eventsRef, (snapshot) => {
    state.eventsList = getEventRecords(snapshot.val());
    updateEventCount(state.eventsList);
    usingLiveEvents = true;
    window.clearTimeout(eventCountFallback);
    eventCountFallback = null;
    adminListStatus.events = 'ready';
    scheduleAdminListRender('events');
    renderPublicEvents();
    updateAdminOverviewCounts({ events: state.eventsList.length });
    markInitialAdminDataReady('events');
}, err => {
    console.error("Failed to load events:", err);
    if (eventCountFallback !== null) {
        window.clearTimeout(eventCountFallback);
        loadHomeEventCount();
    }
    adminListStatus.events = 'error';
    scheduleAdminListRender('events');
    markInitialAdminDataReady('events');
});

function handleRecentDonations(data) {
    try {
        const list = Object.entries(data || {}).map(([id, record]) => ({
            ...record,
            id,
            donorId: normalizeDonorId(record.donorId) || record.donorId
        }));
        list.sort((a, b) => {
            const ad = parseDonationDate(a.date || a.donationDate)?.getTime() ?? 0;
            const bd = parseDonationDate(b.date || b.donationDate)?.getTime() ?? 0;
            return bd - ad;
        });
        state.recentDonationsList = list;
        adminListStatus.recent = 'ready';
        scheduleAdminListRender('recent');
        renderRecentDonorsCarousel(list);
        setDonationCount(list.length);
        setRecentLoading(false);
        refreshPublicDonorViews();
    } catch (error) {
        console.error('Failed to process recent donations:', error);
        state.recentDonationsList = [];
        adminListStatus.recent = 'error';
        setDonationCountUnavailable();
        scheduleAdminListRender('recent');
        renderRecentDonorsCarousel([], { unavailable: true });
        setRecentLoading(false);
        refreshPublicDonorViews();
    } finally {
        scheduleAdminListRender('members');
        syncDonationReport();
        markInitialAdminDataReady('recentDonations');
    }
}

function handleRecentLoadError(err) {
    console.error("Failed to load recent donations:", err);
    adminListStatus.recent = 'error';
    setDonationCountUnavailable();
    scheduleAdminListRender('recent');
    try {
        state.recentDonationsList = [];
        renderRecentDonorsCarousel([], { unavailable: true });
        setRecentLoading(false);
        runInitStep('donor charts', refreshDashboardCharts);
        refreshPublicDonorViews();
    } catch (error) {
        console.error('Failed to render leaderboard without donation data:', error);
    } finally {
        scheduleAdminListRender('members');
        syncDonationReport();
        markInitialAdminDataReady('recentDonations');
    }
}

function handleFeedback(snapshot) {
    try {
        const data = snapshot.val();
        const list = [];
        if (data && typeof data === 'object') {
            for (const key in data) {
                if (Object.prototype.hasOwnProperty.call(data, key)) {
                    list.push({ id: key, ...data[key] });
                }
            }
        }
        list.sort((a, b) => {
            const ad = a.submittedAt ? new Date(a.submittedAt).getTime() : 0;
            const bd = b.submittedAt ? new Date(b.submittedAt).getTime() : 0;
            return bd - ad;
        });
        state.feedbackList = list;
        scheduleAdminListRender('feedback');
    } catch (error) {
        console.error('Failed to process feedback entries:', error);
        state.feedbackList = [];
        scheduleAdminListRender('feedback');
    }
    markInitialAdminDataReady('feedback');
}

function handleFeedbackLoadError(err) {
    console.error('Failed to load feedback entries:', err);
    state.feedbackList = [];
    scheduleAdminListRender('feedback');
    markInitialAdminDataReady('feedback');
}

function initContactScroll() {
    const fastScrollTo = (el, duration = 250) => {
        const root = document.documentElement;
        const headerH = parseFloat(getComputedStyle(root).getPropertyValue('--header-height')) || 0;
        const targetY = el.getBoundingClientRect().top + window.pageYOffset - headerH;
        const startY = window.pageYOffset;
        const dist = targetY - startY;
        const t0 = performance.now();
        const ease = t => 1 - Math.pow(1 - t, 3);
        const step = now => {
            const p = Math.min(1, (now - t0) / duration);
            window.scrollTo(0, startY + dist * ease(p));
            if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    };
    document.querySelectorAll('a[href="#contact"]').forEach(link => {
        link.addEventListener('click', e => {
            const target = document.getElementById('contact');
            if (!target) return;
            e.preventDefault();
            const mm = document.getElementById('mobile-menu');
            if (mm && !mm.classList.contains('hidden')) mm.classList.add('hidden');
            const prefersReduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
            if (prefersReduce) {
                const hH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-height')) || 0;
                window.scrollTo(0, target.getBoundingClientRect().top + window.pageYOffset - hH);
            } else {
                fastScrollTo(target, 160);
            }
            history.pushState ? history.pushState(null, '', '#contact') : (location.hash = '#contact');
        });
    });
}

function initPage() {
    runInitStep('header', () => initHeader());
    runInitStep('language system', () => initLanguageSystem());
    window.addEventListener('languageChanged', () => {
        callUpdateLogin();
        if (isAdminRoute) scheduleAdminListRender('recent');
    });

    const successModal      = document.getElementById('success-modal');
    const loginModal         = document.getElementById('login-modal');
    const deleteConfirmModal = document.getElementById('delete-confirm-modal');
    document.getElementById('success-close')?.addEventListener('click', () => closeModal(successModal));
    successModal?.querySelector('.absolute.inset-0')?.addEventListener('click', () => closeModal(successModal));
    document.getElementById('login-cancel')?.addEventListener('click', () => closeModal(loginModal));
    loginModal?.querySelector('.absolute.inset-0')?.addEventListener('click', () => closeModal(loginModal));
    document.getElementById('delete-cancel')?.addEventListener('click', () => closeModal(deleteConfirmModal));
    deleteConfirmModal?.querySelector('.absolute.inset-0')?.addEventListener('click', () => closeModal(deleteConfirmModal));
    document.addEventListener('keydown', ev => {
        if (ev.key === 'Escape') [successModal, loginModal, deleteConfirmModal].forEach(m => closeModal(m));
    });

    runInitStep('mobile menu', () => initMobileMenu());
    runInitStep('dashboard observer', () => setupStatsVisibilityObserver());
    runInitStep('dashboard refresh timer', () => initDashboardRefreshTimer());
    runInitStep('recent donations carousel', () => initCarousel());
    runInitStep('public events controls', () => initEventControls());
    if (document.getElementById('search-results')) runInitStep('donor search', () => initSearch(() => {
        if (!isAdminRoute || adminListStatus.members === 'ready') runSearch();
    }));
    runInitStep('back to top', () => initBackToTop());
    runInitStep('admin workspace', () => initAdminOverviewActions(initAdminTabs(scheduleAdminListRender)));
    runInitStep('contact scroll', () => initContactScroll());
    runInitStep('float observer', () => initFloatObserver());
    runInitStep('stats counter', () => initStatsCounter());
    runInitStep('chatbot loader', () => scheduleChatbotInit());

    const isHomePage = /\/(index\.html)?(\?.*)?(\#.*)?$/i.test(window.location.pathname);
    runInitStep('visitor tracker', () => initVisitorTracker(database, isHomePage)); 
    if (document.getElementById('join-form')) runInitStep('join form', () => initJoinForm({ auth, database, ref, set, runTransaction, createUserWithEmailAndPassword }));
    runInitStep('auth', () => initAuth({
        auth, database, ref, onValue,
        signInWithEmailAndPassword, signOut, sendPasswordResetEmail, onAuthStateChanged,
        updateLoginFn: callUpdateLogin
    }));

    const adminEventForm = document.getElementById('admin-event-form');
    adminEventForm?.addEventListener('submit', ev => {
        ev.preventDefault();
        const fd = new FormData(adminEventForm);
        saveEvent({
            title: fd.get('title'), date: fd.get('date'), time: fd.get('time'),
            location: fd.get('location'), description: fd.get('description'), id: fd.get('id')
        });
    });
    document.getElementById('clear-event-btn')?.addEventListener('click', clearAdminEventForm);

    const adminRecentDonorForm = document.getElementById('admin-recent-donor-form');
    document.getElementById('admin-recent-donations-list')?.addEventListener('click', event => {
        const id = event.target.closest('[data-verify-donation]')?.dataset.verifyDonation;
        if (id) confirmDonationVerification(state.recentDonationsList.find(record => record.id === id));
    });
    adminRecentDonorForm?.addEventListener('submit', ev => {
        ev.preventDefault();
        if (!state.currentUser || state.currentUserRole !== 'admin') return;
        const fd = new FormData(adminRecentDonorForm);
        const editId = fd.get('recent-donor-id')?.toString().trim();
        const donorIdRaw = fd.get('donor-id')?.toString().trim() || '';
        if (donorIdRaw && adminListStatus.members === 'loading') {
            showModalMessage('success-modal', t('adminDonorLookupPending'), t('adminMembers'));
            return;
        }
        const donorIdInput = normalizeDonorId(donorIdRaw);
        const matchedDonor = findDonorForRecentDonationInput(donorIdRaw);
        const donorData = {
            patientName: fd.get('patient-name'), patientProblem: fd.get('patient-problem'),
            patientAge: fd.get('patient-age'), patientAddress: fd.get('patient-address'),
            patientContact: fd.get('patient-contact'),
            name: fd.get('donor-name'), bloodGroup: fd.get('donor-blood-group'),
            location: fd.get('donor-location'), department: fd.get('donor-department'),
            batch: fd.get('donor-batch'), age: fd.get('donor-age'),
            weight: fd.get('donor-weight'),
            phone: fd.get('donor-number'), date: fd.get('donation-date'),
            donorId: donorIdInput || normalizeDonorId(matchedDonor?.donorId || matchedDonor?.rawDonorId)
        };
        if (matchedDonor) {
            const lastInfo = matchedDonor.lastDonationInfo || {};
            if (!donorData.name) donorData.name = matchedDonor.fullName || matchedDonor.name || '';
            if (!donorData.bloodGroup) donorData.bloodGroup = matchedDonor.bloodGroup || '';
            if (!donorData.location) donorData.location = getRecentDonationCenterForDonor(matchedDonor);
            if (!donorData.department) donorData.department = matchedDonor.department || lastInfo.department || '';
            if (!donorData.batch) donorData.batch = matchedDonor.batch || lastInfo.batch || '';
            if (!donorData.age) donorData.age = matchedDonor.age || lastInfo.age || '';
            if (!donorData.phone) donorData.phone = matchedDonor.phone || '';
            if (!donorData.weight) donorData.weight = matchedDonor.weight || lastInfo.weight || '';
        }
        if (!donorData.name || !donorData.bloodGroup || !donorData.location || !donorData.date) {
            showModalMessage('success-modal', 'Please fill all required fields: Donor Name, Blood Group, Location, and Donation Date.', 'Error');
            return;
        }
        const donorProfileUpdates = matchedDonor ? {
            lastDonateDate: donorData.date || matchedDonor.lastDonateDate || '',
            department: donorData.department || matchedDonor.department || '',
            batch: donorData.batch || matchedDonor.batch || '',
            weight: donorData.weight || matchedDonor.weight || '',
            age: donorData.age || matchedDonor.age || '',
            lastDonationInfo: {
                date: donorData.date || '',
                location: donorData.location || '',
                bloodGroup: donorData.bloodGroup || '',
                department: donorData.department || '',
                batch: donorData.batch || '',
                age: donorData.age || '',
                weight: donorData.weight || '',
                donorId: donorData.donorId || normalizeDonorId(matchedDonor.donorId || matchedDonor.rawDonorId)
            }
        } : null;
        if (editId) {
            
            update(ref(database, 'recentDonations/' + editId), { ...donorData, verification: null })
                .then(() => {
                    if (matchedDonor && donorProfileUpdates) {
                        update(ref(database, 'donors/' + matchedDonor.id), donorProfileUpdates)
                            .catch(err => console.error('Failed to sync donor profile:', err));
                    }
                    showAdminSuccessToast('Recent donation updated successfully!');
                    clearAdminRecentDonorForm();
                })
                .catch(error => showModalMessage('success-modal', `Failed to update donation: ${error.message}`, 'Error'));
        } else {
            const updates = {};
            updates[`/recentDonations/${push(recentDonationsRef).key}`] = donorData;
            update(ref(database), updates)
                .then(() => {
                    if (matchedDonor && donorProfileUpdates) {
                        const totalDonations = Number(matchedDonor.totalDonations) || 0;
                        update(ref(database, 'donors/' + matchedDonor.id), {
                            ...donorProfileUpdates,
                            totalDonations: totalDonations + 1
                        }).catch(err => console.error('Failed to sync donor profile:', err));
                    }
                    showAdminSuccessToast('Recent donor added successfully!');
                    clearAdminRecentDonorForm();
                })
                .catch(error => showModalMessage('success-modal', `Failed to update data: ${error.message}`, 'Error'));
        }
    });
    const recentDonorIdField = document.getElementById('donor-id');
    recentDonorIdField?.addEventListener('change', () => fillRecentDonorFromId());
    document.getElementById('clear-recent-donor-btn')?.addEventListener('click', clearAdminRecentDonorForm);

    const adminPanel = document.getElementById('admin-panel');
    adminPanel?.addEventListener('mousedown', event => {
        // The click moves focus to the form. Avoid a native focus scroll before it fires.
        if (event.button === 0 && event.target.closest(ADMIN_EDIT_BUTTONS)) event.preventDefault();
    });
    adminPanel?.addEventListener('focusout', event => {
        if (event.target.closest(`${ADMIN_EDIT_FORMS}, ${ADMIN_EDIT_BUTTONS}`)) scheduleAdminListRender();
    });

    const adminMemberForm = document.getElementById('admin-member-form');
    adminMemberForm?.addEventListener('submit', ev => {
        ev.preventDefault();
        if (!state.currentUser || state.currentUserRole !== 'admin') return;
        const fd = new FormData(adminMemberForm);
        const memberId = fd.get('id');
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

    if (isAdminRoute && !adminSection) loadDonationReport();
    syncDonationReport();
}

const committeeCountEl = document.getElementById('admin-overview-committee');
if (committeeCountEl && isAdminRoute && !adminSection) {
    const showCommitteeCount = members => {
        committeeCountEl.textContent = String(Object.keys(members || {}).length);
    };
    // When the database rules refuse the read, count from the site's server instead.
    let countFromServer = null;
    const loadCommitteeCountFromServer = () => {
        countFromServer ??= import('./modules/committee-api.js?v=2');
        countFromServer
            .then(({ fetchCommitteeFromServer }) => fetchCommitteeFromServer())
            .then(committee => showCommitteeCount(committee?.members))
            .catch(error => {
                console.warn('Committee count unavailable:', error);
                committeeCountEl.textContent = '—';
            });
    };
    // The committee list is public, so the dashboard card can count it without waiting for the role check.
    onValue(ref(database, 'executiveCommittee/members'), snapshot => showCommitteeCount(snapshot.val()), () => {
        loadCommitteeCountFromServer();
        // Pick up changes made on the committee page when coming back to this tab.
        window.addEventListener('focus', loadCommitteeCountFromServer);
    });
}

if (document.body.dataset.adminSection === 'committee') {
    import("./modules/admin-committee.js?v=13")
        .then(({ initAdminCommittee }) => initAdminCommittee({
            database,
            onReady: () => markInitialAdminDataReady('committee')
        }))
        .catch(error => {
            console.error('Failed to load the committee admin:', error);
            markInitialAdminDataReady('committee');
        });
}

// The module is deferred and all the page controls are already parsed.
initPage();
