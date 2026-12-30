import { normalizeDonorId, formatDateDisplay, parseDonationDate, getTextValue, formatPhoneForDisplay, escapeHtml } from '../../shared/utils.js?v=1';
import { canRenderAdminList, focusEditForm } from './admin.js?v=30';
import state from '../../core/state.js';

function setRecentDonationEditMode(form, id) {
    form.elements.namedItem('recent-donor-id').value = id;
    form.querySelector('[type="submit"] span').textContent = id ? 'Save Changes' : 'Add Recent Donor';
}

export function hasDonationVerification(d) {
    const v = d.verification;
    return Boolean(v?.adminUid && v.donorUid && Number.isSafeInteger(v.at) && v.at > 0 &&
        v.donorId === normalizeDonorId(d.donorId) && v.date === (d.date || d.donationDate) &&
        v.bloodGroup === (d.bloodGroup || d.blood) && v.location === d.location);
}

function renderRecentDonationCardAdmin(d, serial, donorDonationCount) {
    const donationDate = formatDateDisplay(parseDonationDate(d.date || d.donationDate));
    const donorName = getTextValue(d.name || d.donorName || d.fullName, 'Unknown');
    const bloodGroup = getTextValue(d.bloodGroup, '—');
    const donorId = normalizeDonorId(d.donorId) || d.donorId || '';
    const verified = hasDonationVerification(d);
    const bn = document.documentElement.lang === 'bn';
    const action = verified ? (bn ? 'যাচাই সরান' : 'Remove verification') : (bn ? 'রক্তদান যাচাই করুন' : 'Verify donation');
    const phone = formatPhoneForDisplay(getTextValue(d.phone, ''));
    const patientName = getTextValue(d.patientName, '—');
    const patientProblem = getTextValue(d.patientProblem, '—');
    const patientAge = getTextValue(d.patientAge, '—');
    const patientAddress = getTextValue(d.patientAddress, '—');
    const patientContact = formatPhoneForDisplay(getTextValue(d.patientContact, '—'));
    const contactRow = phone
        ? `<div class="admin-event-card__meta"><span><i class="fa-solid fa-phone"></i> Contact: ${escapeHtml(phone)}</span></div>`
        : '';
    return `
        <div class="admin-event-card">
            <div class="admin-event-card__body">
                <div class="recent-donor-info">
                <div class="admin-event-card__title admin-recent-donor-heading">
                    <span class="admin-recent-number">#${serial}</span>
                    <span>${escapeHtml(donorName)}</span><span class="admin-recent-blood-badge">${escapeHtml(bloodGroup)}</span>
                </div>
                <div class="admin-event-card__meta">
                    <span><i class="fa-regular fa-calendar"></i> ${donationDate}</span>
                    <span><i class="fa-solid fa-location-dot"></i> ${escapeHtml(getTextValue(d.location, '—'))}</span>
                </div>
                ${donorId ? `<div class="admin-event-card__meta"><span><i class="fa-solid fa-id-badge"></i> ID: ${escapeHtml(donorId)}</span></div>` : ''}
                ${contactRow}
                <div class="admin-event-card__meta">
                    <span><i class="fa-solid fa-building-columns"></i> Dept: ${escapeHtml(getTextValue(d.department, '—'))}</span>
                    <span><i class="fa-solid fa-layer-group"></i> Batch: ${escapeHtml(getTextValue(d.batch, '—'))}</span>
                    <span><i class="fa-solid fa-user"></i> Age: ${escapeHtml(getTextValue(d.age, '—'))}</span>
                    <span><i class="fa-solid fa-weight-scale"></i> ${getTextValue(d.weight, '') ? `${escapeHtml(getTextValue(d.weight))} kg` : '—'}</span>
                </div>
                <div class="admin-event-card__meta" style="color:#dc2626;font-weight:700"><span><i class="fa-solid fa-droplet"></i> Donations by donor: ${donorDonationCount ?? 'Not linked'}</span></div>
                ${donorId ? `<div class="admin-donation-verification">
                    ${verified ? `<strong><i class="fa-solid fa-circle-check" aria-hidden="true"></i> ${bn ? 'যাচাইকৃত' : 'Verified'}</strong>` : ''}
                    <button type="button" data-verify-donation="${escapeHtml(d.id)}" aria-label="${action}: ${escapeHtml(donorId)}, ${escapeHtml(donationDate)}">${action}</button>
                </div>` : ''}
                </div>
                <div class="recent-patient-info">
                <div class="admin-event-card__meta" style="color:#dc2626;font-weight:700">
                    <span><i class="fa-solid fa-user-injured"></i> Patient Information</span>
                </div>
                <div class="admin-event-card__meta">
                    <span><i class="fa-solid fa-user"></i> Name: ${escapeHtml(patientName)}</span>
                    <span><i class="fa-solid fa-notes-medical"></i> Problem: ${escapeHtml(patientProblem)}</span>
                    <span><i class="fa-solid fa-person"></i> Age: ${escapeHtml(patientAge)}</span>
                </div>
                <div class="admin-event-card__meta">
                    <span><i class="fa-solid fa-location-dot"></i> Address: ${escapeHtml(patientAddress)}</span>
                    <span><i class="fa-solid fa-phone"></i> Contact: ${escapeHtml(patientContact)}</span>
                </div>
                </div>
            </div>
            <div class="admin-event-card__actions">
                <button type="button" data-recent-id="${escapeHtml(d.id)}" class="edit-recent-btn admin-action-btn admin-action-btn--edit" title="Edit" aria-label="Edit donation for ${escapeHtml(donorName)}"><i class="fa-solid fa-pen-to-square" aria-hidden="true"></i></button>
                <button data-recent-id="${escapeHtml(d.id)}" class="delete-recent-btn admin-action-btn admin-action-btn--delete" title="Delete"><i class="fa-solid fa-trash-can" data-recent-id="${escapeHtml(d.id)}"></i></button>
            </div>
        </div>`;
}

export function renderAdminRecentDonationsList(deleteRecentFn) {
    const listDiv = document.getElementById('admin-recent-donations-list');
    if (!canRenderAdminList(listDiv, 'recent')) return;
    if (!state.recentDonationsList || !state.recentDonationsList.length) {
        listDiv.innerHTML = `<div class="rounded-lg border border-dashed border-red-200 bg-red-50/40 p-6 text-center text-sm text-red-600">No recent donations recorded yet.</div>`;
        return;
    }
    const count = state.recentDonationsList.length;
    const donationCountsByDonorId = new Map();
    state.recentDonationsList.forEach(donation => {
        const donorId = normalizeDonorId(donation.donorId);
        if (donorId) donationCountsByDonorId.set(donorId, (donationCountsByDonorId.get(donorId) || 0) + 1);
    });
    listDiv.innerHTML = state.recentDonationsList.map((donation, index) => {
        const donorId = normalizeDonorId(donation.donorId);
        const donorDonationCount = donorId ? donationCountsByDonorId.get(donorId) : null;
        return renderRecentDonationCardAdmin(donation, count - index, donorDonationCount);
    }).join('');
    listDiv.querySelectorAll('.edit-recent-btn').forEach(button => {
        button.addEventListener('click', (ev) => {
            const recentId = ev.currentTarget.dataset.recentId;
            const data = state.recentDonationsList.find(d => d.id === recentId);
            const form = document.getElementById('admin-recent-donor-form');
            if (data && form) {
                setRecentDonationEditMode(form, data.id);
                const patientNameF = document.getElementById('patient-name'); if (patientNameF) patientNameF.value = data.patientName || '';
                const patientProblemF = document.getElementById('patient-problem'); if (patientProblemF) patientProblemF.value = data.patientProblem || '';
                const patientAgeF = document.getElementById('patient-age'); if (patientAgeF) patientAgeF.value = data.patientAge || '';
                const patientAddressF = document.getElementById('patient-address'); if (patientAddressF) patientAddressF.value = data.patientAddress || '';
                const patientContactF = document.getElementById('patient-contact'); if (patientContactF) patientContactF.value = formatPhoneForDisplay(data.patientContact || '');
                const donorIdField = document.getElementById('donor-id');
                if (donorIdField) donorIdField.value = normalizeDonorId(data.donorId) || data.donorId || '';
                const nameF = document.getElementById('donor-name'); if (nameF) nameF.value = data.name || data.donorName || data.fullName || '';
                const bgF = document.getElementById('donor-blood-group'); if (bgF) bgF.value = data.bloodGroup || '';
                const locF = document.getElementById('donor-location'); if (locF) locF.value = data.location || '';
                const deptF = document.getElementById('donor-department'); if (deptF) deptF.value = data.department || '';
                const batchF = document.getElementById('donor-batch'); if (batchF) batchF.value = data.batch || '';
                const ageF = document.getElementById('donor-age'); if (ageF) ageF.value = data.age || '';
                const numberF = document.getElementById('donor-number'); if (numberF) numberF.value = formatPhoneForDisplay(data.phone || '');
                const weightF = document.getElementById('donor-weight'); if (weightF) weightF.value = data.weight || '';
                const dateF = document.getElementById('donation-date');
                const date = parseDonationDate(data.date || data.donationDate);
                if (dateF) dateF.valueAsDate = date
                    ? new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
                    : null;
                focusEditForm(form);
            }
        });
    });
    listDiv.querySelectorAll('.delete-recent-btn').forEach(button => {
        button.addEventListener('click', (ev) => {
            const recentId = ev.target.closest('[data-recent-id]')?.dataset.recentId || ev.target.dataset.recentId;
            if (recentId && deleteRecentFn) deleteRecentFn(recentId);
        });
    });
}

export function clearAdminRecentDonorForm() {
    const form = document.getElementById('admin-recent-donor-form');
    if (!form) return;
    form.reset();
    setRecentDonationEditMode(form, '');
}
