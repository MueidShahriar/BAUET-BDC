const { nextReminderDate, todayInDhaka } = require('./donor-services');

const text = value => typeof value === 'string' ? value.slice(0, 160).trim() : '';
const phone = value => String(value || '').replace(/\D/g, '').replace(/^880(?=1\d{9})/, '0');
const donorNumber = donor => Number(/^(?:BDC[\s-]*)?(\d+)$/i.exec(String(donor.donorId || '').trim())?.[1]) || 0;
const indexes = new WeakMap();

function searchIndex(records, today, normalizeLocationText) {
    let index = indexes.get(records);
    if (index?.today === today) return index;
    const entries = records.map(donor => {
        const active = donor.isActive !== false;
        const next = nextReminderDate(donor.lastDonateDate);
        return { donor, active, id: donorNumber(donor),
            blood: String(donor.bloodGroup || donor.blood || donor.blood_group || '').trim().toUpperCase(),
            phone: phone(donor.phone || donor.contact), gender: String(donor.gender || '').trim().toLowerCase(),
            location: normalizeLocationText(donor.location), count: Number(donor.donationCount) || 0,
            lastDate: new Date(donor.lastDonateDate).getTime() || 0,
            rank: !active || donor.availableForDonation === false ? 2 : !next || next <= today ? 0 : 1 };
    });
    index = { today, entries, orders: new Map() };
    indexes.set(records, index);
    return index;
}

// Only projected public records enter this function: private/hidden contact
// fields cannot influence a public search or its result count.
async function searchPublicDonors(records, query, today = todayInDhaka()) {
    const { getDistrictSearchAliases, normalizeLocationText } = await import('../../public/assets/js/shared/location-search.mjs');
    const blood = text(query.bloodGroup).toUpperCase();
    const phoneQuery = phone(text(query.phone));
    const gender = text(query.gender).toLowerCase();
    const district = text(query.district);
    const districtTerms = getDistrictSearchAliases(district).map(normalizeLocationText).filter(Boolean);
    const upazila = normalizeLocationText(text(query.upazila));
    const eligibleOnly = query.eligibleOnly === 'true';
    const sort = ['donations', 'eligible'].includes(query.sort) ? query.sort : 'newest';
    const index = searchIndex(records, today, normalizeLocationText);
    // Normalize once per cached snapshot and sort at most once per mode. Query
    // strings are not cached, so arbitrary searches cannot grow server memory.
    if (!index.orders.has(sort)) index.orders.set(sort, [...index.entries].sort((a, b) => {
        const activeFirst = Number(b.active) - Number(a.active);
        if (activeFirst) return activeFirst;
        if (sort === 'donations') {
            const difference = b.count - a.count;
            if (difference) return difference;
        } else if (sort === 'eligible') {
            const difference = a.rank - b.rank || (a.rank === 1 ? a.lastDate - b.lastDate : 0);
            if (difference) return difference;
        }
        return b.id - a.id;
    }));
    const matches = index.orders.get(sort).filter(entry => {
        if (blood && !['ALL', 'SELECT'].includes(blood) && entry.blood !== blood) return false;
        if (phoneQuery && !entry.phone.includes(phoneQuery)) return false;
        if (gender && entry.gender !== gender) return false;
        if (district && !districtTerms.some(term => entry.location.includes(term))) return false;
        if (upazila && !entry.location.includes(upazila)) return false;
        return !eligibleOnly || entry.rank === 0;
    });
    const requestedLimit = Number(text(query.limit));
    const limit = Number.isSafeInteger(requestedLimit) && requestedLimit > 0 ? Math.min(requestedLimit, 100) : 20;
    const requestedOffset = Number(text(query.offset));
    const offset = Math.min(
        Number.isSafeInteger(requestedOffset) && requestedOffset > 0 ? Math.floor(requestedOffset / limit) * limit : 0,
        Math.max(0, Math.ceil(matches.length / limit) - 1) * limit
    );
    return { records: matches.slice(offset, offset + limit).map(entry => entry.donor), total: matches.length, totalDonors: records.length,
        offset, limit, nextOffset: offset + limit < matches.length ? offset + limit : null };
}

module.exports = { searchPublicDonors };
