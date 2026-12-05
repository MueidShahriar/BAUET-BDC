import state from './state.js';
import { normalizeBloodGroup, isDonorEligible, getInitials, getTextValue, getDonorEligibilityStatus, getDefaultAvatarImageMarkup, formatPhoneForDisplay, escapeHtml } from './utils.js?v=1';

function getContactHref() {
    const path = window.location.pathname || '';
    const indexHref = path.includes('/pages/') ? '../index.html' : 'index.html';
    return `${indexHref}#contact`;
}

function formatDate(value) {
    if (!value) return 'Not recorded yet';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'Not recorded yet';
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

function normalizePhone(value) {
    const digits = String(value || '').replace(/\D/g, '');
    return digits.replace(/^880(?=1\d{9})/, '0');
}

function requestBloodHref(bloodGroup = '') {
    const page = window.location.pathname.includes('/pages/') ? 'request-blood.html' : 'pages/request-blood.html';
    return bloodGroup ? `${page}?bloodGroup=${encodeURIComponent(bloodGroup)}` : page;
}

function emptySearchState(message = 'No donors found.') {
    return `<div class="search-empty-state">
        <span aria-hidden="true"><i class="fa-solid fa-user-group"></i></span>
        <div><strong>${escapeHtml(message)}</strong><p>Submit a secure request so the club can coordinate with matching donors.</p></div>
        <a class="ui-button" href="${requestBloodHref()}"><i class="fa-solid fa-droplet" aria-hidden="true"></i> Submit blood request</a>
    </div>`;
}

function getEligibilityMeta(lastDonateDate) {
    const eligibility = getDonorEligibilityStatus(lastDonateDate);

    if (!eligibility) {
        return {
            className: 'donor-status-indicator--unknown',
            tooltip: 'Last donation date is not recorded yet.'
        };
    }

    if (eligibility.isEligible) {
        return {
            className: 'donor-status-indicator--eligible',
            tooltip: `Eligible to donate. Last donation: ${formatDate(lastDonateDate)}.`
        };
    }

    return {
        className: 'donor-status-indicator--waiting',
        tooltip: `Not eligible yet. Eligible again on ${formatDate(eligibility.eligibleDate)}.`
    };
}

function renderDonorCardPublic(d) {
    const isInactive = d.isActive === false;
    const lastDate = d.lastDonateDate ? (() => { const _d = new Date(d.lastDonateDate); const _p = n => String(n).padStart(2,'0'); return `${_p(_d.getDate())}/${_p(_d.getMonth()+1)}/${_d.getFullYear()}`; })() : '-';
    const donorName = getTextValue(d.fullName || d.name, 'Unknown Donor');
    const initials = getInitials(donorName, 'D');
    const bloodGroup = getTextValue(d.bloodGroup, '—');
    const location = getTextValue(d.location, '—');
    const rawPhone = getTextValue(d.phone, '—');
    const phone = formatPhoneForDisplay(rawPhone);
    const phoneNumber = rawPhone.replace(/[^+\d]/g, '');
    const contactNote = getTextValue(d.publicComment, 'Contact Admin');
    const eligibility = getEligibilityMeta(d.lastDonateDate);
    const statusDot = `
        <button type="button"
            class="donor-status-indicator ${eligibility.className}"
            aria-label="${escapeHtml(eligibility.tooltip)}"
            aria-controls="donor-status-details"
            aria-expanded="false">
        </button>`;
    const avatarHtml = d.profilePhoto
        ? `<img src="${escapeHtml(d.profilePhoto)}" alt="" class="donor-card__avatar-image w-10 h-10 rounded-full object-cover border border-slate-200 flex-shrink-0 bg-white" loading="lazy" decoding="async" />`
        : getDefaultAvatarImageMarkup(d.gender, 'w-10 h-10 rounded-full object-cover border border-slate-200 flex-shrink-0 bg-white donor-card__avatar-image');
    const contactHref = getContactHref();
    const isPhoneHidden = Boolean(d.isPhoneHidden) || String(d.gender || '').trim().toLowerCase() === 'female';
    const contactDesktop = isPhoneHidden
        ? `<a href="${contactHref}" class="flex items-center gap-1 text-red-700 hover:text-red-800 transition-colors">
            <i class="fa-solid fa-circle-info text-red-500"></i>
            <span class="text-xs font-semibold no-underline">${escapeHtml(contactNote)}</span>
           </a>`
        : `<div class="flex items-center gap-1">
                <i class="fa-solid fa-phone text-red-500"></i>
                <span class="font-bold">Contact:</span>
                <a class="text-xs text-gray-600 underline" href="${phoneNumber ? `tel:${phoneNumber}` : contactHref}">${escapeHtml(phone)}</a>
           </div>`;
    const contactMobileRow = isPhoneHidden
        ? `<div class="info-row sm:hidden">
                <i class="icon fa-solid fa-circle-info text-red-500"></i>
                <div class="info-text">
                    <a href="${contactHref}" class="value text-red-700 font-semibold hover:text-red-800 transition-colors">${escapeHtml(contactNote)}</a>
                </div>
           </div>`
        : `<div class="info-row sm:hidden">
                <i class="icon fa-solid fa-phone text-red-500"></i>
                <div class="info-text">
                    <a class="value font-semibold tracking-wide text-gray-700" href="${phoneNumber ? `tel:${phoneNumber}` : contactHref}">${escapeHtml(phone)}</a>
                </div>
           </div>`;
    return `
        <div class="donor-card ${isInactive ? 'donor-card--inactive' : ''} bg-white p-4 rounded-lg shadow-sm">
            <div class="donor-card__content flex flex-col sm:flex-row sm:items-center justify-between">
            <div class="flex-1 min-w-0 mb-2 sm:mb-0">
                <div class="flex items-center gap-2 mb-1">
                    ${avatarHtml}
                    <div class="donor-card__name-row">
                        <div class="font-bold text-red-700 truncate donor-card__name-text">${escapeHtml(donorName)}</div>
                        ${statusDot}
                    </div>
                </div>
                <div class="info-stack sm:hidden">
                    <div class="info-row">
                        <i class="icon fa-solid fa-droplet text-red-500"></i>
                        <div class="info-text">
                            <span class="label">Blood Group:</span>
                            <span class="value">${escapeHtml(bloodGroup)}</span>
                        </div>
                    </div>
                    <div class="info-row sm:hidden">
                        <i class="icon fa-solid fa-calendar-day text-red-500"></i>
                        <div class="info-text">
                            <span class="label">Last Donated:</span>
                            <span class="value">${lastDate}</span>
                        </div>
                    </div>
                    <div class="info-row donor-card__location-row">
                        <i class="icon fa-solid fa-location-dot text-red-500"></i>
                        <div class="info-text">
                            <span class="label donor-location-label">Current Location:</span>
                            <span class="value donor-location-value">${escapeHtml(location)}</span>
                        </div>
                    </div>
                    ${contactMobileRow}
                </div>
                <div class="hidden sm:flex sm:flex-col text-xs text-gray-600 gap-1 mt-1">
                    <div class="flex items-center gap-1">
                        <i class="fa-solid fa-droplet text-red-500"></i>
                        <span class="font-bold">Blood Group:</span>
                        <span>${escapeHtml(bloodGroup)}</span>
                    </div>
                    <div class="flex items-center gap-1 donor-card__location-row">
                        <i class="fa-solid fa-location-dot text-red-500"></i>
                        <span class="font-bold donor-location-label">Current Location:</span>
                        <span class="donor-location-value">${escapeHtml(location)}</span>
                    </div>
                    
                </div>
            </div>
            <div class="flex-shrink-0 hidden sm:flex flex-col items-start md:items-end justify-end text-xs text-gray-500 mt-2 sm:mt-0 whitespace-nowrap">
                <div class="flex items-center gap-1">
                    <i class="fa-solid fa-calendar-day text-red-500"></i>
                    <span class="font-bold">Last Donated:</span>
                    <span>${lastDate}</span>
                </div>
                ${contactDesktop}
            </div>
            </div>
        </div>
    `;
}

export function setSearchLoading(isLoading) {
    if (!state.searchLoaderEl) return;
    if (isLoading) {
        state.searchLoaderShownAt = performance.now ? performance.now() : Date.now();
        state.searchLoaderEl.classList.remove('hidden');
        state.searchLoaderEl.setAttribute('aria-hidden', 'false');
    } else {
        const now = performance.now ? performance.now() : Date.now();
        const elapsed = now - state.searchLoaderShownAt;
        const remaining = Math.max(0, state.SEARCH_LOADER_MIN_MS - elapsed);
        setTimeout(() => {
            state.searchLoaderEl.classList.add('hidden');
            state.searchLoaderEl.setAttribute('aria-hidden', 'true');
        }, remaining);
    }
}

export function renderSearchResults(filteredDonors) {
    const searchResults = document.getElementById('search-results');
    if (!searchResults) return;
    if (filteredDonors.length === 0) {
        searchResults.innerHTML = emptySearchState();
    } else {
        const header = `<div class="text-sm text-gray-600 mb-2">Found <span class="font-bold text-red-700">${filteredDonors.length}</span> donor(s)</div>`;
        searchResults.innerHTML = header + filteredDonors.map(renderDonorCardPublic).join('');
        if (window.registerFloatEls) window.registerFloatEls(searchResults);
    }
    setSearchLoading(false);
}

export function runSearch() {
    const searchResults = document.getElementById('search-results');
    const searchBlood = document.getElementById('search-blood');
    const searchPhone = document.getElementById('search-phone');
    const searchGender = document.getElementById('search-gender');
    const eligibleOnlyCheckbox = document.getElementById('eligible-only');
    if (!searchResults) return;
    const blood = searchBlood?.value;
    const phoneQuery = normalizePhone(searchPhone?.value);
    const gender = String(searchGender?.value || '').trim().toLowerCase();
    const showEligibleOnly = eligibleOnlyCheckbox?.checked;
    if (state.searchRunTimeout) {
        clearTimeout(state.searchRunTimeout);
        state.searchRunTimeout = null;
    }
    if (blood === 'select' && !phoneQuery && !gender && !showEligibleOnly) {
        searchResults.innerHTML = '<div class="text-gray-500 italic">No results yet. Perform a search to display donor entries here.</div>';
        setSearchLoading(false);
        return;
    }
    setSearchLoading(true);
    searchResults.innerHTML = '';
    const normalized = normalizeBloodGroup(blood);
    let filtered = (blood && blood !== 'all' && blood !== 'select') ? (state.donorsByGroup.get(normalized) || []) : state.donorsList;
    if (!document.body.classList.contains('admin-mode')) filtered = filtered.filter(d => d.isActive !== false);
    if (phoneQuery) {
        filtered = filtered.filter(d => normalizePhone(d.phone || d.contact).includes(phoneQuery));
    }
    if (gender) {
        filtered = filtered.filter(d => String(d.gender || '').trim().toLowerCase() === gender);
    }
    if (showEligibleOnly) {
        filtered = filtered.filter(d => isDonorEligible(d.lastDonateDate));
    }
    renderSearchResults(filtered);
}

function initDonorStatusDetails(results) {
    const statusSelector = '.donor-status-indicator';
    const details = document.createElement('div');
    details.id = 'donor-status-details';
    details.className = 'donor-status-tooltip';
    details.hidden = true;
    document.body.append(details);

    let activeButton;
    let pinned = false;

    function closeDetails() {
        if (!activeButton) return;
        activeButton.setAttribute('aria-expanded', 'false');
        activeButton = null;
        pinned = false;
        details.hidden = true;
    }

    function showDetails(button) {
        if (activeButton === button) return;
        closeDetails();

        activeButton = button;
        details.textContent = button.getAttribute('aria-label');
        details.hidden = false;
        button.setAttribute('aria-expanded', 'true');

        const gap = 8;
        const anchor = button.getBoundingClientRect();
        const { offsetWidth: width, offsetHeight: height } = details;
        const viewportWidth = document.documentElement.clientWidth;
        const headerBottom = document.querySelector('.site-navbar')?.getBoundingClientRect().bottom || 0;
        const minTop = Math.max(gap, headerBottom + gap);
        const maxTop = Math.max(minTop, window.innerHeight - height - gap);
        const above = anchor.top - height - gap;
        const preferredTop = above >= minTop ? above : anchor.bottom + gap;
        const centeredLeft = anchor.left + (anchor.width - width) / 2;
        const left = Math.max(gap, Math.min(centeredLeft, viewportWidth - width - gap));
        const top = Math.max(minTop, Math.min(preferredTop, maxTop));

        details.style.left = `${left}px`;
        details.style.top = `${top}px`;
    }

    results.addEventListener('pointerover', event => {
        const button = event.target.closest(statusSelector);
        if (button && event.pointerType === 'mouse' && !pinned) showDetails(button);
    });
    results.addEventListener('pointerout', event => {
        if (event.target === activeButton && !pinned) closeDetails();
    });
    results.addEventListener('focusin', event => {
        if (event.target.matches(`${statusSelector}:focus-visible`)) showDetails(event.target);
    });
    results.addEventListener('focusout', event => {
        if (event.target === activeButton) closeDetails();
    });
    document.addEventListener('click', event => {
        const button = event.target.closest(statusSelector);
        if (!results.contains(button) || (button === activeButton && pinned)) {
            closeDetails();
            return;
        }
        showDetails(button);
        pinned = true;
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') closeDetails();
    });
    window.addEventListener('scroll', closeDetails, { capture: true, passive: true });
    window.addEventListener('resize', closeDetails);

    new MutationObserver(() => {
        if (activeButton && !results.contains(activeButton)) closeDetails();
    }).observe(results, { childList: true });
}

export function initSearch() {
    const searchForm = document.getElementById('search-form');
    const searchBlood = document.getElementById('search-blood');
    const searchPhone = document.getElementById('search-phone');
    const searchGender = document.getElementById('search-gender');
    const eligibleOnlyCheckbox = document.getElementById('eligible-only');
    const searchResults = document.getElementById('search-results');
    state.searchLoaderEl = document.getElementById('search-loading');
    if (state.searchLoaderEl) setSearchLoading(false);
    searchForm?.addEventListener('submit', (e) => {
        e.preventDefault();
        runSearch();
    });
    eligibleOnlyCheckbox?.addEventListener('change', runSearch);
    searchBlood?.addEventListener('change', runSearch);
    searchPhone?.addEventListener('input', runSearch);
    searchGender?.addEventListener('change', runSearch);
    if (searchResults) {
        initDonorStatusDetails(searchResults);
        runSearch();
    }
}
