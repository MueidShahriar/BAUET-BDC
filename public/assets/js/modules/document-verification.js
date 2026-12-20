import { getAuth } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { donorApi } from './donor-api.js';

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
    const contactHidden = donor.isPhoneHidden || String(donor.gender || '').toLowerCase() === 'female';
    return { ...donor, fullName: document.name, donorId: document.donorId, bloodGroup: document.bloodGroup, lastDonateDate: document.lastDonation, totalDonations: document.total, verificationId: document.id, verificationIssuedAt: document.issuedAt, ...(contactHidden ? { phone: '', email: '' } : {}) };
}

export async function appendVerification(canvas, document) {
    const QRCode = await loadQrLibrary();
    const url = new URL('../../../pages/verify.html', import.meta.url);
    url.searchParams.set('id', document.id);
    const target = window.document.createElement('div');
    new QRCode(target, { text: url.href, width: 256, height: 256, correctLevel: QRCode.CorrectLevel.M });
    const qr = target.querySelector('canvas');
    if (!qr) throw new Error('Could not create verification QR.');
    const result = window.document.createElement('canvas');
    result.width = canvas.width;
    const strip = Math.round(canvas.width * .24);
    result.height = canvas.height + strip;
    const ctx = result.getContext('2d');
    ctx.drawImage(canvas, 0, 0);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, canvas.height, result.width, strip);
    ctx.fillStyle = '#f1ccd4';
    ctx.fillRect(0, canvas.height, result.width, 2);
    const pad = Math.round(strip * .11);
    const size = strip - pad * 2;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qr, pad, canvas.height + pad, size, size);
    ctx.imageSmoothingEnabled = true;
    ctx.fillStyle = '#8c1d3c';
    ctx.font = `bold ${Math.round(strip * .135)}px Arial`;
    ctx.fillText('Scan to verify', size + pad * 3, canvas.height + strip * .34);
    ctx.fillStyle = '#63434c';
    ctx.font = `${Math.round(strip * .087)}px Arial`;
    ctx.fillText('BAUET Blood Donation Club', size + pad * 3, canvas.height + strip * .52);
    ctx.fillText(`ID: ${document.id}`, size + pad * 3, canvas.height + strip * .71, result.width - size - pad * 4);
    return result;
}
