import { auth } from '../../core/firebase-client.js';
import { displayName, avatarText, profileAvatarImg, profilePhotoRemoveBtn, displayBlood, displayLocation, displayEmail, displayDonorId, fFullName, fEmail, fPhone, fBloodGroup, fLocation, fDepartment, fBatch, fLastDonate, fDateOfBirth, fGender, fAge, fWeight, fNotes } from './fields.js';
import { adminVerificationBadge } from '../admin/admin-verification.js?v=1';
import { session } from './session.js';
import { syncAdminNavbar } from '../../shared/layout/header.js?v=24';
import state from '../../core/state.js';
import { normalizeDonorId, getDonationCountForDonor, formatPhoneForDisplay } from '../../shared/utils.js?v=1';
import { renderEligibility, formatDate } from './eligibility.js';
import { renderCompletion } from './completion.js';

const profileAdminSidebar = document.getElementById("profile-admin-sidebar");
const statDonations = document.getElementById("profile-stat-donations");
const statRole = document.getElementById("profile-stat-role");
const statMemberSince = document.getElementById("profile-stat-member-since");
const roleBadge = document.getElementById("profile-role-badge");

const recentGrid = document.getElementById("profile-recent-grid");
const recentEmpty = document.getElementById("profile-recent-empty");
const recentDate = document.getElementById("profile-recent-date");
const recentBlood = document.getElementById("profile-recent-blood");
const recentLocation = document.getElementById("profile-recent-location");
const recentDepartment = document.getElementById("profile-recent-department");
const recentBatch = document.getElementById("profile-recent-batch");
const recentAge = document.getElementById("profile-recent-age");
const recentWeight = document.getElementById("profile-recent-weight");

function renderRoleBadge(role) {
  if (!roleBadge) return;
  const isAdmin = role === "admin";
  if (isAdmin) {
    displayName?.querySelector(".profile-earned-badges")?.remove();
    if (!displayName?.querySelector(".admin-verified-badge")) {
      displayName?.insertAdjacentHTML("beforeend", adminVerificationBadge());
    }
  } else {
    displayName?.querySelector(".admin-verified-badge")?.remove();
    if (!displayName?.querySelector(".profile-earned-badges")) {
      displayName?.insertAdjacentHTML("beforeend", '<span class="profile-earned-badges"></span>');
    }
  }
  roleBadge.classList.toggle("profile-role-badge--admin", isAdmin);
  const superAdmin = isAdmin && session.superAdmin;
  roleBadge.querySelector("i").className = `fa-solid ${superAdmin ? "fa-crown" : isAdmin ? "fa-user-shield" : "fa-user"}`;
  roleBadge.querySelector("span").textContent = superAdmin ? "Super Admin" : isAdmin ? "Administrator" : "Member";
  if (statRole) statRole.textContent = superAdmin ? "Super Admin" : isAdmin ? "Admin" : "Member";
}

function updateProfileNavbar(isAdmin) {
  document.body.classList.toggle("admin-mode", isAdmin === true);
  profileAdminSidebar.hidden = isAdmin !== true;
  profileAdminSidebar.inert = isAdmin !== true;
  profileAdminSidebar.setAttribute("aria-hidden", String(isAdmin !== true));
  syncAdminNavbar(isAdmin === true);
  document.body.classList.toggle("profile-nav-pending", isAdmin === null);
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
      session.donations,
    );
    statDonations.textContent = String(count);
  }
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

  if (fNotes) fNotes.value = data.notes || "";
  renderCompletion();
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

function refreshDonationCount() {
  if (!statDonations) return;
  const count = Math.max(Number(session.donor.totalDonations) || 0, getDonationCountForDonor(session.donor, session.donations));
  statDonations.textContent = String(count);
}

export { populateProfile, renderProfilePhoto, refreshDonationCount, updateProfileNavbar, renderRoleBadge };
