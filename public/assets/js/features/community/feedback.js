const FEEDBACK_DIALOG = `
<dialog id="feedback-modal" class="rounded-lg bg-white p-6 shadow-xl"
    aria-labelledby="feedback-title" aria-describedby="feedback-description">
    <div class="flex items-start justify-between mb-3">
        <div>
            <h3 id="feedback-title" class="text-lg font-bold text-red-700" data-i18n="feedbackTitle">Share Your Feedback</h3>
            <p id="feedback-description" class="text-sm text-gray-600" data-i18n="feedbackDescription">Let us know how we can improve the BAUET BDC.</p>
        </div>
        <button type="button" id="feedback-close" autofocus class="text-xl text-gray-400 hover:text-gray-600"
            aria-label="Close feedback form">
            <span aria-hidden="true">&times;</span>
        </button>
    </div>
    <form id="feedback-form" class="grid gap-4">
        <div class="field-icon-left">
            <i class="fi fa-solid fa-user"></i>
            <input name="name" id="feedback-name" type="text" autocomplete="name" maxlength="150" placeholder=" "
                class="peer block w-full rounded-lg border-2 border-gray-100 bg-white p-3 text-gray-900 shadow-sm focus:border-red-300 focus:outline-none" />
            <label for="feedback-name"
                class="absolute left-4 top-3 text-gray-400 transition-all peer-placeholder-shown:top-3 peer-placeholder-shown:text-base peer-focus:-top-3.5 peer-focus:text-sm peer-focus:text-red-700 peer-valid:-top-3.5 peer-valid:text-sm peer-valid:text-red-700 pointer-events-none bg-white px-1"
                data-i18n="feedbackName">Name</label>
        </div>
        <div class="field-icon-left">
            <i class="fi fa-solid fa-envelope"></i>
            <input name="email" id="feedback-email" type="email" autocomplete="email" maxlength="254" placeholder=" "
                class="peer block w-full rounded-lg border-2 border-gray-100 bg-white p-3 text-gray-900 shadow-sm focus:border-red-300 focus:outline-none" />
            <label for="feedback-email"
                class="absolute left-4 top-3 text-gray-400 transition-all peer-placeholder-shown:top-3 peer-placeholder-shown:text-base peer-focus:-top-3.5 peer-focus:text-sm peer-focus:text-red-700 peer-valid:-top-3.5 peer-valid:text-sm peer-valid:text-red-700 pointer-events-none bg-white px-1"
                data-i18n="feedbackEmail">Email (optional)</label>
        </div>
        <div class="field-icon-left">
            <i class="fi fa-solid fa-comment"></i>
            <textarea name="message" id="feedback-message" placeholder=" " required minlength="10" maxlength="5000" rows="4"
                class="peer block w-full rounded-lg border-2 border-gray-100 bg-white p-3 text-gray-900 shadow-sm focus:border-red-300 focus:outline-none"></textarea>
            <label for="feedback-message"
                class="absolute left-4 top-3 text-gray-400 transition-all peer-placeholder-shown:top-3 peer-placeholder-shown:text-base peer-focus:-top-3 peer-focus:text-sm peer-focus:text-red-700 peer-valid:-top-3 peer-valid:text-sm peer-valid:text-red-700 pointer-events-none bg-white px-1"
                data-i18n="feedbackMessage">Your feedback</label>
        </div>
        <div class="flex justify-end gap-3">
            <button type="button" id="feedback-cancel"
                class="px-4 py-2 rounded-lg border border-gray-200" data-i18n="modalCancel">Cancel</button>
            <button type="submit"
                class="px-5 py-2 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700 flex items-center gap-2">
                <i class="fa-solid fa-paper-plane" aria-hidden="true"></i>
                <span data-i18n="feedbackSend">Send</span>
            </button>
        </div>
    </form>
    <p id="feedback-status" class="text-sm" role="status"></p>
</dialog>`;

async function submitFeedback(payload) {
    const [{ initializeApp }, { getAuth }, { getDatabase, ref, push }, { firebaseConfig }] = await Promise.all([
        import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js'),
        import('https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js'),
        import('../../core/firebase-config.js')
    ]);
    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);
    await auth.authStateReady();
    await push(ref(getDatabase(app), 'feedback'), {
        ...payload,
        submittedAt: new Date().toISOString(),
        userId: auth.currentUser?.uid || null
    });
}

export function initFeedback(button) {
    document.body.insertAdjacentHTML('beforeend', FEEDBACK_DIALOG);
    const dialog = document.getElementById('feedback-modal');
    const form = document.getElementById('feedback-form');
    const messageInput = document.getElementById('feedback-message');
    const status = document.getElementById('feedback-status');
    const submitButton = form.querySelector('button[type="submit"]');

    function showStatus(message, isError = false) {
        status.classList.toggle('text-red-700', isError);
        status.textContent = message;
    }

    button.addEventListener('click', () => {
        if (dialog.open) return;
        if (!submitButton.disabled) {
            form.reset();
            showStatus('');
        }
        dialog.showModal();
    });

    document.getElementById('feedback-close').addEventListener('click', () => dialog.close());
    document.getElementById('feedback-cancel').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (event) => {
        if (event.target !== dialog) return;
        const { left, top, right, bottom } = dialog.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
            dialog.close();
        }
    });

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (submitButton.disabled) return;

        const data = new FormData(form);
        const message = data.get('message').trim();
        if (message.length < 10) {
            showStatus('Please share at least 10 characters so we can act on your feedback.', true);
            messageInput.focus();
            return;
        }

        if (!navigator.onLine) {
            showStatus('You’re offline. Reconnect to send your feedback.', true);
            return;
        }

        submitButton.disabled = true;
        showStatus('Sending feedback…');
        try {
            await submitFeedback({
                name: data.get('name').trim() || 'Anonymous',
                email: data.get('email').trim(),
                message
            });
            form.reset();
            showStatus('Thank you for your feedback! We appreciate your time.');
        } catch (error) {
            console.error('Failed to submit feedback:', error);
            showStatus('Could not send your feedback. Please try again.', true);
        } finally {
            submitButton.disabled = false;
        }
    });
}
