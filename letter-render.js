/**
 * DigiLetters — shared letter renderer
 *
 * Draws a finished letter (paper, handwriting, text, stickers) at the same
 * 500 x 600 "letter pixel" layout used on the write page, so the letter
 * looks exactly as it was written. Used on the seal page now, and on the
 * recipient page in Phase 6.
 *
 * Usage:
 *   const letter = DigiLetter.readLetter();          // from localStorage
 *   DigiLetter.renderLetter(someDiv, letter);        // someDiv becomes 500 x 600
 * Scale the container yourself (CSS transform) to fit the screen.
 */
(function () {
  const LETTER_W = 500;
  const LETTER_H = 600;   // the letter folded into the envelope, and older letters
  const VIEW_H = 700;     // the window a scrolling letter is read through
  const DEFAULT_PAPER = "assets/templates/Paper-plain.jpg";
  const { ALL_HANDS: LETTER_FONTS, ALL_SIZES: TEXT_SIZES, HAND, SIZE } = DigiHand;
  const TEXT_ALIGNS = ["left", "center", "right"];

  function calculateRotatedBottom(x, y, w, h, rot) {
    if (!rot) return y + h;
    const rad = (rot * Math.PI) / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    const cy = y + h / 2;
    const halfH = (w * sin + h * cos) / 2;
    return cy + halfH;
  }

  /* The paper sheet is one 500 x 600 picture, and some papers are decorated
     at the corners. A scrolling letter can be any length, so repeating the
     whole sheet would repeat those corners down the page. Instead the paper
     is built in three parts: the top of the sheet, the bottom of the sheet,
     and a plain strip from the middle of the same sheet that repeats between
     them. The strip is mirrored, so it joins to itself without a seam. */
  const PAPER_PIECE = 300;   // letter pixels of the real sheet kept at each end

  function middlePaper(paper) {
    const cut = String(paper || "").lastIndexOf("/");
    if (cut < 0) return paper;
    return `${paper.slice(0, cut)}/middle${paper.slice(cut)}`;
  }

  /* Paint the three parts onto a surface that can grow. */
  function paintPaper(surface, paper) {
    surface.style.backgroundImage = `url('${assetUrl(middlePaper(paper))}')`;
    surface.style.backgroundRepeat = "repeat-y";
    surface.style.backgroundSize = `${LETTER_W}px 200px`;
    surface.style.backgroundPosition = `center ${PAPER_PIECE}px`;

    for (const place of ["top", "bottom"]) {
      const piece = document.createElement("div");
      piece.className = `dl-paper-${place}`;
      piece.setAttribute("aria-hidden", "true");
      piece.style.backgroundImage = `url('${assetUrl(paper)}')`;
      piece.style.backgroundPosition = `center ${place}`;
      surface.appendChild(piece);
    }
  }

  function readLetter() {
    let stickers = [];
    try {
      stickers = JSON.parse(localStorage.getItem("letterStickers") || "[]");
    } catch {
      stickers = [];
    }
    const font = localStorage.getItem("selectedFont");
    const rawSize = localStorage.getItem("selectedTextSize");
    const text = localStorage.getItem("letterDraft") || "";
    const rawLayout = localStorage.getItem("letterLayout");
    return {
      text,
      font: LETTER_FONTS.includes(font) ? font : HAND,
      paper: localStorage.getItem("selectedTemplate") || DEFAULT_PAPER,
      stickers: Array.isArray(stickers) ? stickers : [],
      textSize: TEXT_SIZES.includes(rawSize) ? rawSize : SIZE,
      ...DigiHand.shorten(text, localStorage.getItem("letterAligns"), TEXT_SIZES.includes(rawSize) ? rawSize : SIZE), // textAlign, and aligns when lines differ
      ...(rawLayout === "shared-scroll" ? { layout: "shared-scroll" } : {}),
      ...readNames(),
    };
  }

  /* Names typed on the envelope (seal page). Only the ones that differ from what
     the letter itself says are kept: { to, from }, each optional. */
  function readNames() {
    try {
      const saved = JSON.parse(localStorage.getItem("envelopeNames") || "{}") || {};
      return {
        ...(typeof saved.to === "string" ? { to: saved.to } : {}),
        ...(typeof saved.from === "string" ? { from: saved.from } : {}),
      };
    } catch {
      return {};
    }
  }

  function isEmpty(letter, media) {
    if (!letter) return true;
    const hasMedia = Boolean(media && ((media.photos && media.photos.length > 0) || media.voice));
    return !letter.text.trim() && letter.stickers.length === 0 && !hasMedia;
  }

  function formatVoiceSeconds(sec) {
    if (typeof sec !== "number" || !Number.isFinite(sec) || sec < 0) return null;
    const floored = Math.floor(sec);
    const m = Math.floor(floored / 60);
    const s = floored % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function resolveVoiceTotal(browserDuration, savedDuration) {
    if (typeof browserDuration === "number" && Number.isFinite(browserDuration) && browserDuration > 0) {
      return browserDuration;
    }
    if (typeof savedDuration === "number" && Number.isFinite(savedDuration) && savedDuration > 0) {
      return savedDuration;
    }
    return null;
  }

  function formatVoiceTime(curSec, totSec) {
    const curFormatted = formatVoiceSeconds(curSec) || "0:00";
    const totalDuration = (typeof totSec === "number" && Number.isFinite(totSec) && totSec > 0)
      ? totSec
      : null;
    const totFormatted = totalDuration !== null ? (formatVoiceSeconds(totalDuration) || "--:--") : "--:--";
    return `${curFormatted} / ${totFormatted}`;
  }

  function renderLetter(container, letter, media, options = {}) {
    letter = letter || readLetter();
    container.innerHTML = "";
    if (!container.style.position) container.style.position = "relative";
    container.style.width = `${LETTER_W}px`;

    const isSharedScroll = Boolean(letter && letter.layout === "shared-scroll" && !options.foldPreview);
    let parentEl = container;

    // A scrolling letter is read through a taller window than the fixed
    // 500 x 600 of an older letter (and of the letter folded into the
    // envelope, which never changes).
    container.style.height = `${isSharedScroll ? VIEW_H : LETTER_H}px`;

    if (isSharedScroll) {
      container.classList.add("dl-scroll-paper");
      container.style.overflowY = "auto";
      container.style.overflowX = "hidden";
      container.style.backgroundImage = "none";

      const surface = document.createElement("div");
      surface.className = "dl-letter-surface";
      surface.style.position = "relative";
      surface.style.width = `${LETTER_W}px`;
      surface.style.minHeight = `${VIEW_H}px`;
      container.appendChild(surface);
      paintPaper(surface, letter.paper);
      parentEl = surface;
    } else {
      container.classList.remove("dl-scroll-paper");
      container.style.overflow = "hidden";
      container.style.backgroundImage = `url('${assetUrl(letter.paper)}')`;
      container.style.backgroundSize = "cover";
      container.style.backgroundPosition = "center";
    }

    // No size in a letter means "standard", from before December 2026.
    // Same classes as the sheet on the desk, so line breaks match.
    const fontClass = LETTER_FONTS.includes(letter.font) ? letter.font : HAND;
    const sizeClass = (letter.textSize && letter.textSize !== "standard" && TEXT_SIZES.includes(letter.textSize))
      ? `text-size-${letter.textSize}`
      : "";
    const alignClass = (letter.textAlign && letter.textAlign !== "left" && TEXT_ALIGNS.includes(letter.textAlign))
      ? `text-align-${letter.textAlign}`
      : "";

    const text = document.createElement("div");
    text.className = `letter-ink ${fontClass} ${sizeClass} ${alignClass}`.trim().replace(/\s+/g, " ");
    if (isSharedScroll) {
      text.style.position = "relative";
      text.style.width = "100%";
      text.style.minHeight = "520px";
      text.style.boxSizing = "border-box";
      text.style.whiteSpace = "pre-wrap";
      text.style.overflowWrap = "break-word";
      text.style.background = "transparent";
      text.style.zIndex = "10";
    } else {
      // in the flow of the page, not absolute: only then does it go round the stickers
      text.style.position = "relative";
      text.style.width = "100%";
      text.style.height = "100%";
      text.style.boxSizing = "border-box";
      text.style.whiteSpace = "pre-wrap";
      text.style.overflowWrap = "break-word";
      text.style.zIndex = "10";
    }
    if (letter.aligns) DigiHand.fill(text, letter.text, letter.aligns, letter.textSize);
    else text.textContent = letter.text;
    parentEl.appendChild(text);

    letter.stickers.forEach((s, i) => {
      if (!s || !s.file) return;
      const img = document.createElement("img");
      img.src = assetUrl(s.file);
      img.alt = s.name || "";
      img.draggable = false;
      img.style.position = "absolute";
      const x = Number.isFinite(s.x) ? s.x : 0;
      const y = Number.isFinite(s.y) ? s.y : 0;
      const w = Number.isFinite(s.width) ? s.width : (s.w || 90);
      const h = Number.isFinite(s.height) ? s.height : (s.h || w);
      img.style.left = `${x}px`;
      img.style.top = `${y}px`;
      img.style.width = `${w}px`;
      img.style.height = `${h}px`;
      const z = (Number.isFinite(s.zIndex) && s.zIndex >= 20) ? Math.round(s.zIndex) : (20 + i);
      img.style.zIndex = String(z);
      img.style.transformOrigin = "center center";
      img.style.pointerEvents = "none";
      const rot = Number.isFinite(s.rotation) ? s.rotation : 0;
      if (rot) img.style.transform = `rotate(${rot}deg)`;
      const hasValidOp = typeof s.opacity === "number" && Number.isFinite(s.opacity) && s.opacity >= 0.20 && s.opacity <= 1.00;
      const opacity = hasValidOp ? Math.round(s.opacity * 100) / 100 : 1;
      if (opacity < 1) img.style.opacity = String(opacity);
      window.DigiTape?.dress(img, s.file, w, h);
      parentEl.appendChild(img);
    });

    if (media && Array.isArray(media.photos)) {
      media.photos.forEach((p, i) => {
        if (!p || (!p.file && !p.url)) return;
        const wrap = document.createElement("div");
        wrap.className = "dl-photo-read";
        wrap.style.position = "absolute";
        const w = (Number.isFinite(p.width) && p.width > 0) ? p.width : 160;
        const h = (Number.isFinite(p.height) && p.height > 0) ? p.height : Math.round(w * 845 / 648);
        const x = Number.isFinite(p.x) ? p.x : 80;
        const y = Number.isFinite(p.y) ? p.y : 90;
        wrap.style.left = `${x}px`;
        wrap.style.top = `${y}px`;
        wrap.style.width = `${w}px`;
        wrap.style.height = `${h}px`;
        const z = (Number.isFinite(p.zIndex) && p.zIndex >= 20) ? Math.round(p.zIndex) : (20 + letter.stickers.length + i);
        wrap.style.zIndex = String(z);
        wrap.style.transformOrigin = "center center";
        wrap.style.pointerEvents = "none";
        const rot = Number.isFinite(p.rotation) ? p.rotation : 0;
        if (rot) wrap.style.transform = `rotate(${rot}deg)`;

        const img = document.createElement("img");
        img.src = p.file || p.url;
        img.alt = p.name || "Photo";
        img.className = "dl-photo-image";
        img.draggable = false;
        img.style.position = "absolute";
        img.style.left = "11.2%";
        img.style.top = "9.2%";
        img.style.width = "78.2%";
        img.style.height = "67.7%";
        img.style.objectFit = "cover";
        img.style.pointerEvents = "none";
        wrap.appendChild(img);

        const frame = document.createElement("img");
        frame.src = assetUrl("assets/ui/frame-polaroid.webp");
        frame.alt = "";
        frame.className = "dl-photo-frame";
        frame.draggable = false;
        frame.style.position = "absolute";
        frame.style.inset = "0";
        frame.style.width = "100%";
        frame.style.height = "100%";
        frame.style.pointerEvents = "none";
        wrap.appendChild(frame);
        // the polaroid above is the fallback; a chosen frame replaces it
        if (window.DigiFrames) window.DigiFrames.apply(wrap, p.frame);

        parentEl.appendChild(wrap);
      });
    }

    if (media && media.voice) {
      const v = media.voice;
      const wrap = document.createElement("div");
      wrap.className = "dl-voice-wrap";
      wrap.style.position = "absolute";
      const w = (Number.isFinite(v.width) && v.width >= 150) ? Math.round(v.width) : 220;
      const h = (Number.isFinite(v.height) && v.height > 0) ? Math.round(v.height) : Math.round(w * (210 / 470));
      const x = Number.isFinite(v.x) ? Math.round(v.x) : (LETTER_W - w - 24);
      const y = Number.isFinite(v.y) ? Math.round(v.y) : 30;
      wrap.style.left = `${x}px`;
      wrap.style.top = `${y}px`;
      wrap.style.width = `${w}px`;
      wrap.style.height = `${h}px`;
      const z = (Number.isFinite(v.zIndex) && v.zIndex >= 20) ? Math.round(v.zIndex) : 20;
      wrap.style.zIndex = String(z);
      wrap.style.transformOrigin = "center center";
      wrap.style.userSelect = "none";
      wrap.style.cursor = "default";
      const rot = Number.isFinite(v.rotation) ? v.rotation : 0;
      if (rot) wrap.style.transform = `rotate(${rot}deg)`;

      const tagImg = document.createElement("img");
      tagImg.src = assetUrl("assets/ui/voice-tag.webp");
      tagImg.alt = "";
      tagImg.className = "pointer-events-none block h-full w-full select-none";
      tagImg.draggable = false;
      tagImg.style.display = "block";
      tagImg.style.width = "100%";
      tagImg.style.height = "100%";
      tagImg.style.pointerEvents = "none";
      wrap.appendChild(tagImg);

      const overlay = document.createElement("div");
      overlay.className = "pointer-events-none absolute inset-y-0 left-[36%] right-[5%] flex items-center";
      overlay.style.position = "absolute";
      overlay.style.top = "0";
      overlay.style.bottom = "0";
      overlay.style.left = "36%";
      overlay.style.right = "5%";
      overlay.style.display = "flex";
      overlay.style.alignItems = "center";
      overlay.style.pointerEvents = "none";

      const initialTotal = resolveVoiceTotal(null, v.duration);
      const timeStr = formatVoiceTime(0, initialTotal);

      const audioSrc = v.url || v.file || "";
      const named = typeof v.name === "string" ? v.name.trim() : "";
      const isInteractive = Boolean(options.interactiveAudio && audioSrc);

      const playBtnMarkup = isInteractive
        ? `<button type="button" class="dl-voice-play pointer-events-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition hover:scale-105 active:scale-95" aria-label="Play voice note">
             <img src="${assetUrl("assets/ui/icons/icon-play.png")}" alt="" class="dl-voice-play-icon h-6 w-6" draggable="false" style="width:1.5rem;height:1.5rem;display:block;">
           </button>`
        : `<div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full" style="display:flex;width:2.25rem;height:2.25rem;flex-shrink:0;align-items:center;justify-content:center;border-radius:9999px;">
             <img src="${assetUrl("assets/ui/icons/icon-play.png")}" alt="" class="h-6 w-6" draggable="false" style="width:1.5rem;height:1.5rem;display:block;">
           </div>`;

      overlay.innerHTML = `
        <div class="flex w-full items-center justify-between gap-1" style="display:flex;width:100%;align-items:center;justify-content:space-between;gap:0.25rem;">
          <div class="flex min-w-0 flex-col" style="display:flex;min-width:0;flex-direction:column;">
            <span class="truncate font-display text-base leading-tight text-rouge" style="overflow:hidden;text-overflow:ellipsis;${named ? "display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;white-space:normal;overflow-wrap:anywhere" : "white-space:nowrap"};font-family:'Libre Caslon Condensed',Georgia,serif;font-weight:400;font-size:calc(1rem / var(--tz, 1));line-height:${named ? 1.1 : 1.25};color:#861419;" dir="auto">Voice note</span>
            <span class="dl-voice-time truncate font-type text-[10px] text-ink/70 sm:text-xs" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:'Special Elite','Courier New',monospace;font-size:calc(10px / var(--tz, 1));color:rgba(43,29,20,0.7);">${timeStr}</span>
          </div>
          ${playBtnMarkup}
        </div>
      `;
      wrap.appendChild(overlay);
      // the name the writer gave it; always as text, never as HTML
      if (named) {
        const label = overlay.querySelector("span");
        label.textContent = named;
        if ([...named].length > 15) label.style.fontSize = "calc(0.875rem / var(--tz, 1))"; // the same in media-tools.js and keep.js
        overlay.querySelector(".dl-voice-play")?.setAttribute("aria-label", `Play ${named}`);
      }

      if (isInteractive) {
        wrap.style.pointerEvents = "auto";
        const audio = document.createElement("audio");
        audio.src = audioSrc;
        audio.preload = "metadata";
        audio.autoplay = false;
        audio.className = "hidden";
        wrap.appendChild(audio);

        const playBtn = overlay.querySelector(".dl-voice-play");
        const playIcon = overlay.querySelector(".dl-voice-play-icon");
        const timeDisplay = overlay.querySelector(".dl-voice-time");

        const updateTime = (cur = audio.currentTime) => {
          const tot = resolveVoiceTotal(audio.duration, v.duration);
          timeDisplay.textContent = formatVoiceTime(cur, tot);
        };

        const setPlayState = (playing) => {
          if (playIcon) playIcon.src = assetUrl(playing ? "assets/ui/icons/icon-pause.png" : "assets/ui/icons/icon-play.png");
          if (playBtn) playBtn.setAttribute("aria-label", `${playing ? "Pause" : "Play"} ${named || "voice note"}`);
        };

        playBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (audio.paused) {
            audio.play().catch(() => {});
          } else {
            audio.pause();
          }
        });

        audio.addEventListener("play", () => { setPlayState(true); window.DigiSound?.quiet("voice", true); });
        audio.addEventListener("pause", () => { setPlayState(false); window.DigiSound?.quiet("voice", false); });
        audio.addEventListener("loadedmetadata", () => updateTime());
        audio.addEventListener("durationchange", () => updateTime());
        audio.addEventListener("timeupdate", () => updateTime());
        audio.addEventListener("ended", () => {
          setPlayState(false);
          window.DigiSound?.quiet("voice", false);
          audio.currentTime = 0;
          updateTime(0);
        });
      } else {
        wrap.style.pointerEvents = "none";
      }

      parentEl.appendChild(wrap);
    }

    // the writing goes round what lies on the paper, exactly as on the desk
    const size = (n, usual) => (Number.isFinite(n) && n > 0 ? n : usual);
    const place = (n, usual) => (Number.isFinite(n) ? n : usual);
    const voice = media?.voice;
    const voiceW = Number.isFinite(voice?.width) && voice.width >= 150 ? Math.round(voice.width) : 220;
    DigiHand.flow(text, [
      ...letter.stickers.filter((s) => s?.file).map((s) => {
        const w = size(s.width, s.w || 90);
        return { x: place(s.x, 0), y: place(s.y, 0), w, h: size(s.height, s.h || w), turn: s.rotation, file: s.file };
      }),
      ...(Array.isArray(media?.photos) ? media.photos : []).filter((p) => p?.file || p?.url).map((p) => {
        const w = size(p.width, 160);
        return { x: place(p.x, 80), y: place(p.y, 90), w, h: size(p.height, Math.round((w * 845) / 648)), turn: p.rotation };
      }),
      ...(voice ? [{ x: Math.round(place(voice.x, LETTER_W - voiceW - 24)), y: Math.round(place(voice.y, 30)), w: voiceW, h: Math.round(size(voice.height, voiceW * (210 / 470))), turn: voice.rotation }] : []),
    ], letter.createdAt);

    if (isSharedScroll) {
      let maxDecoBottom = 0;
      letter.stickers.forEach((s) => {
        if (!s || !s.file) return;
        const x = Number.isFinite(s.x) ? s.x : 0;
        const y = Number.isFinite(s.y) ? s.y : 0;
        const w = Number.isFinite(s.width) ? s.width : (s.w || 90);
        const h = Number.isFinite(s.height) ? s.height : (s.h || w);
        const rot = Number.isFinite(s.rotation) ? s.rotation : 0;
        const bottom = calculateRotatedBottom(x, y, w, h, rot) + 50;
        if (bottom > maxDecoBottom) maxDecoBottom = bottom;
      });

      if (media && Array.isArray(media.photos)) {
        media.photos.forEach((p) => {
          if (!p || (!p.file && !p.url)) return;
          const w = (Number.isFinite(p.width) && p.width > 0) ? p.width : 160;
          const h = (Number.isFinite(p.height) && p.height > 0) ? p.height : Math.round(w * 845 / 648);
          const x = Number.isFinite(p.x) ? p.x : 80;
          const y = Number.isFinite(p.y) ? p.y : 90;
          const rot = Number.isFinite(p.rotation) ? p.rotation : 0;
          const bottom = calculateRotatedBottom(x, y, w, h, rot) + 50;
          if (bottom > maxDecoBottom) maxDecoBottom = bottom;
        });
      }

      if (media && media.voice) {
        const v = media.voice;
        const w = (Number.isFinite(v.width) && v.width >= 150) ? Math.round(v.width) : 220;
        const h = (Number.isFinite(v.height) && v.height > 0) ? Math.round(v.height) : Math.round(w * (210 / 470));
        const x = Number.isFinite(v.x) ? Math.round(v.x) : (LETTER_W - w - 24);
        const y = Number.isFinite(v.y) ? Math.round(v.y) : 30;
        const rot = Number.isFinite(v.rotation) ? v.rotation : 0;
        const bottom = calculateRotatedBottom(x, y, w, h, rot) + 50;
        if (bottom > maxDecoBottom) maxDecoBottom = bottom;
      }

      // Do NOT measure the text here: the reading page is still hidden (display:none)
      // when this runs, so scrollHeight is 0, and web fonts may not have loaded yet.
      // The text is in normal flow, so the surface grows with it by itself; we only
      // set the minimum needed to hold the stickers/photos/voice tag, plus the same
      // room under the text that the desk uses (handwriting.js).
      parentEl.style.boxSizing = "border-box";
      parentEl.style.paddingBottom = `${DigiHand.roomBelow(letter.paper, letter.createdAt)}px`;
      parentEl.style.minHeight = `${Math.max(VIEW_H, maxDecoBottom)}px`;
    }

    return container;
  }

  const root = typeof window !== "undefined" ? window : globalThis;
  root.DigiLetter = {
    LETTER_W,
    LETTER_H,
    VIEW_H,
    paintPaper,
    middlePaper,
    LETTER_FONTS,
    readLetter,
    isEmpty,
    renderLetter,
    calculateRotatedBottom,
    formatVoiceSeconds,
    resolveVoiceTotal,
    formatVoiceTime,
  };
})();
