import { t } from '../../core/i18n/language-ui.js?v=10';

let currentDonor = null;
let dayChangeTimer = null;

function getBirthDateParts(profile) {
    const rawDate = profile?.dateOfBirth || profile?.birthDate || profile?.dob;
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(rawDate || ''));
    if (!match) return null;

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const birthDate = new Date(year, month - 1, day);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (birthDate.getFullYear() !== year || birthDate.getMonth() !== month - 1 ||
        birthDate.getDate() !== day || birthDate > today) {
        return null;
    }

    return { month, day };
}

function getBirthdayHost() {
    const profileContent = document.getElementById('profile-content');
    if (profileContent) {
        return { container: profileContent, before: profileContent.firstChild };
    }

    const hero = document.getElementById('hero');
    if (hero?.parentElement) {
        return { container: hero.parentElement, before: hero };
    }

    return null;
}

function createBirthdayBanner() {
    const banner = document.createElement('aside');
    banner.id = 'birthday-wish';
    banner.className = 'birthday-wish';
    banner.setAttribute('role', 'status');
    banner.setAttribute('aria-live', 'polite');

    const balloonField = document.createElement('span');
    balloonField.className = 'birthday-wish__balloon-field';
    balloonField.setAttribute('aria-hidden', 'true');
    balloonField.innerHTML = [
        { position: 'left-one', string: 'M12 0 C7 11 6 19 12 29 C18 39 18 48 11 57 C7 63 8 68 12 72' },
        { position: 'left-two', string: 'M12 0 C19 10 6 18 11 28 C17 39 5 47 12 56 C18 63 13 68 12 72' },
        { position: 'right-one', string: 'M12 0 C6 9 18 19 12 30 C7 40 6 48 13 57 C19 64 16 69 12 72' },
        { position: 'right-two', string: 'M12 0 C18 12 9 20 11 30 C13 40 19 48 12 57 C5 64 8 68 12 72' }
    ].map(({ position, string }) => `
        <span class="birthday-wish__balloon birthday-wish__balloon--${position}">
            <svg class="birthday-wish__string" viewBox="0 0 24 72" preserveAspectRatio="none" aria-hidden="true">
                <path d="${string}"></path>
            </svg>
        </span>`).join('');

    const partyPopper = document.createElement('span');
    partyPopper.className = 'birthday-wish__popper';
    partyPopper.setAttribute('aria-hidden', 'true');
    partyPopper.innerHTML = `
        <svg viewBox="0 0 96 96" focusable="false">
            <defs>
                <linearGradient id="birthday-popper-rose" x1="0%" y1="25%" x2="90%" y2="80%">
                    <stop stop-color="#f87f9d"/>
                    <stop offset=".5" stop-color="#d73863"/>
                    <stop offset="1" stop-color="#941d47"/>
                </linearGradient>
                <linearGradient id="birthday-popper-gold" x1="0%" y1="30%" x2="100%" y2="80%">
                    <stop stop-color="#fff1bf"/>
                    <stop offset=".56" stop-color="#edbf61"/>
                    <stop offset="1" stop-color="#bd7631"/>
                </linearGradient>
            </defs>
            <path d="M30 43 11 86c-.8 1.8.4 2.9 2.3 1.9L55 65Z" fill="url(#birthday-popper-rose)"/>
            <path d="M24 56c4.5 6 11 11 18.8 15.7l-8.4 4.6c-5.4-3.3-10-7.1-14-12.2Zm-7 16c2.6 3.2 6 5.9 9.8 8.3l-6.4 3.5c-2.1-1.5-4-3.1-5.7-5Z"
                fill="url(#birthday-popper-gold)"/>
            <path d="M28 48 13 84" fill="none" stroke="#fff4dd" stroke-linecap="round"
                stroke-width="1.5" opacity=".65"/>
            <ellipse cx="43" cy="54" rx="17.5" ry="6.8" fill="url(#birthday-popper-gold)" transform="rotate(42 43 54)"/>
            <ellipse cx="43" cy="53" rx="13.5" ry="3.7" fill="#7e1c41" transform="rotate(42 43 53)"/>
            <g class="birthday-wish__popper-burst">
                <g fill="none" stroke-linecap="round" stroke-width="4">
                    <path d="M36 47c1-10-8-12-6-21" stroke="#df7293"/>
                    <path d="M42 51c1-11 13-12 10-22-1.4-5.5 1.8-10.5 7-12" stroke="#cf882a"/>
                    <path d="M47 54c5-9 16-6 19-15 2.2-6.4 7-9.4 14-9" stroke="#bd3b65"/>
                    <path d="M51 57c9-.5 12-6.8 20-3.8" stroke="#e8ab53"/>
                </g>
                <path d="M77 6c1.1 5.6 3.9 8.4 9.5 9.5-5.6 1.1-8.4 3.9-9.5 9.5-1.1-5.6-3.9-8.4-9.5-9.5C73.1 14.4 75.9 11.6 77 6Z" fill="#c9872c"/>
                <path d="M19 17c.8 3.6 2.6 5.4 6.2 6.2-3.6.8-5.4 2.6-6.2 6.2-.8-3.6-2.6-5.4-6.2-6.2 3.6-.8 5.4-2.6 6.2-6.2Z" fill="#df7492"/>
                <path d="M83 43c.9 3.8 2.9 5.8 6.7 6.7-3.8.9-5.8 2.9-6.7 6.7-.9-3.8-2.9-5.8-6.7-6.7 3.8-.9 5.8-2.9 6.7-6.7Z" fill="#a82551"/>
                <circle cx="43" cy="13" r="2.6" fill="#bf4770"/>
                <circle cx="21" cy="39" r="2.2" fill="#d79840"/>
                <circle cx="67" cy="65" r="2.5" fill="#c95b7b"/>
            </g>
        </svg>`;

    const icon = document.createElement('span');
    icon.className = 'birthday-wish__icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = '<i class="fa-solid fa-cake-candles"></i>';

    const copy = document.createElement('span');
    copy.className = 'birthday-wish__copy';

    const title = document.createElement('strong');
    title.className = 'birthday-wish__title';

    const message = document.createElement('span');
    message.className = 'birthday-wish__message';

    copy.append(title, message);
    banner.append(balloonField, partyPopper, icon, copy);
    return banner;
}

function renderBirthdayWish() {
    const banner = document.getElementById('birthday-wish');
    const birthDate = getBirthDateParts(currentDonor);
    const today = new Date();
    const isBirthday = birthDate && birthDate.month === today.getMonth() + 1 &&
        birthDate.day === today.getDate();

    if (!isBirthday) {
        banner?.remove();
        return;
    }

    const host = getBirthdayHost();
    if (!host) return;

    const birthdayBanner = banner || createBirthdayBanner();
    if (birthdayBanner.parentElement !== host.container) {
        host.container.insertBefore(birthdayBanner, host.before);
    }

    const name = String(currentDonor?.fullName || currentDonor?.name || '').trim();
    const title = t('birthdayWishTitle');
    birthdayBanner.querySelector('.birthday-wish__title').textContent =
        name ? `${title}, ${name}!` : `${title}!`;
    birthdayBanner.querySelector('.birthday-wish__message').textContent = t('birthdayWishMessage');
}

function scheduleDayChangeCheck() {
    window.clearTimeout(dayChangeTimer);
    if (!getBirthDateParts(currentDonor) || !getBirthdayHost()) return;

    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
    dayChangeTimer = window.setTimeout(() => {
        renderBirthdayWish();
        scheduleDayChangeCheck();
    }, Math.max(1000, nextMidnight.getTime() - now.getTime()));
}

function refreshBirthdayWish() {
    renderBirthdayWish();
    scheduleDayChangeCheck();
}

export function updateBirthdayWish(profile) {
    currentDonor = profile && typeof profile === 'object' ? profile : null;
    refreshBirthdayWish();
}

window.addEventListener('languageChanged', renderBirthdayWish);
window.addEventListener('focus', refreshBirthdayWish);
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshBirthdayWish();
});
