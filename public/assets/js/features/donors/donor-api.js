export async function donorApi(path, user, body) {
    const local = ['localhost', '127.0.0.1', '0.0.0.0'].includes(location.hostname);
    const origins = local ? [...new Set([location.origin, 'http://127.0.0.1:3010', 'http://localhost:3000'])] : [location.origin];
    const headers = { Accept: 'application/json' };
    if (user) headers.Authorization = `Bearer ${await user.getIdToken()}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    let error;
    for (const origin of origins) {
        let response;
        try {
            response = await fetch(`${origin}/api/${path}`, { method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store', signal: AbortSignal.timeout(12000) });
        } catch (failure) { error = failure; continue; }
        if (!response.headers.get('content-type')?.includes('application/json')) { error = new Error('API unavailable.'); continue; }
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Request failed.');
        return result;
    }
    throw error || new Error('API unavailable.');
}
