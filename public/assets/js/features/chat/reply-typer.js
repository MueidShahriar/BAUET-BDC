function createReplyTyper(bubble, scrollToBottom, shouldAnimate) {
    const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
    const frameInterval = 20;
    const thinkingUntil = performance.now() + 450;
    let characters = [];
    let shown = 0;
    let timer;
    let complete;
    let finishBy;

    function advance() {
        timer = undefined;
        const remaining = Math.max(0, characters.length - shown);
        const framesLeft = complete ? Math.max(1, Math.ceil((finishBy - performance.now()) / frameInterval)) : Infinity;
        const animate = shouldAnimate();
        const step = animate ? Math.max(1, Math.ceil(remaining / framesLeft)) : remaining;
        shown = Math.min(shown + step, characters.length);
        bubble.setAttribute('aria-busy', 'true');
        bubble.classList.toggle('chatbot-streaming', animate && characters.length > 0);
        bubble.textContent = characters.slice(0, shown).join('');
        scrollToBottom();

        if (shown < characters.length) {
            timer = window.setTimeout(advance, frameInterval);
        } else if (complete) {
            const finish = complete;
            complete = undefined;
            finish();
        }
    }

    function update(text) {
        if (shown && !text.startsWith(characters.slice(0, shown).join(''))) shown = 0;
        characters = segmenter ? Array.from(segmenter.segment(text), part => part.segment) : Array.from(text);
        if (timer !== undefined) return;
        const thinkingTimeLeft = thinkingUntil - performance.now();
        if (thinkingTimeLeft > 0) timer = window.setTimeout(advance, thinkingTimeLeft);
        else advance();
    }

    return {
        update,
        finish(text, html) {
            return new Promise(resolve => {
                finishBy = Math.max(performance.now(), thinkingUntil) + 1100;
                complete = () => {
                    bubble.innerHTML = html;
                    bubble.classList.remove('chatbot-streaming');
                    bubble.removeAttribute('aria-busy');
                    scrollToBottom();
                    resolve();
                };
                update(text);
            });
        }
    };
}

export { createReplyTyper };
