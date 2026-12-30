import { showAdminSuccessToast } from '../admin/admin-toast.js?v=1';

const toast = document.getElementById("profile-toast");
const toastIcon = document.getElementById("profile-toast-icon");
const toastMsg = document.getElementById("profile-toast-msg");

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

export { showToast, openModal, closeModal };
