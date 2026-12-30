import { escapeHtml, inLanguage, chatLink, getRequestHref, getSearchHref } from './helpers.js';
import { formatPhoneForDisplay, isDonorActive, normalizeBloodGroup, isDonorEligible } from '../../shared/utils.js?v=1';
import { BLOOD_GROUPS } from './chat-intents.js?v=2';
import state from '../../core/state.js';
import { adminVerificationBadge } from '../admin/admin-verification.js?v=1';
import { isAdministratorProfile } from '../admin/roles.js';
import { readPublicRecords } from '../../core/public-records.js?v=8';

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

function formatDonorCard(donor, lang, { waitingOnly, namesOnly, privateRoster }) {
    const labels = getDonorFieldLabels(lang);
    const name = escapeHtml(String(donor.fullName || donor.name || 'Unknown'));
    const verified = privateRoster ? isAdministratorProfile(donor) : donor.isVerifiedAdmin === true;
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
        <strong>${name}${verified ? adminVerificationBadge() : ''}</strong>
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

async function getDonorReply(bloodGroup, question, lang, adminWorkspace) {
    const searchLabel = inLanguage(lang, 'Open donor directory', 'দাতার তালিকা খুলুন', 'Donor list khulun');
    const requestLabel = inLanguage(lang, 'Request blood', 'রক্তের আবেদন', 'Blood request korun');
    const actions = `<div class="chatbot-actions">
        ${chatLink(getSearchHref(bloodGroup), searchLabel)}
        ${chatLink(getRequestHref(bloodGroup), requestLabel)}
    </div>`;
    let donors = state.donorsList;
    const privateRoster = adminWorkspace && Boolean(donors?.length);
    try {
        if (!donors?.length) donors = await readPublicRecords('donors?activeOnly=true');
    } catch {
        const message = inLanguage(lang,
            'I couldn’t load the donor directory. Try opening it directly or submit a blood request.',
            'দাতার তালিকা লোড করা যায়নি। সরাসরি তালিকাটি খুলুন অথবা রক্তের আবেদন করুন।',
            'Donor list load hoyni. List-ta directly khulun ba blood request korun.');
        return message + actions;
    }
    const active = donors.filter(donor => donor && isDonorActive(donor) && donor.availableForDonation !== false &&
        normalizeBloodGroup(donor.bloodGroup || donor.blood || donor.blood_group) === bloodGroup);
    const dateMatches = active.filter(donor => isDonorEligible(donor.lastDonateDate));
    const result = formatDonorResults(dateMatches.length ? dateMatches : active, bloodGroup, lang, {
        privateRoster,
        waitingOnly: !dateMatches.length,
        namesOnly: wantsNameOnly(question)
    });
    return result + actions;
}

export { formatRequestAction, getDonorReply, formatDonorGroupPrompt };
