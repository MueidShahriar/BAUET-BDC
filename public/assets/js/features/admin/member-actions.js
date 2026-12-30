import state from '../../core/state.js';
import { showModalMessage, attachConfirmHandler, closeModal } from '../../shared/modals.js';
import { canManageMember, isAdministratorProfile } from './roles.js';
import { update, ref } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { database } from '../../core/firebase-client.js';
import { showAdminSuccessToast } from './admin-toast.js?v=1';
import { clearAdminMemberForm } from './members.js';

function toggleMemberStatus(memberId, memberData) {
    if (!state.currentUser || state.currentUserRole !== 'admin') {
        showModalMessage('success-modal', 'You do not have permission to perform this action.', 'Permission Denied');
        return;
    }
    if (!memberId || !canManageMember(memberData)) return;
    const isActive = memberData.isActive !== false;
    const memberName = memberData.fullName || memberData.name || 'this member';
    const nextStatus = !isActive;
    attachConfirmHandler(() => {
        const modal = document.getElementById('delete-confirm-modal');
        update(ref(database, 'donors/' + memberId), { isActive: nextStatus })
            .then(() => {
                closeModal(modal);
                showAdminSuccessToast(`${memberName} has been ${nextStatus ? 'activated' : 'deactivated'}.`);
            })
            .catch(error => {
                closeModal(modal);
                showModalMessage('success-modal', `Failed to update member status: ${error.message}`, 'Error');
            });
    }, {
        title: nextStatus ? 'Activate Member' : 'Deactivate Member',
        message: nextStatus
            ? `Activate ${memberName} and show this donor in public search?`
            : `Deactivate ${memberName}? The record will remain in the admin dashboard but disappear from public donor search.`,
        confirmText: nextStatus ? 'Activate' : 'Deactivate',
        confirmClass: nextStatus
            ? 'px-5 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700'
            : 'px-5 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600'
    });
}

function promoteMemberToAdmin(memberId, memberData) {
    if (!state.currentUser || state.currentUserRole !== 'admin') {
        showModalMessage('success-modal', 'You do not have permission to perform this action.', 'Permission Denied');
        return;
    }

    if (!memberId || !canManageMember(memberData)) return;

    if (isAdministratorProfile(memberData)) {
        showModalMessage('success-modal', 'This member is already an admin.', 'No Changes Needed');
        return;
    }

    const memberName = memberData?.fullName || memberData?.name || 'this member';

    attachConfirmHandler(() => {

        const modal = document.getElementById('delete-confirm-modal');

        update(ref(database, 'donors/' + memberId), { role: 'admin' })

            .then(() => {
                closeModal(modal);

                showAdminSuccessToast(`${memberName} is now an admin.`);

                clearAdminMemberForm();
            })

            .catch(error => {
                closeModal(modal);

                showModalMessage(
                    'success-modal',
                    `Failed to update role: ${error.message}`,
                    'Error'
                );
            });

    }, {
        title: 'Promote Member to Admin',

        message:
            `Are you sure you want to make ${memberName} an admin?`,

        confirmText: 'Promote to Admin',

        confirmClass:
            'px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700'
    });
}

function demoteAdminToMember(memberId, memberData) {

    if (!state.currentUser || state.currentUserRole !== 'admin') {
        showModalMessage(
            'success-modal',
            'You do not have permission to perform this action.',
            'Permission Denied'
        );

        return;
    }

    if (!memberId || !canManageMember(memberData)) return;

    if (!isAdministratorProfile(memberData)) {
        showModalMessage(
            'success-modal',
            'This member is already a member.',
            'No Changes Needed'
        );

        return;
    }

    const memberName =
        memberData?.fullName || memberData?.name || 'this member';

    attachConfirmHandler(() => {

        const modal = document.getElementById('delete-confirm-modal');

        // Retire both supported sources of admin access in the same update.
        update(ref(database), { [`donors/${memberId}/role`]: 'member', [`admins/${memberId}`]: null })

            .then(() => {
                closeModal(modal);

                showAdminSuccessToast(`${memberName} is now a member.`);

                clearAdminMemberForm();
            })

            .catch(error => {
                closeModal(modal);

                showModalMessage(
                    'success-modal',
                    `Failed to update role: ${error.message}`,
                    'Error'
                );
            });

    }, {
        title: 'Make Admin to Member',

        message:
            `Are you sure you want to make ${memberName} to member?`,

        confirmText: 'Make Member',

        confirmClass:
            'px-5 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600'
    });
}

export { promoteMemberToAdmin, demoteAdminToMember, toggleMemberStatus };
