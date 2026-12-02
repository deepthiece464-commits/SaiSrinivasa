// Staff login using Firebase Authentication (email + password).
import { auth, isConfigured } from "./firebase-config.js";
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

export { isConfigured };

// Resolves with the logged-in user, or null if nobody is logged in.
export function currentUser() {
  if (!isConfigured) { return Promise.resolve(null); }
  return new Promise(function (resolve) {
    var first = true;
    var unsub = onAuthStateChanged(auth, function (user) {
      if (!first) { return; }
      first = false;
      resolve(user);
      if (typeof unsub === "function") { unsub(); }
    });
  });
}

export function login(email, password) {
  return signInWithEmailAndPassword(auth, String(email).trim(), password);
}

export function resetPassword(email) {
  return sendPasswordResetEmail(auth, String(email).trim());
}

export async function logout() {
  try { await signOut(auth); } catch (e) { /* ignore */ }
  window.location.href = "index.html";
}

// For protected pages: resolves with the user, or sends the visitor to the login page.
export async function requireLogin() {
  var user = await currentUser();
  if (!user) {
    window.location.replace("index.html");
    return new Promise(function () { /* never resolves; page is leaving */ });
  }
  // If the user logs out in another tab (or the session ends), go back to login.
  onAuthStateChanged(auth, function (u) {
    if (!u) { window.location.replace("index.html"); }
  });
  return user;
}

export function friendlyError(err) {
  switch (err && err.code) {
    case "auth/invalid-email":
      return "Enter a valid email address.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Invalid email or password.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a few minutes and try again.";
    case "auth/network-request-failed":
      return "Network error. Check your internet connection.";
    case "auth/user-disabled":
      return "This account has been disabled. Contact the shop owner.";
    default:
      return "Could not sign in. Please try again.";
  }
}
