import { profileForm } from './fields.js';
import { getCurrentLanguage } from '../../core/i18n/language-config.js?v=18';

// Count every Edit Profile field equally, including those optional for saving.
const completionFields = [...profileForm.querySelectorAll('input[name], select[name], textarea[name]')];
const nextField = document.getElementById("profile-next-field");
function renderCompletion() {
  const bn = getCurrentLanguage() === "bn";
  const number = value => value.toLocaleString(bn ? "bn-BD" : "en");
  const missing = completionFields.filter(field => !field.value.trim() || !field.validity.valid);
  const total = completionFields.length;
  const filled = total - missing.length;
  const percent = Math.round(filled * 100 / total);
  document.getElementById("profile-completion-bar").value = percent;
  document.getElementById("profile-completion-arc").setAttribute("stroke-dashoffset", 100 - percent);
  document.getElementById("profile-completion-percent").textContent = number(percent) + "%";
  const target = missing[0];
  document.getElementById("profile-completion").hidden = !target;
  nextField.hidden = !target;
  if (target) {
    const label = target.labels[0].textContent.trim();
    nextField.textContent = (bn ? "পূরণ করুন: " : "Next: ") + label + " →";
    nextField.setAttribute("aria-controls", target.id);
  } else {
    nextField.removeAttribute("aria-controls");
  }
}
profileForm.addEventListener("input", renderCompletion);
nextField.addEventListener("click", () => {
  const field = document.getElementById(nextField.getAttribute("aria-controls"));
  field?.focus({ preventScroll: true });
  field?.scrollIntoView({ block: "center" });
});

export { renderCompletion };
