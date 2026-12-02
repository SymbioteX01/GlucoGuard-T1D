# GlucoGuard-T1D — Security Operations

This document is the operational security runbook for GlucoGuard-T1D. The
project-wide vulnerability policy and medical disclaimer are in
[SECURITY.md](../SECURITY.md).

> **Never paste API key strings, service-account JSON, private keys, passwords,
> or tokens into issues, pull requests, chat, screenshots, or terminal output.**

---

## 1. Credential model

GlucoGuard-T1D is a static browser application with no backend server.

| Item | Classification | In this repository |
|---|---|---|
| `js/firebase-config.js` (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`, `measurementId`) | Public Firebase browser configuration | Present and intentionally tracked |
| Firebase Web API key | Public project identifier, **not** an admin credential | Present in `js/firebase-config.js` |
| Firebase Auth user passwords | Secret; managed by Firebase Authentication | Never stored by this app |
| Firestore / Storage data | Private user data; protected by Security Rules | Not in the repository |
| Service-account JSON / Admin SDK private keys | **Private credential** | None present |
| OAuth client secrets, GitHub tokens, SMS/API provider keys | **Private credential** | None present |
| `.env` files | Local only; ignored by Git | None tracked (`.env.example` contains placeholders only) |

### What the Firebase Web API key is

A Firebase Web API key identifies the Firebase project and associates requests
with its quota. It does **not** authorize administrative access and does not
bypass Firebase Security Rules. Firebase's official guidance states that keys
restricted to Firebase APIs are safe to include in client code or configuration
files.

That does **not** mean an unrestricted key is safe. The key must be restricted
in Google Cloud to:

- the Firebase APIs this app uses, and
- the legitimate deployment origins.

See [FIREBASE_SETUP.md](FIREBASE_SETUP.md#step-8--harden-the-google-cloud-api-key-required-for-production).

### What is not safe to commit

- Service-account JSON (`type: "service_account"`, `private_key`)
- Firebase Admin SDK credentials
- OAuth client secrets
- GitHub personal access tokens
- SMS provider keys (Twilio, MSG91, etc.)
- Any `.env` file containing real values

If any of these are ever committed, treat them as compromised: revoke/rotate
first, then plan history cleanup. Do not rely on deleting the file in a later
commit.

---

## 2. Google Cloud API key hardening

This section summarizes the procedure. The step-by-step console instructions
are in [FIREBASE_SETUP.md](FIREBASE_SETUP.md#step-8--harden-the-google-cloud-api-key-required-for-production).

### 2.1 Locate the key

1. Open [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials).
2. Select the Firebase project used by `js/firebase-config.js`.
3. Find the **Browser key (auto created by Firebase)** whose value matches the
   `apiKey` in the app config.
4. Record only the key's display name/ID in notes — never the key string.

### 2.2 API restrictions

For the current app (Auth + Firestore), allow:

| API | Service name | Used by |
|---|---|---|
| Identity Toolkit API | `identitytoolkit.googleapis.com` | Email/password auth, registration, password reset |
| Token Service API | `securetoken.googleapis.com` | ID-token refresh |
| Cloud Firestore API | `firestore.googleapis.com` | All app data reads/writes |
| Cloud Datastore API | `datastore.googleapis.com` | Firestore client dependency |
| Cloud Storage for Firebase API | `firebasestorage.googleapis.com` | Only if file uploads are enabled; current UI has none |

Remove all other APIs. Specifically do **not** add:

- Generative Language API (Gemini)
- Maps, Places, Translation, or other non-Firebase APIs
- Firebase Management API unless Analytics/measurement-ID fetching requires it
- Firebase Installations API unless Cloud Messaging, Crashlytics, Remote Config,
  or similar products are added
- Firebase Rules API (used for deploying rules, not browser data access)

If Storage remains initialized only for the planned profile-photo feature, the
key may keep the Storage API allowed. If the feature is not planned, remove
`getStorage` from `js/firebase-config.js` and remove the Storage API from the
key allowlist.

### 2.3 Application restrictions

Set **Application restrictions → Websites** to the exact production origins:

```
https://symbiotex01.github.io
https://symbiotex01.github.io/*
http://localhost/*
http://127.0.0.1/*
```

Add a custom domain if the app is deployed there; remove old origins.

Do not use a bare `*` or `https://*/*`.

**GitHub Pages limitation:** `symbiotex01.github.io` is shared by all GitHub
Pages sites for that account. Path-specific referrer restrictions can fail
because browsers may send only the origin as the referrer on cross-origin
requests. For strict origin isolation, use a dedicated custom domain.

### 2.4 Firebase Auth authorized domains

Separately, add the deployment hostnames in Firebase Console → Authentication →
Settings → Authorized domains:

- `localhost`
- `symbiotex01.github.io`
- any custom domain

Authorized domains take hostnames only — no scheme or path.

### 2.5 Quota and usage review

1. Cloud Console → APIs & Services → Dashboard: inspect traffic for Identity
   Toolkit, Token Service, Firestore, and Storage.
2. Identity Toolkit API → Quotas: review sign-up/sign-in volume. Set quotas
   based on observed legitimate traffic, not guesses.
3. Billing → Budgets & alerts: configure a budget alert.
4. Authentication → Users: investigate accounts you did not create.
5. Check for repeated `API_KEY_SERVICE_BLOCKED`, 403, or quota-exhausted errors.

### 2.6 Rotation

Rotate if the key is unrestricted, allows non-Firebase APIs, shows misuse, or
policy requires it. Rotation is not automatically required merely because a
public Firebase browser key appears in a public repository.

Safe rotation order:

1. Create a new API key in the same Firebase project.
2. Apply API and website restrictions to the new key.
3. Update `apiKey` in `js/firebase-config.js`.
4. Deploy and verify sign-in, registration, Firestore reads/writes, and uploads
   (if enabled).
5. Delete the old key only after the new deployment is verified.
6. Update any other app that used the old key first.

Rotation does not affect Firebase Auth users, Firestore data, Storage objects,
or existing user sessions.

---

## 3. Firebase Security Rules

### 3.1 Firestore

Source: [`firestore.rules`](../firestore.rules)

- All user data lives under `/users/{uid}`.
- Every read/write requires `request.auth != null`.
- `request.auth.uid` must equal the `{uid}` path segment.
- All subcollections under the user are covered at any depth.
- A catch-all rule denies every other path.
- There are no public read/write wildcards.

The rules enforce ownership, not field-level schema validation. Client-side
validation remains a UX feature; malicious clients can still write arbitrary
fields inside their own namespace. Add field validation only with tests and a
migration plan.

### 3.2 Storage

Source: [`storage.rules`](../storage.rules)

- Files live under `/users/{uid}/**`.
- Reads require authentication and matching UID.
- Creates/updates require matching UID, a non-empty file under 8 MB, and an
  allowed image MIME type (`image/jpeg`, `image/png`, `image/webp`,
  `image/gif`).
- SVG is deliberately excluded because it can contain active content.
- Owners may delete their own files.
- All other paths are denied.

The current UI does not upload files. The rules are prepared for the planned
profile-photo feature.

### 3.3 Deployment

Rules are **not** deployed automatically by this repository. Do not publish
modified rules without explicit approval. Before deployment:

1. Review the diff.
2. Test with the Firebase Emulator Suite and/or the Rules Playground.
3. Publish Firestore and Storage rules separately.
4. Re-test sign-in, data reads/writes, and uploads.
5. Keep the previous ruleset available for rollback.

---

## 4. GitHub secret-scanning alert

### 4.1 Determine what was flagged

The current alert flags the `AIza...` value in `js/firebase-config.js`. That is
a Firebase Web API key, not a service-account key or Admin SDK credential.
The repository contains no service-account JSON, private keys, OAuth client
secrets, or other API tokens.

### 4.2 Correct resolution sequence

Do not dismiss the alert immediately.

1. Confirm in Google Cloud that the flagged key is the Firebase browser key for
   this project.
2. Confirm its API restrictions contain only the required Firebase APIs.
3. Confirm its website restrictions contain only the legitimate origins.
4. Review quotas, usage, and Auth users for abuse.
5. Rotate only if the key is unrestricted, over-privileged, or misused.
6. After the checks, dismiss the alert with an accurate reason (for example,
   "false positive — public Firebase browser key, restricted to Firebase APIs
   and approved origins") and record the verification date.
7. If the key is rotated, dismiss/close the old alert as "revoked" after the old
   key is deleted.

Do **not** rewrite Git history solely to remove a public Firebase browser key.
Removing it from the current file does not remove it from the deployed site,
browser caches, forks, or the public internet, and it would break the static
app unless a replacement mechanism is deployed.

### 4.3 If a genuine private credential is found

1. Revoke or rotate the credential immediately — before any history cleanup.
2. Identify all systems that used it and update them.
3. Assess exposure (public repository, forks, logs, CI artifacts).
4. Plan history cleanup only if required by policy or if the credential remains
   valid. Use `git filter-repo` or BFG, coordinate with all collaborators, and
   force-push only with explicit approval.
5. Add prevention: secret scanning, pre-commit hooks, `.gitignore`, and
   environment-based secret injection for server-side tooling.

---

## 5. Validation checklist

Run after any security or configuration change:

- [ ] `js/firebase-config.js` has no placeholder values and no private keys.
- [ ] Missing/placeholder config shows the Firebase banner, not a blank page.
- [ ] Sign-in and registration work on the deployed origin.
- [ ] Password reset works.
- [ ] Firestore reads/writes work for the signed-in user.
- [ ] A second account cannot read the first account's data.
- [ ] Storage uploads (if enabled) are limited to the owner, allowed types, and
      8 MB.
- [ ] Unauthenticated and cross-user requests are denied by rules.
- [ ] No service-account JSON, `.env`, private key, or token is tracked.
- [ ] API key restrictions and website restrictions are verified in Google
      Cloud.
- [ ] Auth authorized domains include every deployment hostname.
- [ ] Quota/usage review shows no unexplained activity.

---

## 6. Current audit snapshot

- Repository: `SymbioteX01/GlucoGuard-T1D`, branch `main`.
- Flagged value: Firebase Web API key in tracked browser config.
- Private credentials found: none.
- Additional API keys/tokens found: none.
- Firestore rules: authenticated per-user ownership, deny-by-default.
- Storage rules: authenticated ownership, image/size restrictions, deny-by-default.
- Firebase services in code: Authentication and Firestore are used; Storage is
  initialized but not exercised by the current UI; Analytics is not initialized.
- Git history: single initial commit; no private credential requiring history
  cleanup was found.
