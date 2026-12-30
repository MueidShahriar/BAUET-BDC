import { parseDonationDate, getDonorEligibilityStatus, getInitials, normalizeDonorId, formatPhoneForDisplay } from '../../shared/utils.js?v=1';
import { formatDocumentDate, drawText, SANS, dropPath, drawImageCover, textWidth, donorCardMotto, loadArtwork, logoUrl, loadDocumentFonts } from './canvas.js';
import { drawVerificationBadge, issueVerifiedDocument, verificationData, createVerificationBadge } from './document-verification.js?v=3';
import { t } from '../../core/i18n/language-ui.js?v=10';
import { escapeMarkup, showModal } from './modal.js';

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
