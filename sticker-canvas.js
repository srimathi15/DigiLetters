/**
 * DigiLetters — Sticker Drop Handler
 * Listens for stickers dragged from the picker panel and places them
 * as absolutely-positioned images inside #letter-canvas at the drop point.
 *
 * Depends on:
 *   - #letter-canvas existing in the DOM (position: relative wrapper)
 *   - sticker-picker.js dispatching dragstart with JSON data (see patch below)
 *
 * Include after sticker-picker.js:
 *   <script src="sticker-canvas.js" defer></script>
 */

const CANVAS_STYLE_ID = "sticker-canvas-styles";

function injectStyles() {
  if (document.getElementById(CANVAS_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = CANVAS_STYLE_ID;
  style.textContent = `
    .dl-sticker-wrap { touch-action: none; }
    .dl-sticker-wrap.dl-selected {
      outline: 2px solid #6b4423;
      outline-offset: 2px;
    }
    .dl-resize-handle {
      position: absolute;
      right: -6px;
      bottom: -6px;
      width: 14px;
      height: 14px;
      background: #6b4423;
      border: 1px solid #fdf6e8;
      border-radius: 3px;
      cursor: nwse-resize;
      display: none;
    }
    .dl-sticker-wrap.dl-selected .dl-resize-handle {
      display: block;
    }
    .dl-rotate-handle {
      position: absolute;
      top: -20px;
      left: 50%;
      transform: translateX(-50%);
      width: 14px;
      height: 14px;
      background: #fdf6e8;
      border: 2px solid #6b4423;
      border-radius: 50%;
      cursor: grab;
      display: none;
    }
    .dl-sticker-wrap.dl-selected .dl-rotate-handle { display: block; }
    .dl-delete-btn {
      position: absolute;
      top: -10px;
      right: -10px;
      width: 18px;
      height: 18px;
      background: #b91c1c;
      color: #fff;
      border-radius: 50%;
      display: none;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      line-height: 1;
      cursor: pointer;
    }
    .dl-sticker-wrap.dl-selected .dl-delete-btn { display: flex; }
  `;
  document.head.appendChild(style);
}

function clearStickerSelection(canvas) {
  canvas.querySelectorAll(".dl-sticker-wrap.dl-selected").forEach((el) => {
    el.classList.remove("dl-selected");
  });
}

function enableStickerInteract(wrapperEl) {
  const startX = parseFloat(wrapperEl.style.left) || 0;
  const startY = parseFloat(wrapperEl.style.top) || 0;
  wrapperEl.dataset.x = String(startX);
  wrapperEl.dataset.y = String(startY);

  interact(wrapperEl)
    .draggable({
      ignoreFrom: ".dl-resize-handle, .dl-rotate-handle, .dl-delete-btn",
      listeners: {
        move(event) {
          const target = event.target;
          const x = (parseFloat(target.dataset.x) || 0) + event.dx;
          const y = (parseFloat(target.dataset.y) || 0) + event.dy;
          target.style.left = `${x}px`;
          target.style.top = `${y}px`;
          target.dataset.x = x;
          target.dataset.y = y;
        },
      },
    })
    .resizable({
      edges: { right: true, bottom: true },
      allowFrom: ".dl-resize-handle",
      listeners: {
        move(event) {
          const target = event.target;
          let x = parseFloat(target.dataset.x) || 0;
          let y = parseFloat(target.dataset.y) || 0;

          target.style.width = `${event.rect.width}px`;
          target.style.height = `${event.rect.height}px`;

          x += event.deltaRect.left;
          y += event.deltaRect.top;

          target.style.left = `${x}px`;
          target.style.top = `${y}px`;
          target.dataset.x = x;
          target.dataset.y = y;
        },
      },
    });
}

function enableStickerRotate(wrapperEl, handleEl) {
  let rotating = false;
  let centerX = 0;
  let centerY = 0;

  handleEl.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    e.preventDefault();
    const rect = wrapperEl.getBoundingClientRect();
    centerX = rect.left + rect.width / 2;
    centerY = rect.top + rect.height / 2;
    rotating = true;
    handleEl.setPointerCapture(e.pointerId);
  });

  handleEl.addEventListener("pointermove", (e) => {
    if (!rotating) return;
    const angle =
      Math.atan2(e.clientY - centerY, e.clientX - centerX) * (180 / Math.PI) + 90;
    wrapperEl.style.transform = `rotate(${angle}deg)`;
  });

  handleEl.addEventListener("pointerup", (e) => {
    rotating = false;
    if (handleEl.hasPointerCapture(e.pointerId)) {
      handleEl.releasePointerCapture(e.pointerId);
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
    const canvas = document.getElementById("letter-canvas");
    if (!canvas) {
      console.warn("Sticker canvas: no element found with id=\"letter-canvas\"");
      return;
    }

    injectStyles();
  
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
  
      const rect = canvas.getBoundingClientRect();
      const dropX = e.clientX - rect.left;
      const dropY = e.clientY - rect.top;
  
      placeStickerOnCanvas(canvas, sticker, dropX, dropY);
    });

    canvas.addEventListener("click", (e) => {
      if (e.target.closest(".dl-sticker-wrap")) return;
      clearStickerSelection(canvas);
    });
  });
  
  function placeStickerOnCanvas(canvas, sticker, dropX, dropY) {
    const displayW = Math.min(sticker.w, 90);
    const scale = displayW / sticker.w;
    const displayH = sticker.h * scale;

    const wrap = document.createElement("div");
    wrap.className = "dl-sticker-wrap";
    wrap.style.position = "absolute";
    wrap.style.left = `${dropX - displayW / 2}px`;
    wrap.style.top = `${dropY - displayH / 2}px`;
    wrap.style.width = `${displayW}px`;
    wrap.style.height = `${displayH}px`;
    wrap.style.zIndex = "20";
    wrap.style.pointerEvents = "auto";
  
    const img = document.createElement("img");
    img.src = sticker.file;
    img.alt = sticker.name;
    img.dataset.stickerName = sticker.name;
    img.dataset.stickerCategory = sticker.category;
    img.className = "dl-placed-sticker";
    img.style.width = "100%";
    img.style.height = "100%";
    img.style.pointerEvents = "none";

    wrap.appendChild(img);

    const handle = document.createElement("div");
    handle.className = "dl-resize-handle";
    wrap.appendChild(handle);

    const rotateHandle = document.createElement("div");
    rotateHandle.className = "dl-rotate-handle";
    wrap.appendChild(rotateHandle);

    const deleteBtn = document.createElement("div");
    deleteBtn.className = "dl-delete-btn";
    deleteBtn.textContent = "×";
    wrap.appendChild(deleteBtn);

    wrap.addEventListener("click", () => {
      clearStickerSelection(canvas);
      wrap.classList.add("dl-selected");
    });

    deleteBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      wrap.remove();
    });

    enableStickerInteract(wrap);
    enableStickerRotate(wrap, rotateHandle);
  
    canvas.appendChild(wrap);
  }
