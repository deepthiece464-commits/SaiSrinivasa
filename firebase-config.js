// Firebase connection. Paste YOUR project's web-app settings below
// (Firebase console > Project settings > Your apps > Web app > Config).
// These values are not secret; your data is protected by firestore.rules and by login.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "AIzaSyCrmRuBhD5kspAyHtd4Mb7F7K2y7a9aNlg",
  authDomain: "sai-srinivasa-rentals.firebaseapp.com",
  projectId: "sai-srinivasa-rentals",
  storageBucket: "sai-srinivasa-rentals.firebasestorage.app",
  messagingSenderId: "107196192688",
  appId: "1:107196192688:web:fc63ab6bfdae9e31e5a875"
};

// false until the placeholder values above are replaced
export const isConfigured = !String(firebaseConfig.apiKey).startsWith("YOUR");

let app = null;
let auth = null;
let db = null;
if (isConfigured) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}

export { auth, db };
