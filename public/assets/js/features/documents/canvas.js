const logoUrl = new URL('../../../../image/bauet-bdc-logo.webp', import.meta.url).href;
const certificateLogoUrl = new URL('../../../../image/bauet-bdc-report-logo.webp', import.meta.url).href;
const signatureUrl = new URL('../../../../image/sign.webp', import.meta.url).href;
const donorCardMotto = 'Donate Blood, Save Live';
const SANS = 'Inter, "Segoe UI", Arial, sans-serif';
const SCRIPT = '"Dancing Script", "Brush Script MT", "Segoe Script", cursive';

function loadArtwork(src) {
    return new Promise(resolve => {
        if (!src) {
            resolve(null);
            return;
        }
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.onload = () => resolve(image);
        image.onerror = () => resolve(null);
        image.src = src;
    });
}

let fontsReady;
/** Loads the fonts the documents are drawn with; gives up after a moment and falls back. */
function loadDocumentFonts() {
    if (fontsReady) return fontsReady;
    let stylesheet = Promise.resolve();
    if (!document.querySelector('link[href*="Dancing+Script"]')) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = 'https://fonts.googleapis.com/css2?family=Dancing+Script:wght@700&display=swap';
        stylesheet = new Promise(resolve => {
            link.onload = resolve;
            link.onerror = resolve;
        });
        document.head.append(link);
    }
    const faces = ['700 72px "Dancing Script"', '800 30px Inter', '700 16px Inter', '600 14px Inter', '400 16px Inter'];
    fontsReady = Promise.race([
        stylesheet.then(() => Promise.all(faces.map(face => document.fonts?.load(face).catch(() => [])))),
        new Promise(resolve => setTimeout(resolve, 2500)),
    ]);
    return fontsReady;
}

function formatDocumentDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-GB');
}

function prepareSignature(image) {
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);

    // Turn paper brightness into transparency while keeping the antialiased ink edges.
    for (let index = 0; index < pixels.data.length; index += 4) {
        const brightness = 0.2126 * pixels.data[index] + 0.7152 * pixels.data[index + 1] + 0.0722 * pixels.data[index + 2];
        const inkOpacity = Math.min(1, Math.max(0, (247 - brightness) / 210));
        pixels.data[index] = 38;
        pixels.data[index + 1] = 28;
        pixels.data[index + 2] = 26;
        pixels.data[index + 3] *= inkOpacity;
    }
    ctx.putImageData(pixels, 0, 0);
    return canvas;
}

/** Total donations: the larger of the saved total and the logged donations. */

/* ---------- drawing helpers ---------- */

function drawText(ctx, value, x, y, { font, color, align = 'left', maxWidth, spacing = 0, baseline = 'alphabetic' }) {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    const spaced = spacing && 'letterSpacing' in ctx;
    if (spaced) ctx.letterSpacing = `${spacing}px`;
    if (maxWidth) ctx.fillText(String(value), x, y, maxWidth);
    else ctx.fillText(String(value), x, y);
    if (spaced) ctx.letterSpacing = '0px';
    ctx.textBaseline = 'alphabetic';
}

function textWidth(ctx, value, font, spacing = 0) {
    ctx.font = font;
    const spaced = spacing && 'letterSpacing' in ctx;
    if (spaced) ctx.letterSpacing = `${spacing}px`;
    const width = ctx.measureText(String(value)).width;
    if (spaced) ctx.letterSpacing = '0px';
    return width;
}

/** A blood drop of the given height, centred on (cx, cy). */
function dropPath(ctx, cx, cy, size) {
    const radius = size * 0.32;
    const top = cy - size / 2;
    const bulb = cy + size / 2 - radius;
    ctx.beginPath();
    ctx.moveTo(cx, top);
    ctx.bezierCurveTo(cx + radius * 0.35, top + size * 0.28, cx + radius, bulb - radius * 0.55, cx + radius, bulb);
    ctx.arc(cx, bulb, radius, 0, Math.PI, false);
    ctx.bezierCurveTo(cx - radius, bulb - radius * 0.55, cx - radius * 0.35, top + size * 0.28, cx, top);
    ctx.closePath();
}

function diamond(ctx, x, y, size) {
    ctx.beginPath();
    ctx.moveTo(x, y - size);
    ctx.lineTo(x + size, y);
    ctx.lineTo(x, y + size);
    ctx.lineTo(x - size, y);
    ctx.closePath();
    ctx.fill();
}

function drawImageCover(ctx, image, x, y, width, height) {
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const sw = width / scale;
    const sh = height / scale;
    ctx.drawImage(image, (image.naturalWidth - sw) / 2, (image.naturalHeight - sh) / 2, sw, sh, x, y, width, height);
}

/* ---------- certificate ---------- */

export { formatDocumentDate, drawText, SANS, dropPath, drawImageCover, textWidth, donorCardMotto, loadArtwork, logoUrl, loadDocumentFonts, certificateLogoUrl, signatureUrl, prepareSignature, diamond, SCRIPT };
