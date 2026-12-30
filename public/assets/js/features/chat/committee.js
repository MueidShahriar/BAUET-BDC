import { OFFICIAL_COMMITTEE_SEED, buildOfficialCommitteeData, buildCommitteeTree, getInitials } from '../committee/committee-data.js?v=4';
import { normalizeQuestionForKB, inLanguage, escapeHtml, chatLink, getPageHref } from './helpers.js';
import { fetchCommitteeFromServer, committeePhotoUrl } from '../committee/committee-api.js?v=2';

const OFFICIAL_COMMITTEE_MEMBER_NAMES = OFFICIAL_COMMITTEE_SEED.positions
    .flatMap(position => position.members.map(([name]) => normalizeQuestionForKB(name)));

function mentionsCommitteeMemberName(question) {
    const normalizedQuestion = normalizeQuestionForKB(question);
    return OFFICIAL_COMMITTEE_MEMBER_NAMES.some(name =>
        ` ${normalizedQuestion} `.includes(` ${name} `)
    );
}

let committeeDataPromise = null;
const COMMITTEE_ROLE_ALIASES = [
    { title: 'Assistant General Secretary', terms: ['সহকারী সাধারণ সম্পাদক', 'sohokari sadharon shompodok'] },
    { title: 'General Secretary', terms: ['সাধারণ সম্পাদক', 'sadharon shompodok'] },
    { title: 'Vice President', terms: ['সহ-সভাপতি', 'ভাইস প্রেসিডেন্ট', 'shohovapoti', 'shoho-shovapoti'] },
    { title: 'President', terms: ['সভাপতি', 'shovapoti', 'shobhapoti', 'chairman', 'chairperson'] },
    { title: 'Assistant Advisor', terms: ['সহকারী উপদেষ্টা', 'sohokari upodeshta'] },
    { title: 'Advisor', terms: ['উপদেষ্টা', 'upodeshta'] },
    { title: 'Chief Patron', terms: ['প্রধান পৃষ্ঠপোষক', 'prodhan poshok'] }
];

function committeeTermMatches(question, term) {
    const normalizedTerm = normalizeQuestionForKB(term);
    return ` ${question} `.includes(` ${normalizedTerm} `);
}

async function getCommitteeReply(question, lang) {
    if (!committeeDataPromise) {
        committeeDataPromise = fetchCommitteeFromServer()
            .then(committee => ({ committee, usingOfficialList: false }))
            .catch(error => {
                console.warn('Could not load the live committee for the chatbot:', error);
                return { committee: buildOfficialCommitteeData(), usingOfficialList: true };
            });
    }

    let { committee, usingOfficialList } = await committeeDataPromise;
    let tree = buildCommitteeTree(committee?.positions, committee?.members);
    if (!tree.positions.length || !tree.members.length) {
        if (!usingOfficialList) console.warn('The live committee roster is empty; using the published official list.');
        committee = buildOfficialCommitteeData();
        usingOfficialList = true;
        committeeDataPromise = Promise.resolve({ committee, usingOfficialList });
        tree = buildCommitteeTree(committee.positions, committee.members);
    }
    const positions = tree.groups.flatMap(group => group.positions);
    const normalizedQuestion = normalizeQuestionForKB(question);
    const nameMatches = tree.members
        .filter(member => {
            const name = normalizeQuestionForKB(String(member.name || ''));
            return name.length > 3 && committeeTermMatches(normalizedQuestion, name);
        })
        .sort((a, b) => String(b.name).length - String(a.name).length);
    const person = nameMatches[0];
    if (mentionsCommitteeMemberName(question) && !person) {
        const notFound = inLanguage(lang,
            'I could not find that person in the current committee roster.',
            'বর্তমান কমিটির তালিকায় এই ব্যক্তির নাম পাওয়া যায়নি।',
            'Current committee roster-e ei person-er nam paoa jayni.');
        return committeeReplyWithLink(notFound, lang, usingOfficialList);
    }
    let matchingPositions = person
        ? positions.filter(position => position.id === person.positionId)
        : positions.filter(position =>
            committeeTermMatches(normalizedQuestion, normalizeQuestionForKB(position.title))
        );

    if (!matchingPositions.length) {
        const roleAlias = COMMITTEE_ROLE_ALIASES
            .flatMap(role => role.terms.map(term => ({ ...role, term })))
            .filter(role => committeeTermMatches(normalizedQuestion, role.term))
            .sort((a, b) => b.term.length - a.term.length)[0];
        if (roleAlias) {
            matchingPositions = positions.filter(position =>
                normalizeQuestionForKB(position.title) === normalizeQuestionForKB(roleAlias.title)
            );
        } else if (
            committeeTermMatches(normalizedQuestion, 'secretary')
            || committeeTermMatches(normalizedQuestion, 'সম্পাদক')
        ) {
            matchingPositions = positions.filter(position =>
                normalizeQuestionForKB(position.title).includes('secretary')
            );
        }
    }

    const asksCount = /\b(?:how many|count|number|total|koyjon|kotojon|koyta)\b|কত(?:জন|টি|জনের)?/i.test(question);
    if (asksCount) {
        const executiveAsked = /\b(?:executive|student)\b/i.test(question) || /নির্বাহী|ছাত্র/.test(question);
        const advisoryAsked = /\b(?:advisory|advisors?|faculty)\b/i.test(question) || /উপদেষ্টা|শিক্ষক/.test(question);
        const groupAsked = executiveAsked
            ? tree.groups.find(group => group.id === 'executive')
            : advisoryAsked ? tree.groups.find(group => group.id === 'advisory') : null;
        const count = matchingPositions.length
            ? matchingPositions.reduce((sum, position) => sum + position.members.length, 0)
            : groupAsked
                ? groupAsked.positions.reduce((sum, position) => sum + position.members.length, 0)
                : tree.members.length;
        const countMessage = inLanguage(lang,
            `The published committee list has <strong>${count}</strong> member${count === 1 ? '' : 's'}.`,
            `প্রকাশিত কমিটির তালিকায় <strong>${count}</strong> জন সদস্য আছেন।`,
            `Published committee list-e <strong>${count}</strong> jon member achen.`);
        return committeeReplyWithLink(countMessage, lang, usingOfficialList);
    }

    if (!matchingPositions.length) {
        matchingPositions = positions.filter(position => position.featured);
    }

    if (!matchingPositions.length) {
        const unavailable = inLanguage(lang,
            'The public committee roster is not available right now.',
            'কমিটির প্রকাশিত তালিকাটি এই মুহূর্তে পাওয়া যাচ্ছে না।',
            'Committee-r published list ekhon paoa jacche na.');
        return committeeReplyWithLink(unavailable, lang, usingOfficialList);
    }

    const lines = matchingPositions.map(position => {
        const displayedMembers = person
            ? position.members.filter(member => member.id === person.id)
            : position.members;
        const cards = displayedMembers.map(member => {
            const details = [
                member.designation,
                member.department,
                member.batch ? (/batch/i.test(member.batch) ? member.batch : `${member.batch} batch`) : ''
            ].filter(Boolean);
            const name = String(member.name || '');
            const photoUrl = member.hasPhoto
                ? committeePhotoUrl(member.id, Number(member.photoVersion) || 0)
                : '';
            return `<div class="chatbot-committee-person">
                <span class="chatbot-committee-photo" aria-hidden="true">
                    <span>${escapeHtml(getInitials(name))}</span>
                    ${photoUrl ? `<img class="chatbot-committee-photo__image" src="${escapeHtml(photoUrl)}" alt="" loading="lazy" decoding="async">` : ''}
                </span>
                <span class="chatbot-committee-details">
                    <strong>${escapeHtml(name)}</strong>
                    ${details.length ? `<span class="chatbot-committee-meta">${escapeHtml(details.join(' · '))}</span>` : ''}
                </span>
            </div>`;
        }).join('');
        return `<section class="chatbot-committee-position">
            <h4>${escapeHtml(String(position.title))}</h4>
            ${cards || '<p>—</p>'}
        </section>`;
    }).join('');
    const session = committee.meta?.session
        ? ` (${escapeHtml(String(committee.meta.session))})`
        : '';
    const intro = person
        ? inLanguage(lang, 'Committee match:', 'কমিটিতে পাওয়া তথ্য:', 'Committee-te paoa info:')
        : inLanguage(lang,
            `BAUET BDC committee details${session}:`,
            `BAUET BDC কমিটির তথ্য${session}:`,
            `BAUET BDC committee-r info${session}:`);
    return committeeReplyWithLink(`<p>${intro}</p>${lines}`, lang, usingOfficialList);
}

function committeeReplyWithLink(reply, lang, usingOfficialList) {
    const sourceNote = usingOfficialList
        ? `<p>${inLanguage(lang,
            'Live roster unavailable; this uses the published official committee list.',
            'সর্বশেষ তালিকা পাওয়া যায়নি; এটি প্রকাশিত অফিসিয়াল কমিটির তথ্য।',
            'Live roster paoa jayni; published official committee list theke tothyo deoa hoyeche.')}</p>`
        : '';
    const linkLabel = inLanguage(lang, 'View the full committee', 'পূর্ণাঙ্গ কমিটি দেখুন', 'Full committee dekhun');
    return `${reply}${sourceNote}<div class="chatbot-actions">${chatLink(getPageHref('committee.html'), linkLabel)}</div>`;
}

export { mentionsCommitteeMemberName, getCommitteeReply };
