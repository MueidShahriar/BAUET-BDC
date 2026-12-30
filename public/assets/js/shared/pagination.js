import { t, getCurrentLanguage } from '../core/i18n/language-config.js?v=18';

export const localNumber = value => Number(value).toLocaleString(getCurrentLanguage() === 'bn' ? 'bn-BD' : 'en-US');

// First, last and the pages around the current one; null marks a gap.
function visiblePages(page, pages) {
    if (pages <= 7) return Array.from({ length: pages }, (_, index) => index + 1);
    if (page <= 4) return [1, 2, 3, 4, 5, null, pages];
    if (page >= pages - 3) return [1, null, pages - 4, pages - 3, pages - 2, pages - 1, pages];
    return [1, null, page - 1, page, page + 1, null, pages];
}

export function paginationMarkup(page, pages, label) {
    if (pages <= 1) return '';
    const numbers = visiblePages(page, pages).map(number => number === null
        ? '<span class="record-pagination__gap" aria-hidden="true">…</span>'
        : `<button type="button" data-page="${number}" aria-label="${t('paginationPage')} ${localNumber(number)}"${number === page ? ' aria-current="page"' : ''}>${localNumber(number)}</button>`).join('');
    return `<nav class="record-pagination" aria-label="${label}">
        <button type="button" class="record-pagination__step" data-page="${page - 1}" ${page === 1 ? 'disabled' : ''}><i class="fa-solid fa-chevron-left" aria-hidden="true"></i>${t('paginationPrevious')}</button>
        <div class="record-pagination__numbers">${numbers}</div>
        <span class="record-pagination__status">${t('paginationPage')} <strong>${localNumber(page)}</strong> ${t('paginationOf')} ${localNumber(pages)}</span>
        <button type="button" class="record-pagination__step" data-page="${page + 1}" ${page === pages ? 'disabled' : ''}>${t('paginationNext')}<i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button>
    </nav>`;
}

export function bindPagination(container, showPage) {
    container.querySelectorAll('.record-pagination button:not([aria-current])').forEach(button => button.addEventListener('click', () => {
        showPage(Number(button.dataset.page));
        container.scrollIntoView({ block: 'start', behavior: 'instant' });
        // The page numbers are hidden on phones, so fall back to a step button there.
        const current = container.querySelector('.record-pagination [aria-current]');
        const target = current?.offsetWidth ? current : container.querySelector('.record-pagination__step:not(:disabled)');
        target?.focus({ preventScroll: true });
    }));
}
