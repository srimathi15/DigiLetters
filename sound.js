/* All the sound on the site: wax, paper and the soft piano.
 *
 * Effects are fetched and unpacked while the page loads, so they start the moment
 * they are asked for, on any connection. One that is not ready yet is left out:
 * a late crack is worse than none. The page says which it needs:
 *   <script src="sound.js" data-effects="wax-crack paper-out" data-music="now">
 * data-music: "now" = at once if it was playing on the page before, else after the first tap; "later" = when the page
 * calls DigiSound.music() (the home cover and a letter being opened stay quiet first).
 *
 * One switch (.sound-toggle in the header) turns everything on or off, kept in
 * localStorage soundOn. The music goes on where it was on the page before, stops
 * when the tab is hidden, and is silent while a voice note is recorded or played:
 *   DigiSound.quiet("recording", true)  resolves once the music has faded out
 *
 * The first tap of a visit also has to wake the speaker, which takes a moment (longer
 * over Bluetooth) and swallowed the crack of the wax. So whatever opens or seals waits
 * for DigiSound.awake(name) first: the speaker and that sound, 0.8 s at most.
 */
(function () {
  const me = document.currentScript;
  const need = (me?.dataset.effects || "").split(" ").filter(Boolean);
  const MUSIC = "assets/sounds/gymnopedie.mp3";
  const MUSIC_LEVEL = 0.34;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;

  let on = localStorage.getItem("soundOn") !== "false"; // on unless turned off
  let ctx = null;
  const ready = {};
  const reasons = new Set();

  if (Offline) {
    const unpack = new Offline(1, 1, 44100);
    need.forEach((name) => {
      fetch(assetUrl(`assets/sounds/${name}.mp3`))
        .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then((data) => new Promise((done, fail) => unpack.decodeAudioData(data, done, fail)))
        .then((buffer) => { ready[name] = buffer; })
        .catch((err) => console.warn("DigiLetters: a sound did not load", name, err));
    });
  }

  function wake() {
    if (!AudioCtx) return null;
    try {
      ctx = ctx || new AudioCtx({ latencyHint: "interactive" });
      if (ctx.state !== "running") ctx.resume()?.catch(() => {});
    } catch { /* no sound is never a reason to stop */ }
    return ctx;
  }

  /* Resolves when the speaker really plays and the sound is unpacked; straight away when
     the sound is off, and never later than 0.8 s. */
  const AWAKE = 0.15; // seconds of silence that must have gone through the speaker
  function awake(name) {
    if (!on || !need.length || !wake()) return Promise.resolve();
    const late = performance.now() + 800;
    return new Promise((done) => (function look() {
      const heard = ctx.state === "running" && ctx.currentTime >= AWAKE + Math.min(ctx.outputLatency || 0, 0.3); // earphones without a wire are slower
      if ((heard && (!name || ready[name])) || performance.now() > late) done();
      else setTimeout(look, 16);
    })());
  }

  /* Every one is a touch higher or lower than the last, as in a real hand. */
  function play(name, level = 1) {
    if (!on || !ready[name] || !wake()) return false;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = ready[name];
    source.playbackRate.value = 0.96 + Math.random() * 0.08;
    gain.gain.value = level * (0.88 + Math.random() * 0.12);
    source.connect(gain).connect(ctx.destination);
    source.start();
    // the piano steps back a little for it
    if (song && !song.paused) {
      level_(MUSIC_LEVEL * 0.5, 0.08);
      clearTimeout(play.timer);
      play.timer = setTimeout(() => wanted() && level_(MUSIC_LEVEL, 0.9), 900);
    }
    return true;
  }

  /* ---------- the piano ---------- */

  let song = null;
  let volume = null;
  let asked = false;     // this page is ready for music
  let pausing = 0;
  const wanted = () => on && asked && !reasons.size && !document.hidden;

  function level_(to, seconds) {
    if (!volume) return;
    const now = ctx.currentTime;
    volume.gain.cancelScheduledValues(now);
    volume.gain.setTargetAtTime(to, now, seconds / 3);
  }

  function build() {
    if (song || !wake()) return;
    song = new Audio(assetUrl(MUSIC));
    song.loop = true;
    song.preload = "auto";
    volume = ctx.createGain();
    volume.gain.value = 0;
    ctx.createMediaElementSource(song).connect(volume).connect(ctx.destination);
    try {
      const at = Number(sessionStorage.getItem("musicAt")) || 0;
      if (at) song.addEventListener("loadedmetadata", () => { if (at < song.duration - 4) song.currentTime = at; }, { once: true });
    } catch { /* private window: it starts from the beginning */ }
  }

  /* Bring the music in line with what is wanted now. Resolves when it has. */
  function settle(fade = 0.25) {
    clearTimeout(pausing);
    if (wanted()) {
      if (navigator.connection?.saveData) return Promise.resolve();
      build();
      if (!song) return Promise.resolve();
      wake();
      return song.play().then(() => { if (wanted()) level_(MUSIC_LEVEL, 2.4); else return settle(); }, () => {});
    }
    if (!song || song.paused) return Promise.resolve();
    level_(0, fade);
    pausing = setTimeout(() => song.pause(), fade * 1200);
    // its own clock: whoever waits for the silence is never left waiting
    return new Promise((done) => setTimeout(() => { if (!wanted()) song.pause(); done(); }, fade * 1200 + 20));
  }

  function music() { asked = true; return settle(); }

  /* Silence for a reason ("recording", "voice", "sealed"): the music returns once
     every reason is gone. fade: how long it takes to go, in seconds. */
  function quiet(reason, yes, fade) {
    if (yes) reasons.add(reason); else reasons.delete(reason);
    return settle(fade);
  }

  const keepPlace = () => {
    try {
      if (song) sessionStorage.setItem("musicAt", song.currentTime.toFixed(2));
      sessionStorage.setItem("musicOn", song && on && asked && !reasons.size ? "1" : "");
    } catch { /* private window */ }
  };

  /* The music was playing on the page before: go on without waiting for a tap. Chrome
     allows that within one site; where it is not allowed the speaker stays asleep, and
     the first tap starts the music as before. */
  let from = me?.dataset.music === "now";
  function follow() {
    from = true;
    let playing = false;
    try { playing = sessionStorage.getItem("musicOn") === "1"; } catch { /* private window */ }
    if (!on || !playing || !wake()) return;
    const start = () => { if (ctx.state === "running" && !asked) music(); };
    ctx.addEventListener("statechange", start);
    start();
  }
  document.addEventListener("visibilitychange", () => { keepPlace(); settle(); });
  window.addEventListener("pagehide", keepPlace);

  /* Browsers only allow sound after a tap or a key on the page. */
  const gestures = ["pointerup", "touchend", "click", "keydown"];
  function first() {
    wake();
    if (asked) settle();
    else if (from) music();
    if (ctx?.state === "running" && (!wanted() || (song && !song.paused))) gestures.forEach((g) => document.removeEventListener(g, first, true));
  }
  gestures.forEach((g) => document.addEventListener(g, first, { capture: true, passive: true }));

  /* ---------- the switch ---------- */

  const switches = () => document.querySelectorAll(".sound-toggle");
  function show() {
    switches().forEach((b) => {
      b.setAttribute("aria-pressed", String(on));
      b.title = on ? "Turn the sound off" : "Turn the sound on";
    });
  }
  function toggle() {
    on = !on;
    localStorage.setItem("soundOn", String(on));
    if (on) asked = true;
    show();
    settle();
  }
  document.addEventListener("click", (e) => { if (e.target.closest?.(".sound-toggle")) toggle(); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", show); else show();

  if (from) follow();

  window.DigiSound = { play, awake, music, follow, quiet, get on() { return on; }, get playing() { return Boolean(song && !song.paused); }, get loaded() { return Object.keys(ready); } };
})();
