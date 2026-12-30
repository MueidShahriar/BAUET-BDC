import state from '../../core/state.js';
import { getMaxDonorIdNumber, normalizeDonorId, getDonorIdNumber, DONOR_ID_COUNTER_SEED } from '../../shared/utils.js?v=1';
import { canManageMember } from './roles.js';
import { isAdminRoute } from './workspace.js';
import { runTransaction, ref, update } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { database } from '../../core/firebase-client.js';

function getDonorIdRepairPlan() {
    const donors = [...state.donorsList]
        .filter(donor => donor?.id)
        .sort((a, b) => {
            const aDate = a.createdAt ? new Date(a.createdAt).getTime() : 0;
            const bDate = b.createdAt ? new Date(b.createdAt).getTime() : 0;
            if (aDate !== bDate) return aDate - bDate;
            return String(a.id).localeCompare(String(b.id));
        });
    const used = new Set();
    const formatUpdates = [];
    const needsNewId = [];
    let maxUsed = getMaxDonorIdNumber(donors);

    donors.forEach((donor) => {
        const rawDonorId = donor.rawDonorId ?? donor.donorId;
        const normalized = normalizeDonorId(rawDonorId);
        const numericId = getDonorIdNumber(normalized);
        if (normalized && numericId && !used.has(numericId)) {
            used.add(numericId);
            maxUsed = Math.max(maxUsed, numericId);
            if (canManageMember(donor) && String(rawDonorId || '').trim() !== normalized) {
                formatUpdates.push({ donor, donorId: normalized });
            }
            return;
        }
        if (canManageMember(donor)) needsNewId.push(donor);
    });

    const signature = [
        ...formatUpdates.map(item => `format:${item.donor.id}:${item.donorId}`),
        ...needsNewId.map(donor => `new:${donor.id}`)
    ].join('|');
    return { formatUpdates, needsNewId, maxUsed, signature };
}

async function ensureUniqueDonorIds() {
    // Public lists are arrays: their numeric positions are not Firebase user keys.
    if (!isAdminRoute || state.currentUserRole !== 'admin' || state.donorIdRepairInFlight || !state.donorsList.length) return;
    const plan = getDonorIdRepairPlan();
    if (!plan.signature || plan.signature === state.donorIdRepairSignature) return;

    state.donorIdRepairInFlight = true;
    try {
        const updates = {};
        plan.formatUpdates.forEach(({ donor, donorId }) => {
            updates[`/donors/${donor.id}/donorId`] = donorId;
        });

        if (plan.needsNewId.length) {
            const result = await runTransaction(ref(database, 'stats/donorIdCounter'), (current) => {
                const currentNum = getDonorIdNumber(current);
                const safeCurrent = Math.max(
                    Number.isFinite(currentNum) ? currentNum : DONOR_ID_COUNTER_SEED,
                    plan.maxUsed,
                    DONOR_ID_COUNTER_SEED
                );
                return safeCurrent + plan.needsNewId.length;
            });
            if (!result.committed) throw new Error('Donor ID repair transaction was not committed.');
            const finalCounter = getDonorIdNumber(result.snapshot.val());
            if (!finalCounter) throw new Error('Donor ID repair did not return a valid counter.');
            const firstNewId = finalCounter - plan.needsNewId.length + 1;
            plan.needsNewId.forEach((donor, index) => {
                updates[`/donors/${donor.id}/donorId`] = normalizeDonorId(firstNewId + index);
            });
        }

        if (Object.keys(updates).length) {
            await update(ref(database), updates);
        }
        state.donorIdRepairSignature = plan.signature;
    } catch (error) {
        console.error('Failed to repair donor IDs:', error);
    } finally {
        state.donorIdRepairInFlight = false;
    }
}

export { ensureUniqueDonorIds };
