// Only run on the signed-in admin's donor snapshot. A match is for review,
// not proof that the accounts belong to the same person.
const digits = value => String(value ?? '').replace(/[০-৯]/g, digit => digit.charCodeAt(0) - 0x09e6);
const clean = value => typeof value === 'string' ? value.trim().toLowerCase().replace(/\s+/g, ' ') : '';

function mobileNumber(value) {
    const number = digits(value).replace(/[\s()-]/g, '').replace(/^(?:\+?88|0088)/, '');
    return /^01[3-9]\d{8}$/.test(number) ? number : '';
}

export function findDuplicateDonors(donors) {
    const buckets = new Map();
    const matches = new Map();
    function add(reason, value, donor) {
        if (!value) return;
        const key = reason + ':' + value;
        if (!buckets.has(key)) buckets.set(key, { reason, members: [] });
        buckets.get(key).members.push(donor);
    }
    for (const donor of donors) {
        if (!donor?.id) continue;
        add('phone', mobileNumber(donor.phone) || mobileNumber(donor.contact), donor);
        const email = clean(donor.email);
        if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) add('email', email, donor);
        const name = clean(donor.fullName || donor.name);
        const dob = digits(donor.dateOfBirth || donor.dob);
        if (name && /^\d{4}-\d{2}-\d{2}$/.test(dob) && Number.isFinite(Date.parse(dob))) {
            add('identity', name + ':' + dob, donor);
        }
        const id = digits(donor.rawDonorId ?? donor.donorId).trim().match(/^(?:bdc[\s-]*)?0*([1-9]\d*)$/i);
        if (id) add('donorId', id[1], donor);
    }
    for (const group of buckets.values()) {
        if (group.members.length < 2) continue;
        for (const member of group.members) {
            if (!matches.has(member.id)) matches.set(member.id, []);
            matches.get(member.id).push(group);
        }
    }
    return matches;
}
