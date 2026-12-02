# Security Policy

## Medical Disclaimer

> **GlucoGuard-T1D is not a certified medical device.** It is a personal logging and educational tool. Do not make insulin dosing or treatment decisions based on information from this application. Always consult a qualified healthcare professional for medical advice.

---

## Supported Versions

| Version | Supported |
|---|---|
| v1.x (current) | Yes |

---

## Reporting a Vulnerability

If you discover a security vulnerability in GlucoGuard-T1D, please report it responsibly:

1. **Do not** open a public GitHub issue for security vulnerabilities.
2. Open a **private** GitHub security advisory (if enabled), or email the repository owner directly.
3. Mark the subject with `[SECURITY]`.
4. Include:
   - A description of the vulnerability.
   - Steps to reproduce.
   - Potential impact.
   - Suggested fix (if available).

We will acknowledge the report within 72 hours and work on a fix.

**Never include real API keys, service-account JSON, passwords, tokens, or personal health data in a report.** Redact them.

---

## Credential Model

GlucoGuard-T1D is a client-side web application. It has no backend server, no Admin SDK, and no service-account credentials.

| Item | Status |
|---|---|
| Firebase Web API key in `js/firebase-config.js` | Public browser configuration — intentionally committed |
| Firebase Auth passwords | Managed by Firebase; never stored by this app |
| Service-account JSON / Admin SDK private keys | Not present; must never be committed |
| OAuth client secrets / SMS provider keys | Not present; must never be committed |
| `.env` files | Not used at runtime; ignored by Git |
| `.env.example` | Placeholders only |

### Firebase Web API Key

The `apiKey` value in `js/firebase-config.js` is a **Firebase Web API key**. It identifies the Firebase project in the browser and associates requests with its quota. It is **not** a Firebase Admin credential and does **not** bypass Firebase Security Rules.

Firebase's official guidance is that API keys restricted to Firebase services do not need to be treated as secrets and are safe to include in client code or configuration files:

- <https://firebase.google.com/docs/projects/api-keys>

That safety depends on two controls being in place:

1. **API restrictions** in Google Cloud limit the key to the Firebase APIs this app uses.
2. **Application restrictions** limit the key to the legitimate deployment origins.

Both controls are documented in [docs/FIREBASE_SETUP.md](docs/FIREBASE_SETUP.md#step-8--harden-the-google-cloud-api-key-required-for-production). The operational runbook is in [docs/SECURITY.md](docs/SECURITY.md).

**Current deployment origins to allowlist:**

- `https://symbiotex01.github.io` and `https://symbiotex01.github.io/*`
- `http://localhost/*` and `http://127.0.0.1/*` for local development
- Any custom domain actually used by the deployment

Do **not** move this key into a frontend `.env` file and claim it is secret. A static site delivers that value to every browser anyway. The correct fix is to restrict the key in Google Cloud, not to obscure it.

**Never commit** Firebase service-account JSON, Admin SDK private keys, OAuth client secrets, GitHub tokens, or SMS provider keys. These grant access that the Firebase Web API key does not.

---

## Security Architecture

### Authentication

- Firebase Authentication with the Email/Password provider.
- Passwords are hashed and managed by Firebase; the application never stores raw passwords.
- Firebase ID tokens are managed by the Firebase SDK and persisted in browser storage using `browserLocalPersistence`.
- Client-side route guards (`guardPage()`) are a UX convenience only. They are not the security boundary.

### Data Isolation — Firestore Security Rules

Every user's data is stored under `/users/{uid}/`:

```
/users/{uid}
/users/{uid}/glucose_logs/{docId}
/users/{uid}/insulin_logs/{docId}
/users/{uid}/meals/{docId}
/users/{uid}/risk_predictions/{docId}
/users/{uid}/activity/{docId}
/users/{uid}/caregiver/profile
```

The rules in [`firestore.rules`](firestore.rules) enforce:

- Authentication is required for every user document and subcollection.
- `request.auth.uid` must equal the `{uid}` path segment.
- All subcollections under the user's namespace are covered at any depth.
- A catch-all rule denies every other document path.
- There are no public read/write wildcards.

No user can access another user's data, even if they know the other user's UID. The rules enforce ownership; they do not validate every field schema. Client-side validation is for user experience, not a security boundary.

### Storage Security Rules

The current UI does not upload files. [`storage.rules`](storage.rules) is prepared for the planned profile-photo feature and any future user-owned uploads.

Rules enforce:

- Authenticated access only.
- The UID in the path must match `request.auth.uid`.
- Files must be non-empty and under **8 MB**.
- Allowed content types: `image/jpeg`, `image/png`, `image/webp`, `image/gif`.
- SVG is excluded because it can contain active content.
- Owners may delete their own files.
- All other paths are denied.

Rules are not deployed automatically by this repository. Do not publish modified rules without explicit approval and testing.

### Input Validation

Client-side validation is applied to user inputs:

- Glucose readings: 1–600 mg/dL (or the equivalent mmol/L upper bound)
- Insulin doses: 0.5–100 Units
- User age: 1–120
- Display name: non-empty (profile form)
- File uploads: image MIME type, max 8 MB

Firestore and Storage rules remain the authoritative server-side boundary for access control.

### XSS Prevention

Dynamic HTML rendered from user data or Firestore is passed through `escapeHtml()` in `js/ui.js`, which escapes `< > & " '` before insertion. Contributors should continue to use it for every user-controlled value.

### Dependencies

The application has no npm runtime dependencies. CDN-loaded libraries are:

- **Chart.js 4.4.4** — jsDelivr CDN
- **Firebase JS SDK 10.12.2 (modular)** — Google CDN

CDN integrity can be pinned with `integrity` attributes on script tags — recommended for production deployments. Firebase modules are imported directly from `https://www.gstatic.com/firebasejs/10.12.2/`.

---

## GitHub Secret-Scanning Alerts

The repository contains a Firebase Web API key in tracked browser configuration. A secret-scanning alert for that value is expected. It is not evidence of a leaked service-account key.

Do **not** dismiss the alert until you have:

1. Confirmed the value is the Firebase browser key for this project.
2. Verified its API restrictions in Google Cloud.
3. Verified its website restrictions in Google Cloud.
4. Reviewed quota, usage, and Auth users for unexpected activity.
5. Rotated the key if it is unrestricted, over-privileged, or misused.

After those checks, dismiss with an accurate reason and record the verification date. If the key is rotated, close the old alert as revoked after deleting the old key.

Do **not** rewrite Git history merely to hide a public Firebase browser key. Removing it from the current file does not remove it from the deployed site, browser caches, forks, or the public internet.

If a genuine private credential is ever found, revoke/rotate it first, then plan history cleanup. Force-pushing requires explicit approval.

---

## Known Limitations

- No Firebase App Check. App Check is recommended as defense-in-depth for Auth, Firestore, and Storage, but requires additional configuration and testing.
- No Content Security Policy (CSP) header; depends on the hosting environment. Recommended for production.
- No email verification step.
- No server-side session revocation beyond Firebase's standard token expiry.
- No CSRF protection is needed for this pure-client architecture; state changes use Firebase Auth tokens, not cookies.
- Firestore rules enforce per-user ownership but not field-level schema validation.
- Storage is initialized in `js/firebase-config.js` but no current UI uploads files.
- Caregiver phone numbers entered in the profile UI are stored in Firestore but the SMS notification feature is not implemented.
- Client-side route guards can be bypassed by a malicious client; Firestore/Storage rules are the real authorization boundary.
