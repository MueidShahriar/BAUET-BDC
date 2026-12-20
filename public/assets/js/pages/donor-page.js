// Donor page logic (kept out of the HTML so the Content Security Policy allows it).
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getDatabase, ref, onValue } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig } from "../modules/firebase-config.js";
import { initVisitorTracker } from "../modules/visitor-tracker.js?v=2";
import { finishPreloader as hideLoader } from "../modules/preloader.js?v=13";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const database = getDatabase(app);
initVisitorTracker(database);

onAuthStateChanged(auth, (user) => {
    if (!user) {
        hideLoader();
        document.getElementById('not-logged-in')?.classList.remove('hidden');
        return;
    }

    const userRef = ref(database, `donors/${user.uid}`);
    onValue(userRef, async (snapshot) => {
        const data = snapshot.val() || {};
        hideLoader();
        document.getElementById('donor-card-container')?.classList.remove('hidden');

        try {
            const { showDonorCardModal } = await import('../modules/certificate.js?v=10');
            const donorData = {
                ...data,
                email: user.email,
                uid: user.uid
            };
            const container = document.getElementById('donor-card-container');
            await showDonorCardModal(donorData, container);
        } catch (err) {
            console.error('Donor card error:', err);
            document.getElementById('donor-card-container').innerHTML =
                '<p class="text-center text-red-600 font-semibold py-8">Failed to load donor card. Please try again.</p>';
        }
    }, { onlyOnce: true });
});
