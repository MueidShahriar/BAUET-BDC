import { issueVerifiedDocument, verificationData, createVerificationBadge, drawVerificationBadge } from "./document-verification.js?v=3";
import { loadJsPdf } from './pdf-report.js?v=2';

import { t } from './language-ui.js?v=10';
import {
    formatPhoneForDisplay,
    getDonorEligibilityStatus,
    getInitials,
    normalizeDonorId,
    parseDonationDate,
} from './utils.js?v=1';

const logoUrl = new URL('../../../image/bauet-bdc-logo.webp', import.meta.url).href;
const certificateLogoUrl = new URL('../../../image/bauet-bdc-report-logo.webp', import.meta.url).href;
const signatureUrl = new URL('../../../image/sign.webp', import.meta.url).href;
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

export async function generateCertificate(donorData, recentDonations) {
    const verification = await issueVerifiedDocument('certificate');
    donorData = verificationData(donorData, verification);
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 850;
    const [logo, signature, badge] = await Promise.all([
        loadArtwork(certificateLogoUrl).then(image => image || loadArtwork(logoUrl)),
        loadArtwork(signatureUrl),
        createVerificationBadge(verification.id),
        loadDocumentFonts(),
    ]);
    drawCertificate(canvas, donorData, { logo, badge, signature: signature ? prepareSignature(signature) : null, total: String(verification.total) });
    return canvas;
}

function drawCorner(ctx, x, y, sx, sy, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.fillRect(9, 9, 70, 4);
    ctx.fillRect(9, 9, 4, 70);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(9, 9, 46, 0, Math.PI / 2);
    ctx.stroke();
    diamond(ctx, 31, 31, 7);
    ctx.restore();
}

function drawRibbon(ctx, cx, y, width, height, label) {
    ctx.fillStyle = '#4a1428';
    [-1, 1].forEach(side => {
        const inner = cx + side * (width / 2 - 12);
        const outer = cx + side * (width / 2 + 36);
        ctx.beginPath();
        ctx.moveTo(inner, y + 9);
        ctx.lineTo(outer, y + 9);
        ctx.lineTo(outer - side * 15, y + 9 + height / 2);
        ctx.lineTo(outer, y + 9 + height);
        ctx.lineTo(inner, y + 9 + height);
        ctx.closePath();
        ctx.fill();
    });
    const band = ctx.createLinearGradient(cx - width / 2, 0, cx + width / 2, 0);
    band.addColorStop(0, '#76203c');
    band.addColorStop(0.5, '#a02a4c');
    band.addColorStop(1, '#76203c');
    ctx.fillStyle = band;
    ctx.fillRect(cx - width / 2, y, width, height);
    ctx.strokeStyle = 'rgba(232, 205, 150, 0.85)';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - width / 2 + 5, y + 5, width - 10, height - 10);
    drawText(ctx, label, cx, y + height / 2 + 1, { font: `700 16px ${SANS}`, color: '#f6e3bd', align: 'center', spacing: 6, baseline: 'middle' });
}

function drawSeal(ctx, x, y) {
    ctx.fillStyle = '#76203c';
    [-1, 1].forEach(side => {
        ctx.beginPath();
        ctx.moveTo(x + side * 6, y + 24);
        ctx.lineTo(x + side * 34, y + 24);
        ctx.lineTo(x + side * 46, y + 76);
        ctx.lineTo(x + side * 34, y + 68);
        ctx.lineTo(x + side * 24, y + 80);
        ctx.closePath();
        ctx.fill();
    });
    const spikes = 40;
    const outer = 58;
    const inner = 52;
    const gold = ctx.createRadialGradient(x - 18, y - 18, 6, x, y, outer);
    gold.addColorStop(0, '#f6e2a8');
    gold.addColorStop(1, '#b08a4a');
    ctx.fillStyle = gold;
    ctx.beginPath();
    for (let index = 0; index < spikes * 2; index += 1) {
        const radius = index % 2 ? inner : outer;
        const angle = (index * Math.PI) / spikes;
        ctx.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
    }
    ctx.closePath();
    ctx.fill();
    const plum = ctx.createRadialGradient(x - 12, y - 14, 4, x, y, 46);
    plum.addColorStop(0, '#9b2848');
    plum.addColorStop(1, '#5a1830');
    ctx.fillStyle = plum;
    ctx.beginPath();
    ctx.arc(x, y, 45, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f1d79a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(241, 215, 154, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, 39, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    dropPath(ctx, x, y - 7, 36);
    ctx.fill();
    drawText(ctx, 'HERO', x, y + 27, { font: `800 10px ${SANS}`, color: '#f6e2a8', align: 'center', spacing: 3 });
}

function drawCertificate(canvas, donorData, { logo, badge, signature, total }) {
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    const center = width / 2;
    const accent = '#7a1f3d';
    const ink = '#2f2128';
    const muted = '#6b5560';
    const gold = '#b08a4a';

    const band = ctx.createLinearGradient(0, 0, width, height);
    band.addColorStop(0, '#2b1424');
    band.addColorStop(0.5, '#6b2443');
    band.addColorStop(1, '#2b1424');
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, width, height);

    const paper = ctx.createRadialGradient(center, height / 2, 120, center, height / 2, 720);
    paper.addColorStop(0, '#fffdf8');
    paper.addColorStop(1, '#f2e4cf');
    ctx.fillStyle = paper;
    ctx.fillRect(20, 20, width - 40, height - 40);

    if (logo) {
        const size = 430;
        ctx.save();
        ctx.globalAlpha = 0.055;
        ctx.drawImage(logo, center - size / 2, (height - size) / 2 + 20, size, size);
        ctx.restore();
    }

    ctx.strokeStyle = gold;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(34, 34, width - 68, height - 68);
    ctx.lineWidth = 1;
    ctx.strokeRect(42, 42, width - 84, height - 84);
    [[42, 42, 1, 1], [width - 42, 42, -1, 1], [42, height - 42, 1, -1], [width - 42, height - 42, -1, -1]]
        .forEach(([x, y, sx, sy]) => drawCorner(ctx, x, y, sx, sy, gold));

    if (logo) ctx.drawImage(logo, center - 44, 60, 88, 88);
    ctx.fillStyle = gold;
    ctx.fillRect(center - 236, 103, 160, 1.5);
    ctx.fillRect(center + 76, 103, 160, 1.5);
    diamond(ctx, center - 240, 104, 4);
    diamond(ctx, center + 240, 104, 4);

    drawText(ctx, 'BAUET BLOOD DONATION CLUB', center, 184, { font: `800 20px ${SANS}`, color: accent, align: 'center', spacing: 5 });
    drawText(ctx, 'CERTIFICATE', center, 254, { font: 'bold 64px Georgia, "Times New Roman", serif', color: ink, align: 'center', spacing: 10 });
    drawRibbon(ctx, center, 272, 340, 40, 'OF APPRECIATION');

    drawText(ctx, 'This certificate is proudly presented to', center, 366, { font: 'italic 22px Georgia, serif', color: muted, align: 'center' });
    drawText(ctx, donorData.fullName || 'Donor', center, 446, { font: `700 76px ${SCRIPT}`, color: accent, align: 'center', maxWidth: 900 });
    ctx.fillStyle = gold;
    ctx.fillRect(center - 300, 468, 284, 1.5);
    ctx.fillRect(center + 16, 468, 284, 1.5);
    diamond(ctx, center, 469, 6);

    drawText(ctx, 'in grateful recognition of your selfless, voluntary blood donation.', center, 510, { font: '21px Georgia, serif', color: ink, align: 'center', maxWidth: 980 });
    drawText(ctx, 'Your generosity is a gift of life to someone in need.', center, 540, { font: '21px Georgia, serif', color: ink, align: 'center', maxWidth: 980 });

    const donationDate = parseDonationDate(donorData.lastDonateDate);
    const facts = [
        ['LAST DONATION', donationDate ? formatDocumentDate(donationDate) : '—'],
        ['TOTAL DONATIONS', total],
        ['BLOOD GROUP', donorData.bloodGroup || '—'],
    ];
    const cardWidth = 204;
    const cardGap = 22;
    const start = center - (cardWidth * facts.length + cardGap * (facts.length - 1)) / 2;
    facts.forEach(([label, value], index) => {
        const left = start + index * (cardWidth + cardGap);
        const middle = left + cardWidth / 2;
        const featured = index === 1;
        if (featured) {
            const fill = ctx.createLinearGradient(left, 566, left + cardWidth, 646);
            fill.addColorStop(0, '#8c2445');
            fill.addColorStop(1, '#5a1830');
            ctx.fillStyle = fill;
        } else {
            ctx.fillStyle = '#fffaf1';
        }
        ctx.strokeStyle = featured ? '#5a1830' : '#dcc39a';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(left, 566, cardWidth, 80, 12);
        ctx.fill();
        ctx.stroke();
        drawText(ctx, label, middle, 593, { font: `700 12px ${SANS}`, color: featured ? '#f3cfdc' : muted, align: 'center', spacing: 2 });
        drawText(ctx, value, middle, 630, { font: 'bold 28px Georgia, serif', color: featured ? '#fff' : accent, align: 'center', maxWidth: cardWidth - 24 });
    });

    drawSeal(ctx, center, 716);

    if (signature) {
        const signatureHeight = 70;
        const signatureWidth = signatureHeight * signature.width / signature.height;
        ctx.drawImage(signature, 290 - signatureWidth / 2, 676, signatureWidth, signatureHeight);
    }
    ctx.fillStyle = gold;
    ctx.fillRect(180, 752, 220, 1.5);
    ctx.fillRect(700, 752, 220, 1.5);
    drawText(ctx, formatDocumentDate(donorData.verificationIssuedAt || new Date()), 810, 738, { font: 'bold 22px Georgia, serif', color: ink, align: 'center' });
    drawText(ctx, 'Authorized Signature', 290, 776, { font: `600 15px ${SANS}`, color: muted, align: 'center' });
    drawText(ctx, 'Date Issued', 810, 776, { font: `600 15px ${SANS}`, color: muted, align: 'center' });
    drawText(ctx, `Certificate ID: ${donorData.verificationId || generateCertificateId(donorData)}`, 810, 797, { font: '12px monospace', color: muted, align: 'center', maxWidth: 264 });
    drawVerificationBadge(ctx, badge, width - 226, height - 253, 144);
}

function generateCertificateId(donorData) {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    const bloodGroup = (donorData.bloodGroup || 'XX').replace(/[+-]/g, '');
    return `BDC-${bloodGroup}-${timestamp}-${random}`;
}

export function downloadCertificate(canvas, donorName) {
    loadJsPdf()
        .then(jsPDF => {
            if (!jsPDF) throw new Error('Unable to load jsPDF');
            
            const scale = 2;
            const highResCanvas = document.createElement('canvas');
            highResCanvas.width = canvas.width * scale;
            highResCanvas.height = canvas.height * scale;
            const highResCtx = highResCanvas.getContext('2d');
            
            highResCtx.imageSmoothingEnabled = true;
            highResCtx.imageSmoothingQuality = 'high';
            
            highResCtx.scale(scale, scale);
            highResCtx.drawImage(canvas, 0, 0);
            
            const pdf = new jsPDF({
                orientation: 'landscape',
                unit: 'px',
                format: [canvas.height, canvas.width],
                compress: false,
                precision: 16
            });
            
            const imgData = highResCanvas.toDataURL('image/jpeg', 1.0);
            pdf.addImage(imgData, 'JPEG', 0, 0, canvas.width, canvas.height, undefined, 'FAST');
            
            const fileName = `Blood_Donation_Certificate_${donorName.replace(/\s+/g, '_')}_${Date.now()}.pdf`;
            pdf.save(fileName);
        })
        .catch((error) => {
            console.error('Error loading jsPDF:', error);
            const link = document.createElement('a');
            const fileName = `Blood_Donation_Certificate_${donorName.replace(/\s+/g, '_')}_${Date.now()}.png`;
            link.download = fileName;
            link.href = canvas.toDataURL('image/png');
            link.click();
        });
}

export function shareCertificate(canvas, donorName) {
    canvas.toBlob((blob) => {
        const file = new File([blob], 'certificate.png', { type: 'image/png' });
        
        if (navigator.share && navigator.canShare?.({ files: [file] })) {
            navigator.share({
                title: 'Blood Donation Certificate',
                text: `I donated blood and received this certificate from BAUET BDC! 🩸 #BloodDonation #SaveLives`,
                files: [file]
            }).catch((error) => {
                if (error.name === 'AbortError') return;
                console.error('Error sharing:', error);
                fallbackShare(canvas, donorName);
            });
        } else {
            fallbackShare(canvas, donorName);
        }
    });
}

function fallbackShare(canvas, donorName) {
    const content = showModal(t('certShare'), `
        <div class="document-sheet">
            <p>${t('certShareDownload')}</p>
            <div class="document-actions">
                <button type="button" class="document-action document-action--primary">
                    <i class="fa-solid fa-download" aria-hidden="true"></i> ${t('certDownload')}
                </button>
            </div>
        </div>
    `);
    content.querySelector('button').addEventListener('click', () => downloadCertificate(canvas, donorName));
}

export async function showCertificateModal(donorData, recentDonations) {
    try {
        const canvas = await generateCertificate(donorData, recentDonations);
        const name = donorData.fullName || 'Donor';
        const content = showModal(t('certTitle'), `
            <div class="document-sheet">
                <div class="document-preview">
                    <img src="${canvas.toDataURL('image/png')}" alt="${t('certTitle')}" width="${canvas.width}" height="${canvas.height}">
                </div>
                <div class="document-actions">
                    <button type="button" class="document-action" data-document-action="share">
                        <i class="fa-solid fa-share-nodes" aria-hidden="true"></i> ${t('certShare')}
                    </button>
                    <button type="button" class="document-action document-action--primary" data-document-action="download">
                        <i class="fa-solid fa-download" aria-hidden="true"></i> ${t('certPdfDownload')}
                    </button>
                </div>
            </div>
        `);
        content.querySelector('[data-document-action="download"]').addEventListener('click', () => downloadCertificate(canvas, name));
        content.querySelector('[data-document-action="share"]').addEventListener('click', () => shareCertificate(canvas, name));
    } catch (error) {
        console.error('Error generating certificate:', error);
        showModal(t('certTitle'), `<p>${escapeMarkup(error.message || t('certPreviewError'))}</p>`);
    }
}

/* ---------- donor card ---------- */

const CARD_WIDTH = 540;
const CARD_HEIGHT = 880;

function getDonorDocument(donorData) {
    const name = donorData.fullName || 'Donor';
    const lastDonation = parseDonationDate(donorData.lastDonateDate);
    const status = getDonorEligibilityStatus(donorData.lastDonateDate);

    let age = '';
    if (donorData.dateOfBirth) {
        const birthday = new Date(`${String(donorData.dateOfBirth).slice(0, 10)}T00:00:00`);
        const today = new Date();
        let years = today.getFullYear() - birthday.getFullYear();
        if (today.getMonth() < birthday.getMonth() ||
            (today.getMonth() === birthday.getMonth() && today.getDate() < birthday.getDate())) years -= 1;
        if (Number.isFinite(years) && years > 0) age = `${years} years`;
    }
    if (!age && Number(donorData.age) > 0) age = `${Number(donorData.age)} years`;

    const batch = String(donorData.batch || '').trim();
    const campus = [donorData.department, batch && (/batch/i.test(batch) ? batch : `${batch} batch`)].filter(Boolean).join(' · ');
    const joined = donorData.createdAt || donorData.memberSince;
    return {
        name,
        initials: getInitials(name),
        blood: donorData.bloodGroup || '—',
        donorId: normalizeDonorId(donorData.donorId) || donorData.donorId || '',
        description: [donorData.gender, age].filter(Boolean).join(' · '),
        total: '—',
        lastDonation: lastDonation ? formatDocumentDate(lastDonation) : 'Not recorded',
        nextEligible: status ? (status.isEligible ? 'Eligible now' : formatDocumentDate(status.eligibleDate)) : '—',
        eligibleNow: Boolean(status?.isEligible),
        details: [
            ['PHONE', formatPhoneForDisplay(donorData.phone || '') || '—'],
            ['LOCATION', donorData.location || '—'],
            ['DEPARTMENT', campus || '—'],
            ['MEMBER SINCE', joined ? formatDocumentDate(joined) : '—'],
            ['EMAIL', donorData.email || '—'],
        ],
    };
}

function escapeMarkup(value) {
    return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function drawDonorCard(ctx, card, { logo, photo }) {
    const width = CARD_WIDTH;
    const height = CARD_HEIGHT;
    const center = width / 2;
    const ink = '#2b1d27';
    const muted = '#76626f';
    const accent = '#8c1d3c';

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, 0, width, height, 30);
    ctx.clip();
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);

    // Header with a curved lower edge.
    const header = new Path2D();
    header.moveTo(0, 0);
    header.lineTo(width, 0);
    header.lineTo(width, 232);
    header.bezierCurveTo(width * 0.72, 292, width * 0.3, 212, 0, 262);
    header.closePath();
    const headerFill = ctx.createLinearGradient(0, 0, width, 290);
    headerFill.addColorStop(0, '#2a1826');
    headerFill.addColorStop(0.6, '#5c1f3a');
    headerFill.addColorStop(1, '#8a2a4c');
    ctx.fillStyle = headerFill;
    ctx.fill(header);
    ctx.save();
    ctx.clip(header);
    const glow = ctx.createRadialGradient(width - 40, 10, 10, width - 40, 10, 280);
    glow.addColorStop(0, 'rgba(236, 95, 138, 0.5)');
    glow.addColorStop(1, 'rgba(236, 95, 138, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, 300);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.arc(width - 26, 50, 118, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(34, 236, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.roundRect(28, 28, 58, 58, 15);
    ctx.fill();
    if (logo) ctx.drawImage(logo, 33, 33, 48, 48);
    drawText(ctx, 'BAUET BLOOD DONATION CLUB', 100, 53, { font: `800 14px ${SANS}`, color: '#fff', spacing: 1.4, maxWidth: 330 });
    drawText(ctx, 'Official Donor Card', 100, 75, { font: `500 13px ${SANS}`, color: '#f3c7d6' });
    ctx.fillStyle = 'rgba(255, 143, 171, 0.9)';
    dropPath(ctx, width - 46, 57, 30);
    ctx.fill();

    // Photo (or initials) in a white ring.
    const photoX = center;
    const photoY = 254;
    const radius = 84;
    ctx.save();
    ctx.shadowColor = 'rgba(42, 24, 38, 0.35)';
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(photoX, photoY, radius + 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.arc(photoX, photoY, radius, 0, Math.PI * 2);
    ctx.clip();
    if (photo) {
        drawImageCover(ctx, photo, photoX - radius, photoY - radius, radius * 2, radius * 2);
    } else {
        const placeholder = ctx.createLinearGradient(photoX - radius, photoY - radius, photoX + radius, photoY + radius);
        placeholder.addColorStop(0, '#fdf0f5');
        placeholder.addColorStop(1, '#f3d5e1');
        ctx.fillStyle = placeholder;
        ctx.fillRect(photoX - radius, photoY - radius, radius * 2, radius * 2);
        drawText(ctx, card.initials, photoX, photoY + 2, { font: `800 58px ${SANS}`, color: accent, align: 'center', baseline: 'middle' });
    }
    ctx.restore();

    // Blood group badge on the photo.
    const badgeX = photoX + 68;
    const badgeY = photoY + 62;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(badgeX, badgeY, 41, 0, Math.PI * 2);
    ctx.fill();
    const red = ctx.createRadialGradient(badgeX - 12, badgeY - 14, 4, badgeX, badgeY, 36);
    red.addColorStop(0, '#e5384f');
    red.addColorStop(1, '#a3162f');
    ctx.fillStyle = red;
    ctx.beginPath();
    ctx.arc(badgeX, badgeY, 36, 0, Math.PI * 2);
    ctx.fill();
    drawText(ctx, card.blood, badgeX, badgeY + 1, { font: `800 24px ${SANS}`, color: '#fff', align: 'center', baseline: 'middle', maxWidth: 58 });

    // Name, description and donor ID.
    let y = 392;
    drawText(ctx, card.name, center, y, { font: `800 31px ${SANS}`, color: ink, align: 'center', maxWidth: 480 });
    if (card.description) {
        y += 28;
        drawText(ctx, card.description, center, y, { font: `500 15px ${SANS}`, color: muted, align: 'center', maxWidth: 460 });
    }
    const idLabel = card.donorId ? `DONOR ID   ${card.donorId}` : 'BAUET BDC MEMBER';
    const idFont = `700 14px ${SANS}`;
    const pillWidth = Math.min(440, textWidth(ctx, idLabel, idFont, 1.5) + 40);
    const pillTop = y + 18;
    ctx.fillStyle = '#f8eaf0';
    ctx.beginPath();
    ctx.roundRect(center - pillWidth / 2, pillTop, pillWidth, 32, 16);
    ctx.fill();
    drawText(ctx, idLabel, center, pillTop + 16.5, { font: idFont, color: accent, align: 'center', baseline: 'middle', spacing: 1.5, maxWidth: 420 });

    // Donation stats: the total stands out.
    const statsTop = pillTop + 54;
    const gap = 12;
    const boxWidth = (width - 56 - gap * 2) / 3;
    const stats = [
        ['TOTAL DONATIONS', card.total],
        ['LAST DONATION', card.lastDonation],
        ['NEXT ELIGIBLE', card.nextEligible],
    ];
    stats.forEach(([label, value], index) => {
        const left = 28 + index * (boxWidth + gap);
        const middle = left + boxWidth / 2;
        ctx.beginPath();
        ctx.roundRect(left, statsTop, boxWidth, 98, 18);
        if (index === 0) {
            const fill = ctx.createLinearGradient(left, statsTop, left + boxWidth, statsTop + 98);
            fill.addColorStop(0, '#a52547');
            fill.addColorStop(1, '#5c1f3a');
            ctx.fillStyle = fill;
            ctx.fill();
            drawText(ctx, label, middle, statsTop + 27, { font: `700 11px ${SANS}`, color: '#f8d3e0', align: 'center', spacing: 1, maxWidth: boxWidth - 16 });
            drawText(ctx, value, middle, statsTop + 76, { font: `800 40px ${SANS}`, color: '#fff', align: 'center', maxWidth: boxWidth - 16 });
            return;
        }
        ctx.fillStyle = '#fbf4f7';
        ctx.fill();
        ctx.strokeStyle = '#f0dde6';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        const good = index === 2 && card.eligibleNow;
        drawText(ctx, label, middle, statsTop + 27, { font: `700 11px ${SANS}`, color: muted, align: 'center', spacing: 1, maxWidth: boxWidth - 16 });
        drawText(ctx, value, middle, statsTop + 66, { font: `800 18px ${SANS}`, color: good ? '#15803d' : ink, align: 'center', maxWidth: boxWidth - 16 });
    });

    // Reserve the lower-right corner beside the email and motto for verification.
    const badgeWidth = 96;
    const badgeLeft = width - 28 - badgeWidth;
    const footerCenter = (28 + badgeLeft - gap) / 2;
    const detailsTop = statsTop + 98 + 16;
    const columnWidth = (width - 56 - gap) / 2;
    const detailHeight = 60;
    const cardBorder = 2;
    let rightColumnBottom = detailsTop;
    card.details.forEach(([label, value], index) => {
        const full = index === card.details.length - 1;
        const left = full ? 28 : 28 + (index % 2) * (columnWidth + gap);
        const top = detailsTop + Math.floor(index / 2) * 70;
        const boxWidth2 = full ? badgeLeft - gap - left : columnWidth;
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = '#efe2e9';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(left, top, boxWidth2, detailHeight, 14);
        if (!full && index % 2 === 1) rightColumnBottom = top + detailHeight + ctx.lineWidth / 2;
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#c2416a';
        ctx.beginPath();
        ctx.roundRect(left, top + 14, 4, 32, 2);
        ctx.fill();
        drawText(ctx, label, left + 18, top + 24, { font: `700 11px ${SANS}`, color: muted, spacing: 1 });
        drawText(ctx, value, left + 18, top + 46, { font: `700 16px ${SANS}`, color: ink, maxWidth: boxWidth2 - 34 });
    });

    // Footer motto.
    const footerTop = height - 58;
    const footer = ctx.createLinearGradient(0, footerTop, width, height);
    footer.addColorStop(0, '#fcf0f5');
    footer.addColorStop(1, '#f6e0e9');
    ctx.fillStyle = footer;
    ctx.fillRect(0, footerTop, width, 58);
    ctx.fillStyle = '#efd3df';
    ctx.fillRect(0, footerTop, width, 1.5);
    const mottoFont = `800 17px ${SANS}`;
    const mottoWidth = textWidth(ctx, donorCardMotto, mottoFont);
    ctx.fillStyle = '#d7263d';
    dropPath(ctx, footerCenter - mottoWidth / 2 - 16, footerTop + 29, 20);
    ctx.fill();
    drawText(ctx, donorCardMotto, footerCenter + 8, footerTop + 30, { font: mottoFont, color: accent, align: 'center', baseline: 'middle' });
    // Split the space between the last right-hand detail and the card's inner edge.
    const badgeHeight = badgeWidth * card.badge.height / card.badge.width;
    const badgeTop = (rightColumnBottom + height - cardBorder - badgeHeight) / 2;
    drawVerificationBadge(ctx, card.badge, badgeLeft, badgeTop, badgeWidth);
    ctx.restore();

    ctx.strokeStyle = '#ead7e0';
    ctx.lineWidth = cardBorder;
    ctx.beginPath();
    ctx.roundRect(cardBorder / 2, cardBorder / 2, width - cardBorder, height - cardBorder, 29);
    ctx.stroke();
}

async function renderDonorCardCanvas(card, photoSrc, scale = 3) {
    const [logo, photo] = await Promise.all([loadArtwork(logoUrl), loadArtwork(photoSrc), loadDocumentFonts()]);
    if (photoSrc && !photo) throw new Error('Photo could not be loaded');
    const canvas = document.createElement('canvas');
    canvas.width = CARD_WIDTH * scale;
    canvas.height = CARD_HEIGHT * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    drawDonorCard(ctx, card, { logo, photo });
    return canvas;
}

export async function showDonorCardModal(donorData, containerEl, { recentDonations } = {}) {
    const verification = await issueVerifiedDocument('card');
    donorData = verificationData(donorData, verification);
    const card = getDonorDocument(donorData);
    card.badge = await createVerificationBadge(verification.id);
    const markup = `
        <div class="donor-document">
            <button type="button" id="donor-card-photo-area" class="donor-document__preview is-loading" aria-label="${t('profileUploadPhoto')}">
                <img id="donor-card-image" alt="${escapeMarkup(`${t('profileDonorCard')}: ${card.name}`)}" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" hidden>
                <span class="donor-document__spinner" aria-hidden="true"></span>
            </button>
            <div class="document-actions">
                <label class="document-action" for="donor-card-photo-input">
                    <i class="fa-solid fa-camera" aria-hidden="true"></i>
                    <span id="donor-card-upload-text">${t('profileUploadPhoto')}</span>
                    <input type="file" id="donor-card-photo-input" accept="image/*" class="sr-only">
                </label>
                <button type="button" id="donor-card-download-btn" class="document-action document-action--primary" disabled>
                    <i class="fa-solid fa-download" aria-hidden="true"></i> ${t('certDownload')}
                </button>
            </div>
            <p class="donor-document__status" id="donor-card-photo-hint" role="status">${t('donorCardPhotoRequired')}</p>
        </div>
    `;

    if (containerEl) containerEl.innerHTML = markup;
    const content = containerEl || showModal(t('profileDonorCard'), markup, 'card');
    const preview = content.querySelector('#donor-card-photo-area');
    const previewImage = content.querySelector('#donor-card-image');
    const photoInput = content.querySelector('#donor-card-photo-input');
    const photoHint = content.querySelector('#donor-card-photo-hint');
    const uploadText = content.querySelector('#donor-card-upload-text');
    const download = content.querySelector('#donor-card-download-btn');
    let photo = donorData.profilePhoto || '';
    let renderId = 0;

    card.total = String(verification.total);

    async function renderPreview() {
        const id = ++renderId;
        preview.classList.add('is-loading');
        try {
            const canvas = await renderDonorCardCanvas(card, photo, 2);
            if (id !== renderId) return;
            previewImage.src = canvas.toDataURL('image/png');
            previewImage.hidden = false;
        } catch (error) {
            console.error('Donor card preview failed:', error);
            if (photo) {
                photo = '';
                photoHint.textContent = t('donorCardDownloadError');
                download.disabled = true;
                renderPreview();
                return;
            }
        } finally {
            if (id === renderId) preview.classList.remove('is-loading');
        }
    }

    function usePhoto(src) {
        photo = src;
        uploadText.textContent = t('donorCardChangePhoto');
        photoHint.textContent = '';
        download.disabled = false;
        renderPreview();
    }

    if (photo) usePhoto(photo);
    else renderPreview();
    preview.addEventListener('click', () => photoInput.click());
    photoInput.addEventListener('change', () => {
        const file = photoInput.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => usePhoto(reader.result);
        reader.readAsDataURL(file);
        photoInput.value = '';
    });
    download.addEventListener('click', async () => {
        download.disabled = true;
        try {
            const canvas = await renderDonorCardCanvas(card, photo, 3);
            const link = document.createElement('a');
            link.download = `Donor_Card_${card.name.replace(/\s+/g, '_')}.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
        } catch (error) {
            console.error('Error downloading donor card:', error);
            photoHint.textContent = t('donorCardDownloadError');
        } finally {
            download.disabled = !photo;
        }
    });
}

function showModal(title, content, variant = '') {
    const modal = document.getElementById('certificate-modal') || createCertificateModal();
    modal.classList.toggle('document-dialog--card', variant === 'card');
    modal.querySelector('#certificate-modal-title').textContent = title;
    const body = modal.querySelector('#certificate-modal-content');
    body.innerHTML = content;
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
    modal.querySelector('[data-document-close]').focus();
    return body;
}

function createCertificateModal() {
    const modal = document.createElement('dialog');
    modal.id = 'certificate-modal';
    modal.className = 'document-dialog';
    modal.setAttribute('aria-labelledby', 'certificate-modal-title');
    modal.innerHTML = `
        <div class="document-dialog__header">
            <h2 id="certificate-modal-title"></h2>
            <button type="button" class="document-dialog__close" data-document-close aria-label="${t('documentClose')}">
                <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
        </div>
        <div id="certificate-modal-content" class="document-dialog__content"></div>
    `;
    modal.querySelector('[data-document-close]').addEventListener('click', () => modal.close());
    modal.addEventListener('click', event => {
        if (event.target !== modal) return;
        const rect = modal.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right ||
            event.clientY < rect.top || event.clientY > rect.bottom) modal.close();
    });
    document.body.appendChild(modal);
    return modal;
}

export function initCertificateFeature() {
    if (!document.getElementById('certificate-modal')) createCertificateModal();
}
