(function () {
    const vp = document.querySelector('meta[name="viewport"]');
    if (vp) {
        const desired = 'width=device-width, initial-scale=1';
        if (vp.getAttribute('content') !== desired) {
            vp.setAttribute('content', desired);
        }
    }

})();

// Independent of the Firebase module graph so startup failures are visible.
// Do not transmit exception text, URLs, user identifiers or form contents.
(() => {
    const slug = location.pathname.split('/').pop().replace(/\.html$/i, '');
    const page = !slug || slug === 'index' ? 'home' : slug;
    if (!/^(?:home|404|about|admin(?:-committee|-events|-feedback|-members|-recent|-search)?|certificate|committee|donationGuide|donor|donor-card|events|join|leaderboard|pdf|preloader|profile|request-blood|search|verify|visitor-stats)$/.test(page)) return;
    if (page !== 'preloader') {
        import('./modules/site-status.js?v=1').then(module => module.startSiteServices(page)).catch(() => {});
    }
    const reported = new Set();
    function report(kind, line = 0) {
        if (reported.size >= 4 || reported.has(kind) || !navigator.onLine) return;
        reported.add(kind);
        fetch('/api/diagnostics', {
            method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ page, kind, line: Math.min(100000, line || 0) })
        }).catch(() => {});
    }
    window.addEventListener('error', event => {
        if (event.target instanceof HTMLScriptElement || event.target instanceof HTMLLinkElement) {
            const script = event.target instanceof HTMLScriptElement;
            if (!script && event.target.rel !== 'stylesheet') return;
            if (new URL(script ? event.target.src : event.target.href, location.href).origin !== location.origin) return;
            report(script ? 'Script' : 'Style');
        } else if (event instanceof ErrorEvent) {
            const name = event.error?.name;
            report(['SyntaxError', 'RangeError', 'TypeError', 'ReferenceError'].includes(name) ? name : 'Error', event.lineno);
        }
    }, true);
    window.addEventListener('unhandledrejection', () => report('Promise'));
    window.addEventListener('bdc:startup-error', () => report('Startup'));
    // If a module failed to load, a native GET would put private fields in the URL.
    window.addEventListener('submit', event => {
        if (event.defaultPrevented || !event.target.matches('form:not([action]):not([method])')) return;
        event.preventDefault();
        const form = event.target;
        if (form.querySelector('[data-form-unavailable]')) return;
        const status = document.createElement('p');
        status.dataset.formUnavailable = '';
        status.setAttribute('role', 'alert');
        status.textContent = document.documentElement.lang === 'bn'
            ? 'ফর্মটি চালু হয়নি। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
            : 'The form is not ready. Check your connection and try again.';
        form.append(status);
        report('Startup');
    });
    const privatePage = /^(?:admin.*|profile|certificate|donor|donor-card|pdf)$/.test(page);
    if (!privatePage && page !== 'preloader') {
        const reveal = () => {
            if (!document.body.classList.contains('loading')) return;
            document.body.classList.remove('loading');
            document.querySelectorAll('.float-in').forEach(el => el.classList.add('is-visible'));
            const loader = document.getElementById('page-loader');
            if (loader) { loader.hidden = true; loader.style.display = 'none'; }
            document.dispatchEvent(new Event('preloader:done'));
            report('Startup');
        };
        if (navigator.onLine) {
            const timeout = setTimeout(reveal, 8000);
            document.addEventListener('preloader:done', () => clearTimeout(timeout), { once: true });
        } else reveal();
    }
})();
