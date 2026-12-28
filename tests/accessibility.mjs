import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

export async function audit({ cdp, evaluate, waitFor, routes, origin, delay, setSite }) {
    const source = await readFile(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
    await cdp('Network.setBypassServiceWorker', { bypass: true });
    await cdp('Page.addScriptToEvaluateOnNewDocument', { source });
    const failures = [];
    let screens = 0;
    async function scan(label) {
        const issues = await evaluate(`(async () => {
            await document.fonts.ready;
            const result = await axe.run(document, {
                runOnly: {type:'tag', values:['wcag2a','wcag2aa','wcag21a','wcag21aa']},
                resultTypes: ['violations']
            });
            return result.violations.flatMap(rule => rule.nodes.map(node =>
                rule.id + ' ' + node.target.join(' ') + ': ' + node.failureSummary
            ));
        })()`);
        for (const issue of issues) failures.push(label + ': ' + issue);
        screens++;
    }
    for (const width of [375, 1280]) {
        await cdp('Emulation.setDeviceMetricsOverride', {width, height:900, deviceScaleFactor:1, mobile:false});
        for (const route of [...routes, '/pages/admin.html?section=requests']) {
            const previous = await evaluate('performance.timeOrigin');
            await cdp('Page.navigate', {url: origin + route});
            await waitFor(`performance.timeOrigin > ${previous} && document.readyState === 'complete' && !document.body.classList.contains('loading')`);
            if (route.startsWith('/pages/admin')) await waitFor('document.body.classList.contains("admin-mode")');
            await delay(350);
            const label = route + ' ' + width + 'px';
            await scan(label);
            if (route === '/pages/admin.html') {
                for (const selector of ['.admin-errors-open', '.admin-site-open', '.dashboard-tools .admin-bin-open:last-child']) {
                    await waitFor('!!document.querySelector("' + selector + '")');
                    await evaluate('document.querySelector("' + selector + '").click()');
                    await waitFor('!!document.querySelector("dialog[open]")');
                    await delay(250);
                    await scan(label + ' ' + selector);
                    if (selector === '.admin-errors-open') {
                        await evaluate('document.querySelector("[data-view=performance]").click()');
                        await waitFor('document.querySelector("#admin-errors li")?.textContent.includes("427")');
                        await scan(label + ' performance');
                    }
                    await evaluate('document.querySelector("dialog[open]").close()');
                }
            }
        }
        setSite({ announcement:true, en:'Upcoming blood drive', bn:'আগামী রক্তদান কর্মসূচি' });
        await cdp('Page.navigate', {url: origin + '/pages/about.html'});
        await waitFor('!!document.querySelector("#bdc-notice") && !document.body.classList.contains("loading")');
        await scan('Announcement ' + width);
        setSite({maintenance:true});
        await evaluate('window.dispatchEvent(new Event("online"))');
        await waitFor('!!document.querySelector("#bdc-maintenance[open]")');
        await scan('Maintenance ' + width);
        setSite({maintenance:false, announcement:false});
    }
    assert.equal(failures.length, 0, failures.join('\n'));
    console.log('axe: ' + screens + ' screens passed WCAG 2.0/2.1 A and AA automated checks');
}
