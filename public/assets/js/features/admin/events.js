import { canRenderAdminList } from './admin.js?v=30';
import state from '../../core/state.js';
import { sortEventsByDate, escapeHtml } from '../../shared/utils.js?v=1';

export function renderAdminEventsList(deleteEventFn) {
    const eventsListDiv = document.getElementById('admin-events-list');
    if (!canRenderAdminList(eventsListDiv, 'events')) return;
    if (!state.eventsList.length) {
        eventsListDiv.innerHTML = `<div class="rounded-lg border border-dashed border-red-200 bg-red-50/40 p-6 text-center text-sm text-red-600">No events scheduled yet. Add an event to get started.</div>`;
        return;
    }
    const sortedEvents = sortEventsByDate(state.eventsList, 'asc');
    eventsListDiv.innerHTML = sortedEvents.map(e => {
        const eventDate = e.date ? new Date(e.date + 'T00:00:00') : null;
        const monthStr = eventDate ? eventDate.toLocaleDateString('en-US', { month: 'short' }).toUpperCase() : '—';
        const dayStr = eventDate ? eventDate.getDate() : '—';
        const _p = n => String(n).padStart(2,'0');
        const fullDate = eventDate ? `${_p(eventDate.getDate())}/${_p(eventDate.getMonth()+1)}/${eventDate.getFullYear()}` : e.date;
        const isPast = eventDate && eventDate < new Date(new Date().toDateString());
        return `
        <div class="admin-event-card ${isPast ? 'admin-event-card--past' : ''}">
            <div class="admin-event-card__date-badge">
                <span class="admin-event-card__month">${monthStr}</span>
                <span class="admin-event-card__day">${dayStr}</span>
            </div>
            <div class="admin-event-card__body">
                <div class="admin-event-card__title">${escapeHtml(e.title)}</div>
                <div class="admin-event-card__meta">
                    <span><i class="fa-regular fa-calendar"></i> ${escapeHtml(fullDate)}</span>
                    <span><i class="fa-regular fa-clock"></i> ${escapeHtml(e.time || '—')}</span>
                </div>
                <div class="admin-event-card__meta"><span><i class="fa-solid fa-location-dot"></i> Donation Center: ${escapeHtml(e.location || '—')}</span></div>
                ${e.description ? `<p class="admin-event-card__desc">${escapeHtml(e.description)}</p>` : ''}
            </div>
            <div class="admin-event-card__actions">
                <button data-event-id="${escapeHtml(e.id)}" class="edit-event-btn admin-action-btn admin-action-btn--edit" title="Edit"><i class="fa-solid fa-pen-to-square" data-event-id="${escapeHtml(e.id)}"></i></button>
                <button data-event-id="${escapeHtml(e.id)}" class="delete-event-btn admin-action-btn admin-action-btn--delete" title="Delete"><i class="fa-solid fa-trash-can" data-event-id="${escapeHtml(e.id)}"></i></button>
            </div>
        </div>`;
    }).join('');
    eventsListDiv.querySelectorAll('.edit-event-btn').forEach(button => {
        button.addEventListener('click', (ev) => {
            const eventId = ev.target.closest('[data-event-id]')?.dataset.eventId || ev.target.dataset.eventId;
            const eventData = state.eventsList.find(e => e.id === eventId);
            if (eventData) {
                document.getElementById('admin-event-id').value = eventData.id;
                document.getElementById('event-title').value = eventData.title;
                document.getElementById('event-date').value = eventData.date;
                document.getElementById('event-time').value = eventData.time;
                document.getElementById('event-location').value = eventData.location;
                document.getElementById('event-description').value = eventData.description;
            }
        });
    });
    eventsListDiv.querySelectorAll('.delete-event-btn').forEach(button => {
        button.addEventListener('click', (ev) => {
            const eventId = ev.target.closest('[data-event-id]')?.dataset.eventId || ev.target.dataset.eventId;
            if (eventId && deleteEventFn) deleteEventFn(eventId);
        });
    });
}

export function clearAdminEventForm() {
    const form = document.getElementById('admin-event-form');
    if (form) { form.reset(); document.getElementById('admin-event-id').value = ''; }
}
