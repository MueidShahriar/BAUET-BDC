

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
import { initBackToTop } from "../shared/layout/back-to-top.js?v=11";
import { initFloatObserver } from "../shared/layout/float-observer.js";
import { openModal, closeModal, showModalMessage } from "../shared/modals.js";
import { updateLoginButtonState, initAuth } from "../features/auth/auth.js?v=27";
import { initLanguageSystem } from "../core/i18n/language-ui.js?v=10";
import { initVisitorTracker } from "../features/community/visitor-tracker.js?v=3";
import state from "../core/state.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const database = getDatabase(app);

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


    const viewsRef = ref(database, 'visitorTracking/totalViews');
    onValue(viewsRef, (snap) => {
        const views = snap.val() || 0;
        const el = document.getElementById('vs-total-views');
        if (el) el.textContent = views.toLocaleString();
    });

};
