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

let certCanvas = null;
let donorName = '';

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

        try {
            const { generateCertificate, downloadCertificate, shareCertificate } = await import('../modules/certificate.js?v=11');
            const donorData = { ...data, email: user.email, uid: user.uid };
            donorName = donorData.fullName || 'Donor';

            certCanvas = await generateCertificate(donorData);
            const imgUrl = certCanvas.toDataURL('image/png');

            document.getElementById('cert-content')?.classList.remove('hidden');
            const previewImg = document.getElementById('cert-preview-img');
            if (previewImg) { previewImg.src = imgUrl; previewImg.width = certCanvas.width; previewImg.height = certCanvas.height; }

            document.getElementById('cert-download-btn')?.addEventListener('click', () => {
                if (certCanvas) downloadCertificate(certCanvas, donorName);
            });
            document.getElementById('cert-share-btn')?.addEventListener('click', () => {
                if (certCanvas) shareCertificate(certCanvas, donorName);
            });
        } catch (err) {
            console.error('Certificate error:', err);
            const content = document.getElementById('cert-content');
            const message = document.createElement('p');
            message.className = 'text-center text-red-600 font-semibold py-8';
            message.textContent = err.message || 'Failed to generate certificate. Please try again.';
            content.replaceChildren(message);
            document.getElementById('cert-content')?.classList.remove('hidden');
        }
    }, { onlyOnce: true });
});
