function normalizeSearchText(value) {
    return (value || '')
        .toString()
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function getSearchTokens(value) {
    const normalized = normalizeSearchText(value);
    return normalized ? normalized.split(' ') : [];
}

function getMaxEditDistance(token) {
    if (token.length <= 4) return 1;
    if (token.length <= 7) return 2;
    return 3;
}

function getEditDistance(a, b, maxDistance) {
    if (a === b) return 0;
    const aLen = a.length;
    const bLen = b.length;
    if (Math.abs(aLen - bLen) > maxDistance) return maxDistance + 1;
    let prev = new Array(bLen + 1);
    let curr = new Array(bLen + 1);
    for (let j = 0; j <= bLen; j += 1) prev[j] = j;
    for (let i = 1; i <= aLen; i += 1) {
        curr[0] = i;
        let rowMin = curr[0];
        const aChar = a[i - 1];
        for (let j = 1; j <= bLen; j += 1) {
            const cost = aChar === b[j - 1] ? 0 : 1;
            const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
            curr[j] = val;
            if (val < rowMin) rowMin = val;
        }
        if (rowMin > maxDistance) return maxDistance + 1;
        [prev, curr] = [curr, prev];
    }
    return prev[bLen];
}

function isFuzzyTokenMatch(token, word) {
    if (!token || !word) return false;
    if (word.includes(token)) return true;
    if (token.length <= 2) return false;
    const maxDistance = getMaxEditDistance(token);
    return getEditDistance(token, word, maxDistance) <= maxDistance;
}

function isFuzzyNameMatch(query, target) {
    const normalizedQuery = normalizeSearchText(query);
    if (!normalizedQuery) return true;
    const normalizedTarget = normalizeSearchText(target);
    if (!normalizedTarget) return false;
    if (normalizedTarget.includes(normalizedQuery)) return true;
    const queryTokens = normalizedQuery.split(' ');
    const targetTokens = normalizedTarget.split(' ');
    return queryTokens.some(token => targetTokens.some(word => isFuzzyTokenMatch(token, word)));
}

export { isFuzzyNameMatch };
