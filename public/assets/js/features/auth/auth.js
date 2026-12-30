import { disconnectPush } from '../profile/push-notifications.js?v=1';
import state from '../../core/state.js';
import { openModal, closeModal, showModalMessage } from '../../shared/modals.js';
import { t } from '../../core/i18n/language-ui.js?v=10';
import { getDefaultAvatarImageUrl } from '../../shared/utils.js?v=1';
import { updateBirthdayWish } from '../profile/birthday-wish.js?v=7';
import { getFriendlyAuthError } from './auth-errors.js?v=2';
import { syncAdminNavbar } from '../../shared/layout/header.js?v=24';

const ROLE_CHECK_TIMEOUT_MS = 10000;

function getAuthRedirectOverlay() {
    let overlay = document.getElementById('auth-redirect-overlay');
    if (!overlay) {
        const assetPrefix = window.location.pathname.includes('/pages/') ? '../' : '';
        overlay = document.createElement('div');
        overlay.id = 'auth-redirect-overlay';
        overlay.className = 'auth-redirect-overlay';
        overlay.innerHTML =
            '<div class="logo-wrapper">' +
                '<div class="logo-base">' +
                    '<img src="' + assetPrefix + 'image/blood-drop.png" alt="" />' +
                '</div>' +
                '<div class="logo-fill">' +
                    '<img src="' + assetPrefix + 'image/blood-drop.png" alt="Loading" />' +
                '</div>' +
            '</div>';
        document.body.appendChild(overlay);
    }
    return overlay;
}

function showAuthRedirectOverlay() {
    if (state.isAuthRedirecting) return;
    state.isAuthRedirecting = true;
    const overlay = getAuthRedirectOverlay();
    overlay.classList.add('is-visible');
    document.body.classList.add('auth-redirecting');
}

function hideAuthRedirectOverlay() {
    if (!state.isAuthRedirecting) return;
    state.isAuthRedirecting = false;
    const overlay = document.getElementById('auth-redirect-overlay');
    if (overlay) overlay.classList.remove('is-visible');
    document.body.classList.remove('auth-redirecting');
}

function getProfileHref() {
    const path = window.location.pathname || '';
    return path.includes('/pages/') ? 'profile.html' : 'pages/profile.html';
}

function getAdminHref() {
    const path = window.location.pathname || '';
    return path.includes('/pages/') ? 'admin.html' : 'pages/admin.html';
}

function restoreLoginButton(button) {
    if (!button) return;
    button.removeAttribute('aria-label');
    button.removeAttribute('title');
    button.removeAttribute('data-i18n');
    button.innerHTML = '<i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i>' +
        '<span data-i18n="btnLogin"></span>';
    button.lastElementChild.textContent = t('btnLogin');
}

export function watchAccountRole(database, ref, onValue, uid, { onRole, onProfile, onProfileError, onError }) {
    let adminFlag;
    let profileRole;
    let roleResolved = false;

    function resolveRole() {
        const isAdmin = adminFlag === true || profileRole === 'admin';
        if (roleResolved || (!isAdmin && (adminFlag === undefined || profileRole === undefined))) return;
        roleResolved = true;
        if (!isAdmin && (adminFlag === null || profileRole === null)) onError?.();
        else onRole(isAdmin ? 'admin' : profileRole);
    }

    const stopAdmin = onValue(ref(database, `admins/${uid}`), snapshot => {
        adminFlag = snapshot.val() === true;
        resolveRole();
    }, () => {
        adminFlag = null;
        resolveRole();
    }, { onlyOnce: true });
    const stopProfile = onValue(ref(database, `donors/${uid}`), snapshot => {
        const profile = snapshot.val() || {};
        profileRole = profile.role || 'member';
        onProfile?.(profile);
        resolveRole();
    }, (error) => {
        profileRole = null;
        onProfileError?.(error);
        resolveRole();
    }, { onlyOnce: true });

    return () => {
        stopAdmin();
        stopProfile();
    };
}

async function getLoginRole(database, ref, onValue, uid) {
    let stop;
    let timeout;
    try {
        return await new Promise((resolve, reject) => {
            const unavailable = () => reject(Object.assign(new Error('Account role could not be verified.'), {
                code: 'auth/network-request-failed'
            }));
            timeout = window.setTimeout(unavailable, ROLE_CHECK_TIMEOUT_MS);
            stop = watchAccountRole(database, ref, onValue, uid, { onRole: resolve, onError: unavailable });
        });
    } finally {
        window.clearTimeout(timeout);
        stop?.();
    }
}

export function updateLoginButtonState(database, ref, onValue, afterRoleResolvedFn) {
    if (state.isAuthRedirecting) return;
    const assetPrefix = window.location.pathname.includes('/pages/') ? '../' : '';
    const isAdminPage = /\/(?:pages\/)?admin(?:-(?:events|recent|members|search|feedback|committee))?\.html$/i.test(window.location.pathname || '');
    const loginBtn = document.getElementById('login-btn');
    const mobileLoginBtn = document.getElementById('mobile-login-btn');
    const profileUserId = document.getElementById('profile-userId');
    const adminPanel = document.getElementById('admin-panel');
    const adminBadge = document.getElementById('admin-badge');
    const leaderboardSections = document.querySelectorAll('#donor-leaderboard, #leaderboard-section, [data-public-leaderboard]');
    const mobileLogoutBtn = document.getElementById('mobile-logout-btn');
    const mobileProfileBtn = document.getElementById('mobile-profile-btn');

    if (!loginBtn && !mobileLoginBtn) return;
    const desktopLogoutBtn = document.getElementById('navbar-logout-btn');
    const user = state.currentUser;
    const isSignedIn = Boolean(user);
    // Account actions depend on auth, not on when the profile or role reads finish.
    mobileLoginBtn?.classList.toggle('hidden', isSignedIn);
    mobileProfileBtn?.classList.toggle('hidden', !isSignedIn);
    desktopLogoutBtn?.classList.toggle('hidden', !isSignedIn);
    mobileLogoutBtn?.classList.toggle('hidden', !isSignedIn);
    if (user) {
        if (profileUserId) profileUserId.textContent = `User ID: ${user.uid}`;
        function applyUserRole(role) {
            if (state.isAuthRedirecting || state.currentUser?.uid !== user.uid) return;
            const isAdmin = role === 'admin';
            state.currentUserRole = role;
            if (isAdmin && !isAdminPage && document.body.classList.contains('home-page')) {
                showAuthRedirectOverlay();
                window.location.replace(getAdminHref());
                return;
            }
            syncAdminNavbar(isAdmin);
            if (adminPanel) {
                adminPanel.hidden = !isAdmin;
                adminPanel.classList.toggle('hidden', !isAdmin);
            }
            document.body.classList.toggle('admin-mode', isAdmin);
            leaderboardSections.forEach(section => section.classList.toggle('hidden', isAdmin));
            adminBadge?.classList.add('hidden');
            adminBadge?.classList.remove('inline-flex');
            hideAuthRedirectOverlay();
            afterRoleResolvedFn?.(state.currentUserRole);
            if (isAdminPage && !isAdmin) window.location.assign(getProfileHref());
        }

        function renderProfileButtons(profile) {
            const photoUrl = profile?.profilePhoto || getDefaultAvatarImageUrl(profile?.gender);
            const profileLabel = t('btnProfile');
            for (const button of [loginBtn, mobileProfileBtn]) {
                if (!button) continue;
                const avatar = document.createElement('img');
                avatar.src = photoUrl;
                avatar.decoding = 'async';
                avatar.alt = '';
                if (button === loginBtn) avatar.className = 'nav-avatar';
                button.replaceChildren(avatar);
                button.setAttribute('aria-label', profileLabel);
                button.setAttribute('title', profileLabel);
            }
            if (loginBtn) {
                loginBtn.classList.add('nav-avatar-btn');
                loginBtn.dataset.state = 'loggedin';
                loginBtn.removeAttribute('data-i18n');
            }
        }

        const cachedProfile = state.currentUserProfile;
        renderProfileButtons(cachedProfile?.uid === user.uid ? cachedProfile : null);

        function applyUserProfile(profile) {
            if (state.currentUser?.uid !== user.uid) return;
            renderProfileButtons(profile);
            state.currentUserProfile = { ...profile, uid: user.uid };
            updateBirthdayWish(state.currentUserProfile);
        }

        watchAccountRole(database, ref, onValue, user.uid, {
            onRole: applyUserRole,
            onProfile: applyUserProfile,
            onError: () => {
                if (isAdminPage && state.currentUser?.uid === user.uid) {
                    document.dispatchEvent(new Event('admin:auth-error'));
                }
            }
        });
    } else {
        if (loginBtn) {
            restoreLoginButton(loginBtn);
            loginBtn.dataset.state = 'loggedout';
            loginBtn.classList.remove('nav-avatar-btn');
        }
        if (mobileProfileBtn) {
            mobileProfileBtn.innerHTML = '<span class="mobile-profile-btn__initials">U</span>';
        }
        restoreLoginButton(mobileLoginBtn);
        if (profileUserId) profileUserId.textContent = '';
        state.currentUserProfile = null;
        state.currentUserRole = 'member';
        updateBirthdayWish(null);
        if (adminPanel) {
            adminPanel.hidden = true;
            adminPanel.classList.add('hidden');
        }
        document.body.classList.remove('admin-mode');
        leaderboardSections.forEach(section => section.classList.remove('hidden'));
        adminBadge?.classList.add('hidden');
        syncAdminNavbar(false);

        hideAuthRedirectOverlay();
        if (isAdminPage) {
            window.location.assign(assetPrefix ? '../index.html' : 'index.html');
        }
    }
}

export function initAuth({
    auth, database, ref, onValue, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, onAuthStateChanged,
    updateLoginFn
}) {
    const loginModal = document.getElementById('login-modal');
    const loginBtn = document.getElementById('login-btn');
    const mobileLoginBtn = document.getElementById('mobile-login-btn');
    const mobileProfileBtn = document.getElementById('mobile-profile-btn');
    const loginForm = document.getElementById('login-form');
    const mobileMenu = document.getElementById('mobile-menu');

    function handleLoginClick() {
        if (state.currentUser) {
            window.location.href = getProfileHref();
        } else {
            openModal(loginModal);
        }
    }
    loginBtn?.addEventListener('click', handleLoginClick);
    mobileLoginBtn?.addEventListener('click', () => {
        if (mobileMenu) closeModal(mobileMenu);
        handleLoginClick();
    });
    mobileProfileBtn?.addEventListener('click', handleLoginClick);

    const mobileLogoutBtn = document.getElementById('mobile-logout-btn');

    const doLogout = async () => {
        await disconnectPush(auth.currentUser).catch(() => {});
        signOut(auth).then(() => {
            showModalMessage('success-modal', 'You have been logged out successfully.', 'Logout Successful');
        }).catch((error) => {
            console.error('Logout failed:', error);
            showModalMessage('success-modal', 'An error occurred during logout.', 'Logout Failed');
        });
    };

    document.getElementById('navbar-logout-btn')?.addEventListener('click', doLogout);
    mobileLogoutBtn?.addEventListener('click', () => {
        if (mobileMenu) closeModal(mobileMenu);
        doLogout();
    });

    let loginPending = false;
    loginForm?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        if (loginPending) return;
        loginPending = true;
        const submitButton = loginForm.querySelector('button[type="submit"]');
        if (submitButton) submitButton.disabled = true;
        const email = document.getElementById('login-email')?.value?.trim();
        const password = document.getElementById('login-password')?.value;
        try {
            const { user } = await signInWithEmailAndPassword(auth, email, password);
            state.currentUser = user;
            showAuthRedirectOverlay();
            const role = await getLoginRole(database, ref, onValue, user.uid);
            if (state.currentUser?.uid !== user.uid) {
                hideAuthRedirectOverlay();
                return;
            }
            closeModal(loginModal);
            window.location.assign(role === 'admin' ? getAdminHref() : getProfileHref());
        } catch (error) {
            hideAuthRedirectOverlay();
            showModalMessage('success-modal', getFriendlyAuthError(error, 'login'), t('authLoginFailedTitle'));
        } finally {
            loginPending = false;
            if (submitButton) submitButton.disabled = false;
        }
    });

    const forgotPasswordLink = document.getElementById('forgot-password-link');
    forgotPasswordLink?.addEventListener('click', (ev) => {
        ev.preventDefault();
        const email = document.getElementById('login-email')?.value?.trim();
        if (!email) {
            showModalMessage('success-modal', 'Please enter your email to reset the password.', 'Email Required');
            return;
        }
        sendPasswordResetEmail(auth, email)
            .then(() => {
                showModalMessage('success-modal', `A password reset link has been sent to ${email}. Please check your inbox.`, 'Password Reset Sent');
                closeModal(loginModal);
            })
            .catch((error) => {
                showModalMessage('success-modal', getFriendlyAuthError(error, 'reset'), t('authResetTitle'));
            });
    });

    const pwToggle = document.getElementById('toggle-password');
    const pwInput = document.getElementById('login-password');
    function syncPasswordToggle() {
        if (!pwToggle || !pwInput) return;
        const isVisible = pwInput.type === 'text';
        const labelKey = isVisible ? 'loginHidePassword' : 'loginShowPassword';
        const label = t(labelKey);
        pwToggle.dataset.i18n = labelKey;
        pwToggle.setAttribute('aria-label', label);
        pwToggle.setAttribute('aria-pressed', isVisible ? 'true' : 'false');
        pwToggle.title = label;
        pwToggle.querySelector('i')?.classList.toggle('fa-eye', !isVisible);
        pwToggle.querySelector('i')?.classList.toggle('fa-eye-slash', isVisible);
    }

    syncPasswordToggle();
    pwToggle?.addEventListener('click', () => {
        if (!pwInput) return;
        const isHidden = pwInput.getAttribute('type') === 'password';
        pwInput.setAttribute('type', isHidden ? 'text' : 'password');
        syncPasswordToggle();
    });
    window.addEventListener('languageChanged', syncPasswordToggle);

    onAuthStateChanged(auth, (user) => {
        state.currentUser = user;
        if (!user) state.currentUserProfile = null;
        updateLoginFn();
    });
}
