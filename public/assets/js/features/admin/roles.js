import state from '../../core/state.js';

let adminRosterIds = new Set();
let superAdminIds = new Set();
let rosterReady = false;

export function setAdminRosterIds(ids, superIds, ready) {
    adminRosterIds = new Set(ids);
    superAdminIds = new Set(superIds);
    rosterReady = ready;
}

export function isAdministratorProfile(member) {
    return member?.role === 'admin' || adminRosterIds.has(member?.id);
}

export function canManageMember(member) {
    if (!rosterReady || !member?.id || !state.currentUser || state.currentUserRole !== 'admin') return false;
    if (member.id === state.currentUser.uid || superAdminIds.has(member.id)) return false;
    return !isAdministratorProfile(member) || superAdminIds.has(state.currentUser.uid);
}

export function isSuperAdminProfile(member) {
    return isAdministratorProfile(member) && superAdminIds.has(member.id);
}
