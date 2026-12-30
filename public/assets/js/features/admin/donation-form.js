import { normalizeDonorId, formatPhoneForDisplay } from '../../shared/utils.js?v=1';
import state from '../../core/state.js';
import { hasDonationVerification, clearAdminRecentDonorForm } from './donations.js';
import { showModalMessage, attachConfirmHandler, closeModal } from '../../shared/modals.js';
import { runTransaction, ref, serverTimestamp, update, push } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { database, recentDonationsRef } from '../../core/firebase-client.js';
import { showAdminSuccessToast } from './admin-toast.js?v=1';
import { adminListStatus } from './admin.js?v=30';
import { canManageMember } from './roles.js';
import { t } from '../../core/i18n/language-ui.js?v=10';

const DEFAULT_RECENT_DONATION_CENTER = 'Mojumdar Clinic, Bagatipara';
function getRecentDonationCenterForDonor(donor) {
    const lastInfo = donor?.lastDonationInfo || {};
    return (
        lastInfo.location?.toString().trim()
        || DEFAULT_RECENT_DONATION_CENTER
    );
}

function findDonorForRecentDonationInput(rawId) {
    const trimmedInput = (rawId || '').toString().trim();
    const normalizedInput = normalizeDonorId(trimmedInput);
    if (!trimmedInput && !normalizedInput) return null;
    return state.donorsList.find(donor => {
        const normalizedDonorId = normalizeDonorId(donor?.donorId || donor?.rawDonorId);
        return (
            (normalizedInput && normalizedDonorId === normalizedInput)
            || donor?.donorId === trimmedInput
            || donor?.rawDonorId === trimmedInput
            || donor?.id === trimmedInput
        );
    }) || null;
}

function fillRecentDonorFromId({ onlyEmpty = false } = {}) {
    const idField = document.getElementById('donor-id');
    const rawId = idField?.value.trim();
    if (!rawId || (onlyEmpty && (document.activeElement === idField || document.getElementById('admin-recent-donor-id')?.value))) return;
    const normalizedId = normalizeDonorId(rawId);
    if (normalizedId && rawId !== normalizedId) idField.value = normalizedId;

    const match = findDonorForRecentDonationInput(rawId);
    if (!match) return;
    const lastInfo = match.lastDonationInfo || {};
    const fieldValues = {
        'donor-name': match.fullName || match.name || '',
        'donor-blood-group': match.bloodGroup || '',
        'donor-location': getRecentDonationCenterForDonor(match),
        'donor-department': match.department || lastInfo.department || '',
        'donor-batch': match.batch || lastInfo.batch || '',
        'donor-age': match.age || lastInfo.age || '',
        'donor-number': formatPhoneForDisplay(match.phone || ''),
        'donor-weight': match.weight || lastInfo.weight || ''
    };
    for (const [id, value] of Object.entries(fieldValues)) {
        const field = document.getElementById(id);
        if (field && (!onlyEmpty || !field.value.trim())) field.value = value;
    }
}

function confirmDonationVerification(record) {
    const adminUid = state.currentUser?.uid;
    if (!record || !adminUid || state.currentUserRole !== 'admin') return;
    const bn = document.documentElement.lang === 'bn';
    const revoke = hasDonationVerification(record);
    const donorId = normalizeDonorId(record.donorId);
    const matches = state.donorsList.filter(donor => donor.donorId === donorId);
    const date = record.date || record.donationDate;
    const bloodGroup = record.bloodGroup || record.blood;
    const location = record.location;
    const title = revoke ? (bn ? 'যাচাই সরাবেন?' : 'Remove verification?') : (bn ? 'রক্তদান যাচাই করবেন?' : 'Verify donation?');
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Dhaka' }).format(new Date());
    if (!revoke && (!donorId || matches.length !== 1 || !bloodGroup || !location ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
        !new Date(date).toISOString().startsWith(date) || date > today)) {
        showModalMessage('success-modal', bn ? 'সঠিক সদস্য আইডি, তারিখ, রক্তের গ্রুপ ও স্থান নিশ্চিত করুন।'
            : 'Check that the ID matches one registered donor and the donation has a valid date, blood group and location.', title);
        return;
    }
    const details = [donorId, matches[0]?.fullName || record.name, date, bloodGroup, location].filter(Boolean);
    attachConfirmHandler(async () => {
        const modal = document.getElementById('delete-confirm-modal');
        const button = document.getElementById('delete-confirm');
        button.disabled = true;
        try {
            // The admin list is subscribed to this record. Abort on removal or a concurrent edit.
            const result = await runTransaction(ref(database, 'recentDonations/' + record.id), current => {
                if (!current || normalizeDonorId(current.donorId) !== donorId ||
                    (current.date || current.donationDate) !== date || (current.bloodGroup || current.blood) !== bloodGroup ||
                    current.location !== location || current.verification?.at !== record.verification?.at) return;
                return { ...current, verification: revoke ? null : {
                    adminUid, at: serverTimestamp(), donorUid: matches[0].id, donorId, date, bloodGroup, location
                } };
            }, { applyLocally: false });
            if (!result.committed) throw new Error('Donation changed');
            closeModal(modal);
            showAdminSuccessToast(revoke ? (bn ? 'যাচাই সরানো হয়েছে।' : 'Verification removed.')
                : (bn ? 'রক্তদান যাচাই হয়েছে।' : 'Donation verified.'));
        } catch {
            closeModal(modal);
            showModalMessage('success-modal', bn ? 'তথ্যটি আবার দেখে চেষ্টা করুন।' : 'Could not save verification. Review the latest record and try again.', title);
        } finally { button.disabled = false; }
    }, {
        title, message: details.join(' · '),
        confirmText: revoke ? (bn ? 'সরান' : 'Remove') : (bn ? 'যাচাই করুন' : 'Verify')
    });
}

function bindDonationForm() {
    const adminRecentDonorForm = document.getElementById('admin-recent-donor-form');
    document.getElementById('admin-recent-donations-list')?.addEventListener('click', event => {
        const id = event.target.closest('[data-verify-donation]')?.dataset.verifyDonation;
        if (id) confirmDonationVerification(state.recentDonationsList.find(record => record.id === id));
    });
    adminRecentDonorForm?.addEventListener('submit', ev => {
        ev.preventDefault();
        if (!state.currentUser || state.currentUserRole !== 'admin') return;
        const fd = new FormData(adminRecentDonorForm);
        const editId = fd.get('recent-donor-id')?.toString().trim();
        const donorIdRaw = fd.get('donor-id')?.toString().trim() || '';
        if (donorIdRaw && adminListStatus.members === 'loading') {
            showModalMessage('success-modal', t('adminDonorLookupPending'), t('adminMembers'));
            return;
        }
        const donorIdInput = normalizeDonorId(donorIdRaw);
        const matchedDonor = findDonorForRecentDonationInput(donorIdRaw);
        const donorData = {
            patientName: fd.get('patient-name'), patientProblem: fd.get('patient-problem'),
            patientAge: fd.get('patient-age'), patientAddress: fd.get('patient-address'),
            patientContact: fd.get('patient-contact'),
            name: fd.get('donor-name'), bloodGroup: fd.get('donor-blood-group'),
            location: fd.get('donor-location'), department: fd.get('donor-department'),
            batch: fd.get('donor-batch'), age: fd.get('donor-age'),
            weight: fd.get('donor-weight'),
            phone: fd.get('donor-number'), date: fd.get('donation-date'),
            donorId: donorIdInput || normalizeDonorId(matchedDonor?.donorId || matchedDonor?.rawDonorId)
        };
        if (matchedDonor) {
            const lastInfo = matchedDonor.lastDonationInfo || {};
            if (!donorData.name) donorData.name = matchedDonor.fullName || matchedDonor.name || '';
            if (!donorData.bloodGroup) donorData.bloodGroup = matchedDonor.bloodGroup || '';
            if (!donorData.location) donorData.location = getRecentDonationCenterForDonor(matchedDonor);
            if (!donorData.department) donorData.department = matchedDonor.department || lastInfo.department || '';
            if (!donorData.batch) donorData.batch = matchedDonor.batch || lastInfo.batch || '';
            if (!donorData.age) donorData.age = matchedDonor.age || lastInfo.age || '';
            if (!donorData.phone) donorData.phone = matchedDonor.phone || '';
            if (!donorData.weight) donorData.weight = matchedDonor.weight || lastInfo.weight || '';
        }
        if (!donorData.name || !donorData.bloodGroup || !donorData.location || !donorData.date) {
            showModalMessage('success-modal', 'Please fill all required fields: Donor Name, Blood Group, Location, and Donation Date.', 'Error');
            return;
        }
        const donorProfileUpdates = canManageMember(matchedDonor) ? {
            lastDonateDate: donorData.date || matchedDonor.lastDonateDate || '',
            department: donorData.department || matchedDonor.department || '',
            batch: donorData.batch || matchedDonor.batch || '',
            weight: donorData.weight || matchedDonor.weight || '',
            age: donorData.age || matchedDonor.age || '',
            lastDonationInfo: {
                date: donorData.date || '',
                location: donorData.location || '',
                bloodGroup: donorData.bloodGroup || '',
                department: donorData.department || '',
                batch: donorData.batch || '',
                age: donorData.age || '',
                weight: donorData.weight || '',
                donorId: donorData.donorId || normalizeDonorId(matchedDonor.donorId || matchedDonor.rawDonorId)
            }
        } : null;
        if (editId) {

            update(ref(database, 'recentDonations/' + editId), { ...donorData, verification: null })
                .then(() => {
                    if (matchedDonor && donorProfileUpdates) {
                        update(ref(database, 'donors/' + matchedDonor.id), donorProfileUpdates)
                            .catch(err => console.error('Failed to sync donor profile:', err));
                    }
                    showAdminSuccessToast('Recent donation updated successfully!');
                    clearAdminRecentDonorForm();
                })
                .catch(error => showModalMessage('success-modal', `Failed to update donation: ${error.message}`, 'Error'));
        } else {
            const updates = {};
            updates[`/recentDonations/${push(recentDonationsRef).key}`] = donorData;
            update(ref(database), updates)
                .then(() => {
                    if (matchedDonor && donorProfileUpdates) {
                        const totalDonations = Number(matchedDonor.totalDonations) || 0;
                        update(ref(database, 'donors/' + matchedDonor.id), {
                            ...donorProfileUpdates,
                            totalDonations: totalDonations + 1
                        }).catch(err => console.error('Failed to sync donor profile:', err));
                    }
                    showAdminSuccessToast('Recent donor added successfully!');
                    clearAdminRecentDonorForm();
                })
                .catch(error => showModalMessage('success-modal', `Failed to update data: ${error.message}`, 'Error'));
        }
    });
    const recentDonorIdField = document.getElementById('donor-id');
    recentDonorIdField?.addEventListener('change', () => fillRecentDonorFromId());
    document.getElementById('clear-recent-donor-btn')?.addEventListener('click', clearAdminRecentDonorForm);
}

export { fillRecentDonorFromId, bindDonationForm };
