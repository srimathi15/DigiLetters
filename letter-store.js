/**
 * DigiLetters — letter store (Firestore)
 *
 * One letter = one document in the `letters` collection, saved once and
 * never changed. The document ID is a random UUID, so a letter can only be
 * found by someone who has its link.
 *
 *   const id = await DigiLetterStore.saveLetter(record);   // returns the ID
 *   const letter = await DigiLetterStore.loadLetter(id);   // null if not found
 *   DigiLetterStore.readSendable()                         // record from this device
 *
 * Errors thrown by saveLetter / loadLetter have a `code`:
 *   "offline"  the device has no connection
 *   "timeout"  Firebase did not answer in time
 *   "refused"  the security rules said no (bad shape, too big, already exists)
 *   "invalid"  the letter is empty or the ID is not a DigiLetters ID
 *   "failed"   anything else
 *
 * The shape below must match firestore.rules. Change both together.
 *
 * Classic (non-module) scripts can use window.DigiLetterStore once the
 * "letter-store-ready" event has fired on document.
 */
import { db } from "./firebase.js";
import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore-lite.js";

export const COLLECTION = "letters";
export const RECORD_VERSION = 1;
export const MAX_TEXT = 5000;
export const MAX_STICKERS = 30;
const TIMEOUT_MS = 15000;

export const FONTS = [
  "font-caveat", "font-apple", "font-shadows", "font-kalam",
  "font-dancing", "font-cedarville", "font-aurore",
];
export const PAPERS = [
  "assets/templates/Paper-plain.jpg",
  "assets/templates/Paper-speckled.jpg",
  "assets/templates/Paper-floral.jpg",
  "assets/templates/Paper-ornate.jpg",
  "assets/templates/Paper-blotchy.jpg",
  "assets/templates/Paper-crumpled.jpg",
];
export const ENVELOPES = ["kraft", "ivory", "sage"];
export const SEALS = ["red-floral", "quill", "gold-wheat", "green-moon"];

const DEFAULTS = {
  font: "font-caveat",
  paper: "assets/templates/Paper-plain.jpg",
  envelope: "kraft",
  seal: "red-floral",
};

// Only our own sticker images, e.g. assets/stickers/postage/stamp-bird.png
const STICKER_FILE = /^assets\/stickers\/(?:[a-z0-9-]+\/)?[a-z0-9-]+\.png$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/* ---------- helpers ---------- */

function storeError(code, message, cause) {
  const err = new Error(message);
  err.code = code;
  if (cause) err.cause = cause;
  return err;
}

function pick(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

function num(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.min(max, Math.max(min, n)) * 100) / 100;
}

/** A version 4 UUID. Works on plain http too (for example a phone on your
 *  Wi-Fi), where crypto.randomUUID is not available. */
export function newLetterId() {
  if (window.isSecureContext && crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function isLetterId(id) {
  return typeof id === "string" && UUID.test(id);
}

function cleanSticker(s) {
  if (!s || typeof s.file !== "string" || !STICKER_FILE.test(s.file)) return null;
  return {
    file: s.file,
    name: typeof s.name === "string" ? s.name.slice(0, 60) : "",
    x: num(s.x, -300, 800, 0),
    y: num(s.y, -300, 900, 0),
    width: num(s.width, 10, 600, 80),
    height: num(s.height, 10, 600, 80),
    rotation: num(s.rotation, -360, 360, 0),
  };
}

/** Make any letter-like object safe and in the exact stored shape.
 *  Used before saving and again after loading, so a hand-made record in
 *  the database can never inject other images, fonts or long text. */
export function cleanLetter(raw) {
  raw = raw || {};
  const stickers = (Array.isArray(raw.stickers) ? raw.stickers : [])
    .map(cleanSticker)
    .filter(Boolean)
    .slice(0, MAX_STICKERS);
  return {
    text: typeof raw.text === "string" ? raw.text.slice(0, MAX_TEXT) : "",
    font: pick(raw.font, FONTS, DEFAULTS.font),
    paper: pick(raw.paper, PAPERS, DEFAULTS.paper),
    stickers,
    envelope: pick(raw.envelope, ENVELOPES, DEFAULTS.envelope),
    seal: pick(raw.seal, SEALS, DEFAULTS.seal),
  };
}

/** The letter on this device, plus the envelope and seal choices. */
export function readSendable() {
  const letter = window.DigiLetter ? window.DigiLetter.readLetter() : {};
  return cleanLetter({
    ...letter,
    envelope: localStorage.getItem("envelopeColour"),
    seal: localStorage.getItem("sealDesign"),
  });
}

function withTimeout(promise) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(storeError("timeout", "Firebase did not answer in time")), TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function translate(err) {
  if (err && err.code && ["offline", "timeout", "refused", "invalid", "failed"].includes(err.code)) return err;
  if (!navigator.onLine) return storeError("offline", "No internet connection", err);
  const code = err && err.code;
  if (code === "permission-denied") return storeError("refused", "Firebase refused the letter", err);
  if (code === "deadline-exceeded") return storeError("timeout", "Firebase did not answer in time", err);
  return storeError("failed", (err && err.message) || "Something went wrong", err);
}

/* ---------- public ---------- */

/** Save a letter once. Returns its new ID. */
export async function saveLetter(record) {
  const letter = cleanLetter(record);
  if (!letter.text.trim() && letter.stickers.length === 0) {
    throw storeError("invalid", "The letter is empty");
  }
  if (!navigator.onLine) throw storeError("offline", "No internet connection");
  const id = newLetterId();
  try {
    await withTimeout(
      setDoc(doc(db, COLLECTION, id), {
        v: RECORD_VERSION,
        ...letter,
        createdAt: serverTimestamp(),
      })
    );
    return id;
  } catch (err) {
    throw translate(err);
  }
}

/** Load a letter by ID. Returns the cleaned letter, or null if there is no
 *  letter with that ID. */
export async function loadLetter(id) {
  if (!isLetterId(id)) throw storeError("invalid", "That is not a DigiLetters link");
  if (!navigator.onLine) throw storeError("offline", "No internet connection");
  try {
    const snap = await withTimeout(getDoc(doc(db, COLLECTION, id)));
    if (!snap.exists()) return null;
    const data = snap.data();
    const letter = cleanLetter(data);
    const created = data.createdAt && data.createdAt.toDate ? data.createdAt.toDate() : null;
    return { id, ...letter, createdAt: created };
  } catch (err) {
    throw translate(err);
  }
}

window.DigiLetterStore = { saveLetter, loadLetter, readSendable, cleanLetter, isLetterId, newLetterId };
document.dispatchEvent(new CustomEvent("letter-store-ready"));
