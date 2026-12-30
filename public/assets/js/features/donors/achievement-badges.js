import { getCurrentLanguage } from '../../core/i18n/language-config.js?v=18';

export const milestones = [
    [1, 'First Donation', 'প্রথম রক্তদান', 'fa-droplet'],
    [3, 'Rising Star', 'উদীয়মান তারকা', 'fa-star'],
    [5, 'Life Saver', 'জীবনরক্ষক', 'fa-heart'],
    [10, 'Blood Hero', 'রক্তদানের নায়ক', 'fa-medal'],
    [20, 'Club Champion', 'ক্লাব চ্যাম্পিয়ন', 'fa-trophy'],
    [30, 'Life Guardian', 'জীবনপ্রহরী', 'fa-shield-heart'],
    [40, 'Beacon of Hope', 'আশার আলো', 'fa-sun'],
    [50, 'Legacy Donor', 'কিংবদন্তি রক্তদাতা', 'fa-crown']
];

export function earnedBadgeIcons(total) {
    const bn = getCurrentLanguage() === 'bn';
    return milestones.filter(([count]) => total >= count).slice(-1).map(([count, en, name, icon]) => {
        const label = (bn ? name : en) + ' · ' + count.toLocaleString(bn ? 'bn-BD' : 'en') +
            (bn ? ' বার রক্তদান' : count === 1 ? ' donation' : ' donations');
        return `<span class="profile-earned-badge" data-milestone="${count}" role="img" aria-label="${label}" title="${label}"><i class="fa-solid ${icon}" aria-hidden="true"></i></span>`;
    }).join('');
}

window.addEventListener('languageChanged', () => {
    document.querySelectorAll('.profile-earned-badges').forEach(group => {
        const total = Math.max(0, ...[...group.querySelectorAll('[data-milestone]')].map(badge => Number(badge.dataset.milestone)));
        group.innerHTML = earnedBadgeIcons(total);
    });
});
