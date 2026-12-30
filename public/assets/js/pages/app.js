import { app, database, donorsRef, recentDonationsRef, feedbackRef, auth } from '../core/firebase-client.js';
import { setCountTarget, initStatsCounter } from '../features/community/stats-counter.js?v=3';
import { updateAdminOverviewCounts, isAdminRoute, adminSources, scheduleAdminListRender, adminSection, markInitialAdminDataReady, initAdminOverviewActions, bindMemberControls } from '../features/admin/workspace.js';
import { refreshDashboardCharts, setupStatsVisibilityObserver, initDashboardRefreshTimer } from '../features/admin/dashboard.js?v=17';
import { adminListStatus, initAdminTabs } from '../features/admin/admin.js?v=30';
import { setAdminRosterIds } from '../features/admin/roles.js';
import { initLeaderboardFilters, renderDonorLeaderboard, renderDonorTicker } from '../features/donors/leaderboard.js?v=12';
import state from '../core/state.js';
import { syncDonationReport, loadBloodRequestAdmin, loadDonationReport } from '../features/admin/tools.js';
import { updateLoginButtonState, initAuth } from '../features/auth/auth.js?v=27';
import { ref, onValue, set, runTransaction } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { finishPreloader } from '../shared/layout/preloader.js?v=14';
import { watchAdminRoster } from '../features/admin/admin-roster.js?v=5';
import { ensureUniqueDonorIds } from '../features/admin/donor-ids.js';
import { recycleTools } from '../features/admin/record-actions.js';
import { setSearchLoading, runSearch, initSearch } from '../features/donors/search.js?v=52';
import { normalizeDonorGender } from '../features/donors/donor-gender.mjs';
import { normalizeDonorId, buildDonorIndex, parseDonationDate } from '../shared/utils.js?v=1';
import { fillRecentDonorFromId, bindDonationForm } from '../features/admin/donation-form.js';
import { renderRecentDonorsCarousel, setRecentLoading, initCarousel } from '../features/donors/carousel.js?v=8';
import { watchPublicRecords } from '../core/public-records.js?v=8';
import { watchEvents } from '../features/community/event-feed.js';
import { initHeader, initMobileMenu } from '../shared/layout/header.js?v=24';
import { initLanguageSystem } from '../core/i18n/language-ui.js?v=10';
import { closeModal } from '../shared/modals.js';
import { initEventControls } from '../features/community/events-render.js?v=2';
import { initBackToTop } from '../shared/layout/back-to-top.js?v=11';
import { initContactScroll } from '../features/community/contact-scroll.js';
import { initFloatObserver } from '../shared/layout/float-observer.js';
import { initVisitorTracker } from '../features/community/visitor-tracker.js?v=3';
import { initJoinForm } from '../features/auth/join-form.js?v=18';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { bindEventForm } from '../features/admin/event-form.js';
import { initCommitteeDashboard } from '../features/committee/dashboard.js';

const loadAnalytics = () => {
    import("https://www.gstatic.com/firebasejs/10.12.2/firebase-analytics.js")
        .then(async ({ getAnalytics, isSupported }) => {
            if (await isSupported()) getAnalytics(app);
        })
        .catch(() => {}); // Analytics must not block the site or sign-in.
};
if (document.readyState === 'complete') loadAnalytics();
else window.addEventListener('load', loadAnalytics, { once: true });
const isLeaderboardRoute = /\/pages\/leaderboard\.html$/i.test(window.location.pathname || '');
let stopAdminDonors;
let stopAdminRecent;
let stopAdminFeedback;
let adminRoster;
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
            if (adminSources.includes('donors') && !adminRoster) {
                adminRoster = watchAdminRoster(database, () => ({
                    donors: state.donorsList,
                    donorStatus: adminListStatus.members
                }), (ids, superIds, ready) => {
                    setAdminRosterIds(ids, superIds, ready);
                    scheduleAdminListRender('members');
                    if (adminListStatus.members === 'ready' && document.getElementById('search-results')) runSearch();
                    if (ready) ensureUniqueDonorIds();
                });
            }
            loadBloodRequestAdmin();
            recycleTools().then(module => {
                module.initRecycleBin();
                if (!adminSection) return import('../features/admin/error-dashboard.js?v=2').then(({ initErrorDashboard }) => initErrorDashboard());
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
        import("../features/chat/chatbot.js?v=33")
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

watchEvents();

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
        // Admin search counts donations from this list, so refresh its cards too.
        if (isAdminRoute) runSearch();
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

function initPage() {
    runInitStep('header', () => initHeader());
    runInitStep('language system', () => initLanguageSystem());
    window.addEventListener('languageChanged', () => {
        callUpdateLogin();
        if (isAdminRoute) ['recent', 'members'].forEach(scheduleAdminListRender);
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

    bindEventForm();
    bindDonationForm();
    bindMemberControls();

    if (isAdminRoute && !adminSection) loadDonationReport();
    syncDonationReport();
}

initCommitteeDashboard();


// The module is deferred and all the page controls are already parsed.
initPage();
