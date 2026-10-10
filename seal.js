/**
 * DigiLetters — Seal page
 *
 * The writer chooses an envelope colour and a wax seal, then taps
 * "Seal letter": the letter folds in half, slides into the envelope,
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

const STAGE_W = 1200;
const ENV_TOP = 700;              // where the envelope art sits on the stage
const FOLD_LINE = ENV_TOP + 440;  // flap hinge
const SEAL_CENTRE = { x: 600, y: ENV_TOP + 760 };
const SEAL_REST = { left: 960, top: 520 }; // seal waiting beside the letter
const SEAL_SIZE = 190;
const LETTER_SCALE = 1.3;
const LETTER_IN_POCKET_Y = FOLD_LINE + 25; // top of the folded letter inside
const SETTLE_SHIFT = -350;        // envelope moves up to the middle when sealed

const ENVELOPES = { kraft: "Kraft", ivory: "Ivory", sage: "Sage" };
const SEALS = {
  "red-floral": "Red floral",
  quill: "Quill",
  "gold-wheat": "Gold wheat",
  "green-moon": "Green moon",
};
const DEFAULT_ENVELOPE = "kraft";
const DEFAULT_SEAL = "red-floral";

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
const soundBtn = $("sound-btn");
const unsealBtn = $("unseal-btn");
const sealButtons = [$("seal-btn"), $("seal-btn-mobile")].filter(Boolean);

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const hasGsap = typeof gsap !== "undefined";

let currentEnvelope = DEFAULT_ENVELOPE;
let currentSeal = DEFAULT_SEAL;
let busy = false;

/* ---------- scale the stage to the screen ---------- */

function fitStage() {
  if (!frame || !stage) return;
  const scale = frame.clientWidth / STAGE_W || 1;
  stage.style.transform = `scale(${scale})`;
  stage.dataset.scale = String(scale);
}

if (frame && stage) {
  fitStage();
  if (window.ResizeObserver) new ResizeObserver(fitStage).observe(frame);
  else window.addEventListener("resize", fitStage);
}

/* ---------- the letter, split into two halves so it can fold ---------- */

const letter = window.DigiLetter ? DigiLetter.readLetter() : null;
let foldTop, foldBottom, foldFront, foldBack, foldShade;

function buildFoldingLetter() {
  if (!letter || !stageLetter) return;
  stageLetter.innerHTML = "";

  // top half: the upper 300 px of the letter
  foldTop = document.createElement("div");
  foldTop.className = "fold-half";
  foldTop.style.top = "0";
  foldTop.style.zIndex = "1"; // keeps its stickers under the folded-over half
  const topInner = document.createElement("div");
  DigiLetter.renderLetter(topInner, letter);
  foldTop.appendChild(topInner);

  // bottom half: the lower 300 px. It hinges on its top edge.
  foldBottom = document.createElement("div");
  foldBottom.className = "fold-half";
  foldBottom.style.top = "300px";
  foldBottom.style.transformOrigin = "50% 0%";
  foldBottom.style.zIndex = "2";

  foldFront = document.createElement("div");
  foldFront.style.position = "absolute";
  foldFront.style.left = "0";
  foldFront.style.top = "-300px";
  DigiLetter.renderLetter(foldFront, letter);

  // the back of the paper, seen once the half has turned over.
  // Plain paper: the back of a sheet has no printed corners.
  foldBack = document.createElement("div");
  foldBack.style.cssText =
    "position:absolute;inset:0;visibility:hidden;background-size:500px 600px;" +
    "background-position:center bottom;filter:brightness(0.93) saturate(0.9);" +
    "transform:scaleY(-1);";
  foldBack.style.backgroundImage = "url('assets/templates/Paper-plain.jpg')";

  // a soft shadow that deepens as the paper turns
  foldShade = document.createElement("div");
  foldShade.style.cssText =
    "position:absolute;inset:0;opacity:0;pointer-events:none;" +
    "background:linear-gradient(to bottom, rgba(40,25,10,0.35), rgba(40,25,10,0.05));";

  foldBottom.append(foldFront, foldBack, foldShade);
  stageLetter.append(foldTop, foldBottom);
}

buildFoldingLetter();

/* ---------- envelope colour ---------- */

function applyEnvelope(colour) {
  if (!ENVELOPES[colour]) colour = DEFAULT_ENVELOPE;
  ["flap-open", "back", "front", "flap-closed"].forEach((part) => {
    const img = $(`env-${part}`);
    if (img) img.src = `assets/envelope/${colour}/env-${part}.webp`;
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
    stageSeal.src = `assets/seal/seal-${design}-whole.png`;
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

let soundOn = localStorage.getItem("soundOn") !== "false"; // on unless turned off
const sounds = {
  slide: new Audio("assets/sounds/paper-slide-in.mp3"),
  press: new Audio("assets/sounds/wax-press.mp3"),
  slideOut: new Audio("assets/sounds/paper-slide-out.mp3"),
};
Object.values(sounds).forEach((a) => {
  a.preload = "auto";
  a.volume = 0.8;
});

function play(name) {
  if (!soundOn || !sounds[name]) return;
  try {
    sounds[name].currentTime = 0;
    const p = sounds[name].play();
    if (p && p.catch) p.catch(() => {}); // the browser may block it; never break the page
  } catch {
    /* ignore */
  }
}

function showSoundState() {
  if (!soundBtn) return;
  soundBtn.setAttribute("aria-pressed", soundOn ? "true" : "false");
  soundBtn.textContent = soundOn ? "Sound on" : "Sound off";
}

if (soundBtn) {
  showSoundState();
  soundBtn.addEventListener("click", () => {
    soundOn = !soundOn;
    localStorage.setItem("soundOn", String(soundOn));
    showSoundState();
  });
}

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
  if (sealedSummary) {
    sealedSummary.textContent = `${ENVELOPES[currentEnvelope]} envelope, ${SEALS[currentSeal].toLowerCase()} wax seal.`;
  }
  const title = $("seal-title");
  if (title) title.textContent = "Sealed and ready";
  $("seal-intro")?.classList.add("hidden");
  choosePanel?.classList.add("hidden");
  mobileBar?.classList.add("hidden");
  sealedPanel?.classList.remove("hidden");
  showSendState();
  if (scroll && window.matchMedia("(max-width: 1023px)").matches) {
    sealedPanel.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "center" });
  }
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

// seal: GSAP moves it from its resting spot to the flap tip with x / y
const SEAL_TO = {
  x: SEAL_CENTRE.x - SEAL_SIZE / 2 - SEAL_REST.left,
  y: SEAL_CENTRE.y - SEAL_SIZE / 2 - SEAL_REST.top,
};

function flapOrigin() {
  // the hinge, measured inside the 1200 x 1200 envelope image
  return `50% ${440 / 1200 * 100}%`;
}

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
  gsap.set(foldBottom, { transformPerspective: 1600, transformOrigin: "50% 0%" });

  // 1. fold: the bottom half turns up over the top half (0.8 s)
  let flipped = false;
  tl.to(foldBottom, {
    rotationX: 180,
    duration: 0.8,
    ease: "power2.inOut",
    onUpdate() {
      const r = gsap.getProperty(foldBottom, "rotationX");
      const past = r > 90;
      if (past !== flipped) {
        flipped = past;
        foldFront.style.visibility = past ? "hidden" : "visible";
        foldBack.style.visibility = past ? "visible" : "hidden";
      }
    },
  });
  tl.to(foldShade, { opacity: 1, duration: 0.4, ease: "power1.in" }, 0);
  tl.to(foldShade, { opacity: 0.25, duration: 0.4, ease: "power1.out" }, 0.4);

  // 2. slide in: the folded letter drops into the pocket, behind the front (0.9 s)
  tl.addLabel("slide", "+=0.1");
  tl.call(() => play("slide"), null, "slide");
  tl.to(stageLetter, { y: LETTER_IN_POCKET_Y, duration: 0.9, ease: "power2.inOut" }, "slide");

  // 3. flap closes: the open flap swings forward to edge-on, then the closed
  //    flap continues down to lie flat (0.7 s)
  tl.addLabel("flap", "+=0.05");
  tl.to(flapOpen, { rotationX: -90, duration: 0.35, ease: "power1.in" }, "flap");
  tl.call(() => {
    gsap.set(flapOpen, { autoAlpha: 0 });
    flapClosed.classList.remove("invisible");
    gsap.set(flapClosed, { autoAlpha: 1, rotationX: 90 });
  }, null, "flap+=0.35");
  tl.to(flapClosed, { rotationX: 0, duration: 0.35, ease: "power2.out" }, "flap+=0.35");
  tl.set(stageLetter, { autoAlpha: 0 }, "flap+=0.7"); // hidden inside now

  // 4. wax: the seal lifts, travels to the flap tip and presses down (0.9 s)
  tl.addLabel("wax", "flap+=0.55");
  tl.to(stageSeal, { scale: 1.18, rotation: -16, duration: 0.2, ease: "power1.out" }, "wax");
  tl.to(stageSeal, { x: SEAL_TO.x, y: SEAL_TO.y, duration: 0.5, ease: "power2.inOut" }, "wax+=0.15");
  tl.to(stageSeal, { scale: 0.9, rotation: -4, duration: 0.12, ease: "power3.in" }, "wax+=0.65");
  tl.call(() => play("press"), null, "wax+=0.74");
  tl.to(stageSeal, { scale: 1.03, duration: 0.1, ease: "power2.out" }, "wax+=0.77");
  tl.to(stageSeal, { scale: 1, rotation: -6, duration: 0.18, ease: "back.out(2)" }, "wax+=0.87");

  // 5. settle: the envelope rises to the middle and gives a small bounce
  tl.addLabel("settle", "wax+=1.05");
  tl.to(group, { y: SETTLE_SHIFT - 18, duration: 0.5, ease: "power2.inOut" }, "settle");
  tl.to(group, { y: SETTLE_SHIFT, duration: 0.3, ease: "power2.out" }, "settle+=0.5");
  return tl;
}

/* Reduced motion: the same story told with quick fades. */
function reducedTimeline() {
  const tl = gsap.timeline({ paused: true });
  tl.call(() => play("slide"));
  tl.to(stageLetter, { autoAlpha: 0, duration: 0.3 });
  tl.to(flapOpen, { autoAlpha: 0, duration: 0.2 });
  tl.call(() => {
    flapClosed.classList.remove("invisible");
    gsap.set(flapClosed, { autoAlpha: 0 });
  });
  tl.to(flapClosed, { autoAlpha: 1, duration: 0.25 });
  tl.set(stageSeal, { x: SEAL_TO.x, y: SEAL_TO.y, rotation: -6 });
  tl.call(() => play("press"));
  tl.set(group, { y: SETTLE_SHIFT });
  return tl;
}

function sealLetter() {
  if (busy) return;
  if (!letter || DigiLetter.isEmpty(letter)) {
    showMessage('Your letter is empty. <a href="write.html" class="underline underline-offset-4">Write a few words first</a>, then come back to seal it.');
    message.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  busy = true;
  setButtonsDisabled(true);
  message?.classList.add("hidden");
  bringStageIntoView();

  const finish = () => {
    localStorage.setItem("letterSealed", "true");
    showSealedPanel(true);
    busy = false;
  };

  if (!hasGsap) {
    setSealedState();
    play("press");
    finish();
    return;
  }
  const tl = reducedMotion ? reducedTimeline() : sealTimeline();
  tl.eventCallback("onComplete", finish);
  window.__sealTimeline = tl; // lets the automated tests step through the animation
  tl.play();
}

sealButtons.forEach((btn) => btn.addEventListener("click", sealLetter));

/* ---------- unseal and edit ---------- */
/* The sealing played backwards, at the same calm pace (about 4.5 s):
   envelope comes back down, wax lifts off and goes back to its spot,
   flap opens, the letter slides out and unfolds, then the desk fades in. */

function setFaces(showFront) {
  if (!foldFront || !foldBack) return;
  foldFront.style.visibility = showFront ? "visible" : "hidden";
  foldBack.style.visibility = showFront ? "hidden" : "visible";
}

function unsealTimeline(go) {
  const flapSettings = { transformOrigin: flapOrigin(), transformPerspective: 1800 };
  gsap.set([flapOpen, flapClosed], flapSettings);
  // start from the sealed look: letter folded inside the pocket
  gsap.set(foldBottom, { rotationX: 180, transformPerspective: 1600, transformOrigin: "50% 0%" });
  gsap.set(foldShade, { opacity: 0.25 });
  setFaces(false);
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

  // 4. the letter slides out of the pocket
  tl.addLabel("out", "flap+=0.85");
  tl.call(() => play("slideOut"), null, "out");
  tl.to(stageLetter, { y: 0, duration: 1.0, ease: "power2.inOut" }, "out");

  // 5. it unfolds
  let front = false;
  tl.addLabel("unfold", "out+=1.05");
  tl.to(foldBottom, {
    rotationX: 0,
    duration: 0.85,
    ease: "power2.inOut",
    onUpdate() {
      const nowFront = gsap.getProperty(foldBottom, "rotationX") < 90;
      if (nowFront !== front) {
        front = nowFront;
        setFaces(front);
      }
    },
  }, "unfold");
  tl.to(foldShade, { opacity: 0, duration: 0.85, ease: "power1.inOut" }, "unfold");

  // 6. a short pause on the open letter, then the page fades to the desk
  tl.to("main", { autoAlpha: 0, duration: 0.4, ease: "power1.in" }, "unfold+=1.25");
  return tl;
}

function reducedUnsealTimeline(go) {
  gsap.set(foldBottom, { rotationX: 0 });
  setFaces(true);
  gsap.set(stageLetter, { y: 0, autoAlpha: 0 });
  const tl = gsap.timeline({ paused: true, onComplete: go });
  tl.to(stageSeal, { autoAlpha: 0, duration: 0.25 });
  tl.to(flapClosed, { autoAlpha: 0, duration: 0.25 });
  tl.set(group, { y: 0 });
  tl.set(flapOpen, { autoAlpha: 1, rotationX: 0 });
  tl.set(stageSeal, { x: 0, y: 0, rotation: 0 });
  tl.call(() => play("slideOut"));
  tl.to(stageLetter, { autoAlpha: 1, duration: 0.3 });
  tl.to(stageSeal, { autoAlpha: 1, duration: 0.2 });
  tl.to("main", { autoAlpha: 0, duration: 0.25 }, "+=0.3");
  return tl;
}

if (unsealBtn) {
  unsealBtn.addEventListener("click", () => {
    if (busy || sending) return;
    busy = true;
    unsealBtn.disabled = true;
    localStorage.removeItem("letterSealed");
    sessionStorage.setItem("dlArrive", "unseal"); // the desk fades in gently
    const title = $("seal-title");
    if (title) title.textContent = "Opening your envelope";
    bringStageIntoView();
    const go = () => (window.location.href = "write.html");
    if (!hasGsap) return go();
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
    envelope: currentEnvelope, seal: currentSeal,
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
  sendError?.classList.add("hidden");
  if (copyStatus) copyStatus.textContent = "";
  if (sent) {
    $("sealed-eyebrow").textContent = "Sent";
    $("sealed-heading").textContent = "Your link is ready";
    const title = $("seal-title");
    if (title) title.textContent = "Ready to share";
    sendBtn?.classList.add("hidden");
    linkBox?.classList.remove("hidden");
    unsealNote?.classList.remove("hidden");
    if (linkField) linkField.value = letterLink(sent.id);
    shareBtn?.classList.toggle("hidden", !navigator.share);
    // localhost links only open on the computer that made them
    const local = ["localhost", "127.0.0.1", "[::1]", "::1"].includes(window.location.hostname);
    $("local-note")?.classList.toggle("hidden", !local);
  } else {
    $("sealed-eyebrow").textContent = "Sealed";
    $("sealed-heading").textContent = "Your letter is sealed";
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
  const fingerprint = currentFingerprint();
  try {
    if (!navigator.onLine) {
      const err = new Error("offline");
      err.code = "offline";
      throw err;
    }
    const store = await getStore();
    const id = await store.saveLetter(store.readSendable());
    localStorage.setItem(SENT_KEY, JSON.stringify({ id, fingerprint, sentAt: Date.now() }));
    showSendState();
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
  }
}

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

if (localStorage.getItem("letterSealed") === "true" && letter && !DigiLetter.isEmpty(letter)) {
  setSealedState();
  showSealedPanel(false);
} else {
  localStorage.removeItem("letterSealed");
}
