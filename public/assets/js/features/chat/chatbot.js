import { loadPersistedChatState, activeChatMemoryKey, rememberFromQuestion, askGeminiStream, getLocalFallback, getChatStorageKey, addToHistory, getAIFallbackMessage } from './conversation.js';
import { getRequestHref, inLanguage, isBangla, detectLang, formatPlainTextForHtml, getReplyPreview, stripHtml } from './helpers.js';
import { initCommunityChat } from './community-chat.js?v=8';
import { getBloodGroupSlot, classifyChatIntent, hasRequestId, BLOOD_GROUPS } from './chat-intents.js?v=2';
import { createReplyTyper } from './reply-typer.js';
import { formatRequestAction, getDonorReply, formatDonorGroupPrompt } from './donors.js';
import { mentionsCommitteeMemberName, getCommitteeReply } from './committee.js';
import { isDeveloperQuestion, getDeveloperAnswer, getDonationPreparationAnswer } from './knowledge-base.js';

export function initChatbot({ adminWorkspace = false } = {}) {
    const path = window.location.pathname;
    const isAdminRoute = /\/(?:pages\/)?admin(?:-(?:events|recent|members|search|feedback|committee))?\.html$/i.test(path);
    if ((isAdminRoute && !adminWorkspace) || document.getElementById('chatbot-window')) return;

    loadPersistedChatState();

    const fab = document.createElement('div');
    fab.id = 'chatbot-fab';
    fab.innerHTML = `<button id="chatbot-toggle" aria-label="Blood Donation Assistant" aria-controls="chatbot-window" aria-expanded="false" title="Blood Donation Assistant" style="width:72px;height:72px;border-radius:0;background:transparent;color:#fff;border:none;cursor:pointer;box-shadow:none;display:flex;align-items:center;justify-content:center;transition:all 0.3s;position:relative">
        <span class="chatbot-robot" aria-hidden="true"><span class="chatbot-robot__antenna"></span><span class="chatbot-robot__ear chatbot-robot__ear--left"></span><span class="chatbot-robot__face"><span class="chatbot-robot__eyes"><span></span><span></span></span><span class="chatbot-robot__mouth"></span></span><span class="chatbot-robot__ear chatbot-robot__ear--right"></span></span>
    </button>`;


    const chatWindow = document.createElement('div');
    chatWindow.id = 'chatbot-window';
    chatWindow.setAttribute('role', 'dialog');
    chatWindow.setAttribute('aria-label', 'Blood Donation Assistant');
    chatWindow.style.display = 'none';
    chatWindow.innerHTML = `
        <div class="chatbot-banner">
            <div class="chatbot-header-robot" aria-hidden="true">
                <span class="chatbot-robot chatbot-robot--small"><span class="chatbot-robot__antenna"></span><span class="chatbot-robot__ear chatbot-robot__ear--left"></span><span class="chatbot-robot__face"><span class="chatbot-robot__eyes"><span></span><span></span></span><span class="chatbot-robot__mouth"></span></span><span class="chatbot-robot__ear chatbot-robot__ear--right"></span></span>
            </div>
            <div class="chatbot-title">Blood Donation Assistant</div>
            <button id="chatbot-close" type="button" aria-label="Close chat">
                <span aria-hidden="true">×</span>
            </button>
        </div>
        <div class="chatbot-mode-switch" role="group" aria-label="Chat mode">
            <button type="button" id="chatbot-agent-mode" aria-controls="chatbot-agent-panel" aria-pressed="true">AI Assistant</button>
            <button type="button" id="chatbot-public-mode" aria-controls="chatbot-public-panel" aria-pressed="false">Public Chat</button>
        </div>
        <div id="chatbot-agent-panel" class="chatbot-mode-panel">
            <div class="chatbot-toolbar chatbot-shortcuts" role="group" aria-label="Quick actions">
                <button id="chatbot-find-donors" type="button" class="chatbot-chip">Find donors</button>
                <a id="chatbot-request-blood" class="chatbot-chip" href="${getRequestHref()}">Request blood</a>
                <a id="chatbot-track-request" class="chatbot-chip" href="${getRequestHref()}#track-request">Track request</a>
            </div>
            <div id="chatbot-messages" class="chatbot-feed" role="log" aria-label="Chat messages" tabindex="0">
                <div class="chatbot-message">
                    <div id="chatbot-greeting" class="chatbot-message-body">How can I help you today?</div>
                </div>
            </div>
            <div class="chatbot-composer">
                <form id="chatbot-form">
                    <input id="chatbot-input" class="chatbot-input" type="text" placeholder="Write a message…" aria-label="Your message" maxlength="1500" autocomplete="off">
                    <button type="submit" aria-label="Send message">
                        <i class="fa-solid fa-paper-plane" aria-hidden="true"></i>
                    </button>
                </form>
            </div>
        </div>
        <div id="chatbot-public-panel" class="chatbot-mode-panel" hidden>
            <div class="chatbot-toolbar community-chat-bar">
                <p id="community-chat-notice"></p>
                <div class="community-chat-history">
                    <button type="button" id="community-chat-older" class="chatbot-chip" hidden></button>
                    <button type="button" id="community-chat-latest" class="chatbot-chip" hidden></button>
                </div>
            </div>
            <div id="community-chat-feed" class="chatbot-feed" role="log" aria-label="Public chat messages" tabindex="0"></div>
            <p id="community-chat-status" role="status" hidden></p>
            <div class="chatbot-composer">
                <div id="community-chat-actions" class="community-chat-actions" role="group" aria-label="Message actions" hidden>
                    <div class="community-chat-actions__row">
                        <button id="community-chat-reply-action" class="chatbot-chip" type="button">Reply</button>
                        <button id="community-chat-actions-close" class="community-chat-icon" type="button" aria-label="Close message actions">×</button>
                    </div>
                    <div id="community-chat-emojis" class="community-chat-emojis" role="group" aria-label="Reactions"></div>
                </div>
                <div id="community-chat-reply-draft" class="community-chat-reply-draft" hidden>
                    <div id="community-chat-reply-preview"></div>
                    <button id="community-chat-reply-cancel" class="community-chat-icon" type="button" aria-label="Cancel reply">×</button>
                </div>
                <form id="community-chat-form">
                    <textarea id="community-chat-input" class="chatbot-input" rows="1" maxlength="1500" required aria-label="Your public message"></textarea>
                    <button type="submit" aria-label="Send public message">
                        <i class="fa-solid fa-paper-plane" aria-hidden="true"></i>
                    </button>
                </form>
            </div>
        </div>
    `;

    document.body.appendChild(fab);
    document.body.appendChild(chatWindow);

    const toggleBtn = document.getElementById('chatbot-toggle');
    const closeBtn = document.getElementById('chatbot-close');
    const chatForm = document.getElementById('chatbot-form');
    const chatInput = document.getElementById('chatbot-input');
    const sendButton = chatWindow.querySelector('#chatbot-form button[type="submit"]');
    const messagesDiv = document.getElementById('chatbot-messages');
    const mobileChat = window.matchMedia('(max-width: 640px)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const agentButton = document.getElementById('chatbot-agent-mode');
    const publicButton = document.getElementById('chatbot-public-mode');
    const agentPanel = document.getElementById('chatbot-agent-panel');
    const publicPanel = document.getElementById('chatbot-public-panel');
    const communityChat = initCommunityChat(publicPanel);

    function scrollToBottom() {
        messagesDiv.scrollTop = messagesDiv.scrollHeight;
    }

    let isOpen = false;
    let publicMode;
    function setChatMode(usePublicMode) {
        publicMode = usePublicMode;
        agentPanel.hidden = publicMode;
        publicPanel.hidden = !publicMode;
        agentButton.setAttribute('aria-pressed', String(!publicMode));
        publicButton.setAttribute('aria-pressed', String(publicMode));
        communityChat.setActive(isOpen && publicMode);
    }
    setChatMode(adminWorkspace);
    agentButton.addEventListener('click', () => setChatMode(false));
    publicButton.addEventListener('click', () => setChatMode(true));

    function setChatOpen(open) {
        isOpen = open;
        chatWindow.style.display = isOpen ? 'flex' : 'none';
        toggleBtn?.setAttribute('aria-expanded', String(isOpen));
        communityChat.setActive(isOpen && publicMode);
        if (isOpen) {
            // The mobile keyboard should only open when the user taps the input.
            const input = publicMode ? communityChat.input : chatInput;
            (mobileChat.matches ? closeBtn : input).focus({ preventScroll: true });
            scrollToBottom();
        }
    }
    function toggleChat() {
        setChatOpen(!isOpen);
    }
    toggleBtn?.addEventListener('click', toggleChat);
    const closeChat = () => {
        setChatOpen(false);
        toggleBtn.focus({ preventScroll: true });
    };
    closeBtn.addEventListener('click', closeChat);
    chatWindow.addEventListener('keydown', (event) => {
        if (isOpen && event.key === 'Escape') {
            event.preventDefault();
            closeChat();
        }
    });
    document.addEventListener('pointerdown', (event) => {
        const target = event.target;
        if (isOpen && target instanceof Node && !chatWindow.contains(target) && !fab.contains(target)) {
            setChatOpen(false);
        }
    });

    function addMessage(text, isUser) {
        const message = document.createElement('div');
        message.className = 'chatbot-message';
        const body = document.createElement('div');
        body.className = 'chatbot-message-body';
        if (isUser) {
            message.dataset.own = 'true';
            body.textContent = text;
        } else {
            body.innerHTML = text;
        }
        message.append(body);
        messagesDiv.append(message);
        scrollToBottom();
        return body;
    }

    const findButton = document.getElementById('chatbot-find-donors');
    const requestLink = document.getElementById('chatbot-request-blood');
    const trackLink = document.getElementById('chatbot-track-request');
    const greeting = document.getElementById('chatbot-greeting');
    const shortcuts = findButton.parentElement;
    function pageLanguage() {
        return document.documentElement.lang.startsWith('bn') ? 'bangla' : 'english';
    }

    function localizeChat() {
        const lang = pageLanguage();
        agentButton.textContent = inLanguage(lang, 'AI Assistant', 'এআই সহকারী');
        publicButton.textContent = inLanguage(lang, 'Public Chat', 'পাবলিক চ্যাট');
        agentButton.parentElement.setAttribute('aria-label', inLanguage(lang, 'Chat mode', 'চ্যাট মোড'));
        findButton.textContent = inLanguage(lang, 'Find donors', 'দাতা খুঁজুন');
        requestLink.textContent = inLanguage(lang, 'Request blood', 'রক্তের আবেদন');
        trackLink.textContent = inLanguage(lang, 'Track request', 'আবেদন ট্র্যাক করুন');
        greeting.textContent = inLanguage(lang, 'How can I help you today?', 'আজ আপনাকে কীভাবে সাহায্য করতে পারি?');
        shortcuts.setAttribute('aria-label', inLanguage(lang, 'Quick actions', 'দ্রুত ব্যবস্থা'));
        messagesDiv.setAttribute('aria-label', inLanguage(lang, 'Chat messages', 'চ্যাট বার্তা'));
        chatInput.placeholder = inLanguage(lang, 'Write a message…', 'বার্তা লিখুন…');
        chatInput.setAttribute('aria-label', inLanguage(lang, 'Your message', 'আপনার বার্তা'));
        sendButton.setAttribute('aria-label', inLanguage(lang, 'Send message', 'বার্তা পাঠান'));
        closeBtn.setAttribute('aria-label', inLanguage(lang, 'Close chat', 'চ্যাট বন্ধ করুন'));
    }
    localizeChat();
    window.addEventListener('languageChanged', localizeChat);

    let pendingDonorLanguage = null;
    let busy = false;

    async function submitQuestion(question) {
        if (!question || busy) return;
        loadPersistedChatState();
        const storageKey = activeChatMemoryKey;
        const slot = getBloodGroupSlot(question);
        const intent = classifyChatIntent(question, slot, Boolean(pendingDonorLanguage));
        const lang = slot && !slot.withoutGroup
            ? (pendingDonorLanguage || (isBangla(question) ? 'bangla' : pageLanguage()))
            : detectLang(question);
        pendingDonorLanguage = intent === 'find' && !slot ? lang : null;

        const visibleQuestion = hasRequestId(question)
            ? inLanguage(lang, 'Track a blood request', 'রক্তের আবেদন ট্র্যাক করুন', 'Blood request track korun')
            : question;
        addMessage(visibleQuestion, true);
        chatInput.value = '';
        busy = true;
        sendButton.disabled = true;
        findButton.disabled = true;
        chatForm.setAttribute('aria-busy', 'true');

        const thinking = inLanguage(lang, 'Thinking', 'ভাবছি', 'Bhabchi');
        const bubble = addMessage(`<span class="chatbot-thinking">${thinking}
            <span class="chatbot-typing-dots" aria-hidden="true"><i></i><i></i><i></i></span>
        </span>`, false);
        const typing = createReplyTyper(bubble, scrollToBottom, () => isOpen && !publicMode && !document.hidden && !reducedMotion.matches);
        try {
            let reply;
            let answer;
            if (intent === 'request' || intent === 'track') {
                reply = formatRequestAction(intent, slot?.group, lang);
            } else if (intent === 'find') {
                reply = slot ? await getDonorReply(slot.group, question, lang, adminWorkspace) : formatDonorGroupPrompt(lang);
            } else if (intent === 'committee' || mentionsCommitteeMemberName(question)) {
                reply = await getCommitteeReply(question, lang);
            } else {
                rememberFromQuestion(question);
                const localAnswer = isDeveloperQuestion(question) ? getDeveloperAnswer() : getDonationPreparationAnswer(question, lang);
                if (localAnswer) {
                    reply = localAnswer;
                } else {
                    answer = await askGeminiStream(question, lang, typing.update);
                    reply = answer ? formatPlainTextForHtml(answer) : getLocalFallback(question, lang);
                }
            }
            await typing.finish(answer || getReplyPreview(reply), reply);
            // Don't send donor-search or request details back as AI history.
            if ((!intent || intent === 'committee') && getChatStorageKey() === storageKey) {
                addToHistory('user', question);
                addToHistory('model', answer || stripHtml(reply));
            }
        } catch {
            const fallback = getAIFallbackMessage(lang);
            await typing.finish(fallback, fallback);
        } finally {
            busy = false;
            sendButton.disabled = false;
            findButton.disabled = false;
            chatForm.removeAttribute('aria-busy');
        }
    }

    chatForm.addEventListener('submit', event => {
        event.preventDefault();
        submitQuestion(chatInput.value.trim());
    });
    findButton.addEventListener('click', () => submitQuestion(
        findButton.textContent.trim()));
    messagesDiv.addEventListener('click', event => {
        const group = event.target.closest('[data-chat-group]')?.dataset.chatGroup;
        if (group && BLOOD_GROUPS.includes(group)) submitQuestion(group);
    });
    messagesDiv.addEventListener('error', event => {
        const image = event.target;
        if (image instanceof HTMLImageElement && image.classList.contains('chatbot-committee-photo__image')) {
            image.remove();
        }
    }, true);

}
