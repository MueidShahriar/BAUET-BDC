import { disconnectPush } from './push-notifications.js?v=1';
import { auth, database } from '../../core/firebase-client.js';
import { logoutHeaderBtn } from './fields.js';
import { signOut, deleteUser, EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { showToast, openModal, closeModal } from './dialogs.js';
import { ref, remove } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { session } from './session.js';

function bindAccountActions() {
  const deleteBtn = document.getElementById("pf-delete");
  const deleteModal = document.getElementById("delete-confirm-modal");
  const deleteCancelBtn = document.getElementById("delete-cancel");
  const deleteConfirmBtn = document.getElementById("delete-confirm");

  function getHomeHref() {
    return window.location.pathname.includes("/pages/")
      ? "../index.html"
      : "index.html";
  }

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
    if (!session.user) {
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
    if (!session.user) return;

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
        session.user.email,
        currentPwd,
      );
      await reauthenticateWithCredential(session.user, credential);

      await updatePassword(session.user, newPwd);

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

}

export { bindAccountActions };
