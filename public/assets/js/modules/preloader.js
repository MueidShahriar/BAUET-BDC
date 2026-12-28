export async function finishPreloader(skipLoad = false) {
    const loader = document.getElementById('page-loader');
    if (!loader || loader.dataset.finishing === 'true') return;

    loader.dataset.finishing = 'true';
    if (skipLoad !== true && document.readyState !== 'complete') {
        await new Promise(resolve => window.addEventListener('load', resolve, { once: true }));
    }

    const fill = loader.querySelector('.logo-fill');
    if (fill && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const currentClipPath = window.getComputedStyle(fill).clipPath;
        fill.getAnimations?.().find(animation => animation.animationName === 'pageLoadUp')?.cancel();
        fill.style.animation = 'none';
        fill.style.transition = 'none';
        fill.style.clipPath = currentClipPath;
        void fill.offsetWidth;

        const topInset = Number.parseFloat(currentClipPath.match(/inset\(\s*([\d.]+)%/)?.[1] ?? '100');
        const transitionDuration = Math.max(250, Math.min(700, topInset * 7));
        fill.style.transition = `clip-path ${transitionDuration}ms ease-out`;

        await new Promise(resolve => {
            let timeoutId;
            const finish = () => {
                window.clearTimeout(timeoutId);
                fill.removeEventListener('transitionend', onTransitionEnd);
                resolve();
            };
            const onTransitionEnd = event => {
                if (event.target === fill && event.propertyName === 'clip-path') finish();
            };
            fill.addEventListener('transitionend', onTransitionEnd);
            timeoutId = window.setTimeout(finish, transitionDuration + 50);
            requestAnimationFrame(() => {
                fill.style.clipPath = 'inset(0% 0 0 0)';
            });
        });
    }

    loader.style.transition = 'none';
    loader.style.opacity = '1';
    loader.hidden = true;
    loader.setAttribute('aria-hidden', 'true');
    loader.style.display = 'none';
    document.body.classList.remove('loading');
    document.dispatchEvent(new Event('preloader:done'));
}

export function initPreloader({ waitForAuth = false, maxWaitMs = 0 } = {}) {
    if (waitForAuth) {
        if (maxWaitMs > 0) window.setTimeout(finishPreloader, maxWaitMs);
        return;
    }

    if (document.readyState === 'complete') {
        finishPreloader();
    } else {
        window.addEventListener('load', finishPreloader, { once: true });
        // Optional fonts, images and trackers must not keep a rendered public page hidden.
        const timeout = window.setTimeout(() => finishPreloader(true), 3000);
        document.addEventListener('preloader:done', () => window.clearTimeout(timeout), { once: true });
    }
}
