import en from './en.js';
import bn from './bn.js';

export const translations = { en, bn };

export function getCurrentLanguage() {
    try {
        return localStorage.getItem('language') === 'bn' ? 'bn' : 'en';
    } catch {
        return document.documentElement.lang === 'bn' ? 'bn' : 'en';
    }
}

export function setLanguage(lang) {
    if (lang !== 'en' && lang !== 'bn') {
        console.warn('Invalid language code. Using English as default.');
        lang = 'en';
    }
    document.documentElement.lang = lang;
    try { localStorage.setItem('language', lang); } catch { /* Storage can be disabled. */ }
    return lang;
}

export function t(key) {
    const lang = getCurrentLanguage();
    return translations[lang][key] || translations['en'][key] || key;
}

export { translations as default };
