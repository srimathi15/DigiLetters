/**
 * DigiLetters — Firebase connection
 *
 * The one place that knows about the Firebase project. Other files import
 * `db` from here and never call initializeApp themselves.
 *
 * These config values are not secrets: every Firebase website sends them to
 * the browser. What protects the letters is firestore.rules (published in the
 * Firebase console).
 *
 * We load Firestore Lite straight from Google's CDN: it can save and read
 * single documents, which is all DigiLetters needs, and it is about a quarter
 * of the size of full Firestore. Analytics is deliberately not loaded:
 * DigiLetters has no tracking.
 */
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.0.0/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore-lite.js";

const firebaseConfig = {
  apiKey: "AIzaSyCv_aiHfiJtfmpy60dYAhw5HHYAo3LgvmU",
  authDomain: "digiletters-ed886.firebaseapp.com",
  projectId: "digiletters-ed886",
  storageBucket: "digiletters-ed886.firebasestorage.app",
  messagingSenderId: "777338885052",
  appId: "1:777338885052:web:d27544224dd69a3a4b11b9",
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
