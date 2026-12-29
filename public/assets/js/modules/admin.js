import { findDuplicateDonors } from './duplicate-donors.mjs?v=1';
import state from './state.js';
import { t } from './language-ui.js?v=10';
import {
    sortEventsByDate,
    normalizeDonorId,
    getInitials,
    getTextValue,
    formatPhoneForDisplay,
    getDonorIdNumber,
    computeDonorReputation,
    getDonorEligibilityStatus,
    formatDateDisplay,
    parseDonationDate,
    getDefaultAvatarMarkup,
    getDefaultAvatarImageMarkup,
    escapeHtml
} from './utils.js?v=1';
import { openModal, closeModal, showModalMessage, attachConfirmHandler } from './modals.js';

export const adminListStatus = { members: 'loading', recent: 'loading', events: 'loading' };
let adminRosterIds = new Set();

export function setAdminRosterIds(ids) {
    adminRosterIds = new Set(ids);
}

function canRenderAdminList(list, section) {
    if (!list || state.currentUserRole !== 'admin') return false;
    const status = adminListStatus[section];
    if (status === 'loading') return false;
    if (status === 'error') {
        list.innerHTML = `<div class="loading-banner admin-list-message" role="status" data-i18n="adminListLoadError">${t('adminListLoadError')}</div>`;
        return false;
    }
    return true;
}

function focusEditForm(form) {
    if (!form) return;
    form.querySelector('input:not([type="hidden"])')?.focus({ preventScroll: true });
    form.scrollIntoView({
        block: 'start',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    });
}

function setRecentDonationEditMode(form, id) {
    form.elements.namedItem('recent-donor-id').value = id;
    form.querySelector('[type="submit"] span').textContent = id ? 'Save Changes' : 'Add Recent Donor';
}

function getMemberLocation(member) {
    const candidates = [
        member?.location,
        member?.currentLocation,
        member?.area,
        member?.address,
        member?.currentAddress,
        member?.presentAddress,
        member?.district,
        member?.lastDonationInfo?.location
    ];
    const location = candidates.find(value => typeof value === 'string' && value.trim());
    return location ? location.trim() : '';
}

function getMemberLastDonationInfo(member) {
    return member?.lastDonationInfo && typeof member.lastDonationInfo === 'object'
        ? member.lastDonationInfo
        : {};
}

function getMemberDepartment(member) {
    const lastInfo = getMemberLastDonationInfo(member);
    return getTextValue(member?.department || lastInfo.department, '');
}

function getMemberBatch(member) {
    const lastInfo = getMemberLastDonationInfo(member);
    return getTextValue(member?.batch || lastInfo.batch, '');
}

function getMemberLastDonationDate(member) {
    const lastInfo = getMemberLastDonationInfo(member);
    return getTextValue(member?.lastDonateDate || lastInfo.lastDonateDate || lastInfo.date, '');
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

function duplicateDetails(donor, groups) {
    if (!groups) return '';
    const rows = groups.map(({ reason, members }) => {
        const others = members.filter(member => member.id !== donor.id);
        const names = others.slice(0, 3).map(member => escapeHtml(member.donorId || member.fullName || member.name || '—'));
        if (others.length > 3) names.push('+' + (others.length - 3));
        return `<span><strong data-i18n="duplicate_${reason}">${t('duplicate_' + reason)}</strong>: ${names.join(', ')}</span>`;
    });
    return `<div class="member-duplicate-note"><i class="fa-solid fa-user-group" aria-hidden="true"></i><div>${rows.join('')}</div></div>`;
}

function renderDonorCardAdmin(d, latestDonationByDonor, serial, matches) {
    const donorName = getTextValue(d.fullName || d.name, 'Unknown');
    const phone = formatPhoneForDisplay(getTextValue(d.phone, '—'));
    const note = getTextValue(d.notes, '');
    const activityDate = d.lastActiveAt || d.lastLoginAt || d.updatedAt || d.createdAt;
    const lastActive = activityDate ? formatDateDisplay(activityDate) : 'Not recorded';
    const profileDonation = parseDonationDate(getMemberLastDonationDate(d));
    const loggedDonation = latestDonationByDonor.get(normalizeDonorId(d.donorId || d.rawDonorId));
    const lastDonation = loggedDonation && (!profileDonation || loggedDonation > profileDonation)
        ? loggedDonation
        : profileDonation;
    const birthDate = d.dateOfBirth ? new Date(`${d.dateOfBirth}T00:00:00`) : null;
    let calculatedAge = '';
    if (birthDate && !Number.isNaN(birthDate.getTime())) {
        const today = new Date();
        calculatedAge = today.getFullYear() - birthDate.getFullYear();
        if (today.getMonth() < birthDate.getMonth() ||
            (today.getMonth() === birthDate.getMonth() && today.getDate() < birthDate.getDate())) {
            calculatedAge -= 1;
        }
    }
    const ageValue = getTextValue(d.age ?? d.lastDonationInfo?.age ?? calculatedAge, '—');
    const gender = getTextValue(d.gender, 'Not recorded');
    const initials = getInitials(donorName, '?');
    const reputation = computeDonorReputation(d, state.recentDonationsList || []);
    const repBadgeLabel = reputation.badge ? t(reputation.badge.key) : '—';
    const repBadge = reputation.badge
        ? `<span class="donor-badge admin-member-reputation-badge ${reputation.badge.className}">${reputation.badge.icon} ${repBadgeLabel}</span>`
        : '';
    const eligibility = getDonorEligibilityStatus(d.lastDonateDate);
    const eligibleBadge = !eligibility ? ''
        : eligibility.isEligible
            ? '<span class="admin-member-badge admin-member-badge--eligible"><i class="fa-solid fa-circle-check"></i> Eligible</span>'
            : `<span class="admin-member-badge admin-member-badge--waiting"><i class="fa-solid fa-hourglass-half"></i> Eligible on ${formatDateDisplay(eligibility.eligibleDate)}</span>`;
    const avatarContent = d.profilePhoto
        ? `<img src="${escapeHtml(d.profilePhoto)}" alt="${escapeHtml(initials)}" class="admin-member-card__avatar-image" loading="lazy" decoding="async">`
        : getDefaultAvatarImageMarkup(d.gender, 'admin-member-card__avatar-image');
    const donorId = normalizeDonorId(d.donorId) || d.donorId || '—';
    const isAdminMember = (d.role || 'member') === 'admin';
    const isActive = d.isActive !== false;
    const roleBadge = isAdminMember
        ? '<span class="admin-member-badge admin-member-badge--admin"><i class="fa-solid fa-shield-halved"></i> Admin</span>'
        : '<span class="admin-member-badge admin-member-badge--member"><i class="fa-solid fa-user"></i> Member</span>';
    const roleActionButton = isAdminMember
        ? `
                <button data-member-id="${escapeHtml(d.id)}" class="demote-member-btn admin-action-btn admin-action-btn--demote" title="Make Member">
                    <i class="fa-solid fa-user-minus" data-member-id="${escapeHtml(d.id)}"></i><span>Make Member</span>
                </button>
        `
        : `
                <button data-member-id="${escapeHtml(d.id)}" class="promote-member-btn admin-action-btn admin-action-btn--promote" title="Make Admin">
                    <i class="fa-solid fa-user-shield" data-member-id="${escapeHtml(d.id)}"></i><span>Make Admin</span>
                </button>
        `;
    const statusBadge = isActive
        ? ''
        : '<span class="admin-member-badge admin-member-badge--inactive"><i class="fa-solid fa-circle-pause"></i> Inactive</span>';
    const statusActionButton = isActive
        ? `<button data-member-id="${escapeHtml(d.id)}" class="deactivate-member-btn admin-action-btn admin-action-btn--deactivate" title="Deactivate"><i class="fa-solid fa-user-slash" data-member-id="${escapeHtml(d.id)}"></i><span>Deactivate</span></button>`
        : `<button data-member-id="${escapeHtml(d.id)}" class="activate-member-btn admin-action-btn admin-action-btn--activate" title="Activate"><i class="fa-solid fa-user-check" data-member-id="${escapeHtml(d.id)}"></i><span>Activate</span></button>`;
    const detailRow = (icon, label, value) => `
        <div class="admin-member-card__detail-row">
            <i class="${icon}" aria-hidden="true"></i>
            <strong>${label}</strong>
            <span>${escapeHtml(value)}</span>
        </div>`;
    return `
        <div class="admin-member-card">
            <div class="admin-member-card__summary">
                <div class="admin-member-card__avatar">${avatarContent}</div>
                <div class="admin-member-card__body">
                    <div class="admin-member-card__top">
                        <span class="admin-recent-number font-bold">#${serial}</span>
                        <h4 class="admin-member-card__name">${escapeHtml(donorName)}</h4>
                        <span class="admin-member-card__blood"><i class="fa-solid fa-droplet"></i> ${getTextValue(d.bloodGroup, '—')}</span>
                    </div>
                    <div class="admin-member-card__status-row">
                        ${eligibleBadge}
                        ${roleBadge}
                        ${statusBadge}
                    </div>
                    ${repBadge}
                    <div class="admin-member-card__id">Donor ID: ${escapeHtml(donorId)}</div>
                </div>
            </div>
            ${duplicateDetails(d, matches)}
            <div class="admin-member-card__info" aria-label="Donor information">
                ${detailRow('fa-solid fa-envelope', 'Email', getTextValue(d.email, '—'))}
                ${detailRow('fa-solid fa-phone', 'Mobile No.', phone)}
                ${detailRow('fa-solid fa-venus-mars', 'Gender', gender)}
                ${detailRow('fa-solid fa-location-dot', 'Current Location', getMemberLocation(d) || '—')}
                ${detailRow('fa-solid fa-building-columns', 'Department', getTextValue(d.department, '—'))}
                ${detailRow('fa-solid fa-layer-group', 'Batch', getTextValue(d.batch, '—'))}
                ${detailRow('fa-solid fa-calendar-check', 'Last Active', lastActive)}
                ${detailRow('fa-solid fa-calendar-day', 'Last Donation', formatDateDisplay(lastDonation))}
                ${detailRow('fa-solid fa-hand-holding-droplet', 'Donations', reputation.donationCount)}
                ${detailRow('fa-solid fa-user', 'Age', ageValue)}
                ${note ? detailRow('fa-solid fa-note-sticky', 'Additional Notes', note) : ''}
            </div>
            <div class="admin-member-card__actions">
                ${roleActionButton}
                <button type="button" data-member-id="${escapeHtml(d.id)}" class="edit-member-btn admin-action-btn admin-action-btn--edit" title="Edit" aria-label="Edit ${escapeHtml(donorName)}">
                    <i class="fa-solid fa-pen-to-square" data-member-id="${escapeHtml(d.id)}"></i><span>Edit</span>
                </button>
                <button data-member-id="${escapeHtml(d.id)}" class="delete-member-btn admin-action-btn admin-action-btn--delete" title="Delete">
                    <i class="fa-solid fa-trash-can" data-member-id="${escapeHtml(d.id)}"></i><span>Delete</span>
                </button>
                ${statusActionButton}
            </div>
        </div>
    `;
}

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

function normalizeSearchText(value) {
    return (value || '')
        .toString()
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function getSearchTokens(value) {
    const normalized = normalizeSearchText(value);
    return normalized ? normalized.split(' ') : [];
}

function getMaxEditDistance(token) {
    if (token.length <= 4) return 1;
    if (token.length <= 7) return 2;
    return 3;
}

function getEditDistance(a, b, maxDistance) {
    if (a === b) return 0;
    const aLen = a.length;
    const bLen = b.length;
    if (Math.abs(aLen - bLen) > maxDistance) return maxDistance + 1;
    let prev = new Array(bLen + 1);
    let curr = new Array(bLen + 1);
    for (let j = 0; j <= bLen; j += 1) prev[j] = j;
    for (let i = 1; i <= aLen; i += 1) {
        curr[0] = i;
        let rowMin = curr[0];
        const aChar = a[i - 1];
        for (let j = 1; j <= bLen; j += 1) {
            const cost = aChar === b[j - 1] ? 0 : 1;
            const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
            curr[j] = val;
            if (val < rowMin) rowMin = val;
        }
        if (rowMin > maxDistance) return maxDistance + 1;
        [prev, curr] = [curr, prev];
    }
    return prev[bLen];
}

function isFuzzyTokenMatch(token, word) {
    if (!token || !word) return false;
    if (word.includes(token)) return true;
    if (token.length <= 2) return false;
    const maxDistance = getMaxEditDistance(token);
    return getEditDistance(token, word, maxDistance) <= maxDistance;
}

function isFuzzyNameMatch(query, target) {
    const normalizedQuery = normalizeSearchText(query);
    if (!normalizedQuery) return true;
    const normalizedTarget = normalizeSearchText(target);
    if (!normalizedTarget) return false;
    if (normalizedTarget.includes(normalizedQuery)) return true;
    const queryTokens = normalizedQuery.split(' ');
    const targetTokens = normalizedTarget.split(' ');
    return queryTokens.some(token => targetTokens.some(word => isFuzzyTokenMatch(token, word)));
}

function getFilteredAdminMembers(duplicates) {
    const nameFilter = state.memberSearchName.trim();
    const donorIdFilter = getDonorIdNumber(nameFilter);
    const phoneFilter = state.memberSearchPhone.replace(/\D/g, '');
    const bloodFilter = state.memberSearchBlood.trim().toUpperCase();
    const roleFilter = state.memberSearchRole || '';
    const filtered = state.donorsList.filter(member => {
        if (state.memberDuplicatesOnly && !duplicates.has(member.id)) return false;
        const memberName = getTextValue(member.fullName || member.name, '');
        const memberPhone = getTextValue(member.phone || member.contact, '').replace(/\D/g, '');
        const memberBloodGroup = getTextValue(member.bloodGroup, '').toUpperCase();
        const memberRole = member.role || 'member';
        const matchesNameOrId = donorIdFilter === null
            ? !nameFilter || isFuzzyNameMatch(nameFilter, memberName)
            : getDonorIdNumber(member.donorId || member.rawDonorId) === donorIdFilter;
        const matchesPhone = !phoneFilter || memberPhone.includes(phoneFilter);
        const matchesBlood = !bloodFilter || memberBloodGroup === bloodFilter;
        const matchesRole = !roleFilter || memberRole === roleFilter ||
            (roleFilter === 'admin' && adminRosterIds.has(member.id));
        return matchesNameOrId && matchesPhone && matchesBlood && matchesRole;
    });
    return [...filtered].sort((a, b) => {
        const aId = getDonorIdNumber(a.donorId ?? a.rawDonorId) || 0;
        const bId = getDonorIdNumber(b.donorId ?? b.rawDonorId) || 0;
        if (aId !== bId) return bId - aId;
        const aName = getTextValue(a.fullName || a.name, '');
        const bName = getTextValue(b.fullName || b.name, '');
        return aName.localeCompare(bName);
    });
}

function updateAdminMemberSearchStatus() {
    const statusEl = document.getElementById('admin-member-search-status');
    if (!statusEl) return;
    const nameFilter = state.memberSearchName.trim();
    const phoneFilter = state.memberSearchPhone.trim();
    const bloodFilter = state.memberSearchBlood.trim();
    const roleFilter = state.memberSearchRole;
    const parts = [];
    if (roleFilter) parts.push(`Role: ${roleFilter.charAt(0).toUpperCase() + roleFilter.slice(1)}`);
    if (nameFilter) {
        const donorId = getDonorIdNumber(nameFilter);
        parts.push(donorId === null ? `Name matches "${nameFilter}"` : `Donor ID: ${normalizeDonorId(donorId) || donorId}`);
    }
    if (phoneFilter) parts.push(`Number matches "${phoneFilter}"`);
    if (bloodFilter) parts.push(`Blood group: ${bloodFilter}`);
    statusEl.hidden = adminListStatus.members !== 'ready' || !parts.length;
    statusEl.textContent = statusEl.hidden ? '' : parts.join(' • ');
    statusEl.classList.toggle('is-filtered', !statusEl.hidden);
}

let memberPage = 1;
let memberFilterKey = '';
const MEMBER_PAGE_SIZE = 20;

export function renderAdminMembersList(deleteMemberFn, promoteMemberFn, demoteMemberFn, toggleMemberStatusFn) {
    const membersListDiv = document.getElementById('admin-members-list');
    if (!membersListDiv || state.currentUserRole !== 'admin') return;
    const adminOnly = state.memberSearchRole === 'admin';
    document.getElementById('admin-roster-toggle')?.setAttribute('aria-pressed', String(adminOnly));
    const rosterFeedback = document.getElementById('admin-roster-feedback');
    if (rosterFeedback) rosterFeedback.hidden = !adminOnly;
    updateAdminMemberSearchStatus();
    const toggle = document.getElementById('admin-duplicate-toggle');
    if (!canRenderAdminList(membersListDiv, 'members')) {
        if (toggle) toggle.disabled = true;
        return;
    }
    const duplicates = findDuplicateDonors(state.donorsList);
    if (toggle) {
        toggle.disabled = false;
        toggle.setAttribute('aria-pressed', String(state.memberDuplicatesOnly));
        toggle.querySelector('output').textContent = duplicates.size;
    }
    if (!state.donorsList.length) {
        const emptyMessage = adminOnly
            ? 'No registered administrator profiles to show.'
            : "No member records found yet. Once donors register, they'll appear here automatically.";
        membersListDiv.innerHTML = `<div class="rounded-lg border border-dashed border-red-200 bg-red-50/40 p-6 text-center text-sm text-red-600">${emptyMessage}</div>`;
        return;
    }
    const filteredMembers = getFilteredAdminMembers(duplicates);
    if (!filteredMembers.length) {
        const emptyMessage = state.memberDuplicatesOnly ? t('duplicateEmpty')
            : adminOnly && !state.memberSearchName && !state.memberSearchPhone && !state.memberSearchBlood
            ? 'No registered administrator profiles to show.'
            : 'No members match your search. Check the name, donor ID, phone number, or blood group, or reset the search to view all members.';
        membersListDiv.innerHTML = `<div class="rounded-lg border border-dashed border-red-200 bg-red-50/40 p-6 text-center text-sm text-red-600">${emptyMessage}</div>`;
        return;
    }
    const latestDonationByDonor = new Map();
    for (const donation of state.recentDonationsList) {
        const donorId = normalizeDonorId(donation?.donorId);
        const date = parseDonationDate(donation?.date || donation?.donationDate);
        if (!donorId || !date) continue;
        const latest = latestDonationByDonor.get(donorId);
        if (!latest || date > latest) latestDonationByDonor.set(donorId, date);
    }
    const count = filteredMembers.length;
    const filterKey = JSON.stringify([state.memberSearchName, state.memberSearchPhone, state.memberSearchBlood, state.memberSearchRole, state.memberDuplicatesOnly]);
    if (filterKey !== memberFilterKey) { memberPage = 1; memberFilterKey = filterKey; }
    const pages = Math.max(1, Math.ceil(count / MEMBER_PAGE_SIZE));
    memberPage = Math.min(memberPage, pages);
    const offset = (memberPage - 1) * MEMBER_PAGE_SIZE;
    membersListDiv.innerHTML = filteredMembers.slice(offset, offset + MEMBER_PAGE_SIZE)
        .map((member, index) => renderDonorCardAdmin(member, latestDonationByDonor, count - offset - index, duplicates.get(member.id))).join('') + (pages > 1 ? `<nav class="record-pagination" aria-label="Members pagination"><button type="button" data-page="${memberPage - 1}" ${memberPage === 1 ? 'disabled' : ''}>Previous</button><span>Page ${memberPage} of ${pages}</span><button type="button" data-page="${memberPage + 1}" ${memberPage === pages ? 'disabled' : ''}>Next</button></nav>` : '');
    membersListDiv.querySelectorAll('.record-pagination button').forEach(button => button.addEventListener('click', () => {
        memberPage = Number(button.dataset.page);
        renderAdminMembersList(deleteMemberFn, promoteMemberFn, demoteMemberFn, toggleMemberStatusFn);
        membersListDiv.scrollIntoView({ block: 'start', behavior: 'instant' });
        membersListDiv.querySelector('.record-pagination button:not(:disabled)')?.focus({ preventScroll: true });
    }));
    membersListDiv.querySelectorAll('.edit-member-btn').forEach(button => {
        button.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            const memberId = ev.currentTarget.dataset.memberId;
            const memberData = state.donorsList.find(d => d.id === memberId);
            if (memberData) {
                document.getElementById('admin-member-id').value = memberData.id;
                document.getElementById('admin-member-fullname').value = memberData.fullName || memberData.name || '';
                document.getElementById('admin-member-email').value = memberData.email || '';
                document.getElementById('admin-member-phone').value = formatPhoneForDisplay(memberData.phone || '');
                document.getElementById('admin-member-bloodGroup').value = memberData.bloodGroup || '';
                document.getElementById('admin-member-gender').value = memberData.gender || 'Other';
                document.getElementById('admin-member-location').value = getMemberLocation(memberData);
                document.getElementById('admin-member-department').value = getMemberDepartment(memberData);
                document.getElementById('admin-member-batch').value = getMemberBatch(memberData);
                document.getElementById('admin-member-lastDonateDate').value = getMemberLastDonationDate(memberData);
                const hidePhoneField = document.getElementById('admin-member-hide-phone');
                if (hidePhoneField) hidePhoneField.checked = memberData.isPhoneHidden || false;
                const commentField = document.getElementById('admin-member-comment');
                if (commentField) commentField.value = memberData.publicComment || '';
                focusEditForm(document.getElementById('admin-member-form'));
            }
        });
    });
    membersListDiv.querySelectorAll('.delete-member-btn').forEach(button => {
        button.addEventListener('click', (ev) => {
            const memberId = ev.target.closest('[data-member-id]')?.dataset.memberId || ev.target.dataset.memberId;
            const memberData = state.donorsList.find(d => d.id === memberId);
            if (memberId && memberData && deleteMemberFn) deleteMemberFn(memberId);
        });
    });
    membersListDiv.querySelectorAll('.promote-member-btn').forEach(button => {
        button.addEventListener('click', (ev) => {
            const memberId = ev.target.closest('[data-member-id]')?.dataset.memberId || ev.target.dataset.memberId;
            const memberData = state.donorsList.find(d => d.id === memberId);
            if (memberId && memberData && promoteMemberFn) promoteMemberFn(memberId, memberData);
        });
    });
    membersListDiv.querySelectorAll('.demote-member-btn').forEach(button => {
        button.addEventListener('click', (ev) => {
            const memberId = ev.target.closest('[data-member-id]')?.dataset.memberId || ev.target.dataset.memberId;
            const memberData = state.donorsList.find(d => d.id === memberId);
            if (memberId && memberData && demoteMemberFn) demoteMemberFn(memberId, memberData);
        });
    });
    membersListDiv.querySelectorAll('.deactivate-member-btn, .activate-member-btn').forEach(button => {
        button.addEventListener('click', (ev) => {
            const memberId = ev.target.closest('[data-member-id]')?.dataset.memberId || ev.target.dataset.memberId;
            const memberData = state.donorsList.find(d => d.id === memberId);
            if (memberId && memberData && toggleMemberStatusFn) toggleMemberStatusFn(memberId, memberData);
        });
    });
}

export function applyAdminMemberSearchFilters(deleteMemberFn, promoteMemberFn, demoteMemberFn, toggleMemberStatusFn) {
    const nameInput = document.getElementById('admin-member-search-name');
    const phoneInput = document.getElementById('admin-member-search-phone');
    const bloodSelect = document.getElementById('admin-member-search-blood');
    state.memberSearchName = (nameInput?.value || '').trim();
    state.memberSearchPhone = (phoneInput?.value || '').trim();
    state.memberSearchBlood = (bloodSelect?.value || '').trim();
    renderAdminMembersList(deleteMemberFn, promoteMemberFn, demoteMemberFn, toggleMemberStatusFn);
}

export function resetAdminMemberSearchFilters(deleteMemberFn, promoteMemberFn, demoteMemberFn, toggleMemberStatusFn) {
    state.memberSearchName = '';
    state.memberSearchPhone = '';
    state.memberSearchBlood = '';
    state.memberSearchRole = '';
    state.memberDuplicatesOnly = false;
    const nameInput = document.getElementById('admin-member-search-name');
    const phoneInput = document.getElementById('admin-member-search-phone');
    const bloodSelect = document.getElementById('admin-member-search-blood');
    if (nameInput) nameInput.value = '';
    if (phoneInput) phoneInput.value = '';
    if (bloodSelect) bloodSelect.value = '';
    renderAdminMembersList(deleteMemberFn, promoteMemberFn, demoteMemberFn, toggleMemberStatusFn);
}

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

export function clearAdminRecentDonorForm() {
    const form = document.getElementById('admin-recent-donor-form');
    if (!form) return;
    form.reset();
    setRecentDonationEditMode(form, '');
}

export function clearAdminMemberForm() {
    const form = document.getElementById('admin-member-form');
    if (form) { form.reset(); document.getElementById('admin-member-id').value = ''; }
    const emailField = document.getElementById('admin-member-email');
    if (emailField) emailField.value = '';
}

export function initAdminTabs(onTabChange) {
    const adminPanel = document.getElementById('admin-panel');
    if (!adminPanel) return;
    const tabs = adminPanel.querySelectorAll('.admin-tab');
    const panels = Array.from(adminPanel.querySelectorAll('[data-panel]'));
    const dashboardLink = adminPanel.querySelector('.admin-sidebar-link--dashboard');
    const standaloneSection = document.body.dataset.adminSection;
    const isDashboard = document.body.classList.contains('admin-dashboard-page');
    const selectSection = (section, { navigate = true } = {}) => {
        const targetPanel = panels.find(panel => panel.dataset.panel === section);
        const showAdminOnly = section === 'members' && state.memberSearchRole === 'admin';
        if (navigate) {
            const prefix = window.location.pathname.includes('/pages/') ? '' : 'pages/';
            const destination = section === 'requests'
                ? `${prefix}admin.html?section=requests`
                : `${prefix}admin-${section}.html${showAdminOnly ? '?role=admin' : ''}`;
            window.location.assign(destination);
            return;
        }
        if (!targetPanel) {
            return;
        }
        if (isDashboard) {
            document.body.classList.toggle('admin-section-view', Boolean(section));
            dashboardLink?.classList.toggle('active', !section);
            if (section) dashboardLink?.removeAttribute('aria-current');
            else dashboardLink?.setAttribute('aria-current', 'page');
        }
        tabs.forEach(tab => {
            const active = tab.dataset.tab === section;
            tab.classList.toggle('active', active);
            tab.setAttribute('aria-pressed', String(active));
        });
        panels.forEach(panel => panel.classList.toggle('hidden', panel !== targetPanel));
        onTabChange?.();
    };
    tabs.forEach(tab => {
        tab.addEventListener('click', () => selectSection(tab.dataset.tab));
    });
    if (isDashboard) {
        document.querySelector('.site-navbar')?.addEventListener('click', event => {
            if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            const link = event.target.closest('.admin-mobile-sections a');
            const section = link?.pathname.match(/\/admin-([a-z]+)\.html$/)?.[1];
            if (!section || !panels.some(panel => panel.dataset.panel === section)) return;
            event.preventDefault();
            selectSection(section);
        });
    }
    const requestedSection = standaloneSection || new URLSearchParams(window.location.search).get('section');
    if (requestedSection) selectSection(requestedSection, { navigate: false });
    return selectSection;
}
