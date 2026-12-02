# GlucoGuard-T1D — Firebase Setup Guide

This guide walks you through creating a Firebase project from scratch and connecting it to GlucoGuard-T1D.

---

## Prerequisites

- A Google account
- A modern browser
- The GlucoGuard-T1D repository cloned locally

---

## Step 1 — Create a Firebase Project

1. Open [https://console.firebase.google.com](https://console.firebase.google.com).
2. Click **Add project**.
3. Enter a project name (e.g. `glucoguard-t1d`).
4. Choose whether to enable Google Analytics (optional — the app supports it but does not require it).
5. Click **Create project** and wait for provisioning.

---

## Step 2 — Register a Web App

1. In the Firebase console, click the **</>** (Web) icon on the project overview page.
2. Enter an app nickname (e.g. `GlucoGuard Web`).
3. Leave **Firebase Hosting** unchecked (we use GitHub Pages or a local server).
4. Click **Register app**.
5. Copy the `firebaseConfig` object — you will need it in Step 7.

---

## Step 3 — Enable Email/Password Authentication

1. In the left sidebar, click **Authentication**.
2. Click the **Sign-in method** tab.
3. Click **Email/Password**.
4. Enable **Email/Password** (the first toggle).
5. Leave **Email link (passwordless)** disabled.
6. Click **Save**.

---

## Step 4 — Create a Firestore Database

1. In the left sidebar, click **Firestore Database**.
2. Click **Create database**.
3. Select **Start in production mode** (security rules are applied immediately).
4. Choose a Cloud Firestore location close to your users (e.g. `asia-south1` for India).
5. Click **Enable**.

### Deploy Security Rules

After the database is created:

1. Click the **Rules** tab.
2. Replace the default rules with the contents of `firestore.rules` from this repository.
3. Click **Publish**.

The rules ensure each user can only access their own data:

```
/users/{uid}/**  — readable and writable only by the user with matching uid
/*               — everything else denied
```

### Composite Indexes

No composite indexes are required for the current queries. Each one sorts a single collection by one field:

| Collection | Order field |
|---|---|
| `glucose_logs` | `timestamp` |
| `insulin_logs` | `timestamp` |
| `meals` | `mealTime` |
| `risk_predictions` | `timestamp` |

Firestore indexes these single fields automatically. If you later add a `where()` filter combined with `orderBy()`, Firestore will report a missing index and provide a direct link to create it.

---

## Step 5 — Enable Firebase Storage (Optional)

> The current UI does not upload files. Enable Storage only if you are implementing the planned profile-photo/upload feature. If you skip it, remove `getStorage` from `js/firebase-config.js` and omit the Storage API from the key allowlist in Step 8.

1. In the left sidebar, click **Storage**.
2. Click **Get started**.
3. Select **Start in production mode**.
4. Choose the same location as your Firestore database.
5. Click **Done**.

### Deploy Storage Rules

1. Click the **Rules** tab.
2. Replace the default rules with the contents of `storage.rules` from this repository.
3. Click **Publish**.

The rules allow authenticated users to upload non-empty JPEG, PNG, WebP, or GIF images up to 8 MB into their own `/users/{uid}/` path only. SVG is excluded.

---

## Step 6 — Add Authorised Domains

If you plan to host on GitHub Pages or any other domain, add it to the Firebase Auth authorised domain list:

1. Go to **Authentication → Settings → Authorised domains**.
2. Click **Add domain**.
3. Enter your domain (e.g. `yourusername.github.io`).
4. Click **Add**.

---

## Step 7 — Configure the Application

`js/firebase-config.js` is the single source of browser Firebase configuration. It is **intentionally committed** and is not a secret store.

1. Open `js/firebase-config.js` in the repository.
2. Replace the placeholder values with your `firebaseConfig` values from Step 2:

```javascript
const firebaseConfig = {
  apiKey:            "YOUR_API_KEY",
  authDomain:        "YOUR_PROJECT_ID.firebaseapp.com",
  projectId:         "YOUR_PROJECT_ID",
  storageBucket:     "YOUR_PROJECT_ID.firebasestorage.app",
  messagingSenderId: "YOUR_SENDER_ID",
  appId:             "YOUR_APP_ID",
  measurementId:     "G-YOUR_MEASUREMENT_ID"   // optional; Analytics is not initialized
};
```

> **Why is this committed?** Firebase Web API keys are public browser identifiers. They route requests to your Firebase project and do not grant administrative access. The static site has no build step, so the config must be present in the deployed JavaScript. Moving it to a frontend `.env` file would not make it secret — the browser would still download it.
>
> **Never put these in this file:** service-account JSON, Admin SDK private keys, OAuth client secrets, GitHub tokens, or any server-side credential. See [SECURITY.md](../SECURITY.md) and [docs/SECURITY.md](SECURITY.md).

---

## Step 8 — Harden the Google Cloud API Key (Required for Production)

Firebase automatically creates a browser key named **Browser key (auto created by Firebase)**. It is safe to ship **only after** API restrictions and application restrictions are applied. These settings live in Google Cloud, not in this repository.

### 8.1 — Locate the key

1. Open [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials).
2. Select the Firebase project (`YOUR_PROJECT_ID`).
3. Find the key whose value matches `apiKey` in `js/firebase-config.js`. It is normally named **Browser key (auto created by Firebase)**.
4. Do **not** delete or regenerate it yet. Review its settings first.

### 8.2 — Apply API restrictions

Open the key → **API restrictions** → **Restrict key**, then allow only the APIs this app actually uses.

| API | Why it is needed |
|---|---|
| **Identity Toolkit API** (`identitytoolkit.googleapis.com`) | Email/password sign-in, registration, password reset |
| **Token Service API** (`securetoken.googleapis.com`) | Refreshing Firebase ID tokens |
| **Cloud Firestore API** (`firestore.googleapis.com`) | Reading/writing glucose, insulin, meals, risk, profile data |
| **Cloud Datastore API** (`datastore.googleapis.com`) | Required alongside Firestore by the Firebase client SDK |
| **Cloud Storage for Firebase API** (`firebasestorage.googleapis.com`) | Only if you keep the planned profile-photo/upload feature; the current UI does not upload files |

Remove every other API. In particular:

- Do **not** allow **Generative Language API** (Gemini) on this browser key.
- Do **not** allow Maps, Places, Translation, or other non-Firebase APIs.
- **Firebase Management API** is not required for Auth/Firestore/Storage in this app. Add it only if you enable Firebase Analytics and the console reports a measurement-ID fetch error.
- **Firebase Installations API** is only needed for Cloud Messaging, Crashlytics, Remote Config, etc. — not for this app.
- **Firebase Rules API** is for deploying rules/REST tooling, not for browser reads/writes.

If you remove Storage entirely (recommended while no upload feature exists), remove `getStorage` from `js/firebase-config.js` and omit **Cloud Storage for Firebase API** from the key. If you keep it for the planned feature, keep the API allowed and publish `storage.rules`.

### 8.3 — Apply application (website) restrictions

Open the key → **Application restrictions** → **Websites**, then add the legitimate deployment origins.

For the current GitHub Pages deployment:

```
https://symbiotex01.github.io
https://symbiotex01.github.io/*
```

For local development:

```
http://localhost/*
http://127.0.0.1/*
```

If you use VS Code Live Server, those two patterns already cover its ports. If you deploy to a custom domain, add:

```
https://YOUR_CUSTOM_DOMAIN
https://YOUR_CUSTOM_DOMAIN/*
```

and remove the old deployment origin.

> **GitHub Pages caveat:** `symbiotex01.github.io` is an origin shared by all of that user's GitHub Pages sites. A path-specific pattern such as `https://symbiotex01.github.io/GlucoGuard-T1D/*` can fail because browsers may send only the origin (`https://symbiotex01.github.io/`) as the referrer on cross-origin requests. For stronger isolation, deploy to a dedicated custom domain and restrict the key to that domain.
>
> Never use a bare `*` or `https://*/*` website restriction.

### 8.4 — Add Firebase Auth authorized domains (separate setting)

API key referrers and Firebase Auth authorized domains are different controls. Both are required.

1. Firebase Console → **Authentication** → **Settings** → **Authorized domains**.
2. Add `localhost` if it is not already present.
3. Add `symbiotex01.github.io` (hostname only — no `https://`, no path).
4. Add your custom domain if you use one.

### 8.5 — Review quota and usage

1. Google Cloud Console → **APIs & Services** → **Dashboard**: check request counts for Identity Toolkit, Token Service, Firestore, and Storage.
2. **Identity Toolkit API → Quotas**: review sign-up/sign-in traffic. Tighten quotas only after establishing a normal baseline; too-tight quotas can block legitimate new users.
3. **Billing → Budgets & alerts**: create a budget alert even on the free tier.
4. Look for unexpected spikes, `API_KEY_SERVICE_BLOCKED` / 403 errors, or sign-in attempts from unexpected regions.
5. Review Firebase Console → **Authentication → Users** for accounts you did not create.

### 8.6 — Rotate the key only if needed

Restrictions are usually sufficient for a Firebase browser key. Rotate if the key is unrestricted, has access to non-Firebase APIs, shows signs of misuse, or your policy requires rotation.

1. In Google Cloud Console → **Credentials**, create a **new API key** in the **same Firebase project**.
2. Apply the API and website restrictions from 8.2 and 8.3 to the new key.
3. Update `apiKey` in `js/firebase-config.js` with the new value.
4. Deploy the updated site and test sign-in, registration, Firestore reads/writes, and uploads (if enabled).
5. Keep the old key until the new deployment is verified.
6. Delete the old key in Google Cloud Console.
7. If other apps use the old key, update them first. Do not delete it while any client still depends on it.

Rotation does not delete Firebase Auth users, Firestore data, or Storage objects. Existing signed-in sessions continue to work because the API key is not a user session token.

### 8.7 — Verify

After saving restrictions:

1. Hard-reload the deployed site and sign in.
2. Register a test account, add a glucose reading, and confirm it appears on the dashboard/history.
3. Open the browser DevTools console and look for `API_KEY_SERVICE_BLOCKED`, `auth/api-key-not-valid`, or `auth/unauthorized-domain`.
4. Repeat locally at `http://localhost:8080`.
5. If a legitimate request is blocked, add only the specific missing API or origin — do not remove all restrictions.

---

## Step 9 — Run the Application Locally

Because the app uses ES modules, it must be served over HTTP (not opened as a local `file://` URL).

**Option A — Python (no install required):**
```bash
cd GlucoGuard-T1D
python -m http.server 8080
# Then open: http://localhost:8080
```

**Option B — Node.js `serve`:**
```bash
npx serve .
# Then open the URL printed in the terminal
```

**Option C — VS Code Live Server extension:**
Right-click `index.html` → **Open with Live Server**.

---

## Step 10 — Deploy to GitHub Pages (Optional)

GlucoGuard-T1D is a static site — it deploys to GitHub Pages with no build step.

1. Push the repository to GitHub (see [GitHub Publication steps in README](../README.md#github-upload-instructions)).
2. In the repository settings, go to **Pages**.
3. Under **Source**, select **Deploy from a branch**.
4. Choose `main` branch, `/ (root)` folder.
5. Click **Save**.
6. GitHub Pages will publish your site at `https://yourusername.github.io/GlucoGuard-T1D/`.
7. Add this URL as an authorised domain in Firebase Auth (Step 6 above).

---

## Troubleshooting

| Symptom | Likely Cause | Fix |
|---|---|---|
| `auth/configuration-not-found` | Email/Password provider not enabled | Enable it in Authentication → Sign-in method |
| `Missing or insufficient permissions` | Firestore rules not deployed | Deploy `firestore.rules` from the Rules tab |
| Blank page, no errors | Opened `index.html` as `file://` URL | Use `python -m http.server 8080` instead |
| Login works but data doesn't save | Wrong `projectId` in config | Double-check `firebaseConfig.projectId` |
| Images don't upload | Storage rules not deployed or Storage disabled | Deploy `storage.rules`; confirm Storage is enabled |
| `auth/api-key-not-valid` | API key restricted and domain not allowlisted | Add `localhost` and your deployment origin to the API key website restrictions |
| `API_KEY_SERVICE_BLOCKED` / 403 | Required Firebase API missing from the key allowlist | Add Identity Toolkit, Token Service, Firestore, and Datastore APIs (and Storage if used) |
| `auth/unauthorized-domain` | Hostname missing from Firebase Auth authorized domains | Add the hostname in Authentication → Settings → Authorized domains |
| Banner says "Firebase configuration is incomplete" | Placeholder or missing value in `js/firebase-config.js` | Complete the config; see Step 7 |
