const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');

// Use exact path casing even on case-insensitive development filesystems.
const files = new Set(readdirSync('public', { recursive: true }).map(file => file.split(path.sep).join('/')));
const read = file => readFileSync(path.join('public', file), 'utf8');

test('page assets, module imports and offline cache references resolve', () => {
    const missing = [];
    const check = (from, ref) => {
        const target = new URL(ref, 'https://local.test/' + from);
        if (target.origin !== 'https://local.test') return;
        const file = decodeURIComponent(target.pathname.slice(1)) || 'index.html';
        if (!files.has(file)) missing.push(from + ' -> ' + ref);
    };
    for (const file of files) {
        if (file.endsWith('.html')) {
            for (const [, url] of read(file).matchAll(/\b(?:href|src)=["']([^"']+)["']/g)) check(file, url);
        } else if (file.endsWith('.css')) {
            for (const [, url] of read(file).matchAll(/url\(["']?([^"')]+)["']?\)/g)) check(file, url);
        } else if (/\.m?js$/.test(file)) {
            for (const [, url] of read(file).matchAll(/(?:\bfrom\s+|\bimport\s*\(?\s*)["'](\.{1,2}\/[^"']+)["']/g)) check(file, url);
        }
    }
    const precache = read('service-worker.js').match(/const PRECACHE_URLS = \[([^\]]+)\]/)[1];
    for (const [, url] of precache.matchAll(/["'](\/[^"']*)["']/g)) check('service-worker.js', url);
    assert.deepEqual(missing, []);
});
