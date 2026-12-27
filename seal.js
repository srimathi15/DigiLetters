/**
 * DigiLetters — Seal page
 *
 * The writer chooses an envelope colour and a wax seal, then taps
 * "Seal letter": the letter folds in thirds, slides into the envelope,
 * the flap closes and the wax is pressed on. About 4 seconds.
 *
 * The stage is 1200 x 1900 "stage pixels", scaled to fit the screen:
 *   - letter at the top (500 x 600 shown at 1.3x, so 650 x 780)
 *   - envelope art (1200 x 1200) placed at y 700
 * Envelope points below come from assets/envelope/geometry.json + 700.
 *
 * Saved (localStorage): envelopeColour, sealDesign, letterSealed, soundOn,
 * sentLetter (the ID and a copy of what was sent, see "send and share").
 */

// Stage sizes, envelope points and seal names are shared with the
// recipient page: see stage-common.js.
const {
  LETTER_IN_POCKET_Y, SETTLE_SHIFT, SEAL_TO,
  ENVELOPES, SEALS, DEFAULT_ENVELOPE, DEFAULT_SEAL,
} = DigiStage;

const $ = (id) => document.getElementById(id);
const frame = $("seal-frame");
const stage = $("seal-stage");
const group = $("env-group");
const stageLetter = $("stage-letter");
const stageSeal = $("stage-seal");
const flapOpen = $("env-flap-open");
const flapClosed = $("env-flap-closed");
const sealName = $("seal-name");
const message = $("seal-message");
const choosePanel = $("choose-panel");
const sealedPanel = $("sealed-panel");
const sealedSummary = $("sealed-summary");
const mobileBar = $("mobile-bar");
const unsealBtn = $("unseal-btn");
const sealButtons = [$("seal-btn"), $("seal-btn-mobile")].filter(Boolean);

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const hasGsap = typeof gsap !== "undefined";

let currentEnvelope = DEFAULT_ENVELOPE;
let currentSeal = DEFAULT_SEAL;
let busy = false;

/* ---------- scale the stage to the screen ---------- */

DigiStage.fitStage(frame, stage);

/* ---------- the letter, split into two halves so it can fold ---------- */

const letter = window.DigiLetter ? DigiLetter.readLetter() : null;
let currentMedia = null;
let fold = {};

let previewPhotoUrls = [];
function clearPreviewPhotoUrls() {
  if (previewPhotoUrls.length && window.DigiMedia) {
    previewPhotoUrls.forEach((u) => DigiMedia.revoke(u));
    previewPhotoUrls = [];
  }
}

async function initPreview() {
  clearPreviewPhotoUrls();
  if (window.DigiMedia) {
    try {
      const snap = await DigiMedia.settled();
      if (snap) {
        const photos = (snap.photos || []).map((p) => {
          const u = DigiMedia.url(p.blob);
          previewPhotoUrls.push(u);
          return {
            id: p.id,
            file: u,
            name: "Your photo",
            x: p.x,
            y: p.y,
            width: p.width,
            height: p.height,
            rotation: p.rotation,
            zIndex: p.zIndex,
            frame: p.frame,
          };
        });
        const voice = snap.voice ? {
          x: snap.voice.x,
          y: snap.voice.y,
          width: snap.voice.width,
          height: snap.voice.height,
          rotation: snap.voice.rotation,
          zIndex: snap.voice.zIndex,
          duration: snap.voice.duration,
        } : null;
        if (photos.length || voice) {
          currentMedia = { photos, voice };
        }
      }
    } catch {
      currentMedia = null;
    }
  }
  fold = DigiStage.buildFoldingLetter(stageLetter, letter, currentMedia);
  return fold;
}

const previewReady = initPreview();
window.__previewReady = previewReady;
window.addEventListener("pagehide", clearPreviewPhotoUrls);

/* ---------- envelope colour ---------- */

function applyEnvelope(colour) {
  if (!ENVELOPES[colour]) colour = DEFAULT_ENVELOPE;
  ["flap-open", "back", "front", "flap-closed"].forEach((part) => {
    const img = $(`env-${part}`);
    if (img) img.src = DigiStage.envelopeSrc(colour, part);
  });
  document.querySelectorAll("[data-envelope]").forEach((btn) => {
    btn.setAttribute("aria-pressed", btn.dataset.envelope === colour ? "true" : "false");
  });
  currentEnvelope = colour;
  return colour;
}

document.querySelectorAll("[data-envelope]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (busy) return;
    localStorage.setItem("envelopeColour", applyEnvelope(btn.dataset.envelope));
  });
});

/* ---------- wax seal ---------- */

function applySeal(design) {
  if (!SEALS[design]) design = DEFAULT_SEAL;
  if (stageSeal) {
    stageSeal.src = DigiStage.sealSrc(design, "whole");
    stageSeal.alt = `${SEALS[design]} wax seal`;
  }
  if (sealName) sealName.textContent = SEALS[design];
  document.querySelectorAll("[data-seal]").forEach((btn) => {
    btn.setAttribute("aria-pressed", btn.dataset.seal === design ? "true" : "false");
  });
  currentSeal = design;
  return design;
}

document.querySelectorAll("[data-seal]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (busy) return;
    localStorage.setItem("sealDesign", applySeal(btn.dataset.seal));
  });
});

applyEnvelope(localStorage.getItem("envelopeColour") || DEFAULT_ENVELOPE);
applySeal(localStorage.getItem("sealDesign") || DEFAULT_SEAL);

/* ---------- sound ---------- */

const play = (name, level) => window.DigiSound?.play(name, level);

/* ---------- messages and panels ---------- */

function showMessage(html) {
  if (!message) return;
  message.innerHTML = html;
  message.classList.remove("hidden");
}

function setButtonsDisabled(disabled) {
  sealButtons.forEach((b) => (b.disabled = disabled));
  document.querySelectorAll("[data-envelope],[data-seal]").forEach((b) => (b.disabled = disabled));
}

function showSealedPanel(scroll) {
  const title = $("seal-title");
  if (title) title.textContent = "Sealed and ready";
  $("seal-intro")?.classList.add("hidden");
  choosePanel?.classList.add("hidden");
  mobileBar?.classList.add("hidden");
  sealedPanel?.classList.remove("hidden");
  fillNames();
  showSendState();
  if (scroll && window.matchMedia("(max-width: 1023px)").matches) {
    showEnvelope();
  }
}

/* Phones: the named envelope at the top of the screen, what to do under it. */
function showEnvelope() {
  const top = window.scrollY + frame.getBoundingClientRect().top + (frame.clientWidth / DigiStage.STAGE_W) * 790;
  window.scrollTo({ top: top - 28, behavior: reducedMotion ? "auto" : "smooth" });
}

/* On phones the page may be scrolled down to the choices or the sealed
   panel. Bring the whole envelope stage into view before it animates. */
function bringStageIntoView() {
  if (!frame) return;
  const rect = frame.getBoundingClientRect();
  if (rect.top >= 0 && rect.bottom <= window.innerHeight) return;
  window.scrollTo({
    top: window.scrollY + rect.top - 12,
    behavior: reducedMotion ? "auto" : "smooth",
  });
}

/* ---------- positions used by the animation ---------- */

// seal: GSAP moves it from its resting spot to the flap tip with x / y (SEAL_TO)

const flapOrigin = DigiStage.flapOrigin;

/* The sealed look, without animation (used after a refresh). */
function setSealedState() {
  if (!hasGsap) {
    stageLetter.style.visibility = "hidden";
    flapOpen.style.visibility = "hidden";
    flapClosed.classList.remove("invisible");
    stageSeal.style.transform = `translate(${SEAL_TO.x}px, ${SEAL_TO.y}px)`;
    group.style.transform = `translateY(${SETTLE_SHIFT}px)`;
    return;
  }
  gsap.set(stageLetter, { autoAlpha: 0 });
  gsap.set(flapOpen, { autoAlpha: 0 });
  flapClosed.classList.remove("invisible");
  gsap.set(flapClosed, { autoAlpha: 1, rotationX: 0 });
  gsap.set(stageSeal, { x: SEAL_TO.x, y: SEAL_TO.y, rotation: -6, scale: 1 });
  gsap.set(group, { y: SETTLE_SHIFT });
}

/* ---------- the sealing animation ---------- */

function sealTimeline() {
  const tl = gsap.timeline({ paused: true });
  const flapSettings = { transformOrigin: flapOrigin(), transformPerspective: 1800 };
  gsap.set([flapOpen, flapClosed], flapSettings);
  DigiStage.setFolded(fold, 0);

  // 1. fold: the bottom third comes up, then the top third comes down over it.
  //    The sheet lifts a little off the table while it is being folded.
  tl.addLabel("fold", 0);
  DigiStage.foldUp(tl, fold, "fold");
  tl.to(stageLetter, { y: -14, duration: 0.6, ease: "sine.out" }, "fold");

  // 2. slide in: it starts down as the last fold closes, and comes to rest
  //    in the pocket with a small give (1 s)
  tl.addLabel("slide", "fold+=1.42");
  tl.call(() => play("paper-in"), null, "slide+=0.12");
  tl.to(stageLetter, { y: LETTER_IN_POCKET_Y + 10, duration: 1.05, ease: DigiStage.HANDS.pushIn }, "slide");
  // held a little crooked, straightened by the pocket
  const crooked = DigiStage.wobble(0.9);
  tl.to(stageLetter, { rotation: crooked, x: crooked * 7, duration: 0.45, ease: "sine.inOut" }, "slide");
  tl.to(stageLetter, { rotation: 0, x: 0, duration: 0.5, ease: "sine.inOut" }, "slide+=0.45");
  tl.to(stageLetter, { y: LETTER_IN_POCKET_Y, duration: 0.3, ease: "sine.out" }, "slide+=1.05");

  // 3. flap closes: the open flap swings forward to edge-on, then the closed
  //    flap continues down to lie flat (0.8 s, already moving as the letter lands)
  tl.addLabel("flap", "slide+=0.95");
  tl.to(flapOpen, { rotationX: -90, duration: 0.4, ease: "power1.in" }, "flap");
  tl.call(() => play("paper-turn", 0.8), null, "flap+=0.3");
  tl.call(() => {
    gsap.set(flapOpen, { autoAlpha: 0 });
    flapClosed.classList.remove("invisible");
    gsap.set(flapClosed, { autoAlpha: 1, rotationX: 90 });
  }, null, "flap+=0.4");
  tl.to(flapClosed, { rotationX: 0, duration: 0.55, ease: DigiStage.HANDS.shut }, "flap+=0.4");
  tl.set(stageLetter, { autoAlpha: 0 }, "flap+=0.95"); // hidden inside now

  // 4. wax: the seal lifts, travels to the flap tip and presses down (0.9 s)
  tl.addLabel("wax", "flap+=0.72");
  // the envelope rises to the middle at the same time
  tl.to(group, { y: SETTLE_SHIFT, duration: 0.65, ease: "power2.inOut" }, "wax");
  tl.to(stageSeal, { scale: 1.18, rotation: -16, duration: 0.2, ease: "power1.out" }, "wax");
  tl.to(stageSeal, { x: SEAL_TO.x, y: SEAL_TO.y - 46, duration: 0.5, ease: "power2.inOut" }, "wax+=0.15");
  tl.addPause("wax+=0.65", waitForPress); // the writer presses the wax down
  tl.to(stageSeal, { y: SEAL_TO.y, duration: 0.12, ease: "power3.in" }, "wax+=0.65");
  tl.to(stageSeal, { scale: 0.9, rotation: -4, duration: 0.12, ease: "power3.in" }, "wax+=0.65");
  tl.call(() => play("wax-press"), null, "wax+=0.72");
  // held down a moment, the wax spreading under it, then let go
  tl.to(stageSeal, { scale: 0.93, rotation: -7.5, duration: 0.26, ease: "sine.inOut" }, "wax+=0.77");
  tl.to(stageSeal, { scale: 1, rotation: -6, duration: 0.24, ease: "power2.out" }, "wax+=1.03");

  // 5. settle: the envelope gives a little under the press
  tl.to(group, { y: SETTLE_SHIFT + 12, duration: 0.1, ease: "power2.out" }, "wax+=0.74");
  tl.to(group, { y: SETTLE_SHIFT, duration: 0.4, ease: "power2.out" }, "wax+=1.03");
  return tl;
}

/* Reduced motion: the same story told with quick fades. */
function reducedTimeline() {
  const tl = gsap.timeline({ paused: true });
  tl.call(() => play("paper-in"));
  tl.to(stageLetter, { autoAlpha: 0, duration: 0.3 });
  tl.to(flapOpen, { autoAlpha: 0, duration: 0.2 });
  tl.call(() => {
    flapClosed.classList.remove("invisible");
    gsap.set(flapClosed, { autoAlpha: 0 });
  });
  tl.to(flapClosed, { autoAlpha: 1, duration: 0.25 });
  tl.set(stageSeal, { x: SEAL_TO.x, y: SEAL_TO.y, rotation: -6 });
  tl.set(group, { y: SETTLE_SHIFT });
  tl.addPause("+=0.05", waitForPress);
  tl.call(() => play("wax-press"));
  return tl;
}

/* ---------- the writer presses the wax ---------- */

const pressBtn = $("press-btn");
let hover = null;

function waitForPress() {
  const title = $("seal-title");
  if (title) title.textContent = "Press the wax";
  const intro = $("seal-intro");
  if (intro) intro.textContent = "It closes your letter. They will be the one to break it.";
  sealButtons.forEach((b) => { b.disabled = false; b.textContent = "Press the wax"; });
  pressBtn?.classList.remove("hidden");
  pressBtn?.focus({ preventScroll: true });
  if (!reducedMotion) hover = gsap.to(stageSeal, { y: "-=12", duration: 0.9, ease: "sine.inOut", repeat: -1, yoyo: true });
}

function pressWax() {
  if (!pressBtn || pressBtn.classList.contains("hidden")) return false;
  pressBtn.classList.add("hidden");
  sealButtons.forEach((b) => (b.disabled = true));
  hover?.kill();
  try { navigator.vibrate?.(25); } catch { /* a buzz is only a nicety */ }
  window.__sealTimeline?.play();
  return true;
}
pressBtn?.addEventListener("pointerdown", pressWax);
pressBtn?.addEventListener("click", pressWax); // keyboard and screen readers

/* ---------- the front of the envelope ---------- */

let face = null;
const theirName = () => DigiStage.names(letter).to;

/* Once the envelope is closed and turned over, the writer puts the names on it.
   What the letter already says is filled in. Only a name that differs from the
   letter is kept (localStorage envelopeNames) and saved with it. */
const namesBox = $("names-box");
const nameFields = { to: $("name-to"), from: $("name-from") };
let namesOpen = false; // the writer asked to change the names after sending

function fillNames() {
  if (!letter || !namesBox) return;
  const who = DigiStage.names(letter);
  for (const key of ["to", "from"]) {
    nameFields[key].value = who[key];
  }
}

function writeNames() {
  const read = DigiStage.names({ text: letter.text });
  const typed = {};
  for (const key of ["to", "from"]) {
    const words = nameFields[key].value.replace(/\s+/g, " ").trim();
    if (words === read[key]) delete letter[key];
    else typed[key] = letter[key] = words;
  }
  if (Object.keys(typed).length) localStorage.setItem("envelopeNames", JSON.stringify(typed));
  else localStorage.removeItem("envelopeNames");
  face?.write(DigiStage.names(letter));
  if (!namesOpen) return;
  // a letter that was sent with other names needs a new link, and has no postmark yet
  const sent = readSent();
  const mark = face?.querySelector(".env-face-mark");
  if (mark) mark.innerHTML = sent ? DigiStage.postmarkSvg(new Date(sent.sentAt || Date.now())) : "";
  showSendState();
}

nameFields.to?.addEventListener("input", writeNames);
nameFields.from?.addEventListener("input", writeNames);
nameFields.to?.addEventListener("keydown", (e) => { if (e.key === "Enter") nameFields.from.focus(); });
nameFields.from?.addEventListener("keydown", (e) => { if (e.key === "Enter") nameFields.from.blur(); });
$("names-again")?.addEventListener("click", () => {
  namesOpen = true;
  showSendState();
  nameFields.to.focus();
});
// tapping the envelope itself is the other way to start writing on it
frame.addEventListener("click", () => {
  if (!busy && namesBox && namesBox.offsetParent) nameFields.to.focus();
});

/* date: when it was sent, or nothing while it is only sealed */
function putFace(date, visible) {
  face = DigiStage.buildFace(group, { ...letter, envelope: currentEnvelope, seal: currentSeal }, date);
  face.style.visibility = visible ? "visible" : "hidden";
  return face;
}

/* The postmark comes down on the stamp at the moment the letter is sent. */
function printPostmark(date) {
  const mark = face?.querySelector(".env-face-mark");
  if (!mark) return;
  mark.innerHTML = DigiStage.postmarkSvg(date);
  play("wax-press");
  if (!hasGsap || reducedMotion) return;
  gsap.fromTo(mark, { scale: 1.5, autoAlpha: 0, rotation: -7 }, { scale: 1, autoAlpha: 1, rotation: -3, duration: 0.22, ease: "power3.in" });
  gsap.fromTo(group, { y: SETTLE_SHIFT }, { y: SETTLE_SHIFT + 9, duration: 0.08, delay: 0.2, repeat: 1, yoyo: true });
}

async function sealLetter() {
  if (pressWax() || busy) return;
  await previewReady;
  if (!letter || DigiLetter.isEmpty(letter, currentMedia)) {
    showMessage('Your letter is empty. <a href="write.html" class="underline underline-offset-4">Write a few words first</a>, then come back to seal it.');
    message.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  busy = true;
  setButtonsDisabled(true);
  message?.classList.add("hidden");
  bringStageIntoView();

  const finish = async () => {
    localStorage.setItem("letterSealed", "true");
    putFace(null, false);
    face.fit();
    if (hasGsap) {
      await new Promise((r) => setTimeout(r, 450)); // a moment to see the seal
      await DigiStage.turnOver(group, face, true);
    } else face.style.visibility = "visible";
    showSealedPanel(true);
    $("sealed-heading")?.focus({ preventScroll: true });
    busy = false;
  };

  if (!hasGsap) {
    setSealedState();
    play("wax-press");
    finish();
    return;
  }
  const tl = reducedMotion ? reducedTimeline() : sealTimeline();
  tl.eventCallback("onComplete", finish);
  window.__sealTimeline = tl; // lets the automated tests step through the animation
  await window.DigiSound?.awake("paper-fold"); // it may be the first tap on this page
  tl.play();
}

sealButtons.forEach((btn) => btn.addEventListener("click", sealLetter));

/* ---------- unseal and edit ---------- */
/* The sealing played backwards, at the same calm pace (about 4.5 s):
   envelope comes back down, wax lifts off and goes back to its spot,
   flap opens, the letter slides out and unfolds, then the desk fades in. */

function unsealTimeline(go) {
  const flapSettings = { transformOrigin: flapOrigin(), transformPerspective: 1800 };
  gsap.set([flapOpen, flapClosed], flapSettings);
  // start from the sealed look: letter folded inside the pocket
  DigiStage.setFolded(fold, 1);
  gsap.set(stageLetter, { y: LETTER_IN_POCKET_Y, autoAlpha: 0 });

  const tl = gsap.timeline({ paused: true, onComplete: go });

  // 1. the envelope comes back down to its place under the letter's spot
  tl.to(group, { y: 0, duration: 0.6, ease: "power2.inOut" });

  // 2. the wax lifts off and goes back beside the envelope
  tl.addLabel("wax", 0.45);
  tl.to(stageSeal, { scale: 1.15, rotation: -14, duration: 0.25, ease: "power1.out" }, "wax");
  tl.to(stageSeal, { x: 0, y: 0, duration: 0.65, ease: "power2.inOut" }, "wax+=0.2");
  tl.to(stageSeal, { scale: 1, rotation: 0, duration: 0.25, ease: "power2.out" }, "wax+=0.8");

  // 3. the flap opens: closed flap lifts to edge-on, open flap continues up
  tl.addLabel("flap", "wax+=0.95");
  tl.set(stageLetter, { autoAlpha: 1 }, "flap");
  tl.to(flapClosed, { rotationX: 90, duration: 0.4, ease: "power1.in" }, "flap");
  tl.call(() => {
    gsap.set(flapClosed, { autoAlpha: 0 });
    gsap.set(flapOpen, { autoAlpha: 1, rotationX: -90 });
  }, null, "flap+=0.4");
  tl.to(flapOpen, { rotationX: 0, duration: 0.4, ease: "power2.out" }, "flap+=0.4");

  // 4. the letter slides out of the pocket, and opens as it comes free
  tl.addLabel("out", "flap+=0.65");
  tl.call(() => play("paper-out"), null, "out");
  tl.to(stageLetter, { y: 0, duration: 1.15, ease: DigiStage.HANDS.pull }, "out");
  tl.addLabel("unfold", "out+=0.85");
  DigiStage.unfold(tl, fold, "unfold");

  // 6. a short pause on the open letter, then the page fades to the desk
  tl.to("main", { autoAlpha: 0, duration: 0.4, ease: "power1.in" }, "unfold+=1.8");
  return tl;
}

function reducedUnsealTimeline(go) {
  DigiStage.setFolded(fold, 0);
  gsap.set(stageLetter, { y: 0, autoAlpha: 0 });
  const tl = gsap.timeline({ paused: true, onComplete: go });
  tl.to(stageSeal, { autoAlpha: 0, duration: 0.25 });
  tl.to(flapClosed, { autoAlpha: 0, duration: 0.25 });
  tl.set(group, { y: 0 });
  tl.set(flapOpen, { autoAlpha: 1, rotationX: 0 });
  tl.set(stageSeal, { x: 0, y: 0, rotation: 0 });
  tl.call(() => play("paper-out"));
  tl.to(stageLetter, { autoAlpha: 1, duration: 0.3 });
  tl.to(stageSeal, { autoAlpha: 1, duration: 0.2 });
  tl.to("main", { autoAlpha: 0, duration: 0.25 }, "+=0.3");
  return tl;
}

if (unsealBtn) {
  unsealBtn.addEventListener("click", async () => {
    if (busy || sending) return;
    busy = true;
    unsealBtn.disabled = true;
    await previewReady;
    localStorage.removeItem("letterSealed");
    // the writer is working on this letter again, so the desk must keep it
    localStorage.removeItem("letterFinished");
    sessionStorage.setItem("dlArrive", "unseal"); // the desk fades in gently
    const title = $("seal-title");
    if (title) title.textContent = "Opening your envelope";
    frame.classList.remove("is-sealed");
    bringStageIntoView();
    const go = () => {
      clearPreviewPhotoUrls();
      window.location.href = "write.html";
    };
    if (!hasGsap) return go();
    if (face) await DigiStage.turnOver(group, face, false);
    const tl = reducedMotion ? reducedUnsealTimeline(go) : unsealTimeline(go);
    window.__unsealTimeline = tl; // lets the automated tests step through it
    tl.play();
  });
}

/* ---------- send and share ---------- */
/* "Get the link" saves the sealed letter to Firestore once and shows its
   link. We remember the ID together with a copy of exactly what was sent
   (sentLetter). If the letter, envelope and seal are still the same, the
   same link is shown again; after any change the writer gets a fresh
   "Get the link" and a new letter. Saved letters are never edited. */

const SENT_KEY = "sentLetter";
const sendBtn = $("send-btn");
const linkBox = $("link-box");
const linkField = $("letter-link");
const copyBtn = $("copy-btn");
const shareBtn = $("share-btn");
const copyStatus = $("copy-status");
const sendError = $("send-error");
const unsealNote = $("unseal-note");
let sending = false;

const SEND_ERRORS = {
  offline: "You seem to be offline. Your letter is safe on this device. Connect to the internet and try again.",
  timeout: "Sending is taking too long. Your letter is safe on this device. Check your connection and try again.",
  invalid: "Your letter is empty. Unseal it and write a few words first.",
  "media-pending": "Media sending is currently unavailable. Return to the desk and try again later.",
  refused: "Saving was refused. Your draft is unchanged. Check the published rules before trying again.",
  failed: "We couldn't send your letter just now. Your letter is safe on this device. Please try again.",
};

function letterLink(id) {
  return new URL(`view.html?id=${encodeURIComponent(id)}`, window.location.href).href;
}

/* Wait for letter-store.js (a module, so it loads after this script). */
function getStore() {
  if (window.DigiLetterStore) return Promise.resolve(window.DigiLetterStore);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error("letter-store.js did not load");
      err.code = navigator.onLine ? "failed" : "offline";
      reject(err);
    }, 10000);
    document.addEventListener("letter-store-ready", () => {
      clearTimeout(timer);
      resolve(window.DigiLetterStore);
    }, { once: true });
  });
}

/* What this device would send right now. Same cleaning as letter-store.js,
   but available before the module has loaded. */
function currentFingerprint() {
  const l = DigiLetter.readLetter();
  return JSON.stringify({
    text: l.text, font: l.font, paper: l.paper, stickers: l.stickers,
    ...(l.textSize && l.textSize !== "standard" ? { textSize: l.textSize } : {}),
    ...(l.textAlign && l.textAlign !== "left" ? { textAlign: l.textAlign } : {}),
    ...(l.aligns ? { aligns: l.aligns } : {}),
    ...(l.layout ? { layout: l.layout } : {}),
    ...(l.to !== undefined ? { to: l.to } : {}),
    ...(l.from !== undefined ? { from: l.from } : {}),
    envelope: currentEnvelope, seal: currentSeal,
    ...(localStorage.getItem("mediaRevision") ? { mediaRevision: localStorage.getItem("mediaRevision") } : {}),
  });
}

function readSent() {
  try {
    const sent = JSON.parse(localStorage.getItem(SENT_KEY) || "null");
    if (sent && typeof sent.id === "string" && sent.fingerprint === currentFingerprint()) return sent;
  } catch {
    /* ignore a damaged value */
  }
  return null;
}

function showSendError(code) {
  if (!sendError) return;
  sendError.textContent = SEND_ERRORS[code] || SEND_ERRORS.failed;
  sendError.classList.remove("hidden");
}

function showSendState() {
  const sent = readSent();
  namesBox?.classList.toggle("hidden", Boolean(sent) && !namesOpen);
  $("names-again")?.classList.toggle("hidden", namesOpen);
  sendError?.classList.add("hidden");
  if (copyStatus) copyStatus.textContent = "";
  if (sent) {
    $("sealed-eyebrow").textContent = "Sent";
    $("sealed-heading").textContent = theirName() ? `Now give it to ${theirName()}` : "Your link is ready";
    if (sealedSummary) sealedSummary.textContent = "Paste the link into a message. This envelope is what they will see.";
    const title = $("seal-title");
    if (title) title.textContent = "Ready to go";
    sendBtn?.classList.add("hidden");
    linkBox?.classList.remove("hidden");
    unsealNote?.classList.remove("hidden");
    if (linkField) linkField.value = letterLink(sent.id);
    shareBtn?.classList.toggle("hidden", !navigator.share);
    // localhost links only open on the computer that made them
    const local = ["localhost", "127.0.0.1", "[::1]", "::1"].includes(window.location.hostname);
    $("local-note")?.classList.toggle("hidden", !local);
  } else {
    wakePicture();
    $("sealed-eyebrow").textContent = "Sealed";
    $("sealed-heading").textContent = "Write the names on it";
    if (sealedSummary) sealedSummary.textContent = "They show in the chat too, on the picture of your link. You can leave either one empty.";
    if (namesOpen && $("seal-title")) $("seal-title").textContent = "Sealed and ready";
    sendBtn?.classList.remove("hidden");
    linkBox?.classList.add("hidden");
    unsealNote?.classList.add("hidden");
    if (sendBtn) {
      sendBtn.disabled = false;
      sendBtn.textContent = "Get the link";
    }
  }
}

async function sendLetter() {
  if (sending || busy) return; // a second tap never sends a second letter
  sending = true;
  sendError?.classList.add("hidden");
  sendBtn.disabled = true;
  sendBtn.textContent = "Sending your letter";
  sendBtn.setAttribute("aria-busy", "true");
  if (unsealBtn) unsealBtn.disabled = true;
  nameFields.to.disabled = nameFields.from.disabled = true;
  const fingerprint = currentFingerprint();
  try {
    if (!navigator.onLine) {
      const err = new Error("offline");
      err.code = "offline";
      throw err;
    }
    if (window.DigiMedia) {
      await DigiMedia.settled();
    }
    const store = await getStore();
    const record = await store.readSendable();
    // the names on the envelope go along even when they are only read from the
    // letter: the link's picture shows them without ever reading the letter
    const outside = DigiStage.names(record);
    for (const key of ["to", "from"]) if (record[key] === undefined && outside[key]) record[key] = outside[key];
    const id = await store.saveLetter(record);
    // have the link's picture drawn now, so it is waiting when the link is pasted
    preparePicture(id);
    localStorage.setItem(SENT_KEY, JSON.stringify({ id, fingerprint, sentAt: Date.now() }));
    // This letter is done. The desk clears itself next time it is opened,
    // unless the writer unseals it or edits it first (see script.js).
    localStorage.setItem("letterFinished", "1");
    namesOpen = false;
    showSendState();
    if (window.matchMedia("(max-width: 1023px)").matches) showEnvelope();
    printPostmark(new Date());
    linkField?.focus({ preventScroll: true });
    linkField?.select();
  } catch (err) {
    console.warn("DigiLetters: sending failed", err);
    sendBtn.disabled = false;
    sendBtn.textContent = "Try again";
    showSendError(err && err.code);
  } finally {
    sending = false;
    sendBtn.removeAttribute("aria-busy");
    if (unsealBtn) unsealBtn.disabled = false;
    nameFields.to.disabled = nameFields.from.disabled = false;
  }
}

/* "Write another letter" (shown only after a successful send): the letter on
   the desk is already safe in the database, so the desk is cleared for a new
   one. Envelope, seal, handwriting and sound choices stay. If the desk does
   not match the sent letter (should not happen while the link box shows),
   nothing is cleared, so an unsent draft is never lost. */
async function writeAnother(event) {
  event.preventDefault();
  if (readSent()) {
    try { await window.DigiMedia?.clear(); } catch { showSendError("failed");return; }
    ["letterDraft", "letterAligns", "letterStickers", "letterSealed", "envelopeNames", "selectedTemplate", "letterFinished", "letterDraftSnapshot_preSharedScroll"].forEach((k) =>
      localStorage.removeItem(k)
    );
    // the paper chooser offers the link to the letter just sent, once
    try { sessionStorage.setItem("showLastLink", "1"); } catch {}
  }
  clearPreviewPhotoUrls();
  window.location.href = "templates.html";
}
$("another-btn")?.addEventListener("click", writeAnother);

async function copyLink() {
  const url = linkField ? linkField.value : "";
  let copied = false;
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
    } catch {
      copied = false;
    }
  }
  if (!copied && linkField) {
    // older browsers, and phones on plain http (for example over Wi-Fi)
    linkField.focus({ preventScroll: true });
    linkField.select();
    linkField.setSelectionRange(0, url.length);
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
  }
  if (copyStatus) {
    copyStatus.textContent = copied
      ? "Copied. Paste it into a message to send your letter."
      : "Press and hold the link above to copy it.";
  }
  if (copied && copyBtn) {
    copyBtn.textContent = "Copied";
    clearTimeout(copyLink.timer);
    copyLink.timer = setTimeout(() => (copyBtn.textContent = "Copy link"), 2500);
  }
}

/* After a quiet spell Netlify needs about 5 s for the first picture. Waking it while the
   names are being written means the real one comes quickly. Nothing about the letter is sent. */
function wakePicture() {
  if (wakePicture.done || location.protocol !== "https:") return;
  wakePicture.done = true;
  fetch("/preview/wake.jpg", { priority: "low" }).catch(() => {});
}

/* Sharing goes out at once, so the chat app would ask for the picture before it is
   drawn and fall back to a small one. Share waits for it, 3 seconds at most. */
function preparePicture(id) {
  if (location.protocol !== "https:") return;
  const picture = fetch(`/preview/${id}.jpg`).then((r) => r.blob()).catch(() => {});
  if (!shareBtn || !navigator.share) return;
  shareBtn.disabled = true;
  shareBtn.textContent = "One moment…";
  Promise.race([picture, new Promise((done) => setTimeout(done, 3000))]).then(() => {
    shareBtn.disabled = false;
    shareBtn.textContent = "Share";
  });
}

async function shareLink() {
  if (!navigator.share || !linkField) return;
  try {
    await navigator.share({
      title: "You've got a letter",
      text: "I wrote you a letter. Open it here:",
      url: linkField.value,
    });
  } catch {
    /* the writer closed the share sheet; nothing to do */
  }
}

sendBtn?.addEventListener("click", sendLetter);
copyBtn?.addEventListener("click", copyLink);
shareBtn?.addEventListener("click", shareLink);
linkField?.addEventListener("focus", () => linkField.select());

/* ---------- start: already sealed? ---------- */

if (localStorage.getItem("letterSealed") === "true" && letter && (!DigiLetter.isEmpty(letter) || localStorage.getItem("mediaRevision"))) {
  setSealedState();
  frame.classList.add("is-sealed");
  const sentBefore = readSent();
  putFace(sentBefore ? new Date(sentBefore.sentAt || Date.now()) : null, true);
  showSealedPanel(false);
} else {
  localStorage.removeItem("letterSealed");
}
