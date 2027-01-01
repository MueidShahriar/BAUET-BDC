import { earnedBadgeIcons, milestones } from './achievement-badges.js';
import { getDonationCountForDonor } from '../../shared/utils.js?v=1';
import { paginationMarkup, bindPagination, localNumber } from '../../shared/pagination.js?v=2';
import state from '../../core/state.js';
import { t } from '../../core/i18n/language-config.js?v=18';
import { adminVerificationBadge } from '../admin/admin-verification.js?v=1';
import { isAdministratorProfile } from '../admin/roles.js';
import { normalizeBloodGroup, getDonorIdNumber, isDonorActive, isDonorEligible, getTextValue, getDonorEligibilityStatus, getDefaultAvatarImageUrl, formatPhoneForDisplay, escapeHtml } from '../../shared/utils.js?v=1';
import { getDistrictSearchAliases, normalizeLocationText, populateDistrictSuggestions, populateUpazilaSuggestions } from '../../shared/bangladesh-locations.js?v=4';

function getContactHref() {
    const path = window.location.pathname || '';
    const indexHref = path.includes('/pages/') ? '../index.html' : 'index.html';
    return `${indexHref}#contact`;
}

function formatDate(value, fallback = 'Not recorded yet') {
    if (!value) return fallback;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return fallback;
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

function emptySearchState(message = t('searchNoDonors')) {
    return `<div class="search-empty-state">
        <span aria-hidden="true"><i class="fa-solid fa-user-group"></i></span>
        <div><strong>${escapeHtml(message)}</strong><p>${t('searchEmptyHint')}</p></div>
        <a class="ui-button" href="${requestBloodHref()}"><i class="fa-solid fa-droplet" aria-hidden="true"></i> ${t('searchSubmitRequest')}</a>
    </div>`;
}

function getEligibilityMeta(lastDonateDate) {
    const eligibility = getDonorEligibilityStatus(lastDonateDate);

    if (!eligibility) {
        return {
            className: 'donor-status-indicator--unknown',
            tooltip: t('donorStatusUnknown')
        };
    }

    if (eligibility.isEligible) {
        return {
            className: 'donor-status-indicator--eligible',
            tooltip: `${t('donorStatusEligible')} ${formatDate(lastDonateDate)}`
        };
    }

    return {
        className: 'donor-status-indicator--waiting',
        tooltip: `${t('donorStatusWaiting')} ${formatDate(eligibility.eligibleDate)}`
    };
}

function getSearchDonationCount(donor, isAdminSearch) {
    return isAdminSearch ? getDonationCountForDonor(donor, state.recentDonationsList || []) : Number(donor.donationCount) || 0;
}

function renderDonorCard(d, isAdminSearch) {
    const verifiedAdmin = isAdminSearch ? isAdministratorProfile(d) : d.isVerifiedAdmin === true;
    const donationCount = getSearchDonationCount(d, isAdminSearch);
    const achievementBadge = verifiedAdmin ? '' : earnedBadgeIcons(donationCount);
    const isInactive = !isDonorActive(d);
    const unavailable = d.availableForDonation === false;
    const hideInactiveContact = (isInactive || unavailable) && !isAdminSearch;
    const lastDate = formatDate(d.lastDonateDate, '-');
    const donorName = getTextValue(d.fullName || d.name, t('donorUnknown'));
    const bloodGroup = getTextValue(d.bloodGroup, '—');
    const location = getTextValue(d.location, '—');
    const rawPhone = getTextValue(d.phone, '—');
    const phone = formatPhoneForDisplay(rawPhone);
    const phoneNumber = rawPhone.replace(/[^+\d]/g, '');
    const contactNote = unavailable && !isAdminSearch ? `${t('donorUnavailable')} · ${t('donorContactAdmin')}` : hideInactiveContact ? t('donorContactAdmin') : getTextValue(d.publicComment, t('donorContactAdmin'));
    const eligibility = unavailable ? { className: 'donor-status-indicator--unknown', tooltip: t('donorStatusUnavailable') } : getEligibilityMeta(d.lastDonateDate);
    const statusDot = `
        <button type="button"
            class="donor-status-indicator ${eligibility.className}"
            aria-label="${escapeHtml(eligibility.tooltip)}"
            aria-controls="donor-status-details"
            aria-expanded="false">
        </button>`;
    const defaultAvatar = getDefaultAvatarImageUrl(d.gender);
    const profilePhoto = getTextValue(d.profilePhoto);
    const avatarHtml = `<img src="${escapeHtml(profilePhoto || defaultAvatar)}"
        ${profilePhoto && profilePhoto !== defaultAvatar ? `data-fallback-src="${escapeHtml(defaultAvatar)}"` : ''}
        alt="" class="donor-card__avatar-image w-10 h-10 rounded-full object-cover border border-slate-200 flex-shrink-0 bg-white"
        loading="lazy" decoding="async" />`;
    const contactHref = getContactHref();
    const isPhoneHidden = hideInactiveContact || Boolean(d.isPhoneHidden) || String(d.gender || '').trim().toLowerCase() === 'female';
    const contactDesktop = isPhoneHidden
        ? `<a href="${contactHref}" class="flex items-center gap-1 text-red-700 hover:text-red-800 transition-colors">
            <i class="fa-solid fa-circle-info text-red-500"></i>
            <span class="text-xs font-semibold no-underline">${escapeHtml(contactNote)}</span>
           </a>`
        : `<div class="flex items-center gap-1">
                <i class="fa-solid fa-phone text-red-500"></i>
                <span class="font-bold">${t('donorContact')}</span>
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
                    ${verifiedAdmin ? `<span class="donor-admin-avatar">${avatarHtml}${adminVerificationBadge()}</span>` : achievementBadge ? `<span class="donor-achievement-avatar" data-milestone="${milestones.filter(([count]) => donationCount >= count).at(-1)?.[0]}">${avatarHtml}<span class="profile-earned-badges donor-search-badges">${achievementBadge}</span></span>` : avatarHtml}
                    <div class="donor-card__name-row">
                        <div class="font-bold text-red-700 truncate donor-card__name-text">${escapeHtml(donorName)}</div>
                        ${statusDot}
                    </div>
                </div>
                <div class="info-stack sm:hidden">
                    <div class="info-row">
                        <i class="icon fa-solid fa-droplet text-red-500"></i>
                        <div class="info-text">
                            <span class="label">${t('donorBloodGroup')}</span>
                            <span class="value">${escapeHtml(bloodGroup)}</span>
                        </div>
                    </div>
                    <div class="info-row sm:hidden">
                        <i class="icon fa-solid fa-calendar-day text-red-500"></i>
                        <div class="info-text">
                            <span class="label">${t('donorLastDonated')}</span>
                            <span class="value">${lastDate}</span>
                        </div>
                    </div>
                    <div class="info-row">
                        <i class="icon fa-solid fa-hand-holding-droplet text-red-500"></i>
                        <div class="info-text">
                            <span class="label">${t('donorDonations')}</span>
                            <span class="value donor-donation-count">${localNumber(donationCount)}</span>
                        </div>
                    </div>
                    <div class="info-row donor-card__location-row">
                        <i class="icon fa-solid fa-location-dot text-red-500"></i>
                        <div class="info-text">
                            <span class="label donor-location-label">${t('donorLocation')}</span>
                            <span class="value donor-location-value">${escapeHtml(location)}</span>
                        </div>
                    </div>
                    ${contactMobileRow}
                </div>
                <div class="hidden sm:flex sm:flex-col text-xs text-gray-600 gap-1 mt-1">
                    <div class="flex items-center gap-1">
                        <i class="fa-solid fa-droplet text-red-500"></i>
                        <span class="font-bold">${t('donorBloodGroup')}</span>
                        <span>${escapeHtml(bloodGroup)}</span>
                    </div>
                    <div class="flex items-center gap-1 donor-card__location-row">
                        <i class="fa-solid fa-location-dot text-red-500"></i>
                        <span class="font-bold donor-location-label">${t('donorLocation')}</span>
                        <span class="donor-location-value">${escapeHtml(location)}</span>
                    </div>

                </div>
            </div>
            <div class="flex-shrink-0 hidden sm:flex flex-col items-start md:items-end justify-end text-xs text-gray-500 mt-2 sm:mt-0 whitespace-nowrap">
                <div class="flex items-center gap-1">
                    <i class="fa-solid fa-calendar-day text-red-500"></i>
                    <span class="font-bold">${t('donorLastDonated')}</span>
                    <span>${lastDate}</span>
                </div>
                <div class="flex items-center gap-1">
                    <i class="fa-solid fa-hand-holding-droplet text-red-500"></i>
                    <span class="font-bold">${t('donorDonations')}</span>
                    <span class="donor-donation-count">${localNumber(donationCount)}</span>
                </div>
                ${contactDesktop}
            </div>
            </div>
        </div>
    `;
}

export function setSearchLoading(isLoading) {
    document.getElementById('search-results')?.setAttribute('aria-busy', String(isLoading));
    if (!state.searchLoaderEl) return;
    state.searchLoaderEl.classList.toggle('hidden', !isLoading);
    state.searchLoaderEl.setAttribute('aria-hidden', String(!isLoading));
}

const SEARCH_PAGE_SIZES = [10, 20, 40, 100];
let searchPageSize = 20;
let searchPage = 1;
let previousSearch = '';
let searchSort = 'newest';
const SEARCH_SORTS = { newest: 'searchSortNewest', donations: 'searchSortDonations', eligible: 'searchSortEligible' };
let fetchSearchPage;
let searchController;
let requestSequence = 0;
let searchTimer;

function cancelSearch() {
    clearTimeout(searchTimer);
    searchController?.abort();
    requestSequence++;
}

async function runRemoteSearch(searchResults, query, background = false) {
    cancelSearch();
    const sequence = requestSequence;
    searchController = new AbortController();
    const focused = document.activeElement;
    const focusSelector = focused?.matches('.record-sort select') ? '.record-sort select' :
        focused?.matches('.record-page-size select') ? '.record-page-size:not(.record-sort) select' :
        focused?.closest('.record-pagination') ? '.record-pagination [aria-current]' : null;
    setSearchLoading(true);
    // Do not leave cards from a different filter visible while loading.
    if (!background) searchResults.replaceChildren();
    try {
        const page = await fetchSearchPage({ ...query, sort: searchSort, limit: searchPageSize,
            offset: (searchPage - 1) * searchPageSize }, searchController.signal);
        if (sequence !== requestSequence) return;
        searchPage = Math.floor(page.offset / page.limit) + 1;
        renderSearchResults(searchResults, page.records, false, page);
        if (focusSelector && (document.activeElement === document.body || document.activeElement === focused)) {
            const target = searchResults.querySelector(focusSelector);
            (target?.offsetWidth ? target : searchResults.querySelector('.record-pagination__step:not(:disabled)'))?.focus({ preventScroll: true });
        }
    } catch (error) {
        if (sequence !== requestSequence) return;
        setSearchLoading(false);
        searchResults.innerHTML = `<div role="alert"><p>${t('searchLoadError')}</p><button type="button" class="ui-button">${t('searchRetry')}</button></div>`;
        searchResults.querySelector('button').addEventListener('click', runSearch);
    }
}

// 0: can donate now, 1: still waiting, 2: unavailable. Waiting donors are ordered by who is ready first.
function getEligibilityRank(donor) {
    if (!isDonorActive(donor) || donor.availableForDonation === false) return 2;
    return isDonorEligible(donor.lastDonateDate) ? 0 : 1;
}

function renderSearchResults(searchResults, matches, isAdminSearch, remotePage = null) {
    const total = remotePage?.totalDonors ?? state.donorsList.length;
    let summary = '';
    if (isAdminSearch) {
        const active = state.donorsList.filter(isDonorActive).length;
        summary = `<p class="text-sm text-gray-600">${t('searchTotalProfiles')} <strong class="text-red-700">${localNumber(total)}</strong>
            <span class="block">${t('searchActive')} ${localNumber(active)} · ${t('searchDeactivated')} ${localNumber(total - active)}</span></p>`;
    } else if (matches !== null) {
        summary = `<p class="text-sm text-gray-600">${t('searchTotalDonors')} <strong class="text-red-700">${localNumber(total)}</strong></p>`;
    }

    setSearchLoading(false);
    if (matches === null) {
        searchResults.innerHTML = `${summary}<div class="text-gray-500 italic">${t('searchPrompt')}</div>`;
        return;
    }
    if (matches.length === 0) {
        searchResults.innerHTML = summary + emptySearchState();
    } else {
        const donationCounts = new Map(searchSort === 'donations' ? matches.map(donor => [donor, getSearchDonationCount(donor, isAdminSearch)]) : []);
        const filteredDonors = remotePage ? matches : [...matches].sort((a, b) => {
            if (!isAdminSearch) {
                const activeFirst = Number(isDonorActive(b)) - Number(isDonorActive(a));
                if (activeFirst) return activeFirst;
            }
            if (searchSort === 'donations') {
                const moreDonations = donationCounts.get(b) - donationCounts.get(a);
                if (moreDonations) return moreDonations;
            } else if (searchSort === 'eligible') {
                const rank = getEligibilityRank(a);
                const difference = rank - getEligibilityRank(b) ||
                    (rank === 1 ? new Date(a.lastDonateDate) - new Date(b.lastDonateDate) : 0);
                if (difference) return difference;
            }
            return (getDonorIdNumber(b.donorId) ?? 0) - (getDonorIdNumber(a.donorId) ?? 0);
        });
        const count = remotePage?.total ?? filteredDonors.length;
        const options = (values, selected, label) => values.map(value => `<option value="${value}"${value === selected ? ' selected' : ''}>${label(value)}</option>`).join('');
        const header = `<div class="record-results-toolbar"><div class="text-sm text-gray-600">${t('searchFoundDonors')} <span class="font-bold text-red-700">${localNumber(count)}</span> ${t('searchDonorsText')}</div><div class="record-results-controls">
            <label class="record-page-size record-sort">${t('searchSort')} <select>${options(Object.keys(SEARCH_SORTS), searchSort, value => t(SEARCH_SORTS[value]))}</select></label>
            <label class="record-page-size">${t('searchPerPage')} <select>${options(SEARCH_PAGE_SIZES, searchPageSize, localNumber)}</select></label></div></div>`;
        const pages = Math.max(1, Math.ceil(count / searchPageSize));
        searchPage = Math.min(searchPage, pages);
        const offset = (searchPage - 1) * searchPageSize;
        const cards = (remotePage ? filteredDonors : filteredDonors.slice(offset, offset + searchPageSize)).map(donor => renderDonorCard(donor, isAdminSearch));
        searchResults.innerHTML = summary + header + cards.join('') + paginationMarkup(searchPage, pages, t('paginationDonors'));
        searchResults.querySelector('.record-sort select').addEventListener('change', event => {
            searchSort = event.target.value;
            searchPage = 1;
            if (remotePage) { runSearch(); return; }
            renderSearchResults(searchResults, matches, isAdminSearch);
            searchResults.querySelector('.record-sort select').focus({ preventScroll: true });
        });
        searchResults.querySelector('.record-page-size:not(.record-sort) select')?.addEventListener('change', event => {
            searchPageSize = Number(event.target.value);
            searchPage = 1;
            if (remotePage) { runSearch(); return; }
            renderSearchResults(searchResults, matches, isAdminSearch);
        });
        bindPagination(searchResults, page => {
            searchPage = page;
            if (remotePage) { runSearch(); return; }
            renderSearchResults(searchResults, matches, isAdminSearch);
        });
        if (window.registerFloatEls) window.registerFloatEls(searchResults);
    }
}

export function runSearch(options = {}) {
    const searchResults = document.getElementById('search-results');
    const searchBlood = document.getElementById('search-blood');
    const searchPhone = document.getElementById('search-phone');
    const searchGender = document.getElementById('search-gender');
    const searchDistrict = document.getElementById('search-district');
    const searchUpazila = document.getElementById('search-upazila');
    const eligibleOnlyCheckbox = document.getElementById('eligible-only');
    if (!searchResults) return;
    const isAdminSearch = state.currentUserRole === 'admin' && Boolean(searchResults.closest('#admin-panel'));
    const blood = searchBlood?.value;
    const phoneQuery = normalizePhone(searchPhone?.value);
    const gender = String(searchGender?.value || '').trim().toLowerCase();
    const district = String(searchDistrict?.value || '').trim();
    const upazila = normalizeLocationText(searchUpazila?.value);
    const showEligibleOnly = eligibleOnlyCheckbox?.checked;
    const query = JSON.stringify([blood, phoneQuery, gender, district, upazila, showEligibleOnly, isAdminSearch]);
    if (query !== previousSearch) { searchPage = 1; previousSearch = query; }
    const hasNonBloodFilter = Boolean(phoneQuery || gender || district || upazila || showEligibleOnly);
    if (blood === 'select' && !hasNonBloodFilter) {
        if (fetchSearchPage) cancelSearch();
        renderSearchResults(searchResults, null, isAdminSearch);
        return;
    }
    if (fetchSearchPage && !isAdminSearch) {
        return runRemoteSearch(searchResults, { bloodGroup: blood || 'all', phone: phoneQuery,
            gender, district, upazila, eligibleOnly: String(Boolean(showEligibleOnly)) }, options.background === true);
    }
    const normalized = normalizeBloodGroup(blood);
    let filtered = (blood && blood !== 'all' && blood !== 'select')
        ? (state.donorsByGroup.get(normalized) || [])
        : state.donorsList;
    if (phoneQuery) {
        filtered = filtered.filter(d => normalizePhone(d.phone || d.contact).includes(phoneQuery));
    }
    if (gender) {
        filtered = filtered.filter(d => String(d.gender || '').trim().toLowerCase() === gender);
    }
    if (district) {
        const districtTerms = getDistrictSearchAliases(district).map(normalizeLocationText).filter(Boolean);
        filtered = filtered.filter(donor => {
            const donorLocation = normalizeLocationText(donor.location);
            return districtTerms.some(term => donorLocation.includes(term));
        });
    }
    if (upazila) {
        filtered = filtered.filter(donor => normalizeLocationText(donor.location).includes(upazila));
    }
    if (showEligibleOnly) {
        filtered = filtered.filter(d => isDonorActive(d) && d.availableForDonation !== false && isDonorEligible(d.lastDonateDate));
    }
    renderSearchResults(searchResults, filtered, isAdminSearch);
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

export function initSearch(onSearch = runSearch, { fetchPage } = {}) {
    fetchSearchPage = fetchPage;
    const onInput = () => {
        if (!fetchSearchPage) return onSearch();
        cancelSearch();
        setSearchLoading(true);
        document.getElementById('search-results')?.replaceChildren();
        searchTimer = setTimeout(onSearch, 250);
    };
    const searchForm = document.getElementById('search-form');
    const searchBlood = document.getElementById('search-blood');
    const searchPhone = document.getElementById('search-phone');
    const searchGender = document.getElementById('search-gender');
    const searchDistrict = document.getElementById('search-district');
    const searchUpazila = document.getElementById('search-upazila');
    const searchDistrictSuggestions = document.getElementById('search-district-suggestions');
    const searchUpazilaSuggestions = document.getElementById('search-upazila-suggestions');
    const eligibleOnlyCheckbox = document.getElementById('eligible-only');
    const searchResults = document.getElementById('search-results');
    populateDistrictSuggestions(searchDistrictSuggestions);
    populateUpazilaSuggestions(searchUpazilaSuggestions, searchDistrict?.value);
    state.searchLoaderEl = document.getElementById('search-loading');
    if (state.searchLoaderEl) setSearchLoading(false);
    searchForm?.addEventListener('submit', (e) => {
        e.preventDefault();
        onSearch();
    });
    eligibleOnlyCheckbox?.addEventListener('change', onSearch);
    searchBlood?.addEventListener('change', onSearch);
    searchPhone?.addEventListener('input', onInput);
    searchGender?.addEventListener('change', onSearch);
    searchDistrict?.addEventListener('input', onInput);
    searchDistrict?.addEventListener('change', () => {
        if (searchUpazila) searchUpazila.value = '';
        populateUpazilaSuggestions(searchUpazilaSuggestions, searchDistrict.value);
        onSearch();
    });
    searchUpazila?.addEventListener('input', onInput);
    if (searchResults) {
        searchResults.addEventListener('error', event => {
            const image = event.target;
            if (!image.matches('img[data-fallback-src]')) return;
            const fallback = image.dataset.fallbackSrc;
            delete image.dataset.fallbackSrc;
            image.src = fallback;
        }, true);
        initDonorStatusDetails(searchResults);
        window.addEventListener('languageChanged', onSearch);
        onSearch();
    }
}
