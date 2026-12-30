import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig } from "../core/firebase-config.js";
import { initVisitorTracker } from "../features/community/visitor-tracker.js?v=3";

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
initVisitorTracker(getDatabase(app));
