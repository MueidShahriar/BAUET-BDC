import state from '../../core/state.js';
import { adminVerificationBadge } from '../admin/admin-verification.js?v=1';
import { fetchWithLocalFallback } from '../requests/blood-request-api.js?v=4';

const API_PATH = '/api/community-chat';
const REFRESH_MS = 5000;
const GUEST_KEY_STORAGE = 'bdc-public-chat-guest';
const REACTIONS = [
    ['👍', 'Like', 'পছন্দ'], ['❤️', 'Love', 'ভালোবাসা'], ['😂', 'Laugh', 'হাসি'],
    ['😮', 'Surprised', 'বিস্মিত'], ['😢', 'Sad', 'দুঃখিত'], ['🙏', 'Thanks', 'ধন্যবাদ']
];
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
        const error = new Error(result?.error || 'Could not connect to Public Chat.');
        error.status = response.status;
        throw error;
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

function bindMessageGestures(feed, onReply, onActions) {
    let gesture;

    function cancel() {
        if (!gesture) return;
        window.clearTimeout(gesture.hold);
        gesture.card.style.removeProperty('--reply-slide');
        gesture = null;
    }

    feed.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.pointerType === 'mouse' || event.target.closest('button')) return;
        const card = event.target.closest('.community-chat-message')?.closest('[data-message-id]');
        if (!card) return;
        cancel();
        const touch = { card, id: event.pointerId, x: event.clientX, y: event.clientY, moved: false, held: false };
        gesture = touch;
        touch.hold = window.setTimeout(() => {
            touch.held = true;
            onActions(card.dataset.messageId);
        }, 470);
        feed.setPointerCapture(event.pointerId);
    });

    feed.addEventListener('pointermove', event => {
        if (gesture?.id !== event.pointerId || gesture.held) return;
        const dx = event.clientX - gesture.x;
        const dy = event.clientY - gesture.y;
        if (Math.hypot(dx, dy) < 9 && !gesture.moved) return;
        gesture.moved = true;
        window.clearTimeout(gesture.hold);
        const amount = Math.abs(dx) > Math.abs(dy) ? Math.max(-48, Math.min(48, dx)) : 0;
        gesture.card.style.setProperty('--reply-slide', `translateX(${amount}px)`);
    });

    feed.addEventListener('pointerup', event => {
        if (gesture?.id !== event.pointerId) return;
        const { card, x, y, moved, held } = gesture;
        const dx = Math.abs(event.clientX - x);
        const dy = Math.abs(event.clientY - y);
        cancel();
        if (held) return;
        if (dx >= 48 && dx > dy * 1.3) onReply(card.dataset.messageId);
        else if (!moved && Math.hypot(dx, dy) < 9) onActions(card.dataset.messageId);
    });

    const cancelPointer = event => { if (gesture?.id === event.pointerId) cancel(); };
    feed.addEventListener('pointercancel', cancelPointer);
    feed.addEventListener('lostpointercapture', cancelPointer);
    feed.addEventListener('contextmenu', event => {
        const card = event.target.closest('.community-chat-message')?.closest('[data-message-id]');
        if (!card || event.target.closest('button')) return;
        event.preventDefault();
        onActions(card.dataset.messageId);
        if (gesture) gesture.held = true;
        window.clearTimeout(gesture?.hold);
    });
    return cancel;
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
    const actions = panel.querySelector('#community-chat-actions');
    const emojis = panel.querySelector('#community-chat-emojis');
    const replyAction = panel.querySelector('#community-chat-reply-action');
    const closeActions = panel.querySelector('#community-chat-actions-close');
    const replyDraft = panel.querySelector('#community-chat-reply-draft');
    const replyPreview = panel.querySelector('#community-chat-reply-preview');
    const cancelReply = panel.querySelector('#community-chat-reply-cancel');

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
    let actionMessageId = null;
    let replyTarget = null;
    const reacting = new Set();

    function translate(english, bangla) {
        return document.documentElement.lang.startsWith('bn') ? bangla : english;
    }

    function setReadStatus(text) {
        status.textContent = actionError || text;
        status.hidden = !status.textContent;
    }

    function findMessage(id) {
        return messages.find(message => message.id === id);
    }

    function formatRole(role) {
        if (role === 'admin') return translate('Admin', 'অ্যাডমিন');
        if (role === 'member') return translate('User', 'ইউজার');
        return translate('Anonymous', 'বেনামী');
    }

    function quote(message) {
        const block = document.createElement('blockquote');
        block.className = 'community-chat-quote';
        const text = document.createElement('span');
        if (typeof message.text === 'string') {
            const name = document.createElement('strong');
            name.textContent = message.name || formatRole(message.role);
            block.append(name);
            text.textContent = message.text.replace(/\s+/g, ' ').trim();
        } else {
            text.textContent = translate('Original message unavailable.', 'মূল মেসেজটি আর নেই।');
        }
        block.append(text);
        return block;
    }

    function renderReplyDraft() {
        const nearBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 70;
        replyDraft.hidden = !replyTarget;
        replyPreview.replaceChildren();
        if (replyTarget) replyPreview.append(quote(replyTarget));
        if (!cursor && nearBottom) feed.scrollTop = feed.scrollHeight;
    }

    function syncActions() {
        const target = findMessage(actionMessageId);
        actionMessageId = target?.id ?? null;
        actions.hidden = !target;
        for (const trigger of feed.querySelectorAll('[data-message-menu]')) {
            const card = trigger.closest('[data-message-id]');
            const open = card.dataset.messageId === actionMessageId;
            trigger.setAttribute('aria-expanded', String(open));
        }
        if (!target) return;
        for (const button of emojis.children) {
            button.setAttribute('aria-pressed', String(target.viewerReaction === button.dataset.emoji));
            button.disabled = reacting.has(target.id);
        }
    }

    function showActions(id) {
        const nearBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 70;
        actionMessageId = id;
        syncActions();
        if (!cursor && nearBottom) feed.scrollTop = feed.scrollHeight;
    }

    function dismissActions() {
        const trigger = feed.querySelector('[data-message-menu][aria-expanded="true"]');
        showActions(null);
        trigger?.focus({ preventScroll: true });
    }

    function startReply(id) {
        const target = findMessage(id);
        if (!target) return;
        showActions(null);
        replyTarget = target;
        renderReplyDraft();
        input.focus({ preventScroll: true });
    }

    function renderReactions(message) {
        const group = document.createElement('div');
        group.className = 'community-chat-reactions';
        let total = 0;
        for (const [emoji, en, bn] of REACTIONS) {
            const count = message.reactions?.[emoji];
            if (!count) continue;
            total += count;
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'community-chat-reaction';
            button.dataset.reaction = emoji;
            button.textContent = emoji;
            button.setAttribute('aria-label', `${translate(en, bn)} · ${count}`);
            button.setAttribute('aria-pressed', String(message.viewerReaction === emoji));
            group.append(button);
        }
        if (total > 1) {
            const count = document.createElement('span');
            count.className = 'community-chat-reactions__total';
            count.textContent = total;
            count.setAttribute('aria-hidden', 'true');
            group.append(count);
        }
        return total ? group : null;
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
        const focusedMenu = document.activeElement?.closest('[data-message-menu]')?.closest('[data-message-id]');
        const dateFormat = new Intl.DateTimeFormat(locale, {
            day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Dhaka'
        });
        const entries = messages.map(message => {
            const entry = document.createElement('div');
            entry.className = 'community-chat-entry';
            entry.dataset.messageId = message.id;
            const card = document.createElement('article');
            card.className = 'chatbot-message community-chat-message';
            if (Number.isInteger(message.color)) card.dataset.color = message.color;
            if (message.own === true) card.dataset.own = 'true';
            const heading = document.createElement('div');
            heading.className = 'community-chat-message__head';
            const hasRoleBadge = message.role === 'admin' || message.role === 'member';
            if (message.name || !hasRoleBadge) {
                const author = document.createElement('strong');
                author.textContent = message.name || formatRole(message.role);
                author.dataset.role = message.role;
                heading.append(author);
            }
            if (hasRoleBadge) {
                const badge = document.createElement('span');
                badge.className = 'community-chat-message__role';
                badge.dataset.role = message.role;
                badge.textContent = formatRole(message.role);
                heading.append(badge);
            }
            if (message.role === 'admin') {
                // With no public name the role label is the first element instead.
                heading.firstElementChild.insertAdjacentHTML('beforeend', adminVerificationBadge());
            }
            const menu = document.createElement('button');
            menu.type = 'button';
            menu.className = 'community-chat-icon community-chat-message__menu';
            menu.dataset.messageMenu = '';
            menu.textContent = '⋯';
            menu.setAttribute('aria-label', translate('React or reply', 'রিঅ্যাক্ট করুন বা উত্তর দিন'));
            menu.setAttribute('aria-controls', actions.id);
            heading.append(menu);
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
            card.append(heading);
            if (message.reply) card.append(quote(message.reply));
            card.append(text, time);
            entry.append(card);
            const reactions = renderReactions(message);
            if (reactions) entry.append(reactions);
            return entry;
        });
        if (!entries.length) {
            const empty = document.createElement('p');
            empty.className = 'community-chat-empty';
            empty.textContent = translate('No messages yet.', 'এখনও কোনো মেসেজ নেই।');
            entries.push(empty);
        }
        feed.replaceChildren(...entries);
        syncActions();
        if (focusedMenu) {
            feed.querySelector(`[data-message-id="${focusedMenu.dataset.messageId}"] [data-message-menu]`)?.focus({ preventScroll: true });
        }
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
            showActions(null);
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
            cancelGesture();
            showActions(null);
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
        actions.setAttribute('aria-label', translate('Message actions', 'মেসেজের অপশন'));
        emojis.setAttribute('aria-label', translate('Reactions', 'রিঅ্যাকশন'));
        replyAction.textContent = translate('Reply', 'উত্তর দিন');
        closeActions.setAttribute('aria-label', translate('Close message actions', 'মেসেজের অপশন বন্ধ করুন'));
        cancelReply.setAttribute('aria-label', translate('Cancel reply', 'উত্তর বাতিল করুন'));
        emojis.replaceChildren(...REACTIONS.map(([emoji, en, bn]) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'community-chat-emoji';
            button.dataset.emoji = emoji;
            button.textContent = emoji;
            button.setAttribute('aria-label', translate(en, bn));
            return button;
        }));
        syncActions();
        renderReplyDraft();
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
        const replyTo = replyTarget?.id;
        try {
            await requestChat('', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...await identityHeaders() },
                body: JSON.stringify({ text, replyTo }),
                signal: AbortSignal.timeout?.(12000)
            });
            input.value = '';
            if (replyTarget?.id === replyTo) {
                replyTarget = null;
                renderReplyDraft();
            }
            feed.scrollTop = feed.scrollHeight;
            reload(null);
        } catch (error) {
            if (error.status === 404 && replyTo && replyTarget?.id === replyTo) {
                replyTarget = null;
                renderReplyDraft();
            }
            actionError = error.message;
            setReadStatus('');
        } finally {
            input.readOnly = false;
            send.disabled = false;
        }
    });

    async function react(id, emoji) {
        const message = findMessage(id);
        if (!message || reacting.has(id)) return;
        const next = message.viewerReaction === emoji ? null : emoji;
        const viewer = state.currentUser;
        reacting.add(id);
        if (!actions.hidden) dismissActions();
        actionError = '';
        setReadStatus('');
        try {
            const result = await requestChat(`/${encodeURIComponent(id)}/reaction`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', ...await identityHeaders() },
                body: JSON.stringify({ emoji: next }),
                signal: AbortSignal.timeout?.(12000)
            });
            const current = findMessage(id);
            if (current && state.currentUser === viewer) {
                current.reactions = result.reactions;
                current.viewerReaction = result.viewerReaction;
            }
            render();
            reload(cursor);
        } catch (error) {
            actionError = error.message;
            setReadStatus('');
        } finally {
            reacting.delete(id);
            syncActions();
        }
    }

    const cancelGesture = bindMessageGestures(feed, startReply, showActions);
    replyAction.addEventListener('click', () => startReply(actionMessageId));
    closeActions.addEventListener('click', dismissActions);
    cancelReply.addEventListener('click', () => {
        replyTarget = null;
        renderReplyDraft();
        input.focus({ preventScroll: true });
    });
    emojis.addEventListener('click', event => {
        const emoji = event.target.closest('[data-emoji]')?.dataset.emoji;
        if (emoji) react(actionMessageId, emoji);
    });
    panel.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || actions.hidden) return;
        event.preventDefault();
        event.stopPropagation();
        dismissActions();
    });

    feed.addEventListener('click', async event => {
        const card = event.target.closest('[data-message-id]');
        if (!card) return;
        if (event.target.closest('[data-message-menu]')) {
            showActions(actionMessageId === card.dataset.messageId ? null : card.dataset.messageId);
            if (event.detail === 0 && !actions.hidden) replyAction.focus();
            return;
        }
        const emoji = event.target.closest('[data-reaction]')?.dataset.reaction;
        if (emoji) {
            react(card.dataset.messageId, emoji);
            return;
        }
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
