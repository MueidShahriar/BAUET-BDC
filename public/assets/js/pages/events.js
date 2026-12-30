

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
    getAuth, signInWithEmailAndPassword, signOut,
    onAuthStateChanged, sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
    getDatabase, ref, onValue
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

import { firebaseConfig } from "../core/firebase-config.js";
import state from "../core/state.js";
import { initPreloader } from "../shared/layout/preloader.js?v=14";
import { initHeader, initMobileMenu } from "../shared/layout/header.js?v=24";
import { initFloatObserver } from "../shared/layout/float-observer.js";
import { initBackToTop } from "../shared/layout/back-to-top.js?v=11";
import { openModal, closeModal, showModalMessage } from "../shared/modals.js";
import { updateLoginButtonState, initAuth } from "../features/auth/auth.js?v=27";
import { initLanguageSystem } from "../core/i18n/language-ui.js?v=10";
import { initVisitorTracker } from "../features/community/visitor-tracker.js?v=3";
import { renderPublicEvents, initEventControls } from "../features/community/events-render.js?v=2";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const database = getDatabase(app);

const eventsRef = ref(database, 'events');

onValue(eventsRef, (snapshot) => {
    const data = snapshot.val();
    state.eventsList = [];
    if (data && typeof data === 'object') {
        for (const key in data) {
            if (Object.prototype.hasOwnProperty.call(data, key)) {
                state.eventsList.push({ id: key, ...data[key] });
            }
        }
    }
    state.eventsLoaded = true;
    renderPublicEvents();
}, err => {
    console.error("Failed to load events:", err);
    state.eventsLoaded = true;
    renderPublicEvents();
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
    initEventControls();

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
