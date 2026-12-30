import { initLanguageSystem, updatePageLanguage } from '../core/i18n/language-ui.js?v=10';
import { applyProfileText } from '../features/profile/text.js';
import { session } from '../features/profile/session.js';
import { renderCompletion } from '../features/profile/completion.js';
import { renderEligibility, stopEligibilityTimer } from '../features/profile/eligibility.js';
import { initHeader, initMobileMenu } from '../shared/layout/header.js?v=24';
import { initBackToTop } from '../shared/layout/back-to-top.js?v=11';
import { initVisitorTracker } from '../features/community/visitor-tracker.js?v=3';
import { database, auth } from '../core/firebase-client.js';
import { logoutHeaderBtn } from '../features/profile/fields.js';
import { initChatbot } from '../features/chat/chatbot.js?v=33';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { resetEmailChange, refreshLoginEmail } from '../features/profile/edit.js';
import state from '../core/state.js';
import { updateProfileNavbar, renderRoleBadge, populateProfile, refreshDonationCount } from '../features/profile/details.js';
import { stopRequestNotifications, initDonorBloodRequestNotifications } from '../features/profile/requests.js';
import { profileUpgrades } from '../features/profile/history.js';
import { updateBirthdayWish } from '../features/profile/birthday-wish.js?v=7';
import { watchAccountRole } from '../features/auth/auth.js?v=27';
import { ref, onValue } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { normalizeDonorGender } from '../features/donors/donor-gender.mjs';
import { bindAccountActions } from '../features/profile/account.js';
import { bindDocuments } from '../features/profile/documents.js';
import { bindProfilePhoto } from '../features/profile/photo.js';

const notLoggedIn = document.getElementById("not-logged-in");
const profileLoadError = document.getElementById("profile-load-error");
const profileSkeleton = document.getElementById("profile-loading-skeleton");
const profileContent = document.getElementById("profile-content");
initLanguageSystem();
applyProfileText();
window.addEventListener("languageChanged", () => {
  updatePageLanguage();
  applyProfileText();
  if (session.user) {
    renderCompletion();
    renderEligibility(session.donor.lastDonateDate);
  }
});

initHeader();
initMobileMenu();
initBackToTop();
initVisitorTracker(database, false);
initChatbot();

function setProfileLoading(loading) {
  profileSkeleton.hidden = !loading;
  profileContent.classList.toggle("profile-loading-skeleton", loading);
  profileContent.inert = loading;
  profileContent.setAttribute("aria-hidden", String(loading));
}

function showProfileLoadError() {
  setProfileLoading(false);
  profileContent.classList.add("hidden");
  profileLoadError.hidden = false;
}

document.getElementById("profile-load-retry")?.addEventListener("click", () => window.location.reload());

let stopProfileLoad;
const authTimeout = window.setTimeout(showProfileLoadError, 4500);

onAuthStateChanged(auth, (user) => {
  window.clearTimeout(authTimeout);
  stopProfileLoad?.();
  stopEligibilityTimer();
  if (user !== session.user) resetEmailChange();
  session.user = user;
  session.superAdmin = false;
  state.currentUser = user;
  state.currentUserRole = "member";
  profileLoadError.hidden = true;
  setProfileLoading(Boolean(user));
  notLoggedIn?.classList.toggle("hidden", Boolean(user));
  profileContent.classList.toggle("hidden", !user);
  const mobileLogoutBtn = document.getElementById("mobile-logout-btn");
  logoutHeaderBtn?.classList.toggle("hidden", !user);
  mobileLogoutBtn?.classList.toggle("hidden", !user);
  updateProfileNavbar(user ? null : false);

  if (!user) {
    stopRequestNotifications();
    state.currentUserProfile = null;
    profileUpgrades.clear();
    session.donations = undefined;
    session.donor = {};
    updateBirthdayWish(null);
    return;
  }
  initDonorBloodRequestNotifications(user.uid);

  let profileReady = false;
  let waitingForRole = true;
  function revealProfile() {
    if (!profileReady || waitingForRole) return;
    window.clearTimeout(loadTimeout);
    profileLoadError.hidden = true;
    setProfileLoading(false);
    profileContent.classList.remove("hidden");
  }

  function finishRoleCheck() {
    waitingForRole = false;
    revealProfile();
  }

  const loadTimeout = window.setTimeout(() => {
    finishRoleCheck();
    if (!profileReady) showProfileLoadError();
  }, 10000);

  let stopSuperAdmin;
  const stopRoleCheck = watchAccountRole(database, ref, onValue, user.uid, {
    onRole(role) {
      state.currentUserRole = role;
      updateProfileNavbar(role === "admin");
      if (role === "admin") {
        stopSuperAdmin = onValue(ref(database, "superAdmins/" + user.uid), snapshot => {
          if (session.user !== user) return;
          session.superAdmin = snapshot.val() === true;
          renderRoleBadge(role);
        });
      }
      renderRoleBadge(role);
      finishRoleCheck();
    },
    onError: finishRoleCheck,
    onProfile(profile) {
      const data = { ...profile, gender: normalizeDonorGender(profile.gender) };
      state.currentUserProfile = {
        ...data,
        uid: user.uid,
        email: user.email || "",
      };
      updateBirthdayWish(state.currentUserProfile);
      session.donor = { ...data, uid: user.uid };
      populateProfile(data, user.email);
      if (data.email !== user.email || sessionStorage.getItem("bdc-email-change") === user.uid) {
        refreshLoginEmail(user);
      }
      profileUpgrades.show(user, data);
      refreshDonationCount();
      profileReady = true;
      revealProfile();
    },
    onProfileError() {
      window.clearTimeout(loadTimeout);
      showProfileLoadError();
    },
  });
  stopProfileLoad = () => {
    window.clearTimeout(loadTimeout);
    stopRoleCheck();
    stopSuperAdmin?.();
  };
});
bindAccountActions();
bindDocuments();
bindProfilePhoto();
