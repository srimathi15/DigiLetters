/**
 * DigiLetters — Letter canvas + placed stickers
 *
 * The letter is always 500 "letter pixels" wide inside #letter-canvas.
 * On narrow screens the whole canvas is scaled down with a CSS transform,
 * so a sticker saved at x=400 is in the same spot on every screen
 * (and later, on the recipient's screen too).
 *
 * Because of the scaling, every pointer movement (screen pixels) is
 * divided by the current scale to get letter pixels.
 *
 * Depends on:
 *   - #letter-frame  (sizes itself to the screen, keeps a 5:6 shape)
 *   - #letter-canvas (inside the frame, 500 wide, VIEW_H tall)
 *   - interact.js
 *   - sticker-picker.js dispatching "sticker-place" / "sticker-selected"
 */

const CANVAS_STYLE_ID = "sticker-canvas-styles";
const STICKERS_KEY = "letterStickers";
const LETTER_W = 500;
// How much of the letter the desk shows at once. The letter folded into the
// envelope is still 500 x 600 (see stage-common.js); this is only the window.
const VIEW_H = 700;

// Maximum decoration Y coordinate allowed for shared-scroll layout.
// Keep in sync with MAX_DECORATION_Y_SHARED_SCROLL in letter-store.js.
const MAX_DECORATION_Y_SHARED_SCROLL = (typeof window !== "undefined" && window.DigiLetterStore?.MAX_DECORATION_Y_SHARED_SCROLL) || 10000;
const MAX_DECORATION_Y_LEGACY = 900;

function injectStyles() {
  if (document.getElementById(CANVAS_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = CANVAS_STYLE_ID;
  // --inv is 1 / scale, so handles stay the same size on screen
  // no matter how small the letter is drawn.
  style.textContent = `
    /* Until it is tapped, a sticker is just part of the paper: the finger
       scrolls the letter straight through it. Tapping selects it, and only
       then does it move, turn or resize. */
    .dl-sticker-wrap { touch-action: auto; cursor: pointer; }
    .dl-sticker-wrap.dl-selected { touch-action: none; cursor: grab; }
    .dl-sticker-wrap.dl-selected:active { cursor: grabbing; }

    /* Screen-space minimum touch/drag target for small unselected stickers */
    .dl-sticker-wrap::before {
      content: "";
      position: absolute;
      left: 50%;
      top: 50%;
      transform: translate(-50%, -50%);
      width: max(100%, calc(44px * var(--inv, 1)));
      height: max(100%, calc(44px * var(--inv, 1)));
      pointer-events: auto;
    }
    .dl-sticker-wrap.dl-selected::before {
      display: none;
    }

    /* Editor-only selection & control frame */
    .dl-control-frame {
      position: absolute;
      left: 50%;
      top: 50%;
      transform: translate(-50%, -50%);
      width: max(100%, calc(44px * var(--inv, 1)));
      height: max(100%, calc(44px * var(--inv, 1)));
      outline: calc(2px * var(--inv, 1)) dashed #861419;
      outline-offset: calc(3px * var(--inv, 1));
      
      pointer-events: auto;
      touch-action: none;
      cursor: grab;
      display: none;
      box-sizing: border-box;
      z-index: 10;
    }
    .dl-sticker-wrap.dl-selected .dl-control-frame { display: block; }

    /* Handles with ~44 CSS px touch areas and ~24 CSS px visible badges */
    .dl-handle {
      position: absolute;
      width: calc(24px * var(--inv, 1));
      height: calc(24px * var(--inv, 1));
      border-radius: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 1px 3px rgba(0,0,0,.4);
      touch-action: none;
      font-family: 'Special Elite', monospace;
      font-size: calc(14px * var(--inv, 1) / var(--tz, 1));
      line-height: 1;
      user-select: none;
      box-sizing: border-box;
      z-index: 15;
    }
    .dl-handle::before {
      content: "";
      position: absolute;
      left: 50%;
      top: 50%;
      transform: translate(-50%, -50%);
      width: calc(44px * var(--inv, 1));
      height: calc(44px * var(--inv, 1));
      border-radius: 0;
      pointer-events: auto;
      box-sizing: border-box;
    }
    /* Near the edge of the paper the × sits inside the sticker: its touch area then
       points outwards, or it covers the middle and a finger there cannot move the sticker. */
    .dl-delete-btn[data-inside]::before { top: auto; bottom: 0; transform: none; }
    .dl-delete-btn[data-inside="left"]::before { left: auto; right: 0; }
    .dl-delete-btn[data-inside="right"]::before { left: 0; }
    .dl-resize-handle {
      right: 0;
      bottom: 0;
      transform: translate(50%, 50%);
      background: #861419;
      border: calc(2px * var(--inv, 1)) solid #FDF6E8;
      cursor: nwse-resize;
    }
    /* washi, ribbon and lace: the end is pulled for length, the side for width */
    .dl-pull-handle {
      background: #861419;
      color: #FDF6E8;
      border: calc(2px * var(--inv, 1)) solid #FDF6E8;
    }
    .dl-pull-handle.is-length { right: 0; top: 50%; transform: translate(50%, -50%); cursor: ew-resize; }
    .dl-pull-handle.is-width { left: 50%; top: 100%; transform: translate(-50%, 4%); cursor: ns-resize; }
    .dl-rotate-handle {
      top: calc(-46px * var(--inv, 1));
      left: 50%;
      transform: translate(-50%, -50%);
      background: #FDF6E8;
      border: calc(2px * var(--inv, 1)) solid #861419;
      color: #861419;
      cursor: grab;
    }
    .dl-rotate-stem {
      position: absolute;
      left: 50%;
      top: calc(-46px * var(--inv, 1));
      height: calc(46px * var(--inv, 1));
      width: calc(1.5px * var(--inv, 1));
      background: #861419;
      transform: translateX(-50%);
      pointer-events: none;
    }
    .dl-delete-btn {
      top: 0;
      left: 0;
      transform: translate(-50%, -50%);
      background: #861419;
      color: #FDF6E8;
      border: calc(2px * var(--inv, 1)) solid #FDF6E8;
      cursor: pointer;
    }
  `;
  document.head.appendChild(style);
}

/* ---------- scale ---------- */

function getScale(canvas) {
  return parseFloat(canvas.dataset.scale) || 1;
}

function fitCanvas(canvas) {
  const frame = canvas.parentElement;
  if (!frame) return;
  const scale = frame.clientWidth / LETTER_W || 1;
  canvas.dataset.scale = String(scale);
  canvas.style.transform = `scale(${scale})`;
  canvas.style.setProperty("--inv", String(1 / scale));
}

/* screen point -> letter point (incorporating document scroll offset) */
function toLetterPoint(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scale = getScale(canvas);
  return {
    x: (clientX - rect.left) / scale,
    y: (clientY - rect.top) / scale + (canvas.scrollTop || 0),
  };
}

function getDocHeight(canvas) {
  const target = canvas || document.getElementById("letter-canvas");
  const surface = target ? (target.querySelector("#letter-surface") || target) : null;
  const editor = document.getElementById("letter-editor");
  let h = 0;
  if (surface) {
    h = Math.max(h, parseFloat(surface.style.minHeight) || surface.offsetHeight || 0);
  }
  if (editor) {
    h = Math.max(h, (editor.scrollHeight || 0) + 40);
  }
  if (h && h > VIEW_H) return h;
  return VIEW_H;
}

/* keep at least a quarter of the sticker on the paper */
function clampPosition(x, y, w, h, canvas, options = {}) {
  const width = Number.isFinite(w) ? w : 90;
  const height = Number.isFinite(h) ? h : 90;
  const docH = getDocHeight(canvas);
  const maxDecoY = (typeof window !== "undefined" && window.DigiLetterStore?.MAX_DECORATION_Y_SHARED_SCROLL) || MAX_DECORATION_Y_SHARED_SCROLL;
  const isShared = typeof localStorage !== "undefined"
    ? (localStorage.getItem("letterLayout") === "shared-scroll" || !!(canvas || document.getElementById("letter-canvas"))?.querySelector("#letter-surface"))
    : true;
  const capY = isShared ? maxDecoY : MAX_DECORATION_Y_LEGACY;
  const maxY = options.isRestore ? capY : (isShared ? Math.min(docH - height * 0.25, maxDecoY) : Math.min(docH - height * 0.25, capY));
  return {
    x: Math.min(Math.max(x, -width * 0.75), LETTER_W - width * 0.25),
    y: Math.min(Math.max(y, -height * 0.75), maxY),
  };
}

/* ---------- save / restore ---------- */

function parseRotation(wrap) {
  if (wrap.dataset.rotation) {
    return parseFloat(wrap.dataset.rotation) || 0;
  }
  const match = (wrap.style.transform || "").match(/rotate\((-?[\d.]+)deg\)/);
  return match ? parseFloat(match[1]) : 0;
}

function parseZIndex(wrap, fallback = 20) {
  const z = parseInt(wrap.style.zIndex, 10);
  return (Number.isFinite(z) && z >= 20) ? z : fallback;
}

function isValidOpacity(val) {
  return typeof val === "number" && Number.isFinite(val) && val >= 0.20 && val <= 1.00;
}

function parseOpacity(wrap) {
  if (!wrap || !wrap.dataset) return 1;
  const raw = wrap.dataset.opacity;
  if (typeof raw !== "string" || !raw.trim()) return 1;
  const num = parseFloat(raw);
  return isValidOpacity(num) ? Math.round(num * 100) / 100 : 1;
}

function stickerStateFromWrap(wrap) {
  const img = wrap.querySelector("img.dl-placed-sticker");
  const opacity = parseOpacity(wrap);
  return {
    file: img?.dataset.stickerFile || img?.getAttribute("src") || "",
    name: img?.dataset.stickerName || "",
    category: img?.dataset.stickerCategory || "",
    x: parseFloat(wrap.dataset.x) || 0,
    y: parseFloat(wrap.dataset.y) || 0,
    width: parseFloat(wrap.style.width) || wrap.offsetWidth,
    height: parseFloat(wrap.style.height) || wrap.offsetHeight,
    rotation: parseRotation(wrap),
    zIndex: parseZIndex(wrap, 20),
    ...(opacity < 1 ? { opacity } : {}),
  };
}

function saveStickers(canvas) {
  window.markEdited?.();
  const stickers = [...canvas.querySelectorAll(".dl-sticker-wrap:not([data-photo-id])")].map(stickerStateFromWrap);
  const photos = [...canvas.querySelectorAll(".dl-sticker-wrap[data-photo-id]")];
  if (window.DigiMedia && (photos.length || canvas.dataset.photosRestored === "true")) {
    const layouts = photos.map(w => ({ id: w.dataset.photoId, frame: w.dataset.frame || "polaroid", ...stickerStateFromWrap(w) }));
    DigiMedia.edit(s => {
      s.photos = s.photos.filter(p => layouts.some(l => l.id === p.id)).map(p => {
        const l = layouts.find(l => l.id === p.id);
        return { ...p, x: l.x, y: l.y, width: l.width, height: l.height, rotation: l.rotation, zIndex: l.zIndex, frame: l.frame };
      });
    }).catch(e => document.dispatchEvent(new CustomEvent('media-error', { detail: e.message })));
  }
  localStorage.setItem(STICKERS_KEY, JSON.stringify(stickers));
  document.dispatchEvent(new CustomEvent("letter-saved"));
}

function restoreStickers(canvas) {
  const raw = localStorage.getItem(STICKERS_KEY);
  if (!raw) return;

  let entries;
  try {
    entries = JSON.parse(raw);
  } catch {
    return;
  }
  if (!Array.isArray(entries)) return;

  let anyClamped = false;
  entries.forEach((entry, i) => {
    if (!entry?.file) return;
    const z = (Number.isFinite(entry.zIndex) && entry.zIndex >= 20) ? Math.round(entry.zIndex) : (20 + i);
    const opacity = isValidOpacity(entry.opacity)
      ? Math.round(entry.opacity * 100) / 100
      : 1;
    const w = entry.width || 80;
    const h = entry.height || 80;
    const pos = clampPosition(entry.x, entry.y, w, h, canvas, { isRestore: true });
    if (pos.x !== entry.x || pos.y !== entry.y) {
      entry.x = pos.x;
      entry.y = pos.y;
      anyClamped = true;
    }
    createPlacedSticker(
      canvas,
      { file: entry.file, name: entry.name, category: entry.category },
      {
        x: pos.x,
        y: pos.y,
        width: w,
        height: h,
        rotation: entry.rotation || 0,
        zIndex: z,
        opacity: opacity,
      },
      false
    );
  });
  if (anyClamped) {
    localStorage.setItem(STICKERS_KEY, JSON.stringify(entries));
  }
}

let currentSelectedSticker = null;
let pendingOpacityWrap = null;

function flushPendingOpacity(canvas) {
  if (pendingOpacityWrap) {
    pendingOpacityWrap = null;
    saveStickers(canvas);
  }
}

function setStickerOpacity(wrap, opacity) {
  if (!wrap) return;
  const clamped = isValidOpacity(opacity) ? Math.round(opacity * 100) / 100 : 1;
  wrap.dataset.opacity = String(clamped);
  const img = wrap.querySelector("img.dl-placed-sticker");
  if (img) {
    img.style.opacity = clamped < 1 ? String(clamped) : "";
  }
}

function updateOpacityPanel(wrap) {
  const panel = document.getElementById("sticker-opacity-panel");
  if (!panel) return;
  const isRecording = !document.getElementById("voice-stop")?.classList.contains("hidden");
  // A selected photo gets the frame panel instead of the opacity panel.
  updateFramePanel(wrap && wrap.dataset.photoId && !isRecording ? wrap : null);
  // Ordinary stickers and washi only; exclude photos (dataset.photoId), active voice recording, and null/unselected
  if (!wrap || wrap.dataset.photoId || isRecording) {
    currentSelectedSticker = null;
    panel.classList.add("hidden");
    panel.classList.remove("flex");
    return;
  }
  currentSelectedSticker = wrap;
  panel.classList.remove("hidden");
  panel.classList.add("flex");
  const opacity = parseOpacity(wrap);
  const percent = Math.round(opacity * 100);
  const slider = document.getElementById("sticker-opacity-slider");
  const val = document.getElementById("sticker-opacity-val");
  if (slider) slider.value = String(percent);
  if (val) val.textContent = `${percent}%`;
}

/* ---------- photo frame panel ---------- */
var currentFramePhoto = null; // var: read by updateOpacityPanel, which is defined above

function updateFramePanel(wrap) {
  const panel = document.getElementById("photo-frame-panel");
  if (!panel) return;
  currentFramePhoto = wrap || null;
  if (!wrap) {
    panel.classList.add("hidden");
    panel.classList.remove("flex");
    return;
  }
  panel.classList.remove("hidden");
  panel.classList.add("flex");
  const current = wrap.dataset.frame || "polaroid";
  panel.querySelectorAll("[data-frame-choice]").forEach((b) => {
    b.setAttribute("aria-pressed", String(b.dataset.frameChoice === current));
  });
}

function setupFramePanel(canvas) {
  const panel = document.getElementById("photo-frame-panel");
  if (!panel) return;
  ["pointerdown", "mousedown", "touchstart", "click"].forEach((evt) => {
    panel.addEventListener(evt, (e) => e.stopPropagation());
  });
  panel.querySelectorAll("[data-frame-choice]").forEach((b) => {
    b.addEventListener("click", () => {
      const wrap = currentFramePhoto;
      if (!wrap || !window.DigiFrames || !wrap.isConnected) return;
      window.DigiFrames.apply(wrap, b.dataset.frameChoice);
      updateFramePanel(wrap);
      saveStickers(canvas);
    });
  });
}

function resetHandlePositions(wrap) {
  if (!wrap) return;
  const rotHandle = wrap.querySelector(".dl-rotate-handle");
  const rotStem = wrap.querySelector(".dl-rotate-stem");
  const delBtn = wrap.querySelector(".dl-delete-btn");
  const resHandle = wrap.querySelector(".dl-resize-handle");

  if (rotHandle) {
    rotHandle.style.top = "";
    rotHandle.style.transform = "";
    delete rotHandle.dataset.pos;
  }
  if (rotStem) {
    rotStem.style.top = "";
    rotStem.style.height = "";
    rotStem.style.transform = "";
  }
  if (delBtn) {
    delBtn.style.top = "";
    delBtn.style.left = "";
    delBtn.style.right = "";
    delBtn.style.transform = "";
    delete delBtn.dataset.inside;
  }
  if (resHandle) {
    resHandle.style.top = "";
    resHandle.style.left = "";
    resHandle.style.right = "";
    resHandle.style.bottom = "";
    resHandle.style.transform = "";
  }
}

function updateHandlePositions(wrap, canvas) {
  if (!wrap || !wrap.classList.contains("dl-selected")) return;
  const c = canvas || document.getElementById("letter-canvas");
  if (!c) return;

  resetHandlePositions(wrap);

  const rotHandle = wrap.querySelector(".dl-rotate-handle");
  const rotStem = wrap.querySelector(".dl-rotate-stem");
  const delBtn = wrap.querySelector(".dl-delete-btn");
  const resHandle = wrap.querySelector(".dl-resize-handle");

  const cRect = c.getBoundingClientRect();
  const scale = getScale(c);
  const minX = cRect.left + 12;
  const maxX = cRect.right - 12;
  const minY = cRect.top + 12;
  const maxY = cRect.bottom - 12;

  // 1. Delete button: default is top-left corner
  if (delBtn) {
    let r = delBtn.getBoundingClientRect();
    const fitsDefault = (r.left >= minX && r.right <= maxX && r.top >= minY && r.bottom <= maxY);
    if (!fitsDefault) {
      if (r.left < minX) {
        delBtn.style.left = "auto";
        delBtn.style.right = "0";
        delBtn.style.top = "0";
        delBtn.dataset.inside = "right";
        delBtn.style.transform = "none";
      } else {
        delBtn.style.left = "0";
        delBtn.style.right = "auto";
        delBtn.style.top = "0";
        delBtn.dataset.inside = "left";
        delBtn.style.transform = "none";
      }
      r = delBtn.getBoundingClientRect();
      if (r.right > maxX) {
        const shift = (r.right - maxX) / scale;
        delBtn.style.transform = `translateX(${-shift}px)`;
      } else if (r.left < minX) {
        const shift = (minX - r.left) / scale;
        delBtn.style.transform = `translateX(${shift}px)`;
      }
    }
  }

  // 2. Rotate handle & stem: default is 46px above top
  if (rotHandle && rotStem) {
    let r = rotHandle.getBoundingClientRect();
    if (r.top < minY) {
      // Flip below sticker
      rotHandle.dataset.pos = "bottom";
      rotHandle.style.top = "calc(100% + 46px * var(--inv, 1))";
      rotStem.style.top = "100%";
      rotStem.style.height = "calc(46px * var(--inv, 1))";
      r = rotHandle.getBoundingClientRect();
    }
    // Check horizontal bounds
    if (r.right > maxX) {
      const shift = (r.right - maxX) / scale;
      rotHandle.style.transform = `translate(calc(-50% - ${shift}px), -50%)`;
      rotStem.style.transform = `translateX(calc(-50% - ${shift}px))`;
    } else if (r.left < minX) {
      const shift = (minX - r.left) / scale;
      rotHandle.style.transform = `translate(calc(-50% + ${shift}px), -50%)`;
      rotStem.style.transform = `translateX(calc(-50% + ${shift}px))`;
    }
  }

  // the end of a long strip can be off the paper: its handle slides back along it
  const pull = wrap.querySelector(".dl-pull-handle.is-length");
  if (pull) {
    const seen = () => {
      const r = pull.getBoundingClientRect();
      return r.left >= minX - 8 && r.right <= maxX + 8 && r.top >= minY - 8 && r.bottom <= maxY + 8;
    };
    pull.style.right = "0px";
    const long = parseFloat(wrap.style.width) || 0;
    for (let back = 0; back < long && !seen(); back += 8) pull.style.right = `${back + 8}px`;
  }

  // 3. Resize handle: default is bottom-right corner
  if (resHandle) {
    const r = resHandle.getBoundingClientRect();
    if (r.right > maxX) {
      const shift = (r.right - maxX) / scale;
      resHandle.style.transform = `translate(calc(50% - ${shift}px), 50%)`;
    } else if (r.left < minX) {
      const shift = (minX - r.left) / scale;
      resHandle.style.transform = `translate(calc(50% + ${shift}px), 50%)`;
    }
  }
}

/* Moving is switched on only while something is selected, so a drag that
   starts on an unselected sticker never steals the scroll. */
function setDragEnabled(el, on) {
  if (!el || !window.interact) return;
  try {
    interact(el).draggable(Boolean(on));
  } catch {
    /* the element has no interact binding yet */
  }
}

function clearStickerSelection(canvas) {
  flushPendingOpacity(canvas);
  canvas.querySelectorAll(".dl-sticker-wrap.dl-selected").forEach((el) => {
    el.classList.remove("dl-selected");
    setDragEnabled(el, false);
    resetHandlePositions(el);
  });
  updateOpacityPanel(null);
}

function selectSticker(canvas, wrap) {
  if (wrap !== currentSelectedSticker) {
    flushPendingOpacity(canvas);
  }
  clearStickerSelection(canvas);
  wrap.classList.add("dl-selected");
  setDragEnabled(wrap, true);
  const voiceTag = document.getElementById("voice-preview");
  if (voiceTag) {
    voiceTag.classList.remove("dl-selected");
    setDragEnabled(voiceTag, false);
  }

  // bring selected item forward across stickers, photos, and active voice tag
  const others = [...canvas.querySelectorAll(".dl-sticker-wrap, #voice-preview:not(.hidden)")].filter(el => el !== wrap);
  const maxOtherZ = others.length ? Math.max(...others.map(el => parseInt(el.style.zIndex, 10) || 20)) : 19;
  const currentZ = parseInt(wrap.style.zIndex, 10) || 20;

  if (currentZ <= maxOtherZ || currentZ < 20) {
    const newZ = Math.max(20, maxOtherZ) + 1;
    wrap.style.zIndex = String(newZ);
    saveStickers(canvas);
  }
  updateOpacityPanel(wrap);
  updateHandlePositions(wrap, canvas);
}

function setPosition(wrap, x, y) {
  wrap.style.left = `${x}px`;
  wrap.style.top = `${y}px`;
  wrap.dataset.x = String(x);
  wrap.dataset.y = String(y);
}

/* ---------- move + resize (interact.js) ---------- */

function enableStickerInteract(canvas, wrapperEl) {
  interact(wrapperEl)
    .draggable({
      enabled: false, // switched on by selectSticker when the sticker is tapped
      ignoreFrom: ".dl-handle:not(.dl-delete-btn)", // a finger that moves always moves the sticker
      listeners: {
        start() {
          selectSticker(canvas, wrapperEl);
        },
        move(event) {
          const scale = getScale(canvas);
          const w = parseFloat(wrapperEl.style.width) || 0;
          const h = parseFloat(wrapperEl.style.height) || 0;
          const next = clampPosition(
            (parseFloat(wrapperEl.dataset.x) || 0) + event.dx / scale,
            (parseFloat(wrapperEl.dataset.y) || 0) + event.dy / scale,
            w,
            h,
            canvas
          );
          setPosition(wrapperEl, next.x, next.y);
        },
        end() {
          updateDocHeight();
          saveStickers(canvas);
          updateHandlePositions(wrapperEl, canvas);
        },
      },
    })
    .resizable({
      edges: {
        right: ".dl-resize-handle",
        bottom: ".dl-resize-handle",
      },
      allowFrom: ".dl-resize-handle",
      listeners: {
        move(event) {
          const scale = getScale(canvas);
          const w = parseFloat(wrapperEl.style.width) || parseFloat(wrapperEl.offsetWidth) || 24;
          const h = parseFloat(wrapperEl.style.height) || parseFloat(wrapperEl.offsetHeight) || w;
          const ratio = w > 0 ? h / w : 1;

          const curRot = parseRotation(wrapperEl);
          const rad = curRot * (Math.PI / 180);
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);

          // Pointer movement projected into the sticker's local rotated space:
          const pointerDx = typeof event.dx === "number" ? event.dx : (event.delta?.x || 0);
          const pointerDy = typeof event.dy === "number" ? event.dy : (event.delta?.y || 0);

          const deltaX_letter = pointerDx / scale;
          const deltaY_letter = pointerDy / scale;

          const localDx = deltaX_letter * cos + deltaY_letter * sin;
          const localDy = -deltaX_letter * sin + deltaY_letter * cos;

          // Outward movement grows, inward movement shrinks:
          const grow = Math.abs(localDx) >= Math.abs(localDy / ratio)
            ? localDx
            : localDy / ratio;

          // Reversing direction after hitting a size limit responds immediately:
          const newW = Math.min(Math.max(w + grow, 24), LETTER_W * 1.2);
          const newH = newW * ratio;

          // Visual top-left anchor point before resize:
          const curX = parseFloat(wrapperEl.dataset.x) || parseFloat(wrapperEl.style.left) || 0;
          const curY = parseFloat(wrapperEl.dataset.y) || parseFloat(wrapperEl.style.top) || 0;

          const curCx = curX + w / 2;
          const curCy = curY + h / 2;

          const anchorX = curCx - (w / 2) * cos + (h / 2) * sin;
          const anchorY = curCy - (w / 2) * sin - (h / 2) * cos;

          // Compute new center and position anchored to the same visual top-left:
          const newCx = anchorX + (newW / 2) * cos - (newH / 2) * sin;
          const newCy = anchorY + (newW / 2) * sin + (newH / 2) * cos;

          const nextX = newCx - newW / 2;
          const nextY = newCy - newH / 2;

          const p = clampPosition(nextX, nextY, newW, newH, canvas);

          setPosition(wrapperEl, p.x, p.y);
          wrapperEl.style.width = `${newW}px`;
          wrapperEl.style.height = `${newH}px`;
        },
        end() {
          updateDocHeight();
          saveStickers(canvas);
          updateHandlePositions(wrapperEl, canvas);
        },
      },
    });
}

/* ---------- pulling a strip (washi, ribbon, lace) ---------- */

const PULL = { length: [30, 600], width: [10, 140] }; // letter pixels; letter-store.js allows 10 to 600

/* A new length or width. The other end, or the top edge, stays where it is. */
function pullStrip(canvas, wrap, side, by) {
  const w = parseFloat(wrap.style.width);
  const h = parseFloat(wrap.style.height);
  const [least, most] = PULL[side];
  const size = Math.min(most, Math.max(least, (side === "length" ? w : h) + by));
  const newW = side === "length" ? size : w;
  const newH = side === "length" ? h : size;
  const rad = parseRotation(wrap) * (Math.PI / 180);
  const dw = (newW - w) / 2;
  const dh = (newH - h) / 2;
  // the middle moves half as far, in the direction the strip lies
  const cx = Number(wrap.dataset.x) + w / 2 + dw * Math.cos(rad) - dh * Math.sin(rad);
  const cy = Number(wrap.dataset.y) + h / 2 + dw * Math.sin(rad) + dh * Math.cos(rad);
  setPosition(wrap, cx - newW / 2, cy - newH / 2);
  wrap.style.width = `${newW}px`;
  wrap.style.height = `${newH}px`;
  const img = wrap.querySelector("img.dl-placed-sticker");
  window.DigiTape?.dress(img, img.dataset.stickerFile, newW, newH);
}

function finishPull(canvas, wrap) {
  const p = clampPosition(Number(wrap.dataset.x), Number(wrap.dataset.y), parseFloat(wrap.style.width), parseFloat(wrap.style.height), canvas);
  setPosition(wrap, p.x, p.y);
  updateDocHeight();
  saveStickers(canvas);
  updateHandlePositions(wrap, canvas);
}

function addPullHandle(canvas, wrap, frame, side) {
  const handle = document.createElement("div");
  handle.className = `dl-handle dl-pull-handle is-${side}`;
  handle.title = side === "length" ? "Pull it longer or shorter" : "Make it wider or thinner";
  handle.textContent = side === "length" ? "↔" : "↕";
  handle.setAttribute("role", "slider");
  handle.setAttribute("aria-label", side === "length" ? "Length" : "Width");
  handle.setAttribute("aria-valuemin", PULL[side][0]);
  handle.setAttribute("aria-valuemax", PULL[side][1]);
  const tell = () => handle.setAttribute("aria-valuenow", Math.round(parseFloat(side === "length" ? wrap.style.width : wrap.style.height)));
  tell();
  handle.tabIndex = 0;
  frame.appendChild(handle);

  let from = null; // where the finger was, and the size then
  handle.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    e.preventDefault();
    selectSticker(canvas, wrap);
    from = { x: e.clientX, y: e.clientY, size: parseFloat(side === "length" ? wrap.style.width : wrap.style.height) };
    try { handle.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
  });
  handle.addEventListener("pointermove", (e) => {
    if (!from) return;
    const scale = getScale(canvas);
    const rad = parseRotation(wrap) * (Math.PI / 180);
    const dx = (e.clientX - from.x) / scale;
    const dy = (e.clientY - from.y) / scale;
    const far = side === "length" ? dx * Math.cos(rad) + dy * Math.sin(rad) : dy * Math.cos(rad) - dx * Math.sin(rad);
    const now = parseFloat(side === "length" ? wrap.style.width : wrap.style.height);
    pullStrip(canvas, wrap, side, from.size + far - now);
  });
  const stop = () => {
    if (!from) return;
    from = null;
    finishPull(canvas, wrap);
    tell();
  };
  ["pointerup", "pointercancel", "lostpointercapture"].forEach((name) => handle.addEventListener(name, stop));
  handle.addEventListener("click", (e) => e.stopPropagation());
  handle.addEventListener("keydown", (e) => {
    const way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!way) return;
    e.preventDefault();
    pullStrip(canvas, wrap, side, way * (side === "length" ? 10 : 2) * (e.shiftKey ? 4 : 1));
    finishPull(canvas, wrap);
    tell();
  });
}

/* ---------- rotate ---------- */

function enableStickerRotate(canvas, wrapperEl, handleEl) {
  let rotating = false;
  let centerX = 0;
  let centerY = 0;
  let startAngle = 0;
  let startRotation = 0;

  handleEl.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    e.preventDefault();
    selectSticker(canvas, wrapperEl);
    const rect = wrapperEl.getBoundingClientRect();
    centerX = rect.left + rect.width / 2;
    centerY = rect.top + rect.height / 2;
    startAngle = Math.atan2(e.clientY - centerY, e.clientX - centerX) * (180 / Math.PI);
    startRotation = parseRotation(wrapperEl);
    rotating = true;
    try {
      handleEl.setPointerCapture(e.pointerId);
    } catch (_) {}
  });

  handleEl.addEventListener("pointermove", (e) => {
    if (!rotating) return;
    const currentAngle = Math.atan2(e.clientY - centerY, e.clientX - centerX) * (180 / Math.PI);
    let delta = currentAngle - startAngle;
    let angle = startRotation + delta;
    // snap gently to straight when close to 0 degrees
    if (Math.abs(((angle + 540) % 360) - 180) < 4) angle = 0;
    wrapperEl.dataset.rotation = String(angle);
    wrapperEl.style.transform = `rotate(${angle}deg)`;
  });

  function stop(e) {
    if (!rotating) return;
    rotating = false;
    if (e && e.pointerId != null) {
      try {
        if (handleEl.hasPointerCapture(e.pointerId)) {
          handleEl.releasePointerCapture(e.pointerId);
        }
      } catch (_) {}
    }
    saveStickers(canvas);
    updateDocHeight();
    updateHandlePositions(wrapperEl, canvas);
  }
  handleEl.addEventListener("pointerup", stop);
  handleEl.addEventListener("pointercancel", stop);
  handleEl.addEventListener("lostpointercapture", stop);
}

/* ---------- placing ---------- */

const MAX_STICKERS = 30; // the same limit as letter-store.js and firestore.rules

function newStickerSize(sticker) {
  // lace and ribbon are long and thin: at the usual width they would vanish
  const long = sticker.w > sticker.h * 2.4;
  const w = Math.min(sticker.w || 90, long ? 210 : 90);
  return { w, h: (w * (sticker.h || w)) / (sticker.w || w) };
}

/* Where a tapped sticker lands (its middle, in letter pixels): on empty paper between
   `from` and `to`, clear of the writing and of what is already there. With no empty
   paper left, where it covers least. `n` makes a few in a row spread out. */
function freeSpot(canvas, w, h, from, to, n) {
  const taken = [];
  const add = (r, weight, pad) => {
    if (!r.width || !r.height) return;
    const a = toLetterPoint(canvas, r.left, r.top);
    const b = toLetterPoint(canvas, r.right, r.bottom);
    taken.push({ l: a.x - pad, t: a.y - pad, r: b.x + pad, b: b.y + pad, weight });
  };
  const editor = canvas.querySelector("#letter-editor");
  if (editor?.value?.trim()) {
    const range = document.createRange();
    range.selectNodeContents(editor);
    const words = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    while (words.nextNode()) {
      if (!words.currentNode.data.trim()) continue;
      range.selectNodeContents(words.currentNode);
      [...range.getClientRects()].forEach((r) => add(r, 3, 2)); // the words matter most
    }
  }
  canvas.querySelectorAll(".dl-sticker-wrap, #voice-preview:not(.hidden)").forEach((el) => add(el.getBoundingClientRect(), 1, 4));

  const wishX = LETTER_W / 2 + [90, -60, 150, 20, -130][n % 5];
  const wishY = (from + to) / 2 + [0, 60, -60][n % 3];
  const edge = 30;
  const lowest = Math.max(from + h / 2 + 8, to - h / 2 - 8);
  let best = { x: wishX, y: wishY, cost: Infinity };
  for (let y = from + h / 2 + 8; y <= lowest; y += 12) {
    for (let x = edge + w / 2; x <= LETTER_W - edge - w / 2; x += 14) {
      let cost = Math.hypot(x - wishX, y - wishY) / 1000; // near the usual place, if it can be
      for (const k of taken) {
        const over = Math.max(0, Math.min(k.r, x + w / 2) - Math.max(k.l, x - w / 2)) * Math.max(0, Math.min(k.b, y + h / 2) - Math.max(k.t, y - h / 2));
        cost += (over / (w * h)) * 100 * k.weight;
      }
      if (cost < best.cost) best = { x, y, cost };
    }
  }
  return best;
}

function placeStickerOnCanvas(canvas, sticker, letterX, letterY) {
  if (canvas.querySelectorAll(".dl-sticker-wrap:not([data-photo-id])").length >= MAX_STICKERS) {
    document.dispatchEvent(new CustomEvent("media-error", { detail: "That’s 30 stickers, the most one letter can hold. Take one off to add another." }));
    return;
  }
  const { w: displayW, h: displayH } = newStickerSize(sticker);
  const pos = clampPosition(letterX - displayW / 2, letterY - displayH / 2, displayW, displayH, canvas);
  const surface = canvas.querySelector("#letter-surface") || canvas;
  const top = Math.max(20, ...[...surface.querySelectorAll(".dl-sticker-wrap, #voice-preview:not(.hidden)")].map((el) => parseInt(el.style.zIndex, 10) || 20));
  const wrap = createPlacedSticker(
    canvas,
    sticker,
    // washi is thin paper: the writing under it shows through
    { x: pos.x, y: pos.y, width: displayW, height: displayH, rotation: 0, zIndex: top + 1, ...(window.DigiTape?.isPaper(sticker.file) ? { opacity: 0.8 } : {}) },
    true
  );
  selectSticker(canvas, wrap);
  updateDocHeight();
}

function createPlacedSticker(canvas, sticker, layout, persist) {
  const wrap = document.createElement("div");
  wrap.className = "dl-sticker-wrap";
  if (sticker.photoId) wrap.dataset.photoId = sticker.photoId;
  wrap.style.position = "absolute";
  const targetW = layout.width;
  const targetH = layout.height;
  wrap.style.width = `${targetW}px`;
  wrap.style.height = `${targetH}px`;
  const initialZ = (Number.isFinite(layout.zIndex) && layout.zIndex >= 20) ? Math.round(layout.zIndex) : 20;
  wrap.style.zIndex = String(initialZ);
  wrap.style.pointerEvents = "auto";
  const pos = clampPosition(layout.x, layout.y, targetW, targetH, canvas, { isRestore: !persist });
  setPosition(wrap, pos.x, pos.y);
  wrap.dataset.rotation = String(layout.rotation || 0);
  if (layout.rotation) {
    wrap.style.transform = `rotate(${layout.rotation}deg)`;
  }
  const opacity = isValidOpacity(layout.opacity)
    ? Math.round(layout.opacity * 100) / 100
    : 1;
  wrap.dataset.opacity = String(opacity);

  const img = document.createElement("img");
  img.src = assetUrl(sticker.file);
  img.alt = sticker.name || "";
  img.draggable = false;
  img.dataset.stickerFile = sticker.file;
  img.dataset.stickerName = sticker.name || "";
  img.dataset.stickerCategory = sticker.category || "";
  img.className = "dl-placed-sticker";
  img.style.width = "100%";
  img.style.height = "100%";
  img.style.pointerEvents = "none";
  if (opacity < 1) {
    img.style.opacity = String(opacity);
  }
  window.DigiTape?.dress(img, sticker.file, targetW, targetH);
  wrap.appendChild(img);
  if (sticker.photoId) {
    img.classList.add('dl-photo-image');
    const frame = document.createElement('img');
    frame.src = assetUrl('assets/ui/frame-polaroid.webp'); frame.alt = ''; frame.className = 'dl-photo-frame';
    frame.draggable = false; wrap.appendChild(frame);
    window.DigiFrames?.apply(wrap, sticker.frame);
  }

  const thing = sticker.photoId ? "photo" : "sticker";
  const controlFrame = document.createElement("div");
  controlFrame.className = "dl-control-frame";

  const rotateStem = document.createElement("div");
  rotateStem.className = "dl-rotate-stem";
  controlFrame.appendChild(rotateStem);

  const resizeHandle = document.createElement("div");
  resizeHandle.className = "dl-handle dl-resize-handle";
  resizeHandle.title = "Resize";
  resizeHandle.setAttribute('role','slider'); resizeHandle.tabIndex=0; resizeHandle.setAttribute('aria-label',`Resize ${thing}`);
  if (window.DigiTape?.is(sticker.file)) {
    addPullHandle(canvas, wrap, controlFrame, "length");
    addPullHandle(canvas, wrap, controlFrame, "width");
  } else {
    controlFrame.appendChild(resizeHandle);
  }

  const rotateHandle = document.createElement("div");
  rotateHandle.className = "dl-handle dl-rotate-handle";
  rotateHandle.title = "Rotate";
  rotateHandle.setAttribute('role','slider'); rotateHandle.tabIndex=0; rotateHandle.setAttribute('aria-label',`Turn ${thing}`);
  rotateHandle.textContent = "↻";
  controlFrame.appendChild(rotateHandle);

  const deleteBtn = document.createElement("div");
  deleteBtn.className = "dl-handle dl-delete-btn";
  deleteBtn.title = `Remove ${thing}`;
  deleteBtn.setAttribute("role", "button");
  deleteBtn.textContent = "×";
  deleteBtn.tabIndex=0; deleteBtn.setAttribute('aria-label',`Remove ${thing}`);
  controlFrame.appendChild(deleteBtn);

  wrap.appendChild(controlFrame);

  wrap.addEventListener("click", (e) => {
    e.stopPropagation();
    selectSticker(canvas, wrap);
  });

  /* Android moves a finger to the nearest button, so on a small sticker the × also gets
     touches meant for the middle. Only a tap that stays on the × (or just beside it) removes. */
  let down = null;
  deleteBtn.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY }; });
  deleteBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (e.detail && down) { // 0 = keyboard or screen reader
      const r = deleteBtn.getBoundingClientRect();
      const beside = Math.max(r.left - down.x, down.x - r.right, r.top - down.y, down.y - r.bottom);
      const inside = deleteBtn.dataset.inside || Math.min(wrap.offsetWidth, wrap.offsetHeight) < 90;
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8 || beside > (inside ? 4 : 12)) return;
    }
    if (wrap === pendingOpacityWrap) pendingOpacityWrap = null;
    const wasSelected = wrap === currentSelectedSticker || wrap.classList.contains("dl-selected");
    wrap.remove();
    updateDocHeight();
    saveStickers(canvas);
    if (wasSelected) updateOpacityPanel(null);
  });

  // stickers and photos can both be moved, sized, turned and removed by keyboard
  {
    wrap.tabIndex = 0; wrap.setAttribute('role','group');
    wrap.setAttribute('aria-label', `${sticker.photoId ? 'Photo' : `Sticker, ${(sticker.name || '').replace(/-/g, ' ')}`}: arrow keys move it, Delete removes it, Tab for size and turning`);
    wrap.addEventListener('focus', () => selectSticker(canvas, wrap));
    wrap.addEventListener('keydown', e => {
      if (e.target !== wrap) return;
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteBtn.click(); document.getElementById('letter-editor')?.focus({ preventScroll: true }); return; }
      if (!e.key.startsWith('Arrow')) return;
      e.preventDefault();
      const step=e.shiftKey?10:2;
      const p=clampPosition(Number(wrap.dataset.x)+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0),Number(wrap.dataset.y)+(e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0),parseFloat(wrap.style.width),parseFloat(wrap.style.height),canvas);
      setPosition(wrap,p.x,p.y); updateDocHeight(); saveStickers(canvas);
      updateHandlePositions(wrap, canvas);
    });
    deleteBtn.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();deleteBtn.click();}});
    resizeHandle.addEventListener('keydown',e=>{
      if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
      e.preventDefault(); const w=parseFloat(wrap.style.width),h=parseFloat(wrap.style.height);
      const nw=Math.max(24,Math.min(600,w+(['ArrowRight','ArrowUp'].includes(e.key)?5:-5)));
      const nh = nw*h/w;
      const curX = parseFloat(wrap.dataset.x) || 0;
      const curY = parseFloat(wrap.dataset.y) || 0;
      const p = clampPosition(curX, curY, nw, nh, canvas);
      setPosition(wrap, p.x, p.y);
      wrap.style.width=nw+'px';wrap.style.height=nh+'px';updateDocHeight();saveStickers(canvas);
      updateHandlePositions(wrap, canvas);
    });
    rotateHandle.addEventListener('keydown',e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();
      const a=parseRotation(wrap)+(e.key==='ArrowRight'?5:-5);
      wrap.dataset.rotation=String(a);wrap.style.transform=`rotate(${a}deg)`;updateDocHeight();saveStickers(canvas);
      updateHandlePositions(wrap, canvas);
    });
  }
  enableStickerInteract(canvas, wrap);
  enableStickerRotate(canvas, wrap, rotateHandle);

  const surface = canvas.querySelector("#letter-surface") || canvas;
  surface.appendChild(wrap);

  if (persist) {
    saveStickers(canvas);
  }
  return wrap;
}

/* ---------- start ---------- */

document.addEventListener("DOMContentLoaded", () => {
  const canvas = document.getElementById("letter-canvas");
  if (!canvas) return; // not the write page

  injectStyles();
  fitCanvas(canvas);
  if (window.ResizeObserver && canvas.parentElement) {
    new ResizeObserver(() => {
      fitCanvas(canvas);
      if (currentSelectedSticker) updateHandlePositions(currentSelectedSticker, canvas);
    }).observe(canvas.parentElement);
  } else {
    window.addEventListener("resize", () => {
      fitCanvas(canvas);
      if (currentSelectedSticker) updateHandlePositions(currentSelectedSticker, canvas);
    });
  }

  // Desktop: drag a thumbnail with the mouse and drop it on the letter
  canvas.addEventListener("dragover", (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  });

  canvas.addEventListener("drop", (e) => {
    e.preventDefault();
    const raw = e.dataTransfer.getData("application/json");
    if (!raw) return;
    let sticker;
    try {
      sticker = JSON.parse(raw);
    } catch {
      return;
    }
    const p = toLetterPoint(canvas, e.clientX, e.clientY);
    placeStickerOnCanvas(canvas, sticker, p.x, p.y);
  });

  // Touch: drag a thumbnail with a finger and let go over the letter
  document.addEventListener("sticker-place", (e) => {
    const sticker = e.detail?.sticker;
    if (!sticker) return;
    const p = toLetterPoint(canvas, e.detail.clientX, e.detail.clientY);
    placeStickerOnCanvas(canvas, sticker, p.x, p.y);
  });

  // Tap a thumbnail: the sticker lands on the letter
  document.addEventListener("sticker-selected", (e) => {
    if (!e.detail) return;
    // the middle of the part that can be seen, not hidden under the bar or the open stamp box on phones
    const sheet = canvas.getBoundingClientRect();
    const dock = document.querySelector(".dock");
    const floor = dock && getComputedStyle(dock).position === "fixed" ? Math.min(dock.getBoundingClientRect().top - 50, document.getElementById("sticker-drawer")?.getBoundingClientRect().top ?? Infinity) : window.innerHeight;
    const top = Math.max(sheet.top, 0);
    const bottom = Math.min(sheet.bottom, floor);
    const seen = bottom - top > 80 ? [top, bottom] : [sheet.top, sheet.bottom];
    const n = canvas.querySelectorAll(".dl-sticker-wrap").length;
    const { w, h } = newStickerSize(e.detail);
    const spot = freeSpot(canvas, w, h, toLetterPoint(canvas, 0, seen[0]).y, toLetterPoint(canvas, 0, seen[1]).y, n);
    placeStickerOnCanvas(canvas, e.detail, spot.x, spot.y);
  });

  // Tap anywhere else on the letter: deselect
  canvas.addEventListener("click", (e) => {
    if (e.target.closest(".dl-sticker-wrap")) return;
    clearStickerSelection(canvas);
  });

  setupFramePanel(canvas);

  const panel = document.getElementById("sticker-opacity-panel");
  const slider = document.getElementById("sticker-opacity-slider");
  const val = document.getElementById("sticker-opacity-val");
  const resetBtn = document.getElementById("sticker-opacity-reset");

  if (panel) {
    ["pointerdown", "mousedown", "touchstart", "click"].forEach((evt) => {
      panel.addEventListener(evt, (e) => e.stopPropagation());
    });
  }

  if (slider) {
    slider.addEventListener("input", (e) => {
      if (!currentSelectedSticker) return;
      const percent = parseInt(e.target.value, 10);
      const opacity = Math.max(0.20, Math.min(1, percent / 100));
      if (val) val.textContent = `${percent}%`;
      setStickerOpacity(currentSelectedSticker, opacity);
      pendingOpacityWrap = currentSelectedSticker;
    });

    slider.addEventListener("change", () => {
      flushPendingOpacity(canvas);
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!currentSelectedSticker) return;
      pendingOpacityWrap = null;
      if (slider) slider.value = "100";
      if (val) val.textContent = "100%";
      setStickerOpacity(currentSelectedSticker, 1);
      saveStickers(canvas);
    });
  }

  const voiceTag = document.getElementById("voice-preview");
  if (voiceTag) {
    voiceTag.addEventListener("click", () => updateOpacityPanel(null));
    voiceTag.addEventListener("pointerdown", () => updateOpacityPanel(null));
  }

  window.addEventListener("beforeunload", () => flushPendingOpacity(canvas));
  window.addEventListener("pagehide", () => flushPendingOpacity(canvas));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushPendingOpacity(canvas);
  });

  canvas.addEventListener("scroll", () => {
    updateScrollCue(canvas);
    if (currentSelectedSticker) updateHandlePositions(currentSelectedSticker, canvas);
  });

  restoreStickers(canvas);
  updateDocHeight();
  watchPaper(document.getElementById("letter-surface"));
});

/* While typing: one measurement per picture on the screen at most, and only when
   the text has outgrown the paper. A full measurement follows after a pause, or
   at once when words are taken away. */
let typedFrame = 0;
let typedTimer = 0;
let typedLength = 0;
function typed() {
  clearTimeout(typedTimer);
  typedTimer = setTimeout(updateDocHeight, 500);
  if (typedFrame) return;
  typedFrame = requestAnimationFrame(() => {
    typedFrame = 0;
    const editor = document.getElementById("letter-editor");
    if (!editor) return;
    const shorter = editor.value.length < typedLength;
    typedLength = editor.value.length;
    if (shorter || editor.scrollHeight > editor.clientHeight + 1) updateDocHeight();
  });
}

/* The writing makes room for what lies on the paper (DigiHand.flow), also while it moves. */
function flowWriting() {
  const surface = document.getElementById("letter-surface");
  const editor = document.getElementById("letter-editor");
  if (!surface || !editor) return false;
  const things = [...surface.querySelectorAll(".dl-sticker-wrap, #voice-preview:not(.hidden)")].map((el) => ({
    x: parseFloat(el.dataset.x) || parseFloat(el.style.left) || 0,
    y: parseFloat(el.dataset.y) || parseFloat(el.style.top) || 0,
    w: parseFloat(el.style.width) || el.offsetWidth,
    h: parseFloat(el.style.height) || el.offsetHeight,
    turn: parseRotation(el),
    file: el.dataset.photoId ? "" : el.querySelector("img.dl-placed-sticker")?.dataset.stickerFile || "",
  }));
  return DigiHand.flow(editor, things);
}

function watchPaper(surface) {
  let frame = 0;
  new MutationObserver((changes) => {
    if (frame || !changes.some((c) => c.target === surface || c.target.matches?.(".dl-sticker-wrap, #voice-preview"))) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (flowWriting()) updateDocHeight();
    });
  }).observe(surface, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class"] });
}

function updateDocHeight() {
  const canvas = document.getElementById("letter-canvas");
  const surface = document.getElementById("letter-surface");
  const editor = document.getElementById("letter-editor");
  if (!surface) return;
  flowWriting();

  let textBottom = 0;
  if (editor) {
    editor.style.height = "auto";
    const sh = editor.scrollHeight;
    editor.style.height = `${Math.max(520, sh)}px`;
    textBottom = sh + DigiHand.roomBelow(localStorage.getItem("selectedTemplate"));
  }

  let decoBottom = 0;
  const calcRot = (window.DigiLetter && window.DigiLetter.calculateRotatedBottom) || ((x, y, w, h, rot) => {
    if (!rot) return y + h;
    const rad = (rot * Math.PI) / 180;
    return (y + h / 2) + (w * Math.abs(Math.sin(rad)) + h * Math.abs(Math.cos(rad))) / 2;
  });

  const wraps = surface.querySelectorAll(".dl-sticker-wrap");
  wraps.forEach((wrap) => {
    const x = parseFloat(wrap.dataset.x) || parseFloat(wrap.style.left) || 0;
    const y = parseFloat(wrap.dataset.y) || parseFloat(wrap.style.top) || 0;
    const w = parseFloat(wrap.style.width) || wrap.offsetWidth || 90;
    const h = parseFloat(wrap.style.height) || wrap.offsetHeight || 90;
    const rot = parseRotation(wrap);
    const bottom = calcRot(x, y, w, h, rot) + 50;
    if (bottom > decoBottom) decoBottom = bottom;
  });

  const voice = document.getElementById("voice-preview");
  if (voice && !voice.classList.contains("hidden")) {
    const x = parseFloat(voice.dataset.x) || parseFloat(voice.style.left) || 0;
    const y = parseFloat(voice.dataset.y) || parseFloat(voice.style.top) || 0;
    const w = parseFloat(voice.style.width) || voice.offsetWidth || 220;
    const h = parseFloat(voice.style.height) || voice.offsetHeight || 98;
    const rot = parseRotation(voice);
    const bottom = calcRot(x, y, w, h, rot) + 50;
    if (bottom > decoBottom) decoBottom = bottom;
  }

  const targetHeight = Math.max(VIEW_H, textBottom, decoBottom);
  surface.style.minHeight = `${targetHeight}px`;
  surface.style.height = `${targetHeight}px`;

  updateScrollCue(canvas);
}

function updateScrollCue(canvas) {
  const c = canvas || document.getElementById("letter-canvas");
  const cue = document.getElementById("letter-scroll-cue");
  if (!c || !cue) return;
  const hasScroll = c.scrollHeight > c.clientHeight + 10;
  const atBottom = (c.scrollTop + c.clientHeight >= c.scrollHeight - 20);
  cue.classList.toggle("hidden", !hasScroll || atBottom);
}

window.DigiCanvas = {
  getDocHeight,
  setDragEnabled,
  updateDocHeight,
  typed,
  updateScrollCue,
  clampPosition,
  updateHandlePositions,
  updateOpacityPanel,
  toLetterPoint,
  getScale,
  MAX_DECORATION_Y_SHARED_SCROLL,
  MAX_DECORATION_Y_LEGACY,
};
