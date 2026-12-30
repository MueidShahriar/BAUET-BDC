// Talks to the site's own server (committee-service.js) for the executive committee.
// Used when the Firebase rules do not let the browser read or write the committee directly.
// Same local servers as public-records.js: `npm start` (port 3000) or, next to the
// editor's Live Preview, `npm run dev:preview` (port 3010).
const EDITOR_API_ORIGIN = 'http://127.0.0.1:3010';
const LEGACY_API_ORIGIN = 'http://localhost:3000';

let activeOrigin = null;

function candidateOrigins() {
    if (activeOrigin !== null) return [activeOrigin];
    const { hostname, origin, pathname } = window.location;
    if (!['localhost', '127.0.0.1', '0.0.0.0'].includes(hostname)) return [origin];
    const origins = pathname.startsWith('/public/')
        ? [EDITOR_API_ORIGIN, origin, LEGACY_API_ORIGIN]
        : [origin, LEGACY_API_ORIGIN, EDITOR_API_ORIGIN];
    return [...new Set(origins)];
}

async function request(path, options = {}) {
    let lastError = new Error('The committee server could not be reached.');
    for (const origin of candidateOrigins()) {
        let response;
        try {
            response = await fetch(`${origin}${path}`, {
                ...options,
                headers: { Accept: 'application/json', ...(options.headers || {}) },
                signal: AbortSignal.timeout?.(20000)
            });
        } catch (error) {
            lastError = error;
            continue;
        }
        const isJson = response.headers.get('content-type')?.includes('application/json');
        // A static preview server answers with 404 or an HTML page: try the next origin.
        if (!isJson && (response.ok || [404, 405].includes(response.status))) {
            lastError = new Error('The committee server is not running here.');
            continue;
        }
        activeOrigin = origin;
        const body = await response.json().catch(() => ({}));
        if (!response.ok) {
            const error = new Error(body.error || `Committee server error (HTTP ${response.status}).`);
            error.status = response.status;
            throw error;
        }
        return body;
    }
    throw lastError;
}

/** { meta, positions, members } without photos. */
export function fetchCommitteeFromServer() {
    return request('/api/public/committee');
}

/** Saves a multi-path update (relative to executiveCommittee) as the signed-in admin. */
export async function saveCommitteeOnServer(updates, user) {
    if (!user?.getIdToken) throw new Error('Your admin session has ended. Please sign in again.');
    const token = await user.getIdToken();
    return request('/api/admin/committee', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ updates })
    });
}

/** A photo URL served by the server; the version makes a replaced photo load fresh. */
export function committeePhotoUrl(memberId, version = 0) {
    const origin = activeOrigin ?? window.location.origin;
    return `${origin}/api/public/committee/photos/${encodeURIComponent(memberId)}?v=${encodeURIComponent(version || 0)}`;
}

export function isPermissionError(error) {
    return /permission/i.test(`${error?.code || ''} ${error?.message || ''}`);
}
