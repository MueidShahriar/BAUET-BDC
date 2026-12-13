import {
    ref, onValue, update, push, get
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

import state from './state.js';
import { escapeHtml } from './utils.js?v=1';
import { showModalMessage, attachConfirmHandler, closeModal } from './modals.js';
import { showAdminSuccessToast } from './admin-toast.js?v=1';
import {
    COMMITTEE_ROOT, COMMITTEE_GROUPS, COMMITTEE_STAT_FIELDS, COMMITTEE_STAT_MAX, getGroup,
    buildCommitteeTree, getInitials, createPhotoLoader, buildOfficialSeedUpdate,
    countCommitteeStats, readStatOverride, buildOfficialCommitteeData
} from './committee-data.js?v=4';
import {
    fetchCommitteeFromServer, saveCommitteeOnServer, committeePhotoUrl, isPermissionError
} from './committee-api.js?v=2';

// Photos are stored as data URLs; anything the admin picks is shrunk to fit this.
const PHOTO_TARGET_BYTES = 95 * 1024;
const PHOTO_START_SIZE = 512;
const PHOTO_MIN_SIZE = 160;
const KNOWN_DEPARTMENTS = ['CSE', 'EEE', 'ICE', 'ME', 'CE', 'BBA', 'LLB', 'ELL', 'PHY', 'MATH', 'CHEM'];

let database;
let loadPhoto;
const data = { meta: undefined, positions: undefined, members: undefined };
let seedAttempted = false;
// True when the live Firebase rules refuse the committee: reads and saves then go
// through the site's server (committee-service.js), which uses Firebase Admin.
let viaServer = false;
let serverSwitch = null;
// True when neither Firebase nor the server can be reached: the official list is
// shown, but nothing can be saved.
let blocked = false;
const els = {};
const memberForm = { editingId: '', pendingPhoto: null, removePhoto: false, busy: false };
const memberFilters = { search: '', positionId: '' };
// Positions the admin opened in the member list; kept across live re-renders.
const openDropdowns = new Set();
const ORPHAN_DROPDOWN = '__no-position';

/* ---------- helpers ---------- */

const isAdmin = () => Boolean(state.currentUser) && state.currentUserRole === 'admin';

const BLOCKED_MESSAGE = 'The committee cannot be saved right now: Firebase refused the change and the site server could not be reached. Check your connection (or start the server with npm start when testing locally) and refresh this page.';

function requireAdmin() {
    if (blocked) {
        showModalMessage('success-modal', BLOCKED_MESSAGE, 'Saving Is Blocked');
        return false;
    }
    if (isAdmin()) return true;
    showModalMessage('success-modal', 'You do not have permission to perform this action.', 'Permission Denied');
    return false;
}

function reportError(action, error) {
    console.error(`Committee: failed to ${action}:`, error);
    const hint = isPermissionError(error) || error?.status === 403
        ? ' Only admins can change the committee. Sign out and in again, then retry.'
        : '';
    showModalMessage('success-modal', `Failed to ${action}: ${error?.message || error}.${hint}`, 'Error');
}

/** Saves straight to Firebase; if the rules refuse, saves through the site's server. */
async function write(updates) {
    if (!viaServer) {
        try {
            return await update(ref(database, COMMITTEE_ROOT), updates);
        } catch (error) {
            if (!isPermissionError(error)) throw error;
            await switchToServer(error);
        }
    }
    await saveCommitteeOnServer(updates, state.currentUser);
    await refreshFromServer();
}

async function refreshFromServer() {
    const committee = await fetchCommitteeFromServer();
    blocked = false;
    if (els.blockedBanner) els.blockedBanner.hidden = true;
    data.meta = committee.meta ?? null;
    data.positions = committee.positions || {};
    data.members = committee.members || {};
    renderMetaForm();
    renderAll();
    maybeSaveOfficialList();
}

/** The live rules refused the browser: from now on use the site's server. */
function switchToServer(reason) {
    if (!serverSwitch) {
        console.warn('Committee: Firebase refused direct access, using the site server instead.', reason?.message || reason);
        viaServer = true;
        loadPhoto = (memberId, version) => Promise.resolve(committeePhotoUrl(memberId, version));
        serverSwitch = refreshFromServer().catch(useOfficialListWhileBlocked);
        // Pick up changes made by other admins when coming back to this tab.
        window.addEventListener('focus', () => {
            if (!memberForm.busy) refreshFromServer().catch(error => console.warn('Committee: refresh failed:', error));
        });
    }
    return serverSwitch;
}

function newKey(path) {
    return push(ref(database, `${COMMITTEE_ROOT}/${path}`)).key;
}

function tree() {
    return buildCommitteeTree(data.positions, data.members);
}

function formatBytes(bytes) {
    return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function cleanText(value, max) {
    return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Renumbers a list after moving one item, and returns only the changed orders. */
function reorderUpdates(list, index, direction, pathPrefix) {
    const target = index + direction;
    if (target < 0 || target >= list.length) return null;
    const next = [...list];
    [next[index], next[target]] = [next[target], next[index]];
    const updates = {};
    next.forEach((item, position) => {
        const order = (position + 1) * 10;
        if (Number(item.order) !== order) updates[`${pathPrefix}/${item.id}/order`] = order;
    });
    return updates;
}

/* ---------- photo compression ---------- */

async function decodeImage(file) {
    if ('createImageBitmap' in window) {
        try {
            return await createImageBitmap(file, { imageOrientation: 'from-image' });
        } catch {
            // Fall back to <img> decoding below.
        }
    }
    const url = URL.createObjectURL(file);
    try {
        const img = new Image();
        img.decoding = 'async';
        img.src = url;
        await img.decode();
        return img;
    } finally {
        URL.revokeObjectURL(url);
    }
}

function canvasToBlob(canvas, quality) {
    return new Promise((resolve, reject) => {
        canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Image encoding failed'))), 'image/jpeg', quality);
    });
}

function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });
}

/**
 * Crops to a square (biased toward the top, where faces usually are) and
 * re-encodes as JPEG until the result is under PHOTO_TARGET_BYTES.
 */
export async function compressCommitteePhoto(file) {
    const image = await decodeImage(file);
    const width = image.width || image.naturalWidth;
    const height = image.height || image.naturalHeight;
    if (!width || !height) throw new Error('This image could not be read');
    const side = Math.min(width, height);
    const sx = (width - side) / 2;
    const sy = height > width ? (height - side) * 0.3 : (height - side) / 2;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    let size = Math.min(PHOTO_START_SIZE, side);
    let quality = 0.86;
    let best = null;

    for (let attempt = 0; attempt < 16; attempt += 1) {
        canvas.width = size;
        canvas.height = size;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(image, sx, sy, side, side, 0, 0, size, size);
        const blob = await canvasToBlob(canvas, quality);
        best = blob;
        if (blob.size <= PHOTO_TARGET_BYTES) break;
        if (quality > 0.58) {
            quality = Math.max(0.58, quality - 0.08);
        } else if (size > PHOTO_MIN_SIZE) {
            size = Math.max(PHOTO_MIN_SIZE, Math.round(size * 0.82));
            quality = 0.8;
        } else {
            quality = Math.max(0.35, quality - 0.08);
        }
    }
    image.close?.();
    if (!best || best.size > PHOTO_TARGET_BYTES) throw new Error('The photo could not be compressed under 100 KB');
    return { dataUrl: await blobToDataUrl(best), bytes: best.size, size: canvas.width };
}

/* ---------- avatars ---------- */

function avatarMarkup(member, extraClass = '') {
    const photoAttrs = member.hasPhoto
        ? ` data-photo-id="${escapeHtml(member.id)}" data-photo-version="${Number(member.photoVersion) || 0}"`
        : '';
    return `<span class="committee-admin-avatar ${extraClass}"${photoAttrs}><span aria-hidden="true">${escapeHtml(getInitials(member.name))}</span></span>`;
}

function hydrateAvatars(scope) {
    scope.querySelectorAll('[data-photo-id]').forEach(slot => {
        const dropdown = slot.closest('details');
        if (dropdown && !dropdown.open) return;
        loadPhoto(slot.dataset.photoId, Number(slot.dataset.photoVersion) || 0).then(src => {
            if (!src || !slot.isConnected || slot.querySelector('img')) return;
            const img = new Image();
            img.alt = '';
            img.onerror = () => img.remove();
            img.src = src;
            slot.append(img);
        });
    });
}

/* ---------- official list + meta ---------- */

/**
 * The first time an admin opens this page, save the official committee list
 * (from the notice) to the database so every entry can be edited right away.
 */
function maybeSaveOfficialList() {
    if (seedAttempted || blocked || !isAdmin()) return;
    if (data.meta === undefined || data.positions === undefined || data.members === undefined) return;
    if (data.meta?.initialized || Object.keys(data.positions).length || Object.keys(data.members).length) return;
    seedAttempted = true;

    const updates = {};
    Object.entries(buildOfficialSeedUpdate()).forEach(([path, value]) => {
        if (path !== 'meta') {
            updates[path] = value;
            return;
        }
        // Keep any details an admin already saved; fill in only what's missing.
        Object.entries(value).forEach(([key, metaValue]) => {
            if (key === 'initialized' || !data.meta?.[key]) updates[`meta/${key}`] = metaValue;
        });
    });
    write(updates)
        .then(() => showAdminSuccessToast('The committee list from the official notice is ready to edit.'))
        .catch(error => reportError('save the official committee list', error));
}

function buildStatFields() {
    if (!els.statsFields) return;
    els.statsFields.innerHTML = COMMITTEE_STAT_FIELDS.map(({ key, label, icon }) => `
        <div class="admin-event-field">
            <label for="committee-stat-${key}"><span>${label}</span></label>
            <div class="committee-admin-input">
                <i class="fa-solid ${icon}" aria-hidden="true"></i>
                <input id="committee-stat-${key}" name="stat-${key}" type="number" inputmode="numeric" min="0" max="${COMMITTEE_STAT_MAX}" step="1" placeholder="Auto" />
            </div>
        </div>`).join('');
}

/** Shows what each empty stat box will count to, so the admin knows what "Auto" means. */
function renderStatPlaceholders() {
    if (!els.metaForm || data.positions === undefined || data.members === undefined) return;
    const counted = countCommitteeStats(tree());
    COMMITTEE_STAT_FIELDS.forEach(({ key }) => {
        const input = els.metaForm.elements[`stat-${key}`];
        if (input) input.placeholder = `Auto: ${counted[key]}`;
    });
}

function renderMetaForm() {
    if (!els.metaForm || els.metaForm.contains(document.activeElement)) return;
    const meta = data.meta || {};
    els.metaForm.elements.session.value = meta.session || '';
    els.metaForm.elements.effectiveDate.value = meta.effectiveDate || '';
    els.metaForm.elements.reference.value = meta.reference || '';
    COMMITTEE_STAT_FIELDS.forEach(({ key }) => {
        const input = els.metaForm.elements[`stat-${key}`];
        if (input) input.value = readStatOverride(meta.stats?.[key]) ?? '';
    });
}

function saveMeta(event) {
    event.preventDefault();
    if (!requireAdmin()) return;
    const form = els.metaForm.elements;
    const meta = {
        session: cleanText(form.session.value, 60),
        effectiveDate: /^\d{4}-\d{2}-\d{2}$/.test(form.effectiveDate.value) ? form.effectiveDate.value : '',
        reference: cleanText(form.reference.value, 60)
    };
    // Write field by field so the "initialized" marker is kept.
    const updates = {};
    Object.entries(meta).forEach(([key, value]) => { updates[`meta/${key}`] = value || null; });
    for (const { key, label } of COMMITTEE_STAT_FIELDS) {
        const raw = form[`stat-${key}`]?.value.trim() ?? '';
        const value = readStatOverride(raw);
        if (raw && value === null) {
            showModalMessage('success-modal', `${label} must be a whole number from 0 to ${COMMITTEE_STAT_MAX}, or empty to count it automatically.`, 'Check the Numbers');
            return;
        }
        updates[`meta/stats/${key}`] = value;
    }
    // Departments is no longer shown; drop any number saved for it earlier.
    updates['meta/stats/departments'] = null;
    write(updates)
        .then(() => showAdminSuccessToast('Committee details saved.'))
        .catch(error => reportError('save committee details', error));
}

/* ---------- positions ---------- */

const normalizeTitle = title => cleanText(title, 80).toLowerCase();

/** The existing position with this title (any capitalisation), if there is one. */
function findPositionByTitle(title) {
    const wanted = normalizeTitle(title);
    if (!wanted) return null;
    const match = Object.entries(data.positions || {}).find(([, position]) => normalizeTitle(position.title) === wanted);
    return match ? { id: match[0], ...match[1] } : null;
}

/** What the admin typed or picked; while the box is focused, the previous value is kept aside. */
function typedPositionTitle() {
    return cleanText(els.memberPosition.value || els.memberPosition.dataset.previous || '', 80);
}

/** Shows the "new position" hint (with a section picker) when the typed title doesn't exist yet. */
function updateNewPositionHint() {
    if (!els.newPositionRow) return;
    const title = cleanText(els.memberPosition.value, 80);
    els.newPositionRow.hidden = !title || Boolean(findPositionByTitle(title));
}

function renderPositionOptions() {
    if (!els.memberPosition) return;
    const { groups } = tree();
    // The label shows which section a position belongs to.
    els.positionOptions.innerHTML = groups.flatMap(group => group.positions.map(position =>
        `<option value="${escapeHtml(position.title)}">${escapeHtml(group.label)}</option>`)).join('');
    updateNewPositionHint();

    const filterValue = memberFilters.positionId;
    els.memberFilterPosition.innerHTML = '<option value="">All positions</option>' + groups
        .flatMap(group => group.positions)
        .map(position => `<option value="${escapeHtml(position.id)}">${escapeHtml(position.title)}</option>`).join('');
    els.memberFilterPosition.value = filterValue && data.positions?.[filterValue] ? filterValue : '';
    memberFilters.positionId = els.memberFilterPosition.value;
}

function renderPositions() {
    if (!els.positionList || data.positions === undefined || data.members === undefined) return;
    const { groups, positions } = tree();
    els.positionCount.textContent = String(positions.length);
    if (!positions.length) {
        els.positionList.innerHTML = '<p class="committee-admin-empty">No positions yet. Add one above.</p>';
        return;
    }
    els.positionList.innerHTML = groups.map(group => {
        if (!group.positions.length) return '';
        const rows = group.positions.map((position, index) => {
            const count = position.members.length;
            const title = escapeHtml(position.title);
            const id = escapeHtml(position.id);
            return `
                <li class="committee-admin-row committee-admin-member committee-admin-position${els.positionForm.elements.id.value === position.id ? ' is-editing' : ''}">
                    <div class="committee-admin-member__main">
                        <span class="committee-admin-position__icon${position.featured ? ' is-featured' : ''}" aria-hidden="true"><i class="fa-solid ${position.featured ? 'fa-star' : 'fa-id-badge'}"></i></span>
                        <div class="committee-admin-member__info">
                            <span class="committee-admin-member__name">${title}</span>
                            <span class="committee-admin-member__tags">
                                <span class="committee-admin-tag${count ? '' : ' committee-admin-tag--muted'}"><i class="fa-solid fa-users" aria-hidden="true"></i>${count} ${count === 1 ? 'member' : 'members'}</span>
                                ${position.featured ? '<span class="committee-admin-tag committee-admin-tag--featured"><i class="fa-solid fa-star" aria-hidden="true"></i>Featured</span>' : ''}
                            </span>
                        </div>
                    </div>
                    <div class="committee-admin-member__toolbar">
                        <div class="committee-admin-member__order" role="group" aria-label="Order">
                            <button type="button" class="committee-admin-member__move" data-position-move="-1" data-id="${id}" ${index === 0 ? 'disabled' : ''} title="Move up" aria-label="Move ${title} up"><i class="fa-solid fa-arrow-up" aria-hidden="true"></i></button>
                            <button type="button" class="committee-admin-member__move" data-position-move="1" data-id="${id}" ${index === group.positions.length - 1 ? 'disabled' : ''} title="Move down" aria-label="Move ${title} down"><i class="fa-solid fa-arrow-down" aria-hidden="true"></i></button>
                        </div>
                        <div class="committee-admin-member__actions">
                            <button type="button" class="committee-admin-member__btn committee-admin-member__btn--add" data-position-add-member="${id}" title="Add a member to ${title}" aria-label="Add a member to ${title}"><i class="fa-solid fa-user-plus" aria-hidden="true"></i><span>Add member</span></button>
                            <button type="button" class="committee-admin-member__btn committee-admin-member__btn--edit" data-position-edit="${id}" title="Edit" aria-label="Edit ${title}"><i class="fa-solid fa-pen" aria-hidden="true"></i><span>Edit</span></button>
                            <button type="button" class="committee-admin-member__btn committee-admin-member__btn--delete" data-position-delete="${id}" title="Delete" aria-label="Delete ${title}"><i class="fa-solid fa-trash-can" aria-hidden="true"></i><span>Delete</span></button>
                        </div>
                    </div>
                </li>`;
        }).join('');
        return `
            <section class="committee-admin-panel" aria-label="${escapeHtml(group.label)}">
                <h3 class="committee-admin-panel__title"><i class="fa-solid ${group.icon}" aria-hidden="true"></i> ${escapeHtml(group.label)} <span class="committee-admin-chip">${group.positions.length}</span></h3>
                <ol class="committee-admin-rows" role="list">${rows}</ol>
            </section>`;
    }).join('');
}

/** The "at a glance" numbers above the forms. */
function renderSummary() {
    if (!els.summaryMembers || data.positions === undefined || data.members === undefined) return;
    const committee = tree();
    const members = committee.members.length;
    const withPhoto = committee.members.filter(member => member.hasPhoto).length;
    els.summaryMembers.textContent = String(members);
    els.summaryPositions.textContent = String(committee.positions.length);
    els.summaryPhotos.textContent = `${withPhoto} / ${members}`;
    els.summaryPhotoBar.style.width = `${members ? Math.round((withPhoto / members) * 100) : 0}%`;
}

function resetPositionForm() {
    els.positionForm.reset();
    els.positionForm.elements.id.value = '';
    els.positionSubmitLabel.textContent = 'Add Position';
    els.positionCancel.hidden = true;
    renderPositions();
}

function editPosition(positionId) {
    const position = data.positions?.[positionId];
    if (!position) return;
    const form = els.positionForm.elements;
    form.id.value = positionId;
    form.title.value = position.title || '';
    form.group.value = getGroup(position.group).id;
    form.featured.checked = Boolean(position.featured);
    els.positionSubmitLabel.textContent = 'Save Position';
    els.positionCancel.hidden = false;
    renderPositions();
    form.title.focus();
    els.positionForm.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function savePosition(event) {
    event.preventDefault();
    if (!requireAdmin()) return;
    const form = els.positionForm.elements;
    const title = cleanText(form.title.value, 80);
    if (!title) {
        form.title.focus();
        return;
    }
    const group = getGroup(form.group.value).id;
    const id = form.id.value;
    const duplicate = tree().positions.some(position => position.id !== id && position.title.toLowerCase() === title.toLowerCase());
    if (duplicate) {
        showModalMessage('success-modal', `A position named “${title}” already exists.`, 'Duplicate Position');
        return;
    }
    const existing = id ? data.positions?.[id] : null;
    let order = Number(existing?.order) || 0;
    if (!existing || getGroup(existing.group).id !== group) {
        const sameGroup = tree().positions.filter(position => getGroup(position.group).id === group && position.id !== id);
        order = sameGroup.reduce((max, position) => Math.max(max, Number(position.order) || 0), 0) + 10;
    }
    const positionId = id || newKey('positions');
    write({ [`positions/${positionId}`]: { title, group, featured: form.featured.checked, order } })
        .then(() => {
            resetPositionForm();
            if (id) {
                showAdminSuccessToast('Position updated.');
                return;
            }
            // A position is only the role; the person (name, photo, details) is added as a member.
            showAdminSuccessToast(`Position “${title}” added. Now add the member’s name and photo below.`);
            addMemberTo(positionId, title);
        })
        .catch(error => reportError(id ? 'update the position' : 'add the position', error));
}

function deletePosition(positionId) {
    if (!requireAdmin()) return;
    const position = tree().groups.flatMap(group => group.positions).find(item => item.id === positionId);
    if (!position) return;
    if (position.members.length) {
        showModalMessage('success-modal',
            `“${position.title}” still has ${position.members.length} ${position.members.length === 1 ? 'member' : 'members'}. Move them to another position or remove them first.`,
            'Position In Use');
        return;
    }
    attachConfirmHandler(() => {
        const modal = document.getElementById('delete-confirm-modal');
        write({ [`positions/${positionId}`]: null })
            .then(() => {
                closeModal(modal);
                if (els.positionForm.elements.id.value === positionId) resetPositionForm();
                showAdminSuccessToast('Position deleted.');
            })
            .catch(error => {
                closeModal(modal);
                reportError('delete the position', error);
            });
    }, { title: 'Delete Position', message: `Delete the “${position.title}” position? This cannot be undone.`, confirmText: 'Delete' });
}

function movePosition(positionId, direction) {
    if (!requireAdmin()) return;
    const position = data.positions?.[positionId];
    if (!position) return;
    const siblings = tree().positions.filter(item => getGroup(item.group).id === getGroup(position.group).id);
    const updates = reorderUpdates(siblings, siblings.findIndex(item => item.id === positionId), direction, 'positions');
    if (updates && Object.keys(updates).length) write(updates).catch(error => reportError('reorder positions', error));
}

/* ---------- members ---------- */

function renderDepartmentList() {
    if (!els.departmentList) return;
    const departments = new Set(KNOWN_DEPARTMENTS);
    tree().members.forEach(member => member.department && departments.add(member.department));
    els.departmentList.innerHTML = [...departments].sort()
        .map(dept => `<option value="${escapeHtml(dept)}"></option>`).join('');
}

function memberMatches(member) {
    if (memberFilters.positionId && member.positionId !== memberFilters.positionId) return false;
    if (!memberFilters.search) return true;
    return `${member.name} ${member.department || ''} ${member.batch || ''} ${member.designation || ''}`
        .toLowerCase().includes(memberFilters.search);
}

function memberRow(member, siblings, index, positionTitle) {
    const name = escapeHtml(member.name);
    const id = escapeHtml(member.id);
    const canMove = !memberFilters.search && siblings.length > 1;
    const batch = member.batch ? (/batch/i.test(member.batch) ? member.batch : `${member.batch} batch`) : '';
    const tags = [
        positionTitle ? `<span class="committee-admin-tag committee-admin-tag--warning"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>${escapeHtml(positionTitle)}</span>` : '',
        member.department ? `<span class="committee-admin-tag"><i class="fa-solid fa-building-columns" aria-hidden="true"></i>${escapeHtml(member.department)}</span>` : '',
        batch ? `<span class="committee-admin-tag"><i class="fa-solid fa-graduation-cap" aria-hidden="true"></i>${escapeHtml(batch)}</span>` : '',
        member.hasPhoto ? '' : '<span class="committee-admin-tag committee-admin-tag--muted"><i class="fa-solid fa-camera" aria-hidden="true"></i>No photo</span>'
    ].join('');
    return `
        <li class="committee-admin-row committee-admin-member${memberForm.editingId === member.id ? ' is-editing' : ''}">
            <div class="committee-admin-member__main">
                <span class="committee-admin-member__avatar">
                    ${avatarMarkup(member)}
                    ${member.hasPhoto ? '' : '<span class="committee-admin-member__badge" title="No photo yet"><i class="fa-solid fa-camera" aria-hidden="true"></i></span>'}
                </span>
                <div class="committee-admin-member__info">
                    <span class="committee-admin-member__name">${name}</span>
                    ${member.designation ? `<span class="committee-admin-member__designation">${escapeHtml(member.designation)}</span>` : ''}
                    ${tags ? `<span class="committee-admin-member__tags">${tags}</span>` : ''}
                </div>
            </div>
            <div class="committee-admin-member__toolbar">
                ${canMove ? `<div class="committee-admin-member__order" role="group" aria-label="Order">
                    <button type="button" class="committee-admin-member__move" data-member-move="-1" data-id="${id}" ${index === 0 ? 'disabled' : ''} title="Move up" aria-label="Move ${name} up"><i class="fa-solid fa-arrow-up" aria-hidden="true"></i></button>
                    <button type="button" class="committee-admin-member__move" data-member-move="1" data-id="${id}" ${index === siblings.length - 1 ? 'disabled' : ''} title="Move down" aria-label="Move ${name} down"><i class="fa-solid fa-arrow-down" aria-hidden="true"></i></button>
                </div>` : ''}
                <div class="committee-admin-member__actions">
                    <button type="button" class="committee-admin-member__btn committee-admin-member__btn--edit" data-member-edit="${id}" title="Edit" aria-label="Edit ${name}"><i class="fa-solid fa-pen" aria-hidden="true"></i><span>Edit</span></button>
                    <button type="button" class="committee-admin-member__btn committee-admin-member__btn--delete" data-member-delete="${id}" title="Delete" aria-label="Remove ${name}"><i class="fa-solid fa-trash-can" aria-hidden="true"></i><span>Delete</span></button>
                </div>
            </div>
        </li>`;
}

function memberFiltersActive() {
    return Boolean(memberFilters.search || memberFilters.positionId);
}

function positionDropdown(id, title, members, visible, { open, featured = false, warning = false, rowTitle = '' }) {
    const addRow = warning ? '' : `
                <li class="committee-admin-add">
                    <button type="button" class="committee-admin-add__btn" data-member-add="${escapeHtml(id)}">
                        <i class="fa-solid fa-user-plus" aria-hidden="true"></i>
                        <span>Add a member to <strong>${escapeHtml(title)}</strong></span>
                    </button>
                </li>`;
    return `
        <details class="committee-admin-dropdown${warning ? ' committee-admin-dropdown--warning' : ''}" data-dropdown-id="${escapeHtml(id)}"${open ? ' open' : ''}>
            <summary class="committee-admin-dropdown__summary">
                <span class="committee-admin-dropdown__title">${warning ? '<i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> ' : ''}${escapeHtml(title)}</span>
                ${featured ? '<span class="committee-admin-chip committee-admin-chip--featured" title="Featured"><i class="fa-solid fa-star" aria-hidden="true"></i></span>' : ''}
                <span class="committee-admin-chip" aria-label="${members.length} ${members.length === 1 ? 'member' : 'members'}">${visible.length < members.length ? `${visible.length}/` : ''}${members.length}</span>
                <i class="fa-solid fa-chevron-down committee-admin-dropdown__chevron" aria-hidden="true"></i>
            </summary>
            <ol class="committee-admin-rows" role="list">
                ${visible.length
                    ? visible.map(member => memberRow(member, members, members.indexOf(member), rowTitle)).join('')
                    : '<li class="committee-admin-empty committee-admin-empty--inline">No members in this position yet.</li>'}
                ${addRow}
            </ol>
        </details>`;
}

function renderMembers() {
    if (!els.memberList || data.positions === undefined || data.members === undefined) return;
    const committee = tree();
    els.memberCount.textContent = String(committee.members.length);
    if (!committee.positions.length && !committee.members.length) {
        els.memberList.innerHTML = '<p class="committee-admin-empty">No members yet. Add a position first, then add members to it.</p>';
        updateDropdownToggle();
        return;
    }
    const filtering = memberFiltersActive();
    const editingPositionId = memberForm.editingId ? data.members?.[memberForm.editingId]?.positionId : '';
    const sections = committee.groups.map(group => {
        const dropdowns = group.positions.map(position => {
            const visible = position.members.filter(memberMatches);
            if (filtering && !visible.length) return '';
            const open = filtering || openDropdowns.has(position.id) || position.id === editingPositionId;
            return positionDropdown(position.id, position.title, position.members, visible, { open, featured: Boolean(position.featured) });
        }).filter(Boolean);
        if (!dropdowns.length) return '';
        const total = group.positions.reduce((sum, position) => sum + position.members.length, 0);
        return `
            <section class="committee-admin-panel" aria-label="${escapeHtml(group.label)}">
                <h3 class="committee-admin-panel__title"><i class="fa-solid ${group.icon}" aria-hidden="true"></i> ${escapeHtml(group.label)} <span class="committee-admin-chip">${total}</span></h3>
                <div class="committee-admin-dropdowns">${dropdowns.join('')}</div>
            </section>`;
    });
    const orphans = committee.unassigned.filter(member => !memberFilters.positionId && memberMatches(member));
    if (orphans.length) {
        const open = filtering || openDropdowns.has(ORPHAN_DROPDOWN) || orphans.some(member => member.id === memberForm.editingId);
        sections.push(`
            <section class="committee-admin-panel" aria-label="Without a position">
                <div class="committee-admin-dropdowns">${positionDropdown(ORPHAN_DROPDOWN, 'Without a position (hidden from the public page)', orphans, orphans, { open, warning: true, rowTitle: 'No position' })}</div>
            </section>`);
    }
    const markup = sections.join('');
    els.memberList.innerHTML = markup || '<p class="committee-admin-empty">No members match this filter.</p>';
    hydrateAvatars(els.memberList);
    updateDropdownToggle();
}

/** The "Expand all" button flips to "Collapse all" once every position is open. */
function updateDropdownToggle() {
    if (!els.dropdownToggle) return;
    const dropdowns = [...els.memberList.querySelectorAll('.committee-admin-dropdown')];
    const allOpen = dropdowns.length > 0 && dropdowns.every(item => item.open);
    els.dropdownToggle.hidden = !dropdowns.length;
    els.dropdownToggle.dataset.expand = allOpen ? 'false' : 'true';
    els.dropdownToggle.innerHTML = allOpen
        ? '<i class="fa-solid fa-angles-up" aria-hidden="true"></i><span>Collapse all</span>'
        : '<i class="fa-solid fa-angles-down" aria-hidden="true"></i><span>Expand all</span>';
}

function toggleAllDropdowns() {
    const expand = els.dropdownToggle.dataset.expand !== 'false';
    els.memberList.querySelectorAll('.committee-admin-dropdown').forEach(item => {
        item.open = expand;
        if (expand) openDropdowns.add(item.dataset.dropdownId);
        else openDropdowns.delete(item.dataset.dropdownId);
    });
    updateDropdownToggle();
}

function setPhotoPreview(src, note = '') {
    const preview = els.photoPreview;
    preview.querySelector('img')?.remove();
    preview.classList.toggle('has-photo', Boolean(src));
    if (src) {
        const img = new Image();
        img.alt = 'Selected photo';
        img.src = src;
        preview.append(img);
    }
    els.photoRemove.hidden = !src;
    els.photoNote.textContent = note || 'Tap the camera to add a photo. Any size works; it is compressed to under 100 KB.';
}

function updatePreviewInitials() {
    els.photoPreview.querySelector('span').textContent = getInitials(els.memberForm.elements.name.value) || '?';
}

function resetMemberForm() {
    els.memberForm.reset();
    delete els.memberPosition.dataset.previous;
    els.memberPosition.placeholder = 'Choose or type a position';
    if (els.newPositionRow) els.newPositionRow.hidden = true;
    memberForm.editingId = '';
    memberForm.pendingPhoto = null;
    memberForm.removePhoto = false;
    els.memberSubmitLabel.textContent = 'Add Member';
    els.memberCancel.hidden = true;
    els.memberFormTitle.textContent = 'Add a member';
    updatePreviewInitials();
    setPhotoPreview(null);
    renderMembers();
}

/** Opens an empty member form with this position already chosen. */
function addMemberTo(positionId, title = data.positions?.[positionId]?.title) {
    if (!title) return;
    resetMemberForm();
    els.memberPosition.value = title;
    updateNewPositionHint();
    els.memberFormTitle.textContent = `Add a member to ${title}`;
    openDropdowns.add(positionId);
    renderMembers();
    els.memberForm.scrollIntoView({ block: 'start', behavior: 'smooth' });
    els.memberForm.elements.name.focus({ preventScroll: true });
}

function editMember(memberId) {
    const member = data.members?.[memberId];
    if (!member) return;
    const form = els.memberForm.elements;
    memberForm.editingId = memberId;
    memberForm.pendingPhoto = null;
    memberForm.removePhoto = false;
    form.name.value = member.name || '';
    delete els.memberPosition.dataset.previous;
    els.memberPosition.placeholder = 'Choose or type a position';
    els.memberPosition.value = data.positions?.[member.positionId]?.title || '';
    updateNewPositionHint();
    form.department.value = member.department || '';
    form.batch.value = member.batch || '';
    form.designation.value = member.designation || '';
    els.memberSubmitLabel.textContent = 'Save Changes';
    els.memberCancel.hidden = false;
    els.memberFormTitle.textContent = `Editing ${member.name}`;
    updatePreviewInitials();
    setPhotoPreview(null, member.hasPhoto ? 'Loading current photo…' : '');
    if (member.hasPhoto) {
        loadPhoto(memberId, Number(member.photoVersion) || 0).then(src => {
            if (memberForm.editingId !== memberId || memberForm.pendingPhoto || memberForm.removePhoto) return;
            setPhotoPreview(src, src ? 'Current photo. Choose a new one to replace it.' : 'The current photo could not be loaded.');
        });
    }
    renderMembers();
    els.memberForm.scrollIntoView({ block: 'start', behavior: 'smooth' });
    form.name.focus({ preventScroll: true });
}

async function handlePhotoChoice() {
    const file = els.photoInput.files?.[0];
    els.photoInput.value = '';
    if (!file) return;
    if (file.type && !file.type.startsWith('image/')) {
        showModalMessage('success-modal', 'Please choose an image file (JPG, PNG, WebP…).', 'Unsupported File');
        return;
    }
    els.photoChoose.classList.add('is-busy');
    els.photoNote.textContent = `Compressing ${formatBytes(file.size)} photo…`;
    try {
        const result = await compressCommitteePhoto(file);
        memberForm.pendingPhoto = result.dataUrl;
        memberForm.removePhoto = false;
        setPhotoPreview(result.dataUrl, `Ready: ${formatBytes(file.size)} → ${formatBytes(result.bytes)} (${result.size}×${result.size}px). Save to apply.`);
    } catch (error) {
        console.error('Committee photo compression failed:', error);
        setPhotoPreview(null, 'That image could not be processed. Try a JPG or PNG file.');
    } finally {
        els.photoChoose.classList.remove('is-busy');
    }
}

function removeChosenPhoto() {
    memberForm.pendingPhoto = null;
    const member = memberForm.editingId ? data.members?.[memberForm.editingId] : null;
    memberForm.removePhoto = Boolean(member?.hasPhoto);
    setPhotoPreview(null, memberForm.removePhoto ? 'The photo will be removed when you save.' : '');
}

function saveMember(event) {
    event.preventDefault();
    if (!requireAdmin() || memberForm.busy) return;
    const form = els.memberForm.elements;
    const name = cleanText(form.name.value, 100);
    const positionTitle = typedPositionTitle();
    if (!name) { form.name.focus(); return; }
    if (!positionTitle) {
        showModalMessage('success-modal', 'Choose a position from the list, or type a new one.', 'Position Needed');
        return;
    }
    // A title that doesn't exist yet becomes a new position, saved together with the member.
    const updates = {};
    let positionId = findPositionByTitle(positionTitle)?.id;
    const newPosition = !positionId;
    if (newPosition) {
        const group = els.newPositionGroup?.value === 'advisory' ? 'advisory' : 'executive';
        positionId = newKey('positions');
        const order = Object.values(data.positions || {})
            .filter(position => position.group === group)
            .reduce((max, position) => Math.max(max, Number(position.order) || 0), 0) + 10;
        updates[`positions/${positionId}`] = { title: positionTitle, group, order, featured: false };
    }

    const id = memberForm.editingId;
    const existing = id ? data.members?.[id] : null;
    let order = Number(existing?.order) || 0;
    if (!existing || existing.positionId !== positionId) {
        order = tree().members
            .filter(member => member.positionId === positionId && member.id !== id)
            .reduce((max, member) => Math.max(max, Number(member.order) || 0), 0) + 10;
    }
    const memberId = id || newKey('members');
    let hasPhoto = Boolean(existing?.hasPhoto);
    let photoVersion = Number(existing?.photoVersion) || 0;
    if (memberForm.pendingPhoto) {
        hasPhoto = true;
        photoVersion = Date.now();
        updates[`photos/${memberId}`] = memberForm.pendingPhoto;
    } else if (memberForm.removePhoto) {
        hasPhoto = false;
        photoVersion = 0;
        updates[`photos/${memberId}`] = null;
    }
    const member = { name, positionId, order, hasPhoto };
    const department = cleanText(form.department.value, 20).toUpperCase();
    const batch = cleanText(form.batch.value, 20);
    const designation = cleanText(form.designation.value, 80);
    if (department) member.department = department;
    if (batch) member.batch = batch;
    if (designation) member.designation = designation;
    if (hasPhoto && photoVersion) member.photoVersion = photoVersion;
    updates[`members/${memberId}`] = member;

    memberForm.busy = true;
    els.memberSubmit.disabled = true;
    openDropdowns.add(positionId);
    write(updates)
        .then(() => {
            const done = id ? `${name} updated` : `${name} added to the committee`;
            showAdminSuccessToast(newPosition ? `${done}, with the new position "${positionTitle}".` : `${done}.`);
            resetMemberForm();
        })
        .catch(error => reportError(id ? 'update the member' : 'add the member', error))
        .finally(() => {
            memberForm.busy = false;
            els.memberSubmit.disabled = false;
        });
}

function deleteMember(memberId) {
    if (!requireAdmin()) return;
    const member = data.members?.[memberId];
    if (!member) return;
    attachConfirmHandler(() => {
        const modal = document.getElementById('delete-confirm-modal');
        write({ [`members/${memberId}`]: null, [`photos/${memberId}`]: null })
            .then(() => {
                closeModal(modal);
                if (memberForm.editingId === memberId) resetMemberForm();
                showAdminSuccessToast(`${member.name} removed from the committee.`);
            })
            .catch(error => {
                closeModal(modal);
                reportError('remove the member', error);
            });
    }, { title: 'Remove Member', message: `Remove ${member.name} and their photo from the committee? This cannot be undone.`, confirmText: 'Remove' });
}

function moveMember(memberId, direction) {
    if (!requireAdmin()) return;
    const member = data.members?.[memberId];
    if (!member) return;
    const siblings = tree().members.filter(item => item.positionId === member.positionId);
    const updates = reorderUpdates(siblings, siblings.findIndex(item => item.id === memberId), direction, 'members');
    if (updates && Object.keys(updates).length) write(updates).catch(error => reportError('reorder members', error));
}

/* ---------- wiring ---------- */

function renderAll() {
    renderSummary();
    renderStatPlaceholders();
    renderPositions();
    renderPositionOptions();
    renderDepartmentList();
    renderMembers();
}

function cacheElements() {
    const byId = id => document.getElementById(id);
    Object.assign(els, {
        metaForm: byId('committee-meta-form'),
        statsFields: byId('committee-stats-fields'),
        summaryMembers: byId('committee-summary-members'),
        summaryPositions: byId('committee-summary-positions'),
        summaryPhotos: byId('committee-summary-photos'),
        summaryPhotoBar: byId('committee-summary-photo-bar'),
        positionForm: byId('committee-position-form'),
        positionList: byId('committee-position-list'),
        positionCount: byId('committee-position-count'),
        positionSubmitLabel: byId('committee-position-submit-label'),
        positionCancel: byId('committee-position-cancel'),
        memberForm: byId('committee-member-form'),
        memberFormTitle: byId('committee-member-form-title'),
        memberPosition: byId('committee-member-position'),
        positionOptions: byId('committee-position-options'),
        newPositionRow: byId('committee-member-new-position'),
        newPositionGroup: byId('committee-member-new-group'),
        memberSubmit: byId('committee-member-submit'),
        memberSubmitLabel: byId('committee-member-submit-label'),
        memberCancel: byId('committee-member-cancel'),
        memberList: byId('committee-member-list'),
        memberCount: byId('committee-member-count'),
        memberSearch: byId('committee-member-search'),
        memberFilterPosition: byId('committee-member-filter-position'),
        blockedBanner: byId('committee-blocked-banner'),
        dropdownToggle: byId('committee-member-toggle-all'),
        departmentList: byId('committee-department-list'),
        photoPreview: byId('committee-photo-preview'),
        photoInput: byId('committee-photo-input'),
        photoChoose: byId('committee-photo-choose'),
        photoRemove: byId('committee-photo-remove'),
        photoNote: byId('committee-photo-note')
    });
}

function bindEvents() {
    const groupSelect = els.positionForm.elements.group;
    groupSelect.innerHTML = COMMITTEE_GROUPS
        .map(group => `<option value="${group.id}">${escapeHtml(group.label)}</option>`).join('');
    groupSelect.value = 'executive';
    if (els.newPositionGroup) {
        els.newPositionGroup.innerHTML = groupSelect.innerHTML;
        els.newPositionGroup.value = 'executive';
    }
    buildStatFields();

    els.metaForm.addEventListener('submit', saveMeta);
    els.positionForm.addEventListener('submit', savePosition);
    els.positionCancel.addEventListener('click', resetPositionForm);
    els.memberForm.addEventListener('submit', saveMember);
    els.memberCancel.addEventListener('click', resetMemberForm);
    els.memberForm.elements.name.addEventListener('input', updatePreviewInitials);
    // Position box: the list only suggests matches for what is typed, so clear it on
    // focus (keeping the old value as a hint) to show every position, and put it back
    // if nothing new is chosen.
    els.memberPosition.addEventListener('focus', () => {
        const current = els.memberPosition.value;
        if (!current || !findPositionByTitle(current)) return;
        els.memberPosition.dataset.previous = current;
        els.memberPosition.placeholder = current;
        els.memberPosition.value = '';
    });
    els.memberPosition.addEventListener('blur', () => {
        if (!els.memberPosition.value.trim() && els.memberPosition.dataset.previous) {
            els.memberPosition.value = els.memberPosition.dataset.previous;
        }
        delete els.memberPosition.dataset.previous;
        els.memberPosition.placeholder = 'Choose or type a position';
        updateNewPositionHint();
    });
    els.memberPosition.addEventListener('input', updateNewPositionHint);
    els.photoInput.addEventListener('change', handlePhotoChoice);
    els.photoRemove.addEventListener('click', removeChosenPhoto);

    els.positionList.addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button) return;
        if (button.dataset.positionAddMember) addMemberTo(button.dataset.positionAddMember);
        else if (button.dataset.positionEdit) editPosition(button.dataset.positionEdit);
        else if (button.dataset.positionDelete) deletePosition(button.dataset.positionDelete);
        else if (button.dataset.positionMove) movePosition(button.dataset.id, Number(button.dataset.positionMove));
    });
    els.memberList.addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button) return;
        if (button.dataset.memberAdd) addMemberTo(button.dataset.memberAdd);
        else if (button.dataset.memberEdit) editMember(button.dataset.memberEdit);
        else if (button.dataset.memberDelete) deleteMember(button.dataset.memberDelete);
        else if (button.dataset.memberMove) moveMember(button.dataset.id, Number(button.dataset.memberMove));
    });

    // Remember what the admin opens or closes (clicks on a summary, incl. Enter/Space).
    els.memberList.addEventListener('click', event => {
        const summary = event.target.closest('summary.committee-admin-dropdown__summary');
        if (!summary) return;
        const id = summary.parentElement.dataset.dropdownId;
        if (summary.parentElement.open) openDropdowns.delete(id);
        else openDropdowns.add(id);
    });
    // Load photos when a position opens, and keep the Expand/Collapse button in step.
    els.memberList.addEventListener('toggle', event => {
        if (!event.target.matches?.('details.committee-admin-dropdown')) return;
        if (event.target.open) hydrateAvatars(event.target);
        updateDropdownToggle();
    }, true);
    els.dropdownToggle?.addEventListener('click', toggleAllDropdowns);

    let searchTimer;
    els.memberSearch.addEventListener('input', () => {
        window.clearTimeout(searchTimer);
        searchTimer = window.setTimeout(() => {
            memberFilters.search = els.memberSearch.value.trim().toLowerCase();
            renderMembers();
        }, 120);
    });
    els.memberFilterPosition.addEventListener('change', () => {
        memberFilters.positionId = els.memberFilterPosition.value;
        renderMembers();
    });
}

function showLoadError(error) {
    console.error('Committee: failed to load data:', error);
    const message = '<p class="committee-admin-empty committee-admin-empty--error">Couldn’t load the committee. Refresh the page to try again.</p>';
    if (els.positionList) els.positionList.innerHTML = message;
    if (els.memberList) els.memberList.innerHTML = message;
}

/** Neither Firebase nor the server answered: show the official list so every card is still visible. */
function useOfficialListWhileBlocked(error) {
    console.error('Committee: could not load the committee from Firebase or the server:', error);
    if (blocked) return;
    blocked = true;
    const official = buildOfficialCommitteeData();
    data.meta = official.meta;
    data.positions = official.positions;
    data.members = official.members;
    if (els.blockedBanner) els.blockedBanner.hidden = false;
    renderMetaForm();
    renderAll();
}

export function initAdminCommittee({ database: db, onReady } = {}) {
    database = db;
    loadPhoto = createPhotoLoader(database, { ref, get });
    cacheElements();
    if (!els.positionForm || !els.memberForm) return;
    bindEvents();
    updatePreviewInitials();
    setPhotoPreview(null);

    let ready = false;
    const markReady = () => {
        if (ready || data.positions === undefined || data.members === undefined) return;
        ready = true;
        onReady?.();
    };
    const fail = error => {
        if (isPermissionError(error)) switchToServer(error);
        else showLoadError(error);
        if (!ready) {
            ready = true;
            onReady?.();
        }
    };

    onValue(ref(database, `${COMMITTEE_ROOT}/meta`), snapshot => {
        data.meta = snapshot.val();
        renderMetaForm();
        maybeSaveOfficialList();
    }, error => {
        if (isPermissionError(error)) switchToServer(error);
        else console.error('Committee: failed to load details:', error);
    });
    onValue(ref(database, `${COMMITTEE_ROOT}/positions`), snapshot => {
        data.positions = snapshot.val() || {};
        renderAll();
        markReady();
        maybeSaveOfficialList();
    }, fail);
    onValue(ref(database, `${COMMITTEE_ROOT}/members`), snapshot => {
        data.members = snapshot.val() || {};
        renderAll();
        markReady();
        maybeSaveOfficialList();
    }, fail);

    // The admin role can resolve after the data arrives; auth marks it on <body>.
    new MutationObserver(maybeSaveOfficialList)
        .observe(document.body, { attributes: true, attributeFilter: ['class'] });
}
