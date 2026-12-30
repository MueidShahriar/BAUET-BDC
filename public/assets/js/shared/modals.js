const FOCUSABLE =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

export function openModal(modal) {
  if (!modal) return;
  modal.classList.remove("hidden");
  modal.classList.add("flex");

  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  document.body.style.overflow = "hidden";

  requestAnimationFrame(() => {
    const first = modal.querySelector(FOCUSABLE);
    if (first) first.focus();
  });

  modal._trapFocus = (e) => {
    if (e.key !== "Tab") return;
    const focusables = [...modal.querySelectorAll(FOCUSABLE)];
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };
  modal.addEventListener("keydown", modal._trapFocus);
}

export function closeModal(modal) {
  if (!modal) return;
  modal.classList.add("hidden");
  modal.classList.remove("flex");
  modal.removeAttribute("aria-modal");
  document.body.style.overflow = "";

  if (modal._trapFocus) {
    modal.removeEventListener("keydown", modal._trapFocus);
    delete modal._trapFocus;
  }
}

export function showModalMessage(modal, message, title) {
  let modalEl = null;
  if (typeof modal === "string") modalEl = document.getElementById(modal);
  else modalEl = modal || document.getElementById("success-modal");
  if (!modalEl) return;
  const titleEl = modalEl.querySelector("h3");
  const messageEl = modalEl.querySelector("p");
  if (titleEl && title) titleEl.textContent = title;
  if (messageEl) messageEl.textContent = message || "";
  openModal(modalEl);
}

export function attachConfirmHandler(callback, opts = {}) {

  const modal = document.getElementById("delete-confirm-modal");

  if (!modal) return;

  const titleEl = modal.querySelector("h3");
  const messageEl = modal.querySelector("p");
  const confirmBtn = document.getElementById("delete-confirm");

  if (titleEl) {
    titleEl.textContent =
      opts.title || "Are you sure?";
  }

  if (messageEl) {
    messageEl.textContent =
      opts.message || "This action cannot be undone.";
  }

  if (!confirmBtn) {
    openModal(modal);
    return;
  }

  confirmBtn.textContent =
    opts.confirmText || "Confirm";

  confirmBtn.className =
    opts.confirmClass ||
    "px-5 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700";

  const newBtn = confirmBtn.cloneNode(true);

  newBtn.textContent = confirmBtn.textContent;
  newBtn.className = confirmBtn.className;

  confirmBtn.parentNode.replaceChild(newBtn, confirmBtn);

  newBtn.addEventListener(
    "click",
    () => {
      try {
        callback();
      } catch (err) {
        console.error("Error in confirm handler:", err);
      }
    },
    { once: true }
  );

  openModal(modal);
}
