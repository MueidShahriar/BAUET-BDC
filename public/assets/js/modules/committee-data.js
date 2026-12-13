// Shared helpers for the Executive Committee (public page and admin section).
// Data layout in the Realtime Database:
//   executiveCommittee/meta              { session, effectiveDate, reference }
//   executiveCommittee/positions/{id}    { title, group, order, featured }
//   executiveCommittee/members/{id}      { name, positionId, order, department, batch, designation, hasPhoto, photoVersion }
//   executiveCommittee/photos/{id}       "data:image/jpeg;base64,..." (kept apart so lists stay light)

export const COMMITTEE_ROOT = 'executiveCommittee';

export const COMMITTEE_GROUPS = [
    {
        id: 'advisory',
        label: 'Advisory Panel',
        description: 'Faculty members who guide the club and oversee its activities.',
        icon: 'fa-user-tie'
    },
    {
        id: 'executive',
        label: 'Executive Body',
        description: 'Student leaders who run donor outreach, blood drives and emergency response.',
        icon: 'fa-people-group'
    }
];

export function getGroup(groupId) {
    return COMMITTEE_GROUPS.find(group => group.id === groupId) || COMMITTEE_GROUPS[1];
}

function toList(value) {
    if (!value || typeof value !== 'object') return [];
    return Object.entries(value)
        .filter(([, item]) => item && typeof item === 'object')
        .map(([id, item]) => ({ ...item, id }));
}

const byOrder = (a, b) => (Number(a.order) || 0) - (Number(b.order) || 0)
    || String(a.title || a.name || '').localeCompare(String(b.title || b.name || ''));

/**
 * Turns raw snapshots into ordered groups -> positions -> members.
 * Members whose position no longer exists are returned in `unassigned`.
 */
export function buildCommitteeTree(rawPositions, rawMembers) {
    const positions = toList(rawPositions).sort(byOrder);
    const members = toList(rawMembers).sort(byOrder);
    const positionIds = new Set(positions.map(position => position.id));
    const membersByPosition = new Map(positions.map(position => [position.id, []]));
    const unassigned = [];
    members.forEach(member => {
        if (positionIds.has(member.positionId)) membersByPosition.get(member.positionId).push(member);
        else unassigned.push(member);
    });
    const groups = COMMITTEE_GROUPS.map(group => ({
        ...group,
        positions: positions
            .filter(position => getGroup(position.group).id === group.id)
            .map(position => ({ ...position, members: membersByPosition.get(position.id) }))
    }));
    return { groups, positions, members, unassigned };
}

export function getInitials(name) {
    const words = String(name || '')
        .replace(/\b(?:md|mst|dr|brig|gen|mohammad|muhd)\b\.?/gi, ' ')
        .split(/[\s.\-]+/)
        .filter(Boolean);
    const letters = (words.length >= 2 ? [words[0], words[words.length - 1]] : words)
        .map(word => word[0].toUpperCase())
        .join('');
    return letters || '?';
}

/** Short "CSE · 16th batch" or "Lecturer · CSE" line for a member card. */
export function describeMember(member) {
    const parts = [];
    if (member.designation) parts.push(member.designation);
    if (member.department) parts.push(member.department);
    if (member.batch) parts.push(/batch/i.test(member.batch) ? member.batch : `${member.batch} batch`);
    return parts.join(' · ');
}

/** The four numbers shown under the public page title. */
export const COMMITTEE_STAT_FIELDS = [
    { key: 'advisors', label: 'Advisors', icon: 'fa-user-tie' },
    { key: 'students', label: 'Students', icon: 'fa-people-group' },
    { key: 'positions', label: 'Positions', icon: 'fa-sitemap' },
    { key: 'departments', label: 'Departments', icon: 'fa-building-columns' }
];

export const COMMITTEE_STAT_MAX = 9999;

/** Counts the stats from the committee list itself. */
export function countCommitteeStats(tree) {
    const advisory = tree.groups.find(group => group.id === 'advisory');
    const advisors = advisory ? advisory.positions.reduce((total, position) => total + position.members.length, 0) : 0;
    return {
        advisors,
        students: Math.max(0, tree.members.length - tree.unassigned.length - advisors),
        positions: tree.positions.length,
        departments: new Set(tree.members.map(member => member.department).filter(Boolean)).size
    };
}

/** A number the admin typed in, or null when the field is left to count itself. */
export function readStatOverride(value) {
    const number = Number(value);
    return value !== null && value !== undefined && value !== '' && Number.isInteger(number)
        && number >= 0 && number <= COMMITTEE_STAT_MAX ? number : null;
}

/** Counted stats, with any number the admin set in meta.stats used instead. */
export function resolveCommitteeStats(tree, meta) {
    const counted = countCommitteeStats(tree);
    const overrides = meta?.stats || {};
    return Object.fromEntries(COMMITTEE_STAT_FIELDS.map(({ key }) => [key, readStatOverride(overrides[key]) ?? counted[key]]));
}

export function formatCommitteeDate(value) {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
    const date = new Date(`${value}T00:00:00`);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Loads member photos one at a time, on demand, and remembers them. */
export function createPhotoLoader(database, { ref, get }) {
    const cache = new Map();
    return function loadPhoto(memberId, version = 0) {
        const key = `${memberId}:${version}`;
        if (!cache.has(key)) {
            cache.set(key, get(ref(database, `${COMMITTEE_ROOT}/photos/${memberId}`))
                .then(snapshot => {
                    const value = snapshot.val();
                    return typeof value === 'string' && value.startsWith('data:image/') ? value : null;
                })
                .catch(() => {
                    cache.delete(key);
                    return null;
                }));
        }
        return cache.get(key);
    };
}

// Official list: BBDC Executive Committee – 2026 (Summer), Ref. BAUET BDC/N02, 6 August 2026.
export const OFFICIAL_COMMITTEE_SEED = {
    meta: {
        session: 'Summer 2026',
        effectiveDate: '2026-08-06',
        reference: 'BAUET BDC/N02',
        initialized: true
    },
    positions: [
        {
            title: 'Chief Patron', group: 'advisory', featured: true,
            members: [['Brig Gen S M Lutfor Rahman', '', '', 'Vice Chancellor, BAUET']]
        },
        {
            title: 'Advisor', group: 'advisory', featured: true,
            members: [['Dr. Muhd. Mustafizur Rahman', 'ELL', '', 'Associate Professor']]
        },
        {
            title: 'Assistant Advisor', group: 'advisory',
            members: [
                ['Md. Barkat Ullah', 'PHY', '', 'Lecturer'],
                ['Md. Momenul Haque', 'CSE', '', 'Lecturer'],
                ['Md. Fatin Nibbrash Nakib', 'CSE', '', 'Lecturer'],
                ['Roksana Yesmin', 'ICE', '', 'Lecturer']
            ]
        },
        { title: 'President', group: 'executive', featured: true, members: [['Md. Mueid Shahriar', 'CSE', '16th']] },
        {
            title: 'Vice President', group: 'executive', featured: true,
            members: [
                ['Partho Sarkar', 'CSE', '16th'],
                ['Riyad Ahmed', 'CSE', '16th'],
                ['Md. Ahsanul Haque Zim', 'CSE', '17th']
            ]
        },
        { title: 'General Secretary', group: 'executive', featured: true, members: [['Md. Tarakur Rahman', 'CSE', '16th']] },
        {
            title: 'Assistant General Secretary', group: 'executive',
            members: [['Azmain Khan Jesun', 'CSE', '17th'], ['Esadul Islam Sagor', 'CSE', '17th']]
        },
        {
            title: 'Joint Secretary', group: 'executive',
            members: [['Mostafizur Rahman Akas', 'CSE', '16th'], ['Md Ashikur Rahman Naeem', 'LLB', '19th']]
        },
        {
            title: 'Organizing Secretary', group: 'executive',
            members: [['Sabbir Mobin Setu', 'CSE', '17th'], ['Arup Ratan Paul', 'BBA', '18th']]
        },
        {
            title: 'Publicity Secretary', group: 'executive',
            members: [['Md. Abdur Rahman Al Maruf', 'CSE', '16th'], ['Sakib Ahmed Sarkar', 'CSE', '17th']]
        },
        {
            title: 'Office Secretary', group: 'executive',
            members: [['Md. Sizanur Rahman', 'CSE', '16th'], ['Sumaiya Akter Lima', 'LLB', '18th']]
        },
        {
            title: 'Finance Secretary', group: 'executive',
            members: [['Md. Tamim Ahmed', 'CSE', '17th'], ['Saugoto Chakraborty Anondo', 'CE', '19th']]
        },
        {
            title: 'IT Secretary', group: 'executive',
            members: [['Rezwan Ahmed', 'CSE', '17th'], ['Mashrafi Sahid Asif', 'CSE', '18th']]
        },
        {
            title: 'Media & Communication Secretary', group: 'executive',
            members: [['Nabia Tabassum', 'LLB', '18th'], ['S M Tanvir Islam', 'LLB', '19th']]
        },
        {
            title: 'Design & Content Secretary', group: 'executive',
            members: [['A Y Somrat Babor', 'CSE', '17th'], ['Rafiur Rahman', 'CSE', '19th']]
        },
        { title: 'Head of Dept. Ambassador', group: 'executive', members: [['Md. Abdur Rakib', 'ME', '17th']] },
        {
            title: 'Department Ambassador', group: 'executive',
            members: [
                ['Orthi Ilmah Yusuba', 'CE', '19th'],
                ['Jabal-E-Noor', 'ME', '20th'],
                ['Md. Rizwanul Haque', 'CSE', '20th'],
                ['Toha-Bin-Sharif', 'ICE', '18th'],
                ['MD Shakin Shahariar Shuvo', 'EEE', '20th'],
                ['Sakib Hasan', 'ELL', '19th'],
                ['Mst Tabassum', 'BBA', '18th'],
                ['Al Shahariar Noyon', 'LLB', '19th']
            ]
        },
        {
            title: 'Executive Member', group: 'executive',
            members: [
                ['Md. Ehsanul Haque Emu', 'CSE', '16th'],
                ['Tanvir Akter Sonia', 'CSE', '16th'],
                ['Jyaul Islam Jibon', 'CSE', '17th'],
                ['Md. Murtuza Shahriar', 'EEE', '17th'],
                ['Sadia Islam Sondhi', 'LLB', '17th'],
                ['Kanij Rowson Rity', 'CSE', '18th'],
                ['Abir Hasan Mahmud', 'CSE', '18th'],
                ['K M Shafayat Shapnil', 'CSE', '18th'],
                ['Wakil Ahmed Ronok', 'LLB', '19th'],
                ['S M AL Sadiuzzaman', 'ELL', '19th'],
                ['Nishat Tasnim Tammanna', 'CSE', '20th'],
                ['MD. Mehedi Hasan', 'CSE', '20th'],
                ['Fazal Shetab Rhythm', 'CE', '21st'],
                ['Emdad Hossain', 'ME', '21st'],
                ['Mahbuba Tanzid', 'BBA', '22nd']
            ]
        }
    ]
};

export function countSeed(seed = OFFICIAL_COMMITTEE_SEED) {
    return {
        positions: seed.positions.length,
        members: seed.positions.reduce((total, position) => total + position.members.length, 0)
    };
}

/**
 * The official list with fixed record ids, so saving it twice (say, two admins
 * opening the page at once) writes the same records instead of duplicates.
 */
export function buildOfficialSeedUpdate() {
    let next = 0;
    return buildSeedUpdate(() => `official-${String(++next).padStart(3, '0')}`);
}

/** The official list as { meta, positions, members }, the same shape as the database. */
export function buildOfficialCommitteeData() {
    const flat = buildOfficialSeedUpdate();
    const data = { meta: { ...flat.meta }, positions: {}, members: {} };
    Object.entries(flat).forEach(([path, value]) => {
        const [kind, id] = path.split('/');
        if (id && data[kind]) data[kind][id] = value;
    });
    return data;
}

/** Builds one multi-path update (relative to COMMITTEE_ROOT) for the official list. */
export function buildSeedUpdate(newKey, seed = OFFICIAL_COMMITTEE_SEED) {
    const updates = { meta: { ...seed.meta } };
    seed.positions.forEach((position, positionIndex) => {
        const positionId = newKey();
        updates[`positions/${positionId}`] = {
            title: position.title,
            group: position.group,
            featured: Boolean(position.featured),
            order: (positionIndex + 1) * 10
        };
        position.members.forEach(([name, department, batch, designation], memberIndex) => {
            const member = { name, positionId, order: (memberIndex + 1) * 10, hasPhoto: false };
            if (department) member.department = department;
            if (batch) member.batch = batch;
            if (designation) member.designation = designation;
            updates[`members/${newKey()}`] = member;
        });
    });
    return updates;
}
