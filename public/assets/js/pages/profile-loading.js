(() => {
    if (!document.referrer) return;

    const previousPage = new URL(document.referrer);
    const adminPath = /\/pages\/admin(?:-(?:events|recent|members|search|feedback|committee))?\.html$/i;
    if (previousPage.origin === location.origin && adminPath.test(previousPage.pathname)) {
        // Reserve the sidebar on first paint without treating the referrer as proof of role.
        document.documentElement.classList.add('profile-from-admin');
    }
})();
