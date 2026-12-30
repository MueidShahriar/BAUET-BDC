import { t } from '../../core/i18n/language-ui.js?v=10';

function escapeMarkup(value) {
    return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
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

export { escapeMarkup, showModal, createCertificateModal };
