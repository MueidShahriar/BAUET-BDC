import { issueVerifiedDocument, verificationData, createVerificationBadge, drawVerificationBadge } from './document-verification.js?v=3';
import { loadArtwork, certificateLogoUrl, logoUrl, signatureUrl, loadDocumentFonts, prepareSignature, diamond, drawText, SANS, dropPath, SCRIPT, formatDocumentDate } from './canvas.js';
import { parseDonationDate } from '../../shared/utils.js?v=1';
import { loadJsPdf } from './pdf-report.js?v=14';
import { showModal, escapeMarkup, createCertificateModal } from './modal.js';
import { t } from '../../core/i18n/language-ui.js?v=10';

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

export function initCertificateFeature() {
    if (!document.getElementById('certificate-modal')) createCertificateModal();
}

export { showDonorCardModal } from './donor-card.js';
