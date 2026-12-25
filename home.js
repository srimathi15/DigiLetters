/**
 * DigiLetters — home page
 *
 * The note: a real sealed envelope. Breaking the seal opens it and shows a
 * short letter from Srimathi. Every sentence in it is copied word for word
 * from about.html; do not write new ones here.
 *
 * It uses the shared envelope stage (stage-common.js). The home page shows a
 * 1200 x 1400 window onto it, so the envelope group is moved up to fit.
 *
 * Reduced motion: the note opens with a quick fade. No GSAP: it is already open.
 * Saves nothing. Reads soundOn, so a muted visitor stays muted.
 */
(function () {
  const S = window.DigiStage;
  const $ = (id) => document.getElementById(id);
  if (!S || !window.DigiLetter) return;

  const hasGsap = typeof gsap !== "undefined";
  const moving = hasGsap && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const SEALED_Y = -800;   // group position with the closed envelope centred
  const OPEN_Y = -620;     // and with the flap up
  const OUT_Y = S.FOLD_LINE - 300 * S.LETTER_SCALE; // folded letter just clear of the pocket
  // the open letter, large enough to read
  const BIG = { scale: 2.1, x: -200, y: 690 };

  const STICKERS = "assets/stickers/";
  const NOTE = {
    text:
      "Honestly, this started as a random idea.\n\n" +
      "I didn’t just want somewhere to type a message and send it. I wanted the whole thing.\n\n" +
      "I know it’s still a website. But I wanted to see how close I could get to that feeling.\n\n" +
      "— Srimathi",
    font: "font-aurore", textSize: "large",
    paper: "assets/templates/Paper-plain.jpg",
    stickers: [
      { file: STICKERS + "flowers/flower-carnation.png", x: 345, y: 425, width: 112, height: 126, rotation: 0 },
    ],
  };

  /* ---------- building a stage ---------- */

  function buildStage(stage, letter, envelope, seal) {
    const group = document.createElement("div");
    group.className = "absolute inset-0";
    const image = (src, className) => {
      const img = document.createElement("img");
      img.src = src;
      img.alt = "";
      img.className = className;
      return img;
    };
    const layer = (part, z) => image(S.envelopeSrc(envelope, part), `env-layer ${z}`);
    const wax = (kind) => image(S.sealSrc(seal, kind),
      "absolute left-[960px] top-[520px] z-[6] w-[190px] drop-shadow-[0_10px_10px_rgba(60,25,15,0.35)]");

    const sheet = document.createElement("div");
    sheet.className = "absolute left-[275px] top-0 z-[3] h-[600px] w-[500px] origin-top-left drop-shadow-[0_6px_10px_rgba(20,12,6,0.45)]";

    const parts = {
      group, sheet,
      flapOpen: layer("flap-open", "z-[1]"),
      back: layer("back", "z-[2]"),
      front: layer("front", "z-[4]"),
      flapClosed: layer("flap-closed", "z-[5]"),
      seal: wax("whole"),
    };
    group.append(parts.flapOpen, parts.back, sheet, parts.front, parts.flapClosed, parts.seal);
    stage.appendChild(group);
    parts.fold = S.buildFoldingLetter(sheet, letter, null);
    parts.halves = (withHalves) => {
      const halves = withHalves.map(wax);
      group.append(...halves);
      return halves;
    };
    if (hasGsap) {
      gsap.set([parts.flapOpen, parts.flapClosed], { transformOrigin: S.flapOrigin(), transformPerspective: 1800 });
      gsap.set(parts.fold.foldBottom, { transformPerspective: 1600, transformOrigin: "50% 0%" });
    }
    return parts;
  }

  /* Show the printed or the plain side, whichever way the page is moving. */
  function syncFaces(fold) {
    S.setFaces(fold, gsap.getProperty(fold.foldBottom, "rotationX") < 90);
  }

  /* The large open letter on its own, without animation. */
  function showStill(parts) {
    [parts.flapOpen, parts.back, parts.front, parts.flapClosed, parts.seal].forEach((el) => (el.style.visibility = "hidden"));
    parts.group.style.transform = `translateY(${OPEN_Y}px)`;
    parts.sheet.style.transform = `translate(${BIG.x}px, ${BIG.y}px) scale(${BIG.scale})`;
    parts.fold.foldBottom.style.transform = "none";
    S.setFaces(parts.fold, true);
  }

  /* ---------- the note ---------- */

  const sounds = {};
  function play(name) {
    if (localStorage.getItem("soundOn") === "false") return;
    try {
      sounds[name] = sounds[name] || new Audio(`assets/sounds/${name}.mp3`);
      sounds[name].currentTime = 0;
      sounds[name].play()?.catch(() => {});
    } catch {
      /* a sound must never break the opening */
    }
  }

  function setUpNote() {
    const stage = $("note-stage");
    const openBtn = $("note-open");
    const reseal = $("note-reseal");
    const hint = $("note-hint");
    const after = $("note-after");
    const words = $("note-text");
    S.fitStage($("note-frame"), stage);
    const p = buildStage(stage, NOTE, "ivory", "red-floral");

    if (!hasGsap) {
      showStill(p);
      openBtn.hidden = true;
      hint.hidden = true;
      reseal.hidden = true;
      after.classList.remove("invisible");
      words.textContent = NOTE.text;
      return;
    }

    const { flapOpen, flapClosed, back, front, sheet, seal, group, fold } = p;
    const halves = p.halves(["half-left", "half-right"]);
    gsap.set([seal, ...halves], { x: S.SEAL_TO.x, y: S.SEAL_TO.y, rotation: -6 });
    gsap.set([...halves, flapOpen, sheet], { autoAlpha: 0 });
    gsap.set(group, { y: SEALED_Y });
    gsap.set(sheet, { y: S.LETTER_IN_POCKET_Y, scale: S.LETTER_SCALE });
    gsap.set(fold.foldBottom, { rotationX: 180 });
    gsap.set(fold.foldShade, { opacity: 0.25 });
    S.setFaces(fold, false);

    const tl = gsap.timeline({ paused: true, onUpdate: () => syncFaces(fold) });
    if (moving) {
      tl.to(hint, { autoAlpha: 0, duration: 0.3 }, 0);
      tl.to(seal, { scale: 0.94, duration: 0.12, ease: "power1.in" }, 0);
      tl.set(seal, { autoAlpha: 0 }, 0.12);
      tl.set(halves, { autoAlpha: 1 }, 0.12);
      tl.to(halves[0], { x: "-=40", y: "-=6", rotation: -24, duration: 0.35, ease: "power2.out" }, 0.12);
      tl.to(halves[1], { x: "+=40", y: "-=4", rotation: 14, duration: 0.35, ease: "power2.out" }, 0.12);
      tl.to(halves[0], { x: "-=70", y: "+=400", rotation: -70, autoAlpha: 0, duration: 0.7, ease: "power2.in" }, 0.55);
      tl.to(halves[1], { x: "+=60", y: "+=420", rotation: 55, autoAlpha: 0, duration: 0.7, ease: "power2.in" }, 0.62);
      tl.addLabel("flap", 0.85);
      tl.to(group, { y: OPEN_Y, duration: 0.8, ease: "power2.inOut" }, "flap");
      tl.to(flapClosed, { rotationX: 90, duration: 0.4, ease: "power1.in" }, "flap");
      tl.set(flapClosed, { autoAlpha: 0 }, "flap+=0.4");
      tl.set(sheet, { autoAlpha: 1 }, "flap+=0.4");
      tl.fromTo(flapOpen, { rotationX: -90 }, { rotationX: 0, duration: 0.4, ease: "power2.out", immediateRender: false }, "flap+=0.4");
      tl.set(flapOpen, { autoAlpha: 1 }, "flap+=0.4");
      tl.to(sheet, { y: OUT_Y, duration: 0.8, ease: "power2.inOut" }, "flap+=0.8");
      tl.addLabel("unfold", "flap+=1.6");
      tl.set(sheet, { zIndex: 7 }, "unfold");
      tl.to(fold.foldBottom, { rotationX: 0, duration: 0.8, ease: "power2.inOut" }, "unfold");
      tl.to(fold.foldShade, { opacity: 0, duration: 0.8 }, "unfold");
      tl.to([flapOpen, back, front], { autoAlpha: 0, duration: 0.6 }, "unfold+=0.6");
      tl.to(sheet, { ...BIG, duration: 0.9, ease: "power2.inOut" }, "unfold+=0.6");
      tl.fromTo(after, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 }, "unfold+=1.3");
    } else {
      tl.to([seal, flapClosed, back, front, hint], { autoAlpha: 0, duration: 0.25 }, 0);
      tl.set(group, { y: OPEN_Y }, 0.25);
      tl.set(sheet, { ...BIG }, 0.25);
      tl.set(fold.foldBottom, { rotationX: 0 }, 0.25);
      tl.set(fold.foldShade, { opacity: 0 }, 0.25);
      tl.to(sheet, { autoAlpha: 1, duration: 0.25 }, 0.26);
      tl.fromTo(after, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2 }, 0.4);
    }

    openBtn.addEventListener("click", () => {
      openBtn.hidden = true;
      play("wax-crack");
      // on a phone the envelope can sit half below the screen: bring it up
      const frame = $("note-frame");
      if (frame.getBoundingClientRect().bottom > window.innerHeight) {
        frame.scrollIntoView({ behavior: moving ? "smooth" : "auto", block: "center" });
      }
      if (moving) gsap.delayedCall(1.6, play, ["paper-slide-out"]);
      tl.timeScale(1).play();
      tl.eventCallback("onComplete", () => {
        words.textContent = NOTE.text;
        reseal.focus({ preventScroll: true });
      });
    });
    reseal.addEventListener("click", () => {
      words.textContent = "";
      play("paper-slide-in");
      tl.eventCallback("onReverseComplete", () => {
        openBtn.hidden = false;
        openBtn.focus({ preventScroll: true });
      });
      tl.timeScale(1.5).reverse();
    });
  }

  setUpNote();
})();
