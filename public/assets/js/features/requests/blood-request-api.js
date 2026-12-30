const API_PATH_PREFIX = '/api/blood-requests';
const EDITOR_API_ORIGIN = 'http://127.0.0.1:3010';
const LEGACY_API_ORIGIN = 'http://localhost:3000';

let activeApiOrigin = null;

function isLocalPreview() {
    return ['localhost', '127.0.0.1', '0.0.0.0'].includes(window.location.hostname);
}

function candidateOrigins() {
    const { hostname, origin, pathname } = window.location;
    if (!['localhost', '127.0.0.1', '0.0.0.0'].includes(hostname)) return [origin];
    const origins = pathname.startsWith('/public/')
        ? [EDITOR_API_ORIGIN, origin, LEGACY_API_ORIGIN]
        : [origin, LEGACY_API_ORIGIN, EDITOR_API_ORIGIN];
    return [...new Set(origins)];
}

async function fetchFrom(origin, path, options) {
    return fetch(`${origin}${path}`, {
        ...options,
        headers: {
            Accept: 'application/json',
            ...(options?.headers || {})
        }
    });
}

export async function fetchWithLocalFallback(path, options, expectJson = false) {
    const origins = [...new Set([...(activeApiOrigin ? [activeApiOrigin] : []), ...candidateOrigins()])];
    let lastError;
    for (let index = 0; index < origins.length; index += 1) {
        const origin = origins[index];
        let response;
        try {
            response = await fetchFrom(origin, path, options);
        } catch (error) {
            if (options?.signal?.aborted || error?.name === 'AbortError' || error?.name === 'TimeoutError') throw error;
            lastError = error;
            continue;
        }
        const isJson = response.headers.get('content-type')?.includes('application/json');
        // A JSON 404 is an API lookup result, not a missing preview server.
        const missingLocalRoute = isLocalPreview() && !isJson &&
            ([404, 405].includes(response.status) || (expectJson && response.ok));
        if (missingLocalRoute) {
            lastError = new Error(`No API route at ${origin}.`);
            continue;
        }
        activeApiOrigin = origin;
        return response;
    }
    if (isLocalPreview()) {
        throw new Error('Blood request server is unavailable in this preview. Start npm run dev:preview (port 3010) or npm start (port 3000), then try again.');
    }
    throw lastError || new Error('Could not connect to the blood request service.');
}

function fallbackError(response) {
    if (response.status === 404 || response.status === 405) {
        return 'Blood request service is not available on this deployment. Deploy the latest server code and try again.';
    }
    if (response.status === 413) return 'The uploaded requisition slip is too large.';
    if (response.status >= 500) return 'Blood request service is temporarily unavailable. Please try again.';
    return 'The blood request could not be completed.';
}

export async function requestBloodApi(path = '', options = {}) {
    const normalizedPath = path ? `/${String(path).replace(/^\/+/, '')}` : '';
    let response;
    try {
        response = await fetchWithLocalFallback(`${API_PATH_PREFIX}${normalizedPath}`, options, true);
    } catch (error) {
        if (error?.message?.startsWith('Blood request server')) throw error;
        throw new Error('Could not connect to the blood request service. Check your connection and try again.');
    }

    const contentType = response.headers.get('content-type') || '';
    const result = contentType.includes('application/json')
        ? await response.json().catch(() => null)
        : null;

    if (!response.ok) throw new Error(result?.error || fallbackError(response));
    if (!result || typeof result !== 'object' || Array.isArray(result)) {
        throw new Error('Invalid response from the blood request service. Please try again.');
    }
    return result;
}
