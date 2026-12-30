import { normalizeDonorId, formatPhoneForDisplay, parseDonationDate } from '../../shared/utils.js?v=1';
import state from '../../core/state.js';
import { clearAdminRecentDonorForm } from './donations.js';
import { showModalMessage } from '../../shared/modals.js';
import { ref, update, push, increment } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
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

const donationDate = record => parseDonationDate(record?.date || record?.donationDate);

// Entering or correcting an older donation must not move the last donation date back,
// because that would show the donor as eligible too early.
function getDonorProfileUpdates(donor, saved, editId) {
    const donorId = normalizeDonorId(donor.donorId || donor.rawDonorId);
    const previous = state.recentDonationsList.find(record => record.id === editId);
    const latest = state.recentDonationsList
        .filter(record => record.id !== editId && normalizeDonorId(record.donorId) === donorId && donationDate(record))
        .reduce((newest, record) => donationDate(record) > donationDate(newest) ? record : newest, saved);
    const updates = {
        department: saved.department || donor.department || '',
        batch: saved.batch || donor.batch || '',
        weight: saved.weight || donor.weight || '',
        age: saved.age || donor.age || ''
    };
    const profileDate = parseDonationDate(donor.lastDonateDate);
    const cameFromPrevious = previous && normalizeDonorId(previous.donorId) === donorId &&
        profileDate?.getTime() === donationDate(previous)?.getTime();
    if (profileDate > donationDate(latest) && !cameFromPrevious) return updates;
    const date = latest.date || latest.donationDate;
    return {
        ...updates,
        lastDonateDate: date,
        lastDonationInfo: {
            date, donorId,
            location: latest.location || '', bloodGroup: latest.bloodGroup || latest.blood || '',
            department: latest.department || '', batch: latest.batch || '',
            age: latest.age || '', weight: latest.weight || ''
        }
    };
}

let saving = false;
function bindDonationForm() {
    const adminRecentDonorForm = document.getElementById('admin-recent-donor-form');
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
        if (saving) return;
        // The donation and the donor's profile are saved together, so neither can be left behind.
        const updates = {};
        const recordPath = `recentDonations/${editId || push(recentDonationsRef).key}`;
        if (editId) for (const [field, value] of Object.entries(donorData)) updates[`${recordPath}/${field}`] = value;
        else updates[recordPath] = donorData;
        if (canManageMember(matchedDonor)) {
            const profile = getDonorProfileUpdates(matchedDonor, donorData, editId);
            if (!editId) profile.totalDonations = typeof matchedDonor.totalDonations === 'number'
                ? increment(1) : (Number(matchedDonor.totalDonations) || 0) + 1;
            for (const [field, value] of Object.entries(profile)) updates[`donors/${matchedDonor.id}/${field}`] = value;
        }
        saving = true;
        update(ref(database), updates)
            .then(() => {
                showAdminSuccessToast(editId ? 'Recent donation updated successfully!' : 'Recent donor added successfully!');
                clearAdminRecentDonorForm();
            })
            .catch(error => showModalMessage('success-modal', `Failed to save donation: ${error.message}`, 'Error'))
            .finally(() => { saving = false; });
    });
    const recentDonorIdField = document.getElementById('donor-id');
    recentDonorIdField?.addEventListener('change', () => fillRecentDonorFromId());
    document.getElementById('clear-recent-donor-btn')?.addEventListener('click', clearAdminRecentDonorForm);
}

export { fillRecentDonorFromId, bindDonationForm };
