import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getDatabase, ref, get } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { firebaseConfig } from '../../core/firebase-config.js';
import { initVisitorTracker } from '../community/visitor-tracker.js?v=3';
import { finishPreloader } from '../../shared/layout/preloader.js?v=14';

export function initDonorDocumentPage(contentId, render) {
    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);
    const database = getDatabase(app);
    initVisitorTracker(database);

    const access = document.getElementById('not-logged-in');
    const template = document.getElementById(contentId);
    let current = template;

    onAuthStateChanged(auth, async user => {
        // Discard the previous account's preview, photo and download handlers.
        const content = template.cloneNode(true);
        current.replaceWith(content);
        current = content;
        access.classList.toggle('hidden', Boolean(user));
        if (!user) {
            finishPreloader();
            return;
        }

        const isCurrent = () => current === content && auth.currentUser?.uid === user.uid;
        let profile;
        try {
            const snapshot = await get(ref(database, `donors/${user.uid}`));
            if (!isCurrent()) return;
            profile = snapshot.val();
            if (!profile) throw new Error('Missing donor profile');
            await render({ ...profile, email: user.email, uid: user.uid }, content);
        } catch (error) {
            if (!isCurrent()) return;
            const message = document.createElement('p');
            message.className = 'text-center text-red-600 font-semibold py-8';
            message.setAttribute('role', 'alert');
            message.textContent = profile && error.message
                ? error.message : 'Could not load your donor profile. Please refresh to try again.';
            content.replaceChildren(message);
        }
        if (!isCurrent()) return;
        content.classList.remove('hidden');
        finishPreloader();
    });
}
