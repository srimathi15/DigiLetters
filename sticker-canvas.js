/**
 * DigiLetters — Letter canvas + placed stickers
 *
 * The letter is always 500 x 600 "letter pixels" inside #letter-canvas.
 * On narrow screens the whole canvas is scaled down with a CSS transform,
 * so a sticker saved at x=400 is in the same spot on every screen
 * (and later, on the recipient's screen too).
 *
 * Because of the scaling, every pointer movement (screen pixels) is
 * divided by the current scale to get letter pixels.
 *
 * Depends on:
 *   - #letter-frame  (sizes itself to the screen, keeps a 5:6 shape)
 *   - #letter-canvas (inside the frame, fixed 500 x 600)
 *   - interact.js
 *   - sticker-picker.js dispatching "sticker-place" / "sticker-selected"
 */

const CANVAS_STYLE_ID = "sticker-canvas-styles";
const STICKERS_KEY = "letterStickers";
const LETTER_W = 500;
const LETTER_H = 600;

function injectStyles() {
  if (document.getElementById(CANVAS_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = CANVAS_STYLE_ID;
  // --inv is 1 / scale, so handles stay the same size on screen
  // no matter how small the letter is drawn.
  style.textContent = `
    .dl-sticker-wrap { touch-action: none; cursor: grab; }
    .dl-sticker-wrap:active { cursor: grabbing; }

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
      outline: calc(2px * var(--inv, 1)) dashed #7A1F2B;
      outline-offset: calc(3px * var(--inv, 1));
      border-radius: calc(3px * var(--inv, 1));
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
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 1px 3px rgba(0,0,0,.4);
      touch-action: none;
      font-family: 'Special Elite', monospace;
      font-size: calc(14px * var(--inv, 1));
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
      border-radius: 50%;
      pointer-events: auto;
      box-sizing: border-box;
    }
    .dl-resize-handle {
      right: 0;
      bottom: 0;
      transform: translate(50%, 50%);
      background: #6B4423;
      border: calc(2px * var(--inv, 1)) solid #FDF6E8;
      cursor: nwse-resize;
    }
    .dl-rotate-handle {
      top: calc(-46px * var(--inv, 1));
      left: 50%;
      transform: translate(-50%, -50%);
      background: #FDF6E8;
      border: calc(2px * var(--inv, 1)) solid #6B4423;
      color: #6B4423;
      cursor: grab;
    }
    .dl-rotate-stem {
      position: absolute;
      left: 50%;
      top: calc(-46px * var(--inv, 1));
      height: calc(46px * var(--inv, 1));
      width: calc(1.5px * var(--inv, 1));
      background: #7A1F2B;
      transform: translateX(-50%);
      pointer-events: none;
    }
    .dl-delete-btn {
      top: 0;
      left: 0;
      transform: translate(-50%, -50%);
      background: #7A1F2B;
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
  const scale = Math.min(1, frame.clientWidth / LETTER_W) || 1;
  canvas.dataset.scale = String(scale);
  canvas.style.transform = `scale(${scale})`;
  canvas.style.setProperty("--inv", String(1 / scale));
}

/* screen point -> letter point */
function toLetterPoint(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scale = getScale(canvas);
  return { x: (clientX - rect.left) / scale, y: (clientY - rect.top) / scale };
}

/* keep at least a quarter of the sticker on the paper */
function clampPosition(x, y, w, h) {
  return {
    x: Math.min(Math.max(x, -w * 0.75), LETTER_W - w * 0.25),
    y: Math.min(Math.max(y, -h * 0.75), LETTER_H - h * 0.25),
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
  const stickers = [...canvas.querySelectorAll(".dl-sticker-wrap:not([data-photo-id])")].map(stickerStateFromWrap);
  const photos = [...canvas.querySelectorAll(".dl-sticker-wrap[data-photo-id]")];
  if (window.DigiMedia && (photos.length || canvas.dataset.photosRestored === "true")) {
    const layouts = photos.map(w => ({ id: w.dataset.photoId, ...stickerStateFromWrap(w) }));
    DigiMedia.edit(s => {
      s.photos = s.photos.filter(p => layouts.some(l => l.id === p.id)).map(p => {
        const l = layouts.find(l => l.id === p.id);
        return { ...p, x: l.x, y: l.y, width: l.width, height: l.height, rotation: l.rotation, zIndex: l.zIndex };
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

  entries.forEach((entry, i) => {
    if (!entry?.file) return;
    const z = (Number.isFinite(entry.zIndex) && entry.zIndex >= 20) ? Math.round(entry.zIndex) : (20 + i);
    const opacity = isValidOpacity(entry.opacity)
      ? Math.round(entry.opacity * 100) / 100
      : 1;
    createPlacedSticker(
      canvas,
      { file: entry.file, name: entry.name, category: entry.category },
      {
        x: entry.x,
        y: entry.y,
        width: entry.width,
        height: entry.height,
        rotation: entry.rotation || 0,
        zIndex: z,
        opacity: opacity,
      },
      false
    );
  });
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
  const mediaRow = document.getElementById("media-tools-row");
  if (!panel) return;
  const isRecording = !document.getElementById("voice-stop")?.classList.contains("hidden");
  // Ordinary stickers and washi only; exclude photos (dataset.photoId), active voice recording, and null/unselected
  if (!wrap || wrap.dataset.photoId || isRecording) {
    currentSelectedSticker = null;
    panel.classList.add("hidden");
    panel.classList.remove("flex");
    mediaRow?.classList.remove("invisible", "pointer-events-none");
    return;
  }
  currentSelectedSticker = wrap;
  panel.classList.remove("hidden");
  panel.classList.add("flex");
  mediaRow?.classList.add("invisible", "pointer-events-none");
  const opacity = parseOpacity(wrap);
  const percent = Math.round(opacity * 100);
  const slider = document.getElementById("sticker-opacity-slider");
  const val = document.getElementById("sticker-opacity-val");
  if (slider) slider.value = String(percent);
  if (val) val.textContent = `${percent}%`;
}

function clearStickerSelection(canvas) {
  flushPendingOpacity(canvas);
  canvas.querySelectorAll(".dl-sticker-wrap.dl-selected").forEach((el) => {
    el.classList.remove("dl-selected");
  });
  updateOpacityPanel(null);
}

function selectSticker(canvas, wrap) {
  if (wrap !== currentSelectedSticker) {
    flushPendingOpacity(canvas);
  }
  clearStickerSelection(canvas);
  wrap.classList.add("dl-selected");
  const voiceTag = document.getElementById("voice-preview");
  if (voiceTag) voiceTag.classList.remove("dl-selected");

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
      ignoreFrom: ".dl-handle",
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
            h
          );
          setPosition(wrapperEl, next.x, next.y);
        },
        end() {
          saveStickers(canvas);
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

          const p = clampPosition(nextX, nextY, newW, newH);

          setPosition(wrapperEl, p.x, p.y);
          wrapperEl.style.width = `${newW}px`;
          wrapperEl.style.height = `${newH}px`;
        },
        end() {
          saveStickers(canvas);
        },
      },
    });
}

/* ---------- rotate ---------- */

function enableStickerRotate(canvas, wrapperEl, handleEl) {
  let rotating = false;
  let centerX = 0;
  let centerY = 0;

  handleEl.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    e.preventDefault();
    selectSticker(canvas, wrapperEl);
    const rect = wrapperEl.getBoundingClientRect();
    centerX = rect.left + rect.width / 2;
    centerY = rect.top + rect.height / 2;
    rotating = true;
    try {
      handleEl.setPointerCapture(e.pointerId);
    } catch (_) {}
  });

  handleEl.addEventListener("pointermove", (e) => {
    if (!rotating) return;
    let angle = Math.atan2(e.clientY - centerY, e.clientX - centerX) * (180 / Math.PI) + 90;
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
  }
  handleEl.addEventListener("pointerup", stop);
  handleEl.addEventListener("pointercancel", stop);
  handleEl.addEventListener("lostpointercapture", stop);
}

/* ---------- placing ---------- */

function placeStickerOnCanvas(canvas, sticker, letterX, letterY) {
  const displayW = Math.min(sticker.w || 90, 90);
  const ratio = (sticker.h || displayW) / (sticker.w || displayW);
  const displayH = displayW * ratio;
  const pos = clampPosition(letterX - displayW / 2, letterY - displayH / 2, displayW, displayH);
  const top = Math.max(20, ...[...canvas.querySelectorAll(".dl-sticker-wrap, #voice-preview:not(.hidden)")].map((el) => parseInt(el.style.zIndex, 10) || 20));
  const wrap = createPlacedSticker(
    canvas,
    sticker,
    { x: pos.x, y: pos.y, width: displayW, height: displayH, rotation: 0, zIndex: top + 1 },
    true
  );
  selectSticker(canvas, wrap);
}

function createPlacedSticker(canvas, sticker, layout, persist) {
  const wrap = document.createElement("div");
  wrap.className = "dl-sticker-wrap";
  if (sticker.photoId) wrap.dataset.photoId = sticker.photoId;
  wrap.style.position = "absolute";
  wrap.style.width = `${layout.width}px`;
  wrap.style.height = `${layout.height}px`;
  const initialZ = (Number.isFinite(layout.zIndex) && layout.zIndex >= 20) ? Math.round(layout.zIndex) : 20;
  wrap.style.zIndex = String(initialZ);
  wrap.style.pointerEvents = "auto";
  setPosition(wrap, layout.x, layout.y);
  wrap.dataset.rotation = String(layout.rotation || 0);
  if (layout.rotation) {
    wrap.style.transform = `rotate(${layout.rotation}deg)`;
  }
  const opacity = isValidOpacity(layout.opacity)
    ? Math.round(layout.opacity * 100) / 100
    : 1;
  wrap.dataset.opacity = String(opacity);

  const img = document.createElement("img");
  img.src = sticker.file;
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
  wrap.appendChild(img);
  if (sticker.photoId) {
    img.classList.add('dl-photo-image');
    const frame = document.createElement('img');
    frame.src = 'assets/ui/frame-polaroid.png'; frame.alt = ''; frame.className = 'dl-photo-frame';
    frame.draggable = false; wrap.appendChild(frame);
  }

  const controlFrame = document.createElement("div");
  controlFrame.className = "dl-control-frame";

  const rotateStem = document.createElement("div");
  rotateStem.className = "dl-rotate-stem";
  controlFrame.appendChild(rotateStem);

  const resizeHandle = document.createElement("div");
  resizeHandle.className = "dl-handle dl-resize-handle";
  resizeHandle.title = "Resize";
  if (sticker.photoId) { resizeHandle.setAttribute('role','slider'); resizeHandle.tabIndex=0; resizeHandle.setAttribute('aria-label','Resize photo'); }
  controlFrame.appendChild(resizeHandle);

  const rotateHandle = document.createElement("div");
  rotateHandle.className = "dl-handle dl-rotate-handle";
  rotateHandle.title = "Rotate";
  if (sticker.photoId) { rotateHandle.setAttribute('role','slider'); rotateHandle.tabIndex=0; rotateHandle.setAttribute('aria-label','Rotate photo'); }
  rotateHandle.textContent = "↻";
  controlFrame.appendChild(rotateHandle);

  const deleteBtn = document.createElement("div");
  deleteBtn.className = "dl-handle dl-delete-btn";
  deleteBtn.title = "Remove sticker";
  deleteBtn.setAttribute("role", "button");
  deleteBtn.textContent = "×";
  if (sticker.photoId) { deleteBtn.tabIndex=0; deleteBtn.setAttribute('aria-label','Delete photo'); }
  controlFrame.appendChild(deleteBtn);

  wrap.appendChild(controlFrame);

  wrap.addEventListener("click", (e) => {
    e.stopPropagation();
    selectSticker(canvas, wrap);
  });

  deleteBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
  deleteBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (wrap === pendingOpacityWrap) pendingOpacityWrap = null;
    const wasSelected = wrap === currentSelectedSticker || wrap.classList.contains("dl-selected");
    wrap.remove();
    saveStickers(canvas);
    if (wasSelected) updateOpacityPanel(null);
  });

  if (sticker.photoId) {
    wrap.tabIndex = 0; wrap.setAttribute('role','group'); wrap.setAttribute('aria-label','Photo: use arrow keys to move; handles to resize, rotate or delete');
    wrap.addEventListener('focus', () => selectSticker(canvas, wrap));
    wrap.addEventListener('keydown', e => {
      if (e.target !== wrap || !e.key.startsWith('Arrow')) return;
      e.preventDefault();
      const step=e.shiftKey?10:2;
      const p=clampPosition(Number(wrap.dataset.x)+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0),Number(wrap.dataset.y)+(e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0),parseFloat(wrap.style.width),parseFloat(wrap.style.height));
      setPosition(wrap,p.x,p.y); saveStickers(canvas);
    });
    deleteBtn.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();deleteBtn.click();}});
    resizeHandle.addEventListener('keydown',e=>{
      if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
      e.preventDefault(); const w=parseFloat(wrap.style.width),h=parseFloat(wrap.style.height);
      const nw=Math.max(24,Math.min(600,w+(['ArrowRight','ArrowUp'].includes(e.key)?5:-5)));
      wrap.style.width=nw+'px';wrap.style.height=nw*h/w+'px';saveStickers(canvas);
    });
    rotateHandle.addEventListener('keydown',e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();
      const a=parseRotation(wrap)+(e.key==='ArrowRight'?5:-5);
      wrap.dataset.rotation=String(a);wrap.style.transform=`rotate(${a}deg)`;saveStickers(canvas);
    });
  }
  enableStickerInteract(canvas, wrap);
  enableStickerRotate(canvas, wrap, rotateHandle);

  canvas.appendChild(wrap);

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
    new ResizeObserver(() => fitCanvas(canvas)).observe(canvas.parentElement);
  } else {
    window.addEventListener("resize", () => fitCanvas(canvas));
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

  // Tap a thumbnail: the sticker lands in the middle of the letter
  document.addEventListener("sticker-selected", (e) => {
    if (!e.detail) return;
    placeStickerOnCanvas(canvas, e.detail, LETTER_W / 2, LETTER_H / 2);
  });

  // Tap anywhere else on the letter: deselect
  canvas.addEventListener("click", (e) => {
    if (e.target.closest(".dl-sticker-wrap")) return;
    clearStickerSelection(canvas);
  });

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

  restoreStickers(canvas);
});
