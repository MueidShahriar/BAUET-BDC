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

async function getPublicResponse(dataset) {
    let lastError;
    for (const origin of getApiOrigins()) {
        let response;
        try {
            response = await fetch(`${origin}/api/public/${dataset}`, {
                headers: { Accept: 'application/json' },
                signal: AbortSignal.timeout?.(10000)
            });
        } catch (error) {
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

export async function readPublicRecords(dataset) {
    const response = await getPublicResponse(dataset);
    return parsePublicRecords(await response.text(), dataset, response.url);
}

export function watchPublicRecords(dataset, onRecords, onError) {
    let lastResponse;
    let refreshing = false;
    let reportedError = false;

    async function refresh() {
        if (refreshing || document.hidden) return;
        refreshing = true;
        try {
            const response = await getPublicResponse(dataset);
            const data = await response.text();
            if (lastResponse === data) return;
            onRecords(parsePublicRecords(data, dataset, response.url));
            lastResponse = data;
        } catch (error) {
            if (lastResponse === undefined && !reportedError) {
                reportedError = true;
                onError(error);
            }
        } finally {
            refreshing = false;
        }
    }

    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    navigator.serviceWorker?.addEventListener('message', event => { if (event.data?.type === 'PUBLIC_SHELL_REFRESHED') refresh(); });
    window.setInterval(refresh, REFRESH_MS);
    refresh();
}
