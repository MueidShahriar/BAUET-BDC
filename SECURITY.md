# Security Policy

BAUET Blood Donation Club stores personal information about blood donors: names, phone numbers, blood groups, locations and donation history. Keeping that information safe matters more to us than anything else in this project. Thank you for helping.

> **This page is for security problems only.** If you need blood urgently, contact a hospital or blood bank directly. For anything else, write to [bauet.bdc@gmail.com](mailto:bauet.bdc@gmail.com).

## Supported versions

The project is a website, not a library you install. Only what is running now is supported:

| Version | Supported |
|:---|:---:|
| The live site, [blood-donation-community.vercel.app](https://blood-donation-community.vercel.app/) | ✅ |
| The [latest release](https://github.com/MueidShahriar/BAUET-BDC/releases/latest) and the `main` branch | ✅ |
| Older releases | ❌ |

A new version is published automatically on every push to `main`, so fixes go out in the next release. There are no patches for older versions.

## Reporting a vulnerability

**Please do not report security problems in a public issue, pull request, discussion or the site's Public Chat.**

Email the maintainer, **Md. Mueid Shahriar**, at **[mdmueidshahriar16@gmail.com](mailto:mdmueidshahriar16@gmail.com)** with the subject line `Security: <short summary>`.

Please include:

- What the problem is, and what someone could do with it.
- The page, API endpoint or Firebase path involved.
- Step-by-step instructions to reproduce it, with screenshots or a short video if that helps.
- The account type you used: guest, donor or admin.
- Whether any real donor data was visible to you.

Use your own test accounts and test data in the report. Don't include anyone else's personal information.

## What happens next

| Step | Target time |
|:---|:---|
| We confirm we received your report | Within 3 days |
| We tell you whether we can reproduce it, and our plan | Within 7 days |
| We fix serious problems, such as exposure of donor data or admin access | As soon as possible, usually within 14 days |

We'll keep you updated until it's fixed. If the report is valid, we'll thank you by name in the release notes, unless you'd rather stay anonymous. This is a volunteer, student-run project, so we can't offer payment for reports.

Please keep the details private until we confirm the fix is live.

## What's in scope

- The live site and every page under `public/`.
- The backend API: `/api/*` and `/chat` (see `server/app.js` and the feature modules in `server/`).
- The Firebase Realtime Database and Storage rules in [`firebase-rules/`](firebase-rules/).
- Sign-in and roles: anything that lets someone act as another user, or reach admin features without being an admin.
- Anything that exposes donor personal information, blood request documents or private chat data.
- Credentials or secrets committed to this repository.

## What's out of scope

- Denial-of-service and load testing.
- Social engineering, phishing or physical attacks against club members.
- Problems in Firebase, Google, Vercel or other third-party services themselves. Report those to the provider.
- Reports from automated scanners with no demonstrated impact, such as missing headers on pages without sensitive data.
- Problems that need a compromised device or a browser that is no longer supported.

## Testing safely

This site is used for real blood donation, so testing must never get in the way of someone who needs blood.

- **Never submit fake blood requests.** Volunteers act on them. If you need to test the request form, email us first and we'll arrange a safe way.
- Only use accounts you created yourself. Don't read, change or delete other people's data.
- If you come across real personal data, stop, don't keep a copy, and tell us in your report.
- Don't send spam or bulk messages through the chat, feedback or registration forms.
- Don't run tests that could slow down or take down the site.

If you follow these rules and report in good faith, we'll treat your research as authorized and won't take action against you.

## For maintainers and contributors

- Keep `.env` files, the Firebase service-account key, the Gemini key and `CRON_SECRET` out of Git. Copy settings from `.env.example`.
- Change Firebase rules only in `firebase-rules/`, and deploy them with `firebase deploy --only database,storage`.
- Give admin rights only to trusted club members, and remove them when someone leaves their role.
- If a secret is ever committed, rotate it immediately. Deleting the commit is not enough.
