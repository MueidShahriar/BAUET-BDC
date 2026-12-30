import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { firebaseConfig } from './firebase-config.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getDatabase, ref } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const database = getDatabase(app);

const donorsRef        = ref(database, 'donors');
const eventsRef        = ref(database, 'events');
const recentDonationsRef = ref(database, 'recentDonations');
const feedbackRef      = ref(database, 'feedback');

export { database, auth, recentDonationsRef, eventsRef, app, donorsRef, feedbackRef };
