
import { t as translate, getCurrentLanguage, setLanguage } from './language-config.js?v=17';

export const t = translate;

function syncLanguageButton() {
    const button = document.getElementById('navbar-language');
    if (!button) return;
    const isBangla = getCurrentLanguage() === 'bn';
    button.textContent = isBangla ? 'EN' : 'BN';
    button.title = isBangla ? 'Switch to English' : 'বাংলায় দেখুন';
    button.setAttribute('aria-label', button.textContent + ' — ' + button.title);
}

export function initNavbarLanguage(actions) {
    if (!actions || document.getElementById('navbar-language')) return;
    const button = document.createElement('button');
    button.id = 'navbar-language';
    button.type = 'button';
    button.addEventListener('click', toggleLanguage);
    actions.prepend(button);
    syncLanguageButton();
    window.addEventListener('pageshow', event => {
        if (event.persisted) selectLanguage(getCurrentLanguage());
    });
}

export function updatePageLanguage() {
    syncLanguageButton();
    const elements = document.querySelectorAll('[data-i18n]');
    elements.forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (key) {
            if (el.hasAttribute('placeholder')) {
                el.placeholder = translate(key);
            }
            else if (el.hasAttribute('title')) {
                el.title = translate(key);
            }
            else if (el.hasAttribute('aria-label')) {
                el.setAttribute('aria-label', translate(key));
            }
            else {
                el.textContent = translate(key);
            }
        }
    });

    const placeholderElements = document.querySelectorAll('[data-i18n-placeholder]');
    placeholderElements.forEach(el => {
        const key = el.getAttribute('data-i18n-placeholder');
        if (key) {
            el.placeholder = translate(key);
        }
    });

    const htmlElements = document.querySelectorAll('[data-i18n-html]');
    htmlElements.forEach(el => {
        const key = el.getAttribute('data-i18n-html');
        if (key) {
            el.innerHTML = translate(key);
        }
    });
}

function selectLanguage(language) {
    if (getCurrentLanguage() === language && document.documentElement.lang === language) return;
    setLanguage(language);
    updatePageLanguage();
    window.dispatchEvent(new CustomEvent('languageChanged', { detail: { language } }));
}

export function toggleLanguage() {
    selectLanguage(getCurrentLanguage() === 'en' ? 'bn' : 'en');
}

export function initLanguageSystem() {
    const savedLang = getCurrentLanguage();
    setLanguage(savedLang);
    updatePageLanguage();
}

export function translateElement(element, key, updateType = 'text') {
    if (!element || !key) return;
    
    const text = translate(key);
    
    switch (updateType) {
        case 'placeholder':
            element.placeholder = text;
            break;
        case 'title':
            element.title = text;
            break;
        case 'aria-label':
            element.setAttribute('aria-label', text);
            break;
        case 'html':
            element.innerHTML = text;
            break;
        default:
            element.textContent = text;
    }
}

window.updatePageLanguage = updatePageLanguage;
window.toggleLanguage = toggleLanguage;
window.t = translate;
