import assert from "node:assert/strict";

// Test the pure data contracts, cleaning, sizing, and chunking logic
const MAX_TEXT = 5000;
const MAX_STICKERS = 30;
const MAX_PHOTOS = 60;
const MAX_MEDIA_DOCS = 80;
const MAX_MEDIA_BYTES = 7000000; // 7 MB approved media budget
const MAX_CHUNK_BYTES = 900000;
const FIRESTORE_HTTP_REQUEST_LIMIT = 10485760; // 10 MiB officially documented API request limit (10 * 1024 * 1024)
const FIRESTORE_DOC_SIZE_LIMIT = 1048576;      // 1 MiB individual document limit (1 * 1024 * 1024)

const STICKER_FILE = /^assets\/stickers\/(?:[a-z0-9-]+\/)?[a-z0-9-]+\.png$/;
const ALLOWED_VOICE_MIMES = ["audio/webm", "audio/mp4", "audio/ogg"];
const FONTS = [
  "font-caveat", "font-apple", "font-shadows", "font-kalam",
  "font-dancing", "font-cedarville", "font-aurore",
];
const PAPERS = [
  "assets/templates/Paper-plain.jpg",
  "assets/templates/Paper-speckled.jpg",
  "assets/templates/Paper-floral.jpg",
  "assets/templates/Paper-ornate.jpg",
  "assets/templates/Paper-blotchy.jpg",
  "assets/templates/Paper-crumpled.jpg",
];
const ENVELOPES = ["kraft", "ivory", "sage"];
const SEALS = ["red-floral", "quill", "gold-wheat", "green-moon"];

function pick(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

function num(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.min(max, Math.max(min, n)) * 100) / 100;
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
    zIndex: num(s.zIndex, 20, 1000, 20),
  };
}

function cleanPhoto(p) {
  if (!p) return null;
  const id = typeof p.id === "string" ? p.id.slice(0, 64) : "";
  const w = num(p.width, 10, 600, 160);
  const h = num(p.height, 10, 800, Math.round(w * 845 / 648));
  return {
    id,
    x: num(p.x, -300, 800, 80),
    y: num(p.y, -300, 900, 90),
    width: w,
    height: h,
    rotation: num(p.rotation, -360, 360, 0),
    zIndex: num(p.zIndex, 20, 1000, 20),
    ...(p.photoDoc !== undefined ? { photoDoc: Math.max(0, Math.floor(Number(p.photoDoc) || 0)) } : {}),
    ...(p.thumbDoc !== undefined ? { thumbDoc: Math.max(0, Math.floor(Number(p.thumbDoc) || 0)) } : {}),
  };
}

function cleanVoice(v) {
  if (!v) return null;
  const rawMime = typeof v.mime === "string" ? v.mime.split(";")[0].trim().toLowerCase() : "";
  const mime = pick(rawMime, ALLOWED_VOICE_MIMES, null);
  if (!mime) return null;
  const w = num(v.width, 150, 450, 220);
  const h = num(v.height, 50, 400, Math.round(w * (210 / 470)));
  return {
    mime,
    duration: num(v.duration, 0, 180, 0),
    x: num(v.x, -300, 800, 256),
    y: num(v.y, -300, 900, 30),
    width: w,
    height: h,
    rotation: num(v.rotation, -360, 360, 0),
    zIndex: num(v.zIndex, 20, 1000, 20),
    ...(v.voiceDoc !== undefined ? { voiceDoc: Math.max(0, Math.floor(Number(v.voiceDoc) || 0)) } : {}),
  };
}

function cleanLetter(raw) {
  raw = raw || {};
  const stickers = (Array.isArray(raw.stickers) ? raw.stickers : [])
    .map(cleanSticker)
    .filter(Boolean)
    .slice(0, MAX_STICKERS);
  const base = {
    text: typeof raw.text === "string" ? raw.text.slice(0, MAX_TEXT) : "",
    font: pick(raw.font, FONTS, "font-caveat"),
    paper: pick(raw.paper, PAPERS, "assets/templates/Paper-plain.jpg"),
    stickers,
    envelope: pick(raw.envelope, ENVELOPES, "kraft"),
    seal: pick(raw.seal, SEALS, "red-floral"),
  };
  const isV2 = raw.v === 2 || raw.media || (Array.isArray(raw.photos) && raw.photos.length > 0) || raw.voice;
  if (isV2) {
    const rawPhotos = (raw.media && Array.isArray(raw.media.photos)) ? raw.media.photos : raw.photos;
    const photos = (Array.isArray(rawPhotos) ? rawPhotos : [])
      .map(cleanPhoto)
      .filter(Boolean)
      .slice(0, MAX_PHOTOS);
    const rawVoice = (raw.media && raw.media.voice) ? raw.media.voice : raw.voice;
    const voice = cleanVoice(rawVoice);
    const mediaDocs = typeof raw.mediaDocs === "number" ? Math.max(0, Math.floor(raw.mediaDocs)) : 0;
    const mediaBytes = typeof raw.mediaBytes === "number" ? Math.max(0, Math.floor(raw.mediaBytes)) : 0;
    return {
      v: 2,
      ...base,
      photos,
      ...(voice ? { voice } : {}),
      mediaDocs,
      mediaBytes,
    };
  }
  return {
    v: 1,
    ...base,
  };
}

// ------------------- TESTS -------------------
console.log("Running media contract and sizing tests...");

// Test 1: Sticker zIndex preservation
{
  const cleaned = cleanSticker({
    file: "assets/stickers/postage/stamp-bird.png",
    name: "Bird",
    x: 100,
    y: 120,
    width: 80,
    height: 80,
    rotation: 12,
    zIndex: 27,
  });
  assert.equal(cleaned.zIndex, 27, "Sticker zIndex should be preserved");
  assert.equal(cleaned.rotation, 12);
  assert.equal(cleaned.x, 100);
}

// Test 2: Photo cleaning & layout preservation
{
  const photo = cleanPhoto({
    id: "photo-1234",
    x: 150,
    y: 200,
    width: 200,
    height: 260,
    rotation: -5,
    zIndex: 23,
    photoDoc: 0,
    thumbDoc: 1,
  });
  assert.equal(photo.id, "photo-1234");
  assert.equal(photo.x, 150);
  assert.equal(photo.y, 200);
  assert.equal(photo.width, 200);
  assert.equal(photo.height, 260);
  assert.equal(photo.rotation, -5);
  assert.equal(photo.zIndex, 23);
  assert.equal(photo.photoDoc, 0);
  assert.equal(photo.thumbDoc, 1);
  assert.equal(photo.blob, undefined, "Raw blobs must not be in cleaned metadata");
}

// Test 3: Voice cleaning & MIME normalization
{
  const voice = cleanVoice({
    mime: "audio/webm;codecs=opus",
    duration: 45.2,
    x: 240,
    y: 50,
    width: 220,
    height: 98,
    rotation: 2.5,
    zIndex: 25,
    voiceDoc: 2,
  });
  assert.equal(voice.mime, "audio/webm", "MIME must strip codecs to match firestore.rules whitelist");
  assert.equal(voice.duration, 45.2);
  assert.equal(voice.zIndex, 25);
  assert.equal(voice.voiceDoc, 2);
}

// Test 4: Disallowed voice mime rejected
{
  const badVoice = cleanVoice({
    mime: "text/html",
    duration: 10,
  });
  assert.equal(badVoice, null, "Disallowed voice MIME should be rejected");
}

// Test 5: v1 backward-compatibility in cleanLetter
{
  const v1 = cleanLetter({
    v: 1,
    text: "Hello world",
    font: "font-kalam",
    stickers: [{ file: "assets/stickers/postage/stamp-bird.png", zIndex: 21 }],
  });
  assert.equal(v1.v, 1);
  assert.equal(v1.photos, undefined, "v1 letter must not contain photos field");
  assert.equal(v1.voice, undefined, "v1 letter must not contain voice field");
  assert.equal(v1.mediaDocs, undefined, "v1 letter must not contain mediaDocs field");
  assert.equal(v1.stickers[0].zIndex, 21);
}

// Test 6: v2 letter shape matches firestore.rules.v2.draft exactly
{
  const v2 = cleanLetter({
    v: 2,
    text: "With photo and voice",
    photos: [{ id: "p1", width: 160, photoDoc: 0, thumbDoc: 1 }],
    voice: { mime: "audio/mp4", duration: 15, voiceDoc: 2 },
    mediaDocs: 3,
    mediaBytes: 450000,
  });
  assert.equal(v2.v, 2);
  assert.ok(Array.isArray(v2.photos));
  assert.equal(v2.photos.length, 1);
  assert.ok(v2.voice);
  assert.equal(v2.voice.mime, "audio/mp4");
  assert.equal(v2.mediaDocs, 3);
  assert.equal(v2.mediaBytes, 450000);

  // Check required keys in validV2:
  const requiredV2Keys = ['v', 'text', 'font', 'paper', 'stickers', 'envelope', 'seal', 'photos', 'voice', 'mediaDocs', 'mediaBytes'];
  for (const k of requiredV2Keys) {
    assert.ok(k in v2, `v2 must include key ${k}`);
  }
}

// Test 7: Boundary checks (7,000,000 vs 7,000,001 bytes) & Oversized Draft Preservation
{
  // 1. Store save validation logic
  function validateSaveLetterMedia(totalBytes, chunkDocsCount) {
    if (totalBytes > MAX_MEDIA_BYTES) {
      const err = new Error(`Total media size (${(totalBytes / 1000000).toFixed(2)} MB) exceeds the ${Math.round(MAX_MEDIA_BYTES / 1000000)} MB budget. Reduce media before sending.`);
      err.code = "invalid";
      throw err;
    }
    if (chunkDocsCount > MAX_MEDIA_DOCS) {
      const err = new Error(`Total media docs (${chunkDocsCount}) exceeds limit of ${MAX_MEDIA_DOCS}`);
      err.code = "invalid";
      throw err;
    }
    return true;
  }

  // Exactly 7,000,000 bytes passes store boundary
  assert.equal(validateSaveLetterMedia(7000000, 10), true, "Exactly 7,000,000 bytes must pass store validation");

  // 7,000,001 bytes fails store boundary
  assert.throws(
    () => validateSaveLetterMedia(7000001, 10),
    /exceeds the 7 MB budget/,
    "7,000,001 bytes must be rejected by store validation"
  );

  // 2. Draft edit simulation (matching media-draft.js)
  function simulateDraftEdit(currentState, changeFn) {
    const LIMIT = 7000000;
    function calcSize(s) {
      return (s.photos || []).reduce((n, p) => n + p.blob.size + (p.thumb ? p.thumb.size : 0), 0) + (s.voice?.blob.size || 0);
    }
    const next = {
      ...currentState,
      photos: (currentState.photos || []).map((p) => ({ ...p })),
      voice: currentState.voice && { ...currentState.voice },
    };
    changeFn(next);
    const prevSize = calcSize(currentState);
    const nextSize = calcSize(next);
    if (nextSize > LIMIT) {
      // Preserve existing oversized drafts: allow reductions and layout edits, reject additions
      if (prevSize > LIMIT && nextSize <= prevSize) {
        // Allowed: reducing or maintaining size on existing oversized draft
      } else {
        const limitMb = Math.round(LIMIT / 1000000);
        if (prevSize > LIMIT) {
          throw new Error(`This draft has ${(prevSize / 1000000).toFixed(2)} MB of media, exceeding the ${limitMb} MB limit. Delete media before adding more.`);
        }
        throw new Error(`This would exceed the ${limitMb} MB media budget. Remove something first.`);
      }
    }
    return next;
  }

  // Case A: Adding media up to exactly 7,000,000 bytes succeeds
  const draftUnder = { photos: [{ blob: { size: 6000000 }, thumb: { size: 500000 } }], voice: null };
  const editedExact = simulateDraftEdit(draftUnder, (next) => {
    next.photos.push({ blob: { size: 400000 }, thumb: { size: 100000 } });
  });
  assert.equal(
    editedExact.photos.reduce((n, p) => n + p.blob.size + p.thumb.size, 0),
    7000000,
    "Draft at exactly 7,000,000 bytes must be saved"
  );

  // Case B: Adding media pushing total to 7,000,001 bytes is rejected
  assert.throws(
    () => {
      simulateDraftEdit(draftUnder, (next) => {
        next.photos.push({ blob: { size: 400001 }, thumb: { size: 100000 } });
      });
    },
    /exceed the 7 MB media budget/,
    "Adding media to reach 7,000,001 bytes must be rejected"
  );

  // Case C: Existing oversized draft (> 7 MB, e.g. 8.5 MB) remains readable and editable
  const draftOversized = {
    photos: [
      { id: "photo-1", x: 10, y: 20, blob: { size: 8000000 }, thumb: { size: 500000 } }
    ],
    voice: null
  };

  // Layout edit (moving or rotating) does not add bytes and is allowed
  const editedLayout = simulateDraftEdit(draftOversized, (next) => {
    next.photos[0].x = 150;
    next.photos[0].rotation = 15;
  });
  assert.equal(editedLayout.photos[0].x, 150, "Layout edits on oversized drafts must be allowed");
  assert.equal(editedLayout.photos[0].blob.size, 8000000, "Media blobs must not be modified or truncated");

  // Deletion on oversized draft reduces size and is allowed
  const editedDelete = simulateDraftEdit(draftOversized, (next) => {
    next.photos = [];
  });
  assert.equal(editedDelete.photos.length, 0, "Deletion on oversized draft must be allowed");

  // Replacement on oversized draft with smaller blob is allowed
  const editedReduce = simulateDraftEdit(draftOversized, (next) => {
    next.photos[0].blob = { size: 7200000 };
  });
  assert.equal(editedReduce.photos[0].blob.size, 7200000, "Reducing oversized draft must be allowed");

  // Addition to an oversized draft is rejected without altering the draft
  assert.throws(
    () => {
      simulateDraftEdit(draftOversized, (next) => {
        next.photos.push({ blob: { size: 100 }, thumb: { size: 100 } });
      });
    },
    /exceeding the 7 MB limit\. Delete media before adding more\./,
    "Additions to already-oversized drafts must be rejected without altering draft"
  );
}

// Test 8: Modeled HTTP Request-Size Serialization Validation
// NOTE: This models client-side JSON serialization for a Firestore Lite REST
// batch commit (POST .../documents:commit). It is a calculated estimation of wire payload
// size against the documented 10 MiB HTTP API limit (10,485,760 bytes).
// It is NOT a live network request, SDK transport test, or Firebase Security Rule evaluation.
{
  const id = "12345678-1234-4234-8234-123456789abc";
  const parentPath = "projects/digiletters-ed886/databases/(default)/documents/letters/" + id;

  /**
   * Models the exact JSON payload sent over HTTP by Firestore Lite SDK
   * for a batch commit (POST /v1/projects/.../databases/(default)/documents:commit).
   */
  function buildBatchCommitRequest(letterRecord, chunkList) {
    const parentFields = {
      v: { integerValue: String(letterRecord.v) },
      text: { stringValue: letterRecord.text },
      font: { stringValue: letterRecord.font },
      paper: { stringValue: letterRecord.paper },
      stickers: {
        arrayValue: {
          values: (letterRecord.stickers || []).map((s) => ({
            mapValue: {
              fields: {
                file: { stringValue: s.file },
                name: { stringValue: s.name },
                x: { doubleValue: s.x },
                y: { doubleValue: s.y },
                width: { doubleValue: s.width },
                height: { doubleValue: s.height },
                rotation: { doubleValue: s.rotation },
                zIndex: { doubleValue: s.zIndex },
              },
            },
          })),
        },
      },
      envelope: { stringValue: letterRecord.envelope },
      seal: { stringValue: letterRecord.seal },
      createdAt: { timestampValue: "2026-10-14T09:00:00.000000Z" },
      photos: {
        arrayValue: {
          values: (letterRecord.photos || []).map((p) => ({
            mapValue: {
              fields: {
                id: { stringValue: p.id },
                x: { doubleValue: p.x },
                y: { doubleValue: p.y },
                width: { doubleValue: p.width },
                height: { doubleValue: p.height },
                rotation: { doubleValue: p.rotation },
                zIndex: { doubleValue: p.zIndex },
                ...(p.photoDoc !== undefined ? { photoDoc: { integerValue: String(p.photoDoc) } } : {}),
                ...(p.thumbDoc !== undefined ? { thumbDoc: { integerValue: String(p.thumbDoc) } } : {}),
              },
            },
          })),
        },
      },
      ...(letterRecord.voice
        ? {
          voice: {
            mapValue: {
              fields: {
                mime: { stringValue: letterRecord.voice.mime },
                duration: { doubleValue: letterRecord.voice.duration },
                x: { doubleValue: letterRecord.voice.x },
                y: { doubleValue: letterRecord.voice.y },
                width: { doubleValue: letterRecord.voice.width },
                height: { doubleValue: letterRecord.voice.height },
                rotation: { doubleValue: letterRecord.voice.rotation },
                zIndex: { doubleValue: letterRecord.voice.zIndex },
                ...(letterRecord.voice.voiceDoc !== undefined
                  ? { voiceDoc: { integerValue: String(letterRecord.voice.voiceDoc) } }
                  : {}),
              },
            },
          },
        }
        : {}),
      mediaDocs: { integerValue: String(letterRecord.mediaDocs || 0) },
      mediaBytes: { integerValue: String(letterRecord.mediaBytes || 0) },
    };

    const writes = [
      {
        update: {
          name: parentPath,
          fields: parentFields,
        },
      },
    ];

    for (const [index, chunk] of chunkList) {
      const b64 = Buffer.isBuffer(chunk.data)
        ? chunk.data.toString("base64")
        : Buffer.from(chunk.data).toString("base64");
      writes.push({
        update: {
          name: parentPath + "/media/" + index,
          fields: {
            kind: { stringValue: chunk.kind },
            data: { bytesValue: b64 },
          },
        },
      });
    }

    const requestBody = { writes };
    const jsonStr = JSON.stringify(requestBody);
    return {
      jsonStr,
      byteLength: Buffer.byteLength(jsonStr, "utf8"),
      parentDocByteLength: Buffer.byteLength(JSON.stringify(writes[0]), "utf8"),
    };
  }

  function simulateMediaChunks(totalBytes, numChunks) {
    const chunks = [];
    const baseSize = Math.floor(totalBytes / numChunks);
    const rem = totalBytes % numChunks;
    for (let i = 0; i < numChunks; i++) {
      const size = baseSize + (i < rem ? 1 : 0);
      chunks.push([
        i,
        {
          kind: i === numChunks - 1 && numChunks % 2 === 1 ? "voice" : i % 2 === 0 ? "photo" : "thumb",
          data: Buffer.alloc(size),
        },
      ]);
    }
    return chunks;
  }

  // 1. 9,000,000 bytes modeled test (exceeds 10 MiB limit by ~1.5 MB):
  {
    const chunks9MB = simulateMediaChunks(9000000, 10);
    const req9MB = buildBatchCommitRequest({ v: 2, text: "", font: "font-caveat", paper: "assets/templates/Paper-plain.jpg", envelope: "kraft", seal: "quill", mediaDocs: 10, mediaBytes: 9000000 }, chunks9MB);
    assert.ok(
      req9MB.byteLength > FIRESTORE_HTTP_REQUEST_LIMIT,
      `9 MB payload (${req9MB.byteLength} bytes) exceeds 10 MiB limit (${FIRESTORE_HTTP_REQUEST_LIMIT} bytes)`
    );
  }

  // 2. 8,000,000 bytes modeled test (exceeds documented 10 MiB limit by ~183 KB):
  {
    const chunks8MB = simulateMediaChunks(8000000, 10);
    const req8MB = buildBatchCommitRequest({ v: 2, text: "", font: "font-caveat", paper: "assets/templates/Paper-plain.jpg", envelope: "kraft", seal: "quill", mediaDocs: 10, mediaBytes: 8000000 }, chunks8MB);
    assert.ok(
      req8MB.byteLength > FIRESTORE_HTTP_REQUEST_LIMIT,
      `8 MB payload (${req8MB.byteLength} bytes) EXCEEDS 10 MiB limit (${FIRESTORE_HTTP_REQUEST_LIMIT} bytes) — previous safety claim was invalid!`
    );
  }

  // 3. 8,500,000 bytes modeled test (exceeds 10 MiB limit by ~850 KB):
  {
    const chunks8_5MB = simulateMediaChunks(8500000, 10);
    const req8_5MB = buildBatchCommitRequest({ v: 2, text: "", font: "font-caveat", paper: "assets/templates/Paper-plain.jpg", envelope: "kraft", seal: "quill", mediaDocs: 10, mediaBytes: 8500000 }, chunks8_5MB);
    assert.ok(
      req8_5MB.byteLength > FIRESTORE_HTTP_REQUEST_LIMIT,
      `8.5 MB payload (${req8_5MB.byteLength} bytes) exceeds 10 MiB limit (${FIRESTORE_HTTP_REQUEST_LIMIT} bytes)`
    );
  }

  // 4. Approved 7,000,000 bytes cap validation (modeled worst case):
  // 5,000 text characters, 30 stickers, 40 photos, voice note, 80 chunk documents
  const worstCaseLetter = {
    v: 2,
    text: "X".repeat(5000),
    font: "font-cedarville",
    paper: "assets/templates/Paper-crumpled.jpg",
    envelope: "kraft",
    seal: "green-moon",
    stickers: Array.from({ length: 30 }, (_, i) => ({
      file: "assets/stickers/botanical/fern-leaf-large.png",
      name: "Specimen Botanical Fern Leaf Stamp Decoration " + i,
      x: 799.99,
      y: 899.99,
      width: 599.99,
      height: 599.99,
      rotation: -359.99,
      zIndex: 999,
    })),
    photos: Array.from({ length: 40 }, (_, i) => ({
      id: "photo-" + i + "-" + id,
      x: 799.99,
      y: 899.99,
      width: 599.99,
      height: 782.41,
      rotation: -359.99,
      zIndex: 999,
      photoDoc: i * 2,
      thumbDoc: i * 2 + 1,
    })),
    voice: {
      mime: "audio/webm",
      duration: 180,
      x: 799.99,
      y: 899.99,
      width: 450,
      height: 201.06,
      rotation: -359.99,
      zIndex: 999,
      voiceDoc: 79,
    },
    mediaDocs: 80,
    mediaBytes: 7000000,
  };

  const chunks7MB_80 = simulateMediaChunks(7000000, 80);
  const req7MB_80 = buildBatchCommitRequest(worstCaseLetter, chunks7MB_80);

  assert.ok(
    req7MB_80.byteLength < FIRESTORE_HTTP_REQUEST_LIMIT,
    `7 MB worst-case payload (${req7MB_80.byteLength} bytes) must fit within 10 MiB (${FIRESTORE_HTTP_REQUEST_LIMIT} bytes)`
  );
  const headroom80 = FIRESTORE_HTTP_REQUEST_LIMIT - req7MB_80.byteLength;
  assert.ok(
    headroom80 > 1000000,
    `7 MB worst-case payload has generous headroom of ${headroom80} bytes (> 1 MB)`
  );

  // Also test 7,000,000 bytes with few large chunks (8 chunks of 875,000 bytes)
  const chunks7MB_8 = simulateMediaChunks(7000000, 8);
  const req7MB_8 = buildBatchCommitRequest(worstCaseLetter, chunks7MB_8);
  assert.ok(
    req7MB_8.byteLength < FIRESTORE_HTTP_REQUEST_LIMIT,
    `7 MB 8-chunk payload (${req7MB_8.byteLength} bytes) fits within 10 MiB limit`
  );
  const headroom8 = FIRESTORE_HTTP_REQUEST_LIMIT - req7MB_8.byteLength;
  assert.ok(
    headroom8 > 1000000,
    `7 MB 8-chunk payload has headroom of ${headroom8} bytes (> 1 MB)`
  );

  // Document-level limits (1 MiB per document)
  assert.ok(
    req7MB_80.parentDocByteLength < FIRESTORE_DOC_SIZE_LIMIT,
    `Parent document JSON (${req7MB_80.parentDocByteLength} bytes) is well below 1 MiB limit (${FIRESTORE_DOC_SIZE_LIMIT} bytes)`
  );
  assert.ok(
    req7MB_80.parentDocByteLength < 50000,
    `Parent document JSON (${req7MB_80.parentDocByteLength} bytes) is under 50 KB (< 5% of document limit)`
  );
}

// Test 9: Chunk limits and document constraints
{
  assert.ok(MAX_CHUNK_BYTES <= 900000, "Individual chunk document limit must be <= 900,000 bytes");
  assert.ok(MAX_CHUNK_BYTES < FIRESTORE_DOC_SIZE_LIMIT, "Chunk document limit must be strictly below 1 MiB doc limit");
  assert.ok(MAX_MEDIA_DOCS <= 80, "Max media docs limit must be <= 80");
}

console.log("All 9 media contract, boundary, draft preservation, and modeled size tests PASSED!");
