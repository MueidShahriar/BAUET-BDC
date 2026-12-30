import { getTextValue, escapeHtml, formatPhoneForDisplay, formatDateDisplay, parseDonationDate, normalizeDonorId, getInitials, computeDonorReputation, getDonorEligibilityStatus, getDefaultAvatarImageMarkup, getDonorIdNumber } from '../../shared/utils.js?v=1';
import { t } from '../../core/i18n/language-ui.js?v=10';
import { earnedBadgeIcons } from '../donors/achievement-badges.js';
import state from '../../core/state.js';
import { adminListStatus, canRenderAdminList, focusEditForm } from './admin.js?v=30';
import { isAdministratorProfile, isSuperAdminProfile, canManageMember } from './roles.js';
import { adminVerificationBadge } from './admin-verification.js?v=1';
import { isFuzzyNameMatch } from './member-search.js';
import { findDuplicateDonors } from '../donors/duplicate-donors.mjs?v=1';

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
    const isAdminMember = isAdministratorProfile(d);
    const isSuper = isSuperAdminProfile(d);
    const isActive = d.isActive !== false;
    const roleBadge = isAdminMember
        ? `<span class="admin-member-badge admin-member-badge--admin"><i class="fa-solid ${isSuper ? 'fa-crown' : 'fa-shield-halved'}"></i> ${isSuper ? 'Super Admin' : 'Admin'}</span>`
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
                        <h4 class="admin-member-card__name">${escapeHtml(donorName)}${isAdminMember ? adminVerificationBadge() : `<span class="profile-earned-badges">${earnedBadgeIcons(reputation.donationCount)}</span>`}</h4>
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
            ${canManageMember(d) ? `<div class="admin-member-card__actions">
                ${roleActionButton}
                <button type="button" data-member-id="${escapeHtml(d.id)}" class="edit-member-btn admin-action-btn admin-action-btn--edit" title="Edit" aria-label="Edit ${escapeHtml(donorName)}">
                    <i class="fa-solid fa-pen-to-square" data-member-id="${escapeHtml(d.id)}"></i><span>Edit</span>
                </button>
                ${isAdminMember ? '' : `<button data-member-id="${escapeHtml(d.id)}" class="delete-member-btn admin-action-btn admin-action-btn--delete" title="Delete">
                    <i class="fa-solid fa-trash-can" data-member-id="${escapeHtml(d.id)}"></i><span>Delete</span>
                </button>`}
                ${statusActionButton}
            </div>` : ''}
        </div>
    `;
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
        const memberRole = isAdministratorProfile(member) ? 'admin' : 'member';
        const matchesNameOrId = donorIdFilter === null
            ? !nameFilter || isFuzzyNameMatch(nameFilter, memberName)
            : getDonorIdNumber(member.donorId || member.rawDonorId) === donorIdFilter;
        const matchesPhone = !phoneFilter || memberPhone.includes(phoneFilter);
        const matchesBlood = !bloodFilter || memberBloodGroup === bloodFilter;
        const matchesRole = !roleFilter || memberRole === roleFilter;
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
            if (canManageMember(memberData)) {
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

export function clearAdminMemberForm() {
    const form = document.getElementById('admin-member-form');
    if (form) { form.reset(); document.getElementById('admin-member-id').value = ''; }
    const emailField = document.getElementById('admin-member-email');
    if (emailField) emailField.value = '';
}
