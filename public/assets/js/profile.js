import { compressAvatar } from './modules/image-compression.js?v=1';
import { disconnectPush } from './modules/push-notifications.js?v=1';
import { initProfileUpgrades } from "./modules/profile-upgrades.js?v=4";
import { normalizeDonorGender } from "./modules/donor-gender.mjs";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signOut,
  deleteUser,
  updatePassword,
  verifyBeforeUpdateEmail,
  reauthenticateWithCredential,
  EmailAuthProvider,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getDatabase,
  ref,
  onValue,
  set,
  update,
  remove,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig } from "./modules/firebase-config.js";
import state from "./modules/state.js";
import {
  initLanguageSystem,
  updatePageLanguage,
} from "./modules/language-ui.js?v=10";
import { getCurrentLanguage } from "./modules/language-config.js?v=18";
import { initBackToTop } from "./modules/back-to-top.js?v=11";
import { initHeader, initMobileMenu, syncAdminNavbar } from "./modules/header.js?v=24";
import { watchAccountRole } from "./modules/auth.js?v=26";
import { showAdminSuccessToast } from "./modules/admin-toast.js?v=1";
import { initVisitorTracker } from "./modules/visitor-tracker.js?v=3";
import { initChatbot } from "./modules/chatbot.js?v=32";
import { updateBirthdayWish } from "./modules/birthday-wish.js?v=7";
import {
  getDonationCountForDonor,
  normalizeDonorId,
  formatDateDisplay,
  formatPhoneForDisplay,
  getNextEligibleDate,
} from "./modules/utils.js?v=1";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const database = getDatabase(app);

const notLoggedIn = document.getElementById("not-logged-in");
const profileLoadError = document.getElementById("profile-load-error");
const profileSkeleton = document.getElementById("profile-loading-skeleton");
const profileContent = document.getElementById("profile-content");
const profileForm = document.getElementById("profile-form");
const profileAdminSidebar = document.getElementById("profile-admin-sidebar");

const avatarText = document.getElementById("profile-avatar-text");
const displayName = document.getElementById("profile-display-name");
const displayBlood = document.getElementById("profile-display-blood");
const displayLocation = document.getElementById("profile-display-location");
const displayEmail = document.getElementById("profile-display-email");
const displayDonorId = document.getElementById("profile-display-id");
const statLast = document.getElementById("profile-stat-last");
const statEligible = document.getElementById("profile-stat-eligible");
const statEligibilityDate = document.getElementById("profile-stat-eligible-date");
const statNextDate = document.getElementById("profile-stat-next-date");
const statDonations = document.getElementById("profile-stat-donations");
const statRole = document.getElementById("profile-stat-role");
const statMemberSince = document.getElementById("profile-stat-member-since");
const eligibilityTile = document.getElementById("profile-eligibility-tile");
const eligibilityMeter = document.getElementById("profile-eligibility-meter");
const eligibilityBar = document.getElementById("profile-eligibility-bar");
const roleBadge = document.getElementById("profile-role-badge");

const fFullName = document.getElementById("profile-fullName");
const fEmail = document.getElementById("profile-email");
const fPhone = document.getElementById("profile-phone");
const fBloodGroup = document.getElementById("profile-bloodGroup");
const fLocation = document.getElementById("profile-location");
const fDepartment = document.getElementById("profile-department");
const fBatch = document.getElementById("profile-batch");
const fLastDonate = document.getElementById("profile-lastDonateDate");
const fDateOfBirth = document.getElementById("profile-dateOfBirth");
const fGender = document.getElementById("profile-gender");
const fAge = document.getElementById("profile-age");
const fWeight = document.getElementById("profile-weight");

const fNotes = document.getElementById("profile-notes");
const profilePhotoInput = document.getElementById("profile-photo-input");
const profileAvatarImg = document.getElementById("profile-avatar-img");
const profilePhotoRemoveBtn = document.getElementById("profile-photo-remove");

const recentGrid = document.getElementById("profile-recent-grid");
const recentEmpty = document.getElementById("profile-recent-empty");
const recentDate = document.getElementById("profile-recent-date");
const recentBlood = document.getElementById("profile-recent-blood");
const recentLocation = document.getElementById("profile-recent-location");
const recentDepartment = document.getElementById("profile-recent-department");
const recentBatch = document.getElementById("profile-recent-batch");
const recentAge = document.getElementById("profile-recent-age");
const recentWeight = document.getElementById("profile-recent-weight");

const logoutHeaderBtn = document.getElementById("pf-logout-header");
const deleteBtn = document.getElementById("pf-delete");
const certBtn = document.getElementById("pf-certificate");
const donorCardBtn = document.getElementById("pf-donor-card");
const deleteModal = document.getElementById("delete-confirm-modal");

function renderRoleBadge(role) {
  if (!roleBadge) return;
  const isAdmin = role === "admin";
  roleBadge.classList.toggle("profile-role-badge--admin", isAdmin);
  roleBadge.querySelector("i").className = `fa-solid ${isAdmin ? "fa-user-shield" : "fa-user"}`;
  roleBadge.querySelector("span").textContent = isAdmin ? "Administrator" : "Member";
}

function updateProfileNavbar(isAdmin) {
  document.body.classList.toggle("admin-mode", isAdmin === true);
  profileAdminSidebar.hidden = isAdmin !== true;
  profileAdminSidebar.inert = isAdmin !== true;
  profileAdminSidebar.setAttribute("aria-hidden", String(isAdmin !== true));
  syncAdminNavbar(isAdmin === true);
  document.body.classList.toggle("profile-nav-pending", isAdmin === null);
}

const deleteCancelBtn = document.getElementById("delete-cancel");
const deleteConfirmBtn = document.getElementById("delete-confirm");

const toast = document.getElementById("profile-toast");
const toastIcon = document.getElementById("profile-toast-icon");
const toastMsg = document.getElementById("profile-toast-msg");

// Labels added with the profile redesign. Kept here, not in language-config.js,
// so a service worker still serving an older language file can't show raw keys.
const PROFILE_TEXT = {
  en: {
    completion: "Profile completion",
    gender: "Gender",
    profileSectionPersonal: "Personal & contact",
    profileSectionDonation: "Blood & donation",
    profileSectionCampus: "Campus & location",
    profileRecentDesc: "Your last recorded donation",
    profileAccountTitle: "Account Settings",
    profileAccountDesc: "Password and account controls",
    loginEmailTitle: "Login Email",
    changeEmail: "Change Email",
    newEmail: "New email",
    currentPassword: "Current password",
    cancelEmail: "Cancel",
    sendLink: "Send verification link",
    sending: "Sending…",
    emailHint: "Use Gmail or your BAUET student email.",
    emailInstructions: "Verify the new address before using it to sign in.",
    sameEmail: "Enter a different email address.",
    emailSent: "Check your new inbox for a verification link. After verification, sign in again with your new email if prompted.",
    emailUpdated: "Your login email has been updated.",
    emailSyncError: "Could not refresh your login email. Reload the page or sign in again.",
    emailFailed: "Could not send the verification link. Please try again.",
    passwordError: "The current password is incorrect.",
    emailInUse: "That email is already in use.",
    tooManyAttempts: "Too many attempts. Try again later.",
    partialSave: "Verification requested, but your other edits were not saved. Retry Save Changes.",
  },
  bn: {
    completion: "প্রোফাইলের পূর্ণতা",
    gender: "লিঙ্গ",
    profileSectionPersonal: "ব্যক্তিগত ও যোগাযোগ",
    profileSectionDonation: "রক্ত ও রক্তদান",
    profileSectionCampus: "ক্যাম্পাস ও অবস্থান",
    profileRecentDesc: "আপনার সর্বশেষ রক্তদানের তথ্য",
    profileAccountTitle: "অ্যাকাউন্ট সেটিংস",
    profileAccountDesc: "পাসওয়ার্ড ও অ্যাকাউন্ট নিয়ন্ত্রণ",
    loginEmailTitle: "লগইন ইমেইল",
    changeEmail: "ইমেইল পরিবর্তন",
    newEmail: "নতুন ইমেইল",
    currentPassword: "বর্তমান পাসওয়ার্ড",
    cancelEmail: "বাতিল",
    sendLink: "যাচাইয়ের লিংক পাঠান",
    sending: "পাঠানো হচ্ছে…",
    emailHint: "Gmail বা BAUET শিক্ষার্থী ইমেইল ব্যবহার করুন।",
    emailInstructions: "নতুন ইমেইল দিয়ে লগইন করার আগে ঠিকানাটি যাচাই করুন।",
    sameEmail: "অন্য একটি ইমেইল ঠিকানা দিন।",
    emailSent: "নতুন ইমেইলের ইনবক্সে পাঠানো লিংক দিয়ে ঠিকানা যাচাই করুন। প্রয়োজনে নতুন ইমেইল দিয়ে আবার লগইন করুন।",
    emailUpdated: "লগইন ইমেইল পরিবর্তন হয়েছে।",
    emailSyncError: "লগইন ইমেইল হালনাগাদ করা যায়নি। পেজ রিলোড করুন বা আবার লগইন করুন।",
    emailFailed: "যাচাইয়ের লিংক পাঠানো যায়নি। আবার চেষ্টা করুন।",
    passwordError: "বর্তমান পাসওয়ার্ড সঠিক নয়।",
    emailInUse: "এই ইমেইলটি ইতোমধ্যে ব্যবহৃত হচ্ছে।",
    tooManyAttempts: "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।",
    partialSave: "যাচাইয়ের অনুরোধ পাঠানো হয়েছে, তবে অন্য পরিবর্তনগুলো সংরক্ষিত হয়নি। আবার সংরক্ষণ করুন।",
  },
};

function applyProfileText() {
  const text = PROFILE_TEXT[getCurrentLanguage()] || PROFILE_TEXT.en;
  document.querySelectorAll("[data-profile-i18n]").forEach((el) => {
    const value = text[el.dataset.profileI18n] || PROFILE_TEXT.en[el.dataset.profileI18n];
    if (value) el.textContent = value;
  });
}

initLanguageSystem();
applyProfileText();
window.addEventListener("languageChanged", () => {
  updatePageLanguage();
  applyProfileText();
  if (currentUser) {
    renderCompletion();
    renderEligibility(currentDonorData.lastDonateDate);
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

function getHomeHref() {
  return window.location.pathname.includes("/pages/")
    ? "../index.html"
    : "index.html";
}

function showToast(message, type = "success") {
  if (type === "success") {
    showAdminSuccessToast(message);
    return;
  }
  if (!toast) return;
  toast.className = "profile-toast";
  toast.classList.add(`profile-toast--${type}`);
  toast.classList.remove("hidden");
  if (toastIcon) {
    toastIcon.className = "fa-solid fa-circle-xmark";
  }
  if (toastMsg) toastMsg.textContent = message;

  requestAnimationFrame(() => toast.classList.add("show"));
  setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => toast.classList.add("hidden"), 350);
  }, 3000);
}

function getInitials(name) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2)
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return parts[0][0]?.toUpperCase() || "?";
}

function renderProfilePhoto(photo, name) {
  if (avatarText) avatarText.textContent = getInitials(name);
  if (profileAvatarImg) {
    if (photo) {
      profileAvatarImg.src = photo;
    } else {
      profileAvatarImg.removeAttribute("src");
    }
    profileAvatarImg.style.display = photo ? "block" : "none";
  }
  if (profilePhotoRemoveBtn) {
    profilePhotoRemoveBtn.style.display = photo ? "flex" : "none";
  }
}

// Exclude photos, birth date, notes and donation history: new donors can reach 100%.
const completionFields = [fFullName, fEmail, fPhone, fGender, fAge, fBloodGroup, fWeight, fLocation, fDepartment, fBatch];
const nextField = document.getElementById("profile-next-field");
function renderCompletion() {
  const bn = getCurrentLanguage() === "bn";
  const number = value => value.toLocaleString(bn ? "bn-BD" : "en");
  const missing = completionFields.filter(field => !field.value.trim() || !field.validity.valid);
  const total = completionFields.length;
  const filled = total - missing.length;
  const percent = Math.round(filled * 100 / total);
  document.getElementById("profile-completion-bar").value = percent;
  document.getElementById("profile-completion-percent").textContent = number(percent) + "%";
  document.getElementById("profile-completion-count").textContent = bn
    ? number(total) + "টির মধ্যে " + number(filled) + "টি পূরণ হয়েছে"
    : number(filled) + " of " + number(total) + " fields complete";
  const target = missing[0];
  nextField.hidden = !target;
  if (target) {
    const label = target.labels[0].textContent.trim();
    nextField.textContent = (bn ? "পূরণ করুন: " : "Next: ") + label + " →";
    nextField.setAttribute("aria-controls", target.id);
  } else {
    nextField.removeAttribute("aria-controls");
  }
  document.getElementById("profile-completion").hidden = false;
}
profileForm.addEventListener("input", renderCompletion);
nextField.addEventListener("click", () => {
  const field = document.getElementById(nextField.getAttribute("aria-controls"));
  field?.focus({ preventScroll: true });
  field?.scrollIntoView({ block: "center" });
});

// Count calendar days in the same zone as the scheduled reminder, not 24-hour
// periods from the viewer's current time. Keep the existing calendar-month rule.
const dhakaDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Dhaka" });
const dayMs = 86400000;
let countdownTimer;
function donationDate(value) {
  const iso = String(value || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(iso) ? iso : "";
}

function formatDate(value) {
  const iso = donationDate(value);
  return iso ? iso.split("-").reverse().join("/") : (getCurrentLanguage() === "bn" ? "তথ্য নেই" : "Not recorded");
}

function renderEligibility(value) {
  clearTimeout(countdownTimer);
  const bn = getCurrentLanguage() === "bn";
  const last = donationDate(value);
  const today = dhakaDate.format(new Date());
  const next = last && last <= today ? getNextEligibleDate(last) : null;
  statLast.textContent = formatDate(last);
  eligibilityMeter.hidden = statEligibilityDate.hidden = !next;
  if (!next) {
    eligibilityTile.dataset.state = "unknown";
    statEligible.textContent = bn ? "অজানা" : "Unknown";
    statNextDate.textContent = "";
    return;
  }

  const end = Date.UTC(next.getFullYear(), next.getMonth(), next.getDate());
  const days = Math.max(0, (end - Date.parse(today)) / dayMs);
  const duration = (end - Date.parse(last)) / dayMs;
  eligibilityTile.dataset.state = days ? "waiting" : "eligible";
  statEligible.textContent = days
    ? (bn ? days.toLocaleString("bn-BD") + " দিন বাকি" : days + (days === 1 ? " day left" : " days left"))
    : (bn ? "অপেক্ষার সময় শেষ" : "Wait complete");
  statEligibilityDate.hidden = !days;
  statNextDate.textContent = days ? formatDateDisplay(next) : "";
  eligibilityBar.style.width = (100 * (duration - days) / duration) + "%";
  if (days) {
    const midnight = Date.parse(today + "T00:00:00+06:00") + dayMs;
    countdownTimer = setTimeout(() => renderEligibility(value), Math.max(1, midnight - Date.now()));
  }
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && currentUser) renderEligibility(currentDonorData.lastDonateDate);
});

function populateProfile(data, email) {
  const name = data.fullName || "Donor";
  const blood = data.bloodGroup || "—";
  const loc = data.location || "—";
  const age = Number(data.age);
  const weight = Number(String(data.weight ?? "").trim().replace(/\s*kg$/i, ""));
  const role = state.currentUserRole === "admin" ? "admin" : data.role || "member";

  renderProfilePhoto(data.profilePhoto, name);
  if (displayName) displayName.textContent = name;
  if (displayBlood)
    displayBlood.querySelector("span:last-child").textContent = blood;
  if (displayLocation)
    displayLocation.querySelector("span:last-child").textContent = loc;
  if (displayEmail) displayEmail.textContent = email || "";
  if (displayDonorId)
    displayDonorId.textContent =
      normalizeDonorId(data.donorId) || data.donorId || "—";
  renderEligibility(data.lastDonateDate);

  if (statDonations) {
    const count = getDonationCountForDonor(
      { ...data, donorId: data.donorId || data.rawDonorId },
      recentDonationsList,
    );
    statDonations.textContent = String(count);
  }
  if (statRole)
    statRole.textContent = role.charAt(0).toUpperCase() + role.slice(1);
  renderRoleBadge(role);

  if (statMemberSince) {
    if (data.createdAt) {
      const _d = new Date(data.createdAt);
      const _pad = (n) => String(n).padStart(2, "0");
      statMemberSince.textContent = `${_pad(_d.getDate())}/${_pad(_d.getMonth() + 1)}/${_d.getFullYear()}`;
    } else if (
      auth.currentUser &&
      auth.currentUser.metadata &&
      auth.currentUser.metadata.creationTime
    ) {
      const _d = new Date(auth.currentUser.metadata.creationTime);
      const _pad = (n) => String(n).padStart(2, "0");
      statMemberSince.textContent = `${_pad(_d.getDate())}/${_pad(_d.getMonth() + 1)}/${_d.getFullYear()}`;
    } else {
      statMemberSince.textContent = "—";
    }
  }

  const recentInfo =
    data.lastDonationInfo && typeof data.lastDonationInfo === "object"
      ? data.lastDonationInfo
      : null;
  if (fFullName) fFullName.value = data.fullName || "";
  if (fEmail) fEmail.value = email || "";
  if (fPhone) fPhone.value = formatPhoneForDisplay(data.phone || "");
  if (fBloodGroup) fBloodGroup.value = data.bloodGroup || "";
  if (fLocation) fLocation.value = data.location || "";
  if (fDepartment)
    fDepartment.value = data.department || recentInfo?.department || "";
  if (fBatch) fBatch.value = data.batch || recentInfo?.batch || "";
  if (fLastDonate) fLastDonate.value = data.lastDonateDate || "";
  if (fDateOfBirth) fDateOfBirth.value = String(data.dateOfBirth ?? data.birthDate ?? data.dob ?? "").slice(0, 10);
  if (fGender) fGender.value = data.gender || "";
  fAge.value = Number.isInteger(age) && age > 0 ? age : "";
  fWeight.value = Number.isFinite(weight) && weight >= 0.1 ? weight : "";

  renderCompletion();
  if (fNotes) fNotes.value = data.notes || "";
  const hasRecent = Boolean(
    recentInfo && Object.keys(recentInfo).some((key) => recentInfo[key]),
  );
  if (recentGrid && recentEmpty) {
    recentGrid.classList.toggle("hidden", !hasRecent);
    recentEmpty.classList.toggle("hidden", hasRecent);
  }
  if (hasRecent) {
    if (recentDate)
      recentDate.textContent = formatDate(
        recentInfo.date || data.lastDonateDate,
      );
    if (recentBlood)
      recentBlood.textContent = recentInfo.bloodGroup || data.bloodGroup || "—";
    if (recentLocation)
      recentLocation.textContent = recentInfo.location || data.location || "—";
    if (recentDepartment)
      recentDepartment.textContent = recentInfo.department || "—";
    if (recentBatch) recentBatch.textContent = recentInfo.batch || "—";
    if (recentAge) recentAge.textContent = recentInfo.age || "—";
    if (recentWeight)
      recentWeight.textContent = recentInfo.weight
        ? `${recentInfo.weight} kg`
        : "—";
  }
}

function openModal(m) {
  if (!m) return;
  m.classList.remove("hidden");
  m.classList.add("flex");
}
function closeModal(m) {
  if (!m) return;
  m.classList.add("hidden");
  m.classList.remove("flex");
}

function refreshDonationCount() {
  if (!statDonations) return;
  const count = Math.max(Number(currentDonorData.totalDonations) || 0, getDonationCountForDonor(currentDonorData, recentDonationsList));
  statDonations.textContent = String(count);
}

let currentUser = null;
let currentDonorData = {};
let recentDonationsList;
let stopDonorNotifications = null;
let stopProfileLoad;

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatNotificationDate(timestamp) {
  if (!timestamp) return "—";
  return new Intl.DateTimeFormat("en-BD", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Dhaka",
  }).format(new Date(timestamp));
}

function initDonorBloodRequestNotifications(uid) {
  if (stopDonorNotifications) stopDonorNotifications();
  const card = document.getElementById("profile-blood-request-notifications");
  const list = document.getElementById("profile-blood-request-notification-list");
  const badge = document.getElementById("profile-request-unread-count");
  if (!card || !list || !badge) return;
  stopDonorNotifications = onValue(
    ref(database, `donorNotifications/${uid}`),
    (snapshot) => {
      const notifications = Object.entries(snapshot.val() || {})
        .map(([id, item]) => ({ id, ...(item || {}) }))
        .filter((item) => item.type === "verifiedBloodRequest")
        .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
      const unread = notifications.filter((item) => !item.read).length;
      card.hidden = notifications.length === 0;
      badge.hidden = unread === 0;
      badge.textContent = `${unread} new`;
      list.innerHTML = notifications.length
        ? notifications.map((item) => `
          <article class="profile-request-notification${item.read ? "" : " is-unread"}">
            <div class="profile-request-notification__blood">${escapeHtml(item.bloodGroup || "—")}</div>
            <div class="profile-request-notification__body">
              <div><strong>${escapeHtml(item.requiredUnits)} RBC unit${Number(item.requiredUnits) === 1 ? "" : "s"} needed</strong><span>${escapeHtml(item.urgency || "")}</span></div>
              <p><i class="fa-solid fa-hospital"></i> ${escapeHtml(item.hospitalName || "—")}, ${escapeHtml(item.district || "—")}</p>
              <p><i class="fa-regular fa-calendar"></i> ${escapeHtml(item.requiredDate || "—")} at ${escapeHtml(item.requiredTime || "—")}</p>
              <small>Verified ${escapeHtml(formatNotificationDate(item.createdAt))}</small>
            </div>
            <div class="profile-request-notification__actions">
              <a href="request-blood.html?approved=${encodeURIComponent(item.requestId)}">View Request</a>
              ${item.read ? "" : `<button type="button" data-donor-notification-id="${escapeHtml(item.id)}">Mark read</button>`}
            </div>
          </article>`).join("")
        : "";
    },
    () => {
      card.hidden = true;
    },
  );
}

document.getElementById("profile-blood-request-notification-list")?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-donor-notification-id]");
  if (!button || !currentUser) return;
  set(ref(database, `donorNotifications/${currentUser.uid}/${button.dataset.donorNotificationId}/read`), true)
    .catch(() => showToast("Could not update the notification.", "error"));
});

const profileUpgrades = initProfileUpgrades(database, showToast, records => {
  recentDonationsList = records;
  refreshDonationCount();
}, (field, value) => {
  currentDonorData = { ...currentDonorData, [field]: value };
  state.currentUserProfile = currentDonorData;
});

const authTimeout = window.setTimeout(showProfileLoadError, 4500);

onAuthStateChanged(auth, (user) => {
  window.clearTimeout(authTimeout);
  stopProfileLoad?.();
  clearTimeout(countdownTimer);
  if (user !== currentUser) {
    emailChangeModal.close();
    emailChangeForm.reset();
    pendingProfileUpdate = null;
    setEmailStatus("emailInstructions");
  }
  currentUser = user;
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
    if (stopDonorNotifications) stopDonorNotifications();
    stopDonorNotifications = null;
    state.currentUserProfile = null;
    profileUpgrades.clear();
    recentDonationsList = undefined;
    currentDonorData = {};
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

  const stopRoleCheck = watchAccountRole(database, ref, onValue, user.uid, {
    onRole(role) {
      state.currentUserRole = role;
      updateProfileNavbar(role === "admin");
      if (statRole) statRole.textContent = role.charAt(0).toUpperCase() + role.slice(1);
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
      currentDonorData = { ...data, uid: user.uid };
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
  };
});

const allowedEmail = /^[a-z0-9._%+-]+@(?:gmail\.com|std\.bauet\.ac\.bd)$/i;
const emailChangeModal = document.getElementById("email-change-modal");
const emailChangeForm = document.getElementById("email-change-form");
const emailStatus = document.getElementById("profile-email-status");
const ecNewEmail = document.getElementById("ec-new-email");
const ecPassword = document.getElementById("ec-password");
const ecError = document.getElementById("ec-error");
const ecCancel = document.getElementById("ec-cancel");
const ecSubmit = document.getElementById("ec-submit");
let pendingProfileUpdate = null;

function profileText(key) {
  return (PROFILE_TEXT[getCurrentLanguage()] || PROFILE_TEXT.en)[key];
}

function setEmailStatus(key) {
  emailStatus.dataset.profileI18n = key;
  emailStatus.textContent = profileText(key);
}

// Only Firebase Auth can confirm the new address. Never copy a proposed email
// into the donor record or a document before the verification link is used.
async function refreshLoginEmail(user) {
  const previous = user.email;
  try {
    await user.reload();
    if (user !== currentUser || !user.email) return;
    const pending = sessionStorage.getItem("bdc-email-change") === user.uid;
    if (pending && user.email === previous && user.email === currentDonorData.email) {
      setEmailStatus("emailSent");
      return;
    }
    if (!user.emailVerified) return;
    if (user.email !== currentDonorData.email) {
      await user.getIdToken(true);
      if (user !== currentUser) return;
      await update(ref(database, "donors/" + user.uid), { email: user.email });
      if (user !== currentUser) return;
      currentDonorData.email = user.email;
      state.currentUserProfile.email = user.email;
    }
    displayEmail.textContent = user.email;
    if (fEmail.value === previous) {
      fEmail.value = user.email;
      renderCompletion();
    }
    if (pending) {
      sessionStorage.removeItem("bdc-email-change");
      setEmailStatus("emailUpdated");
      showToast(profileText("emailUpdated"));
    }
  } catch {
    if (currentUser === user) setEmailStatus("emailSyncError");
  }
}

window.addEventListener("focus", () => {
  if (currentUser && sessionStorage.getItem("bdc-email-change") === currentUser.uid) {
    refreshLoginEmail(currentUser);
  }
});

function openEmailChange(email, changes = null) {
  pendingProfileUpdate = changes;
  emailChangeForm.reset();
  ecError.hidden = true;
  ecNewEmail.value = email;
  emailChangeModal.showModal();
  if (email) ecPassword.focus();
}

document.getElementById("pf-change-email").addEventListener("click", () => {
  const draft = fEmail.value.trim();
  openEmailChange(draft === currentUser.email ? "" : draft);
});
ecCancel.addEventListener("click", () => emailChangeModal.close());
emailChangeModal.addEventListener("cancel", event => {
  if (ecSubmit.disabled) event.preventDefault();
});
emailChangeModal.addEventListener("close", () => {
  // A queued close event can arrive after the form has already reopened.
  if (emailChangeModal.open) return;
  emailChangeForm.reset();
  pendingProfileUpdate = null;
});

function showEmailError(key) {
  ecError.textContent = profileText(key);
  ecError.hidden = false;
}

emailChangeForm.addEventListener("submit", async event => {
  event.preventDefault();
  const user = currentUser;
  if (!user || ecSubmit.disabled) return;
  const address = ecNewEmail.value.trim().toLowerCase();
  if (!allowedEmail.test(address)) return showEmailError("emailHint");
  if (address === user.email.toLowerCase()) return showEmailError("sameEmail");

  const changes = pendingProfileUpdate;
  ecError.hidden = true;
  ecSubmit.disabled = ecCancel.disabled = true;
  ecNewEmail.readOnly = ecPassword.readOnly = true;
  ecSubmit.textContent = profileText("sending");
  try {
    const credential = EmailAuthProvider.credential(user.email, ecPassword.value);
    await reauthenticateWithCredential(user, credential);
    if (currentUser !== user) return;
    await verifyBeforeUpdateEmail(user, address);
    if (currentUser !== user) return;
    sessionStorage.setItem("bdc-email-change", user.uid);
    setEmailStatus("emailSent");
    fEmail.value = user.email;
    emailChangeModal.close();
    showToast(profileText("emailSent"));
    if (changes) await saveProfile(user, changes, true);
  } catch (error) {
    if (currentUser !== user) return;
    const errors = {
      "auth/wrong-password": "passwordError",
      "auth/invalid-credential": "passwordError",
      "auth/invalid-email": "emailHint",
      "auth/email-already-in-use": "emailInUse",
      "auth/too-many-requests": "tooManyAttempts",
      "auth/requires-recent-login": "emailSyncError",
    };
    showEmailError(errors[error.code] || "emailFailed");
  } finally {
    ecPassword.value = "";
    ecNewEmail.readOnly = ecPassword.readOnly = false;
    ecSubmit.disabled = ecCancel.disabled = false;
    ecSubmit.textContent = profileText("sendLink");
  }
});

profileForm?.querySelectorAll(".pf-clear-date").forEach(button => {
  const dateField = document.getElementById(button.getAttribute("aria-controls"));
  button.addEventListener("click", () => { dateField.value = ""; });
});

profileForm?.addEventListener("submit", (e) => {
  e.preventDefault();
  const user = currentUser;
  if (!user) return;
  const fd = new FormData(profileForm);

  const newEmail = fd.get("email")?.toString().trim() || "";
  const emailChanged = newEmail.toLowerCase() !== user.email.toLowerCase();

  if (emailChanged && !allowedEmail.test(newEmail)) {
    fEmail.focus();
    showToast(profileText("emailHint"), "error");
    return;
  }

  const profileChanges = {
    fullName: fd.get("fullName")?.toString().trim() || "",
    phone: fd.get("phone")?.toString().trim() || "",
    bloodGroup: fd.get("bloodGroup")?.toString().trim() || "",
    location: fd.get("location")?.toString().trim() || "",
    department:
      fd.get("department")?.toString().trim() ||
      currentDonorData.department ||
      "",
    batch: fd.get("batch")?.toString().trim() || currentDonorData.batch || "",
    lastDonateDate: fd.get("lastDonateDate")?.toString() || "",
    notes: fd.get("notes")?.toString() || "",
    dateOfBirth: fd.get("dateOfBirth")?.toString() || "",
    gender: fd.get("gender")?.toString() || currentDonorData.gender || "",
    age: Number.isNaN(fAge.valueAsNumber) ? null : fAge.valueAsNumber,
    weight: Number.isNaN(fWeight.valueAsNumber) ? null : fWeight.valueAsNumber,
  };

  if (!profileChanges.dateOfBirth && (currentDonorData.birthDate || currentDonorData.dob)) {
    // Clearing the birth date also removes its legacy aliases, used by older profiles.
    profileChanges.birthDate = null;
    profileChanges.dob = null;
  }
  profileChanges.isPhoneHidden = profileChanges.gender === "Female" || Boolean(currentDonorData.isPhoneHidden);

  if (emailChanged) {
    openEmailChange(newEmail, profileChanges);
    return;
  }
  saveProfile(user, profileChanges);
});

async function saveProfile(user, changes, verificationSent = false) {
  const saveButton = profileForm.querySelector('button[type="submit"]');
  saveButton.disabled = true;
  try {
    await update(ref(database, "donors/" + user.uid), changes);
    if (currentUser !== user) return;
    currentDonorData = { ...currentDonorData, ...changes, email: user.email };
    state.currentUserProfile = currentDonorData;
    if (!verificationSent) showToast("Profile updated successfully!");
    updateBirthdayWish(currentDonorData);
    populateProfile(currentDonorData, user.email);
    profileUpgrades.show(user, currentDonorData);
  } catch {
    if (currentUser === user) {
      showToast(verificationSent ? profileText("partialSave") : "Failed to update profile.", "error");
    }
  } finally {
    saveButton.disabled = false;
  }
}

profilePhotoInput?.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file || !currentUser) return;

  const owner = currentUser;
  profilePhotoInput.disabled = true;
  if (profilePhotoRemoveBtn) profilePhotoRemoveBtn.disabled = true;
  try {
    const { dataUrl } = await compressAvatar(file, 384);
    if (currentUser !== owner) return;
    await set(ref(database, 'donors/' + owner.uid + '/profilePhoto'), dataUrl);
    if (currentUser !== owner) return;
    currentDonorData.profilePhoto = dataUrl;
    renderProfilePhoto(dataUrl, currentDonorData.fullName);
    showToast("Profile photo updated!", "success");
  } catch {
    showToast("Could not save the photo. Try a JPG, PNG or WebP image.", "error");
  } finally {
    profilePhotoInput.value = "";
    profilePhotoInput.disabled = false;
    if (profilePhotoRemoveBtn) profilePhotoRemoveBtn.disabled = false;
  }
});

profilePhotoRemoveBtn?.addEventListener("click", async () => {
  if (!currentUser) {
    showToast("You must be logged in.", "error");
    return;
  }
  try {
    await remove(ref(database, "donors/" + currentUser.uid + "/profilePhoto"));
    currentDonorData.profilePhoto = null;
    renderProfilePhoto(null, currentDonorData.fullName);
    showToast("Profile photo removed.", "success");
  } catch (err) {
    console.error("Photo remove failed:", err);
    showToast("Failed to remove photo.", "error");
  }
});

async function handleLogout() {
  await disconnectPush(auth.currentUser).catch(() => {});
  signOut(auth)
    .then(() => {
      showToast("Logged out", "success");
      setTimeout(() => {
        window.location.href = getHomeHref();
      }, 600);
    })
    .catch((err) => {
      console.error("Logout failed:", err);
      showToast("Logout failed", "error");
    });
}
logoutHeaderBtn?.addEventListener("click", handleLogout);
document
  .getElementById("mobile-logout-btn")
  ?.addEventListener("click", handleLogout);

certBtn?.addEventListener("click", async () => {
  if (!currentUser) {
    showToast("You must be logged in.", "error");
    return;
  }
  try {
    const { showCertificateModal } = await import("./modules/certificate.js?v=16");
    const donorData = {
      ...currentDonorData,
      fullName: fFullName?.value || "",
      email: currentUser.email,
      bloodGroup: fBloodGroup?.value || "",
      location: fLocation?.value || "",
      lastDonateDate: fLastDonate?.value || "",
      phone: fPhone?.value || "",
    };
    showCertificateModal(donorData, recentDonationsList);
  } catch (err) {
    console.error("Certificate error:", err);
    showToast("Failed to generate certificate.", "error");
  }
});

donorCardBtn?.addEventListener("click", async () => {
  if (!currentUser) {
    showToast("You must be logged in.", "error");
    return;
  }
  try {
    const { showDonorCardModal } = await import("./modules/certificate.js?v=16");
    const donorData = {
      ...currentDonorData,
      fullName: fFullName?.value || "",
      email: currentUser.email,
      bloodGroup: fBloodGroup?.value || "",
      location: fLocation?.value || "",
      lastDonateDate: fLastDonate?.value || "",
      phone: fPhone?.value || "",
      uid: currentUser?.uid || "",
    };

    if (!donorData.createdAt && currentUser.metadata?.creationTime) {
      donorData.memberSince = currentUser.metadata.creationTime;
    }
    await showDonorCardModal(donorData, null, { recentDonations: recentDonationsList });
  } catch (err) {
    console.error("Donor card error:", err);
    showToast(err.message || "Failed to load donor card.", "error");
  }
});

deleteBtn?.addEventListener("click", () => {
  openModal(deleteModal);
});

deleteCancelBtn?.addEventListener("click", () => closeModal(deleteModal));
deleteModal
  ?.querySelector(".absolute.inset-0")
  ?.addEventListener("click", () => closeModal(deleteModal));

deleteConfirmBtn?.addEventListener("click", () => {
  const user = auth.currentUser;
  if (!user) {
    showToast("Not logged in.", "error");
    return;
  }
  const donorRef = ref(database, "donors/" + user.uid);
  disconnectPush(user).catch(() => {})
    .then(() => remove(donorRef))
    .then(() => deleteUser(user))
    .then(() => {
      closeModal(deleteModal);
      showToast("Account deleted.", "success");
      setTimeout(() => {
        window.location.href = getHomeHref();
      }, 800);
    })
    .catch((err) => {
      if (err && err.code === "auth/requires-recent-login") {
        showToast("Please log in again to delete your account.", "error");
        signOut(auth).then(() => {
          setTimeout(() => {
            window.location.href = getHomeHref();
          }, 1200);
        });
      } else {
        console.error("Delete failed:", err);
        showToast("Failed to delete account.", "error");
      }
    });
});

document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape") {
    closeModal(deleteModal);
    closeModal(changePasswordModal);
  }
});

const changePasswordModal = document.getElementById("change-password-modal");
const changePasswordForm = document.getElementById("change-password-form");
const changePasswordBtn = document.getElementById("pf-change-password");
const cpCancel = document.getElementById("cp-cancel");
const cpError = document.getElementById("cp-error");

changePasswordBtn?.addEventListener("click", () => {
  if (!currentUser) {
    showToast("You must be logged in.", "error");
    return;
  }

  changePasswordForm?.reset();
  if (cpError) {
    cpError.textContent = "";
    cpError.classList.add("hidden");
  }
  openModal(changePasswordModal);
});

cpCancel?.addEventListener("click", () => closeModal(changePasswordModal));
changePasswordModal
  ?.querySelector(".absolute.inset-0")
  ?.addEventListener("click", () => closeModal(changePasswordModal));

changePasswordForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;

  const currentPwd = document.getElementById("cp-current")?.value;
  const newPwd = document.getElementById("cp-new")?.value;
  const confirmPwd = document.getElementById("cp-confirm")?.value;

  if (cpError) {
    cpError.textContent = "";
    cpError.classList.add("hidden");
  }

  if (!currentPwd || !newPwd || !confirmPwd) {
    if (cpError) {
      cpError.textContent = "All fields are required.";
      cpError.classList.remove("hidden");
    }
    return;
  }

  if (newPwd.length < 6) {
    if (cpError) {
      cpError.textContent = "New password must be at least 6 characters.";
      cpError.classList.remove("hidden");
    }
    return;
  }

  if (newPwd !== confirmPwd) {
    if (cpError) {
      cpError.textContent = "New passwords do not match.";
      cpError.classList.remove("hidden");
    }
    return;
  }

  if (currentPwd === newPwd) {
    if (cpError) {
      cpError.textContent =
        "New password must be different from current password.";
      cpError.classList.remove("hidden");
    }
    return;
  }

  const submitBtn = document.getElementById("cp-submit");
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = "Updating...";
  }

  try {
    const credential = EmailAuthProvider.credential(
      currentUser.email,
      currentPwd,
    );
    await reauthenticateWithCredential(currentUser, credential);

    await updatePassword(currentUser, newPwd);

    closeModal(changePasswordModal);
    showToast("Password updated successfully!", "success");
    changePasswordForm.reset();
  } catch (err) {
    console.error("Password change error:", err);
    let msg = "Failed to change password.";
    if (
      err.code === "auth/wrong-password" ||
      err.code === "auth/invalid-credential"
    ) {
      msg = "Current password is incorrect.";
    } else if (err.code === "auth/weak-password") {
      msg = "New password is too weak. Use at least 6 characters.";
    } else if (err.code === "auth/too-many-requests") {
      msg = "Too many attempts. Please try again later.";
    } else if (err.code === "auth/requires-recent-login") {
      msg = "Session expired. Please log out and log in again.";
    }
    if (cpError) {
      cpError.textContent = msg;
      cpError.classList.remove("hidden");
    }
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = "Update Password";
    }
  }
});
