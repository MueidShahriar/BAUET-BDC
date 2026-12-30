import state from '../../core/state.js';
import { showModalMessage } from '../../shared/modals.js';
import { update, ref, set, push } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { database, eventsRef } from '../../core/firebase-client.js';
import { showAdminSuccessToast } from './admin-toast.js?v=1';
import { clearAdminEventForm } from './events.js';

function saveEvent(eventData) {
    if (!state.currentUser || state.currentUserRole !== 'admin') {
        showModalMessage('success-modal', 'You do not have permission to perform this action.', 'Permission Denied');
        return;
    }
    const eventId = eventData.id;
    delete eventData.id;
    if (eventId) {
        update(ref(database, 'events/' + eventId), eventData)
            .then(() => showAdminSuccessToast('Event updated successfully!'))
            .catch(error => showModalMessage('success-modal', `Failed to update event: ${error.message}`, 'Error'));
    } else {
        set(push(eventsRef), eventData)
            .then(() => showAdminSuccessToast('New event created successfully!'))
            .catch(error => showModalMessage('success-modal', `Failed to create event: ${error.message}`, 'Error'));
    }
    clearAdminEventForm();
}

function bindEventForm() {
    const adminEventForm = document.getElementById('admin-event-form');
    adminEventForm?.addEventListener('submit', ev => {
        ev.preventDefault();
        const fd = new FormData(adminEventForm);
        saveEvent({
            title: fd.get('title'), date: fd.get('date'), time: fd.get('time'),
            location: fd.get('location'), description: fd.get('description'), id: fd.get('id')
        });
    });
    document.getElementById('clear-event-btn')?.addEventListener('click', clearAdminEventForm);
}

export { bindEventForm };
