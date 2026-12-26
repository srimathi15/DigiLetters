import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  doc,
  setDoc,
  getDoc,
  getDocs,
  collection,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  writeBatch,
  query,
  where,
  orderBy,
  limit,
  documentId,
  startAt,
  Bytes,
  Timestamp,
} from 'firebase/firestore';
import { readFileSync, copyFileSync } from 'fs';

// Always synchronize tests/rules-v2/firestore.rules with firestore.rules.v2.draft
const draftUrl = new URL('../../firestore.rules.v2.draft', import.meta.url);
const localRulesUrl = new URL('firestore.rules', import.meta.url);
const rulesContent = readFileSync(draftUrl, 'utf8');
copyFileSync(draftUrl, localRulesUrl);

const env = await initializeTestEnvironment({
  projectId: 'demo-v2-rules',
  firestore: {
    rules: rulesContent,
    host: '127.0.0.1',
    port: 8182,
  },
});

const db = env.unauthenticatedContext().firestore();
const ID = () => crypto.randomUUID();
const res = [];

const bytes = (n) => Bytes.fromUint8Array(new Uint8Array(n));
const media = (extra = {}) => ({ kind: 'photo', data: bytes(10), ...extra });

const validSticker = (i = 0) => ({
  file: 'assets/stickers/postage/stamp-bird.png',
  name: `Bird ${i}`,
  x: 100,
  y: 120,
  width: 80,
  height: 80,
  rotation: 12,
  zIndex: 20 + i,
});

const validPhoto = (id = 'photo-1', photoDoc = 0, thumbDoc = 1) => ({
  id,
  x: 80,
  y: 90,
  width: 160,
  height: 208,
  rotation: 0,
  zIndex: 20,
  photoDoc,
  thumbDoc,
});

const validVoice = (mime = 'audio/webm', voiceDoc = 0) => ({
  mime,
  duration: 45.5,
  x: 256,
  y: 30,
  width: 220,
  height: 98,
  rotation: 0,
  zIndex: 20,
  voiceDoc,
});

const base = () => ({
  text: 'Dear Amma, warm slow words from the desk.',
  font: 'font-kalam',
  paper: 'assets/templates/Paper-plain.jpg',
  stickers: [validSticker(0)],
  envelope: 'kraft',
  seal: 'quill',
  createdAt: serverTimestamp(),
});

const v1 = (extra = {}) => ({
  v: 1,
  ...base(),
  ...extra,
});

const v2 = (extra = {}) => ({
  v: 2,
  ...base(),
  photos: [validPhoto('photo-a', 0, 1)],
  mediaDocs: 2,
  mediaBytes: 1000,
  ...extra,
});

async function t(category, name, ok, fn) {
  try {
    await (ok ? assertSucceeds : assertFails)(fn());
    res.push(['PASS', category, name]);
  } catch (e) {
    res.push(['FAIL', category, name, String(e.message).slice(0, 160)]);
  }
}

const batchLetter = (id, letter, docs) => {
  const b = writeBatch(db);
  b.set(doc(db, 'letters', id), letter);
  docs.forEach(([n, d]) => b.set(doc(db, 'letters', id, 'media', String(n)), d));
  return b.commit();
};

// ==========================================
// 1. ALLOWED: v1 Letters (Existing format)
// ==========================================
const v1Id = ID();
await t('v1', 'v1 create with text and sticker', true, () => setDoc(doc(db, 'letters', v1Id), v1()));
await t('v1', 'v1 create text-only (empty stickers list)', true, () => setDoc(doc(db, 'letters', ID()), v1({ stickers: [] })));
await t('v1', 'v1 create sticker-only (empty text)', true, () => setDoc(doc(db, 'letters', ID()), v1({ text: '' })));
await t('v1', 'v1 with 30 stickers (max allowed)', true, () => setDoc(doc(db, 'letters', ID()), v1({ stickers: Array.from({ length: 30 }, (_, i) => validSticker(i)) })));
await t('v1', 'read fresh v1 letter', true, () => getDoc(doc(db, 'letters', v1Id)));

// ==========================================
// 2. DENIED: Invalid v1 Letters
// ==========================================
await t('v1', 'v1 with 31 stickers denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ stickers: Array.from({ length: 31 }, (_, i) => validSticker(i)) })));
await t('v1', 'v1 completely empty (no text and no stickers) denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ text: '', stickers: [] })));
await t('v1', 'v1 text exceeding 5000 chars denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ text: 'A'.repeat(5001) })));

// ==========================================
// 3. ALLOWED: v2 Media Configurations
// ==========================================
const v2PhotoOnlyId = ID();
await t('v2-allowed', 'v2 photo-only letter + chunks in batch', true, () =>
  batchLetter(
    v2PhotoOnlyId,
    v2({ text: '', stickers: [], photos: [validPhoto('p1', 0, 1)], mediaDocs: 2, mediaBytes: 250000 }),
    [[0, media({ kind: 'photo' })], [1, media({ kind: 'thumb' })]]
  )
);

const v2VoiceOnlyId = ID();
await t('v2-allowed', 'v2 voice-only letter + chunk in batch', true, () =>
  batchLetter(
    v2VoiceOnlyId,
    v2({ text: '', stickers: [], photos: [], voice: validVoice('audio/webm', 0), mediaDocs: 1, mediaBytes: 120000 }),
    [[0, media({ kind: 'voice' })]]
  )
);

const v2MixedId = ID();
await t('v2-allowed', 'v2 mixed-media letter (text + stickers + photos + voice) + chunks', true, () =>
  batchLetter(
    v2MixedId,
    v2({
      text: 'Mixed letter',
      stickers: [validSticker(0)],
      photos: [validPhoto('p1', 0, 1)],
      voice: validVoice('audio/mp4', 2),
      mediaDocs: 3,
      mediaBytes: 370000,
    }),
    [[0, media({ kind: 'photo' })], [1, media({ kind: 'thumb' })], [2, media({ kind: 'voice' })]]
  )
);

await t('v2-allowed', 'v2 voice audio/ogg allowed', true, () =>
  batchLetter(
    ID(),
    v2({ photos: [], voice: validVoice('audio/ogg', 0), mediaDocs: 1, mediaBytes: 50000 }),
    [[0, media({ kind: 'voice' })]]
  )
);

await t('v2-allowed', 'v2 with 60 photos (max allowed photos list)', true, () =>
  setDoc(doc(db, 'letters', ID()), v2({ photos: Array.from({ length: 60 }, (_, i) => validPhoto(`p${i}`, 0, 0)), mediaDocs: 0, mediaBytes: 0 }))
);

// ==========================================
// 4. ALLOWED: Media Boundary & Max Batches (getAfter)
// ==========================================
await t('boundary', 'v2 declared mediaBytes at 7,000,000 boundary allowed', true, () =>
  setDoc(doc(db, 'letters', ID()), v2({ mediaBytes: 7000000, mediaDocs: 0 }))
);

await t('boundary', 'v2 with 80 media docs in one batch (max supported chunk count exercising getAfter)', true, () =>
  batchLetter(
    ID(),
    v2({ mediaDocs: 80, mediaBytes: 80000 }),
    Array.from({ length: 80 }, (_, i) => [i, media({ kind: i === 79 ? 'voice' : (i % 2 === 0 ? 'photo' : 'thumb') })])
  )
);

await t('boundary', 'chunk with exactly 900,000 bytes allowed', true, () =>
  batchLetter(ID(), v2({ mediaDocs: 1, mediaBytes: 900000 }), [[0, media({ data: bytes(900000) })]])
);

// ==========================================
// 5. DENIED: Sizing, Chunks & MIME Violations
// ==========================================
await t('denied-media', 'declared mediaBytes 7,000,001 denied', false, () =>
  setDoc(doc(db, 'letters', ID()), v2({ mediaBytes: 7000001, mediaDocs: 0 }))
);

await t('denied-media', 'declared negative mediaBytes (-1) denied', false, () =>
  setDoc(doc(db, 'letters', ID()), v2({ mediaBytes: -1, mediaDocs: 0 }))
);

await t('denied-media', 'declared mediaBytes as string denied', false, () =>
  setDoc(doc(db, 'letters', ID()), v2({ mediaBytes: '7000000', mediaDocs: 0 }))
);

await t('denied-media', 'declared negative mediaDocs (-1) denied', false, () =>
  setDoc(doc(db, 'letters', ID()), v2({ mediaDocs: -1, mediaBytes: 1000 }))
);

await t('denied-media', 'declared mediaDocs over 80 (81) denied', false, () =>
  setDoc(doc(db, 'letters', ID()), v2({ mediaDocs: 81, mediaBytes: 1000 }))
);

await t('denied-media', 'chunk with 900,001 bytes denied', false, () =>
  batchLetter(ID(), v2({ mediaDocs: 1 }), [[0, media({ data: bytes(900001) })]])
);

await t('denied-media', 'chunk with 0 bytes denied', false, () =>
  batchLetter(ID(), v2({ mediaDocs: 1 }), [[0, media({ data: bytes(0) })]])
);

await t('denied-media', 'chunk with invalid kind "video" denied', false, () =>
  batchLetter(ID(), v2({ mediaDocs: 1 }), [[0, media({ kind: 'video' })]])
);

await t('denied-media', 'chunk with invalid kind "script" denied', false, () =>
  batchLetter(ID(), v2({ mediaDocs: 1 }), [[0, media({ kind: 'script' })]])
);

await t('denied-media', 'chunk with extra field "url" denied', false, () =>
  batchLetter(ID(), v2({ mediaDocs: 1 }), [[0, media({ url: 'https://example.com' })]])
);

await t('denied-media', 'voice with unsupported MIME "audio/wav" denied', false, () =>
  setDoc(doc(db, 'letters', ID()), v2({ voice: { mime: 'audio/wav', duration: 10 }, mediaDocs: 0 }))
);

await t('denied-media', 'voice with unsupported MIME "audio/aac" denied', false, () =>
  setDoc(doc(db, 'letters', ID()), v2({ voice: { mime: 'audio/aac', duration: 10 }, mediaDocs: 0 }))
);

await t('denied-media', 'voice with malicious MIME "text/html" denied', false, () =>
  setDoc(doc(db, 'letters', ID()), v2({ voice: { mime: 'text/html', duration: 10 }, mediaDocs: 0 }))
);

await t('denied-media', 'v2 with 61 photos denied', false, () =>
  setDoc(doc(db, 'letters', ID()), v2({ photos: Array.from({ length: 61 }, (_, i) => validPhoto(`p${i}`)), mediaDocs: 0 }))
);

await t('denied-media', 'empty v2 letter (no text, no stickers, no photos, no voice) denied', false, () =>
  setDoc(doc(db, 'letters', ID()), v2({ text: '', stickers: [], photos: [], mediaDocs: 0 }))
);

// ==========================================
// 6. DENIED: Chunk Parent-Child & Index Validation
// ==========================================
await t('denied-chunk', 'chunk alone without parent in batch denied', false, () =>
  setDoc(doc(db, 'letters', ID(), 'media', '0'), media())
);

await t('denied-chunk', 'add chunk later to existing letter denied', false, () =>
  setDoc(doc(db, 'letters', v2PhotoOnlyId, 'media', '2'), media())
);

await t('denied-chunk', 'chunk targeting v1 parent in batch denied', false, () =>
  batchLetter(ID(), v1(), [[0, media()]])
);

await t('denied-chunk', 'chunk mediaId beyond mediaDocs (mediaId 1 with mediaDocs 1) denied', false, () =>
  batchLetter(ID(), v2({ mediaDocs: 1 }), [[0, media()], [1, media()]])
);

await t('denied-chunk', 'chunk mediaId 80 with mediaDocs 80 denied', false, () =>
  batchLetter(ID(), v2({ mediaDocs: 80 }), [[80, media()]])
);

await t('denied-chunk', 'chunk with non-numeric mediaId "photo-0" denied', false, () =>
  batchLetter(ID(), v2({ mediaDocs: 1 }), [['photo-0', media()]])
);

await t('denied-chunk', 'chunk with negative mediaId "-1" denied', false, () =>
  batchLetter(ID(), v2({ mediaDocs: 1 }), [['-1', media()]])
);

await t('denied-chunk', 'chunk with 4-digit mediaId "1000" denied', false, () =>
  batchLetter(ID(), v2({ mediaDocs: 1 }), [['1000', media()]])
);

// ==========================================
// 7. DENIED: Prohibited Mutations & Access Control
// ==========================================
await t('access-control', 'list letters collection denied', false, () => getDocs(collection(db, 'letters')));
await t('access-control', 'update letter document denied', false, () => updateDoc(doc(db, 'letters', v1Id), { text: 'modified' }));
await t('access-control', 'delete letter document denied', false, () => deleteDoc(doc(db, 'letters', v1Id)));
await t('access-control', 'overwrite letter document denied', false, () => setDoc(doc(db, 'letters', v1Id), v1()));
await t('access-control', 'list media subcollection denied', false, () => getDocs(collection(db, 'letters', v2MixedId, 'media')));
await t('access-control', 'update media chunk document denied', false, () => updateDoc(doc(db, 'letters', v2MixedId, 'media', '0'), { kind: 'thumb' }));
await t('access-control', 'delete media chunk document denied', false, () => deleteDoc(doc(db, 'letters', v2MixedId, 'media', '0')));
await t('access-control', 'extra field "author" on letter denied', false, () => setDoc(doc(db, 'letters', ID()), v2({ author: 'Alice', mediaDocs: 0 })));
await t('access-control', 'client expiresAt field denied', false, () => setDoc(doc(db, 'letters', ID()), v2({ expiresAt: Timestamp.now(), mediaDocs: 0 })));
await t('access-control', 'forged createdAt timestamp denied', false, () => setDoc(doc(db, 'letters', ID()), v2({ createdAt: Timestamp.fromMillis(Date.now() + 86400000), mediaDocs: 0 })));

// ==========================================
// 8. ALLOWED & DENIED: Read Permissions & 30-Day Expiry
// ==========================================
await t('read', 'read unexpired v2 letter document', true, () => getDoc(doc(db, 'letters', v2MixedId)));
await t('read', 'read chunk 0 of unexpired v2 letter', true, () => getDoc(doc(db, 'letters', v2MixedId, 'media', '0')));
await t('read', 'read chunk 1 of unexpired v2 letter', true, () => getDoc(doc(db, 'letters', v2MixedId, 'media', '1')));
await t('read', 'read chunk 2 of unexpired v2 letter', true, () => getDoc(doc(db, 'letters', v2MixedId, 'media', '2')));

const age = (d) => Timestamp.fromMillis(Date.now() - d * 86400000);
const oldV1Id = ID(), freshV1Id = ID(), oldV2Id = ID();

await env.withSecurityRulesDisabled(async (c) => {
  const adminDb = c.firestore();
  await setDoc(doc(adminDb, 'letters', oldV1Id), { ...v1(), createdAt: age(31) });
  await setDoc(doc(adminDb, 'letters', freshV1Id), { ...v1(), createdAt: age(29) });
  await setDoc(doc(adminDb, 'letters', oldV2Id), { ...v2(), createdAt: age(31) });
  await setDoc(doc(adminDb, 'letters', oldV2Id, 'media', '0'), media());
});

await t('expiry', 'v1 letter older than 30 days cannot be read', false, () => getDoc(doc(db, 'letters', oldV1Id)));
await t('expiry', '29-day-old v1 letter is readable', true, () => getDoc(doc(db, 'letters', freshV1Id)));
await t('expiry', 'v2 letter older than 30 days cannot be read', false, () => getDoc(doc(db, 'letters', oldV2Id)));
await t('expiry', 'media chunk of letter older than 30 days cannot be read', false, () => getDoc(doc(db, 'letters', oldV2Id, 'media', '0')));

// ==========================================
// 9. ALLOWED & DENIED: Text Size & Alignment Validation
// ==========================================
// Valid optional settings in v1
await t('formatting', 'v1 with valid textSize and textAlign', true, () => setDoc(doc(db, 'letters', ID()), v1({ textSize: 'large', textAlign: 'center' })));
await t('formatting', 'v1 with textSize small only', true, () => setDoc(doc(db, 'letters', ID()), v1({ textSize: 'small' })));
await t('formatting', 'v1 with textAlign right only', true, () => setDoc(doc(db, 'letters', ID()), v1({ textAlign: 'right' })));
await t('formatting', 'v1 with standard and left explicitly', true, () => setDoc(doc(db, 'letters', ID()), v1({ textSize: 'standard', textAlign: 'left' })));

// Valid optional settings in v2
await t('formatting', 'v2 with valid textSize and textAlign', true, () => batchLetter(ID(), v2({ textSize: 'small', textAlign: 'center', mediaDocs: 0 }), []));

// The hands, sizes and single lines added in December 2026
for (const font of ['font-beth', 'font-nothing', 'font-haviland', 'font-squarepeg', 'font-reenie', 'font-typed'])
  await t('formatting', `v1 with ${font}`, true, () => setDoc(doc(db, 'letters', ID()), v1({ font })));
for (const textSize of ['s', 'm', 'l', 'xl'])
  await t('formatting', `v1 with textSize ${textSize}`, true, () => setDoc(doc(db, 'letters', ID()), v1({ textSize })));
await t('formatting', 'v1 with one line in the middle', true, () => setDoc(doc(db, 'letters', ID()), v1({ textSize: 'm', aligns: 'lclr' })));
await t('formatting', 'v2 with one line in the middle', true, () => batchLetter(ID(), v2({ textSize: 'xl', aligns: 'lcl', mediaDocs: 0 }), []));
await t('formatting', 'v1 with the longest aligns', true, () => setDoc(doc(db, 'letters', ID()), v1({ aligns: 'c'.repeat(5001) })));
await t('formatting', 'v1 with aligns too long denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ aligns: 'c'.repeat(5002) })));
await t('formatting', 'v1 with a bigger line', true, () => setDoc(doc(db, 'letters', ID()), v1({ textSize: 'm', aligns: 'lCLR' })));
await t('formatting', 'v2 with a bigger line', true, () => batchLetter(ID(), v2({ aligns: 'L', mediaDocs: 0 }), []));
await t('formatting', 'v1 with a size per line', true, () => setDoc(doc(db, 'letters', ID()), v1({ textSize: 'm', aligns: 'lclrcLcl' })));
await t('formatting', 'v1 with another capital in aligns denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ aligns: 'lXl' })));
await t('formatting', 'v1 with other letters in aligns denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ aligns: 'lxl' })));
await t('formatting', 'v1 with empty aligns denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ aligns: '' })));
await t('formatting', 'v1 with aligns as a list denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ aligns: ['c'] })));
await t('formatting', 'v1 with an unknown font denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ font: 'font-arial' })));

// Denied invalid textSize
await t('formatting', 'v1 with invalid textSize "huge" denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ textSize: 'huge' })));
await t('formatting', 'v1 with numeric textSize 14 denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ textSize: 14 })));
await t('formatting', 'v1 with boolean textSize true denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ textSize: true })));
await t('formatting', 'v1 with null textSize denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ textSize: null })));

// Denied invalid textAlign
await t('formatting', 'v1 with invalid textAlign "justify" denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ textAlign: 'justify' })));
await t('formatting', 'v1 with numeric textAlign 0 denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ textAlign: 0 })));
await t('formatting', 'v1 with boolean textAlign false denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ textAlign: false })));
await t('formatting', 'v1 with null textAlign denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ textAlign: null })));

// ==========================================
// 10. ALLOWED & DENIED: Layout Validation (Shared-Scroll)
// ==========================================
// Valid layout in v1 and v2
await t('layout', 'v1 with valid layout "shared-scroll"', true, () => setDoc(doc(db, 'letters', ID()), v1({ layout: 'shared-scroll' })));
await t('layout', 'v2 with valid layout "shared-scroll"', true, () => batchLetter(ID(), v2({ layout: 'shared-scroll', mediaDocs: 0 }), []));

// Denied invalid layout
await t('layout', 'v1 with invalid layout "multi-page" denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ layout: 'multi-page' })));
await t('layout', 'v1 with numeric layout 1 denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ layout: 1 })));
await t('layout', 'v1 with boolean layout true denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ layout: true })));
await t('layout', 'v1 with null layout denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ layout: null })));

// ==========================================
// 11. Names on the envelope (optional)
// ==========================================
await t('names', 'v1 with both names', true, () => setDoc(doc(db, 'letters', ID()), v1({ to: 'My Meera', from: 'Skye' })));
await t('names', 'v1 with empty names', true, () => setDoc(doc(db, 'letters', ID()), v1({ to: '', from: '' })));
await t('names', 'v1 with only from, 40 characters', true, () => setDoc(doc(db, 'letters', ID()), v1({ from: 'அ'.repeat(40) })));
await t('names', 'v2 with names', true, () => batchLetter(ID(), v2({ to: 'Amma', from: 'Skye' }), [[0, media()], [1, media({ kind: 'thumb' })]]));
await t('names', 'name over 40 characters denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ to: 'A'.repeat(41) })));
await t('names', 'name that is not text denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ from: 5 })));
await t('names', 'name null denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ to: null })));
await t('names', 'other extra field still denied', false, () => setDoc(doc(db, 'letters', ID()), v1({ cc: 'Asha' })));

// ==========================================
// 12. Lines for strangers
// ==========================================
const line = (extra = {}) => ({ to: 'my old teacher', text: 'I still think about it.', pick: 0.42, shown: false, createdAt: serverTimestamp(), ...extra });
const lines = collection(db, 'lines');
const newLine = ID();
const shownLine = ID();
await env.withSecurityRulesDisabled(async (c) => {
  await setDoc(doc(c.firestore(), 'lines', shownLine), { ...line({ shown: true }), createdAt: Timestamp.now() });
});
await t('lines', 'leave a line', true, () => setDoc(doc(db, 'lines', newLine), line()));
await t('lines', 'line of 140 characters', true, () => setDoc(doc(db, 'lines', ID()), line({ text: 'a'.repeat(140) })));
await t('lines', 'line that approves itself denied', false, () => setDoc(doc(db, 'lines', ID()), line({ shown: true })));
await t('lines', 'line over 140 characters denied', false, () => setDoc(doc(db, 'lines', ID()), line({ text: 'a'.repeat(141) })));
await t('lines', 'empty line denied', false, () => setDoc(doc(db, 'lines', ID()), line({ text: '' })));
await t('lines', 'pick outside 0 to 1 denied', false, () => setDoc(doc(db, 'lines', ID()), line({ pick: 1.5 })));
await t('lines', 'extra field denied', false, () => setDoc(doc(db, 'lines', ID()), line({ phone: '1' })));
await t('lines', 'invented date denied', false, () => setDoc(doc(db, 'lines', ID()), line({ createdAt: Timestamp.fromMillis(0) })));
await t('lines', 'read one approved line', true, async () => {
  const found = await getDocs(query(lines, where('shown', '==', true), where('pick', '>=', 0.1), orderBy('pick'), limit(1)));
  if (found.size !== 1 || found.docs[0].id !== shownLine) throw new Error('wrong line');
});
await t('lines', 'three approved lines from a random ID (what the site asks)', true, () => getDocs(query(lines, where('shown', '==', true), orderBy(documentId()), startAt(ID()), limit(3))));
await t('lines', 'asking for all lines denied', false, () => getDocs(query(lines, limit(1))));
await t('lines', 'asking for waiting lines denied', false, () => getDocs(query(lines, where('shown', '==', false), limit(1))));
await t('lines', 'approved lines without a limit denied', false, () => getDocs(query(lines, where('shown', '==', true))));
await t('lines', 'reading a waiting line by its ID denied', false, () => getDoc(doc(db, 'lines', newLine)));
await t('lines', 'approving a line from the site denied', false, () => updateDoc(doc(db, 'lines', newLine), { shown: true }));
await t('lines', 'deleting a line denied', false, () => deleteDoc(doc(db, 'lines', newLine)));
await t('lines', 'letters still cannot be listed', false, () => getDocs(query(collection(db, 'letters'), limit(1))));

await env.cleanup();

console.log(res.map((r) => r.join(' | ')).join('\n'));
const passes = res.filter((r) => r[0] === 'PASS').length;
const fails = res.filter((r) => r[0] === 'FAIL').length;
console.log(`\nSUMMARY: ${passes} PASSED, ${fails} FAILED out of ${res.length} test assertions.`);
if (fails > 0) {
  process.exitCode = 1;
}
