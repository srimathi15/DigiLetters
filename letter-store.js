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
  writeBatch,
  Bytes,
  collection,
  documentId,
  getDocs,
  limit,
  orderBy,
  query,
  startAt,
  where,
} from "https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore-lite.js";

export const COLLECTION = "letters";
export const RECORD_VERSION = 1;
export const RECORD_VERSION_V2 = 2;
export const MAX_TEXT = 5000;
export const MAX_STICKERS = 30;
export const MAX_PHOTOS = 60;
export const MAX_MEDIA_DOCS = 80;
export const MAX_MEDIA_BYTES = 7000000; // 7 MB approved media budget
export const MAX_CHUNK_BYTES = 900000;  // 900 KB per chunk document limit
export const MEDIA_SEND_BLOCKED = false;
const TIMEOUT_MS = 25000;

export const FONTS = [
  "font-caveat", "font-apple", "font-shadows", "font-kalam",
  "font-dancing", "font-cedarville", "font-aurore",
  // offered on the desk since December 2026 (handwriting.js), with apple and aurore
  "font-beth", "font-nothing", "font-haviland", "font-squarepeg", "font-reenie", "font-typed",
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
export const TEXT_SIZES = ["small", "standard", "large", "s", "m", "l", "xl"];
export const MAX_NAME = 40;
export const MAX_LINE = 140;
export const TEXT_ALIGNS = ["left", "center", "right"];
export const ALLOWED_LAYOUTS = ["shared-scroll"];
// Maximum decoration Y coordinate allowed for shared-scroll layout.
// Keep in sync with MAX_DECORATION_Y_SHARED_SCROLL in sticker-canvas.js.
export const MAX_DECORATION_Y_SHARED_SCROLL = 10000;
export const MAX_DECORATION_Y_LEGACY = 900;
const ALLOWED_VOICE_MIMES = ["audio/webm", "audio/mp4", "audio/ogg"];

const DEFAULTS = {
  font: "font-caveat",
  paper: "assets/templates/Paper-plain.jpg",
  envelope: "kraft",
  seal: "red-floral",
};

// Only our own sticker images, e.g. assets/stickers/postage/stamp-bird.png
const MAX_VOICE_NAME = 28; // also maxlength of #voice-name in write.html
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

function cleanSticker(s, isSharedScroll = false) {
  if (!s || typeof s.file !== "string" || !STICKER_FILE.test(s.file)) return null;
  const hasValidOp = typeof s.opacity === "number" && Number.isFinite(s.opacity) && s.opacity >= 0.20 && s.opacity <= 1.00;
  const op = hasValidOp ? Math.round(s.opacity * 100) / 100 : 1;
  const maxY = isSharedScroll ? MAX_DECORATION_Y_SHARED_SCROLL : MAX_DECORATION_Y_LEGACY;
  return {
    file: s.file,
    name: typeof s.name === "string" ? s.name.slice(0, 60) : "",
    x: num(s.x, -300, 800, 0),
    y: num(s.y, -300, maxY, 0),
    width: num(s.width, 10, 600, 80),
    height: num(s.height, 10, 600, 80),
    rotation: num(s.rotation, -360, 360, 0),
    zIndex: num(s.zIndex, 20, 1000, 20),
    ...(op < 1 ? { opacity: op } : {}),
  };
}

// Keep in sync with photo-frames.js. "polaroid" is the default and is not stored.
const PHOTO_FRAMES = ["deckle", "corners", "tape"];

function cleanPhoto(p, isSharedScroll = false) {
  if (!p) return null;
  const id = typeof p.id === "string" ? p.id.slice(0, 64) : "";
  const w = num(p.width, 10, 600, 160);
  const h = num(p.height, 10, 800, Math.round(w * 845 / 648));
  const maxY = isSharedScroll ? MAX_DECORATION_Y_SHARED_SCROLL : MAX_DECORATION_Y_LEGACY;
  return {
    id,
    x: num(p.x, -300, 800, 80),
    y: num(p.y, -300, maxY, 90),
    width: w,
    height: h,
    rotation: num(p.rotation, -360, 360, 0),
    zIndex: num(p.zIndex, 20, 1000, 20),
    ...(PHOTO_FRAMES.includes(p.frame) ? { frame: p.frame } : {}),
    ...(p.photoDoc !== undefined ? { photoDoc: Math.max(0, Math.floor(Number(p.photoDoc) || 0)) } : {}),
    ...(p.thumbDoc !== undefined ? { thumbDoc: Math.max(0, Math.floor(Number(p.thumbDoc) || 0)) } : {}),
  };
}

function cleanVoice(v, isSharedScroll = false) {
  if (!v) return null;
  const rawMime = typeof v.mime === "string" ? v.mime.split(";")[0].trim().toLowerCase() : "";
  const mime = pick(rawMime, ALLOWED_VOICE_MIMES, null);
  if (!mime) return null;
  const w = num(v.width, 150, 450, 220);
  const h = num(v.height, 50, 400, Math.round(w * (210 / 470)));
  const maxY = isSharedScroll ? MAX_DECORATION_Y_SHARED_SCROLL : MAX_DECORATION_Y_LEGACY;
  return {
    mime,
    ...(cleanVoiceName(v.name) ? { name: cleanVoiceName(v.name) } : {}),
    duration: num(v.duration, 0, 180, 0),
    x: num(v.x, -300, 800, 256),
    y: num(v.y, -300, maxY, 30),
    width: w,
    height: h,
    rotation: num(v.rotation, -360, 360, 0),
    zIndex: num(v.zIndex, 20, 1000, 20),
    ...(v.voiceDoc !== undefined ? { voiceDoc: Math.max(0, Math.floor(Number(v.voiceDoc) || 0)) } : {}),
  };
}

/** A name typed on the envelope. undefined = not typed, so it is read from the
 *  letter's text; "" = left empty on purpose. */
function cleanName(value) {
  if (typeof value !== "string") return undefined;
  return value.replace(/[\p{Cc}\s]+/gu, " ").trim().slice(0, MAX_NAME).trim();
}

/** What the writer called the voice note; "" = not named. */
function cleanVoiceName(value) {
  return typeof value === "string" ? value.replace(/[\p{Cc}\s]+/gu, " ").trim().slice(0, MAX_VOICE_NAME).trim() : "";
}

/** Only the names that were typed, ready to be spread into a record. */
function typedNames(raw) {
  const to = cleanName(raw.to);
  const from = cleanName(raw.from);
  return { ...(to !== undefined ? { to } : {}), ...(from !== undefined ? { from } : {}) };
}

/** Make any letter-like object safe and in the exact stored shape.
 *  Used before saving and again after loading, so a hand-made record in
 *  the database can never inject other images, fonts or long text. */
export function cleanLetter(raw) {
  raw = raw || {};
  const layout = pick(raw.layout, ALLOWED_LAYOUTS, null);
  const isSharedScroll = layout === "shared-scroll";
  const stickers = (Array.isArray(raw.stickers) ? raw.stickers : [])
    .map((s) => cleanSticker(s, isSharedScroll))
    .filter(Boolean)
    .slice(0, MAX_STICKERS);
  const textSize = pick(raw.textSize, TEXT_SIZES, null);
  // how each line sits and its size, only when lines differ: one or two letters per line (handwriting.js)
  const text = typeof raw.text === "string" ? raw.text.slice(0, MAX_TEXT) : "";
  const aligns = typeof raw.aligns === "string" && /^[lcr]+$/i.test(raw.aligns) && [1, 2].includes(raw.aligns.length / text.split("\n").length) ? raw.aligns : "";
  const textAlign = pick(raw.textAlign, TEXT_ALIGNS, null);
  const base = {
    text,
    font: pick(raw.font, FONTS, DEFAULTS.font),
    paper: pick(raw.paper, PAPERS, DEFAULTS.paper),
    stickers,
    envelope: pick(raw.envelope, ENVELOPES, DEFAULTS.envelope),
    seal: pick(raw.seal, SEALS, DEFAULTS.seal),
    ...(textSize && textSize !== "standard" ? { textSize } : {}),
    ...(textAlign && textAlign !== "left" ? { textAlign } : {}),
    ...(aligns ? { aligns } : {}),
    ...(layout ? { layout } : {}),
    ...typedNames(raw),
  };
  const isV2 = raw.v === 2 || raw.media || (Array.isArray(raw.photos) && raw.photos.length > 0) || raw.voice;
  if (isV2) {
    const rawPhotos = (raw.media && Array.isArray(raw.media.photos)) ? raw.media.photos : raw.photos;
    const photos = (Array.isArray(rawPhotos) ? rawPhotos : [])
      .map((p) => cleanPhoto(p, isSharedScroll))
      .filter(Boolean)
      .slice(0, MAX_PHOTOS);
    const rawVoice = (raw.media && raw.media.voice) ? raw.media.voice : raw.voice;
    const voice = cleanVoice(rawVoice, isSharedScroll);
    const mediaDocs = typeof raw.mediaDocs === "number" ? Math.max(0, Math.floor(raw.mediaDocs)) : 0;
    const mediaBytes = typeof raw.mediaBytes === "number" ? Math.max(0, Math.floor(raw.mediaBytes)) : 0;
    return {
      v: RECORD_VERSION_V2,
      ...base,
      photos,
      ...(voice ? { voice } : {}),
      mediaDocs,
      mediaBytes,
    };
  }
  return {
    v: RECORD_VERSION,
    ...base,
  };
}

/** The letter on this device, plus the envelope and seal choices, and any settled media. */
export async function readSendable() {
  const letter = window.DigiLetter ? window.DigiLetter.readLetter() : {};
  let media = null;
  if (window.DigiMedia) {
    try {
      const snap = await window.DigiMedia.settled();
      if (snap && ((snap.photos && snap.photos.length > 0) || snap.voice)) {
        media = {
          photos: snap.photos || [],
          voice: snap.voice || null,
        };
      }
    } catch {
      media = null;
    }
  }
  const base = {
    ...letter,
    envelope: localStorage.getItem("envelopeColour"),
    seal: localStorage.getItem("sealDesign"),
    layout: localStorage.getItem("letterLayout") || "shared-scroll",
  };
  if (media && (media.photos.length > 0 || media.voice)) {
    const cleaned = cleanLetter({
      ...base,
      v: RECORD_VERSION_V2,
      photos: media.photos,
      voice: media.voice,
    });
    return {
      ...cleaned,
      media, // preserve binary Blobs for saving
    };
  }
  return cleanLetter({
    ...base,
    v: RECORD_VERSION,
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
  if (err && err.code && ["offline", "timeout", "refused", "invalid", "media-pending", "failed"].includes(err.code)) return err;
  if (!navigator.onLine) return storeError("offline", "No internet connection", err);
  const code = err && err.code;
  if (code === "permission-denied") return storeError("refused", "Firebase refused the letter", err);
  if (code === "deadline-exceeded") return storeError("timeout", "Firebase did not answer in time", err);
  return storeError("failed", (err && err.message) || "Something went wrong", err);
}

/* ---------- public ---------- */

/** Save a letter once. Returns its new ID. */
export async function saveLetter(record, options = {}) {
  const letter = cleanLetter(record);
  const media = record && record.media;
  const hasPhotos = Boolean(media && Array.isArray(media.photos) && media.photos.length > 0);
  const hasVoice = Boolean(media && media.voice && media.voice.blob);
  const hasMedia = hasPhotos || hasVoice;

  if (!letter.text.trim() && letter.stickers.length === 0 && !hasMedia) {
    throw storeError("invalid", "The letter is empty");
  }
  if (!navigator.onLine) throw storeError("offline", "No internet connection");

  // Keep media sending blocked while budget decision is unresolved
  if (hasMedia && MEDIA_SEND_BLOCKED && !options.bypassBlock) {
    throw storeError("media-pending", "Media sending is paused while the request-size budget is resolved.");
  }

  const id = newLetterId();

  // v1 text/stickers letter save
  if (!hasMedia) {
    try {
      await withTimeout(
        setDoc(doc(db, COLLECTION, id), {
          v: RECORD_VERSION,
          text: letter.text,
          font: letter.font,
          paper: letter.paper,
          stickers: letter.stickers,
          ...(letter.textSize ? { textSize: letter.textSize } : {}),
          ...(letter.textAlign ? { textAlign: letter.textAlign } : {}),
    ...(letter.aligns ? { aligns: letter.aligns } : {}),
          ...(letter.layout ? { layout: letter.layout } : {}),
          ...typedNames(letter),
          envelope: letter.envelope,
          seal: letter.seal,
          createdAt: serverTimestamp(),
        })
      );
      return id;
    } catch (err) {
      throw translate(err);
    }
  }

  // v2 letter with media chunks
  const chunkDocs = [];
  let totalBytes = 0;
  let nextDocIndex = 0;

  const serializedPhotos = [];
  if (hasPhotos) {
    for (const p of media.photos) {
      if (!p || !p.blob) continue;
      const fullBuf = await p.blob.arrayBuffer();
      const fullBytes = new Uint8Array(fullBuf);
      if (fullBytes.byteLength === 0 || fullBytes.byteLength > MAX_CHUNK_BYTES) {
        throw storeError("invalid", `Photo chunk size (${fullBytes.byteLength}) exceeds limit of ${MAX_CHUNK_BYTES} bytes`);
      }
      totalBytes += fullBytes.byteLength;
      const photoDocId = nextDocIndex++;
      chunkDocs.push([photoDocId, { kind: "photo", data: Bytes.fromUint8Array(fullBytes) }]);

      const thumbBlob = p.thumb || p.blob;
      const thumbBuf = await thumbBlob.arrayBuffer();
      const thumbBytes = new Uint8Array(thumbBuf);
      if (thumbBytes.byteLength === 0 || thumbBytes.byteLength > MAX_CHUNK_BYTES) {
        throw storeError("invalid", `Thumbnail chunk size (${thumbBytes.byteLength}) exceeds limit of ${MAX_CHUNK_BYTES} bytes`);
      }
      totalBytes += thumbBytes.byteLength;
      const thumbDocId = nextDocIndex++;
      chunkDocs.push([thumbDocId, { kind: "thumb", data: Bytes.fromUint8Array(thumbBytes) }]);

      const cleanedP = cleanPhoto({
        ...p,
        photoDoc: photoDocId,
        thumbDoc: thumbDocId,
      });
      if (cleanedP) serializedPhotos.push(cleanedP);
    }
  }

  let serializedVoice = null;
  if (hasVoice) {
    const v = media.voice;
    const voiceBuf = await v.blob.arrayBuffer();
    const voiceBytes = new Uint8Array(voiceBuf);
    if (voiceBytes.byteLength === 0 || voiceBytes.byteLength > MAX_CHUNK_BYTES) {
      throw storeError("invalid", `Voice chunk size (${voiceBytes.byteLength}) exceeds limit of ${MAX_CHUNK_BYTES} bytes`);
    }
    totalBytes += voiceBytes.byteLength;
    const voiceDocId = nextDocIndex++;
    chunkDocs.push([voiceDocId, { kind: "voice", data: Bytes.fromUint8Array(voiceBytes) }]);
    serializedVoice = cleanVoice({
      ...v,
      voiceDoc: voiceDocId,
    });
  }

  if (totalBytes > MAX_MEDIA_BYTES) {
    throw storeError("invalid", `Total media size (${(totalBytes / 1000000).toFixed(2)} MB) exceeds the ${Math.round(MAX_MEDIA_BYTES / 1000000)} MB budget. Reduce media before sending.`);
  }
  if (chunkDocs.length > MAX_MEDIA_DOCS) {
    throw storeError("invalid", `Total media docs (${chunkDocs.length}) exceeds limit of ${MAX_MEDIA_DOCS}`);
  }

  const parentDoc = {
    v: RECORD_VERSION_V2,
    text: letter.text,
    font: letter.font,
    paper: letter.paper,
    stickers: letter.stickers,
    ...(letter.textSize ? { textSize: letter.textSize } : {}),
    ...(letter.textAlign ? { textAlign: letter.textAlign } : {}),
    ...(letter.aligns ? { aligns: letter.aligns } : {}),
    ...(letter.layout ? { layout: letter.layout } : {}),
    ...typedNames(letter),
    envelope: letter.envelope,
    seal: letter.seal,
    createdAt: serverTimestamp(),
    photos: serializedPhotos,
    ...(serializedVoice ? { voice: serializedVoice } : {}),
    mediaDocs: chunkDocs.length,
    mediaBytes: totalBytes,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, COLLECTION, id), parentDoc);
    for (const [docIndex, chunk] of chunkDocs) {
      batch.set(doc(db, COLLECTION, id, "media", String(docIndex)), chunk);
    }
    await withTimeout(batch.commit());
    return id;
  } catch (err) {
    throw translate(err);
  }
}

/** Load a letter by ID. Returns the cleaned letter, or null if there is no
 *  letter with that ID. Reconstructs media Blobs for v2 letters. */
export async function loadLetter(id) {
  if (!isLetterId(id)) throw storeError("invalid", "That is not a DigiLetters link");
  if (!navigator.onLine) throw storeError("offline", "No internet connection");
  try {
    const snap = await withTimeout(getDoc(doc(db, COLLECTION, id)));
    if (!snap.exists()) return null;
    const data = snap.data();
    const created = data.createdAt && data.createdAt.toDate ? data.createdAt.toDate() : null;
    const letter = cleanLetter(data);

    // v1 letter or letters without media docs
    if (letter.v !== 2 || !letter.mediaDocs) {
      return { id, ...letter, createdAt: created, media: null };
    }

    // v2 letter: fetch media subcollection docs
    const mediaDocCount = Math.min(Number(letter.mediaDocs) || 0, MAX_MEDIA_DOCS);
    const mediaChunks = {};

    if (mediaDocCount > 0) {
      const fetches = Array.from({ length: mediaDocCount }, async (_, i) => {
        const mSnap = await withTimeout(getDoc(doc(db, COLLECTION, id, "media", String(i))));
        if (!mSnap.exists()) {
          throw storeError("failed", `Missing media document ${i}`);
        }
        return [i, mSnap.data()];
      });
      const results = await Promise.all(fetches);
      for (const [i, d] of results) {
        mediaChunks[i] = d;
      }
    }

    // Reconstruct photos
    const photos = (letter.photos || []).map((p) => {
      const pDoc = mediaChunks[p.photoDoc];
      const tDoc = mediaChunks[p.thumbDoc];
      if (!pDoc || !pDoc.data || typeof pDoc.data.toUint8Array !== "function") return null;
      const fullBlob = new Blob([pDoc.data.toUint8Array()], { type: "image/webp" });
      const thumbBlob = (tDoc && tDoc.data && typeof tDoc.data.toUint8Array === "function")
        ? new Blob([tDoc.data.toUint8Array()], { type: "image/webp" })
        : fullBlob;
      return {
        id: p.id,
        blob: fullBlob,
        thumb: thumbBlob,
        x: p.x,
        y: p.y,
        width: p.width,
        height: p.height,
        rotation: p.rotation,
        zIndex: p.zIndex,
        ...(p.frame ? { frame: p.frame } : {}),
      };
    }).filter(Boolean);

    // Reconstruct voice
    let voice = null;
    if (letter.voice && letter.voice.voiceDoc !== undefined) {
      const vDoc = mediaChunks[letter.voice.voiceDoc];
      if (vDoc && vDoc.data && typeof vDoc.data.toUint8Array === "function") {
        const mime = letter.voice.mime || "audio/webm";
        const voiceBlob = new Blob([vDoc.data.toUint8Array()], { type: mime });
        voice = {
          blob: voiceBlob,
          mime,
          duration: letter.voice.duration || 0,
          ...(letter.voice.name ? { name: letter.voice.name } : {}),
          x: letter.voice.x,
          y: letter.voice.y,
          width: letter.voice.width,
          height: letter.voice.height,
          rotation: letter.voice.rotation,
          zIndex: letter.voice.zIndex,
        };
      }
    }

    const media = (photos.length > 0 || voice) ? { photos, voice } : null;
    return {
      id,
      ...letter,
      media,
      createdAt: created,
    };
  } catch (err) {
    throw translate(err);
  }
}

/* ---------- the personal column (home page) ---------- */

/** Leave a line for someone. Nobody can read it until the owner approves it. */
export async function leaveLine(to, text) {
  const name = cleanName(cleanName(to)?.replace(/^to\s+/i, ""));
  const words = (typeof text === "string" ? text : "").replace(/[\p{Cc}\s]+/gu, " ").trim().slice(0, MAX_LINE).trim();
  if (!name || !words) throw storeError("invalid", "The line is empty");
  if (!navigator.onLine) throw storeError("offline", "No internet connection");
  try {
    await withTimeout(setDoc(doc(db, "lines", newLetterId()), {
      to: name,
      text: words,
      pick: Math.random() || 0.5, // the rules want a fraction, and 0 is saved as a whole number
      shown: false,
      createdAt: serverTimestamp(),
    }));
  } catch (err) {
    throw translate(err);
  }
}

/** Up to three approved lines from a random place: [{ id, to, text }]. The IDs are
 *  random, so starting at a random ID is a random pick, and needs no index. */
export async function readLines() {
  if (!navigator.onLine) throw storeError("offline", "No internet connection");
  const ask = (...from) => withTimeout(getDocs(query(
    collection(db, "lines"), where("shown", "==", true), orderBy(documentId()), ...from, limit(3)
  )));
  try {
    const found = new Map();
    const add = (snap) => snap.docs.forEach((d) => {
      const { to, text } = d.data();
      if (typeof to === "string" && typeof text === "string") found.set(d.id, { id: d.id, to: to.slice(0, MAX_NAME), text: text.slice(0, MAX_LINE) });
    });
    add(await ask(startAt(newLetterId())));
    if (found.size < 3) add(await ask()); // near the end: go round to the beginning
    return [...found.values()];
  } catch (err) {
    throw translate(err);
  }
}

window.DigiLetterStore = {
  saveLetter,
  loadLetter,
  readSendable,
  cleanLetter,
  cleanSticker,
  cleanPhoto,
  cleanVoice,
  isLetterId,
  newLetterId,
  MAX_MEDIA_BYTES,
  MAX_CHUNK_BYTES,
  MEDIA_SEND_BLOCKED,
  TEXT_SIZES,
  TEXT_ALIGNS,
  ALLOWED_LAYOUTS,
  MAX_DECORATION_Y_SHARED_SCROLL,
  MAX_DECORATION_Y_LEGACY,
};
document.dispatchEvent(new CustomEvent("letter-store-ready"));
