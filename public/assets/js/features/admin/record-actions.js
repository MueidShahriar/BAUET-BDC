import state from '../../core/state.js';
import { attachConfirmHandler, closeModal, showModalMessage } from '../../shared/modals.js';
import { clearAdminMemberForm } from './members.js';
import { clearAdminEventForm } from './events.js';
import { clearAdminRecentDonorForm } from './donations.js';
import { showAdminSuccessToast } from './admin-toast.js?v=1';
import { canManageMember, isAdministratorProfile } from './roles.js';

const recycleTools = () => import('./recycle-bin.js?v=2');

function confirmArchive(type, id, label) {
    if (state.currentUserRole !== 'admin') return;
    const bn = document.documentElement.lang === 'bn';
    attachConfirmHandler(async () => {
        const modal = document.getElementById('delete-confirm-modal');
        document.getElementById('delete-confirm').disabled = true;
        try {
            const { archiveRecord } = await recycleTools();
            await archiveRecord(type, id);
            if (type === 'members' && document.getElementById('admin-member-id')?.value === id) clearAdminMemberForm();
            if (type === 'events' && document.getElementById('admin-event-id')?.value === id) clearAdminEventForm();
            if (type === 'donations' && document.getElementById('admin-recent-donor-id')?.value === id) clearAdminRecentDonorForm();
            closeModal(modal);
            showAdminSuccessToast(bn ? 'রিসাইকেল বিনে সরানো হয়েছে।' : label + ' moved to the Recycle Bin.');
        } catch (error) {
            closeModal(modal);
            showModalMessage('success-modal', error.message, bn ? 'সরানো যায়নি' : 'Could not move record');
        } finally {
            document.getElementById('delete-confirm').disabled = false;
        }
    }, {
        title: bn ? 'রিসাইকেল বিনে সরাবেন?' : 'Move ' + label + ' to Recycle Bin?',
        message: bn ? 'পরে রিসাইকেল বিন থেকে এটি ফিরিয়ে আনতে পারবেন।' : 'You can restore this record from the Recycle Bin later.',
        confirmText: bn ? 'বিনে সরান' : 'Move to bin'
    });
}

const deleteEvent = id => confirmArchive('events', id, 'Event');
function deleteMember(id) {
    const target = state.donorsList.find(member => member.id === id);
    if (canManageMember(target) && !isAdministratorProfile(target)) confirmArchive('members', id, 'Member');
}
const deleteRecentDonation = id => confirmArchive('donations', id, 'Donation');
const deleteFeedback = id => confirmArchive('feedback', id, 'Feedback');

export { deleteMember, deleteRecentDonation, deleteEvent, deleteFeedback, recycleTools };
