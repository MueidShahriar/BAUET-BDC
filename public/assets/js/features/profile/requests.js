import { onValue, ref, set } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { database } from '../../core/firebase-client.js';
import { session } from './session.js';
import { showToast } from './dialogs.js';

let stopDonorNotifications = null;
function stopRequestNotifications() {
  stopDonorNotifications?.();
  stopDonorNotifications = null;
}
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
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-BD", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Dhaka",
  }).format(date);
}

function notificationAction(item) {
  const closed = ["Fulfilled", "Cancelled", "Expired"].includes(item.status);
  const query = closed ? "track" : "approved";
  return `<a href="request-blood.html?${query}=${encodeURIComponent(item.requestId)}">${closed ? "View status" : "View Request"}</a>`;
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
              <small>${escapeHtml(item.status || "Verified")} · ${escapeHtml(formatNotificationDate(item.createdAt))}</small>
            </div>
            <div class="profile-request-notification__actions">
              ${notificationAction(item)}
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
  if (!button || !session.user) return;
  set(ref(database, `donorNotifications/${session.user.uid}/${button.dataset.donorNotificationId}/read`), true)
    .catch(() => showToast("Could not update the notification.", "error"));
});

export { stopRequestNotifications, initDonorBloodRequestNotifications };
