(() => {
    const retry = document.getElementById('offline-retry');
    const notice = document.querySelector('.offline-alert');
    let bn = false;
    try { bn = localStorage.getItem('language') === 'bn'; } catch { /* Optional */ }
    if (bn) {
        document.documentElement.lang = 'bn';
        const copy = {
            '.offline-skip-link': 'মূল বিষয়বস্তুতে যান',
            '.offline-card--emergency .offline-eyebrow': 'অফলাইন সেবা',
            'h1': 'জরুরি তথ্য',
            '.offline-actions a[href^="tel"]': 'কল করুন ০১৭১২৪৬০৪২৩',
            '.offline-actions a[href^="mailto"]': 'ক্লাবকে ইমেইল করুন',
            '.offline-card--guide .offline-eyebrow': 'রক্তদান নির্দেশিকা',
            'h2': 'রক্তদানের আগে',
            '.guide-list li:nth-child(1)': 'পুষ্টিকর খাবার খান এবং পর্যাপ্ত পানি পান করুন।',
            '.guide-list li:nth-child(2)': 'ছবিসহ পরিচয়পত্র সঙ্গে রাখুন এবং সঠিক চিকিৎসা তথ্য দিন।',
            '.guide-list li:nth-child(3)': 'অসুস্থ বোধ করলে রক্ত দেবেন না। চিকিৎসাকর্মীর কাছে যোগ্যতা যাচাই করুন।',
            '.guide-list li:nth-child(4)': 'রক্তের সামঞ্জস্য ও চূড়ান্ত যোগ্যতা হাসপাতাল বা ব্লাড ব্যাংক নিশ্চিত করবে।',
            '.offline-note': 'সংযোগ ফিরে এলে রক্তদাতা খুঁজতে এবং রক্তের আবেদন করতে বা তার অবস্থা দেখতে পারবেন।',
            '.offline-card--guide a': 'সম্পূর্ণ নির্দেশিকা',
            '#offline-retry': 'আবার চেষ্টা করুন'
        };
        for (const [selector, message] of Object.entries(copy)) document.querySelector(selector).textContent = message;
    }
    notice.setAttribute('role', 'status');
    function update() {
        notice.textContent = navigator.onLine
            ? (bn ? 'আবার চেষ্টা করে অনলাইন সেবা খুলুন।' : 'Try again to open the online service.')
            : (bn ? 'ইন্টারনেট সংযোগ নেই। দাতা খোঁজা ও রক্তের আবেদন করতে সংযোগ প্রয়োজন।'
                : 'You are offline. Donor search and blood requests need an internet connection.');
    }
    window.addEventListener('offline', update);
    window.addEventListener('online', update);
    retry.addEventListener('click', () => {
        if (location.pathname.endsWith('/offline.html')) location.replace('/');
        else location.reload();
    });
    update();
})();
