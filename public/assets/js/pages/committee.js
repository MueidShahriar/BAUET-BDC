import { initializeApp, getApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
    getAuth, signInWithEmailAndPassword, signOut,
    onAuthStateChanged, sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
    getDatabase, ref, onValue, get
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

import { firebaseConfig } from "../core/firebase-config.js";
import { initPreloader } from "../shared/layout/preloader.js?v=14";
import { initHeader, initMobileMenu } from "../shared/layout/header.js?v=24";
import { initBackToTop } from "../shared/layout/back-to-top.js?v=11";
import { closeModal } from "../shared/modals.js";
import { updateLoginButtonState, initAuth } from "../features/auth/auth.js?v=27";
import { initLanguageSystem } from "../core/i18n/language-ui.js?v=10";
import { initVisitorTracker } from "../features/community/visitor-tracker.js?v=3";
import { escapeHtml } from "../shared/utils.js?v=1";
import {
    COMMITTEE_ROOT, COMMITTEE_STAT_FIELDS, buildCommitteeTree, getInitials,
    formatCommitteeDate, createPhotoLoader, buildOfficialCommitteeData, resolveCommitteeStats
} from "../features/committee/committee-data.js?v=4";
import { fetchCommitteeFromServer, committeePhotoUrl, isPermissionError } from "../features/committee/committee-api.js?v=2";

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const database = getDatabase(app);
let loadPhoto = createPhotoLoader(database, { ref, get });

const view = {
    meta: undefined,
    positions: undefined,
    members: undefined,
    error: false
};

const els = {};
let photoObserver;

// The official notice, shown until an admin saves the committee to the database
// (or if the database can't be read), so the page is never empty.
const officialCommittee = buildOfficialCommitteeData();

function hasEntries(value) {
    return Boolean(value && typeof value === 'object' && Object.keys(value).length);
}

function committeeSource() {
    const saved = !view.error && (hasEntries(view.meta) || hasEntries(view.positions) || hasEntries(view.members));
    return saved
        ? { meta: view.meta, positions: view.positions, members: view.members }
        : officialCommittee;
}

function cacheElements() {
    els.root = document.getElementById('committee-root');
    els.status = document.getElementById('committee-status');
    els.session = document.getElementById('committee-session');
    els.effective = document.getElementById('committee-effective');
    els.stats = document.getElementById('committee-stats');
}

function avatarMarkup(member) {
    const initials = escapeHtml(getInitials(member.name));
    const photoAttrs = member.hasPhoto
        ? ` data-photo-id="${escapeHtml(member.id)}" data-photo-version="${Number(member.photoVersion) || 0}"`
        : '';
    return `<span class="committee-card__photo"${photoAttrs}>
        <span class="committee-card__initials" aria-hidden="true">${initials}</span>
    </span>`;
}

function memberCard(member, position) {
    const batch = member.batch ? (/batch/i.test(member.batch) ? member.batch : `${member.batch} batch`) : '';
    // One details line (designation • DEPT • batch) keeps every card the same height.
    const facts = [
        member.designation ? `<span class="committee-card__designation">${escapeHtml(member.designation)}</span>` : '',
        member.department ? `<span class="committee-card__dept">${escapeHtml(member.department)}</span>` : '',
        batch ? `<span>${escapeHtml(batch)}</span>` : ''
    ].filter(Boolean).join('<span class="committee-card__dot" aria-hidden="true">•</span>');
    // The position heading above already names the role, so only leaders repeat it as a badge.
    return `
        <li class="committee-card${position.featured ? ' committee-card--featured' : ''}">
            ${avatarMarkup(member)}
            <div class="committee-card__body">
                <h4 class="committee-card__name">${escapeHtml(member.name)}</h4>
                ${position.featured ? `<p class="committee-card__role">${escapeHtml(position.title)}</p>` : ''}
                ${facts ? `<p class="committee-card__meta">${facts}</p>` : ''}
            </div>
        </li>`;
}

/** Columns for evenly filled rows (at most 7): 8 people → 4 + 4, 15 → 5 + 5 + 5. */
function balancedColumns(count, max = 7) {
    const rows = Math.ceil(count / max);
    return Math.ceil(count / rows);
}

function renderStats(tree, meta) {
    if (!els.stats) return;
    const stats = resolveCommitteeStats(tree, meta);
    els.stats.removeAttribute('aria-hidden');
    els.stats.innerHTML = COMMITTEE_STAT_FIELDS.map(({ key, label, icon }) => `
        <div class="committee-stat">
            <dt>${label}</dt>
            <dd><i class="fa-solid ${icon}" aria-hidden="true"></i><span>${stats[key]}</span></dd>
        </div>`).join('');
    els.stats.hidden = false;
}

function renderMeta(meta = {}) {
    meta ||= {};
    document.querySelectorAll('[data-committee-skeleton]').forEach(element => element.remove());
    if (els.session) {
        els.session.textContent = meta.session || '';
        els.session.hidden = !meta.session;
    }
    if (els.effective) {
        const date = formatCommitteeDate(meta.effectiveDate);
        els.effective.textContent = date ? `Effective from ${date}` : '';
        els.effective.hidden = !date;
    }
}

/** The skeleton is plain white; the page's colours, text and textures return with the data. */
function endLoading() {
    document.querySelector('.committee-main')?.classList.remove('committee-main--loading');
}

function setStatus(message, tone = 'info') {
    if (!els.status) return;
    els.status.classList.remove('sr-only');
    els.status.hidden = !message;
    els.status.dataset.tone = tone;
    els.status.innerHTML = message;
}

function render() {
    if (!els.root) return;
    const loading = view.meta === undefined || view.positions === undefined || view.members === undefined;
    if (loading && !view.error) return;
    const source = committeeSource();
    renderMeta(source.meta);

    const tree = buildCommitteeTree(source.positions, source.members);
    const hasMembers = tree.members.length > tree.unassigned.length;
    if (!hasMembers) {
        els.root.innerHTML = '';
        els.root.removeAttribute('aria-busy');
        endLoading();
        els.stats.hidden = true;
        setStatus('<i class="fa-solid fa-hourglass-half" aria-hidden="true"></i><span>The committee list will be published here soon.</span>');
        return;
    }
    setStatus('');
    renderStats(tree, source.meta);

    const groupsMarkup = tree.groups.map(group => {
        // Small, non-featured positions (1–3 people) sit side by side instead of one per row.
        // Featured positions (Chief Patron, Advisor, President…) always get a row of their own.
        const blocks = [];
        let cluster = [];
        let clusterKind = '';
        const flushCluster = () => {
            if (cluster.length) blocks.push(`<div class="committee-cluster committee-cluster--${clusterKind}">${cluster.join('')}</div>`);
            cluster = [];
            clusterKind = '';
        };
        group.positions.forEach(position => {
            const members = position.members;
            if (!members.length) return;
            const kind = !position.featured && members.length <= 3 ? 'compact' : '';
            const markup = `
                <section class="committee-position${position.featured ? ' committee-position--featured' : ''}" aria-labelledby="position-${escapeHtml(position.id)}">
                    <h3 id="position-${escapeHtml(position.id)}" class="committee-position__title">
                        <span>${escapeHtml(position.title)}</span>
                        ${members.length > 1 ? `<span class="committee-position__count">${members.length}</span>` : ''}
                    </h3>
                    <ul class="committee-grid" role="list" style="--cols:${balancedColumns(members.length)}">
                        ${members.map(member => memberCard(member, position)).join('')}
                    </ul>
                </section>`;
            if (kind) {
                if (clusterKind && clusterKind !== kind) flushCluster();
                clusterKind = kind;
                cluster.push(markup);
            } else {
                flushCluster();
                blocks.push(markup);
            }
        });
        flushCluster();
        const positionsMarkup = blocks.join('');
        if (!positionsMarkup) return '';
        return `
            <section class="committee-group committee-group--${group.id}" aria-labelledby="group-${group.id}">
                <div class="committee-group__header">
                    <h2 id="group-${group.id}">${escapeHtml(group.label)}</h2>
                </div>
                ${positionsMarkup}
            </section>`;
    }).join('');

    els.root.innerHTML = groupsMarkup;
    els.root.removeAttribute('aria-busy');
    endLoading();
    observePhotos();
}

function showPhoto(slot) {
    const memberId = slot.dataset.photoId;
    const version = Number(slot.dataset.photoVersion) || 0;
    loadPhoto(memberId, version).then(src => {
        if (!src || !slot.isConnected || slot.querySelector('img')) return;
        const img = new Image();
        img.alt = '';
        img.decoding = 'async';
        img.onerror = () => img.remove();
        img.src = src;
        img.addEventListener('load', () => slot.classList.add('has-photo'), { once: true });
        slot.append(img);
    });
}

function observePhotos() {
    const slots = els.root.querySelectorAll('[data-photo-id]');
    if (!('IntersectionObserver' in window)) {
        slots.forEach(showPhoto);
        return;
    }
    photoObserver ||= new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            photoObserver.unobserve(entry.target);
            showPhoto(entry.target);
        });
    }, { rootMargin: '300px 0px' });
    photoObserver.disconnect();
    slots.forEach(slot => photoObserver.observe(slot));
}

let serverFallback = null;

/** The live rules refused the browser: read the committee from the site's server instead. */
function loadFromServer(reason) {
    serverFallback ||= fetchCommitteeFromServer()
        .then(committee => {
            loadPhoto = (memberId, version) => Promise.resolve(committeePhotoUrl(memberId, version));
            view.meta = committee.meta ?? null;
            view.positions = committee.positions || {};
            view.members = committee.members || {};
            view.error = false;
            render();
        })
        .catch(error => {
            console.error('Failed to load the executive committee:', reason, error);
            view.error = true;
            render();
        });
}

function subscribe() {
    const fail = error => {
        if (isPermissionError(error)) {
            loadFromServer(error);
            return;
        }
        console.error('Failed to load the executive committee:', error);
        view.error = true;
        render();
    };
    // Subscribe to each list separately so photos are never downloaded in bulk.
    onValue(ref(database, `${COMMITTEE_ROOT}/meta`), snapshot => {
        view.meta = snapshot.val();
        render();
    }, fail);
    onValue(ref(database, `${COMMITTEE_ROOT}/positions`), snapshot => {
        view.positions = snapshot.val() || {};
        render();
    }, fail);
    onValue(ref(database, `${COMMITTEE_ROOT}/members`), snapshot => {
        view.members = snapshot.val() || {};
        render();
    }, fail);
}

function callUpdateLogin() {
    updateLoginButtonState(database, ref, onValue);
}

cacheElements();
subscribe();

window.addEventListener('load', () => {
    initPreloader();
    initHeader();
    initMobileMenu();
    initBackToTop();
    initLanguageSystem();
    initVisitorTracker(database, false);

    window.addEventListener('languageChanged', () => callUpdateLogin());

    const successModal = document.getElementById('success-modal');
    const loginModal = document.getElementById('login-modal');
    document.getElementById('success-close')?.addEventListener('click', () => closeModal(successModal));
    successModal?.querySelector('.absolute.inset-0')?.addEventListener('click', () => closeModal(successModal));
    document.getElementById('login-cancel')?.addEventListener('click', () => closeModal(loginModal));
    loginModal?.querySelector('.absolute.inset-0')?.addEventListener('click', () => closeModal(loginModal));
    document.addEventListener('keydown', ev => {
        if (ev.key === 'Escape') [successModal, loginModal].forEach(m => closeModal(m));
    });

    initAuth({
        auth, database, ref, onValue,
        signInWithEmailAndPassword, signOut, sendPasswordResetEmail, onAuthStateChanged,
        updateLoginFn: callUpdateLogin
    });
});
