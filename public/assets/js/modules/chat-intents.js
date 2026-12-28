export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

// In-domain intent examples (English, Bangla, Banglish). Keep requests and
// tracking ahead of donor search when a message includes more than one intent.
const intentExamples = {
    track: [
        'track request', 'track my request', 'track blood request', 'track my blood request',
        'track a request', 'request status', 'tracking id', 'request id',
        'request track', 'request er status', 'request kothay', 'track korbo',
        'রিকোয়েস্ট ট্র্যাক', 'রিকোয়েস্টের অবস্থা', 'আবেদন ট্র্যাক',
        'আবেদন নম্বর', 'আবেদনের অবস্থা', 'অনুরোধের অবস্থা'
    ],
    request: [
        'request blood', 'blood request', 'request for blood', 'request for blood supply',
        'request form', 'request korbo', 'blood request dite chai', 'rokter abedon',
        'রক্তের আবেদন', 'রক্তের অনুরোধ', 'রক্তের জন্য আবেদন', 'রক্তের রিকোয়েস্ট'
    ],
    find: [
        'need blood', 'need donor', 'need a donor', 'find donor', 'find a donor',
        'find donors', 'search donor', 'search donors', 'looking for donor', 'need a blood donor',
        'looking for a donor', 'looking for donors', 'looking for blood', 'search for donors', 'blood needed', 'donor needed',
        'urgent blood', 'emergency blood', 'want blood', 'require blood', 'get blood',
        'any donor', 'any donors', 'available donor', 'available donors', 'donor available',
        'donors available', 'donor list', 'show donor', 'donor contact', 'donor number', 'donor phone', 'donor names',
        'rokto dorkar', 'rokto lagbe', 'blood dorkar', 'blood lagbe', 'donor lagbe',
        'donor dorkar', 'donor khujte', 'donor khuje', 'donor khuji', 'donor khujchi', 'donor chai',
        'rokto chai', 'blood chai', 'rokto paoa', 'rokto pawa', 'donor ache',
        'donor dekhao', 'donor dao', 'rokto dao', 'rokter dorkar', 'donor paben',
        'donor paoa jabe', 'joruri rokto', 'urgent rokto',
        'রক্ত দরকার', 'রক্ত লাগবে', 'রক্ত চাই', 'রক্ত প্রয়োজন', 'জরুরি রক্ত', 'রক্ত পাওয়া',
        'ডোনার দরকার', 'ডোনার লাগবে', 'ডোনার চাই', 'ডোনার খুঁজছি',
        'দাতা খুঁজছি', 'দাতা খুঁজুন', 'রক্তদাতা খুঁজছি', 'রক্তদাতা দরকার', 'রক্তদাতা চাই', 'রক্তদাতা লাগবে'
    ],
    committee: [
        'committee', 'executive', 'executive body', 'executive committee',
        'committee member', 'committee members', 'committee information', 'committee info', 'committee list',
        'advisory panel', 'advisors', 'assistant advisors', 'secretaries', 'chairman', 'chairperson',
        'president', 'vice president', 'general secretary', 'assistant general secretary',
        'secretary', 'advisor', 'adviser', 'assistant advisor', 'chief patron',
        'committee er info', 'committee te kara', 'committee er member',
        'কমিটি', 'কমিটির সদস্য', 'কমিটির তালিকা', 'নির্বাহী কমিটি',
        'সভাপতি', 'সহ-সভাপতি', 'সাধারণ সম্পাদক', 'সহকারী সাধারণ সম্পাদক',
        'উপদেষ্টা', 'সহকারী উপদেষ্টা', 'প্রধান পৃষ্ঠপোষক'
    ]
};

function normalize(text) {
    return text.normalize('NFKC').toLowerCase()
        .replace(/[−–]/g, '-')
        .replace(/\b(?:donar|donner)\b/g, 'donor')
        .replace(/\bseaech\b/g, 'search')
        .replace(/\b(?:blud|bllod)\b/g, 'blood')
        .replace(/[^\p{L}\p{M}\p{N}+\-\s]/gu, ' ')
        .replace(/\s+/g, ' ').trim();
}

const requestIdPattern = /\bbauet(?:\s|\+|%20)+bdc[-−–](?:[0-9০-৯]{12}|[0-9০-৯]{4})(?![0-9০-৯])/i;
const normalizedExamples = Object.entries(intentExamples).map(([intent, examples]) =>
    [intent, examples.map(example => ` ${normalize(example)} `)]);

export function hasRequestId(text) {
    return requestIdPattern.test(text.normalize('NFKC'));
}

export function getBloodGroupSlot(text) {
    const normalized = normalize(text);
    const pattern = /(?:^| )(ab|a|b|o|bi|ey|এবি|এ|বি|ও)\s*(\+|-|positive|negative|pos|neg|plus|minus|পজিটিভ|পজেটিভ|নেগেটিভ|নেগেটিব|প্লাস|মাইনাস)(?= |$)/u;
    const match = normalized.match(pattern);
    if (!match) return null;
    const aliases = { bi: 'B', ey: 'A', 'এবি': 'AB', 'এ': 'A', 'বি': 'B', 'ও': 'O' };
    const positive = ['+', 'positive', 'pos', 'plus', 'পজিটিভ', 'পজেটিভ', 'প্লাস'].includes(match[2]);
    return {
        group: (aliases[match[1]] || match[1].toUpperCase()) + (positive ? '+' : '-'),
        withoutGroup: normalized.replace(pattern, ' ').replace(/\s+/g, ' ').trim()
    };
}

export function classifyChatIntent(text, bloodGroupSlot, awaitingBloodGroup = false) {
    if (hasRequestId(text)) return 'track';
    // Removing the group lets "need AB+ blood" match "need blood".
    const normalized = bloodGroupSlot?.withoutGroup ?? normalize(text);
    const intentText = ` ${normalized.replace(/\ban (?=(?:blood|donors?)\b)/g, 'a ')} `;
    for (const [intent, examples] of normalizedExamples) {
        if (examples.some(example => intentText.includes(example))) return intent;
    }
    if (bloodGroupSlot && /^(?:(?:blood )?donors?|ডোনার|রক্তদাতা|lagbe|dorkar|রক্ত|লাগবে|দরকার)?$/.test(normalized)) return 'find';
    if (bloodGroupSlot && awaitingBloodGroup &&
        /^(?:(?:the |my )?(?:blood )?group is|(?:amar |blood )?group|(?:রক্তের )?গ্রুপ)$/.test(normalized)) return 'find';
    return null;
}
