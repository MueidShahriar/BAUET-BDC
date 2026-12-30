const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');

test('cancelled preview requests do not retry other origins; missing routes still fall back', async t => {
    const priorWindow = global.window;
    global.window = { location: { hostname: '127.0.0.1', origin: 'http://127.0.0.1:9999', pathname: '/' } };
    t.after(() => { if (priorWindow === undefined) delete global.window; else global.window = priorWindow; });
    const load = async path => import('data:text/javascript;base64,' + Buffer.from(await readFile(path, 'utf8')).toString('base64'));
    const { fetchWithLocalFallback } = await load('public/assets/js/features/requests/blood-request-api.js');
    const { readPublicRecords } = await load('public/assets/js/core/public-records.js');
    for (const name of ['AbortError', 'TimeoutError']) {
        const failure = new DOMException('Stopped', name);
        const fetchMock = t.mock.method(global, 'fetch', async () => { throw failure; });
        await assert.rejects(fetchWithLocalFallback('/api/site-status'), error => error === failure);
        assert.equal(fetchMock.mock.callCount(), 1);
        fetchMock.mock.resetCalls();
        await assert.rejects(readPublicRecords('donors'), error => error === failure);
        assert.equal(fetchMock.mock.callCount(), 1);
        fetchMock.mock.restore();
    }
    const fetched = [];
    t.mock.method(global, 'fetch', async url => {
        fetched.push(url);
        return fetched.length === 1 ? new Response('Not found', { status: 404 }) :
            Response.json({ maintenance: false });
    });
    const response = await fetchWithLocalFallback('/api/site-status', {}, true);
    assert.equal(response.status, 200);
    assert.equal(fetched.length, 2);
});
