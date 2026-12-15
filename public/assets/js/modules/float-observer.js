export function initFloatObserver() {
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let __floatIO__ = null;
    function registerFloatEls(root = document) {
        const els = root.querySelectorAll('.float-in:not([data-float-registered])');
        if (!els.length) return;
        if (reduceMotion) {
            els.forEach(el => {
                el.classList.add('is-visible');
                el.setAttribute('data-float-registered', '1');
            });
            return;
        }
        if ('IntersectionObserver' in window) {
            if (!__floatIO__) {
                __floatIO__ = new IntersectionObserver((entries) => {
                    // Stagger only the cards that enter together, and keep it short,
                    // so content further down the page never waits seconds to appear.
                    entries
                        .filter(entry => entry.isIntersecting && !entry.target.classList.contains('float-done'))
                        .forEach((entry, i) => {
                            entry.target.style.setProperty('--delay', `${Math.min(i, 4) * 70}ms`);
                            entry.target.classList.add('is-visible', 'float-done');
                            __floatIO__.unobserve(entry.target);
                        });
                }, {
                    threshold: 0.12,
                    rootMargin: '0px 0px -4% 0px'
                });
            }
            els.forEach(el => {
                el.setAttribute('data-float-registered', '1');
                __floatIO__.observe(el);
            });
        } else {
            els.forEach(el => {
                el.classList.add('is-visible');
                el.setAttribute('data-float-registered', '1');
            });
        }
    }
    window.registerFloatEls = registerFloatEls;
    registerFloatEls(document);
}
