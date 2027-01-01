

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
    getAuth, signInWithEmailAndPassword, signOut,
    onAuthStateChanged, sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
    getDatabase, ref, onValue
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

import { firebaseConfig } from "../core/firebase-config.js";
import { initPreloader } from "../shared/layout/preloader.js?v=14";
import { initHeader, initMobileMenu } from "../shared/layout/header.js?v=24";
import { initFloatObserver } from "../shared/layout/float-observer.js";
import { initBackToTop } from "../shared/layout/back-to-top.js?v=11";
import { openModal, closeModal, showModalMessage } from "../shared/modals.js";
import { updateLoginButtonState, initAuth } from "../features/auth/auth.js?v=27";
import { initLanguageSystem } from "../core/i18n/language-ui.js?v=10";
import { initVisitorTracker } from "../features/community/visitor-tracker.js?v=3";
import { normalizeBloodGroup } from "../shared/utils.js?v=1";
import { initSearch, runSearch } from "../features/donors/search.js?v=53";
import { readDonorSearchPage } from "../core/public-records.js?v=9";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const database = getDatabase(app);


const results = document.getElementById('search-results');
const searchBlood = document.getElementById('search-blood');
const requestedGroup = normalizeBloodGroup(new URLSearchParams(window.location.search).get('bloodGroup'));
if ([...searchBlood.options].some(option => option.value === requestedGroup)) {
    searchBlood.value = requestedGroup;
}
initSearch(undefined, { fetchPage: readDonorSearchPage });

// Refresh only the displayed page; hidden/offline tabs do not poll.
function refreshSearch() {
    if (document.hidden || !navigator.onLine ||
        document.documentElement.hasAttribute('data-maintenance') ||
        results.getAttribute('aria-busy') === 'true') return;
    runSearch({ background: true });
}
setInterval(refreshSearch, 30000);
document.addEventListener('visibilitychange', refreshSearch);
window.addEventListener('online', refreshSearch);
window.addEventListener('bdc:maintenance-change', refreshSearch);
navigator.serviceWorker?.addEventListener('message', event => {
    if (event.data?.type === 'PUBLIC_SHELL_REFRESHED') refreshSearch();
});

function callUpdateLogin() {
    updateLoginButtonState(database, ref, onValue);
}

window.onload = function () {
    initPreloader();
    initHeader();
    initMobileMenu();
    initFloatObserver();
    initBackToTop();
    initLanguageSystem();
    initVisitorTracker(database, false);

    window.addEventListener('languageChanged', () => callUpdateLogin());


    const successModal = document.getElementById('success-modal');
    const loginModal = document.getElementById('login-modal');
    document.getElementById('success-close')?.addEventListener('click', () => closeModal(successModal));
    successModal?.querySelector('.absolute.inset-0')?.addEventListener('click', () => closeModal(successModal));
    document.getElementById('login-cancel')?.addEventListener('click', () => closeModal(loginModal));
    loginModal?.querySelector('.absolute.inset-0')?.addEventListener('click', () => closeModal(loginModal));
    document.addEventListener('keydown', ev => {
        if (ev.key === 'Escape') [successModal, loginModal].forEach(m => closeModal(m));
    });




    initAuth({
        auth, database, ref, onValue,
        signInWithEmailAndPassword, signOut, sendPasswordResetEmail, onAuthStateChanged,
        updateLoginFn: callUpdateLogin
    });
};
