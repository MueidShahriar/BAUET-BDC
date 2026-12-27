import { initDonorDocumentPage } from '../modules/donor-document-page.js?v=1';

initDonorDocumentPage('donor-card-container', async (donor, content) => {
    const { showDonorCardModal } = await import('../modules/certificate.js?v=15');
    await showDonorCardModal(donor, content);
});
