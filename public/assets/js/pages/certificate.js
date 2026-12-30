import { initDonorDocumentPage } from '../features/documents/donor-document-page.js?v=1';

initDonorDocumentPage('cert-content', async (donor, content) => {
    const { generateCertificate, downloadCertificate, shareCertificate } = await import('../features/documents/certificate.js?v=16');
    const donorName = donor.fullName || 'Donor';
    const canvas = await generateCertificate(donor);
    const preview = content.querySelector('#cert-preview-img');
    preview.src = canvas.toDataURL('image/png');
    preview.width = canvas.width;
    preview.height = canvas.height;
    content.querySelector('#cert-download-btn').addEventListener('click', () => downloadCertificate(canvas, donorName));
    content.querySelector('#cert-share-btn').addEventListener('click', () => shareCertificate(canvas, donorName));
});
