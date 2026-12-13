import state from './state.js';
import { fetchWithLocalFallback } from './blood-request-api.js?v=2';

const API_PATH = '/api/community-chat';
const REFRESH_MS = 5000;
const GUEST_KEY_STORAGE = 'bdc-public-chat-guest';
let guestKey;

function getGuestKey() {
    if (guestKey) return guestKey;
    try {
        const stored = window.localStorage.getItem(GUEST_KEY_STORAGE);
        if (stored && /^[a-f0-9]{32}$/.test(stored)) {
            guestKey = stored;
            return guestKey;
        }
    } catch {
        // If storage is blocked, keep the color for the current page only.
    }
    const bytes = window.crypto.getRandomValues(new Uint8Array(16));
    guestKey = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    try {
        window.localStorage.setItem(GUEST_KEY_STORAGE, guestKey);
    } catch {
        // The in-memory key still keeps consecutive messages consistent.
    }
    return guestKey;
}

async function requestChat(path = '', options) {
    const { hostname, pathname } = window.location;
    const editorPreview = ['localhost', '127.0.0.1', '0.0.0.0'].includes(hostname) && pathname.startsWith('/public/');
    const url = API_PATH + path;
    const response = editorPreview
        ? await fetch(`http://127.0.0.1:3010${url}`, options)
        : await fetchWithLocalFallback(url, options, true);
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) {
        throw new Error(result?.error || 'Could not connect to Public Chat.');
    }
    return result;
}

async function authHeaders() {
    const user = state.currentUser;
    return user ? { Authorization: `Bearer ${await user.getIdToken()}` } : {};
}

async function identityHeaders() {
    return state.currentUser ? authHeaders() : { 'X-Chat-Guest': getGuestKey() };
}

export function initCommunityChat(panel) {
    const notice = panel.querySelector('#community-chat-notice');
    const feed = panel.querySelector('#community-chat-feed');
    const older = panel.querySelector('#community-chat-older');
    const latest = panel.querySelector('#community-chat-latest');
    const status = panel.querySelector('#community-chat-status');
    const form = panel.querySelector('#community-chat-form');
    const input = panel.querySelector('#community-chat-input');
    const send = form.querySelector('[type="submit"]');

    let active = false;
    let cursor = null;
    let nextCursor = null;
    let messages = [];
    let clockOffset = 0;
    let loaded = false;
    let renderedKey = '';
    let readController;
    let pollTimer;
    let expiryTimer;
    let actionError = '';

    function translate(english, bangla) {
        return document.documentElement.lang.startsWith('bn') ? bangla : english;
    }

    function setReadStatus(text) {
        status.textContent = actionError || text;
        status.hidden = !status.textContent;
    }

    function render() {
        window.clearTimeout(expiryTimer);
        const now = Date.now() + clockOffset;
        messages = messages.filter(message => message.expiresAt > now);
        if (active && messages.length) {
            expiryTimer = window.setTimeout(render, Math.min(...messages.map(message => message.expiresAt)) - now);
        }
        if (!loaded) return;
        older.hidden = !nextCursor;
        latest.hidden = !cursor;

        const canModerate = state.currentUserRole === 'admin' && Boolean(state.currentUser);
        const locale = translate('en-GB', 'bn-BD');
        const key = JSON.stringify([messages, canModerate, locale]);
        if (key === renderedKey) return;
        renderedKey = key;
        const nearBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 70;
        const dateFormat = new Intl.DateTimeFormat(locale, {
            day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Dhaka'
        });
        const formatRole = role => {
            if (role === 'admin') return translate('Admin', 'অ্যাডমিন');
            if (role === 'member') return translate('Member', 'সদস্য');
            return translate('Anonymous', 'বেনামী');
        };
        const cards = messages.map(message => {
            const card = document.createElement('article');
            card.className = 'chatbot-message community-chat-message';
            if (Number.isInteger(message.color)) card.dataset.color = message.color;
            if (message.own === true) card.dataset.own = 'true';
            const heading = document.createElement('div');
            heading.className = 'community-chat-message__head';
            const author = document.createElement('strong');
            author.textContent = message.name || formatRole(message.role);
            author.dataset.role = message.role;
            heading.append(author);
            if (message.name && message.role === 'admin') {
                const badge = document.createElement('span');
                badge.className = 'community-chat-message__admin';
                badge.textContent = formatRole('admin');
                heading.append(badge);
            }
            if (canModerate) {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'community-chat-message__delete';
                button.dataset.deleteMessage = message.id;
                button.textContent = translate('Delete', 'মুছুন');
                button.setAttribute('aria-label', translate('Delete message', 'মেসেজ মুছুন'));
                heading.append(button);
            }
            const text = document.createElement('p');
            text.className = 'chatbot-message-body';
            text.textContent = message.text;
            const time = document.createElement('time');
            time.className = 'community-chat-message__time';
            time.dateTime = new Date(message.createdAt).toISOString();
            time.textContent = dateFormat.format(message.createdAt);
            card.append(heading, text, time);
            return card;
        });
        if (!cards.length) {
            const empty = document.createElement('p');
            empty.className = 'community-chat-empty';
            empty.textContent = translate('No messages yet.', 'এখনও কোনো মেসেজ নেই।');
            cards.push(empty);
        }
        feed.replaceChildren(...cards);
        if (!cursor && nearBottom) feed.scrollTop = feed.scrollHeight;
    }

    async function refresh() {
        if (!active || document.hidden || readController) return;
        const controller = new AbortController();
        readController = controller;
        const timeout = window.setTimeout(() => controller.abort(), 10000);
        try {
            const viewer = state.currentUser;
            const query = cursor ? `?before=${encodeURIComponent(cursor)}` : '';
            const data = await requestChat(query, { headers: await identityHeaders(), signal: controller.signal });
            if (readController !== controller || state.currentUser !== viewer) return;
            if (!Array.isArray(data.messages) || !Number.isFinite(data.serverTime)) {
                throw new Error('Could not load Public Chat messages.');
            }
            messages = data.messages;
            nextCursor = data.nextCursor;
            clockOffset = data.serverTime - Date.now();
            loaded = true;
            setReadStatus('');
            render();
        } catch (error) {
            if (readController === controller) setReadStatus(error.message);
        } finally {
            window.clearTimeout(timeout);
            if (readController === controller) readController = undefined;
        }
    }

    function reload(next) {
        readController?.abort();
        readController = undefined;
        if (cursor !== next) {
            cursor = next;
            nextCursor = null;
            messages = [];
            loaded = false;
            renderedKey = '';
            older.hidden = true;
            latest.hidden = !cursor;
            feed.replaceChildren();
        }
        if (!loaded) setReadStatus(translate('Loading messages…', 'মেসেজ লোড হচ্ছে…'));
        refresh();
    }

    function setActive(open) {
        if (active === open) return;
        active = open;
        if (active) {
            render();
            reload(cursor);
            pollTimer = window.setInterval(refresh, REFRESH_MS);
        } else {
            window.clearInterval(pollTimer);
            window.clearTimeout(expiryTimer);
            readController?.abort();
            readController = undefined;
        }
    }

    function localize() {
        notice.textContent = translate('Public messages expire after 7 days.', 'পাবলিক মেসেজ ৭ দিন পর মুছে যায়।');
        feed.setAttribute('aria-label', translate('Public chat messages', 'পাবলিক চ্যাটের মেসেজ'));
        older.textContent = translate('Older messages', 'পুরোনো মেসেজ');
        latest.textContent = translate('Latest messages', 'সর্বশেষ মেসেজ');
        input.placeholder = translate('Write a message…', 'বার্তা লিখুন…');
        input.setAttribute('aria-label', translate('Your public message', 'আপনার পাবলিক মেসেজ'));
        send.setAttribute('aria-label', translate('Send public message', 'পাবলিক মেসেজ পাঠান'));
        render();
    }

    form.addEventListener('submit', async event => {
        event.preventDefault();
        const text = input.value.trim();
        if (!text || send.disabled) return;
        send.disabled = true;
        input.readOnly = true;
        actionError = '';
        setReadStatus('');
        try {
            await requestChat('', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...await identityHeaders() },
                body: JSON.stringify({ text }),
                signal: AbortSignal.timeout?.(12000)
            });
            input.value = '';
            feed.scrollTop = feed.scrollHeight;
            reload(null);
        } catch (error) {
            actionError = error.message;
            setReadStatus('');
        } finally {
            input.readOnly = false;
            send.disabled = false;
        }
    });

    feed.addEventListener('click', async event => {
        const button = event.target.closest('[data-delete-message]');
        if (!button || state.currentUserRole !== 'admin' || button.disabled) return;
        if (!window.confirm(translate('Delete this message for everyone?', 'সবার জন্য এই মেসেজটি মুছবেন?'))) return;
        button.disabled = true;
        actionError = '';
        setReadStatus('');
        try {
            const id = button.dataset.deleteMessage;
            await requestChat(`/${encodeURIComponent(id)}`, {
                method: 'DELETE',
                headers: await authHeaders(),
                signal: AbortSignal.timeout?.(12000)
            });
            messages = messages.filter(message => message.id !== id);
            render();
            reload(cursor);
        } catch (error) {
            actionError = error.message;
            setReadStatus('');
            button.disabled = false;
        }
    });

    older.addEventListener('click', () => { if (nextCursor) reload(nextCursor); });
    latest.addEventListener('click', () => reload(null));
    document.addEventListener('visibilitychange', () => {
        if (active && !document.hidden) {
            render();
            refresh();
        }
    });
    window.addEventListener('online', refresh);
    window.addEventListener('languageChanged', localize);
    localize();

    return { setActive, input };
}
