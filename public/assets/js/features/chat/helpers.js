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

function chatLink(href, label) {
    return `<a class="chatbot-chip" href="${href}">${label}</a>`;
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

export { normalizeQuestionForKB, inLanguage, escapeHtml, chatLink, getPageHref, getRequestHref, getSearchHref, getContactHref, isBangla, detectLang, formatPlainTextForHtml, getReplyPreview, stripHtml };
