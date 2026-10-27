/**
 * DigiLetters — Sticker Picker Panel
 * Reads assets/stickers/stickers.json and renders a category-tabbed
 * picker into a container element. Ships its own scoped CSS so it
 * renders correctly regardless of Tailwind's content-purge config.
 * Sends drag data on dragstart so sticker-canvas.js can place dropped
 * stickers onto the letter canvas.
 *
 * Usage:
 *   1. Add a container in your HTML:
 *        <div id="sticker-picker"></div>
 *   2. Include this file after your other scripts:
 *        <script type="module" src="sticker-picker.js" defer></script>
 */

const STICKER_JSON_PATH = "assets/stickers/stickers.json";

const CATEGORY_META = [
  { key: "postage",    label: "Postage" },
  { key: "seals",      label: "Wax Seals" },
  { key: "fasteners",  label: "Fasteners" },
  { key: "washi",      label: "Washi Tape" },
  { key: "botanical",  label: "Botanical" },
  { key: "doodles",    label: "Doodles" },
  { key: "ephemera",   label: "Ephemera" },
];

const STYLE_ID = "sticker-picker-styles";

function injectStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .dl-picker {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 12px;
      border-radius: 14px;
      background: rgba(253, 246, 232, 0.96);
      border: 1px solid #c9a876;
      font-family: inherit;
    }
    .dl-tabs {
      display: flex;
      flex-wrap: nowrap;
      gap: 6px;
      overflow-x: auto;
      padding-bottom: 4px;
      scrollbar-width: thin;
    }
    @media (min-width: 1024px) {
      .dl-tabs { flex-wrap: wrap; overflow-x: visible; }
    }
    .dl-tab {
      flex: 0 0 auto;
      min-height: 36px;
      padding: 6px 12px;
      border-radius: 999px;
      font-size: 13px;
      border: 1px solid #c9a876;
      background: #fdf6e8;
      color: #6b4423;
      cursor: pointer;
      white-space: nowrap;
    }
    .dl-tab:hover { background: #f3e4c4; }
    .dl-tab.active {
      background: #6b4423;
      color: #fdf6e8;
      border-color: #6b4423;
    }
    .dl-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      max-height: 34vh;
      overflow-y: auto;
      padding-top: 4px;
    }
    @media (min-width: 1024px) {
      .dl-grid { max-height: 420px; }
    }
    .dl-thumb {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 68px;
      padding: 6px;
      border-radius: 10px;
      background: rgba(255,255,255,0.7);
      border: 1px solid #e8d3a9;
      cursor: grab;
      touch-action: none;
    }
    .dl-thumb:hover { border-color: #a97b3f; box-shadow: 0 1px 4px rgba(0,0,0,0.12); }
    .dl-thumb img {
      max-height: 100%;
      max-width: 100%;
      object-fit: contain;
      touch-action: none;
    }
    .dl-picker-ghost {
      position: fixed;
      width: 64px;
      height: 64px;
      margin: 0;
      padding: 0;
      pointer-events: none;
      z-index: 9999;
      opacity: 0.85;
      object-fit: contain;
      transform: translate(-50%, -50%);
    }
  `;
  document.head.appendChild(style);
}

async function loadStickerData() {
  const res = await fetch(STICKER_JSON_PATH);
  if (!res.ok) throw new Error(`Failed to load stickers.json: ${res.status}`);
  return res.json();
}

function pointIsOnCanvas(clientX, clientY) {
  const canvas = document.getElementById("letter-canvas");
  if (!canvas) return false;
  const el = document.elementFromPoint(clientX, clientY);
  return !!(el && (el === canvas || canvas.contains(el)));
}

function enableThumbPointerPlace(wrapper, img, payload) {
  let startX = 0;
  let startY = 0;
  let pointerId = null;
  let dragging = false;
  let ghost = null;
  let ignoreNextClick = false;

  function clearGhost() {
    if (ghost) {
      ghost.remove();
      ghost = null;
    }
  }

  wrapper.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse") return;
    pointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    dragging = false;
  });

  wrapper.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerId !== pointerId) return;
      const dist = Math.hypot(e.clientX - startX, e.clientY - startY);
      if (!dragging && dist > 10) {
        dragging = true;
        wrapper.setPointerCapture(e.pointerId);
        ghost = img.cloneNode(true);
        ghost.className = "dl-picker-ghost";
        ghost.draggable = false;
        ghost.style.left = `${e.clientX}px`;
        ghost.style.top = `${e.clientY}px`;
        document.body.appendChild(ghost);
      }
      if (dragging && ghost) {
        e.preventDefault();
        ghost.style.left = `${e.clientX}px`;
        ghost.style.top = `${e.clientY}px`;
      }
    },
    { passive: false }
  );

  function endPointer(e) {
    if (e.pointerId !== pointerId) return;
    if (wrapper.hasPointerCapture(e.pointerId)) {
      wrapper.releasePointerCapture(e.pointerId);
    }
    clearGhost();
    ignoreNextClick = true;

    if (dragging) {
      if (pointIsOnCanvas(e.clientX, e.clientY)) {
        wrapper.dispatchEvent(
          new CustomEvent("sticker-place", {
            bubbles: true,
            detail: { sticker: payload, clientX: e.clientX, clientY: e.clientY },
          })
        );
      }
    } else {
      wrapper.dispatchEvent(
        new CustomEvent("sticker-selected", {
          bubbles: true,
          detail: payload,
        })
      );
    }

    dragging = false;
    pointerId = null;
  }

  wrapper.addEventListener("pointerup", endPointer);
  wrapper.addEventListener("pointercancel", endPointer);

  // On phones the tap is already handled on pointerup, and the drawer closes
  // straight away. Cancelling the touch's follow-up "click" stops it from
  // falling through to whatever is underneath (the Seal & send bar).
  wrapper.addEventListener("touchend", (e) => {
    if (e.cancelable) e.preventDefault();
  }, { passive: false });

  wrapper.addEventListener("click", () => {
    if (ignoreNextClick) {
      ignoreNextClick = false;
      return;
    }
    wrapper.dispatchEvent(
      new CustomEvent("sticker-selected", {
        bubbles: true,
        detail: payload,
      })
    );
  });
}

function buildStickerThumb(sticker, categoryKey) {
  const wrapper = document.createElement("div");
  wrapper.className = "dl-thumb";
  wrapper.title = sticker.name;

  const payload = { ...sticker, category: categoryKey };

  const img = document.createElement("img");
  img.src = sticker.file;
  img.alt = sticker.name;
  img.draggable = true;
  img.dataset.stickerName = sticker.name;
  img.dataset.stickerCategory = categoryKey;
  img.dataset.stickerW = sticker.w;
  img.dataset.stickerH = sticker.h;

  img.addEventListener("dragstart", (e) => {
    e.dataTransfer.setData("application/json", JSON.stringify(payload));
    e.dataTransfer.effectAllowed = "copy";
  });

  wrapper.appendChild(img);
  enableThumbPointerPlace(wrapper, img, payload);

  return wrapper;
}

function renderCategory(gridEl, stickers, categoryKey) {
  gridEl.innerHTML = "";
  stickers.forEach((sticker) => gridEl.appendChild(buildStickerThumb(sticker, categoryKey)));
}

export async function initStickerPicker(containerId = "sticker-picker") {
  injectStyles();
  const container = document.getElementById(containerId);
  if (!container) {
    console.warn(`Sticker picker: no element found with id="${containerId}"`);
    return;
  }

  let data;
  try {
    data = await loadStickerData();
  } catch (err) {
    container.innerHTML = `<p style="color:#b91c1c;font-size:13px;">Couldn't load stickers: ${err.message}</p>`;
    return;
  }

  container.className = "dl-picker";
  container.innerHTML = "";

  const tabsRow = document.createElement("div");
  tabsRow.className = "dl-tabs";
  const grid = document.createElement("div");
  grid.className = "dl-grid";

  const availableCategories = CATEGORY_META.filter((c) => data[c.key]?.length);

  availableCategories.forEach((cat, index) => {
    const tabBtn = document.createElement("button");
    tabBtn.type = "button";
    tabBtn.dataset.category = cat.key;
    tabBtn.textContent = cat.label;
    tabBtn.className = "dl-tab" + (index === 0 ? " active" : "");

    tabBtn.addEventListener("click", () => {
      [...tabsRow.children].forEach((b) => b.classList.toggle("active", b === tabBtn));
      renderCategory(grid, data[cat.key], cat.key);
    });
    tabsRow.appendChild(tabBtn);
  });

  container.appendChild(tabsRow);
  container.appendChild(grid);

  if (availableCategories.length) {
    renderCategory(grid, data[availableCategories[0].key], availableCategories[0].key);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  if (document.getElementById("sticker-picker")) initStickerPicker();
});