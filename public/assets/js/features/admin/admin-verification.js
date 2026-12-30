function badgeLabel() {
    return document.documentElement.lang.startsWith('bn') ? 'যাচাইকৃত অ্যাডমিন' : 'Verified admin';
}

window.addEventListener('languageChanged', () => {
    const label = badgeLabel();
    document.querySelectorAll('.admin-verified-badge').forEach(badge => {
        badge.title = label;
        badge.setAttribute('aria-label', label);
    });
});

// This seal identifies an admin account, not a verified donation.
export function adminVerificationBadge() {
    const label = badgeLabel();
    return `<span class="admin-verified-badge" role="img" aria-label="${label}" title="${label}"
        style="display:inline-block;vertical-align:-0.15em;margin-inline-start:0.22em;width:clamp(14px,1.04em,28px);line-height:0">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="100%" style="display:block">
            <path fill="#e11d48" stroke="#fff" stroke-width=".9" stroke-linejoin="round"
                d="M12 0.5 14.7 2 17.75 2.04 19.3 4.7 21.96 6.25 22 9.3 23.5 12 22 14.7 21.96 17.75 19.3 19.3 17.75 21.96 14.7 22 12 23.5 9.3 22 6.25 21.96 4.7 19.3 2.04 17.75 2 14.7 .5 12 2 9.3 2.04 6.25 4.7 4.7 6.25 2.04 9.3 2Z"/>
            <path d="m6.9 12.2 3.4 3.4 6.9-7.1" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
    </span>`;
}
