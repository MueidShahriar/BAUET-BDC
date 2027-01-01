<div align="center">

<a href="https://blood-donation-community.vercel.app/">
  <img src=".github/readme/hero.svg" alt="BAUET Blood Donation Club: Donate Blood. Save Lives. Build a Stronger Community." width="100%" />
</a>

<p>
  <a href="https://blood-donation-community.vercel.app/"><img src="https://img.shields.io/badge/Live%20Site-Open%20Website-e11d48?style=for-the-badge&logo=vercel&logoColor=white" alt="Open the live site" /></a>
  <a href="https://blood-donation-community.vercel.app/pages/search.html"><img src="https://img.shields.io/badge/Find%20a%20Donor-Search-8c2144?style=for-the-badge" alt="Find a donor" /></a>
  <a href="https://blood-donation-community.vercel.app/pages/join.html"><img src="https://img.shields.io/badge/Become%20a%20Donor-Join-301622?style=for-the-badge" alt="Become a donor" /></a>
</p>

<p>
  <a href="https://github.com/MueidShahriar/BAUET-BDC/releases/latest"><img src="https://img.shields.io/github/v/release/MueidShahriar/BAUET-BDC?style=flat-square&label=Version&color=2563eb&display_name=tag" alt="Latest version" /></a>
  <img src="https://img.shields.io/badge/License-MIT%20OR%20Apache--2.0-blue?style=flat-square" alt="License: MIT OR Apache-2.0" />
  <img src="https://img.shields.io/badge/Node.js-24.x-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 24" />
  <img src="https://img.shields.io/badge/Firebase-Auth%20%7C%20RTDB%20%7C%20Storage-ffca28?style=flat-square&logo=firebase&logoColor=black" alt="Firebase" />
  <img src="https://img.shields.io/badge/PWA-Installable-6d28d9?style=flat-square&logo=pwa&logoColor=white" alt="Installable PWA" />
</p>

<p>
  <a href="#-features">Features</a> •
  <a href="#-pages">Pages</a> •
  <a href="#-getting-started">Getting started</a> •
  <a href="#-configuration">Configuration</a> •
  <a href="#-deployment">Deployment</a> •
  <a href="#-contributing">Contributing</a>
</p>

</div>

<img src=".github/readme/heartbeat.svg" alt="" width="100%" />

## 🩸 About

**BAUET Blood Donation Club (BAUET BDC)** is a web platform that makes voluntary blood donation easier to coordinate inside the Bangladesh Army University of Engineering & Technology (BAUET) community.

People who need blood can find willing donors by blood group and area, or send a blood request the club can verify and track. Donors keep a profile with their donation history, eligibility, a digital donor card and a certificate. Club admins run members, events, requests and reports from one dashboard.

> **The goal is simple:** help people find a donor faster, and grow a culture of voluntary blood donation.

<div align="center">
  <img src=".github/readme/how-it-works.svg" alt="How it works: Register, Find, Connect, Donate" width="100%" />
</div>

## ✨ Features

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🔎 Find donors</h3>
      <ul>
        <li>Search donors by blood group and location</li>
        <li>Show only donors who are currently eligible</li>
        <li>Contact details to reach the donor directly</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🆘 Blood requests</h3>
      <ul>
        <li>Submit an RBC blood request with a requisition slip</li>
        <li>Track the request status with its request ID</li>
        <li>Verified requests are matched to donors' profiles</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td valign="top">
      <h3>🪪 Donor profiles</h3>
      <ul>
        <li>Register and manage your donor profile</li>
        <li>Eligibility status, availability, contact privacy and donation reminders</li>
        <li>Achievement badges, monthly analytics and donation timeline</li>
        <li>New-browser sign-in notifications</li>
        <li>Download a QR-verifiable digital donor card and certificate</li>
      </ul>
    </td>
    <td valign="top">
      <h3>🏆 Community</h3>
      <ul>
        <li>Live counts, charts and recent donations on the home page</li>
        <li>Leaderboard with Gold, Silver and Bronze donors</li>
        <li>Events, executive committee and donation guide</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td valign="top">
      <h3>🛡️ Admin dashboard</h3>
      <ul>
        <li>Manage members, events, recent donations and feedback</li>
        <li>Review and update blood requests</li>
        <li>Publish the executive committee, download monthly PDF reports</li>
      </ul>
    </td>
    <td valign="top">
      <h3>💬 Chat and AI assistant</h3>
      <ul>
        <li>Optional AI assistant in English, Bangla or Banglish</li>
        <li>Public Chat for guests and members, moderated by admins</li>
        <li>Chat messages expire automatically after seven days</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <h3>📱 Works everywhere</h3>
      Responsive on phone, tablet and desktop · English and Bangla · installable as a PWA with offline support · loading skeletons so pages never jump
    </td>
  </tr>
</table>

## 🧭 Pages

| | Page | What it does |
|:--:|:---|:---|
| 🏠 | [`index.html`](public/index.html) | Home: live counts, recent donations, donor insights and top donors |
| 🔎 | [`search.html`](public/pages/search.html) | Find donors by blood group and area |
| 🆘 | [`request-blood.html`](public/pages/request-blood.html) | Submit and track a blood request |
| ✍️ | [`join.html`](public/pages/join.html) | Register as a donor |
| 📅 | [`events.html`](public/pages/events.html) | Upcoming and past donation events |
| 🏆 | [`leaderboard.html`](public/pages/leaderboard.html) | Donor leaderboard |
| 👥 | [`committee.html`](public/pages/committee.html) | Executive committee |
| 📖 | [`donationGuide.html`](public/pages/donationGuide.html) | Before, during and after donating |
| ℹ️ | [`about.html`](public/pages/about.html) | About the club |
| 🪪 | [`profile.html`](public/pages/profile.html) · [`donor.html`](public/pages/donor.html) · [`certificate.html`](public/pages/certificate.html) | Donor profile, donor card and certificate |
| 🛡️ | [`admin.html`](public/pages/admin.html) and `admin-*.html` | Admin dashboard and its sections |
| 📊 | [`visitor-stats.html`](public/pages/visitor-stats.html) | Live visitor statistics |

## 🧰 Technology

| Area | Technology |
|:---|:---|
| Frontend | HTML, CSS, JavaScript (ES modules), Tailwind CSS |
| Data and sign-in | Firebase Authentication, Realtime Database, Storage, App Check |
| Charts and reports | Chart.js, PDF export |
| Backend | Node.js 24, Express |
| AI assistant | Google Generative AI (Gemini) |
| Hosting | Vercel (site, API and scheduled cleanup) |
| Offline | Web App Manifest, Service Worker |

## 📂 Project structure

```text
BAUET-BDC/
├── public/                         # Everything the browser loads
│   ├── index.html                  # Home page
│   ├── pages/                      # Public, donor and admin pages
│   ├── assets/
│   │   ├── css/                    # Shared, layout, admin, page and feature styles
│   │   └── js/
│   │       ├── core/               # Firebase, state, public data and en/bn translations
│   │       ├── shared/             # Layout, dialogs, image tools and utilities
│   │       ├── features/           # Admin, auth, chat, committee, community, documents,
│   │       │                       # donors, profile, PWA and blood requests
│   │       └── pages/              # Page entry points and startup scripts
│   ├── image/                      # Logos and images
│   ├── manifest.webmanifest        # PWA metadata
│   └── service-worker.js           # Caching and offline support
│
├── backend.js                      # Local entry point and environment loading
├── index.js                        # Vercel entry point (exports the Express app)
├── server/
│   ├── app.js                      # Express middleware and route registration
│   ├── core/                       # Firebase Admin, HTTP setup, errors and health
│   ├── requests/                   # Validation, limits, submission, status and lookup
│   ├── donors/                     # Donor accounts, documents and public directory
│   ├── community/                  # Chat, AI assistant and committee
│   └── admin/, auth/, maintenance/, notifications/
├── tests/                          # API, Firebase rules, browser and accessibility checks
├── design-sources/                 # Original artwork and inactive legacy files
│
├── firebase-rules/                 # Realtime Database and Storage rules
├── styles/tailwind.css             # Tailwind source
├── vercel.json                     # Security headers, caching and cron
└── .env.example                    # Server settings to copy into .env
```

## 🚀 Getting started

**You need:** [Node.js 24](https://nodejs.org/) with npm, and a [Firebase project](https://console.firebase.google.com/). A Gemini API key is only needed for the AI assistant.

```bash
# 1. Get the code
git clone https://github.com/MueidShahriar/BAUET-BDC.git
cd BAUET-BDC

# 2. Install dependencies
npm install

# 3. Add your server settings (see Configuration below)
cp .env.example .env

# 4. Start the server
npm run dev
```

Then open **http://localhost:3000**.

**Firebase setup**

1. Create or select a Firebase project and register a web app.
2. Turn on **Email/Password** sign-in, **Realtime Database** and **Storage**.
3. Put the web app settings in [`public/assets/js/core/firebase-config.js`](public/assets/js/core/firebase-config.js).
4. Deploy the security rules:

   ```bash
   firebase deploy --only database,storage
   ```

> [!TIP]
> Using VS Code Live Preview on port 3000? Run `npm run dev:preview` next to it. It starts the API on `http://127.0.0.1:3010`, so the preview can load donors and donations. Live Preview on its own serves files, not API routes.

## 🔧 Configuration

Server settings live in `.env` (copy it from [`.env.example`](.env.example)). Never commit it.

| Setting | What it's for | Needed? |
|:---|:---|:---|
| `FIREBASE_SERVICE_ACCOUNT` *or* `FIREBASE_PROJECT_ID` + `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY` *or* `GOOGLE_APPLICATION_CREDENTIALS` | Firebase Admin access for the public donor lists, blood requests, committee and chat. Use **one** method. | ✅ Yes |
| `FIREBASE_DATABASE_URL`, `FIREBASE_STORAGE_BUCKET` | Your Firebase database and storage | ✅ Yes |
| `FIREBASE_APP_CHECK_SITE_KEY`, `FIREBASE_APP_CHECK_ENFORCED` | reCAPTCHA v3 App Check | ⭐ Recommended |
| `CRON_SECRET` | Authorizes chat and database cleanup, donor reminders and `POST /api/blood-requests/expire` | For scheduled jobs |
| `GEMINI_API_KEY` | Turns on the AI assistant | Optional |
| `EMAILJS_PRIVATE_KEY` | EmailJS server-side access key (keep as a Secret) | Required for strict server-side access |
| `PORT` | Server port (default `3000`) | Optional |

> [!WARNING]
> The Firebase **web** config is meant for the browser, but your data is only safe if the Security Rules are correct. Server credentials and the Gemini key must never go into frontend code.

<details>
<summary><b>Blood requests, App Check and scheduled jobs</b></summary>

<br>

- The RBC request form uses the same Firebase project, but every submission and status change goes through the Node.js backend. The backend also serves the public donor directory and recent-donation summaries without exposing private fields.
- Find Donors uses `GET /api/public/donors/search` with `bloodGroup`, `district`, `upazila`, `eligibleOnly`, `sort` (`newest`, `donations`, `eligible`), `limit` and `offset`. The API also supports public `phone` and normalized `gender` filters. Responses contain `records`, filtered `total`, `totalDonors`, `offset`, `limit` and `nextOffset`; pages default to 20 records and are capped at 100. Hidden contacts are excluded before filtering. The browser debounces typing and cancels stale requests, and only refreshes the current page.
  - Search shares the directory's 15-second server snapshot and reuses normalized/sorted indexes. It still reads the Firebase collections when that snapshot expires; it does not introduce database-level full-text indexing. Home statistics and authenticated admin lists retain their existing data flows. Deploy frontend and backend together for the new search endpoint.
- On an existing site, deploy the updated website and backend **before** the new rules, so Search and Home can switch to the public APIs.
- For App Check, register your deployed domain with reCAPTCHA v3 and set `FIREBASE_APP_CHECK_SITE_KEY` and `FIREBASE_APP_CHECK_ENFORCED=true`.
- Request expiry: have your host or Cloud Scheduler call `POST /api/blood-requests/expire` with `Authorization: Bearer <CRON_SECRET>`. The admin dashboard also checks for expired requests when an admin opens it.
- Public Chat cleanup runs daily through the Vercel cron in [`vercel.json`](vercel.json). It needs `CRON_SECRET` in Vercel's Production environment and the `communityChatMessages.expiresAt` index from the database rules.
- Database cleanup runs daily at 21:00 UTC (03:00 in Bangladesh). Deploy the updated Realtime Database rules and indexes and set `CRON_SECRET` in production. To preview the next batch without changing data, send `GET /api/maintenance/cleanup?dryRun=1` with `Authorization: Bearer <CRON_SECRET>` from a trusted server. Only a query-free authorized GET applies changes. The response contains counts, not record contents.
  - Removes expired signup codes and rate limits, plus duplicate-submission markers and abandoned in-progress reservations at least 24 hours old. Completed submission keys remain intact.
  - Removes read request notices 30 days after closure and obsolete, dismissed sign-in and reminder alerts after 90 days. Keeps unread notices, active requests, current reminder/device markers, donor records, donation history and tracking data.
  - Each run checks up to 100 rows or user inboxes per collection, rotates through mixed collections and removes at most 100 entries per collection. Larger backlogs drain across runs. Each deletion rechecks the record in a transaction.

</details>

## 🧪 Commands

| Command | What it does |
|:---|:---|
| `npm run dev` / `npm start` | Start the server on `PORT` (default 3000) |
| `npm run dev:preview` | Start only the API on port 3010, for VS Code Live Preview |
| `npm test` | Run mocked Firebase integration and API regression tests |
| `npm run test:rules` | Run the Realtime Database rules against a disposable demo emulator (Firebase CLI and Java 21 required) |
| `npm run test:a11y` | Check mobile and desktop pages and admin dialogs using axe-core and Chrome |
| `npm run test:browser` | Run headless Chrome responsive and interaction checks (set `CHROME_BIN` if needed) |
| `npm run build:css` | Rebuild `public/assets/css/generated/tailwind.css` after changing Tailwind classes |

The [test workflow](.github/workflows/tests.yml) runs these checks on pushes and pull requests. The rules tests use only `demo-bauet-bdc` on `127.0.0.1:9100`, not the default project. Automatic WCAG 2.0/2.1 A and AA checks do not replace keyboard or screen reader testing.

Original logo, avatar and signature PNGs are kept in `design-sources/` outside the Vercel public assets. Use the WebP files in `public/image/` for the site. Admin-only styles load before and after the shared stylesheet (`admin-base.css`, `index.css`, `admin-dashboard.css`); keep shared stylesheet versions aligned with the service worker precache.

## Site operations

- **Admin Dashboard → Site settings** controls maintenance and announcements independently. Each language supports 280 characters of plain text. Unpublished text is admin-only. A dismissed notice stays hidden for that browser tab until the next revision. Visible pages check once per minute; the API caches settings for up to 15 seconds.
- Maintenance pauses the public interface, public donor lists, signup, chat and new requests. Admin access, emergency contacts, the donation guide, document verification and the tracking API stay available. Use **Admin login** on the maintenance screen to sign back in. Save with maintenance unchecked to resume. The updated [Realtime Database rules](firebase-rules/realtime-database.rules.json) also pause direct member profile edits and public feedback during maintenance.
- **Error Dashboard** groups failures over seven UTC calendar days. **Resolve** closes a group until it recurs. **Ignore** keeps recurring errors out of Open until **Reopen**. These actions do not delete reports.
- **Error Dashboard → Performance** shows per-page mean times over seven UTC days. About 20% of visible visits report available timings at 10 seconds or when the tab is hidden, whichever comes first: first byte (TTFB), first contentful paint (FCP), largest contentful paint observed so far (LCP) and load completion. Missing measurements are excluded, not counted as zero. The payload contains only a page label and milliseconds; the backend keeps daily counts and sums, not browsing histories. Keep `siteSettings`, `sitePerformance` and `siteErrorStates` server-only.

## Donor upgrades and monitoring

- **Admin → Members → Possible duplicates** filters profiles with matching phone numbers, emails, donor IDs or name and date of birth. These are suggestions for review, not automatic merges.
- **Recycle Bin** lets admins restore or permanently remove archived members, donations, events, feedback, committee entries and closed blood requests. Request attachments are retained until permanent removal. Archiving a member does not delete their Firebase Authentication account. Archiving or restoring a donation also corrects the linked donor's total and last donation date.
- **Admin Dashboard → Error Dashboard** summarizes browser failures and API 5xx responses over seven UTC calendar days. It stores grouped counters, not exception messages, request bodies or actual URLs. Browser reports are rate-limited and are not proof of an outage. Keep `siteErrors` and `adminRecycleBin` server-only in the [database rules](firebase-rules/realtime-database.rules.json).
- Profile and committee photos are resized on the device. Requisition images keep the whole page and PDFs pass through unchanged.
- When offline, the installed service worker can show emergency contacts and the donation guide. Donor search, submission and tracking need a connection. Forms are not queued or automatically submitted after reconnecting.
- Deploy the updated Realtime Database rules before enabling the profile preferences and alerts. The `donorAlerts` records are readable only by their owner; the issuance and device records are written by the backend.
- The existing `CRON_SECRET` also authorizes the daily donation reminder endpoint. Reminders are stored as unread profile notifications. Background sync refreshes public offline page shells, not authenticated requests or donor contact information.
- Verified certificates require a recorded donation. The QR verifier displays the server-issued document details, not the donor's private contact details. Existing documents without QR codes cannot be verified with the new verifier.
- `/api/health` checks application reachability and `/api/health?deep=true` also probes Firebase. API logs contain a request ID, route template, status and duration, not request payloads or authentication tokens.
- The browser tests use isolated local fixtures, not production credentials. Run `TEST_QR_CDN=1 npm run test:browser` to additionally exercise generated QR documents using the existing CDN library.

### Phone notifications

- Sign in over HTTPS and choose **Profile → Account Notifications → Enable phone notifications** on each device. On iPhone/iPad (iOS/iPadOS 16.4+), [add the site to the Home Screen](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) and open it there first. The operating system controls lock screen visibility. Turning notifications off or signing out disconnects that device.
- The service worker receives Web Push even without an open tab. Verified requests go to matching donors; login alerts and enabled donation reminders go to the account's devices. Lock screen messages do not include donor details. A provider may queue offline messages for up to 72 hours (blood requests: at most 24 hours, capped at the required time). Delivery is not guaranteed. **Add offline reminder to calendar** exports a local 9 AM alarm for a future eligibility date; import it in your calendar and replace it if the date changes.
- Firebase Admin creates one persistent VAPID key pair under the private `webPush/keys` node. Keep `webPush` inaccessible to client reads and writes. No private key belongs in the browser or GitHub. Removing the key pair invalidates existing subscriptions.
- [Notify workflow](.github/workflows/notify.yml) runs on pushes to `main`. The production API verifies [GitHub Actions OIDC](https://docs.github.com/en/actions/reference/security/oidc) and checks [Vercel's system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables) before sending a single update per deployed source SHA. Keep those variables enabled and allow the workflow its declared `id-token: write` permission. The release bot records the source SHA in the version commit. Failed or superseded builds do not trigger a separate notification. Offline devices may receive only the latest website update.

## 🌍 Deployment

The live site runs on Vercel: **[blood-donation-community.vercel.app](https://blood-donation-community.vercel.app/)**

[`index.js`](index.js) exports the Express app for Vercel, and [`vercel.json`](vercel.json) adds the security headers, page caching rules and the daily chat-cleanup cron.

1. Set up Firebase Authentication, Realtime Database and Storage, and deploy the rules.
2. Add the server settings from [Configuration](#-configuration) to your host's environment.
3. Deploy, then test sign-up, sign-in, donor search, blood requests, events, the admin dashboard and chat.

> [!NOTE]
> Static hosting alone is not enough: the public donor lists, blood requests, committee, chat and AI assistant all need the Node.js backend. If the frontend and backend are hosted separately, point the frontend at the backend's URL.

## 🤖 AI assistant and Public Chat

The optional AI assistant runs on the backend through Google Generative AI. It uses the conversation and relevant site content to answer questions about the platform and about blood donation in general, in English, Bangla or Banglish.

- It does not browse the internet, and its answers can be incomplete or out of date.
- It does not replace doctors or official donor screening.

**Public Chat** is a separate mode in the same widget. Guests can post anonymously, members and admins can post too, and only admins can delete messages. Public messages are never sent to the AI and are removed seven days after posting. Public Chat uses the Firebase Admin credentials and does not need a Gemini key.

<details>
<summary><b>📲 Install as an app (PWA)</b></summary>

<br>

**Android and desktop:** open the [live site](https://blood-donation-community.vercel.app/), open the browser menu and choose **Install app** or **Add to Home Screen**.

**iPhone and iPad:** open the site in Safari, tap **Share**, then **Add to Home Screen**.

Installing and offline use depend on the browser, HTTPS and what the service worker has cached.

</details>

## 🔐 Security and privacy

The platform handles personal donor information, so:

- Deploy the Realtime Database and Storage rules before going live, and give admin rights only to trusted accounts.
- Collect and show only what donor coordination needs, and only with the donor's consent.
- Keep `.env` files, API keys and service-account credentials out of Git.
- Use HTTPS, and review access whenever admins or maintainers change.

Found a vulnerability? Please don't open a public issue. Email the maintainer as described in [SECURITY.md](SECURITY.md), which also covers what's in scope and how to test safely.

## 🏥 Medical and emergency disclaimer

> [!IMPORTANT]
> BAUET Blood Donation Club helps people **find donors**. It is **not** a hospital, blood bank, laboratory or emergency service.
>
> The platform does not verify blood compatibility, donor eligibility or medical fitness. Screening, compatibility testing and the final decision to donate are always made by qualified medical staff at the hospital or blood bank.
>
> **In an emergency, contact a hospital or emergency service directly.** Don't rely on this website alone.

## 🤝 Contributing

Bug reports, ideas and pull requests are welcome.

1. Fork the repository and create a branch for one focused change.
2. Test the pages and features your change touches.
3. Open a pull request that explains what changed and how you tested it.

For bugs and ideas, open an [issue](https://github.com/MueidShahriar/BAUET-BDC/issues).

### 🏷️ Versions

<!-- version:start -->**Current version:** [`v1.0.81`](https://github.com/MueidShahriar/BAUET-BDC/releases/tag/v1.0.81), released 01 Jan 2027<!-- version:end -->

Every push to `main` publishes a new version automatically (see [`release.yml`](.github/workflows/release.yml)). The line above, the version in `package.json` and the badge at the top all update on their own. Versions follow [Semantic Versioning](https://semver.org/):

| Commit message contains | Example | Use it for |
|:---|:---|:---|
| *(nothing special)* | `v1.0.4` → `v1.0.5` | Fixes and small changes |
| `#minor` | `v1.0.5` → `v1.1.0` | New features |
| `#major` | `v1.1.0` → `v2.0.0` | Big or breaking changes |
| `[skip release]` | no new version | Typos, README edits |

Each version gets a [GitHub Release](https://github.com/MueidShahriar/BAUET-BDC/releases) with notes on what changed.

> [!NOTE]
> After each release a bot commits the new version number to `main`. Run `git pull` before you push again (VS Code's **Sync** button does this for you).

## 📬 Contact

<table>
  <tr>
    <td valign="top" width="50%">
      <b>BAUET Blood Donation Club</b><br>
      🌐 <a href="https://blood-donation-community.vercel.app/">blood-donation-community.vercel.app</a><br>
      ✉️ <a href="mailto:bauet.bdc@gmail.com">bauet.bdc@gmail.com</a><br>
      📞 <a href="tel:+8801712460423">+880 1712-460423</a><br>
      💼 <a href="https://www.linkedin.com/company/bauet-blood-donation-club">LinkedIn</a>
    </td>
    <td valign="top" width="50%">
      <b>Maintainer: Md. Mueid Shahriar</b><br>
      ✉️ <a href="mailto:mdmueidshahriar16@gmail.com">mdmueidshahriar16@gmail.com</a><br>
      🐙 <a href="https://github.com/MueidShahriar">@MueidShahriar</a>
    </td>
  </tr>
</table>

## 📄 License

Dual-licensed under your choice of the [MIT License](LICENSE-MIT) or the [Apache License 2.0](LICENSE-APACHE).

Copyright © 2026 Mueid16.

<img src=".github/readme/heartbeat.svg" alt="" width="100%" />

<div align="center">

### Every drop counts. Every donor matters.

**Together, we can save lives.** 🩸

<a href="https://blood-donation-community.vercel.app/">Visit the live site</a> · <a href="https://github.com/MueidShahriar/BAUET-BDC">Browse the source</a> · <a href="#top">Back to top ↑</a>

</div>
