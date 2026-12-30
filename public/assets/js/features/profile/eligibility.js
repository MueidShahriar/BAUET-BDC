import { getCurrentLanguage } from '../../core/i18n/language-config.js?v=18';
import { getNextEligibleDate, formatDateDisplay } from '../../shared/utils.js?v=1';
import { session } from './session.js';

const statLast = document.getElementById("profile-stat-last");
const statEligible = document.getElementById("profile-stat-eligible");
const statEligibilityDate = document.getElementById("profile-stat-eligible-date");
const statNextDate = document.getElementById("profile-stat-next-date");
const eligibilityTile = document.getElementById("profile-eligibility-tile");
const eligibilityMeter = document.getElementById("profile-eligibility-meter");
const eligibilityBar = document.getElementById("profile-eligibility-bar");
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
function stopEligibilityTimer() { clearTimeout(countdownTimer); }
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && session.user) renderEligibility(session.donor.lastDonateDate);
});

export { renderEligibility, formatDate, stopEligibilityTimer };
