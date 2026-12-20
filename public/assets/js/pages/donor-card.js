import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getDatabase, ref, onValue } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig } from "../modules/firebase-config.js";
import { initVisitorTracker } from "../modules/visitor-tracker.js?v=2";
import { finishPreloader as hideLoader } from "../modules/preloader.js?v=13";

import { issueVerifiedDocument, verificationData, createVerificationBadge, drawVerificationBadge } from "../modules/document-verification.js?v=2";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const database = getDatabase(app);
initVisitorTracker(database);

function esc(v) {
    const t = v == null || v === '' ? '—' : String(v);
    return t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function formatDate(dateStr) {
    if (!dateStr) return null;
    const d = new Date(dateStr + 'T00:00:00');
    const p = n => String(n).padStart(2, '0');
    return `${p(d.getDate())}/${p(d.getMonth()+1)}/${d.getFullYear()}`;
}

function addCalendarMonths(dateValue, months) {
    const date = new Date(dateValue + 'T00:00:00');
    const year = date.getFullYear();
    const month = date.getMonth();
    const day = date.getDate();
    const targetMonthIndex = month + months;
    const targetYear = year + Math.floor(targetMonthIndex / 12);
    const targetMonth = ((targetMonthIndex % 12) + 12) % 12;
    const lastDayOfTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
    return new Date(targetYear, targetMonth, Math.min(day, lastDayOfTargetMonth));
}

function populateCard(donorData) {
    const name = donorData.fullName || 'Donor';
    const initials = name.split(/\s+/).filter(Boolean).map(p => p[0]).join('').slice(0,2).toUpperCase();

    document.getElementById('dc-initials').textContent = initials;
    document.getElementById('dc-name').textContent = name.toUpperCase();
    document.getElementById('dc-blood').textContent = donorData.bloodGroup || '—';
    document.getElementById('dc-location').textContent = donorData.location || '—';
    document.getElementById('dc-phone').textContent = donorData.phone || '—';

    // Last donation
    const lastD = donorData.lastDonateDate ? formatDate(donorData.lastDonateDate) : 'Not recorded';
    document.getElementById('dc-last-donate').textContent = lastD;

    // Next eligible
    let nextEligible = '—';
    if (donorData.lastDonateDate) {
        const nextDate = addCalendarMonths(donorData.lastDonateDate, 4);
        nextEligible = nextDate <= new Date() ? 'Eligible Now' : formatDate(donorData.lastDonateDate.split('T')[0]);
        if (nextDate > new Date()) {
            const p = n => String(n).padStart(2,'0');
            nextEligible = `${p(nextDate.getDate())}/${p(nextDate.getMonth()+1)}/${nextDate.getFullYear()}`;
        }
    }
    document.getElementById('dc-next-eligible').textContent = nextEligible;
}

function renderDonorCardCanvas(donorData, photoSrc, badge) {
    return new Promise(resolve => {
        const SCALE = 3;
        const W = 420, H = 630;
        const canvas = document.createElement('canvas');
        canvas.width = W * SCALE; canvas.height = H * SCALE;
        const ctx = canvas.getContext('2d');
        ctx.scale(SCALE, SCALE);

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, W, H);

        ctx.save();
        ctx.translate(W/2, H * 0.4);
        ctx.rotate(Math.PI/4);
        ctx.fillStyle = 'rgba(220,38,38,0.05)';
        ctx.fillRect(-130, -130, 260, 260);
        ctx.restore();

        ctx.fillStyle = 'rgba(220,38,38,0.1)';
        ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(100,0); ctx.lineTo(0,100); ctx.fill();
        ctx.fillStyle = 'rgba(220,38,38,0.07)';
        ctx.beginPath(); ctx.moveTo(W,0); ctx.lineTo(W-80,0); ctx.lineTo(W,80); ctx.fill();
        ctx.fillStyle = 'rgba(220,38,38,0.05)';
        ctx.beginPath(); ctx.moveTo(0,H); ctx.lineTo(70,H); ctx.lineTo(0,H-70); ctx.fill();
        ctx.fillStyle = 'rgba(220,38,38,0.08)';
        ctx.beginPath(); ctx.moveTo(W,H); ctx.lineTo(W-90,H); ctx.lineTo(W,H-90); ctx.fill();

        ctx.save();
        ctx.translate(0, H*0.32); ctx.rotate(-25 * Math.PI/180);
        ctx.fillStyle = 'rgba(220,38,38,0.08)';
        ctx.fillRect(-20, 0, W*0.35, 5);
        ctx.fillStyle = 'rgba(249,115,22,0.06)';
        ctx.fillRect(-20, 10, W*0.3, 3);
        ctx.restore();
        ctx.save();
        ctx.translate(W, H*0.28); ctx.rotate(25 * Math.PI/180);
        ctx.fillStyle = 'rgba(220,38,38,0.08)';
        ctx.fillRect(-W*0.35, 0, W*0.35, 5);
        ctx.fillStyle = 'rgba(249,115,22,0.06)';
        ctx.fillRect(-W*0.3, 10, W*0.3, 3);
        ctx.restore();

        const drawBloodDrop = (x, y, scale, rot) => {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(rot * Math.PI/180);
            ctx.scale(scale, scale);
            ctx.fillStyle = 'rgba(220,38,38,0.5)';
            ctx.beginPath();
            ctx.moveTo(0, -10);
            ctx.bezierCurveTo(-2, -6, -7, 0, -7, 4);
            ctx.bezierCurveTo(-7, 8, -4, 10, 0, 10);
            ctx.bezierCurveTo(4, 10, 7, 8, 7, 4);
            ctx.bezierCurveTo(7, 0, 2, -6, 0, -10);
            ctx.fill();
            ctx.restore();
        };
        drawBloodDrop(50, 60, 1.2, -10);
        drawBloodDrop(W-45, 95, 0.9, 12);
        drawBloodDrop(30, H*0.55, 0.8, -5);
        drawBloodDrop(W-35, H*0.48, 0.7, 8);
        drawBloodDrop(55, H*0.72, 0.6, -12);
        drawBloodDrop(W-50, H*0.68, 0.65, 10);

        const logoR = 18;
        const logoCX = W/2, logoCY = 32;
        const logoGrad = ctx.createLinearGradient(logoCX-logoR, logoCY-logoR, logoCX+logoR, logoCY+logoR);
        logoGrad.addColorStop(0, '#dc2626'); logoGrad.addColorStop(1, '#b91c1c');
        ctx.fillStyle = logoGrad;
        ctx.beginPath(); ctx.arc(logoCX, logoCY, logoR, 0, Math.PI*2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(logoCX-8, logoCY); ctx.lineTo(logoCX+8, logoCY); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(logoCX, logoCY-8); ctx.lineTo(logoCX, logoCY+8); ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(185,28,28,0.6)'; ctx.font = '700 8px Arial';
        ctx.letterSpacing = '2px';
        ctx.fillText('BAUET BDC', W/2, 60);
        ctx.fillStyle = '#b91c1c'; ctx.font = '900 22px Arial';
        ctx.fillText('DONOR CARD', W/2, 82);

        drawVerificationBadge(ctx, badge, W - 108, 12, 96);
        const photoS = 180;
        const photoCX = W/2, photoCY = 185;
        const photoR = photoS/2;

        // Outer red ring
        ctx.lineWidth = 9;
        const ringGrad = ctx.createLinearGradient(photoCX-photoR, photoCY-photoR, photoCX+photoR, photoCY+photoR);
        ringGrad.addColorStop(0, '#dc2626'); ringGrad.addColorStop(0.5, '#b91c1c'); ringGrad.addColorStop(1, '#991b1b');
        ctx.strokeStyle = ringGrad;
        ctx.beginPath(); ctx.arc(photoCX, photoCY, photoR+8, 0, Math.PI*2); ctx.stroke();

        // Additional decorative rings
        ctx.strokeStyle = 'rgba(220,38,38,0.08)'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(photoCX, photoCY, photoR+16, 0, Math.PI*2); ctx.stroke();
        ctx.strokeStyle = 'rgba(220,38,38,0.04)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(photoCX, photoCY, photoR+22, 0, Math.PI*2); ctx.stroke();

        // White circle background
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(photoCX, photoCY, photoR+3, 0, Math.PI*2); ctx.fill();

        // Photo circle clip background
        ctx.save();
        ctx.beginPath(); ctx.arc(photoCX, photoCY, photoR, 0, Math.PI*2); ctx.clip();
        const bgGrad = ctx.createLinearGradient(photoCX-photoR, photoCY-photoR, photoCX+photoR, photoCY+photoR);
        bgGrad.addColorStop(0, '#fecaca'); bgGrad.addColorStop(1, '#fef2f2');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(photoCX-photoR, photoCY-photoR, photoS, photoS);
        ctx.restore();

        // ── Computed values ──
        let nextEligible = '--';
        if (donorData.lastDonateDate) {
            const last = new Date(donorData.lastDonateDate + 'T00:00:00');
            const nextDate = new Date(last.getTime() + 90*24*60*60*1000);
            if (nextDate <= new Date()) { nextEligible = 'Eligible Now'; }
            else { const p = n => String(n).padStart(2,'0'); nextEligible = `${p(nextDate.getDate())}/${p(nextDate.getMonth()+1)}/${nextDate.getFullYear()}`; }
        }
        const lastD = donorData.lastDonateDate
            ? (() => { const d = new Date(donorData.lastDonateDate+'T00:00:00'); const p = n => String(n).padStart(2,'0'); return `${p(d.getDate())}/${p(d.getMonth()+1)}/${d.getFullYear()}`; })()
            : 'Not recorded';

        const drawRest = () => {
            const nameText = (donorData.fullName || 'DONOR').toUpperCase();

            // ── Name ribbon ──
            const ribbonY = photoCY + photoR + 28;
            const ribbonH = 36;
            const ribbonW = Math.min(W * 0.72, 310);
            const ribbonX = (W - ribbonW) / 2;
            const ribbonEndW = 22;

            // Main ribbon body
            const ribGrad = ctx.createLinearGradient(ribbonX, ribbonY, ribbonX+ribbonW, ribbonY);
            ribGrad.addColorStop(0, '#f59e0b'); ribGrad.addColorStop(0.5, '#d97706'); ribGrad.addColorStop(1, '#b45309');
            ctx.fillStyle = ribGrad;
            ctx.fillRect(ribbonX, ribbonY, ribbonW, ribbonH);

            // Left ribbon end
            ctx.fillStyle = '#f59e0b';
            ctx.beginPath();
            ctx.moveTo(ribbonX - ribbonEndW, ribbonY);
            ctx.lineTo(ribbonX, ribbonY);
            ctx.lineTo(ribbonX, ribbonY + ribbonH);
            ctx.lineTo(ribbonX - ribbonEndW, ribbonY + ribbonH);
            ctx.lineTo(ribbonX - ribbonEndW + 10, ribbonY + ribbonH/2);
            ctx.fill();

            // Right ribbon end
            ctx.fillStyle = '#b45309';
            ctx.beginPath();
            ctx.moveTo(ribbonX + ribbonW + ribbonEndW, ribbonY);
            ctx.lineTo(ribbonX + ribbonW, ribbonY);
            ctx.lineTo(ribbonX + ribbonW, ribbonY + ribbonH);
            ctx.lineTo(ribbonX + ribbonW + ribbonEndW, ribbonY + ribbonH);
            ctx.lineTo(ribbonX + ribbonW + ribbonEndW - 10, ribbonY + ribbonH/2);
            ctx.fill();

            // Ribbon shadow folds
            ctx.fillStyle = 'rgba(0,0,0,0.1)';
            ctx.beginPath();
            ctx.moveTo(ribbonX, ribbonY); ctx.lineTo(ribbonX-4, ribbonY-4); ctx.lineTo(ribbonX-ribbonEndW, ribbonY); ctx.fill();
            ctx.beginPath();
            ctx.moveTo(ribbonX+ribbonW, ribbonY); ctx.lineTo(ribbonX+ribbonW+4, ribbonY-4); ctx.lineTo(ribbonX+ribbonW+ribbonEndW, ribbonY); ctx.fill();

            // Name text on ribbon
            ctx.fillStyle = '#fff'; ctx.font = '800 17px Arial'; ctx.textAlign = 'center';
            ctx.fillText(nameText, W/2, ribbonY + ribbonH/2 + 6);

            // ── Blood group badge ──
            const badgeY = ribbonY + ribbonH + 14;
            const badgeW = 90, badgeH = 34;
            const badgeX = (W - badgeW) / 2;
            const bGrad = ctx.createLinearGradient(badgeX, badgeY, badgeX+badgeW, badgeY+badgeH);
            bGrad.addColorStop(0, '#dc2626'); bGrad.addColorStop(1, '#b91c1c');
            ctx.fillStyle = bGrad;
            ctx.beginPath(); ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 17); ctx.fill();
            ctx.fillStyle = '#fff'; ctx.font = '900 20px Arial';
            ctx.fillText(donorData.bloodGroup || '--', W/2, badgeY + badgeH/2 + 7);

            // ── Info chips ──
            const chipY = badgeY + badgeH + 14;
            const chipH = 26;
            const chipGap = 6;
            const chipPad = 12;

            const drawChip = (text, x, y, w) => {
                ctx.fillStyle = 'rgba(254,242,242,0.6)';
                ctx.beginPath(); ctx.roundRect(x, y, w, chipH, chipH/2); ctx.fill();
                ctx.strokeStyle = 'rgba(220,38,38,0.08)'; ctx.lineWidth = 1;
                ctx.beginPath(); ctx.roundRect(x, y, w, chipH, chipH/2); ctx.stroke();
                // Dot
                ctx.fillStyle = '#dc2626';
                ctx.beginPath(); ctx.arc(x + 12, y + chipH/2, 3, 0, Math.PI*2); ctx.fill();
                // Text
                ctx.fillStyle = '#374151'; ctx.font = '600 10px Arial'; ctx.textAlign = 'left';
                ctx.fillText(text, x + 20, y + chipH/2 + 4);
            };

            // Compute chip widths
            ctx.font = '600 10px Arial';
            const chips = [
                donorData.location || '--',
                donorData.phone || '--',
                lastD,
                nextEligible
            ];
            const chipWidths = chips.map(t => ctx.measureText(t).width + 36);

            // Row 1: location + phone
            const row1W = chipWidths[0] + chipGap + chipWidths[1];
            let cx = (W - row1W) / 2;
            drawChip(chips[0], cx, chipY, chipWidths[0]);
            cx += chipWidths[0] + chipGap;
            drawChip(chips[1], cx, chipY, chipWidths[1]);

            // Row 2: last donate + next eligible
            const row2W = chipWidths[2] + chipGap + chipWidths[3];
            cx = (W - row2W) / 2;
            drawChip(chips[2], cx, chipY + chipH + chipGap, chipWidths[2]);
            cx += chipWidths[2] + chipGap;
            drawChip(chips[3], cx, chipY + chipH + chipGap, chipWidths[3]);

            ctx.fillStyle = '#6b5560';
            ctx.font = '10px monospace';
            ctx.textAlign = 'center';
            ctx.letterSpacing = '0px';
            ctx.fillText(`ID: ${donorData.verificationId}`, W / 2, H - 64, W - 40);

            // ── Footer band ──
            const footH = 44;
            const footY = H - footH;
            const fGrad = ctx.createLinearGradient(0, footY, W, footY);
            fGrad.addColorStop(0, '#b91c1c'); fGrad.addColorStop(0.5, '#dc2626'); fGrad.addColorStop(1, '#ef4444');
            ctx.fillStyle = fGrad;
            ctx.fillRect(0, footY, W, footH);

            // "+" in a small circle
            ctx.fillStyle = 'rgba(255,255,255,0.2)';
            ctx.beginPath(); ctx.arc(W/2, footY + 14, 8, 0, Math.PI*2); ctx.fill();
            ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(W/2 - 4, footY + 14); ctx.lineTo(W/2 + 4, footY + 14); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(W/2, footY + 10); ctx.lineTo(W/2, footY + 18); ctx.stroke();

            // Footer text
            ctx.fillStyle = '#fff'; ctx.font = '800 10px Arial'; ctx.textAlign = 'center';
            ctx.fillText('Donate Blood, Save Lives', W/2, footY + 34);

            // ── Border ──
            ctx.strokeStyle = 'rgba(220,38,38,0.08)'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.roundRect(1,1,W-2,H-2,14); ctx.stroke();

            ctx.textAlign = 'left';
            resolve(canvas);
        };

        // ── Load photo ──
        if (photoSrc) {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                ctx.save();
                ctx.beginPath(); ctx.arc(photoCX, photoCY, photoR, 0, Math.PI*2); ctx.clip();
                ctx.drawImage(img, photoCX-photoR, photoCY-photoR, photoS, photoS);
                ctx.restore();
                drawRest();
            };
            img.onerror = () => {
                const init = (donorData.fullName||'D').split(/\s+/).filter(Boolean).map(p=>p[0]).join('').slice(0,2).toUpperCase();
                ctx.fillStyle = '#b91c1c'; ctx.font = '900 56px Arial'; ctx.textAlign = 'center';
                ctx.fillText(init, photoCX, photoCY + 20); ctx.textAlign = 'left';
                drawRest();
            };
            img.src = photoSrc;
        } else {
            const init = (donorData.fullName||'D').split(/\s+/).filter(Boolean).map(p=>p[0]).join('').slice(0,2).toUpperCase();
            ctx.fillStyle = '#b91c1c'; ctx.font = '900 56px Arial'; ctx.textAlign = 'center';
            ctx.fillText(init, photoCX, photoCY + 20); ctx.textAlign = 'left';
            drawRest();
        }
    });
}

/* ══════════════════════════════════════════════════
   Firebase Auth + Data + Wiring
   ══════════════════════════════════════════════════ */
let currentDonorData = null;
let verificationBadge = null;

onAuthStateChanged(auth, (user) => {
    if (!user) {
        hideLoader();
        document.getElementById('not-logged-in')?.classList.remove('hidden');
        return;
    }

    const userRef = ref(database, `donors/${user.uid}`);
    onValue(userRef, async (snapshot) => {
        try {
            const verification = await issueVerifiedDocument('card');
            currentDonorData = verificationData({ ...snapshot.val(), email: user.email, uid: user.uid }, verification);
            verificationBadge = await createVerificationBadge(verification.id);
            verificationBadge.className = 'dc-verification';
            verificationBadge.setAttribute('role', 'img');
            verificationBadge.setAttribute('aria-label', 'Scan to verify donor card');
            document.querySelector('.dc-header').append(verificationBadge);
            populateCard(currentDonorData);
        } catch (error) {
            const message = document.createElement('p');
            message.textContent = error.message || 'Could not issue verified card.';
            document.getElementById('card-section').replaceChildren(message);
        } finally {
            document.getElementById('card-section').classList.remove('hidden');
            hideLoader();
        }
    }, { onlyOnce: true });
});

// Photo upload
const photoInput = document.getElementById('dc-photo-input');
const photoRing = document.getElementById('dc-photo-ring');
const photoImg = document.getElementById('dc-photo-img');
const initialsEl = document.getElementById('dc-initials');
const uploadText = document.getElementById('dc-upload-text');
const downloadBtn = document.getElementById('dc-download-btn');
const hint = document.getElementById('dc-hint');

photoRing?.addEventListener('click', () => photoInput?.click());

photoInput?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
        photoImg.src = ev.target.result;
        photoImg.style.display = 'block';
        initialsEl.style.display = 'none';
        uploadText.textContent = 'Change Photo';

        downloadBtn.disabled = false;
        hint.className = 'dc-hint success';
        hint.innerHTML = '<i class="fa-solid fa-circle-check" style="margin-right:3px"></i>Photo uploaded! You can now download your card.';
    };
    reader.readAsDataURL(file);
});

// Download
downloadBtn?.addEventListener('click', async () => {
    if (!photoImg?.src || photoImg.style.display === 'none') {
        hint.className = 'dc-hint';
        hint.innerHTML = '<i class="fa-solid fa-triangle-exclamation" style="margin-right:3px"></i>Photo is required! Please upload your photo first.';
        return;
    }
    if (!currentDonorData) return;

    downloadBtn.disabled = true;
    try {
        const canvas = await renderDonorCardCanvas(currentDonorData, photoImg.src, verificationBadge);
        const link = document.createElement('a');
        link.download = `Donor_Card_${(currentDonorData.fullName || 'card').replace(/\s+/g, '_')}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
    } catch (error) {
        hint.textContent = error.message || 'Could not issue verified card.';
    } finally { downloadBtn.disabled = false; }
});
