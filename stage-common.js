/**
 * DigiLetters — shared envelope stage
 *
 * Used by the seal page (seal.js) and the recipient page (view.js), so the
 * sender and the recipient always see exactly the same envelope.
 *
 * The stage is 1200 x 1900 "stage pixels", scaled to fit its frame:
 *   - letter at the top (500 x 600 shown at 1.3x, so 650 x 780)
 *   - envelope art (1200 x 1200) placed at y 700
 * Envelope points come from assets/envelope/geometry.json + 700.
 *
 * Needs letter-render.js (window.DigiLetter) to be loaded first.
 */
(function () {
  const STAGE_W = 1200;
  const STAGE_H = 1900;
  const ENV_TOP = 700;              // where the envelope art sits on the stage
  const FOLD_LINE = ENV_TOP + 440;  // flap hinge
  const SEAL_CENTRE = { x: 600, y: ENV_TOP + 760 };
  const SEAL_REST = { left: 960, top: 520 }; // seal waiting beside the letter
  const SEAL_SIZE = 190;
  const LETTER_SCALE = 1.3;
  const LETTER_IN_POCKET_Y = FOLD_LINE + 125 - 200 * LETTER_SCALE; // the folded third rests in the pocket
  const SETTLE_SHIFT = -350;        // envelope moves up to the middle when sealed

  // how far the seal travels from its resting spot to the flap
  const SEAL_TO = {
    x: SEAL_CENTRE.x - SEAL_SIZE / 2 - SEAL_REST.left,
    y: SEAL_CENTRE.y - SEAL_SIZE / 2 - SEAL_REST.top,
  };

  // The keys are what is saved with a letter (firestore.rules). The names are
  // what people read; the artwork was redrawn in December 2026.
  const ENVELOPES = { kraft: "Peach", ivory: "Cream", sage: "Cherry" };
  const SEALS = {
    "red-floral": "Bow",
    quill: "Quill",
    "gold-wheat": "Heart",
    "green-moon": "Moon",
  };
  const DEFAULT_ENVELOPE = "kraft";
  const DEFAULT_SEAL = "red-floral";
  const ENVELOPE_PARTS = ["flap-open", "back", "front", "flap-closed"];

  function envelopeSrc(colour, part) {
    if (!ENVELOPES[colour]) colour = DEFAULT_ENVELOPE;
    return assetUrl(`assets/envelope/${colour}/env-${part}.webp`);
  }

  /** kind: "whole", "half-left" or "half-right" */
  function sealSrc(design, kind) {
    if (!SEALS[design]) design = DEFAULT_SEAL;
    return assetUrl(`assets/seal/seal-${design}-${kind || "whole"}.webp`);
  }

  /** Scale the 1200 px stage to the frame's width, now and on resize. */
  function fitStage(frame, stage) {
    if (!frame || !stage) return;
    const fit = () => {
      const scale = frame.clientWidth / STAGE_W || 1;
      stage.style.transform = `scale(${scale})`;
      stage.dataset.scale = String(scale);
    };
    fit();
    if (window.ResizeObserver) new ResizeObserver(fit).observe(frame);
    else window.addEventListener("resize", fit);
  }

  /** The flap's hinge, measured inside the 1200 x 1200 envelope image. */
  function flapOrigin() {
    return `50% ${(440 / 1200) * 100}%`;
  }

  /**
   * Draw the letter into `container` as a sheet that folds in thirds, like a
   * real letter: the bottom third comes up, then the top third comes down.
   * Each moving third is three narrow strips joined edge to edge, so the paper
   * bends while it turns instead of swinging like a door.
   *
   * Returns { state, pose }. `state` holds how far each third is folded,
   * 0 = flat, 1 = folded over; tween it and call pose() to draw it.
   */
  function buildFoldingLetter(container, letter, media) {
    if (!container || !letter || !window.DigiLetter) return {};
    container.innerHTML = "";
    const THIRD = 200;
    const STRIPS = 3;
    const cut = (k) => Math.round((THIRD * k) / STRIPS);

    const drawn = document.createElement("div");
    DigiLetter.renderLetter(drawn, letter, media, { foldPreview: true });
    // a long letter runs on past this one sheet, so what is printed at its foot
    // (the rose, the kisses) comes later: here the plain middle of the paper goes on
    const room = DigiHand.roomBelow(letter.paper);
    if (room > 40) {
      const host = document.createElement("div");
      host.style.cssText = "position:absolute;left:-9999px;top:0;visibility:hidden";
      host.append(drawn);
      document.body.append(host);
      const end = drawn.querySelector(".letter-ink").scrollHeight - 44;
      host.remove();
      if (end > 600 - 34 - room) {
        const plain = document.createElement("div");
        plain.style.cssText = "position:absolute;left:0;right:0;top:300px;bottom:0;background-size:500px 200px";
        plain.style.backgroundImage = `url('${assetUrl(DigiLetter.middlePaper(letter.paper))}')`;
        drawn.prepend(plain);
      }
    }
    drawn.style.position = "absolute";
    drawn.style.left = "0";
    // the back of a sheet has no printed corners, only the paper itself
    const stained = String(letter.paper || "").endsWith("Paper-blotchy.jpg");
    const backing = `url('${assetUrl(`assets/templates/${stained ? "middle/Paper-blotchy" : "Paper-plain"}.jpg`)}')`;

    const make = (className, parent) => {
      const el = document.createElement("div");
      el.className = className;
      parent.appendChild(el);
      return el;
    };
    const sheet = make("fold-sheet", container);
    const shadow = make("fold-shadow", sheet);

    /* One strip of the sheet: `top` is where it sits on the letter. A moving strip
       reaches 1px past its hinge (`side`), so no line of light shows at the joint. */
    function strip(top, height, side, first) {
      const el = make("fold-strip", sheet);
      el.style.height = `${height}px`;
      const inset = `${side > 0 ? -1 : 0}px 0 ${side < 0 ? -1 : 0}px`;
      const front = make("fold-face", el);
      const copy = first ? drawn : drawn.cloneNode(true);
      if (!first) copy.setAttribute("aria-hidden", "true");
      copy.style.top = `${(side > 0 ? 1 : 0) - top}px`;
      front.appendChild(copy);
      front.style.inset = inset;
      const shade = make("fold-shade", front);
      const back = make("fold-face fold-back", el);
      back.style.backgroundImage = backing;
      back.style.backgroundPosition = `center ${top + height - 600}px`; // seen upside down
      back.style.inset = inset;
      back.style.visibility = "hidden";
      const backShade = make("fold-shade", back);
      return { el, height, front, back, shade, backShade };
    }

    const middle = strip(THIRD, THIRD, 0, true);
    middle.el.style.top = `${THIRD}px`;

    // hinged strips, from the crease outwards
    const bottom = [];
    const top = [];
    for (let k = 0; k < STRIPS; k += 1) {
      const h = cut(k + 1) - cut(k);
      const b = strip(THIRD * 2 + cut(k), h, 1);
      b.el.style.top = "0";
      b.el.style.transformOrigin = "50% 0";
      bottom.push(b);
      const t = strip(THIRD - cut(k + 1), h, -1);
      t.el.style.top = `${-h}px`;
      t.el.style.transformOrigin = "50% 100%";
      top.push(t);
    }

    const state = { bottom: 0, top: 0 };
    // shade that runs smoothly from one alpha to another, down the strip
    const dim = (el, from, to) => {
      el.style.background = `linear-gradient(rgba(112, 66, 30, ${from.toFixed(3)}), rgba(112, 66, 30, ${to.toFixed(3)}))`;
    };
    /* Every strip is put in its place by itself, and which side shows and what lies on
       top is worked out here. Strips nested in 3D came apart in Safari: lines between
       them, and the writing upside down on the back. */
    const eye = { y: 600 * 0.42, z: 1900 }; // the perspective of .fold-sheet
    function turn(strips, amount, sign, rest) {
      const t = Math.min(1, Math.max(0, amount));
      const bend = Math.sin(Math.PI * t) * 30;
      const angles = [];
      let angle = 0;
      let y = sign > 0 ? THIRD * 2 : THIRD;
      let z = 0;
      strips.forEach((s, k) => {
        angle += k ? -bend / k : t * rest + bend * 0.6;
        const a = Math.min(180, Math.max(0, angle));
        angles.push(a);
        const rad = (a * Math.PI) / 180;
        const front = sign * (y - eye.y) * Math.sin(rad) + (eye.z - z) * Math.cos(rad) > 0;
        s.el.style.transform = `translate3d(0, ${y.toFixed(2)}px, ${z.toFixed(2)}px) rotateX(${(a * sign).toFixed(2)}deg)`;
        s.front.style.visibility = front ? "" : "hidden";
        s.back.style.visibility = front ? "hidden" : "";
        const far = z + s.height * Math.sin(rad);
        s.el.style.zIndex = Math.round(z + far) + (sign > 0 ? 10 : 20) + k;
        y += sign * s.height * Math.cos(rad);
        z = far;
      });
      // light comes from above, so paper tilted away from it goes darker;
      // the shade at a joint is shared by the two strips that meet there
      const tilt = (a) => Math.sin((a * Math.PI) / 180);
      strips.forEach((s, k) => {
        const near = tilt(k ? (angles[k] + angles[k - 1]) / 2 : angles[0] * 0.9);
        const far = tilt(k < strips.length - 1 ? (angles[k] + angles[k + 1]) / 2 : angles[k]);
        const [a, b] = sign > 0 ? [near, far] : [far, near];
        const front = sign > 0 ? 0.3 : 0.38;
        const back = sign > 0 ? 0.32 : 0.14;
        dim(s.shade, a * front, b * front);
        dim(s.backShade, b * back, a * back); // the back faces the other way
      });
    }
    function pose() {
      turn(bottom, state.bottom, 1, 179.4);
      turn(top, state.top, -1, 178.4);
      // the turning thirds throw a soft shadow on the middle, from each crease
      const over = (v) => Math.sin(Math.PI * Math.min(1, Math.max(0, v)));
      dim(middle.shade, over(state.top) * 0.2, over(state.bottom) * 0.2);
      dim(middle.backShade, 0, 0);
      const from = THIRD * Math.min(1, state.top * 2);
      const to = THIRD * (3 - Math.min(1, state.bottom * 2));
      shadow.style.transform = `translateY(${from}px) scaleY(${(to - from) / 600})`;
    }
    pose();
    return { state, pose };
  }

  /* How a hand really moves: a list of speeds from start to finish, turned into an
     ease. It is never even: paper sticks and gives, wax holds before it lets go. */
  function hand(...speeds) {
    const N = 120;
    const sum = [0];
    for (let i = 1; i <= N; i++) {
      const at = ((i - 0.5) / N) * (speeds.length - 1);
      const k = Math.floor(at);
      const f = at - k;
      const soft = f * f * (3 - 2 * f);
      sum.push(sum[i - 1] + speeds[k] + ((speeds[k + 1] ?? speeds[k]) - speeds[k]) * soft);
    }
    return (t) => {
      const at = Math.min(1, Math.max(0, t)) * N;
      const k = Math.min(N - 1, Math.floor(at));
      return (sum[k] + (sum[k + 1] - sum[k]) * (at - k)) / sum[N];
    };
  }
  const HANDS = {
    fold: hand(0, 0.9, 1.5, 1.3, 0.5, 0.16, 0.22, 0.05),     // over, then pressed along the crease
    open: hand(0, 0.3, 1.2, 1.5, 0.9, 0.5, 0.2, 0),          // the crease holds, then it springs open
    pushIn: hand(0, 0.8, 1.3, 0.55, 0.9, 1.1, 0.4, 0.15, 0), // it catches once on the way in
    pull: hand(0, 0.35, 0.95, 0.4, 1.35, 1.25, 0.55, 0.12, 0), // two tugs
    lift: hand(0, 0.12, 0.2, 0.75, 1.5, 1.9, 1.7),           // stuck, stuck, and up it comes
    fallOpen: hand(1.7, 1.3, 0.75, 0.35, 0.12, 0),
    shut: hand(1.3, 1.5, 1.2, 0.6, 0.25, 0.3, 0.05),         // smoothed down with a thumb
  };
  // a page that stutters while it loads pauses the movement, and never skips ahead
  if (typeof gsap !== "undefined") gsap.ticker.lagSmoothing(90, 24);
  const wobble = (most) => (Math.random() < 0.5 ? -1 : 1) * most * (0.6 + Math.random() * 0.4);

  /** Fold (1) or open (0) the sheet at once. */
  function setFolded(fold, amount) {
    if (!fold || !fold.pose) return;
    if (typeof gsap !== "undefined") gsap.killTweensOf(fold.state);
    fold.state.bottom = fold.state.top = amount;
    fold.pose();
  }

  /** The letter folds up; about 1.5 s. */
  function foldUp(tl, fold, at) {
    tl.to(fold.state, { bottom: 1, duration: 0.9, ease: HANDS.fold, onUpdate: fold.pose }, at);
    tl.to(fold.state, { top: 1, duration: 0.9, ease: HANDS.fold, onUpdate: fold.pose }, `${at}+=0.62`);
    tl.call(() => window.DigiSound?.play("paper-fold"), null, `${at}+=0.16`);
    tl.call(() => window.DigiSound?.play("paper-fold", 0.85), null, `${at}+=0.78`);
  }

  /** The letter opens: the greeting first, then the rest; about 1.6 s. */
  function unfold(tl, fold, at) {
    tl.to(fold.state, { top: 0, duration: 0.95, ease: HANDS.open, onUpdate: fold.pose }, at);
    tl.to(fold.state, { bottom: 0, duration: 1.05, ease: HANDS.open, onUpdate: fold.pose }, `${at}+=0.6`);
    tl.call(() => window.DigiSound?.play("paper-fold", 0.7), null, `${at}+=0.2`);
    tl.call(() => window.DigiSound?.play("paper-fold", 0.6), null, `${at}+=0.82`);
  }

  /* ---------- the front of the envelope ---------- */

  const GREETING = /^(?:(?:oh[,\s]+)?(?:my\s+)?(?:own\s+)?(?:dear(?:est)?|darling|beloved)|hi+|hey+|hello|querid[oa]|cher|chère|liebe[rs]?|car[oa]|அன்புள்ள|அன்பு|प्रिय|亲爱的|親愛的)(?=[\s,]|(?<=的))/iu;

  /** The name on the envelope: whoever the letter's first line greets.
      Nothing extra is saved, so sender and reader work it out the same way.
      A first line that greets nobody by name gives "For you". */
  function addressee(text) {
    const line = (String(text || "").split("\n").find((l) => l.trim()) || "").trim();
    const hello = line.match(GREETING);
    if (!hello) return "For you";
    const rest = line.slice(hello[0].length).trim();
    const cut = rest.search(/[,，:：!;—–?]|(?<!\b(?:Dr|Mr|Mrs|Ms|St|Prof|[A-Z]))\./i);
    const name = (cut < 0 ? rest : rest.slice(0, cut)).trim();
    const words = name.split(/\s+/).length;
    if (!name || name.length > 32 || words > 5) return "For you";
    // "hey so I was thinking" greets nobody; "Hi Aunt Rose" does
    if (/^h(?:i|ey|ello)/i.test(hello[0]) && !/^\p{Lu}/u.test(name) && words > 2) return "For you";
    if (/^(?:so|i|i['’]\w+|it|it['’]s|this|that|how|what|where|when|why|who|is|are|am|did|do|does|can|could|would|just|guess|thanks?|sorry|hope|from|and|but|if|we)(?=\s|$)/i.test(name)) return "For you";
    if (/^(you|there|again|all|everyone)$/i.test(name)) return "For you";
    return name.charAt(0).toLocaleUpperCase() + name.slice(1);
  }

  // how letters end, in the same languages as the greetings
  const CLOSING = /^(?:(?:with\s+)?(?:all\s+)?(?:my|lots\s+of|much)?\s*love(?:\s+always)?|yours(?:\s+(?:truly|sincerely|faithfully|always|ever))?|(?:yours\s+)?(?:sincerely|truly|faithfully)|always(?:\s+yours)?|forever(?:\s+yours)?|(?:best|warm|kind|warmest|kindest)\s*(?:wishes|regards)?|regards|hugs|xoxo|from|your\s+friend|con\s+(?:amor|cariño)|un\s+abrazo|besos|avec\s+amour|bisous|je\s+t[’']embrasse|(?:alles\s+)?liebe(?:\s+grüße)?|dein[e]?|con\s+(?:amore|affetto)|un\s+abbraccio|com\s+(?:amor|carinho)|(?:um\s+)?abraço|beijos|அன்புடன்|இப்படிக்கு|प्यार\s+सहित|आपका|आपकी|तुम्हारा|तुम्हारी|爱你的|愛你的)(?=$|[\s,，.!–—-])[\s,，.!–—-]*/iu;
  const NOT_NAMES = /^(?:i['’\s].*|(?:hi|hey|hello|how|what|when|where|why|miss|love|thank|see|hug|kiss|write|call|take|come|good|happy|merry|always|forever|soon|yes|no|ok(?:ay)?|bye|goodbye|goodnight|thanks|xo+|xoxo|amen|p\.?s)\b.*|you|me|again|always|to you|.*\b(?:you|soon|night|day|birthday)\b.*)$/iu;
  const looksLikeName = (s) => s.length <= 28 && s.split(/\s+/).length <= 3 && /^[\p{Lu}\p{Lo}]/u.test(s) && !/[?!,;:\d]/.test(s) && !NOT_NAMES.test(s);

  /** The name after "From" on the envelope: whoever signs the letter's last
      line. Empty when the letter is not signed, and then nothing is shown.
      Words that are not clearly a signature never reach the outside. */
  function sender(text) {
    const lines = String(text || "").split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) return "";
    // a P.S. comes after the name
    const ps = lines.findIndex((l, k) => k > 0 && /^p\.?\s?s\b/i.test(l));
    if (ps > 1) lines.length = ps;
    const last = lines[lines.length - 1];
    const before = lines[lines.length - 2];
    const dash = /^[-–—~]+\s*/.test(last);
    let name = last.replace(/^[-–—~\s]+/, "");
    const closing = name.match(CLOSING);
    const closed = Boolean(closing);
    // a name on its own, after an empty line, is a signature too
    const alone = new RegExp("\\n\\s*\\n[ \\t]*[^\\n]+$").test(String(text).split(/\n\s*p\.?\s?s\b/i)[0].trimEnd()) &&
      /^\p{Lu}[\p{L}\p{M}'’-]+(?: \p{Lu}[\p{L}\p{M}'’.-]*)?$/u.test(last);
    if (closing) name = name.slice(closing[0].length);
    name = name.replace(/[\s.,♡♥❤️]+$/u, "").trim();
    const previous = before.match(CLOSING);
    const signed = dash || closed || Boolean(previous && previous[0].length >= before.length - 1) || alone;
    if (!name || !signed) return "";
    if (dash || closed) name = name.charAt(0).toLocaleUpperCase() + name.slice(1);
    return looksLikeName(name) ? name : "";
  }

  // one real stamp for each wax seal (assets/CREDITS.md)
  const STAMPS = { "red-floral": "bay", quill: "pony", "gold-wheat": "ship", "green-moon": "train" };

  function postmarkSvg(date) {
    const day = date.toLocaleDateString("en-GB", { day: "numeric", month: "short" }).toUpperCase();
    const waves = [62, 84, 106, 128].map((y) => `<path d="M196 ${y}q22-13 44 0t44 0 44 0 44 0 44 0"/>`).join("");
    return `<svg viewBox="0 0 430 200" aria-hidden="true"><defs><path id="face-ring" d="M29 100a71 71 0 0 1 142 0"/>
      <filter id="face-ink" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".5" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.4" result="d"/><feColorMatrix in="n" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -7 4.7" result="g"/><feComposite in="d" in2="g" operator="in"/></filter></defs>
      <g filter="url(#face-ink)" fill="currentColor" font-family="'Special Elite', monospace" text-anchor="middle">
      <g fill="none" stroke="currentColor" stroke-width="4"><circle cx="100" cy="100" r="90"/><circle cx="100" cy="100" r="63" stroke-width="2.5"/>${waves}</g>
      <text font-size="17" letter-spacing="2"><textPath href="#face-ring" startOffset="50%">DIGILETTERS</textPath></text>
      <text x="100" y="99" font-size="29">${day}</text><text x="100" y="128" font-size="27">${date.getFullYear()}</text></g></svg>`;
  }

  /** The names on the envelope: what was typed on it, or else what the letter's
      first and last lines say. "" means there is none. */
  function names(letter) {
    const read = addressee(letter?.text);
    return {
      to: typeof letter?.to === "string" ? letter.to.trim() : read === "For you" ? "" : read,
      from: typeof letter?.from === "string" ? letter.from.trim() : sender(letter?.text),
    };
  }

  /** Put the front of the envelope on the stage. `date` prints the postmark. */
  function buildFace(group, letter, date) {
    group.querySelector(".env-face")?.remove();
    const face = document.createElement("div");
    face.className = "env-face z-[7]";
    face.dataset.colour = ENVELOPES[letter.envelope] ? letter.envelope : DEFAULT_ENVELOPE;
    const mark = document.createElement("div");
    mark.className = "env-face-mark";
    if (date) mark.innerHTML = postmarkSvg(date);
    const stamp = document.createElement("img");
    stamp.className = "env-face-stamp";
    stamp.alt = "";
    stamp.src = assetUrl(`assets/stickers/thumbs/post-stamp-${STAMPS[letter.seal] || STAMPS[DEFAULT_SEAL]}.webp`);
    const line = (place, label, size) => {
      const el = document.createElement("div");
      el.className = `env-face-line ${place}`; // whole class names, so Tailwind finds them
      const small = document.createElement("span");
      small.className = "env-face-label";
      small.textContent = label;
      const name = document.createElement("span");
      name.className = "env-face-name font-script";
      name.dir = "auto";
      el.append(small, name);
      return { el, small, name, size };
    };
    const to = line("env-face-to", "To", 150);
    const from = line("env-face-from", "From", 64);
    face.append(stamp, mark, to.el, from.el);
    group.appendChild(face);
    // as large as each name allows, and again once the script has loaded
    const fit = () => [to, from].forEach(({ el, small, name, size }) => {
      name.style.fontSize = `calc(${size}px / var(--tz, 1))`;
      const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
      const room = el.clientWidth - (small.hidden ? 0 : small.offsetWidth + gap);
      if (room > 0 && name.offsetWidth > room) name.style.fontSize = `calc(${Math.floor((size * room) / name.offsetWidth)}px / var(--tz, 1))`;
    });
    // without a name it is simply "For you", and nobody signs the corner
    face.write = (who) => {
      to.small.hidden = !who.to;
      to.name.textContent = who.to || "For you";
      from.el.hidden = !who.from;
      from.name.textContent = who.from;
      fit();
      document.fonts?.load(`40px ${getComputedStyle(to.name).fontFamily}`, to.name.textContent + who.from).then(fit, () => {});
    };
    face.write(names(letter));
    face.fit = fit;
    return face;
  }

  /** The two halves of a broken seal come apart and fall, each its own way. */
  function dropWax(tl, halves, at, depth, size) {
    tl.addLabel("fall", at);
    halves.forEach((half, k) => {
      const side = k ? 1 : -1;
      const start = k * 0.07;
      tl.to(half, { x: `+=${side * (k ? 74 : 92) * size}`, duration: 0.75, ease: "sine.out" }, `fall+=${start}`);
      tl.to(half, { y: `+=${depth}`, duration: 0.75, ease: "power2.in" }, `fall+=${start}`);
      tl.to(half, { rotation: `+=${side * (k ? 38 : 52)}`, duration: 0.75, ease: "power1.in" }, `fall+=${start}`);
      tl.to(half, { autoAlpha: 0, duration: 0.2, ease: "none" }, `fall+=${start + 0.55}`);
    });
  }

  /** Turn the whole envelope over: showFace true = the name, false = the seal. */
  async function turnOver(group, face, showFace) {
    const show = () => { face.style.visibility = showFace ? "visible" : "hidden"; };
    const quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (typeof gsap === "undefined") return show();
    if (!quick) await window.DigiSound?.awake("paper-turn"); // often the first tap on the page
    return new Promise((done) => {
      const tl = gsap.timeline({ onComplete: () => { gsap.set(group, { rotationY: 0, opacity: 1, transformPerspective: 0 }); done(); } });
      if (quick) {
        tl.to(group, { opacity: 0, duration: 0.2 }).call(show).to(group, { opacity: 1, duration: 0.25 });
      } else {
        const side = showFace ? -1 : 1;
        // picked up, turned over in one go, and put down again with a small give
        const still = Number(gsap.getProperty(group, "y")) || 0;
        window.DigiSound?.play("paper-turn");
        tl.set(group, { transformPerspective: 3200 })
          .to(group, { rotationY: 90 * side, duration: 0.46, ease: hand(0, 0.25, 0.9, 1.6, 1.8) }, 0)
          .to(group, { y: still - 26, duration: 0.42, ease: "sine.out" }, 0)
          .call(show, null, 0.46)
          .set(group, { rotationY: -90 * side }, 0.46)
          .to(group, { rotationY: 0, duration: 0.5, ease: hand(1.8, 1.4, 0.8, 0.3, 0.06, 0) }, 0.46)
          .to(group, { y: still + 5, duration: 0.34, ease: "power2.in" }, 0.52)
          .to(group, { y: still, duration: 0.2, ease: "sine.out" }, 0.86);
      }
    });
  }

  window.DigiStage = {
    addressee, sender, names, buildFace, postmarkSvg, turnOver,
    STAGE_W, STAGE_H, ENV_TOP, FOLD_LINE, SEAL_CENTRE, SEAL_REST, SEAL_SIZE,
    LETTER_SCALE, LETTER_IN_POCKET_Y, SETTLE_SHIFT, SEAL_TO,
    ENVELOPES, SEALS, DEFAULT_ENVELOPE, DEFAULT_SEAL, ENVELOPE_PARTS,
    envelopeSrc, sealSrc, fitStage, flapOrigin, buildFoldingLetter, setFolded, foldUp, unfold, dropWax,
    HANDS, wobble,
  };
})();
