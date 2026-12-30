import { getTextValue, getInitials, escapeHtml } from '../../shared/utils.js?v=1';
import state from '../../core/state.js';

function formatFeedbackDate(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    const pad = n => String(n).padStart(2, '0');
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function renderFeedbackCardAdmin(entry) {
    const name = getTextValue(entry.name, 'Anonymous');
    const initials = getInitials(name, '?');
    const email = getTextValue(entry.email, '');
    const message = getTextValue(entry.message, '—');
    const submittedAt = formatFeedbackDate(entry.submittedAt);
    const emailRow = email ? `<span><i class="fa-solid fa-envelope"></i> ${escapeHtml(email)}</span>` : '';
    const userRow = entry.userId ? `<span><i class="fa-solid fa-user"></i> ${escapeHtml(entry.userId)}</span>` : '';
    const deleteAction = entry.id
        ? `<div class="admin-event-card__actions"><button data-feedback-id="${escapeHtml(entry.id)}" class="delete-feedback-btn admin-action-btn admin-action-btn--delete" title="Delete"><i class="fa-solid fa-trash-can" data-feedback-id="${escapeHtml(entry.id)}"></i></button></div>`
        : '';
    return `
        <div class="admin-event-card">
            <div class="admin-event-card__date-badge" style="background:linear-gradient(135deg,#0ea5e9,#38bdf8)">
                <span class="admin-event-card__month" style="font-size:0.6rem">FB</span>
                <span class="admin-event-card__day" style="font-size:0.85rem">${escapeHtml(initials)}</span>
            </div>
            <div class="admin-event-card__body">
                <div class="admin-event-card__title">${escapeHtml(name)}</div>
                <div class="admin-event-card__meta">
                    <span><i class="fa-regular fa-calendar"></i> ${submittedAt}</span>
                    ${emailRow}
                    ${userRow}
                </div>
                <p class="admin-event-card__desc">${escapeHtml(message)}</p>
            </div>
            ${deleteAction}
        </div>`;
}

export function renderAdminFeedbackList(deleteFeedbackFn) {
    const listDiv = document.getElementById('admin-feedback-list');
    if (!listDiv || state.currentUserRole !== 'admin') return;
    if (!state.feedbackList || !state.feedbackList.length) {
        listDiv.innerHTML = `<div class="rounded-lg border border-dashed border-red-200 bg-red-50/40 p-6 text-center text-sm text-red-600">No feedback submitted yet.</div>`;
        return;
    }
    listDiv.innerHTML = state.feedbackList.map(renderFeedbackCardAdmin).join('');
    if (!deleteFeedbackFn) return;
    listDiv.querySelectorAll('.delete-feedback-btn').forEach(button => {
        button.addEventListener('click', (ev) => {
            const feedbackId = ev.target.closest('[data-feedback-id]')?.dataset.feedbackId || ev.target.dataset.feedbackId;
            if (feedbackId) deleteFeedbackFn(feedbackId);
        });
    });
}
