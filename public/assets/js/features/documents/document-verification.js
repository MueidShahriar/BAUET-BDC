import { getAuth } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { donorApi } from '../donors/donor-api.js';
import { normalizeDonorGender } from '../donors/donor-gender.mjs';

let library;
function loadQrLibrary() {
    if (window.QRCode) return Promise.resolve(window.QRCode);
    if (!library) library = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
        script.crossOrigin = 'anonymous';
        script.referrerPolicy = 'no-referrer';
        script.onload = () => window.QRCode ? resolve(window.QRCode) : reject(new Error('QR generator unavailable.'));
        script.onerror = () => reject(new Error('QR generator unavailable.'));
        document.head.append(script);
    }).catch(error => { library = undefined; throw error; });
    return library;
}

export async function issueVerifiedDocument(type) {
    const user = getAuth().currentUser;
    if (!user) throw new Error('Sign in to issue a verified document.');
    return donorApi('donor/documents', user, { type });
}

export function verificationData(donor, document) {
    const contactHidden = donor.isPhoneHidden || normalizeDonorGender(donor.gender) === 'Female';
    return { ...donor, fullName: document.name, donorId: document.donorId, bloodGroup: document.bloodGroup, lastDonateDate: document.lastDonation, totalDonations: document.total, verificationId: document.id, verificationIssuedAt: document.issuedAt, ...(contactHidden ? { phone: '', email: '' } : {}) };
}

export async function createVerificationBadge(documentId) {
    const QRCode = await loadQrLibrary();
    const url = new URL('../../../../pages/verify.html', import.meta.url);
    url.searchParams.set('id', documentId);
    const target = window.document.createElement('div');
    new QRCode(target, { text: url.href, width: 384, height: 384, correctLevel: QRCode.CorrectLevel.M });
    const qr = target.querySelector('canvas');
    if (!qr) throw new Error('Could not create verification QR.');
    // Keep a white quiet zone around the code even over a dark or textured header.
    const badge = document.createElement('canvas');
    badge.width = 480;
    badge.height = 540;
    const ctx = badge.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#e4d0c7';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(2, 2, 476, 536, 32);
    ctx.fill();
    ctx.stroke();
    ctx.drawImage(qr, 48, 48);
    ctx.fillStyle = '#7a1f3d';
    ctx.font = 'bold 42px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Scan to verify', 240, 505);
    return badge;
}

export function drawVerificationBadge(ctx, badge, x, y, width) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(badge, x, y, width, width * badge.height / badge.width);
    ctx.restore();
}
