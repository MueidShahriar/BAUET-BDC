function initContactScroll() {
    const fastScrollTo = (el, duration = 250) => {
        const root = document.documentElement;
        const headerH = parseFloat(getComputedStyle(root).getPropertyValue('--header-height')) || 0;
        const targetY = el.getBoundingClientRect().top + window.pageYOffset - headerH;
        const startY = window.pageYOffset;
        const dist = targetY - startY;
        const t0 = performance.now();
        const ease = t => 1 - Math.pow(1 - t, 3);
        const step = now => {
            const p = Math.min(1, (now - t0) / duration);
            window.scrollTo(0, startY + dist * ease(p));
            if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    };
    document.querySelectorAll('a[href="#contact"]').forEach(link => {
        link.addEventListener('click', e => {
            const target = document.getElementById('contact');
            if (!target) return;
            e.preventDefault();
            const mm = document.getElementById('mobile-menu');
            if (mm && !mm.classList.contains('hidden')) mm.classList.add('hidden');
            const prefersReduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
            if (prefersReduce) {
                const hH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-height')) || 0;
                window.scrollTo(0, target.getBoundingClientRect().top + window.pageYOffset - hH);
            } else {
                fastScrollTo(target, 160);
            }
            history.pushState ? history.pushState(null, '', '#contact') : (location.hash = '#contact');
        });
    });
}

export { initContactScroll };
