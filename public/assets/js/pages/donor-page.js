import { initDonorDocumentPage } from '../features/documents/donor-document-page.js?v=1';

initDonorDocumentPage('donor-card-container', async (donor, content) => {
    const { showDonorCardModal } = await import('../features/documents/certificate.js?v=16');
    await showDonorCardModal(donor, content);
});
