import state from './state.js';
import { isDonorActive, isDonorEligible, normalizeBloodGroup, formatPhoneForDisplay } from './utils.js?v=1';
import { readPublicRecords } from './public-records.js?v=7';
import { BLOOD_GROUPS, classifyChatIntent, getBloodGroupSlot, hasRequestId } from './chat-intents.js?v=2';
import { initCommunityChat } from './community-chat.js?v=7';
import { fetchCommitteeFromServer, committeePhotoUrl } from './committee-api.js?v=2';
import { buildCommitteeTree, buildOfficialCommitteeData, OFFICIAL_COMMITTEE_SEED, getInitials } from './committee-data.js?v=4';

function getPageHref(page) {
    const path = window.location.pathname || '';
    return path.includes('/pages/') ? page : `pages/${page}`;
}

function getContactHref() {
    return window.location.pathname.includes('/pages/') ? '../index.html#contact' : '#contact';
}

function getSearchHref(bloodGroup) {
    const href = getPageHref('search.html');
    return bloodGroup ? `${href}?bloodGroup=${encodeURIComponent(bloodGroup)}` : href;
}

function getRequestHref(bloodGroup) {
    const href = getPageHref('request-blood.html');
    return bloodGroup ? `${href}?bloodGroup=${encodeURIComponent(bloodGroup)}#blood-request-form` : href;
}

function inLanguage(lang, english, bangla, banglish = english) {
    if (lang === 'bangla') return bangla;
    if (lang === 'banglish') return banglish;
    return english;
}

function isBangla(text) {
    const banglaChars = (text.match(/[\u0980-\u09FF]/g) || []).length;
    return banglaChars > text.length * 0.15;
}

function isBanglish(text) {
    const banglishWords = ['ami', 'amr', 'amar', 'tumi', 'tomar', 'apni', 'apnar', 'kemon', 'kmn', 'aso', 'acho', 'accho', 'asen', 'achen', 'kothay', 'keno', 'ki', 'holo', 'hobe', 'hoy', 'kore', 'korbo', 'korte', 'korlam', 'korsi', 'chai', 'ache', 'achen', 'thik', 'bhai', 'vai', 'bol', 'bolo', 'bolun', 'rokte', 'rokto', 'rokter', 'blood', 'daan', 'dan', 'parbo', 'parbe', 'parben', 'jodi', 'tahole', 'amader', 'oder', 'tader', 'shob', 'sob', 'keu', 'karo', 'jano', 'janen', 'bujhi', 'bujhen', 'dite', 'nite', 'lagbe', 'dorkar', 'sahajjo', 'help', 'poribar', 'poribarer', 'shastho', 'shasthyo', 'rog', 'rogi', 'hospital', 'daktar', 'doctor', 'oshudh', 'kivabe', 'kemne', 'onek', 'ektu', 'aktu', 'please', 'plz', 'doya', 'janaben', 'janao', 'group', 'grp', 'donate', 'dibo', 'dibi', 'debe', 'nibo', 'nebo', 'hae', 'haa', 'na', 'nah', 'aro', 'ar', 'ba', 'ebong', 'kintu', 'tobe', 'je', 'jar', 'eta', 'ota', 'sheta', 'kota', 'kothai', 'weak', 'durbol', 'problem', 'somossa', 'shomossa', 'jabe', 'dewa', 'deya', 'deowa', 'rakte', 'din', 'dilen', 'dilam', 'pari', 'paro', 'paren', 'possible', 'age', 'boyosh', 'ojon', 'weight', 'kg', 'hemoglobin', 'iron', 'tablet', 'medicine', 'oshudh', 'khete', 'khabo', 'khaben', 'khawar', 'pore', 'agey', 'age', 'shomoy', 'somoy', 'time', 'koto', 'kokhon', 'kobe', 'theke', 'jonno', 'jonne', 'dhoroner', 'type', 'negative', 'positive', 'thalassemia', 'cancer', 'diabetes', 'sugar', 'pressure', 'bp', 'anemia', 'infection', 'fever', 'jor', 'gaye', 'matha', 'ghora', 'byatha', 'betha', 'lage', 'lagche', 'shurjo', 'safe', 'nirapod', 'khatarnak', 'risk', 'bhoy', 'bhoi', 'test', 'poriksha', 'report', 'normal', 'abnormal', 'donor', 'donner', 'donar', 'khuje', 'khujte', 'khuji', 'paoa', 'pawa', 'contact', 'number', 'phone', 'call', 'akjon', 'ekjon', 'jon', 'er', 'dao', 'daw', 'den', 'name', 'koi', 'koy', 'kobe', 'kotha'];
    const words = text.toLowerCase().split(/\s+/);
    const matched = words.filter(w => banglishWords.includes(w)).length;
    return matched >= 2;
}

function detectLang(text) {
    if (isBangla(text)) return 'bangla';
    if (/\b(?:ami|amr|amar|lagbe|dorkar|chai|khujchi|khujbo|korbo|korte|kivabe|kemne|kothay|ache|koto|rokto|rokter|abedon)\b/i.test(text)) return 'banglish';
    if (/\b(?:committee|executive|president|secretary|advisor|adviser|patron)\b/i.test(text)
        && /\b(?:er|ke|kara|ase|achen|naam|nam|koyjon|koto|bolo|bolen|dao|den)\b/i.test(text)) return 'banglish';
    if (/\b(?:i|you|we|they|he|she|it|need|want|can|could|would|should|do|does|did|is|are|was|were|what|when|where|why|how|please|find|search|show|give|tell|about|with|the)\b/i.test(text)) return 'english';
    if (isBanglish(text)) return 'banglish';
    return 'english';
}

function normalizeQuestionForKB(text) {
    return text
        .toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}\s+-]/gu, ' ')
        .replace(/\btrips\b/g, 'tips')
        .replace(/\bdonat\b/g, 'donation')
        .replace(/\bdonateing\b/g, 'donating')
        .replace(/\bblud\b/g, 'blood')
        .replace(/\brokter\b/g, 'rokto')
        .replace(/\s+/g, ' ')
        .trim();
}

const OFFICIAL_COMMITTEE_MEMBER_NAMES = OFFICIAL_COMMITTEE_SEED.positions
    .flatMap(position => position.members.map(([name]) => normalizeQuestionForKB(name)));

function mentionsCommitteeMemberName(question) {
    const normalizedQuestion = normalizeQuestionForKB(question);
    return OFFICIAL_COMMITTEE_MEMBER_NAMES.some(name =>
        ` ${normalizedQuestion} `.includes(` ${name} `)
    );
}

function wantsNameOnly(text) {
    const t = text.toLowerCase();
    const hasName = ['name', 'naam', 'nam', 'নাম'].some(w => t.includes(w));
    const hasDonor = ['donor', 'rokto', 'blood', 'রক্ত', 'দাতা', 'ডোনার'].some(w => t.includes(w));
    return hasName && hasDonor;
}

function isDonorPhoneHidden(donor) {
    return Boolean(donor?.isPhoneHidden) || String(donor?.gender || '').trim().toLowerCase() === 'female';
}

function getHiddenPhoneLabel(lang) {
    if (lang === 'bangla') return 'যোগাযোগের জন্য অ্যাডমিনের সাথে কথা বলুন';
    if (lang === 'banglish') return 'Contact er jonno admin er sathe jogajog korun';
    return 'Contact admin for donor communication';
}

function getDonorFieldLabels(lang) {
    if (lang === 'bangla') return { contact: 'যোগাযোগ', location: 'এলাকা', lastDonation: 'শেষ রক্তদান' };
    return { contact: 'Contact', location: 'Location', lastDonation: 'Last donation' };
}

function sortDonorsByName(donors) {
    return [...donors].sort((a, b) =>
        String(a.fullName || a.name || '').localeCompare(String(b.fullName || b.name || ''), undefined, { sensitivity: 'base' })
    );
}

function formatDonorCard(donor, lang, { waitingOnly, namesOnly }) {
    const labels = getDonorFieldLabels(lang);
    const name = escapeHtml(String(donor.fullName || donor.name || 'Unknown'));
    const location = escapeHtml(String(donor.location || donor.area || donor.address || '').trim());
    const background = waitingOnly ? '#fff7ed' : '#f9fafb';
    const border = waitingOnly ? '#f97316' : '#dc2626';
    const details = [];
    if (!namesOnly) {
        const phone = isDonorPhoneHidden(donor)
            ? getHiddenPhoneLabel(lang)
            : formatPhoneForDisplay(donor.phone || donor.contact || 'N/A');
        details.push(`<div>📞 <strong>${labels.contact}:</strong> ${escapeHtml(phone)}</div>`);
    }
    if (location) details.push(`<div>📍 <strong>${labels.location}:</strong> ${location}</div>`);
    if (donor.lastDonateDate && !namesOnly) {
        const date = new Date(`${String(donor.lastDonateDate).slice(0, 10)}T00:00:00`);
        if (!Number.isNaN(date.getTime())) {
            details.push(`<div>🗓️ <strong>${labels.lastDonation}:</strong> ${date.toLocaleDateString('en-GB')}</div>`);
        }
    }
    return `<article style="background:${background};border-left:3px solid ${border}" class="chatbot-donor">
        <strong>${name}</strong>
        ${details.length ? `<div class="chatbot-donor-details">${details.join('')}</div>` : ''}
    </article>`;
}

function formatDonorResults(donors, bloodGroup, lang, options) {
    const group = escapeHtml(bloodGroup);
    if (!donors.length) {
        return inLanguage(lang,
            `The directory has no active <strong>${group}</strong> donor profiles.`,
            `তালিকায় <strong>${group}</strong> গ্রুপের কোনো সক্রিয় দাতা নেই।`,
            `Directory-te <strong>${group}</strong> group-er active donor profile nei.`);
    }

    const count = donors.length;
    const header = options.waitingOnly
        ? inLanguage(lang,
            `Last donation dates indicate a waiting period for these <strong>${group}</strong> profiles:`,
            `শেষ রক্তদানের তারিখ অনুযায়ী এই <strong>${group}</strong> দাতাদের অপেক্ষার সময় এখনও শেষ হয়নি:`,
            `Last donation date onujayi ei <strong>${group}</strong> donor-der waiting period ekhono shesh hoyni:`)
        : inLanguage(lang,
            `Found <strong>${count}</strong> <strong>${group}</strong> donor${count > 1 ? 's' : ''} in the directory:`,
            `<strong>${group}</strong> রক্তের গ্রুপে তালিকায় <strong>${count}</strong> জন দাতা পাওয়া গেছে:`,
            `<strong>${group}</strong> blood group e <strong>${count}</strong> jon donor directory-te paoa gese:`);
    const cards = sortDonorsByName(donors).slice(0, 5)
        .map(donor => formatDonorCard(donor, lang, options)).join('');
    const note = options.waitingOnly ? '' : inLanguage(lang,
        'Confirm availability with the donor and eligibility at the donation center.',
        'দাতার সঙ্গে কথা বলে পাওয়া যাবে কি না এবং কেন্দ্রের স্ক্রিনিংয়ে যোগ্যতা নিশ্চিত করুন।',
        'Donor-er sathe availability confirm korun; eligibility center-er screening-e confirm hobe.');
    return `<strong>${header}</strong>${cards}${note ? `<p class="chatbot-result-note">${note}</p>` : ''}`;
}

function chatLink(href, label) {
    return `<a class="chatbot-chip" href="${href}">${label}</a>`;
}

function formatDonorGroupPrompt(lang) {
    const prompt = inLanguage(lang, 'Which blood group do you need?', 'কোন রক্তের গ্রুপ দরকার?', 'Kon blood group lagbe?');
    const buttons = BLOOD_GROUPS.map(group =>
        `<button type="button" class="chatbot-chip" data-chat-group="${group}">${group}</button>`).join('');
    return `<strong>${prompt}</strong><div class="chatbot-actions" role="group" aria-label="${prompt}">${buttons}</div>`;
}

function formatRequestAction(intent, bloodGroup, lang) {
    if (intent === 'track') {
        const label = inLanguage(lang, 'Track request', 'আবেদন ট্র্যাক করুন', 'Request track korun');
        const instructions = inLanguage(lang,
            'Enter your Request ID on the tracking page for the latest status.',
            'সর্বশেষ অবস্থা জানতে ট্র্যাকিং পেজে আপনার Request ID দিন।',
            'Latest status jante tracking page-e apnar Request ID din.');
        return `<p>${instructions}</p><div class="chatbot-actions">${chatLink(getRequestHref() + '#track-request', label)}</div>`;
    }
    const label = inLanguage(lang, 'Open blood request form', 'রক্তের আবেদন ফর্ম খুলুন', 'Blood request form khulun');
    const instructions = inLanguage(lang,
        'Submit the request on the form so the club can review it. Save the Request ID to track it later.',
        'ক্লাবের পর্যালোচনার জন্য ফর্মে আবেদন জমা দিন। পরে ট্র্যাক করতে Request ID সংরক্ষণ করুন।',
        'Club-er review-er jonno form-e request submit korun. Pore track korte Request ID save korun.');
    return `<p>${instructions}</p><div class="chatbot-actions">${chatLink(getRequestHref(bloodGroup), label)}</div>`;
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

async function getDonorReply(bloodGroup, question, lang) {
    const searchLabel = inLanguage(lang, 'Open donor directory', 'দাতার তালিকা খুলুন', 'Donor list khulun');
    const requestLabel = inLanguage(lang, 'Request blood', 'রক্তের আবেদন', 'Blood request korun');
    const actions = `<div class="chatbot-actions">
        ${chatLink(getSearchHref(bloodGroup), searchLabel)}
        ${chatLink(getRequestHref(bloodGroup), requestLabel)}
    </div>`;
    let donors = state.donorsList;
    try {
        if (!donors?.length) donors = await readPublicRecords('donors?activeOnly=true');
    } catch {
        const message = inLanguage(lang,
            'I couldn’t load the donor directory. Try opening it directly or submit a blood request.',
            'দাতার তালিকা লোড করা যায়নি। সরাসরি তালিকাটি খুলুন অথবা রক্তের আবেদন করুন।',
            'Donor list load hoyni. List-ta directly khulun ba blood request korun.');
        return message + actions;
    }
    const active = donors.filter(donor => donor && isDonorActive(donor) &&
        normalizeBloodGroup(donor.bloodGroup || donor.blood || donor.blood_group) === bloodGroup);
    const dateMatches = active.filter(donor => isDonorEligible(donor.lastDonateDate));
    const result = formatDonorResults(dateMatches.length ? dateMatches : active, bloodGroup, lang, {
        waitingOnly: !dateMatches.length,
        namesOnly: wantsNameOnly(question)
    });
    return result + actions;
}

const SITE_LINKS = {
    about: getPageHref('about.html'),
    guide: getPageHref('donationGuide.html'),
    events: getPageHref('events.html'),
    join: getPageHref('join.html'),
    search: getPageHref('search.html'),
    profile: getPageHref('profile.html'),
    contact: getContactHref()
};
const KNOWLEDGE_BASE = [
    
    { keywords: ['hello', 'hi', 'hey', 'good morning', 'good evening', 'good night', 'howdy', 'sup', 'yo'],
      answer: 'Hello! 👋 I\'m your Blood Donation Assistant. I can help you with blood donation info — eligibility, blood types, preparation tips, health advice, and much more. Ask me anything!',
            answerBn: 'হ্যালো! 👋 আমি আপনার রক্তদান সহকারী। আমি রক্তদান সম্পর্কে সাহায্য করতে পারি — যোগ্যতা, রক্তের গ্রুপ, প্রস্তুতির টিপস, স্বাস্থ্য পরামর্শ এবং আরও অনেক কিছু। যেকোনো প্রশ্ন করুন!',
            answerBl: 'Hi! 👋 Ami Blood Donation Assistant. Blood donation info, eligibility, blood group, preparation tips, health advice—sob niye help korte pari. Je kono question korun!' },
    { keywords: ['assalamu', 'salam', 'আসসালামু', 'সালাম', 'ওয়ালাইকুম'],
      answer: 'Wa Alaikum Assalam! 🙏 I\'m your Blood Donation Assistant. How can I help you today?',
            answerBn: 'ওয়ালাইকুম আসসালাম! 🙏 আমি আপনার রক্তদান সহকারী। আজ কীভাবে সাহায্য করতে পারি?',
            answerBl: 'Walaikum assalam! 🙏 Ami Blood Donation Assistant. Aj kivabe help korte pari?' },
    { keywords: ['হ্যালো', 'হাই', 'হেই', 'শুভ সকাল', 'শুভ সন্ধ্যা', 'কেমন আছ', 'কেমন আছেন', 'কি খবর', 'কি অবস্থা'],
      answer: 'Hello! 👋 I\'m your Blood Donation Assistant. How can I assist you?',
            answerBn: 'হ্যালো! 👋 আমি আপনার রক্তদান সহকারী। কীভাবে সাহায্য করতে পারি?',
            answerBl: 'Hello! 👋 Ami Blood Donation Assistant. Kivabe help korte pari?' },
    { keywords: ['how are you', 'how r u', 'hows it going', 'whats up'],
      answer: 'I\'m doing great, thanks for asking! 😊 I\'m always ready to help with blood donation questions. What would you like to know?',
            answerBn: 'আমি ভালো আছি, ধন্যবাদ! 😊 রক্তদান সম্পর্কে যেকোনো প্রশ্ন করুন।',
            answerBl: 'Bhalo achi, thanks! 😊 Blood donation niye je kono question thakle bolun.' },
    { keywords: ['ভালো আছি', 'ভাল আছি', 'আলহামদুলিল্লাহ'],
      answer: 'Great to hear! How can I help you with blood donation today?',
            answerBn: 'শুনে ভালো লাগলো! আজ রক্তদান নিয়ে কী জানতে চান?',
            answerBl: 'Shune bhalo laglo! Aj blood donation niye ki jante chan?' },

        
        { keywords: ['who are you', 'who r u', 'who are u', 'আপনি কে', 'তুমি কে', 'কে তুমি'],
            answer: 'I am BAUET Blood Donation Assistant.',
            answerBn: 'আমি BAUET Blood Donation Assistant।',
            answerBl: 'Ami BAUET Blood Donation Assistant.' },
        { keywords: ['what can you do', 'what do you do', 'can you do', 'আপনি কি করতে পারেন', 'তুমি কি করতে পারো'],
            answer: 'I can help with donor search, blood donation information, and website guidance.',
            answerBn: 'আমি ডোনার খোঁজা, রক্তদান সম্পর্কিত তথ্য এবং ওয়েবসাইট নির্দেশনায় সাহায্য করতে পারি।',
            answerBl: 'Ami donor search, blood donation info ebong website guidance e help korte pari.' },

    
    { keywords: ['thank', 'thanks', 'thx', 'ty', 'appreciate'],
      answer: 'You\'re welcome! 😊 If you have more questions about blood donation, feel free to ask. Remember — every donation can save up to 3 lives! ❤️',
            answerBn: 'স্বাগতম! 😊 রক্তদান নিয়ে আরও প্রশ্ন থাকলে জিজ্ঞাসা করুন। মনে রাখবেন — একটি রক্তদানে ৩টি জীবন বাঁচতে পারে! ❤️',
            answerBl: 'Welcome! 😊 Blood donation niye aro question thakle bolun. Mone rakhben—ekta donation diye 3 ta jibon bachte pare! ❤️' },
    { keywords: ['ধন্যবাদ', 'ধন্যবাদ', 'শুক্রিয়া', 'জাযাকাল্লাহ'],
      answer: 'You\'re welcome! ❤️',
            answerBn: 'আপনাকেও ধন্যবাদ! 😊 রক্তদান নিয়ে আরও কিছু জানতে চাইলে নির্দ্বিধায় জিজ্ঞাসা করুন। ❤️',
            answerBl: 'Apnakeo thanks! 😊 Blood donation niye aro kichu jante chaile nirdidhay bolun. ❤️' },

    
    { keywords: ['who can donate', 'eligible', 'eligibility', 'can i donate', 'requirements', 'criteria', 'qualify'],
    answer: 'Generally, anyone aged 18–65, weighing at least 50 kg (110 lbs), and in good health can donate blood. You must not have donated within the last 4 months. Conditions like recent surgery, pregnancy, certain medications, or chronic illnesses may temporarily or permanently defer you.',
    answerBn: 'সাধারণত ১৮-৬৫ বছর বয়সী, কমপক্ষে ৫০ কেজি ওজনের এবং সুস্থ যেকোনো ব্যক্তি রক্তদান করতে পারেন। শেষ রক্তদানের পর কমপক্ষে ৪ মাস অপেক্ষা করতে হবে। সাম্প্রতিক অস্ত্রোপচার, গর্ভাবস্থা, কিছু ওষুধ বা দীর্ঘস্থায়ী রোগ সাময়িক বা স্থায়ীভাবে বাধা হতে পারে।',
    answerBl: 'Generally 18-65 age, weight 50kg+, ebong healthy hole blood donate kora jay. Last donation theke 4 months gap lagbe. Surgery/pregnancy/medication/long-term illness thakle temporarily wait korte hoy.' },
    { keywords: ['কে দিতে পারে', 'যোগ্যতা', 'রক্তদান করতে পারব', 'রক্ত দিতে পারবো', 'আমি কি দিতে পারি', 'কি কি লাগে', 'শর্ত'],
    answer: 'Anyone aged 18-65, at least 50 kg, and in good health can donate. Must wait 4 months between whole blood donations.',
    answerBn: '১৮-৬৫ বছর বয়সী, কমপক্ষে ৫০ কেজি ওজনের এবং সুস্থ যেকোনো ব্যক্তি রক্তদান করতে পারেন। দুটি রক্তদানের মধ্যে কমপক্ষে ৪ মাস বিরতি থাকতে হবে।' },

    
    { keywords: ['blood type', 'blood group', 'types of blood', 'how many blood groups', 'blood groups list'],
      answer: 'There are 8 main blood types: A+, A-, B+, B-, O+, O-, AB+, AB-. These are determined by the ABO system and the Rh factor. O- is the universal donor (can give to all), and AB+ is the universal recipient (can receive from all).',
            answerBn: '৮টি প্রধান রক্তের গ্রুপ আছে: A+, A-, B+, B-, O+, O-, AB+, AB-। এগুলো ABO সিস্টেম এবং Rh ফ্যাক্টর দ্বারা নির্ধারিত হয়। O- হলো সার্বজনীন দাতা (সবাইকে দিতে পারে) এবং AB+ হলো সার্বজনীন গ্রহীতা (সবার থেকে নিতে পারে)।',
            answerBl: '8 ta main blood group: A+, A-, B+, B-, O+, O-, AB+, AB-. O- universal donor, AB+ universal recipient.' },
    { keywords: ['রক্তের গ্রুপ', 'ব্লাড গ্রুপ', 'কত ধরনের রক্ত', 'গ্রুপ কয়টি', 'রক্তের প্রকার'],
      answer: 'There are 8 blood types: A+, A-, B+, B-, O+, O-, AB+, AB-.',
      answerBn: '৮টি প্রধান রক্তের গ্রুপ: A+, A-, B+, B-, O+, O-, AB+, AB-। O- সার্বজনীন দাতা এবং AB+ সার্বজনীন গ্রহীতা।' },

    
    { keywords: ['how often', 'frequency', 'how many times', 'gap between', 'interval', 'কতদিন পর', 'কতবার', 'বিরতি'],
    answer: 'You can donate whole blood every 4 months. Platelet donations can be made every 7 days, up to 24 times a year. Double red cell donations can be made every 168 days.',
    answerBn: 'প্রতি ৪ মাস পর পর সম্পূর্ণ রক্তদান করা যায়। প্লেটলেট দান প্রতি ৭ দিনে করা যায়, বছরে সর্বোচ্চ ২৪ বার। ডাবল রেড সেল দান প্রতি ১৬৮ দিনে করা যায়।' },

    
    { keywords: ['benefits', 'why donate', 'advantage', 'good for health', 'healthy', 'কেন দেব', 'উপকারিতা', 'সুবিধা', 'লাভ'],
      answer: 'Blood donation has many benefits: saves up to 3 lives per donation, stimulates new blood cell production, reduces iron overload, provides a free health checkup, may lower heart disease risk, and gives a great sense of fulfillment! 💪',
      answerBn: 'রক্তদানের অনেক উপকারিতা রয়েছে: একটি দানে ৩টি জীবন বাঁচে, নতুন রক্তকোষ তৈরি হয়, অতিরিক্ত আয়রন কমে, বিনামূল্যে স্বাস্থ্য পরীক্ষা হয়, হৃদরোগের ঝুঁকি কমতে পারে এবং মানসিক প্রশান্তি পাওয়া যায়! 💪' },

    
    { keywords: ['prepare', 'before donat', 'preparation', 'what to do before', 'tips before', 'প্রস্তুতি', 'কি করব আগে', 'দানের আগে'],
      answer: 'Before donating: 1) Eat a healthy meal 2-3 hours before, 2) Drink plenty of water (at least 500ml extra), 3) Avoid fatty foods, 4) Get good sleep, 5) Bring a valid ID, 6) Wear comfortable clothing. Avoid alcohol for 24 hours.',
            answerBn: 'রক্তদানের আগে: ১) ২-৩ ঘণ্টা আগে পুষ্টিকর খাবার খান, ২) প্রচুর পানি পান করুন (কমপক্ষে ৫০০মিলি অতিরিক্ত), ৩) চর্বিযুক্ত খাবার এড়িয়ে চলুন, ৪) ভালো ঘুম নিন, ৫) বৈধ পরিচয়পত্র নিন, ৬) আরামদায়ক পোশাক পরুন। ২৪ ঘণ্টা আগে মদ্যপান এড়িয়ে চলুন।',
            answerBl: 'Donation er age: 2-3 ghonta age bhalo khabar, extra pani, fatty food avoid, bhalo ghum, valid ID, comfortable dress. Alcohol 24 ghonta avoid.' },
    { keywords: ['donation tips', 'blood donation tips', 'donation advice', 'give me tips', 'tips for donation', 'tips', 'রক্তদানের টিপস', 'পরামর্শ'],
      answer: 'Here are some practical donation tips: 1) Sleep well the night before, 2) Eat a balanced meal 2-3 hours before donating, 3) Drink extra water, 4) Avoid oily food and alcohol, 5) Wear a shirt with sleeves that roll up easily, 6) Rest for 10-15 minutes after donating, 7) Drink fluids and avoid heavy exercise for the rest of the day.',
            answerBn: 'রক্তদানের জন্য কিছু দরকারি টিপস: ১) আগের রাতে ভালো ঘুমান, ২) দানের ২-৩ ঘণ্টা আগে হালকা ও পুষ্টিকর খাবার খান, ৩) বেশি পানি পান করুন, ৪) তেলযুক্ত খাবার ও অ্যালকোহল এড়িয়ে চলুন, ৫) সহজে গোটানো যায় এমন জামা পরুন, ৬) দানের পর ১০-১৫ মিনিট বিশ্রাম নিন, ৭) সারা দিন বেশি তরল পান করুন এবং ভারী ব্যায়াম এড়িয়ে চলুন।',
            answerBl: 'Donation er jonno kichu useful tips: 1) Age raat e bhalo ghum, 2) 2-3 ghonta age healthy khabar, 3) Beshi pani, 4) Oily food ar alcohol avoid, 5) Easy sleeve er dress porun, 6) Donation er por 10-15 min rest, 7) Sara din fluid nin ar heavy exercise avoid korun.' },

    
    { keywords: ['after donat', 'post donation', 'after giving blood', 'side effects', 'what to do after', 'দানের পরে', 'পরে কি করব', 'পার্শ্বপ্রতিক্রিয়া'],
      answer: 'After donating: 1) Rest 10-15 minutes, 2) Drink extra fluids for 24-48 hours, 3) Avoid heavy lifting for 24 hours, 4) Keep bandage on for 4+ hours, 5) Eat iron-rich foods. Minor dizziness is normal and temporary.',
            answerBn: 'রক্তদানের পরে: ১) ১০-১৫ মিনিট বিশ্রাম নিন, ২) ২৪-৪৮ ঘণ্টা বেশি তরল পান করুন, ৩) ২৪ ঘণ্টা ভারী কাজ এড়িয়ে চলুন, ৪) ব্যান্ডেজ ৪+ ঘণ্টা রাখুন, ৫) আয়রন সমৃদ্ধ খাবার খান। হালকা মাথা ঘোরা স্বাভাবিক এবং সাময়িক।',
            answerBl: 'Donation er pore 10-15 min rest, 24-48 ghonta beshi pani, 24 ghonta heavy lifting avoid, bandage 4+ hour, iron-rich food. Halka dizziness normal.' },

    
    { keywords: ['how long', 'duration', 'time take', 'how much time', 'কতক্ষণ', 'সময় লাগে'],
      answer: 'The actual blood draw takes about 8-10 minutes. Including registration, screening, and rest, the whole process takes about 45-60 minutes.',
      answerBn: 'প্রকৃত রক্ত নেওয়া হয় ৮-১০ মিনিটে। নিবন্ধন, পরীক্ষা এবং বিশ্রামসহ পুরো প্রক্রিয়ায় প্রায় ৪৫-৬০ মিনিট সময় লাগে।' },

    
    { keywords: ['pain', 'hurt', 'painful', 'needle', 'does it hurt', 'ব্যথা', 'কষ্ট', 'সুই', 'ব্যথা হয়'],
      answer: 'You\'ll feel a brief pinch when the needle is inserted, but it\'s generally not painful. Most donors say it\'s much easier than expected! If you feel discomfort, let the staff know immediately.',
      answerBn: 'সুই ঢোকানোর সময় সামান্য চিমটির মতো লাগবে, কিন্তু সাধারণত ব্যথা হয় না। বেশিরভাগ দাতা বলেন এটি তাদের ধারণার চেয়ে অনেক সহজ! অস্বস্তি হলে কর্মীদের জানান।' },

    
    { keywords: ['universal donor', 'universal recipient', 'O negative', 'AB positive', 'সার্বজনীন দাতা', 'সার্বজনীন গ্রহীতা'],
      answer: 'O- (O negative) is the universal donor — can give red blood cells to anyone. AB+ (AB positive) is the universal recipient — can receive from any blood type. In emergencies, O- is used when the patient\'s blood type is unknown.',
      answerBn: 'O- (ও নেগেটিভ) হলো সার্বজনীন দাতা — যেকোনো রক্তের গ্রুপকে দিতে পারে। AB+ (এবি পজিটিভ) হলো সার্বজনীন গ্রহীতা — যেকোনো গ্রুপ থেকে নিতে পারে। জরুরি অবস্থায় রোগীর গ্রুপ অজানা থাকলে O- ব্যবহার হয়।' },

    
    { keywords: ['compatible', 'compatibility', 'who can receive', 'who can give', 'matching', 'সামঞ্জস্য', 'কে কাকে দিতে পারে', 'ম্যাচিং'],
      answer: 'O- can give to all; O+ to A+, B+, AB+, O+; A- to A+, A-, AB+, AB-; A+ to A+, AB+; B- to B+, B-, AB+, AB-; B+ to B+, AB+; AB- to AB+, AB-; AB+ to AB+ only.',
      answerBn: 'O- সবাইকে দিতে পারে; O+ দিতে পারে A+, B+, AB+, O+ কে; A- দিতে পারে A+, A-, AB+, AB- কে; A+ দিতে পারে A+, AB+ কে; B- দিতে পারে B+, B-, AB+, AB- কে; B+ দিতে পারে B+, AB+ কে; AB- দিতে পারে AB+, AB- কে; AB+ শুধু AB+ কে।' },

    
    { keywords: ['platelet', 'plasma', 'types of donation', 'donation types', 'component', 'প্লেটলেট', 'প্লাজমা', 'দানের ধরন'],
      answer: 'Types: 1) Whole Blood — most common, 8-10 min. 2) Platelets (Apheresis) — for cancer patients, ~2 hours. 3) Plasma — for burn/trauma patients. 4) Double Red Cells — collects twice the red cells.',
      answerBn: 'প্রকারভেদ: ১) সম্পূর্ণ রক্ত — সবচেয়ে সাধারণ, ৮-১০ মিনিট। ২) প্লেটলেট — ক্যান্সার রোগীদের জন্য, ~২ ঘণ্টা। ৩) প্লাজমা — পোড়া/ট্রমা রোগীদের জন্য। ৪) ডাবল রেড সেল — দ্বিগুণ লোহিত কণিকা সংগ্রহ।' },

    
    { keywords: ['iron', 'hemoglobin', 'anemia', 'low iron', 'আয়রন', 'হিমোগ্লোবিন', 'রক্তস্বল্পতা'],
      answer: 'Hemoglobin is checked before every donation. Men need at least 13 g/dL; women 12.5 g/dL. Eat iron-rich foods (red meat, spinach, beans, fortified cereals) and vitamin C to maintain levels.',
      answerBn: 'প্রতিবার দানের আগে হিমোগ্লোবিন পরীক্ষা করা হয়। পুরুষদের কমপক্ষে ১৩ g/dL এবং মহিলাদের ১২.৫ g/dL প্রয়োজন। আয়রন সমৃদ্ধ খাবার (মাংস, পালং শাক, ডাল) এবং ভিটামিন সি খান।' },

    
    { keywords: ['tattoo', 'piercing', 'can i donate with tattoo', 'ট্যাটু', 'পিয়ার্সিং'],
      answer: 'You can donate if your tattoo/piercing was done at a regulated facility with sterile equipment. Some banks require a 3-12 month wait. Check with your local blood bank.',
      answerBn: 'জীবাণুমুক্ত সরঞ্জাম দিয়ে নিয়ন্ত্রিত জায়গায় ট্যাটু/পিয়ার্সিং করা হলে রক্তদান করতে পারবেন। কিছু রক্ত ব্যাংক ৩-১২ মাস অপেক্ষা চায়। স্থানীয় রক্ত ব্যাংকে জিজ্ঞাসা করুন।' },

    
    { keywords: ['medication', 'medicine', 'drugs', 'on medication', 'ওষুধ', 'মেডিসিন', 'ঔষধ খেলে'],
      answer: 'Many medications are fine. Blood thinners (aspirin — wait 48 hrs), antibiotics (wait till course ends), Accutane (1 month wait) may require deferral. Always disclose all medications.',
      answerBn: 'অনেক ওষুধ চলাকালীন দান করা যায়। রক্ত পাতলা করার ওষুধ (অ্যাসপিরিন — ৪৮ ঘণ্টা অপেক্ষা), অ্যান্টিবায়োটিক (কোর্স শেষ হওয়া পর্যন্ত অপেক্ষা) বাধা হতে পারে। সব ওষুধের কথা জানান।' },

        
        { keywords: ['blood pressure', 'high bp', 'low bp', 'hypertension', 'hypotension', 'pressure', 'bp', 'রক্তচাপ', 'প্রেশার', 'উচ্চ রক্তচাপ', 'লো রক্তচাপ', 'হাই প্রেসার', 'লো প্রেসার'],
            answer: 'If your blood pressure is well controlled and you feel fine, you can usually donate. Very high or very low BP, dizziness, or recent medication changes mean you should wait. Always tell the staff about your BP history and medicines.',
            answerBn: 'রক্তচাপ নিয়ন্ত্রণে থাকলে এবং আপনি ভালো বোধ করলে সাধারণত রক্তদান করা যায়। খুব বেশি বা খুব কম চাপ, মাথা ঘোরা বা নতুন ওষুধ শুরু করলে অপেক্ষা করা ভালো। স্টাফকে অবশ্যই BP ইতিহাস ও ওষুধ জানান।' },

        
        { keywords: ['period', 'menstruation', 'mens', 'monthly cycle', 'মাসিক', 'পিরিয়ড', 'মাসিক চলছে', 'মেনস্ট্রুয়েশন'],
            answer: 'You can donate during your period if you feel well and your hemoglobin is okay. If you have heavy bleeding, severe pain, or feel weak, wait until you recover.',
            answerBn: 'মাসিক চলাকালীন ভালো লাগলে এবং হিমোগ্লোবিন ঠিক থাকলে রক্তদান করা যায়। বেশি রক্তপাত, তীব্র ব্যথা বা দুর্বলতা থাকলে সেরে ওঠার পরে দিন।' },

        
        { keywords: ['fever', 'infection', 'flu', 'cold', 'viral', 'dengue', 'typhoid', 'malaria', 'hepatitis', 'jaundice', 'জ্বর', 'ইনফেকশন', 'ডেঙ্গু', 'টাইফয়েড', 'ম্যালেরিয়া', 'হেপাটাইটিস', 'জন্ডিস', 'ভাইরাল'],
            answer: 'Do not donate while you have fever or infection. Donate only after you are fully recovered and off antibiotics. For dengue, typhoid, malaria, or hepatitis, blood banks often require a longer wait — check with your local blood bank.',
            answerBn: 'জ্বর/ইনফেকশন থাকলে রক্তদান করবেন না। সম্পূর্ণ সুস্থ হয়ে এবং অ্যান্টিবায়োটিক শেষ হওয়ার পরে দান করুন। ডেঙ্গু/টাইফয়েড/ম্যালেরিয়া/হেপাটাইটিস হলে অনেক ক্ষেত্রে দীর্ঘ বিরতি লাগে — স্থানীয় ব্লাড ব্যাংকের নিয়ম জেনে নিন।' },

        
        { keywords: ['surgery', 'operation', 'dental', 'tooth extraction', 'procedure', 'অপারেশন', 'সার্জারি', 'ডেন্টাল', 'দাঁত তোলা', 'প্রসিডিউর'],
            answer: 'After surgery or dental procedures, wait until the wound is fully healed and you are off antibiotics or pain medicines. The waiting period depends on the procedure — ask your doctor or blood bank.',
            answerBn: 'অপারেশন বা ডেন্টাল কাজের পরে ক্ষত সম্পূর্ণ শুকানো এবং অ্যান্টিবায়োটিক/পেইনকিলার শেষ হলে দান করুন। অপেক্ষার সময় অপারেশনের ধরন অনুযায়ী ভিন্ন — ডাক্তার বা ব্লাড ব্যাংকে জেনে নিন।' },

        
        { keywords: ['how much blood', 'how many ml', 'amount of blood', 'blood volume', 'কত মিলি', 'কত রক্ত', 'পরিমাণ', 'রক্তের পরিমাণ'],
            answer: 'A typical donation is about 350–450 ml depending on your weight and local guidelines. It is safe for healthy donors, and your body replaces the volume quickly.',
            answerBn: 'সাধারণত ৩৫০–৪৫০ মি.লি. রক্ত নেওয়া হয় (ওজন ও নিয়ম অনুযায়ী)। সুস্থ দাতার জন্য এটি নিরাপদ এবং শরীর দ্রুত পূরণ করে।' },

        
        { keywords: ['safe', 'risk', 'infection risk', 'needle safety', 'sterile', 'নিরাপদ', 'ঝুঁকি', 'ইনফেকশন ঝুঁকি', 'সুই', 'নিডল'],
            answer: 'Blood donation is very safe. Single-use sterile needles are used and cannot be reused. Most people feel fine; minor dizziness can happen and goes away with rest and fluids.',
            answerBn: 'রক্তদান অত্যন্ত নিরাপদ। একবার ব্যবহারযোগ্য জীবাণুমুক্ত সূঁচ ব্যবহার করা হয় এবং পুনঃব্যবহার হয় না। বেশিরভাগ মানুষ ঠিক থাকেন; সামান্য মাথা ঘোরা হলে বিশ্রাম ও পানি পান করলে ঠিক হয়ে যায়।' },

    
    { keywords: ['diabetes', 'diabetic', 'sugar', 'ডায়াবেটিস', 'সুগার', 'বহুমূত্র'],
      answer: 'Diabetics can usually donate if their condition is well-controlled. Both Type 1 and Type 2 may be eligible. Blood sugar should be normal at donation time. Insulin alone doesn\'t disqualify.',
      answerBn: 'ডায়াবেটিস নিয়ন্ত্রণে থাকলে সাধারণত রক্তদান করা যায়। টাইপ ১ ও টাইপ ২ উভয়ই যোগ্য হতে পারেন। দানের সময় রক্তের সুগার স্বাভাবিক থাকতে হবে। ইনসুলিন নেওয়া বাধা নয়।' },

    
    { keywords: ['pregnancy', 'pregnant', 'breastfeeding', 'nursing', 'গর্ভবতী', 'গর্ভাবস্থা', 'বুকের দুধ', 'স্তন্যদান'],
      answer: 'Pregnant women cannot donate. Wait at least 6 weeks after giving birth. Breastfeeding mothers are generally eligible, but best to wait until baby is 6 months old.',
      answerBn: 'গর্ভবতী মহিলারা রক্তদান করতে পারবেন না। প্রসবের পর কমপক্ষে ৬ সপ্তাহ অপেক্ষা করুন। স্তন্যদানকারী মায়েরা সাধারণত যোগ্য, তবে শিশুর ৬ মাস বয়স পর্যন্ত অপেক্ষা করা ভালো।' },

    
    { keywords: ['storage', 'shelf life', 'how long blood stored', 'expiry', 'সংরক্ষণ', 'কতদিন রাখা যায়', 'মেয়াদ'],
      answer: 'Whole blood: 42 days refrigerated. Platelets: 5 days (room temp). Plasma: up to 1 year frozen. Red blood cells: up to 10 years frozen.',
      answerBn: 'সম্পূর্ণ রক্ত: ফ্রিজে ৪২ দিন। প্লেটলেট: ৫ দিন (ঘরের তাপমাত্রায়)। প্লাজমা: হিমায়িত অবস্থায় ১ বছর পর্যন্ত। লোহিত কণিকা: হিমায়িত অবস্থায় ১০ বছর পর্যন্ত।' },

    
    { keywords: ['covid', 'coronavirus', 'vaccination', 'vaccine', 'কোভিড', 'করোনা', 'টিকা', 'ভ্যাকসিন'],
      answer: 'You can donate after most COVID-19 vaccines with no waiting period (Pfizer, Moderna, AstraZeneca). After COVID infection, wait 14 days after symptoms fully resolve.',
      answerBn: 'বেশিরভাগ কোভিড-১৯ টিকা নেওয়ার পর অপেক্ষা ছাড়াই রক্তদান করা যায়। কোভিড সংক্রমণের পর লক্ষণ সম্পূর্ণ সেরে যাওয়ার ১৪ দিন পর দান করতে পারবেন।' },

    
    { keywords: ['weight', 'minimum weight', 'how heavy', 'ওজন', 'কত কেজি', 'ন্যূনতম ওজন'],
      answer: 'Minimum weight is typically 50 kg (110 lbs). This ensures enough blood volume to safely donate ~450-500 ml.',
            answerBn: 'ন্যূনতম ওজন সাধারণত ৫০ কেজি (১১০ পাউন্ড)। এটি নিরাপদে ~৪৫০-৫০০ মিলি রক্তদানের জন্য পর্যাপ্ত রক্তের পরিমাণ নিশ্চিত করে।',
            answerBl: 'Minimum weight typically 50kg. Eta safe bhabe ~450-500ml blood donate korar jonno enough volume ensure kore.' },

    
    { keywords: ['age', 'minimum age', 'maximum age', 'how old', 'age limit', 'বয়স', 'কত বছর', 'বয়সসীমা'],
      answer: 'Minimum age: 18 years (16-17 with parental consent in some places). Upper limit: usually 65, some places have no upper limit if healthy.',
            answerBn: 'ন্যূনতম বয়স: ১৮ বছর (কিছু জায়গায় ১৬-১৭ অভিভাবকের সম্মতিতে)। সর্বোচ্চ বয়স: সাধারণত ৬৫, কিছু জায়গায় সুস্থ থাকলে সীমা নেই।',
            answerBl: 'Minimum age 18 (kichu jaygay 16-17 parental consent). Upper limit usually 65, healthy hole kichu place e limit nai.' },

    
    { keywords: ['emergency', 'urgent', 'need blood', 'blood needed', 'জরুরি', 'রক্ত দরকার', 'রক্ত লাগবে', 'রক্ত প্রয়োজন'],
      answer: 'In emergencies: 1) Contact nearest hospital blood bank, 2) Use our "Search Donors" page to find donors by blood group, 3) Share on social media, 4) Contact local blood donation organizations.',
            answerBn: 'জরুরি অবস্থায়: ১) নিকটস্থ হাসপাতালের ব্লাড ব্যাংকে যোগাযোগ করুন, ২) আমাদের "ডোনার খুঁজুন" পেজে রক্তের গ্রুপ অনুযায়ী দাতা খুঁজুন, ৩) সোশ্যাল মিডিয়ায় শেয়ার করুন, ৪) স্থানীয় রক্তদান সংগঠনে যোগাযোগ করুন।',
            answerBl: 'Emergency hole: 1) Nearest hospital blood bank e contact, 2) "Search Donors" page diye donor khujen, 3) Social media te share, 4) Local blood donation org e contact.' },

    
    { keywords: ['motivation', 'inspire', 'why should i', 'scared', 'nervous', 'fear', 'ভয়', 'উৎসাহ', 'অনুপ্রেরণা', 'কেন করব', 'ভয় লাগে'],
      answer: 'Every 2 seconds, someone needs blood. One donation saves up to 3 lives! 🩸 There\'s no substitute for human blood. By donating, you become a hero to a patient waiting for a chance to live. Your small act of courage creates a huge impact. Be brave, be a donor! 💪❤️',
      answerBn: 'প্রতি ২ সেকেন্ডে কারো রক্তের প্রয়োজন হয়। একটি দানে ৩টি জীবন বাঁচে! 🩸 মানুষের রক্তের কোনো বিকল্প নেই। রক্তদান করে আপনি একজন রোগীর জন্য আশার আলো হয়ে উঠবেন। আপনার ছোট সাহসী পদক্ষেপ বিশাল প্রভাব ফেলে। সাহসী হোন, রক্তদাতা হোন! 💪❤️' },

    
    { keywords: ['smoke', 'smoking', 'cigarette', 'ধূমপান', 'সিগারেট'],
      answer: 'Smokers can donate blood! Just avoid smoking for at least 1 hour before and after donation. This helps your body recover better.',
      answerBn: 'ধূমপায়ীরা রক্তদান করতে পারেন! শুধু দানের কমপক্ষে ১ ঘণ্টা আগে ও পরে ধূমপান এড়িয়ে চলুন। এটি শরীরের পুনরুদ্ধারে সাহায্য করে।' },

    
    { keywords: ['food', 'diet', 'eat', 'nutrition', 'what to eat', 'খাবার', 'কি খাব', 'খাদ্য', 'পুষ্টি'],
      answer: 'Before donation: eat iron-rich foods (red meat, spinach, lentils, beans). After: drink juice, eat snacks, have iron-rich meals. Avoid fatty foods before donating. Stay hydrated! 🥤',
      answerBn: 'দানের আগে: আয়রন সমৃদ্ধ খাবার খান (মাংস, পালং শাক, ডাল, শিম)। পরে: জুস পান করুন, স্ন্যাকস খান, আয়রন সমৃদ্ধ খাবার খান। দানের আগে চর্বিযুক্ত খাবার এড়িয়ে চলুন। পানি বেশি পান করুন! 🥤' },

    
    { keywords: ['what is blood donation', 'blood donation meaning', 'define', 'রক্তদান কি', 'রক্তদান কী', 'রক্তদান মানে'],
      answer: 'Blood donation is the voluntary act of giving your blood to help save others\' lives. The donated blood is used for transfusions, surgeries, accident victims, cancer patients, and people with blood disorders. It\'s one of the greatest gifts you can give! 🩸',
      answerBn: 'রক্তদান হলো অন্যের জীবন বাঁচাতে স্বেচ্ছায় নিজের রক্ত দেওয়ার মহৎ কাজ। দান করা রক্ত রক্ত সংযোজন, অস্ত্রোপচার, দুর্ঘটনার শিকার, ক্যান্সার রোগী এবং রক্তের রোগে আক্রান্তদের জন্য ব্যবহার হয়। এটি সবচেয়ে মূল্যবান উপহারগুলোর একটি! 🩸' },

    
        { keywords: ['this website', 'this site', 'blood donation community', 'your community', 'এই ওয়েবসাইট', 'এই সাইট', 'তোমাদের কমিউনিটি'],
            answer: 'BAUET BDC is a volunteer-driven platform that connects blood donors with patients in need. You can join as a donor, search for donors by blood group, view events, and get your donor card! Visit our Search page to find donors near you.',
      answerBn: 'ব্লাড ডোনেশন কমিউনিটি একটি স্বেচ্ছাসেবী প্ল্যাটফর্ম যা রক্তদাতা ও রোগীদের সংযুক্ত করে। আপনি দাতা হিসেবে যোগ দিতে পারেন, রক্তের গ্রুপ অনুযায়ী দাতা খুঁজতে পারেন, ইভেন্ট দেখতে পারেন এবং ডোনার কার্ড পেতে পারেন! আমাদের সার্চ পেজে দাতা খুঁজুন।' },

        { keywords: ['contact', 'email', 'phone', 'whatsapp', 'contact info', 'যোগাযোগ', 'ইমেইল', 'ফোন', 'হোয়াটসঅ্যাপ'],
            answer: `You can contact us via email: <a href="mailto:bauet.bdc@gmail.com">bauet.bdc@gmail.com</a> or phone: <a href="tel:+8801712460423">01712460423</a>. WhatsApp: <a href="https://wa.me/8801712460423" target="_blank" rel="noopener">Chat now</a>. You can also use the Contact section: <a href="${SITE_LINKS.contact}" style="color:#dc2626;font-weight:600">Contact</a>.`,
            answerBn: `আপনি ইমেইল করতে পারেন: <a href="mailto:bauet.bdc@gmail.com">bauet.bdc@gmail.com</a> অথবা ফোন করুন: <a href="tel:+8801712460423">01712460423</a>। WhatsApp: <a href="https://wa.me/8801712460423" target="_blank" rel="noopener">Chat now</a>। চাইলে Contact সেকশনও দেখতে পারেন: <a href="${SITE_LINKS.contact}" style="color:#dc2626;font-weight:600">Contact</a>।`,
            answerBl: `Email: <a href="mailto:bauet.bdc@gmail.com">bauet.bdc@gmail.com</a>, phone: <a href="tel:+8801712460423">01712460423</a>. WhatsApp: <a href="https://wa.me/8801712460423" target="_blank" rel="noopener">Chat now</a>. Contact section: <a href="${SITE_LINKS.contact}" style="color:#dc2626;font-weight:600">Contact</a>.` },

        { keywords: ['join', 'register', 'sign up', 'become donor', 'join donor', 'register donor', 'নিবন্ধন', 'রেজিস্টার', 'ডোনার হব', 'যোগ দিতে', 'দাতা হব'],
            answer: `To join as a donor, fill out the registration form here: <a href="${SITE_LINKS.join}" style="color:#dc2626;font-weight:600">Join as Donor</a>. After signup, you can manage your profile anytime.`,
            answerBn: `ডোনার হিসেবে যোগ দিতে এই ফর্মটি পূরণ করুন: <a href="${SITE_LINKS.join}" style="color:#dc2626;font-weight:600">Join as Donor</a>। রেজিস্ট্রেশনের পর প্রোফাইল সহজেই ম্যানেজ করতে পারবেন।`,
            answerBl: `Donor hote form fill korun: <a href="${SITE_LINKS.join}" style="color:#dc2626;font-weight:600">Join as Donor</a>. Signup er por profile manage korte parben.` },

        { keywords: ['search donor', 'find donor', 'donor search', 'donor list', 'ডোনার খুঁজ', 'রক্ত খুঁজ', 'সার্চ ডোনার'],
            answer: `You can search donors by blood group here: <a href="${SITE_LINKS.search}" style="color:#dc2626;font-weight:600">Search Donors</a>.`,
            answerBn: `রক্তের গ্রুপ অনুযায়ী ডোনার খুঁজতে এখানে যান: <a href="${SITE_LINKS.search}" style="color:#dc2626;font-weight:600">Search Donors</a>।`,
            answerBl: `Blood group diye donor search korte: <a href="${SITE_LINKS.search}" style="color:#dc2626;font-weight:600">Search Donors</a>.` },

        { keywords: ['events', 'blood camp', 'campaign', 'program', 'ইভেন্ট', 'ক্যাম্প', 'অনুষ্ঠান'],
            answer: `Upcoming donation events are listed here: <a href="${SITE_LINKS.events}" style="color:#dc2626;font-weight:600">Events</a>.`,
            answerBn: `আসন্ন রক্তদান ইভেন্টগুলো এখানে পাওয়া যাবে: <a href="${SITE_LINKS.events}" style="color:#dc2626;font-weight:600">Events</a>।` },

        { keywords: ['donation guide', 'how to donate', 'guideline', 'guide', 'নির্দেশনা', 'গাইড', 'কিভাবে রক্ত দিব'],
            answer: `See the full donation guide here: <a href="${SITE_LINKS.guide}" style="color:#dc2626;font-weight:600">Donation Guide</a>.`,
            answerBn: `রক্তদান সম্পর্কিত নির্দেশনা এখানে: <a href="${SITE_LINKS.guide}" style="color:#dc2626;font-weight:600">Donation Guide</a>।`,
            answerBl: `Donation guide er jonno: <a href="${SITE_LINKS.guide}" style="color:#dc2626;font-weight:600">Donation Guide</a>.` },

        { keywords: ['profile', 'update profile', 'edit profile', 'change info', 'প্রোফাইল', 'প্রোফাইল আপডেট', 'তথ্য পরিবর্তন'],
            answer: `You can update your donor profile after login here: <a href="${SITE_LINKS.profile}" style="color:#dc2626;font-weight:600">My Profile</a>.`,
            answerBn: `লগইন করার পরে আপনার প্রোফাইল আপডেট করুন এখানে: <a href="${SITE_LINKS.profile}" style="color:#dc2626;font-weight:600">My Profile</a>।` },

        { keywords: ['certificate', 'donor card', 'id card', 'সার্টিফিকেট', 'ডোনার কার্ড', 'আইডি কার্ড'],
            answer: `After login, you can generate your certificate or donor card from your profile: <a href="${SITE_LINKS.profile}" style="color:#dc2626;font-weight:600">My Profile</a>.`,
            answerBn: `লগইন করার পরে আপনার সার্টিফিকেট বা ডোনার কার্ড প্রোফাইল থেকে জেনারেট করতে পারবেন: <a href="${SITE_LINKS.profile}" style="color:#dc2626;font-weight:600">My Profile</a>।` },

        { keywords: ['feedback', 'suggestion', 'complain', 'message', 'মতামত', 'ফিডব্যাক', 'পরামর্শ', 'অভিযোগ'],
            answer: 'You can share feedback from the footer button “Share Feedback” on any page, or email us at <a href="mailto:bauet.bdc@gmail.com">bauet.bdc@gmail.com</a>.',
            answerBn: 'যেকোনো পেজের ফুটারে থাকা “Share Feedback” বাটন থেকে মতামত দিতে পারেন, অথবা ইমেইল করুন <a href="mailto:bauet.bdc@gmail.com">bauet.bdc@gmail.com</a>।' },

        { keywords: ['login', 'sign in', 'forgot password', 'reset password', 'পাসওয়ার্ড ভুলে', 'লগইন', 'সাইন ইন', 'পাসওয়ার্ড রিসেট'],
            answer: 'Click the Login button in the header and use “Forgot Password?” if needed. A reset link will be sent to your email.',
            answerBn: 'হেডারের Login বাটনে ক্লিক করুন এবং দরকার হলে “Forgot Password?” ব্যবহার করুন। আপনার ইমেইলে রিসেট লিংক পাঠানো হবে।' },

    
    { keywords: ['bye', 'goodbye', 'see you', 'বিদায়', 'আবার দেখা হবে', 'যাই'],
      answer: 'Goodbye! Take care and remember — donating blood saves lives! See you soon! 👋❤️',
      answerBn: 'বিদায়! ভালো থাকবেন এবং মনে রাখবেন — রক্তদান জীবন বাঁচায়! আবার দেখা হবে! 👋❤️' },
];

function scoreKBEntry(entry, phrase) {
    const text = ` ${phrase} `;
    let score = 0;
    for (const keyword of entry.keywords) {
        const normalized = normalizeQuestionForKB(keyword);
        if (normalized === phrase) score += normalized.length * 2;
        else if (text.includes(` ${normalized} `)) score += normalized.length;
    }
    return score;
}

function getKBAnswer(entry, lang) {
    if (lang === 'bangla') return entry.answerBn || entry.answer;
    if (lang === 'banglish') {
        if (entry.answerBl) return entry.answerBl;
        return `Choto kore bolchi: ${entry.answer} (jodi specific kichu janar thake, bole din)`;
    }
    return entry.answer;
}

function searchKnowledgeBase(question, lang) {
    const phrase = normalizeQuestionForKB(question);
    let bestMatch = null;
    let bestScore = 0;
    for (const entry of KNOWLEDGE_BASE) {
        const score = scoreKBEntry(entry, phrase);
        if (score > bestScore) {
            bestScore = score;
            bestMatch = entry;
        }
    }
    return bestScore >= 3 ? getKBAnswer(bestMatch, lang) : null;
}

function getGenericBloodDonationFallback(question, lang) {
    const q = normalizeQuestionForKB(question);
    const donationLike = ['blood', 'donation', 'donate', 'donor', 'rokto', 'রক্ত', 'ডোনার', 'দাতা'].some((word) => q.includes(word));
    if (!donationLike) return null;

    if (q.includes('tip') || q.includes('advice') || q.includes('prepare')) {
        return getKBAnswer(KNOWLEDGE_BASE.find((entry) => entry.keywords.includes('donation tips')), lang);
    }
    if (q.includes('after') || q.includes('post') || q.includes('pore') || q.includes('পরে')) {
        return getKBAnswer(KNOWLEDGE_BASE.find((entry) => entry.keywords.includes('after donat')), lang);
    }
    if (q.includes('before') || q.includes('age') || q.includes('আগে')) {
        return getKBAnswer(KNOWLEDGE_BASE.find((entry) => entry.keywords.includes('prepare')), lang);
    }
    if (q.includes('eligib') || q.includes('can i') || q.includes('পারব') || q.includes('যোগ্য')) {
        return getKBAnswer(KNOWLEDGE_BASE.find((entry) => entry.keywords.includes('who can donate')), lang);
    }

    if (lang === 'bangla') {
        return 'রক্তদান বিষয়ে আমি সাহায্য করতে পারি। আপনি চাইলে যোগ্যতা, প্রস্তুতি, দানের পরে কী করবেন, খাবার, রক্তের গ্রুপ, বা ডোনার খোঁজা নিয়ে নির্দিষ্টভাবে জিজ্ঞাসা করতে পারেন।';
    }
    if (lang === 'banglish') {
        return 'Blood donation niye ami help korte pari. Chaile eligibility, preparation, donation er por ki korben, food, blood group, ba donor search niye specific vabe jiggesh korte paren.';
    }
    return 'I can help with blood donation topics. You can ask specifically about eligibility, preparation, after-donation care, food, blood groups, or donor search.';
}

function isDonationPreparationQuestion(question) {
    const q = normalizeQuestionForKB(question);
    const hasDonationContext = ['blood', 'donation', 'donate', 'rokto', 'রক্ত', 'দানে', 'রক্তদান'].some(word => q.includes(word));
    const asksBefore = ['before', 'prepar', 'আগে', 'পূর্বে', 'প্রস্তুতি'].some(word => q.includes(word));
    return hasDonationContext && asksBefore;
}

function getDonationPreparationAnswer(question, lang) {
    if (!isDonationPreparationQuestion(question)) return null;
    return getKBAnswer(KNOWLEDGE_BASE.find((entry) => entry.keywords.includes('prepare')), lang);
}

function isDeveloperQuestion(question) {
    const q = normalizeQuestionForKB(question);
    const directPatterns = [
        /who\s+(?:develop(?:ed|er)?|creat(?:ed|or)?|built|made)\s+(?:you|this|the\s+(?:website|site|chatbot|bot|app))/i,
        /(?:who|which person)\s+(?:is|was)\s+(?:your|the)\s+(?:developer|creator|maker)/i,
        /(?:tomake|tomay|tumar|tomar|apnake|apnar|ei)\s+(?:ke|kara)\s+(?:develop|create|ban|toiri|made|build)/i,
        /(?:ke|kara)\s+(?:tomake|tomay|apnake|ei website|ei site|chatbot|bot)\s+(?:develop|create|ban|toiri|made|build)/i,
        /(?:তোমাকে|তোমায়|আপনাকে|এই ওয়েবসাইট|এই ওয়েবসাইট|এই সাইট|চ্যাটবট|বট).*(?:কে|কারা).*(?:তৈরি|বানিয়েছে|বানিয়েছে|ডেভেলপ|উন্নয়ন)/i,
        /(?:কে|কারা).*(?:তোমাকে|তোমায়|আপনাকে|এই ওয়েবসাইট|এই ওয়েবসাইট|এই সাইট|চ্যাটবট|বট).*(?:তৈরি|বানিয়েছে|বানিয়েছে|ডেভেলপ|উন্নয়ন)/i,
        /(?:তোমার|আপনার|এই ওয়েবসাইটের|এই ওয়েবসাইটের|চ্যাটবটের).*(?:ডেভেলপার|নির্মাতা|স্রষ্টা|তৈরি করেছে|কে)/i
    ];
    if (directPatterns.some((pattern) => pattern.test(question))) return true;

    const developerTerms = [
        'developer', 'developed by', 'develop korse', 'develop korche', 'develop koreche',
        'creator', 'created by', 'maker', 'made by', 'built by', 'banayse', 'banayche',
        'banিয়েছে', 'banaiছে', 'toiri korse', 'toiri koreche', 'ডেভেলপার', 'ডেভেলপ', 'নির্মাতা',
        'স্রষ্টা', 'তৈরি করেছে', 'বানিয়েছে', 'বানিয়েছে', 'কে বানিয়েছে', 'কে তৈরি করেছে'
    ];
    return developerTerms.some((term) => q.includes(term));
}

function getDeveloperAnswer() {
    return `Developed by Md. Mueid Shahriar CSE-16th, BAUET<br>
        <a href="https://www.linkedin.com/in/mueid16/" target="_blank" rel="noopener noreferrer" aria-label="Md. Mueid Shahriar on LinkedIn"><i class="fab fa-linkedin-in"></i></a>
        <a href="https://wa.me/8801712460423" target="_blank" rel="noopener noreferrer" aria-label="Contact Md. Mueid Shahriar on WhatsApp"><i class="fab fa-whatsapp"></i></a>`;
}

function buildKBContext(question) {
    const normalizedQuestion = normalizeQuestionForKB(question);
    const scored = KNOWLEDGE_BASE.map(entry => ({
        entry,
        score: scoreKBEntry(entry, normalizedQuestion)
    })).filter(s => s.score > 2).sort((a, b) => b.score - a.score);

    if (scored.length === 0) return '';

    const topEntries = scored.slice(0, 3);
    return '\n\n--- RELEVANT KNOWLEDGE BASE CONTEXT ---\n' +
        topEntries.map(s => `Q: ${s.entry.keywords.slice(0, 4).join(', ')}\nA: ${s.entry.answer}`).join('\n\n') +
        '\n--- END CONTEXT ---\n\nUse the above context to inform your answer if relevant. You may expand on it with your own knowledge.';
}

const CHAT_API_URL = '/api/chat';
const CHATBOT_STORAGE_PREFIX = 'bdc-chatbot';

let conversationHistory = [];
const MAX_HISTORY = 10;
let userMemory = { facts: [], preferences: {} };
let activeChatMemoryKey = '';

function getChatStorageKey() {
    const uid = state.currentUser?.uid || 'guest';
    return `${CHATBOT_STORAGE_PREFIX}:${uid}`;
}

function getUserFirstName() {
    const fullName = state.currentUserProfile?.fullName || state.currentUserProfile?.name || '';
    return fullName.trim().split(/\s+/).filter(Boolean)[0] || '';
}

function loadPersistedChatState() {
    const storageKey = getChatStorageKey();
    if (storageKey === activeChatMemoryKey) return;
    activeChatMemoryKey = storageKey;

    try {
        const raw = localStorage.getItem(storageKey);
        if (!raw) {
            conversationHistory = [];
            userMemory = { facts: [], preferences: {} };
            return;
        }
        const parsed = JSON.parse(raw);
        conversationHistory = Array.isArray(parsed?.history) ? parsed.history.slice(-MAX_HISTORY) : [];
        userMemory = {
            facts: Array.isArray(parsed?.memory?.facts) ? parsed.memory.facts.slice(-12) : [],
            preferences: parsed?.memory?.preferences && typeof parsed.memory.preferences === 'object'
                ? parsed.memory.preferences
                : {}
        };
    } catch (_) {
        conversationHistory = [];
        userMemory = { facts: [], preferences: {} };
    }
}

function persistChatState() {
    try {
        localStorage.setItem(getChatStorageKey(), JSON.stringify({
            history: conversationHistory.slice(-MAX_HISTORY),
            memory: {
                facts: userMemory.facts.slice(-12),
                preferences: userMemory.preferences || {}
            }
        }));
    } catch (_) {}
}

function rememberUserFact(fact) {
    if (!fact) return;
    loadPersistedChatState();
    const cleanFact = fact.trim();
    if (!cleanFact) return;
    userMemory.facts = [cleanFact, ...userMemory.facts.filter((item) => item !== cleanFact)].slice(0, 12);
    persistChatState();
}

function rememberFromQuestion(question) {
    const q = question.trim();
    const lower = q.toLowerCase();

    const directNameMatch = q.match(/\b(?:my name is|i am|i'm|call me)\s+([a-z][a-z .'-]{1,40})/i);
    if (directNameMatch?.[1]) {
        const rawName = directNameMatch[1].trim().replace(/[.,!?]+$/, '');
        userMemory.preferences.name = rawName;
        rememberUserFact(`The user's preferred name is ${rawName}.`);
    }

    const locationMatch = q.match(/\b(?:i live in|i am from|from)\s+([a-z][a-z ,'-]{1,50})/i);
    if (locationMatch?.[1] && lower.includes('i')) {
        rememberUserFact(`The user said they are from ${locationMatch[1].trim().replace(/[.,!?]+$/, '')}.`);
    }

    const bloodGroupMatch = q.match(/\b(?:my blood group is|i am|i'm)\s*(a\+|a-|b\+|b-|ab\+|ab-|o\+|o-)\b/i);
    if (bloodGroupMatch?.[1]) {
        rememberUserFact(`The user's blood group is ${bloodGroupMatch[1].toUpperCase()}.`);
    }
}

function buildUserContext() {
    loadPersistedChatState();

    const profile = state.currentUserProfile || null;
    const privateName = getUserFirstName() || userMemory.preferences?.name || '';
    const lines = [];

    if (state.currentUser?.uid) {
        lines.push('This is a private 1:1 chat for the current logged-in user. Do not present it as public chat.');
    }
    if (privateName) {
        lines.push(`The user's first name is ${privateName}. You may address them by first name occasionally, but not in every reply.`);
    }
    if (profile?.bloodGroup) lines.push(`Profile blood group: ${profile.bloodGroup}.`);
    if (profile?.location) lines.push(`Profile location: ${profile.location}.`);
    if (profile?.department) lines.push(`Profile department: ${profile.department}.`);
    if (profile?.batch) lines.push(`Profile batch: ${profile.batch}.`);
    if (userMemory.facts.length) {
        lines.push(`Remembered user facts: ${userMemory.facts.slice(0, 8).join(' | ')}`);
    }

    return lines.length ? `\n\n--- USER CONTEXT ---\n${lines.join('\n')}\n--- END USER CONTEXT ---\n` : '';
}

function maybePersonalizeReply(reply) {
    const name = getUserFirstName() || userMemory.preferences?.name || '';
    if (!name || !reply || /<strong>\s*live agent\s*<\/strong>/i.test(reply)) return reply;
    if (reply.toLowerCase().includes(name.toLowerCase())) return reply;
    return `<span style="font-weight:600;color:#111827">${escapeHtml(name)}</span>, ${reply}`;
}

function addToHistory(role, text) {
    loadPersistedChatState();
    conversationHistory.push({ role, parts: [{ text }] });
    if (conversationHistory.length > MAX_HISTORY) {
        conversationHistory = conversationHistory.slice(-MAX_HISTORY);
    }
    persistChatState();
}

async function askGeminiStream(question, lang, onChunk) {
    try {
        const response = await fetch(CHAT_API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout?.(18000),
            body: JSON.stringify({
                message: question,
                lang,
                context: buildKBContext(question),
                userContext: buildUserContext(),
                history: conversationHistory.slice(-MAX_HISTORY)
            })
        });
        if (!response.ok || !response.body) return null;

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let answer = '';
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            answer += decoder.decode(value, { stream: true });
            if (answer.trim()) onChunk(answer);
        }
        return (answer + decoder.decode()).trim() || null;
    } catch {
        return null;
    }
}

function getAIFallbackMessage(lang) {
    if (lang === 'bangla') {
        return 'AI উত্তর সেবার সাথে এই মুহূর্তে সংযোগ করা যাচ্ছে না, তাই আপনার প্রশ্নটির নির্ভরযোগ্য উত্তর দিতে পারছি না। অনুগ্রহ করে কিছুক্ষণ পরে আবার চেষ্টা করুন।';
    }
    if (lang === 'banglish') {
        return 'Ekhon AI answer service-e connect kora jacche na, tai apnar question-er reliable answer dite parchi na. Doya kore kichukhon pore abar try korun.';
    }
    return 'The AI answer service is temporarily unavailable, so I cannot give a reliable answer to this question right now. Please try again shortly.';
}

function getConversationalFallback(question, lang) {
    const q = normalizeQuestionForKB(question);
    const isWellbeingQuestion = /\b(how are you|how r u|kmn aso|kemon acho|kemon asen|kemon achen)\b/.test(q);
    const isAboutAssistantQuestion = /\b(ki koro|ki korte paro|what do you do|what can you do|who are you|tumi ke|apni ke)\b/.test(q)
        || q.includes('কি করো') || q.includes('কি করতে পারো') || q.includes('আপনি কে') || q.includes('তুমি কে');

    if (isWellbeingQuestion) {
        if (lang === 'bangla') return 'আমি ভালো আছি, ধন্যবাদ! আপনি কেমন আছেন? রক্তদান, ওয়েবসাইট বা অন্য যেকোনো সাধারণ প্রশ্নে বলুন—সাধ্যমতো সাহায্য করব।';
        if (lang === 'banglish') return 'Ami bhalo achi, dhonnobad! Apni kmn asen? Blood donation, website, ba onno general question-e bolun—ami help korar chesta korbo.';
        return 'I am doing well, thank you. How are you? I can help with blood donation, the website, and many general questions.';
    }

    if (isAboutAssistantQuestion) {
        if (lang === 'bangla') return 'আমি BAUET BDC-এর সহকারী। রক্তদান, ডোনার খোঁজা ও ওয়েবসাইটের পাশাপাশি বিজ্ঞান, পড়াশোনা, লেখা, অনুবাদ, গণিত ও প্রযুক্তিসহ অনেক সাধারণ বিষয়ে সাহায্য করতে পারি। নিশ্চিত না হলে তা স্পষ্ট করে বলব।';
        if (lang === 'banglish') return 'Ami BAUET BDC-er assistant. Blood donation, donor search, website-er pasapashi science, study, writing, translation, math, technology shoho onek general topic-e help korte pari. Nischit na hole seta bole debo.';
        return 'I am the BAUET BDC assistant. I can help with blood donation, donor search, the website, and many general topics such as science, study, writing, translation, math, and technology. I will say when I am unsure.';
    }

    return getAIFallbackMessage(lang);
}

function getLocalFallback(question, lang) {
    const answer = searchKnowledgeBase(question, lang)
        || getGenericBloodDonationFallback(question, lang)
        || getConversationalFallback(question, lang);
    return maybePersonalizeReply(answer);
}

function escapeHtml(str) {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function stripHtml(text) {
    const temp = document.createElement('div');
    temp.innerHTML = text;
    return temp.textContent || temp.innerText || '';
}

function formatPlainTextForHtml(text) {
    return escapeHtml(text).replace(/\n/g, '<br>');
}

function getReplyPreview(html) {
    const preview = document.createElement('template');
    preview.innerHTML = html;
    preview.content.querySelectorAll('.chatbot-actions, .chatbot-donor').forEach(element => element.remove());
    preview.content.querySelectorAll('br').forEach(element => element.replaceWith(' '));
    return preview.content.textContent.replace(/\s+/g, ' ').trim();
}

function createReplyTyper(bubble, scrollToBottom, shouldAnimate) {
    const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
    const frameInterval = 20;
    const thinkingUntil = performance.now() + 450;
    let characters = [];
    let shown = 0;
    let timer;
    let complete;
    let finishBy;

    function advance() {
        timer = undefined;
        const remaining = Math.max(0, characters.length - shown);
        const framesLeft = complete ? Math.max(1, Math.ceil((finishBy - performance.now()) / frameInterval)) : Infinity;
        const animate = shouldAnimate();
        const step = animate ? Math.max(1, Math.ceil(remaining / framesLeft)) : remaining;
        shown = Math.min(shown + step, characters.length);
        bubble.setAttribute('aria-busy', 'true');
        bubble.classList.toggle('chatbot-streaming', animate && characters.length > 0);
        bubble.textContent = characters.slice(0, shown).join('');
        scrollToBottom();

        if (shown < characters.length) {
            timer = window.setTimeout(advance, frameInterval);
        } else if (complete) {
            const finish = complete;
            complete = undefined;
            finish();
        }
    }

    function update(text) {
        if (shown && !text.startsWith(characters.slice(0, shown).join(''))) shown = 0;
        characters = segmenter ? Array.from(segmenter.segment(text), part => part.segment) : Array.from(text);
        if (timer !== undefined) return;
        const thinkingTimeLeft = thinkingUntil - performance.now();
        if (thinkingTimeLeft > 0) timer = window.setTimeout(advance, thinkingTimeLeft);
        else advance();
    }

    return {
        update,
        finish(text, html) {
            return new Promise(resolve => {
                finishBy = Math.max(performance.now(), thinkingUntil) + 1100;
                complete = () => {
                    bubble.innerHTML = html;
                    bubble.classList.remove('chatbot-streaming');
                    bubble.removeAttribute('aria-busy');
                    scrollToBottom();
                    resolve();
                };
                update(text);
            });
        }
    };
}

export function initChatbot({ adminWorkspace = false } = {}) {
    const path = window.location.pathname;
    const isAdminRoute = /\/(?:pages\/)?admin(?:-(?:events|recent|members|search|feedback|committee))?\.html$/i.test(path);
    if ((isAdminRoute && !adminWorkspace) || document.getElementById('chatbot-window')) return;

    loadPersistedChatState();
    
    const fab = document.createElement('div');
    fab.id = 'chatbot-fab';
    fab.innerHTML = `<button id="chatbot-toggle" aria-label="Blood Donation Assistant" aria-controls="chatbot-window" aria-expanded="false" title="Blood Donation Assistant" style="width:72px;height:72px;border-radius:0;background:transparent;color:#fff;border:none;cursor:pointer;box-shadow:none;display:flex;align-items:center;justify-content:center;transition:all 0.3s;position:relative">
        <span class="chatbot-robot" aria-hidden="true"><span class="chatbot-robot__antenna"></span><span class="chatbot-robot__ear chatbot-robot__ear--left"></span><span class="chatbot-robot__face"><span class="chatbot-robot__eyes"><span></span><span></span></span><span class="chatbot-robot__mouth"></span></span><span class="chatbot-robot__ear chatbot-robot__ear--right"></span></span>
    </button>`;

    
    const chatWindow = document.createElement('div');
    chatWindow.id = 'chatbot-window';
    chatWindow.setAttribute('role', 'dialog');
    chatWindow.setAttribute('aria-label', 'Blood Donation Assistant');
    chatWindow.style.display = 'none';
    chatWindow.innerHTML = `
        <div class="chatbot-banner">
            <div class="chatbot-header-robot" aria-hidden="true">
                <span class="chatbot-robot chatbot-robot--small"><span class="chatbot-robot__antenna"></span><span class="chatbot-robot__ear chatbot-robot__ear--left"></span><span class="chatbot-robot__face"><span class="chatbot-robot__eyes"><span></span><span></span></span><span class="chatbot-robot__mouth"></span></span><span class="chatbot-robot__ear chatbot-robot__ear--right"></span></span>
            </div>
            <div class="chatbot-title">Blood Donation Assistant</div>
            <button id="chatbot-close" type="button" aria-label="Close chat">
                <span aria-hidden="true">×</span>
            </button>
        </div>
        <div class="chatbot-mode-switch" role="group" aria-label="Chat mode">
            <button type="button" id="chatbot-agent-mode" aria-controls="chatbot-agent-panel" aria-pressed="true">AI Assistant</button>
            <button type="button" id="chatbot-public-mode" aria-controls="chatbot-public-panel" aria-pressed="false">Public Chat</button>
        </div>
        <div id="chatbot-agent-panel" class="chatbot-mode-panel">
            <div class="chatbot-toolbar chatbot-shortcuts" role="group" aria-label="Quick actions">
                <button id="chatbot-find-donors" type="button" class="chatbot-chip">Find donors</button>
                <a id="chatbot-request-blood" class="chatbot-chip" href="${getRequestHref()}">Request blood</a>
                <a id="chatbot-track-request" class="chatbot-chip" href="${getRequestHref()}#track-request">Track request</a>
            </div>
            <div id="chatbot-messages" class="chatbot-feed" role="log" aria-label="Chat messages" tabindex="0">
                <div class="chatbot-message">
                    <div id="chatbot-greeting" class="chatbot-message-body">How can I help you today?</div>
                </div>
            </div>
            <div class="chatbot-composer">
                <form id="chatbot-form">
                    <input id="chatbot-input" class="chatbot-input" type="text" placeholder="Write a message…" aria-label="Your message" maxlength="1500" autocomplete="off">
                    <button type="submit" aria-label="Send message">
                        <i class="fa-solid fa-paper-plane" aria-hidden="true"></i>
                    </button>
                </form>
            </div>
        </div>
        <div id="chatbot-public-panel" class="chatbot-mode-panel" hidden>
            <div class="chatbot-toolbar community-chat-bar">
                <p id="community-chat-notice"></p>
                <div class="community-chat-history">
                    <button type="button" id="community-chat-older" class="chatbot-chip" hidden></button>
                    <button type="button" id="community-chat-latest" class="chatbot-chip" hidden></button>
                </div>
            </div>
            <div id="community-chat-feed" class="chatbot-feed" role="log" aria-label="Public chat messages" tabindex="0"></div>
            <p id="community-chat-status" role="status" hidden></p>
            <div class="chatbot-composer">
                <div id="community-chat-actions" class="community-chat-actions" role="group" aria-label="Message actions" hidden>
                    <div class="community-chat-actions__row">
                        <button id="community-chat-reply-action" class="chatbot-chip" type="button">Reply</button>
                        <button id="community-chat-actions-close" class="community-chat-icon" type="button" aria-label="Close message actions">×</button>
                    </div>
                    <div id="community-chat-emojis" class="community-chat-emojis" role="group" aria-label="Reactions"></div>
                </div>
                <div id="community-chat-reply-draft" class="community-chat-reply-draft" hidden>
                    <div id="community-chat-reply-preview"></div>
                    <button id="community-chat-reply-cancel" class="community-chat-icon" type="button" aria-label="Cancel reply">×</button>
                </div>
                <form id="community-chat-form">
                    <textarea id="community-chat-input" class="chatbot-input" rows="1" maxlength="1500" required aria-label="Your public message"></textarea>
                    <button type="submit" aria-label="Send public message">
                        <i class="fa-solid fa-paper-plane" aria-hidden="true"></i>
                    </button>
                </form>
            </div>
        </div>
    `;

    document.body.appendChild(fab);
    document.body.appendChild(chatWindow);

    const toggleBtn = document.getElementById('chatbot-toggle');
    const closeBtn = document.getElementById('chatbot-close');
    const chatForm = document.getElementById('chatbot-form');
    const chatInput = document.getElementById('chatbot-input');
    const sendButton = chatWindow.querySelector('#chatbot-form button[type="submit"]');
    const messagesDiv = document.getElementById('chatbot-messages');
    const mobileChat = window.matchMedia('(max-width: 640px)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const agentButton = document.getElementById('chatbot-agent-mode');
    const publicButton = document.getElementById('chatbot-public-mode');
    const agentPanel = document.getElementById('chatbot-agent-panel');
    const publicPanel = document.getElementById('chatbot-public-panel');
    const communityChat = initCommunityChat(publicPanel);

    function scrollToBottom() {
        messagesDiv.scrollTop = messagesDiv.scrollHeight;
    }

    let isOpen = false;
    let publicMode;
    function setChatMode(usePublicMode) {
        publicMode = usePublicMode;
        agentPanel.hidden = publicMode;
        publicPanel.hidden = !publicMode;
        agentButton.setAttribute('aria-pressed', String(!publicMode));
        publicButton.setAttribute('aria-pressed', String(publicMode));
        communityChat.setActive(isOpen && publicMode);
    }
    setChatMode(adminWorkspace);
    agentButton.addEventListener('click', () => setChatMode(false));
    publicButton.addEventListener('click', () => setChatMode(true));

    function setChatOpen(open) {
        isOpen = open;
        chatWindow.style.display = isOpen ? 'flex' : 'none';
        toggleBtn?.setAttribute('aria-expanded', String(isOpen));
        communityChat.setActive(isOpen && publicMode);
        if (isOpen) {
            // The mobile keyboard should only open when the user taps the input.
            const input = publicMode ? communityChat.input : chatInput;
            (mobileChat.matches ? closeBtn : input).focus({ preventScroll: true });
            scrollToBottom();
        }
    }
    function toggleChat() {
        setChatOpen(!isOpen);
    }
    toggleBtn?.addEventListener('click', toggleChat);
    const closeChat = () => {
        setChatOpen(false);
        toggleBtn.focus({ preventScroll: true });
    };
    closeBtn.addEventListener('click', closeChat);
    chatWindow.addEventListener('keydown', (event) => {
        if (isOpen && event.key === 'Escape') {
            event.preventDefault();
            closeChat();
        }
    });
    document.addEventListener('pointerdown', (event) => {
        const target = event.target;
        if (isOpen && target instanceof Node && !chatWindow.contains(target) && !fab.contains(target)) {
            setChatOpen(false);
        }
    });

    function addMessage(text, isUser) {
        const message = document.createElement('div');
        message.className = 'chatbot-message';
        const body = document.createElement('div');
        body.className = 'chatbot-message-body';
        if (isUser) {
            message.dataset.own = 'true';
            body.textContent = text;
        } else {
            body.innerHTML = text;
        }
        message.append(body);
        messagesDiv.append(message);
        scrollToBottom();
        return body;
    }

    const findButton = document.getElementById('chatbot-find-donors');
    const requestLink = document.getElementById('chatbot-request-blood');
    const trackLink = document.getElementById('chatbot-track-request');
    const greeting = document.getElementById('chatbot-greeting');
    const shortcuts = findButton.parentElement;
    function pageLanguage() {
        return document.documentElement.lang.startsWith('bn') ? 'bangla' : 'english';
    }

    function localizeChat() {
        const lang = pageLanguage();
        agentButton.textContent = inLanguage(lang, 'AI Assistant', 'এআই সহকারী');
        publicButton.textContent = inLanguage(lang, 'Public Chat', 'পাবলিক চ্যাট');
        agentButton.parentElement.setAttribute('aria-label', inLanguage(lang, 'Chat mode', 'চ্যাট মোড'));
        findButton.textContent = inLanguage(lang, 'Find donors', 'দাতা খুঁজুন');
        requestLink.textContent = inLanguage(lang, 'Request blood', 'রক্তের আবেদন');
        trackLink.textContent = inLanguage(lang, 'Track request', 'আবেদন ট্র্যাক করুন');
        greeting.textContent = inLanguage(lang, 'How can I help you today?', 'আজ আপনাকে কীভাবে সাহায্য করতে পারি?');
        shortcuts.setAttribute('aria-label', inLanguage(lang, 'Quick actions', 'দ্রুত ব্যবস্থা'));
        messagesDiv.setAttribute('aria-label', inLanguage(lang, 'Chat messages', 'চ্যাট বার্তা'));
        chatInput.placeholder = inLanguage(lang, 'Write a message…', 'বার্তা লিখুন…');
        chatInput.setAttribute('aria-label', inLanguage(lang, 'Your message', 'আপনার বার্তা'));
        sendButton.setAttribute('aria-label', inLanguage(lang, 'Send message', 'বার্তা পাঠান'));
        closeBtn.setAttribute('aria-label', inLanguage(lang, 'Close chat', 'চ্যাট বন্ধ করুন'));
    }
    localizeChat();
    window.addEventListener('languageChanged', localizeChat);

    let pendingDonorLanguage = null;
    let busy = false;

    async function submitQuestion(question) {
        if (!question || busy) return;
        loadPersistedChatState();
        const storageKey = activeChatMemoryKey;
        const slot = getBloodGroupSlot(question);
        const intent = classifyChatIntent(question, slot, Boolean(pendingDonorLanguage));
        const lang = slot && !slot.withoutGroup
            ? (pendingDonorLanguage || (isBangla(question) ? 'bangla' : pageLanguage()))
            : detectLang(question);
        pendingDonorLanguage = intent === 'find' && !slot ? lang : null;

        const visibleQuestion = hasRequestId(question)
            ? inLanguage(lang, 'Track a blood request', 'রক্তের আবেদন ট্র্যাক করুন', 'Blood request track korun')
            : question;
        addMessage(visibleQuestion, true);
        chatInput.value = '';
        busy = true;
        sendButton.disabled = true;
        findButton.disabled = true;
        chatForm.setAttribute('aria-busy', 'true');

        const thinking = inLanguage(lang, 'Thinking', 'ভাবছি', 'Bhabchi');
        const bubble = addMessage(`<span class="chatbot-thinking">${thinking}
            <span class="chatbot-typing-dots" aria-hidden="true"><i></i><i></i><i></i></span>
        </span>`, false);
        const typing = createReplyTyper(bubble, scrollToBottom, () => isOpen && !publicMode && !document.hidden && !reducedMotion.matches);
        try {
            let reply;
            let answer;
            if (intent === 'request' || intent === 'track') {
                reply = formatRequestAction(intent, slot?.group, lang);
            } else if (intent === 'find') {
                reply = slot ? await getDonorReply(slot.group, question, lang) : formatDonorGroupPrompt(lang);
            } else if (intent === 'committee' || mentionsCommitteeMemberName(question)) {
                reply = await getCommitteeReply(question, lang);
            } else {
                rememberFromQuestion(question);
                const localAnswer = isDeveloperQuestion(question) ? getDeveloperAnswer() : getDonationPreparationAnswer(question, lang);
                if (localAnswer) {
                    reply = localAnswer;
                } else {
                    answer = await askGeminiStream(question, lang, typing.update);
                    reply = answer ? formatPlainTextForHtml(answer) : getLocalFallback(question, lang);
                }
            }
            await typing.finish(answer || getReplyPreview(reply), reply);
            // Don't send donor-search or request details back as AI history.
            if ((!intent || intent === 'committee') && getChatStorageKey() === storageKey) {
                addToHistory('user', question);
                addToHistory('model', answer || stripHtml(reply));
            }
        } catch {
            const fallback = getAIFallbackMessage(lang);
            await typing.finish(fallback, fallback);
        } finally {
            busy = false;
            sendButton.disabled = false;
            findButton.disabled = false;
            chatForm.removeAttribute('aria-busy');
        }
    }

    chatForm.addEventListener('submit', event => {
        event.preventDefault();
        submitQuestion(chatInput.value.trim());
    });
    findButton.addEventListener('click', () => submitQuestion(
        findButton.textContent.trim()));
    messagesDiv.addEventListener('click', event => {
        const group = event.target.closest('[data-chat-group]')?.dataset.chatGroup;
        if (group && BLOOD_GROUPS.includes(group)) submitQuestion(group);
    });
    messagesDiv.addEventListener('error', event => {
        const image = event.target;
        if (image instanceof HTMLImageElement && image.classList.contains('chatbot-committee-photo__image')) {
            image.remove();
        }
    }, true);

    const style = document.createElement('style');
    style.textContent = `
        #chatbot-window {
            position:fixed;z-index:60;bottom:140px;right:24px;
            width:370px;max-width:calc(100vw - 32px);height:26rem;max-height:calc(100vh - 180px);
            overflow:hidden;flex-direction:column;border-radius:1.4rem;background:#fff;
            box-shadow:0 28px 70px #0f172a2e,0 0 0 1px #fff6;
            font-family:Inter,sans-serif;
        }
        #chatbot-window [hidden] { display:none !important; }
        .chatbot-banner {
            display:flex;flex:none;align-items:center;gap:0.65rem;padding:0.42rem 0.85rem;
            background:linear-gradient(135deg,#991b1b,#dc2626 58%,#fb7185);
        }
        .chatbot-title { flex:1;min-width:0;color:#fff;font-size:0.95rem;font-weight:800;letter-spacing:-0.02em; }
        .chatbot-mode-panel { display:flex;flex:1;min-height:0;flex-direction:column; }
        .chatbot-mode-switch { display:flex;gap:0.3rem;padding:0.22rem;margin:0.5rem 0.7rem 0.15rem;border-radius:0.75rem;background:#f8edf1; }
        .chatbot-mode-switch button { flex:1;min-height:2.25rem;border:0;border-radius:0.5rem;background:transparent;color:#654854;font-size:0.78rem;font-weight:700;cursor:pointer; }
        .chatbot-mode-switch button[aria-pressed="true"] { background:white;color:#8c2041;box-shadow:0 1px 3px #6b203119; }
        .chatbot-toolbar {
            display:flex;flex:none;align-items:center;gap:0.35rem;min-height:2.75rem;
            padding:0.3rem 0.75rem;border-bottom:1px solid #eee3e7;overflow-x:auto;scrollbar-width:none;
        }
        .community-chat-bar { justify-content:space-between; }
        #community-chat-notice { margin:0;color:#526075;font-size:0.71rem;white-space:nowrap; }
        .community-chat-history { display:flex;gap:0.3rem; }
        .chatbot-feed {
            flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;
            scrollbar-color:#d4bdc6 transparent;padding:0.65rem 0.75rem;
            background:linear-gradient(155deg,#fbf5f7,#f6f8fb 78%);
        }
        .chatbot-message {
            --sender-ink:#5c526d;
            box-sizing:border-box;inline-size:fit-content;min-inline-size:min(9rem,100%);max-inline-size:94%;
            margin:0 0 0.4rem;padding:0.38rem 0.55rem 0.28rem;
            border:1px solid #e1e6ed;border-radius:0.28rem 0.8rem 0.8rem 0.8rem;
            background:#fff;color:#243044;font-size:0.84rem;box-shadow:0 1px 2px #2430440a;
        }
        .chatbot-message[data-own="true"] {
            margin-inline-start:auto;border-radius:0.8rem 0.28rem 0.8rem 0.8rem;
        }
        .chatbot-message-body { margin:0;line-height:1.42;overflow-wrap:anywhere; }
        .chatbot-committee-position { margin:0.4rem 0;padding-top:0.4rem;border-top:1px solid #eee3e7; }
        .chatbot-committee-position:first-of-type { margin-top:0;padding-top:0;border-top:0; }
        .chatbot-committee-position h4 { margin:0 0 0.3rem;color:#7f1d35;font-size:0.78rem;font-weight:800; }
        .chatbot-committee-person { display:flex;align-items:center;gap:0.6rem;min-width:0;padding:0.25rem 0; }
        .chatbot-committee-photo { position:relative;display:grid;flex:0 0 3.25rem;place-items:center;width:3.25rem;height:3.25rem;overflow:hidden;border-radius:50%;background:#ffe4eb;color:#991b1b;font-size:0.82rem;font-weight:800; }
        .chatbot-committee-photo__image { position:absolute;inset:0;width:100%;height:100%;object-fit:cover; }
        .chatbot-committee-details { display:grid;min-width:0;gap:0.1rem;overflow-wrap:anywhere; }
        .chatbot-committee-meta { color:#64748b;font-size:0.72rem;line-height:1.35; }
        .community-chat-entry {
            display:flex;flex-direction:column;align-items:flex-start;margin-block-end:0.4rem;
            transform:var(--reply-slide, none);
        }
        .community-chat-entry:has(> [data-own="true"]) { align-items:flex-end; }
        .community-chat-entry > .community-chat-message { margin:0;touch-action:pan-y pinch-zoom; }
        .community-chat-message[data-color="0"] { --sender-ink:#883b5e; }
        .community-chat-message[data-color="1"] { --sender-ink:#1c6a53; }
        .community-chat-message[data-color="2"] { --sender-ink:#305a91; }
        .community-chat-message[data-color="3"] { --sender-ink:#62468a; }
        .community-chat-message[data-color="4"] { --sender-ink:#79501f; }
        .community-chat-message[data-color="5"] { --sender-ink:#286573; }
        .community-chat-message[data-color="6"] { --sender-ink:#5b6026; }
        .community-chat-message[data-color="7"] { --sender-ink:#884b38; }
        .community-chat-message__head { display:flex;align-items:center;flex-wrap:wrap;gap:0.3rem; }
        .community-chat-message__head strong {
            min-inline-size:0;max-inline-size:100%;color:var(--sender-ink);
            font-size:0.73rem;line-height:1.25;overflow-wrap:anywhere;
        }
        .community-chat-message__head strong[data-role="admin"] { color:#a02444; }
        .community-chat-message__role {
            flex:none;padding:0.12rem 0.35rem;border:1px solid #eed6df;border-radius:0.4rem;
            background:#fff2f6;box-shadow:0 1px 3px #8b2c441c;color:#832741;
            font-size:0.64rem;font-weight:750;line-height:1.25;
        }
        .community-chat-message__role[data-role="admin"] {
            border-color:#efcbd7;background:#fce5ed;box-shadow:0 1px 3px #a0244424;color:#96203e;
        }
        .community-chat-icon {
            display:inline-grid;place-items:center;flex:none;min-width:1.8rem;min-height:1.8rem;
            border:0;border-radius:0.45rem;background:#fff;color:#6a4050;font:inherit;line-height:1;cursor:pointer;
        }
        .community-chat-icon:hover,.community-chat-message__menu[aria-expanded="true"] { background:#f8edf1; }
        .community-chat-message__menu { margin-inline-start:auto;font-size:1rem; }
        .community-chat-message__delete {
            min-height:1.6rem;padding:0.12rem 0.35rem;border:0;border-radius:0.35rem;
            background:transparent;color:#922441;font-size:0.68rem;font-weight:700;cursor:pointer;
        }
        .community-chat-message__delete:hover { background:#f6dbe4; }
        .community-chat-message .chatbot-message-body { margin-top:0.12rem;white-space:pre-wrap; }
        .community-chat-quote {
            min-width:0;margin:0.25rem 0;padding:0.24rem 0.45rem;
            border-inline-start:2px solid #b56a81;color:#4b5769;font-size:0.72rem;line-height:1.35;
        }
        .community-chat-quote strong,.community-chat-quote span {
            display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
        }
        .community-chat-quote strong { color:#7e314a; }
        .community-chat-actions {
            display:grid;gap:0.35rem;margin-bottom:0.45rem;padding:0.35rem;
            border:1px solid #e4d8dd;border-radius:0.75rem;background:#fff;
        }
        .community-chat-actions__row,.community-chat-reply-draft {
            display:flex;justify-content:space-between;align-items:center;gap:0.4rem;
        }
        .community-chat-reply-draft { margin-bottom:0.35rem; }
        #community-chat-reply-preview { flex:1;min-width:0; }
        .community-chat-emojis { display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:0.2rem; }
        .community-chat-emoji,.community-chat-reaction {
            min-width:0;border:0;border-radius:0.55rem;background:#fff;cursor:pointer;
        }
        .community-chat-emoji { min-height:2.75rem;padding:0.2rem;font-size:1.2rem; }
        :is(.community-chat-emoji,.community-chat-reaction):hover,
        :is(.community-chat-emoji,.community-chat-reaction)[aria-pressed="true"] { background:#f9edf2; }
        #chatbot-window :is(.community-chat-emoji,.community-chat-reaction):focus-visible { outline:none;background:#f2ccda; }
        .community-chat-reactions {
            position:relative;display:flex;flex-wrap:wrap;align-items:center;gap:0.08rem;
            max-inline-size:calc(100% - 0.9rem);margin:-0.16rem 0.45rem 0;padding:0.12rem 0.3rem;
            border-radius:999px;background:#fff;box-shadow:0 2px 5px #5c34401c;
        }
        .community-chat-reaction {
            min-width:1.55rem;min-height:1.55rem;padding:0.05rem 0.15rem;
            border-radius:999px;font-size:0.95rem;line-height:1;
        }
        .community-chat-reactions__total {
            padding-inline:0.28rem;color:#5e5260;font-size:0.72rem;font-weight:700;font-variant-numeric:tabular-nums;
        }
        .community-chat-message__time { display:block;margin-top:0.12rem;color:#505d72;font-size:0.66rem;line-height:1.25;text-align:right; }
        .community-chat-empty, #community-chat-status { margin:0;color:#596579;font-size:0.78rem; }
        .community-chat-empty { padding:1.2rem 0.5rem;text-align:center; }
        #community-chat-status { padding:0.4rem 0.85rem; }
        .chatbot-composer { flex:none;padding:0.42rem 0.65rem;border-top:1px solid #eee3e7;background:#fff; }
        .chatbot-composer form { display:flex;align-items:flex-end;gap:0.4rem; }
        #chatbot-window .chatbot-input {
            box-sizing:border-box;flex:1;min-width:0;min-height:2.75rem;max-height:5rem;
            padding:0.65rem 0.7rem;border:1px solid #e6d6db;border-radius:0.8rem;
            font:inherit;font-size:0.85rem;line-height:1.35;color:#243044;background:#faf8f9;
        }
        #chatbot-window .chatbot-input:focus { border-color:#d399aa;background:#fff; }
        .chatbot-composer textarea { resize:none;field-sizing:content; }
        .chatbot-composer [type="submit"] {
            display:grid;place-items:center;flex:none;width:2.75rem;height:2.75rem;
            border:0;border-radius:0.8rem;background:#a32242;color:#fff;cursor:pointer;
        }
        .chatbot-composer [type="submit"]:hover { background:#872039; }
        .chatbot-actions { display:flex;flex-wrap:wrap;gap:0.4rem;margin-top:0.65rem; }
        #chatbot-window .chatbot-chip {
            display:inline-flex;align-items:center;justify-content:center;min-height:2.15rem;
            padding:0.25rem 0.6rem;border:1px solid #efc7d1;border-radius:999px;
            background:#fff5f6;color:#941d3d;font-size:0.74rem;font-weight:700;
            line-height:1.25;text-decoration:none;cursor:pointer;
        }
        #chatbot-window .chatbot-toolbar .chatbot-chip { min-height:1.9rem;font-size:0.69rem;white-space:nowrap; }
        #chatbot-window .chatbot-chip:hover { background:#fce3e9;border-color:#cf728a; }
        #chatbot-window :is(.chatbot-chip, .chatbot-mode-switch button, .community-chat-message__delete, .community-chat-icon, .chatbot-input, .chatbot-feed, button[type="submit"]):focus-visible {
            outline:2px solid #a82242;outline-offset:2px;
        }
        #chatbot-window button:disabled { opacity:0.55;cursor:wait; }
        .chatbot-donor { display:grid;gap:0.35rem;margin-top:0.55rem;padding:0.65rem 0.75rem;border-radius:0.75rem;color:#192235; }
        .chatbot-donor-details { display:grid;gap:0.18rem;color:#596579;font-size:0.78rem; }
        .chatbot-result-note { color:#566174;font-size:0.75rem;margin:0.55rem 0 0; }
        #chatbot-greeting { color:#283449;font-weight:600; }
        .chatbot-thinking { display:inline-flex;align-items:center;gap:0.45rem;font-size:0.8rem;font-weight:600;color:#596579; }
        .chatbot-typing-dots { display:inline-flex;align-items:center;gap:0.25rem; }
        .chatbot-typing-dots i { width:0.33rem;height:0.33rem;border-radius:50%;background:#a82242;animation:chatbot-dot 1.1s ease-in-out infinite; }
        .chatbot-typing-dots i:nth-child(2) { animation-delay:0.12s; }
        .chatbot-typing-dots i:nth-child(3) { animation-delay:0.24s; }
        @keyframes chatbot-dot { 0%, 60%, 100% { opacity:0.45;transform:translateY(0); } 30% { opacity:1;transform:translateY(-2px); } }
        .chatbot-streaming { white-space:pre-wrap; }
        .chatbot-streaming::after { content:"";display:inline-block;width:2px;height:0.95em;margin-inline-start:2px;vertical-align:-0.1em;background:#dc2626;animation:chatbot-cursor-blink 1s step-end infinite; }
        @keyframes chatbot-cursor-blink { 50% { opacity: 0; } }
        #chatbot-toggle:hover { transform: translateY(-2px); box-shadow:none !important; }
        /* Center the full robot hit target over the Back to Top column. */
        #chatbot-fab {
            position: fixed;
            bottom: 80px;
            right: max(1rem, env(safe-area-inset-right));
            width: 3rem;
            display: flex;
            justify-content: center;
            z-index: 45;
            transition: bottom 0.3s ease;
        }
        #chatbot-toggle { flex: none; max-width: none; overflow: visible !important; }
        @media (max-width: 767px) {
            #chatbot-fab { width: 48px; }
        }
        #chatbot-close {
            display:grid;place-items:center;flex:0 0 auto;width:30px;height:30px;
            border:0;border-radius:50%;background:rgba(255,255,255,0.15);
            color:#fff;font-size:1.25rem;line-height:1;cursor:pointer;
        }
        #chatbot-close:hover { background:rgba(255,255,255,0.25); }
        #chatbot-close:focus-visible { outline:2px solid #fff;outline-offset:2px; }
        .chatbot-header-robot { width:34px;height:34px;border-radius:0.75rem;background:rgba(255,255,255,0.16);display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:inset 0 1px 0 rgba(255,255,255,0.2); }
        .chatbot-robot { position:relative;display:inline-flex;width:44px;height:38px;align-items:center;justify-content:center;border:3px solid #b3132e;border-radius:13px;background:linear-gradient(145deg,#ff667b 0%,#e11d3d 46%,#a20f2b 100%);box-shadow:inset 0 2px 2px rgba(255,255,255,0.22),0 7px 15px rgba(153,17,45,0.28); }
        .chatbot-robot__face { width:29px;height:23px;border:2px solid #7f1023;border-radius:8px;background:#25101a;box-shadow:inset 0 1px 4px rgba(0,0,0,0.45);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px; }
        .chatbot-robot__eyes { display:flex;gap:7px;align-items:center; }
        .chatbot-robot__eyes span { display:block;width:5px;height:7px;border-radius:50%;background:#fff7f8;box-shadow:0 0 6px rgba(255,255,255,0.9);animation: chatbot-eye-blink 4.8s infinite;transform-origin:center; }
        .chatbot-robot__eyes span:nth-child(2) { animation-delay:0.08s; }
        .chatbot-robot__mouth { width:9px;height:3px;border-radius:0 0 8px 8px;background:#ffdce2;opacity:0.85; }
        .chatbot-robot__antenna { position:absolute;top:-11px;width:3px;height:9px;border-radius:3px;background:#c91635; }
        .chatbot-robot__antenna::after { content:"";position:absolute;top:-4px;left:-2px;width:7px;height:7px;border-radius:50%;background:#e11d3d;box-shadow:0 0 7px rgba(225,29,61,0.7); }
        .chatbot-robot__ear { position:absolute;top:8px;width:7px;height:15px;border-radius:7px;background:linear-gradient(180deg,#ff6e82,#cf1535);border:2px solid #b3132e;box-shadow:0 3px 7px rgba(153,17,45,0.25); }
        .chatbot-robot__ear--left { left:-11px; }
        .chatbot-robot__ear--right { right:-11px; }
        .chatbot-robot--small { width:25px;height:21px;border-width:2px;border-radius:9px;box-shadow:0 0 0 2px rgba(179,19,46,0.32),0 3px 7px rgba(81,7,20,0.22); }
        .chatbot-robot--small .chatbot-robot__face { width:17px;height:13px;border-radius:5px;gap:2px; }
        .chatbot-robot--small .chatbot-robot__eyes { gap:4px; }
        .chatbot-robot--small .chatbot-robot__eyes span { width:3px;height:4px; }
        .chatbot-robot--small .chatbot-robot__mouth { width:6px;height:2px; }
        .chatbot-robot--small .chatbot-robot__antenna { top:-8px;width:2px;height:6px; }
        .chatbot-robot--small .chatbot-robot__antenna::after { top:-3px;left:-2px;width:5px;height:5px; }
        .chatbot-robot--small .chatbot-robot__ear { top:5px;width:3px;height:8px;border-width:1px; }
        .chatbot-robot--small .chatbot-robot__ear--left { left:-5px; }
        .chatbot-robot--small .chatbot-robot__ear--right { right:-5px; }
        @keyframes chatbot-eye-blink { 0%, 44%, 48%, 100% { transform:scaleY(1); } 46% { transform:scaleY(0.08); } }
        @media (max-width: 640px) {
            /* Keep both modes above the floating page controls. */
            #chatbot-window { z-index:90 !important; }
            .chatbot-banner { padding-top:max(0.42rem, calc(env(safe-area-inset-top, 0px) + 0.3rem)); }
            .chatbot-composer { padding-bottom:max(0.42rem, env(safe-area-inset-bottom, 0px)); }
            #chatbot-window .chatbot-input { font-size:1rem; }
            #chatbot-close { width:44px;height:44px;font-size:1.5rem; }
            #chatbot-fab { bottom: calc(max(1rem, env(safe-area-inset-bottom)) + 60px); }
            #chatbot-fab button { width: 52px !important; height: 52px !important; font-size: 1.2rem !important; }
        }
        @media (pointer:coarse) {
            .community-chat-message { -webkit-touch-callout:none;user-select:none; }
        }
        @media (prefers-reduced-motion: reduce) {
            .chatbot-robot__eyes span, .chatbot-streaming::after, .chatbot-typing-dots i { animation:none; }
        }
        @media (max-width: 400px) {
            #chatbot-fab { bottom: calc(max(1rem, env(safe-area-inset-bottom)) + 56px); }
            #chatbot-fab button { width: 48px !important; height: 48px !important; font-size: 1.1rem !important; }
        }
        @media print {
            #chatbot-fab, #chatbot-window { display:none !important; }
        }
    `;
    document.head.appendChild(style);
}
