const REFRESH_MS = 30000;
const EDITOR_API_ORIGIN = 'http://127.0.0.1:3010';
const LEGACY_API_ORIGIN = 'http://localhost:3000';

function getApiOrigins() {
    const { hostname, origin, pathname } = window.location;
    if (!['localhost', '127.0.0.1', '0.0.0.0'].includes(hostname)) return [origin];
    const origins = pathname.startsWith('/public/')
        ? [EDITOR_API_ORIGIN, origin, LEGACY_API_ORIGIN]
        : [origin, LEGACY_API_ORIGIN, EDITOR_API_ORIGIN];
    return [...new Set(origins)];
}

async function getPublicResponse(dataset, signal) {
    const timeout = AbortSignal.timeout?.(10000);
    const requestSignal = signal && timeout ? AbortSignal.any([signal, timeout]) : signal || timeout;
    let lastError;
    for (const origin of getApiOrigins()) {
        let response;
        try {
            response = await fetch(`${origin}/api/public/${dataset}`, {
                headers: { Accept: 'application/json' },
                signal: requestSignal
            });
        } catch (error) {
            if (error?.name === 'AbortError' || error?.name === 'TimeoutError') throw error;
            lastError = error;
            continue;
        }

        if (response.ok && response.headers.get('content-type')?.includes('application/json')) return response;

        lastError = response.ok
            ? new Error(`Public ${dataset} did not return JSON.`)
            : new Error(`Public ${dataset} request failed (HTTP ${response.status}).`);
        if (!response.ok && ![404, 405].includes(response.status)) throw lastError;
    }
    throw lastError;
}

function parsePublicRecords(data, dataset, responseUrl) {
    const records = JSON.parse(data);
    if (!Array.isArray(records)) throw new Error(`Invalid public ${dataset} response.`);
    // Donor photos arrive as server paths; resolve them against the server that sent the list.
    records.forEach(record => {
        if (typeof record?.profilePhoto === 'string' && record.profilePhoto.startsWith('/api/')) {
            record.profilePhoto = new URL(record.profilePhoto, responseUrl || window.location.href).href;
        }
    });
    return records;
}

// Coalesce overlapping requests (e.g. the homepage and the assistant). No
// donor data is persisted to localStorage, IndexedDB or the service worker.
const inFlight = new Map();
function fetchRecords(dataset) {
    if (!inFlight.has(dataset)) {
        const task = getPublicResponse(dataset)
            .then(async response => ({ data: await response.text(), url: response.url }))
            .finally(() => inFlight.delete(dataset));
        inFlight.set(dataset, task);
    }
    return inFlight.get(dataset);
}

export async function readPublicRecords(dataset) {
    const { data, url } = await fetchRecords(dataset);
    return parsePublicRecords(data, dataset, url);
}

export async function readDonorSearchPage(query, signal) {
    const params = new URLSearchParams(query);
    const response = await getPublicResponse(`donors/search?${params}`, signal);
    const page = await response.json();
    if (!Array.isArray(page.records) || !Number.isSafeInteger(page.total) || page.total < 0 ||
        !Number.isSafeInteger(page.totalDonors) || page.totalDonors < page.total ||
        !Number.isSafeInteger(page.offset) || page.offset < 0 ||
        !Number.isSafeInteger(page.limit) || page.limit < 1 || page.limit > 100 || page.records.length > page.limit) {
        throw new Error('Invalid donor search response.');
    }
    page.records = parsePublicRecords(JSON.stringify(page.records), 'donors', response.url);
    return page;
}

export function watchPublicRecords(dataset, onRecords, onError) {
    let lastResponse, timer;
    let refreshing = false;
    let failures = 0;
    let lastSuccess = 0;

    async function refresh() {
        if (refreshing) return;
        clearTimeout(timer);
        if (document.hidden || !navigator.onLine || document.documentElement.hasAttribute('data-maintenance')) return;
        const age = Date.now() - lastSuccess;
        if (age < 5000) {
            timer = setTimeout(refresh, REFRESH_MS - age);
            return;
        }
        refreshing = true;
        try {
            const { data, url } = await fetchRecords(dataset);
            if (data !== lastResponse) {
                onRecords(parsePublicRecords(data, dataset, url));
                lastResponse = data;
            }
            lastSuccess = Date.now();
            failures = 0;
        } catch (error) {
            failures++;
            if (lastResponse === undefined && failures === 1) onError(error);
        } finally {
            refreshing = false;
            const slow = navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType);
            const delay = failures ? Math.min(120000, 5000 * 2 ** (failures - 1)) : REFRESH_MS * (slow ? 3 : 1);
            if (!document.hidden && navigator.onLine) timer = setTimeout(refresh, delay);
        }
    }
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('bdc:maintenance-change', refresh);
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    navigator.serviceWorker?.addEventListener('message', event => {
        if (event.data?.type === 'PUBLIC_SHELL_REFRESHED') refresh();
    });
    refresh();
}
