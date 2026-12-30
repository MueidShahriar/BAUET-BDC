import { profileText } from './text.js';
import { session } from './session.js';
import { update, ref } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { database } from '../../core/firebase-client.js';
import { displayEmail, fEmail, profileForm, fAge, fWeight } from './fields.js';
import state from '../../core/state.js';
import { renderCompletion } from './completion.js';
import { showToast } from './dialogs.js';
import { EmailAuthProvider, reauthenticateWithCredential, verifyBeforeUpdateEmail } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { updateBirthdayWish } from './birthday-wish.js?v=7';
import { populateProfile } from './details.js';
import { profileUpgrades } from './history.js';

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
    if (user !== session.user || !user.email) return;
    const pending = sessionStorage.getItem("bdc-email-change") === user.uid;
    if (pending && user.email === previous && user.email === session.donor.email) {
      setEmailStatus("emailSent");
      return;
    }
    if (!user.emailVerified) return;
    if (user.email !== session.donor.email) {
      await user.getIdToken(true);
      if (user !== session.user) return;
      await update(ref(database, "donors/" + user.uid), { email: user.email });
      if (user !== session.user) return;
      session.donor.email = user.email;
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
    if (session.user === user) setEmailStatus("emailSyncError");
  }
}

window.addEventListener("focus", () => {
  if (session.user && sessionStorage.getItem("bdc-email-change") === session.user.uid) {
    refreshLoginEmail(session.user);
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
  openEmailChange(draft === session.user.email ? "" : draft);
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
  const user = session.user;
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
    if (session.user !== user) return;
    await verifyBeforeUpdateEmail(user, address);
    if (session.user !== user) return;
    sessionStorage.setItem("bdc-email-change", user.uid);
    setEmailStatus("emailSent");
    fEmail.value = user.email;
    renderCompletion();
    emailChangeModal.close();
    showToast(profileText("emailSent"));
    if (changes) await saveProfile(user, changes, true);
  } catch (error) {
    if (session.user !== user) return;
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
function resetEmailChange() {
  emailChangeModal.close();
  emailChangeForm.reset();
  pendingProfileUpdate = null;
  setEmailStatus("emailInstructions");
}

profileForm?.querySelectorAll(".pf-clear-date").forEach(button => {
  const dateField = document.getElementById(button.getAttribute("aria-controls"));
  button.addEventListener("click", () => {
    dateField.value = "";
    renderCompletion();
  });
});

profileForm?.addEventListener("submit", (e) => {
  e.preventDefault();
  const user = session.user;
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
      session.donor.department ||
      "",
    batch: fd.get("batch")?.toString().trim() || session.donor.batch || "",
    lastDonateDate: fd.get("lastDonateDate")?.toString() || "",
    notes: fd.get("notes")?.toString() || "",
    dateOfBirth: fd.get("dateOfBirth")?.toString() || "",
    gender: fd.get("gender")?.toString() || session.donor.gender || "",
    age: Number.isNaN(fAge.valueAsNumber) ? null : fAge.valueAsNumber,
    weight: Number.isNaN(fWeight.valueAsNumber) ? null : fWeight.valueAsNumber,
  };

  if (!profileChanges.dateOfBirth && (session.donor.birthDate || session.donor.dob)) {
    // Clearing the birth date also removes its legacy aliases, used by older profiles.
    profileChanges.birthDate = null;
    profileChanges.dob = null;
  }
  profileChanges.isPhoneHidden = profileChanges.gender === "Female" || Boolean(session.donor.isPhoneHidden);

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
    if (session.user !== user) return;
    session.donor = { ...session.donor, ...changes, email: user.email };
    state.currentUserProfile = session.donor;
    if (!verificationSent) showToast("Profile updated successfully!");
    updateBirthdayWish(session.donor);
    populateProfile(session.donor, user.email);
    profileUpgrades.show(user, session.donor);
  } catch {
    if (session.user === user) {
      showToast(verificationSent ? profileText("partialSave") : "Failed to update profile.", "error");
    }
  } finally {
    saveButton.disabled = false;
  }
}

export { resetEmailChange, refreshLoginEmail };
