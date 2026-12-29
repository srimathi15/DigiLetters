/**
 * DigiLetters — recipient page (view.html)
 *
 * Reads ?id= from the link, fetches the letter from Firestore and shows the
 * sealed envelope exactly as the sender saw it: same envelope colour, same
 * wax seal, same 1200 x 1900 stage (stage-common.js).
 *
 * States: loading -> envelope, or loading -> problem (with Try again where
 * that can help).
 *
 * Opening (tap the envelope or the seal, about 4.5 s): the wax cracks in two
 * and the halves fall away, the flap opens, the letter slides out and
 * unfolds, and the envelope fades away. Reduced motion: quick fades.
 *
 * Then the letter moves into the reading view: the same renderer as the
 * sender's desk, as wide as the screen allows. "Write a letter back" asks
 * first if this device has an unsent letter. A letter opened before on this
 * device goes straight to the reading view, with "Replay the opening".
 *
 * Saved (localStorage): soundOn, openedLetters (IDs opened on this device).
 */

const $ = (id) => document.getElementById(id);
const S = window.DigiStage;

const loadingBox = $("view-loading");
const problemBox = $("view-problem");
const envelopeBox = $("view-envelope");
const readingBox = $("view-reading");
const retryBtn = $("retry-btn");
const stageLetter = $("stage-letter");
const stageSeal = $("stage-seal");

const group = $("env-group");
const flapOpen = $("env-flap-open");
const flapClosed = $("env-flap-closed");
const openBtn = $("open-btn");

const hasGsap = typeof gsap !== "undefined";
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let currentLetter = null;
let fold = {};
let halves = [];
let glow = null;
let opening = false;
let face = null;      // the front of the envelope
let faceUp = false;
const AHEAD = 0.002;
let turning = false;

/* While it waits, the envelope sits just under its title, and larger than the
   stage on wide screens. Opening brings it back to its place in the stage. */
const waitZoom = () => (window.innerHeight <= 480 ? 1.7 : window.innerWidth >= 1024 ? 1.4 : 1);
const waitShift = () => (window.innerHeight <= 480 ? -560 : window.innerWidth >= 1024 ? -660 : -740);
function placeWaiting() {
  const zoom = hasGsap ? waitZoom() : 1;
  const shift = waitShift();
  if (hasGsap) gsap.set(group, { y: shift, scale: zoom, transformOrigin: "600px 1500px" });
  else group.style.transform = `translateY(${shift}px)`;
  // the button is 720 stage pixels tall and made for a shift of -560
  openBtn.style.transform = `translateY(${((shift + 560) / 720) * 100}%) scale(${zoom})`;
  $("view-hint").style.top = `${((1500 + shift + 360 * zoom + 50) / S.STAGE_H) * 100}%`;
}
window.addEventListener("resize", () => { if (!opening && !turning && currentLetter) placeWaiting(); });

let recipientMediaUrls = [];

function clearRecipientMediaUrls() {
  recipientMediaUrls.forEach((u) => {
    try { URL.revokeObjectURL(u); } catch {}
  });
  recipientMediaUrls = [];
}

window.addEventListener("pagehide", clearRecipientMediaUrls);

function prepareRecipientMedia(letter) {
  clearRecipientMediaUrls();
  if (!letter || !letter.media) {
    if (letter) letter.preparedMedia = null;
    return;
  }
  const photos = (letter.media.photos || []).map((p) => {
    let url = p.url || p.file;
    if (!url && p.blob) {
      url = URL.createObjectURL(p.blob);
      recipientMediaUrls.push(url);
    }
    return {
      ...p,
      url,
      file: url,
    };
  });
  let voice = null;
  if (letter.media.voice) {
    let voiceUrl = letter.media.voice.url;
    if (!voiceUrl && letter.media.voice.blob) {
      voiceUrl = URL.createObjectURL(letter.media.voice.blob);
      recipientMediaUrls.push(voiceUrl);
    }
    voice = {
      ...letter.media.voice,
      url: voiceUrl,
    };
  }
  letter.preparedMedia = (photos.length > 0 || voice) ? { photos, voice } : null;
}

/* ---------- reading the link ---------- */

/* Chat apps sometimes add a full stop or a bracket after a link, or change
   letter case. Pull out the ID if it is in there, otherwise say what is
   wrong: no ID at all, or an ID that was cut short. */
function readLinkId() {
  const raw = (new URLSearchParams(window.location.search).get("id") || "").trim().toLowerCase();
  if (!raw) return { problem: "none" };
  const match = raw.match(/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/);
  if (match) return { id: match[0] };
  return { problem: "incomplete" };
}

/* ---------- states ---------- */

const PROBLEMS = {
  none: {
    title: "There's no letter in this link",
    text: "This link doesn't point to a letter. If someone sent you one, ask them to send the whole link again.",
    retry: false,
  },
  incomplete: {
    title: "This link looks incomplete",
    text: "Part of the link may have been cut off when it was copied. Ask the sender to send the whole link again.",
    retry: false,
  },
  notfound: {
    title: "We couldn't find this letter",
    text: "Check that the whole link was copied. If it was, ask the sender to send it again.",
    retry: false,
  },
  // The database refuses a letter that does not exist or has passed its 30 days
  // in exactly the same way, so both land here. Retrying would never help.
  refused: {
    title: "We couldn't find this letter",
    text: "Check that the whole link was copied. Letters are kept for 30 days after they are sent, so this one may have expired. Otherwise, ask the sender to send it again.",
    retry: false,
  },
  offline: {
    title: "You seem to be offline",
    text: "Your letter is waiting. Connect to the internet and try again.",
    retry: true,
  },
  timeout: {
    title: "This is taking longer than usual",
    text: "Your letter is waiting. Check your connection and try again.",
    retry: true,
  },
  failed: {
    title: "We couldn't open this letter just now",
    text: "Please try again in a moment.",
    retry: true,
  },
};

function show(which) {
  loadingBox.classList.toggle("hidden", which !== "loading");
  problemBox.classList.toggle("hidden", which !== "problem");
  envelopeBox.classList.toggle("hidden", which !== "envelope");
  readingBox.classList.toggle("hidden", which !== "reading");
  $("view-title").classList.toggle("hidden", which === "reading"); // reading comes first
}

function showProblem(kind) {
  const p = PROBLEMS[kind] || PROBLEMS.failed;
  $("problem-title").textContent = p.title;
  $("problem-text").textContent = p.text;
  retryBtn.classList.toggle("hidden", !p.retry);
  $("view-eyebrow").textContent = kind === "offline" || kind === "timeout" || kind === "failed"
    ? "Someone wrote to you"
    : "DigiLetters";
  $("view-title").textContent = p.retry ? "You've got a letter" : "Letter not found";
  document.title = `${p.retry ? "You've got a letter" : "Letter not found"} · DigiLetters`;
  show("problem");
}

/* ---------- the sealed envelope ---------- */

/* The same "sealed" look the sender ends on: envelope moved up to the
   middle, flap closed, wax on the flap, letter folded inside. */
function setSealedLook(letter) {
  S.ENVELOPE_PARTS.forEach((part) => {
    const img = $(`env-${part}`);
    if (img) img.src = S.envelopeSrc(letter.envelope, part);
  });
  stageSeal.src = S.sealSrc(letter.seal, "whole");
  stageSeal.alt = `${S.SEALS[letter.seal] || "Wax"} seal`;

  // the two cracked halves sit exactly on top of the whole seal (same image
  // size), hidden until the seal breaks
  halves.forEach((h) => h.remove());
  if (!glow) {
    glow = document.createElement("div");
    glow.className = "seal-glow";
    glow.style.left = `${S.SEAL_CENTRE.x}px`; // behind the wax
    glow.style.top = `${S.SEAL_CENTRE.y}px`;
    stageSeal.before(glow);
  }
  halves = ["half-left", "half-right"].map((kind) => {
    const img = document.createElement("img");
    img.className = stageSeal.className;
    img.src = S.sealSrc(letter.seal, kind);
    img.alt = "";
    img.style.visibility = "hidden";
    group.appendChild(img);
    return img;
  });

  // the letter is inside, folded, ready to come out
  fold = S.buildFoldingLetter(stageLetter, letter, letter.preparedMedia);

  if (hasGsap) {
    // what comes later is there already, too faint to see: a phone then draws it
    // while the envelope waits, not in the middle of the opening
    gsap.set(stageLetter, { y: S.LETTER_IN_POCKET_Y, autoAlpha: AHEAD });
    gsap.set(flapOpen, { autoAlpha: AHEAD, y: 0 });
    gsap.set(flapClosed, { autoAlpha: 1, rotationX: 0 });
    gsap.set(["#env-back", "#env-front"], { autoAlpha: 1, y: 0 });
    gsap.set(["#view-hint", "#view-title"], { autoAlpha: 1 });
    gsap.set(stageSeal, { autoAlpha: 1, scale: 1 });
    gsap.set([stageSeal, ...halves], { x: S.SEAL_TO.x, y: S.SEAL_TO.y, rotation: -6 });
    gsap.set(halves, { autoAlpha: AHEAD });
  } else {
    stageLetter.style.visibility = "hidden";
    flapOpen.style.visibility = "hidden";
    const sealAt = `translate(${S.SEAL_TO.x}px, ${S.SEAL_TO.y}px) rotate(-6deg)`;
    [stageSeal, ...halves].forEach((el) => (el.style.transform = sealAt));
  }
  placeWaiting();
  S.setFolded(fold, 1);
  // it arrives face up: their name, a stamp and the date it was sent
  face = S.buildFace(group, letter, letter.createdAt);
  face.style.visibility = "visible";
  faceUp = true;
  const { to: name, from } = S.names(letter);
  openBtn.setAttribute("aria-label", `An envelope${name ? ` addressed to ${name}` : " for you"}${from ? `, from ${from}` : ""}. Turn it over`);
  $("view-hint-text").textContent = "Turn it over";
  glow?.classList.remove("seal-invite");
  opening = false;
  openBtn.disabled = false;
  openBtn.removeAttribute("aria-hidden");
}

/* The envelope only appears when everything it needs is here and unpacked, the
   letter's paper and handwriting too. It used to give up after 4 s, and on a slow
   line the flap and the wax then dropped in while the letter was being opened. */
const LONGEST_WAIT = 15000; // then show what there is
const atMost = (ms, wait) => Promise.race([wait, new Promise((r) => setTimeout(r, ms))]);
function whenImagesReady() {
  const imgs = [...envelopeBox.querySelectorAll("img")];
  const unpacked = imgs.map((img) => (img.decode ? img.decode().catch(() => {}) : Promise.resolve()));
  return atMost(LONGEST_WAIT, Promise.all([...unpacked, readingImagesReady]));
}

/* The handwriting has to be here before the letter is laid out: the lines are
   measured, and would move when it arrives later. */
function whenHandwritingReady(letter) {
  if (!document.fonts?.load) return Promise.resolve();
  const probe = document.createElement("span");
  probe.className = `letter-ink ${letter.font || DigiHand.HAND}`;
  probe.style.cssText = "position:absolute;visibility:hidden";
  document.body.append(probe);
  const family = getComputedStyle(probe).fontFamily;
  probe.remove();
  const load = (f, text) => document.fonts.load(`20px ${f}`, text).catch(() => {});
  return atMost(LONGEST_WAIT, Promise.all([
    load(family, letter.text || "a"),
    load("'Pinyon Script'", "a"), // the names on the envelope
    load("'Libre Caslon Condensed'", "a"), // under the open letter
  ]));
}

/* ---------- sound ---------- */

const play = (name, level) => window.DigiSound?.play(name, level);
const awake = () => window.DigiSound?.awake("wax-crack") || Promise.resolve();

/* ---------- breaking the seal ---------- */

function openTimeline() {
  const tl = gsap.timeline({ paused: true });
  gsap.set([flapOpen, flapClosed], { transformOrigin: S.flapOrigin(), transformPerspective: 1800 });

  // the hint and sound button step aside
  tl.to("#view-hint", { autoAlpha: 0, duration: 0.3 }, 0);

  // 1. a small press and a hairline crack; then the halves let go and fall,
  //    already on their way as the flap lifts under them
  tl.to(stageSeal, { scale: 0.95, duration: 0.1, ease: "power1.in" }, 0);
  tl.addPause(0.09, () => awake().then(() => tl.play())); // it gives when it can be heard
  tl.addLabel("crack", 0.1);
  tl.call(() => play("wax-crack"), null, "crack");
  tl.set(stageSeal, { autoAlpha: 0 }, "crack");
  tl.set(halves, { autoAlpha: 1, scale: 0.95 }, "crack");
  tl.to(halves, { scale: 1, duration: 0.16, ease: "power2.out" }, "crack");
  tl.to(halves[0], { x: "-=3", rotation: "-=1.5", duration: 0.06, ease: "power2.out" }, "crack");
  tl.to(halves[1], { x: "+=3", rotation: "+=1.5", duration: 0.06, ease: "power2.out" }, "crack");
  S.dropWax(tl, halves, "crack+=0.2", 520, 1);

  // 2. the envelope moves down to make room, and the flap opens
  tl.addLabel("flap", "crack+=0.34");
  tl.to(group, { y: 0, scale: 1, duration: 1.05, ease: "sine.inOut" }, "flap");
  tl.to(flapClosed, { rotationX: 90, duration: 0.5, ease: S.HANDS.lift }, "flap+=0.05");
  tl.set(flapClosed, { autoAlpha: 0 }, "flap+=0.55");
  tl.set(flapOpen, { autoAlpha: 1, rotationX: -90 }, "flap+=0.55");
  tl.set(stageLetter, { autoAlpha: 1 }, "flap+=0.55");
  tl.to(flapOpen, { rotationX: 0, duration: 0.55, ease: S.HANDS.fallOpen }, "flap+=0.55");

  // 3. the letter slides out of the pocket
  tl.addLabel("out", "flap+=0.85");
  tl.call(() => play("paper-out"), null, "out+=0.1");
  tl.to(stageLetter, { y: 0, duration: 1.3, ease: S.HANDS.pull }, "out");
  const crooked = S.wobble(1);
  tl.to(stageLetter, { rotation: crooked, x: crooked * 6, duration: 0.6, ease: "sine.inOut" }, "out+=0.1");
  tl.to(stageLetter, { rotation: 0, x: 0, duration: 0.55, ease: "sine.inOut" }, "out+=0.7");

  // 4. it opens as it comes free: the greeting first, then the rest
  tl.addLabel("unfold", "out+=1.12");
  S.unfold(tl, fold, "unfold");

  // 5. the envelope fades away, leaving the letter on the desk
  tl.to([flapOpen, "#env-back", "#env-front"], { autoAlpha: 0, y: "+=90", duration: 0.8, ease: "sine.inOut" }, "unfold+=0.35");
  tl.to("#view-title", { autoAlpha: 0, duration: 0.5, ease: "power1.inOut" }, "unfold+=0.5");
  tl.to({}, { duration: 0.25 }); // a short pause on the open letter
  return tl;
}

function reducedOpenTimeline() {
  const tl = gsap.timeline({ paused: true });
  tl.to("#view-hint", { autoAlpha: 0, duration: 0.2 }, 0);
  tl.call(() => awake().then(() => play("wax-crack")), null, 0);
  tl.to(stageSeal, { autoAlpha: 0, duration: 0.25 }, 0);
  tl.to(flapClosed, { autoAlpha: 0, duration: 0.25 }, 0.1);
  tl.set(group, { y: 0, scale: 1 });
  tl.set(flapOpen, { autoAlpha: 1, rotationX: 0 });
  tl.call(() => S.setFolded(fold, 0));
  tl.set(stageLetter, { y: 0 });
  tl.to(stageLetter, { autoAlpha: 1, duration: 0.3 });
  tl.to([flapOpen, "#env-back", "#env-front", "#view-title"], { autoAlpha: 0, duration: 0.3 });
  return tl;
}

/* The open look without animation (no GSAP). */
function setOpenLook() {
  [stageSeal, ...halves, flapClosed, flapOpen, $("env-back"), $("env-front"), $("view-hint")].forEach(
    (el) => el && (el.style.visibility = "hidden")
  );
  group.style.transform = "none";
  stageLetter.style.visibility = "visible";
  stageLetter.style.transform = `scale(${S.LETTER_SCALE})`;
  S.setFolded(fold, 0);
}

async function finishOpening() {
  rememberOpened(currentLetter.id);
  // the reading view's paper, stickers and photos were fetched while the
  // envelope waited; on a slow connection, hold the open letter a moment
  // longer rather than hand over to a half-painted page
  await Promise.race([readingImagesReady, new Promise((r) => setTimeout(r, 2500))]);
  const from = stageLetter.getBoundingClientRect(); // where the letter is now
  showReading(from, holdStage());
  window.DigiSound?.music(); // the piano, once the letter is open
  document.dispatchEvent(new CustomEvent("letter-opened", { detail: currentLetter }));
}

/* Keep the stage (with the open letter on it) pinned on top for a moment
   while the reading view is drawn underneath, so the hand-over never shows a
   half-drawn letter. Returns the function that lets go of it. */
function holdStage() {
  if (!hasGsap || reducedMotion) return null;
  const r = envelopeBox.getBoundingClientRect();
  const frameBefore = $("seal-frame").getBoundingClientRect().top;
  const props = { position: "fixed", top: `${r.top}px`, left: `${r.left}px`, width: `${r.width}px`, zIndex: "40", pointerEvents: "none", margin: "0" };
  Object.assign(envelopeBox.style, props);
  // a pinned box keeps its first child's top margin inside it (in the page
  // that margin "collapses" outward), so correct by however far it moved
  const moved = $("seal-frame").getBoundingClientRect().top - frameBefore;
  if (moved) envelopeBox.style.top = `${r.top - moved}px`;
  return () => {
    envelopeBox.classList.add("hidden");
    gsap.set(envelopeBox, { clearProps: "opacity" });
    Object.keys(props).forEach((p) => (envelopeBox.style[p] = ""));
  };
}

/* The reading view paints the paper from different images than the folding
   letter (a middle strip plus the ends of the sheet). Fetch and decode them, the envelope
   and the stickers, photos and frames, as soon as the letter arrives, so the
   hand-off from the animation has nothing left to load. */
let readingImagesReady = Promise.resolve();
let keptImages = []; // held so the browser keeps them decoded
function preloadReadingImages(letter) {
  const urls = new Set();
  S.ENVELOPE_PARTS.forEach((part) => urls.add(S.envelopeSrc(letter.envelope, part)));
  ["whole", "half-left", "half-right"].forEach((kind) => urls.add(S.sealSrc(letter.seal, kind)));
  if (letter.paper) {
    urls.add(letter.paper);
    if (DigiLetter.middlePaper) urls.add(DigiLetter.middlePaper(letter.paper));
  }
  (letter.stickers || []).forEach((s) => s && s.file && urls.add(s.file));
  urls.add("assets/templates/Paper-plain.jpg"); // the back of the folded sheet
  urls.add("assets/ui/cover/paper-sand.webp"); // the front of the envelope
  const photos = (letter.preparedMedia && letter.preparedMedia.photos) || [];
  photos.forEach((p) => {
    const u = p.file || p.url;
    if (u) urls.add(u);
    if (window.DigiFrames) urls.add(window.DigiFrames.FRAMES[window.DigiFrames.key(p.frame)].src);
  });
  keptImages = [];
  const loads = [...urls].map((u) => new Promise((done) => {
    const img = new Image();
    keptImages.push(img);
    img.onload = () => (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(done);
    img.onerror = done;
    img.src = assetUrl(u);
  }));
  return atMost(LONGEST_WAIT, Promise.all(loads));
}

/* ---------- reading the letter ---------- */

const OPENED_KEY = "openedLetters";
const readFrame = $("read-frame");
const readLetter = $("read-letter");
const replayBtn = $("replay-btn");
let readTextLayer = null;

function openedBefore(id) {
  try {
    const list = JSON.parse(localStorage.getItem(OPENED_KEY) || "[]");
    return Array.isArray(list) && list.includes(id);
  } catch {
    return false;
  }
}

function rememberOpened(id) {
  if (!id) return;
  let list = [];
  try {
    list = JSON.parse(localStorage.getItem(OPENED_KEY) || "[]");
    if (!Array.isArray(list)) list = [];
  } catch {
    list = [];
  }
  list = [id, ...list.filter((x) => x !== id)].slice(0, 100);
  localStorage.setItem(OPENED_KEY, JSON.stringify(list));
}

/* The letter is drawn at 500 x 600 letter pixels and scaled to the frame,
   exactly like the write page, so line breaks and stickers match. */
function fitReading() {
  if (!readFrame || !readLetter) return;
  const scale = readFrame.clientWidth / DigiLetter.LETTER_W || 1;
  readLetter.style.transform = `scale(${scale})`;
  readLetter.dataset.scale = String(scale);
  updateReadMore();
}

/* A long letter scrolls inside the paper, just as it does on the desk. */
function updateReadMore() {
  const isShared = Boolean(currentLetter && currentLetter.layout === "shared-scroll");
  const scrollEl = isShared ? readLetter : readTextLayer;
  if (!scrollEl) return;
  const more = scrollEl.scrollHeight > scrollEl.clientHeight + 2;
  const atBottom = (scrollEl.scrollTop + scrollEl.clientHeight >= scrollEl.scrollHeight - 10);
  $("read-more")?.classList.toggle("hidden", !more);
  readFrame.classList.toggle("has-more", more); // room for the label that hangs from the paper
  const cue = $("read-scroll-cue");
  if (cue) {
    cue.classList.toggle("hidden", !more || atBottom);
  }
  scrollEl.tabIndex = more ? 0 : -1;
}

function renderReading(letter) {
  DigiLetter.renderLetter(readLetter, letter, letter.preparedMedia, { interactiveAudio: true });
  // the renderer makes its box position: relative (500 x 600), which would
  // stretch the frame; keep it absolute so the frame follows the scale
  readLetter.style.position = "absolute";
  const isShared = Boolean(letter && letter.layout === "shared-scroll");
  readTextLayer = readLetter.querySelector(".letter-ink");

  // A scrolling letter is read through a taller window, the same one the
  // writer used. Older letters keep the shape they were written in.
  const viewH = isShared ? (DigiLetter.VIEW_H || 700) : DigiLetter.LETTER_H;
  readFrame.style.aspectRatio = `${DigiLetter.LETTER_W} / ${viewH}`;

  if (isShared) {
    readLetter.setAttribute("aria-label", "Letter document");
    readLetter.addEventListener("scroll", updateReadMore);
  } else {
    if (readTextLayer) {
      readTextLayer.style.overflowY = "auto";
      readTextLayer.style.overscrollBehavior = "contain";
      readTextLayer.setAttribute("aria-label", "Letter text");
      readTextLayer.addEventListener("scroll", updateReadMore);
    }
  }
  // it was folded in thirds to get here, and paper remembers
  const paper = (isShared && readLetter.querySelector(".dl-letter-surface")) || readLetter;
  for (const y of [200, 400]) {
    const crease = document.createElement("div");
    crease.className = "read-crease";
    crease.style.top = `${y}px`;
    crease.setAttribute("aria-hidden", "true");
    paper.appendChild(crease);
  }
  fitReading();
}

if (readFrame && window.ResizeObserver) new ResizeObserver(fitReading).observe(readFrame);

/* When it was sent, and how long it can still be opened (30 days, the same
   limit as firestore.rules and the nightly clean-up). */
function showDates(letter) {
  const el = $("read-dates");
  if (!el || !letter.createdAt) return;
  const say = (d) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const until = new Date(letter.createdAt.getTime() + 30 * 24 * 60 * 60 * 1000);
  el.textContent = `Sent on ${say(letter.createdAt)}. You can open it until ${say(until)}.`;
}

function showReading(from, releaseStage) {
  document.documentElement.classList.remove("hush");
  showDates(currentLetter);
  renderReading(currentLetter);
  $("view-eyebrow").textContent = "Someone wrote to you";
  document.title = "A letter for you · DigiLetters";
  replayBtn.classList.toggle("hidden", !hasGsap);
  show("reading");
  if (releaseStage) envelopeBox.classList.remove("hidden"); // still pinned on top
  fitReading();
  $("read-heading").focus({ preventScroll: true });

  if (!from || !hasGsap || reducedMotion || !from.width) {
    if (releaseStage) releaseStage();
    if (hasGsap && !reducedMotion) {
      gsap.fromTo(["#read-actions", "#read-dates", "#keep-btn", "#replay-btn"], { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 });
    }
    return;
  }
  // While the letter glides into place it is drawn as one flat picture: a
  // scrolling area that starts moving the moment it appears is only partly
  // drawn for a few frames on phones (the "glitch"). Scrolling comes back
  // as soon as it lands.
  const isShared = Boolean(currentLetter && currentLetter.layout === "shared-scroll");
  const scroller = isShared ? readLetter : readTextLayer;
  if (scroller) scroller.style.overflowY = "hidden";
  const restoreScroll = () => {
    if (scroller) scroller.style.overflowY = "auto";
    updateReadMore();
  };
  // move the letter from where it was on the stage to its reading place
  const to = readFrame.getBoundingClientRect();
  const startScale = from.width / to.width;
  // the reading window can be taller than the folded sheet (500 x 700 against
  // 500 x 600): start with the extra part tucked away and let it unroll
  const tucked = Math.max(0, 1 - from.height / (to.height * startScale)) * 100;
  // the folded letter melts into the same letter on the page, then it glides
  const hold = releaseStage ? 0.24 : 0;
  if (releaseStage) gsap.to(envelopeBox, { opacity: 0, duration: 0.2, delay: 0.04, ease: "none" });
  // a sheet with flowers at its foot keeps them at its foot while it unrolls
  const foot = isShared && readLetter.querySelector(".dl-letter-surface")?.offsetHeight <= 701 ? readLetter.querySelector(".dl-paper-bottom") : null;
  if (foot && tucked) {
    gsap.fromTo(foot, { y: (-tucked / 100) * (DigiLetter.VIEW_H || 700) },
      { y: 0, duration: 0.85, delay: hold, ease: "power2.inOut", clearProps: "transform" });
  }
  gsap.fromTo(
    readFrame,
    {
      x: from.left - to.left,
      y: from.top - to.top,
      scale: startScale,
      transformOrigin: "0 0",
      clipPath: `inset(0% 0% ${tucked.toFixed(2)}% 0%)`,
    },
    {
      x: 0, y: 0, scale: 1, clipPath: "inset(0% 0% 0% 0%)",
      duration: 0.85, delay: hold, ease: "power2.inOut", clearProps: "transform,clipPath",
      onStart: () => { if (releaseStage) releaseStage(); },
      onComplete: restoreScroll,
    }
  );
  // fromTo with explicit end values: the controls always finish fully visible
  gsap.fromTo(
    ["#read-actions", "#read-dates", "#read-more", "#keep-btn", "#replay-btn"],
    { autoAlpha: 0, y: 12 },
    { autoAlpha: 1, y: 0, duration: 0.45, delay: 0.55 + hold, ease: "power1.out", clearProps: "transform" }
  );
}

function replayOpening() {
  if (!hasGsap || !currentLetter) return;
  hideDraftAsk();
  window.DigiKeep?.close();
  const audio = readLetter.querySelector("audio");
  if (audio) {
    audio.pause();
    audio.currentTime = 0;
  }
  setSealedLook(currentLetter);
  $("view-eyebrow").textContent = "Someone wrote to you";
  show("envelope");
  $("seal-frame").scrollIntoView({ block: "center", behavior: "auto" });
  document.documentElement.classList.add("hush");
  face.fit();
  setTimeout(async () => {
    await turnToSeal();
    setTimeout(breakSeal, 350);
  }, 900);
}

replayBtn?.addEventListener("click", replayOpening);
$("keep-btn")?.addEventListener("click", () => {
  if (currentLetter) window.DigiKeep?.open(currentLetter, currentLetter.preparedMedia);
});
$("keep-close")?.addEventListener("click", () => {
  DigiKeep.close();
  $("keep-btn").focus({ preventScroll: true });
});

/* ---------- write a letter back ---------- */

const draftAsk = $("draft-ask");

/* An unsent letter = something written on this device that is not exactly
   the letter this device last sent (same check as the seal page). */
function hasUnsentDraft() {
  const l = DigiLetter.readLetter();
  const hasMedia = !!localStorage.getItem("mediaRevision");
  if (DigiLetter.isEmpty(l) && !hasMedia) return false;
  const env = localStorage.getItem("envelopeColour");
  const seal = localStorage.getItem("sealDesign");
  const fingerprint = JSON.stringify({
    text: l.text, font: l.font, paper: l.paper, stickers: l.stickers,
    ...(l.textSize && l.textSize !== "standard" ? { textSize: l.textSize } : {}),
    ...(l.textAlign && l.textAlign !== "left" ? { textAlign: l.textAlign } : {}),
    ...(l.aligns ? { aligns: l.aligns } : {}),
    ...(l.layout ? { layout: l.layout } : {}),
    ...(l.to !== undefined ? { to: l.to } : {}),
    ...(l.from !== undefined ? { from: l.from } : {}),
    envelope: S.ENVELOPES[env] ? env : S.DEFAULT_ENVELOPE,
    seal: S.SEALS[seal] ? seal : S.DEFAULT_SEAL,
    ...(hasMedia ? { mediaRevision: localStorage.getItem("mediaRevision") } : {}),
  });
  try {
    const sent = JSON.parse(localStorage.getItem("sentLetter") || "null");
    if (sent && sent.fingerprint === fingerprint) return false;
  } catch {
    /* a damaged value counts as unsent, to be safe */
  }
  return true;
}

async function startFreshLetter() {
  try { await window.DigiMedia?.clear(); } catch { return; }
  ["letterDraft", "letterAligns", "letterStickers", "letterSealed", "envelopeNames", "sentLetter", "selectedTemplate"].forEach((k) =>
    localStorage.removeItem(k)
  );
  window.location.href = "templates.html";
}

function hideDraftAsk() {
  draftAsk?.classList.add("hidden");
}

document.querySelectorAll("[data-write-back]").forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    if (!hasUnsentDraft()) return startFreshLetter();
    if (readingBox.classList.contains("hidden")) {
      // not on the reading view (header or problem page): keep it simple
      if (window.confirm("You have an unsent letter on this device. Start a new one? It will replace your unsent letter.")) {
        startFreshLetter();
      }
      return;
    }
    draftAsk.classList.remove("hidden");
    draftAsk.scrollIntoView({ block: "center", behavior: reducedMotion ? "auto" : "smooth" });
    $("draft-ask-title").focus({ preventScroll: true });
  });
});
$("draft-new")?.addEventListener("click", startFreshLetter);
$("draft-cancel")?.addEventListener("click", hideDraftAsk);

function breakSeal() {
  if (opening || !currentLetter) return; // plays once
  opening = true;
  document.documentElement.classList.add("hush");
  openBtn.disabled = true;
  openBtn.setAttribute("aria-hidden", "true");
  glow?.classList.remove("seal-invite");
  $("view-eyebrow").textContent = "Opening your letter";
  if (!hasGsap) {
    play("wax-crack");
    setOpenLook();
    finishOpening();
    return;
  }
  const tl = reducedMotion ? reducedOpenTimeline() : openTimeline();
  tl.eventCallback("onComplete", finishOpening);
  window.__openTimeline = tl; // lets the automated tests step through it
  tl.play();
}

/* First tap: turn the envelope over. Second tap: break the seal. */
async function turnToSeal() {
  if (turning || !face) return;
  turning = true;
  $("view-hint-text").textContent = "\u00a0";
  await S.turnOver(group, face, false);
  faceUp = false;
  turning = false;
  openBtn.setAttribute("aria-label", "Break the seal to open the letter");
  $("view-hint-text").textContent = "Break the seal";
  glow?.classList.add("seal-invite");
}

openBtn?.addEventListener("click", () => (faceUp ? turnToSeal() : breakSeal()));

/* ---------- loading ---------- */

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

async function openLetter() {
  const link = readLinkId();
  if (link.problem) return showProblem(link.problem);

  show("loading");
  try {
    if (!navigator.onLine) {
      const err = new Error("offline");
      err.code = "offline";
      throw err;
    }
    const store = await getStore();
    const letter = await store.loadLetter(link.id);
    if (!letter) return showProblem("notfound");
    currentLetter = letter;
    prepareRecipientMedia(letter);
    readingImagesReady = preloadReadingImages(letter);
    await whenHandwritingReady(letter);
    S.fitStage($("seal-frame"), $("seal-stage"));
    setSealedLook(letter);
    if (openedBefore(letter.id)) {
      // opened before on this device: straight to the letter, once its paper is ready
      await readingImagesReady;
      showReading(null);
      window.DigiSound?.music();
      document.dispatchEvent(new CustomEvent("letter-ready", { detail: letter }));
      return;
    }
    await whenImagesReady();
    show("envelope");
    face.fit(); // it can only be measured once it is on screen
    document.dispatchEvent(new CustomEvent("letter-ready", { detail: letter }));
  } catch (err) {
    console.warn("DigiLetters: could not open the letter", err);
    showProblem(err && err.code === "invalid" ? "incomplete" : err && err.code);
  }
}

retryBtn.addEventListener("click", () => {
  $("view-eyebrow").textContent = "Someone wrote to you";
  $("view-title").textContent = "You've got a letter";
  openLetter();
});

openLetter();
