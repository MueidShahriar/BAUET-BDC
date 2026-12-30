import state from '../../core/state.js';
import { escapeHtml, normalizeQuestionForKB } from './helpers.js';
import { buildKBContext, searchKnowledgeBase, getGenericBloodDonationFallback } from './knowledge-base.js';

const CHAT_API_URL = '/api/chat';
const CHATBOT_STORAGE_PREFIX = 'bdc-chatbot';

let conversationHistory = [];
const MAX_HISTORY = 10;
let userMemory = { facts: [], preferences: {} };
let activeChatMemoryKey = '';

function getChatStorageKey() {
    const uid = state.currentUser?.uid || 'guest';
    return `${CHATBOT_STORAGE_PREFIX}:${uid}`;
}

function getUserFirstName() {
    const fullName = state.currentUserProfile?.fullName || state.currentUserProfile?.name || '';
    return fullName.trim().split(/\s+/).filter(Boolean)[0] || '';
}

function loadPersistedChatState() {
    const storageKey = getChatStorageKey();
    if (storageKey === activeChatMemoryKey) return;
    activeChatMemoryKey = storageKey;

    try {
        const raw = localStorage.getItem(storageKey);
        if (!raw) {
            conversationHistory = [];
            userMemory = { facts: [], preferences: {} };
            return;
        }
        const parsed = JSON.parse(raw);
        conversationHistory = Array.isArray(parsed?.history) ? parsed.history.slice(-MAX_HISTORY) : [];
        userMemory = {
            facts: Array.isArray(parsed?.memory?.facts) ? parsed.memory.facts.slice(-12) : [],
            preferences: parsed?.memory?.preferences && typeof parsed.memory.preferences === 'object'
                ? parsed.memory.preferences
                : {}
        };
    } catch (_) {
        conversationHistory = [];
        userMemory = { facts: [], preferences: {} };
    }
}

function persistChatState() {
    try {
        localStorage.setItem(getChatStorageKey(), JSON.stringify({
            history: conversationHistory.slice(-MAX_HISTORY),
            memory: {
                facts: userMemory.facts.slice(-12),
                preferences: userMemory.preferences || {}
            }
        }));
    } catch (_) {}
}

function rememberUserFact(fact) {
    if (!fact) return;
    loadPersistedChatState();
    const cleanFact = fact.trim();
    if (!cleanFact) return;
    userMemory.facts = [cleanFact, ...userMemory.facts.filter((item) => item !== cleanFact)].slice(0, 12);
    persistChatState();
}

function rememberFromQuestion(question) {
    const q = question.trim();
    const lower = q.toLowerCase();

    const directNameMatch = q.match(/\b(?:my name is|i am|i'm|call me)\s+([a-z][a-z .'-]{1,40})/i);
    if (directNameMatch?.[1]) {
        const rawName = directNameMatch[1].trim().replace(/[.,!?]+$/, '');
        userMemory.preferences.name = rawName;
        rememberUserFact(`The user's preferred name is ${rawName}.`);
    }

    const locationMatch = q.match(/\b(?:i live in|i am from|from)\s+([a-z][a-z ,'-]{1,50})/i);
    if (locationMatch?.[1] && lower.includes('i')) {
        rememberUserFact(`The user said they are from ${locationMatch[1].trim().replace(/[.,!?]+$/, '')}.`);
    }

    const bloodGroupMatch = q.match(/\b(?:my blood group is|i am|i'm)\s*(a\+|a-|b\+|b-|ab\+|ab-|o\+|o-)\b/i);
    if (bloodGroupMatch?.[1]) {
        rememberUserFact(`The user's blood group is ${bloodGroupMatch[1].toUpperCase()}.`);
    }
}

function buildUserContext() {
    loadPersistedChatState();

    const profile = state.currentUserProfile || null;
    const privateName = getUserFirstName() || userMemory.preferences?.name || '';
    const lines = [];

    if (state.currentUser?.uid) {
        lines.push('This is a private 1:1 chat for the current logged-in user. Do not present it as public chat.');
    }
    if (privateName) {
        lines.push(`The user's first name is ${privateName}. You may address them by first name occasionally, but not in every reply.`);
    }
    if (profile?.bloodGroup) lines.push(`Profile blood group: ${profile.bloodGroup}.`);
    if (profile?.location) lines.push(`Profile location: ${profile.location}.`);
    if (profile?.department) lines.push(`Profile department: ${profile.department}.`);
    if (profile?.batch) lines.push(`Profile batch: ${profile.batch}.`);
    if (userMemory.facts.length) {
        lines.push(`Remembered user facts: ${userMemory.facts.slice(0, 8).join(' | ')}`);
    }

    return lines.length ? `\n\n--- USER CONTEXT ---\n${lines.join('\n')}\n--- END USER CONTEXT ---\n` : '';
}

function maybePersonalizeReply(reply) {
    const name = getUserFirstName() || userMemory.preferences?.name || '';
    if (!name || !reply || /<strong>\s*live agent\s*<\/strong>/i.test(reply)) return reply;
    if (reply.toLowerCase().includes(name.toLowerCase())) return reply;
    return `<span style="font-weight:600;color:#111827">${escapeHtml(name)}</span>, ${reply}`;
}

function addToHistory(role, text) {
    loadPersistedChatState();
    conversationHistory.push({ role, parts: [{ text }] });
    if (conversationHistory.length > MAX_HISTORY) {
        conversationHistory = conversationHistory.slice(-MAX_HISTORY);
    }
    persistChatState();
}

async function askGeminiStream(question, lang, onChunk) {
    try {
        const response = await fetch(CHAT_API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout?.(18000),
            body: JSON.stringify({
                message: question,
                lang,
                context: buildKBContext(question),
                userContext: buildUserContext(),
                history: conversationHistory.slice(-MAX_HISTORY)
            })
        });
        if (!response.ok || !response.body) return null;

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let answer = '';
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            answer += decoder.decode(value, { stream: true });
            if (answer.trim()) onChunk(answer);
        }
        return (answer + decoder.decode()).trim() || null;
    } catch {
        return null;
    }
}

function getAIFallbackMessage(lang) {
    if (lang === 'bangla') {
        return 'AI উত্তর সেবার সাথে এই মুহূর্তে সংযোগ করা যাচ্ছে না, তাই আপনার প্রশ্নটির নির্ভরযোগ্য উত্তর দিতে পারছি না। অনুগ্রহ করে কিছুক্ষণ পরে আবার চেষ্টা করুন।';
    }
    if (lang === 'banglish') {
        return 'Ekhon AI answer service-e connect kora jacche na, tai apnar question-er reliable answer dite parchi na. Doya kore kichukhon pore abar try korun.';
    }
    return 'The AI answer service is temporarily unavailable, so I cannot give a reliable answer to this question right now. Please try again shortly.';
}

function getConversationalFallback(question, lang) {
    const q = normalizeQuestionForKB(question);
    const isWellbeingQuestion = /\b(how are you|how r u|kmn aso|kemon acho|kemon asen|kemon achen)\b/.test(q);
    const isAboutAssistantQuestion = /\b(ki koro|ki korte paro|what do you do|what can you do|who are you|tumi ke|apni ke)\b/.test(q)
        || q.includes('কি করো') || q.includes('কি করতে পারো') || q.includes('আপনি কে') || q.includes('তুমি কে');

    if (isWellbeingQuestion) {
        if (lang === 'bangla') return 'আমি ভালো আছি, ধন্যবাদ! আপনি কেমন আছেন? রক্তদান, ওয়েবসাইট বা অন্য যেকোনো সাধারণ প্রশ্নে বলুন—সাধ্যমতো সাহায্য করব।';
        if (lang === 'banglish') return 'Ami bhalo achi, dhonnobad! Apni kmn asen? Blood donation, website, ba onno general question-e bolun—ami help korar chesta korbo.';
        return 'I am doing well, thank you. How are you? I can help with blood donation, the website, and many general questions.';
    }

    if (isAboutAssistantQuestion) {
        if (lang === 'bangla') return 'আমি BAUET BDC-এর সহকারী। রক্তদান, ডোনার খোঁজা ও ওয়েবসাইটের পাশাপাশি বিজ্ঞান, পড়াশোনা, লেখা, অনুবাদ, গণিত ও প্রযুক্তিসহ অনেক সাধারণ বিষয়ে সাহায্য করতে পারি। নিশ্চিত না হলে তা স্পষ্ট করে বলব।';
        if (lang === 'banglish') return 'Ami BAUET BDC-er assistant. Blood donation, donor search, website-er pasapashi science, study, writing, translation, math, technology shoho onek general topic-e help korte pari. Nischit na hole seta bole debo.';
        return 'I am the BAUET BDC assistant. I can help with blood donation, donor search, the website, and many general topics such as science, study, writing, translation, math, and technology. I will say when I am unsure.';
    }

    return getAIFallbackMessage(lang);
}

function getLocalFallback(question, lang) {
    const answer = searchKnowledgeBase(question, lang)
        || getGenericBloodDonationFallback(question, lang)
        || getConversationalFallback(question, lang);
    return maybePersonalizeReply(answer);
}

export { loadPersistedChatState, activeChatMemoryKey, rememberFromQuestion, askGeminiStream, getLocalFallback, getChatStorageKey, addToHistory, getAIFallbackMessage };
