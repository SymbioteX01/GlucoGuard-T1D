// js/firebase-config.js
// ---------------------------------------------------------------------------
// Firebase initialization for GlucoGuard-T1D.
//
// SETUP — before using this app, follow these steps:
//   1. Go to https://console.firebase.google.com and create a project.
//   2. Add a Web App to the project (the </> icon) and copy the config object
//      Firebase gives you into firebaseConfig below.
//   3. Enable Authentication > Sign-in method > Email/Password.
//   4. Create a Firestore database (production mode) and publish the rules
//      from firestore.rules (Firebase Console > Firestore > Rules).
//   5. Enable Storage only if you need file uploads, and publish
//      storage.rules (Firebase Console > Storage > Rules).
//
// IMPORTANT — these values are PUBLIC browser configuration, not secrets.
// A Firebase Web API key identifies the project; it does not authorize admin
// access. This file is intentionally committed so the static site can start
// without a build step. Security is enforced by Firebase Authentication,
// Firestore/Storage security rules, and Google Cloud API key restrictions.
// Do NOT try to hide this key in a frontend .env file.
//
// Never commit service-account JSON, Admin SDK private keys, OAuth client
// secrets, or other server-side credentials to this repository.
//
// Restrict the key in Google Cloud before treating it as safe to publish:
// see docs/FIREBASE_SETUP.md (Step 8) and docs/SECURITY.md.
//
// This file is imported by every page as a shared ES module.
// ---------------------------------------------------------------------------

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

// ---- REPLACE WITH YOUR OWN FIREBASE PROJECT CONFIG -------------------------
// Get this from: Firebase Console > Project Settings > Your Apps > Web App
const firebaseConfig = {
  apiKey: "AIzaSyBVS1LWDzGZBQ1qZ4fjDoSayK4QmY1jSoU",
  authDomain: "tiva-ba0c9.firebaseapp.com",
  projectId: "tiva-ba0c9",
  storageBucket: "tiva-ba0c9.firebasestorage.app",
  messagingSenderId: "686250677033",
  appId: "1:686250677033:web:ce4c8b02d9cadaa9c5dd38",
  measurementId: "G-9L1PFFPYC2"
};
// ----------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Configuration validation and initialization.
//
// The values above are public identifiers. They are still validated so that a
// fork with unedited placeholders fails with a clear, actionable banner rather
// than a blank page or an opaque Firebase error.
// ---------------------------------------------------------------------------

const REQUIRED_CONFIG_FIELDS = [
  "apiKey",
  "authDomain",
  "projectId",
  "storageBucket",
  "messagingSenderId",
  "appId"
];

// Values copied from .env.example / Firebase console placeholders.
const PLACEHOLDER_PATTERN =
  /(your-api-key|your-project-id|your-sender-id|your-app-id|your-measurement-id|YOUR_|api-key-here)/i;

/**
 * Validate the browser Firebase config without logging any of its values.
 * Returns an array of human-readable problems (field names only).
 *
 * Exported so the validation can be exercised independently of the Firebase
 * CDN modules in local checks.
 */
export function validateFirebaseConfig(config) {
  const problems = [];

  for (const field of REQUIRED_CONFIG_FIELDS) {
    const value = config[field];
    if (typeof value !== "string" || value.trim() === "") {
      problems.push(`${field} is missing`);
    } else if (PLACEHOLDER_PATTERN.test(value)) {
      problems.push(`${field} still contains a placeholder`);
    }
  }

  // Firebase project IDs are 6-30 lowercase letters/digits/hyphens and cannot
  // start or end with a hyphen. Skip this check for placeholders, which were
  // already reported above.
  if (config.projectId && typeof config.projectId === "string" &&
      !PLACEHOLDER_PATTERN.test(config.projectId) &&
      !/^[a-z0-9][a-z0-9-]{4,28}[a-z0-9]$/.test(config.projectId)) {
    problems.push("projectId is not a valid Firebase project ID");
  }

  return problems;
}

/** Remove API-key-shaped strings before an error reaches a log or the DOM. */
function safeErrorMessage(error) {
  const code = error && error.code ? String(error.code) : "";
  const message = error && error.message ? String(error.message) : "Unknown Firebase error";
  const combined = code ? `${code}: ${message}` : message;
  return combined.replace(/AIza[0-9A-Za-z_-]{35}/g, "[redacted-api-key]");
}

let app = null;
let auth = null;
let db = null;
let storage = null;
let firebaseReady = false;
let firebaseInitError = null;

const configProblems = validateFirebaseConfig(firebaseConfig);

if (configProblems.length > 0) {
  firebaseInitError = new Error(
    `Firebase configuration is incomplete: ${configProblems.join("; ")}. ` +
    "See docs/FIREBASE_SETUP.md."
  );
  firebaseInitError.code = "app/config-invalid";
  console.error("Firebase configuration error:", firebaseInitError.message);
} else {
  try {
    app     = initializeApp(firebaseConfig);
    auth    = getAuth(app);
    db      = getFirestore(app);
    // Storage is initialized for the planned profile-photo feature. No current
    // module calls it; remove this line if Storage is not enabled.
    storage = getStorage(app);

    // Keep users logged in across browser tabs and refreshes.
    setPersistence(auth, browserLocalPersistence).catch((err) => {
      console.error("Auth persistence error:", safeErrorMessage(err));
    });

    firebaseReady = true;
  } catch (err) {
    firebaseInitError = new Error(safeErrorMessage(err));
    firebaseInitError.code = err && err.code ? err.code : "app/init-failed";
    console.error("Firebase failed to initialize:", firebaseInitError.message);
  }
}

export { app, auth, db, storage, firebaseReady, firebaseInitError };
