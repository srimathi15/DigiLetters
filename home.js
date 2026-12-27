/**
 * DigiLetters — home page
 *
 * 1. The cover: the back of a sealed envelope over the whole screen. Breaking
 *    the seal opens the flap, the sheet inside comes up and becomes the page.
 *    Shown once per visit (sessionStorage coverOpened), never for #links.
 *    Reduced motion or no GSAP: it fades or goes straight away.
 * 2. The history: eight stops side by side, one seen at a time. The postmarks
 *    above are the way around; swiping and the arrow keys work too.
 */
(function () {
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const hasGsap = typeof gsap !== "undefined";
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const play = (name, level) => window.DigiSound?.play(name, level);

  /* ---------- a postmark, drawn as SVG ---------- */

  let markId = 0;
  function ring(place, date, cx, cy) {
    const id = `ring-${++markId}`;
    return `
      <defs>
        <path id="${id}-a" d="M${cx - 62} ${cy}a62 62 0 0 1 124 0"/>
        <path id="${id}-b" d="M${cx - 75} ${cy}a75 75 0 0 0 150 0"/>
        <filter id="${id}-f" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".5" numOctaves="2" seed="${markId}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.4" result="d"/><feColorMatrix in="n" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -7 4.7" result="g"/><feComposite in="d" in2="g" operator="in"/></filter>
      </defs>
      <g filter="url(#${id}-f)" fill="currentColor" font-family="'Special Elite', monospace" text-anchor="middle">
        <circle cx="${cx}" cy="${cy}" r="92" fill="none" stroke="currentColor" stroke-width="4"/>
        <circle cx="${cx}" cy="${cy}" r="54" fill="none" stroke="currentColor" stroke-width="2.5"/>
        <text font-size="22" letter-spacing="2"><textPath href="#${id}-a" startOffset="50%">${place}</textPath></text>
        <text font-size="15" letter-spacing="3"><textPath href="#${id}-b" startOffset="50%">LETTERS</textPath></text>
        ${date}
      </g>`;
  }
  const postmark = (place, year) =>
    `<svg viewBox="0 0 200 200" aria-hidden="true">${ring(place, `<text x="100" y="109" font-size="${year.length > 5 ? 21 : 29}">${year}</text>`, 100, 100)}</svg>`;

  /* ---------- the history, one stop at a time ---------- */

  const track = $("stops");
  const stops = [...track.children];
  const strip = $("stop-marks");
  let here = -1;
  const marks = stops.map((stop, i) => {
    const { place, year } = stop.dataset;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "stop-mark";
    button.setAttribute("aria-label", `${stop.querySelector("h3").textContent}, ${year}`);
    button.innerHTML = postmark(place, year);
    button.addEventListener("click", () => go(i));
    strip.append(button);
    return button;
  });
  function show(i) {
    if (i === here) return;
    here = i;
    marks.forEach((mark, k) => mark.setAttribute("aria-current", String(k === i)));
    // keep the postmark in sight without moving the page
    const mark = marks[i];
    strip.scrollTo({ left: mark.offsetLeft - (strip.clientWidth - mark.offsetWidth) / 2, behavior: calm ? "auto" : "smooth" });
  }
  function go(i) {
    const to = stops[Math.max(0, Math.min(stops.length - 1, i))];
    track.scrollTo({ left: to.offsetLeft, behavior: calm ? "auto" : "smooth" });
  }
  const where = () => Math.min(stops.length - 1, Math.max(0, Math.round(track.scrollLeft / (track.clientWidth || 1))));
  let width = track.clientWidth;
  track.addEventListener("scroll", () => { if (track.clientWidth === width) show(where()); }, { passive: true });
  track.addEventListener("keydown", (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    go(where() + step);
  });
  // turning a phone keeps the same stop in view
  new ResizeObserver(() => { width = track.clientWidth; track.scrollLeft = stops[here].offsetLeft; }).observe(track);
  show(0);

  /* the next pages are fetched early, so they are there when they are wanted */
  window.warmPages?.("templates.html", "write.html");

  // the sheet that was tapped is the one that lands on the desk
  document.querySelectorAll(".home-sheets a").forEach((a) => a.addEventListener("click", () => {
    a.querySelector("img").style.viewTransitionName = "sheet";
  }));

  /* ---------- the cover ---------- */

  const cover = $("cover");
  const inside = $("inside");
  const wax = $("cover-wax");
  const flap = $("cover-flap");
  const pocket = $("cover-pocket");
  const sheet = $("cover-sheet");
  let opening = false;

  $("cover-mark").innerHTML =
    ring("DIGILETTERS", `<g fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" transform="translate(56 52) scale(.11)"><g stroke-width="26"><path d="M372 372C300 262 190 238 168 292C146 350 240 420 372 404M428 372C500 262 610 238 632 292C654 350 560 420 428 404"/><rect x="364" y="354" width="72" height="70" rx="22"/><path d="M378 424C352 500 312 560 268 604L334 640C376 580 396 506 400 432M422 424C448 500 488 560 532 604L466 640C424 580 404 506 400 432"/></g></g>`, 100, 100) +
    `<g stroke="currentColor" stroke-width="3" stroke-linecap="round">${[52, 74, 96, 118, 140].map((y) => `<path d="M${200 - Math.abs(y - 96) * 0.25} ${y}q16 -10 32 0t32 0t32 0t26 -3"/>`).join("")}</g>`;

  /* The flap: straight down both sides, then to a softly rounded point. */
  function layOut() {
    const w = cover.clientWidth;
    const h = cover.clientHeight;
    if (!w || !h) return;
    const wide = w > h;
    const tip = h * 0.76;                               // where the two sides would meet
    const side = Math.max(h * (wide ? 0.36 : 0.5), tip - w * 0.52); // where they start
    const half = w / 2;
    const len = Math.hypot(half, tip - side);
    const r = Math.min(80, w * 0.11);
    const dx = (half / len) * r;
    const dy = ((tip - side) / len) * r;
    $("cover-paper").style.clipPath =
      `path("M0 0H${w}V${side}L${half + dx} ${tip - dy}Q${half} ${tip} ${half - dx} ${tip - dy}L0 ${side}Z")`;
    const low = tip - h * 0.03;
    // the seams where the lower flap is folded up over the sides
    const seams = $("cover-seams");
    const up = tip - h * 0.1;
    const end = h * (wide ? 1.12 : 0.86); // where they leave the screen, clear of the corner text
    $("cover-pocket-paper").style.clipPath =
      `path("M0 ${side - 6}L${half} ${low}L${w} ${side - 6}V${h}H0ZM${half} ${up}L${w} ${end}V${h}H0V${end}Z")`;
    seams.setAttribute("viewBox", `0 0 ${w} ${h}`);
    seams.innerHTML =
      [0, w].map((x) => Array.from({ length: 14 }, (_, i) =>
        `<path d="M${half} ${up - i}L${x} ${end - i * 1.4}" stroke="#7a4420" stroke-width="2" stroke-opacity="${(0.2 * (1 - i / 14) ** 2).toFixed(3)}"/>`).join("") +
        `<path d="M${half} ${up + 1}L${x} ${end + 1}" stroke="#fff3df" stroke-width="1.5" stroke-opacity=".8"/>`).join("");

    const waxSize = Math.min(w * 0.36, h * (h < 480 ? 0.2 : wide ? 0.25 : 0.21), 300);
    const waxTop = tip - r * 0.45 - waxSize * 0.55;
    Object.assign(wax.style, { width: `${waxSize}px`, height: `${waxSize}px`, marginLeft: `${-waxSize / 2}px`, top: `${waxTop}px` });
    $("cover-hint").style.top = `${Math.min(waxTop + waxSize + h * 0.022, h * 0.93)}px`;

    // the name, kept well inside the flap: never across its edge or the stamp
    const title = $("cover-title");
    const under = $("cover-line");
    const mark = $("cover-mark");
    const stamp = $("cover-stamp");
    const size = wide ? Math.min(w * 0.138, h * 0.28) : Math.min(w * 0.205, h * 0.15); // on a nearly square screen the seal needs the room
    const titleTop = wide ? h * 0.15 : h * 0.32;
    title.style.fontSize = `calc(${size}px / var(--tz, 1))`;
    title.style.top = `${titleTop}px`;
    title.style.left = wide ? `${w * 0.02}px` : ""; // the postmark is wider than the stamp
    under.style.top = `${titleTop + size * (wide ? 1.22 : 1.36)}px`;
    mark.style.top = stamp.style.top = `${h * (wide ? 0.21 : 0.17)}px`;
    mark.style.width = `${wide ? Math.min(w * 0.135, h * 0.25) : Math.min(w * 0.33, 250)}px`;
    stamp.style.width = `${wide ? Math.min(w * 0.09, h * 0.17) : Math.min(w * 0.21, 160)}px`;
  }

  function seal() {
    root.classList.add("sealed");
    window.DigiSound?.quiet("sealed", true, 1.4); // the piano belongs to the open letter
    inside.inert = true;
    window.scrollTo(0, 0);
    layOut();
  }

  const tidy = () => gsap.set([cover, flap, pocket, sheet, wax, $("cover-hint"), $("wax-whole"), $("wax-left"), $("wax-right"), $("cover-dear"), $("cover-page")], { clearProps: "transform,opacity,visibility,filter" });

  function finish() {
    root.classList.remove("sealed");
    document.dispatchEvent(new Event("cover-open")); // the personal column loads after this
    window.DigiSound?.quiet("sealed", false);
    window.DigiSound?.music();
    inside.inert = false;
    opening = false;
    cover.style.opacity = "";
    if (hasGsap) tidy();
    layOut();
    $("home-title").focus({ preventScroll: true });
  }

  /* the same fall as the seal on a letter (stage-common.js dropWax) */
  function dropWax(tl, halves, at, depth, size) {
    halves.forEach((half, k) => {
      const side = k ? 1 : -1;
      const start = at + k * 0.07;
      tl.to(half, { x: `+=${side * (k ? 74 : 92) * size}`, duration: 0.75, ease: "sine.out" }, start)
        .to(half, { y: `+=${depth}`, duration: 0.75, ease: "power2.in" }, start)
        .to(half, { rotation: `+=${side * (k ? 38 : 52)}`, duration: 0.75, ease: "power1.in" }, start)
        .to(half, { autoAlpha: 0, duration: 0.2, ease: "none" }, start + 0.55);
    });
  }

  /* where "Dear you," is on the sheet, and where it belongs on the page */
  function dearHome() {
    const dear = $("cover-dear");
    const title = $("home-title");
    const from = dear.getBoundingClientRect();
    const to = title.getBoundingClientRect();
    const grow = parseFloat(getComputedStyle(title).fontSize) / parseFloat(getComputedStyle(dear).fontSize);
    return {
      x: to.left - from.left,
      y: to.top + to.height / 2 - (from.top + (from.height * grow) / 2),
      scale: grow,
    };
  }

  function open() {
    if (opening) return;
    opening = true;
    try { sessionStorage.setItem("coverOpened", "1"); } catch { /* private window */ }
    const awake = () => window.DigiSound?.awake("wax-crack") || Promise.resolve();
    if (!hasGsap || calm) awake().then(() => play("wax-crack"));
    if (!hasGsap) return finish();
    if (calm) return void gsap.to(cover, { autoAlpha: 0, duration: 0.3, onComplete: finish });

    const h = cover.clientHeight;
    const left = $("wax-left");
    const right = $("wax-right");
    gsap.set(flap, { transformPerspective: 2200 });
    const dear = $("cover-dear");
    const home = dearHome();
    gsap.set(sheet, { y: h * 0.2 });
    const size = wax.clientWidth / 190;
    // the flap holds, then gives; the sheet comes up in two pulls
    const stuck = (t) => (t < 0.4 ? 0.3 * t * t : 0.048 + 0.24 * (t - 0.4) + 2.25 * (t - 0.4) ** 2 * 0.999);
    const pulled = (t) => 1 - (1 - t) ** 2 - 0.045 * Math.sin(t * Math.PI * 2) * (1 - t);
    const tl = gsap.timeline({ onComplete: finish });
    // pressed, a hairline crack, then the halves let go as the flap lifts
    tl.to($("cover-hint"), { autoAlpha: 0, duration: 0.2 }, 0)
      .to(wax, { scale: 0.95, duration: 0.1, ease: "power1.in" }, 0)
      .addPause(0.09, () => awake().then(() => tl.play())) // it gives when it can be heard
      .call(play, ["wax-crack"], 0.095)
      .set($("wax-whole"), { autoAlpha: 0 }, 0.1)
      .set([left, right], { autoAlpha: 1 }, 0.1)
      .to(wax, { scale: 1, duration: 0.16, ease: "power2.out" }, 0.1)
      .to(left, { x: -3 * size, rotation: -1.5, duration: 0.06, ease: "power2.out" }, 0.1)
      .to(right, { x: 3 * size, rotation: 1.5, duration: 0.06, ease: "power2.out" }, 0.1);
    dropWax(tl, [left, right], 0.3, h * 0.5, size);
    tl.call(play, ["paper-out"], 0.74)
      .to(flap, { rotationX: 100, duration: 0.68, ease: stuck }, 0.38)
      .set(flap, { autoAlpha: 0 }, 1.06)
      .to(sheet, { y: 0, duration: 0.8, ease: pulled }, 0.74)
      .fromTo(sheet, { rotation: 0.7 }, { rotation: 0, duration: 0.8, ease: "sine.inOut" }, 0.74)
      .to(pocket, { y: h * 0.8, duration: 0.8, ease: "power2.inOut" }, 1.02)
      .to($("cover-page"), { scale: 1.5, duration: 0.75, ease: "power2.inOut" }, 1.08)
      .to(dear, { ...home, transformOrigin: "0 0", duration: 0.75, ease: "power2.inOut" }, 1.08)
      .to(cover, { autoAlpha: 0, duration: 0.35, ease: "power1.inOut" }, 1.7);
  }

  cover.addEventListener("click", open);
  // The envelope watches itself: Safari settles the size of the screen after the first
  // drawing and says nothing, which left the seal below the edge of the screen.
  new ResizeObserver(layOut).observe(cover);
  $("reseal").addEventListener("click", () => {
    if (opening) return;
    if (!hasGsap || calm) {
      play("wax-press");
      seal();
      if (hasGsap) gsap.fromTo(cover, { opacity: 0 }, { opacity: 1, duration: 0.3, clearProps: "opacity" });
      return void wax.focus({ preventScroll: true });
    }
    // the opening, backwards: the page is a sheet again, slides into the envelope,
    // the flap comes down and the wax is pressed
    opening = true;
    const broken = $("reseal");
    broken.classList.add("is-whole");
    seal();
    const h = cover.clientHeight;
    const hint = $("cover-hint");
    const dear = $("cover-dear");
    const page = $("cover-page");
    const home = dearHome();
    gsap.set(flap, { transformPerspective: 2200, rotationX: 100, autoAlpha: 0 });
    gsap.set(pocket, { y: h * 0.8 });
    gsap.set([wax, hint], { autoAlpha: 0 });
    gsap.set(page, { scale: 1.5 });
    gsap.set(dear, { ...home, transformOrigin: "0 0" });
    const shut = (t) => (t < 0.75 ? 1.62 * t * t : 0.911 + 0.089 * (1 - ((1 - t) / 0.25) ** 2));
    const tl = gsap.timeline({
      onComplete: () => {
        tidy();
        broken.classList.remove("is-whole");
        opening = false;
        layOut();
        wax.focus({ preventScroll: true });
      },
    });
    tl.fromTo(cover, { opacity: 0 }, { opacity: 1, duration: 0.35, ease: "power1.inOut" }, 0.1)
      .to(page, { scale: 1, duration: 0.7, ease: "power2.inOut" }, 0.3)
      .to(dear, { x: 0, y: 0, scale: 1, duration: 0.7, ease: "power2.inOut" }, 0.3)
      .to(pocket, { y: 0, duration: 0.75, ease: "power2.inOut" }, 0.7)
      // in with one push, a little crooked at first
      .call(play, ["paper-in"], 1.2)
      .to(sheet, { rotation: 0.7, duration: 0.3, ease: "sine.inOut" }, 1.1)
      .to(sheet, { y: h * 0.2, duration: 0.75, ease: "power2.inOut" }, 1.15)
      .to(sheet, { rotation: 0, duration: 0.45, ease: "sine.inOut" }, 1.4)
      .set(flap, { autoAlpha: 1 }, 1.7)
      .to(flap, { rotationX: 0, duration: 0.55, ease: shut }, 1.7)
      .fromTo(wax, { scale: 1.3, autoAlpha: 0 }, { scale: 1.12, autoAlpha: 1, duration: 0.2, ease: "power1.out" }, 2.2)
      .to(wax, { scale: 0.95, duration: 0.12, ease: "power2.in" }, 2.4)
      .call(play, ["wax-press"], 2.5)
      .to(wax, { scale: 1, duration: 0.2, ease: "power2.out" }, 2.52)
      .to(hint, { autoAlpha: 1, duration: 0.3 }, 2.5);
  });
  if (root.classList.contains("sealed")) seal();
  else window.DigiSound?.follow(); // back on the home page: the piano goes on
})();
