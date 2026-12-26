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
  { key: "post",       label: "Stamps & post" },
  { key: "tape",       label: "Washi tape" },
  { key: "flowers",    label: "Flowers & birds" },
  { key: "valentines", label: "Valentines" },
  { key: "marks",      label: "Postmarks" },
  { key: "trims",      label: "Buttons" },
  { key: "lace",       label: "Lace & ribbon" },
  { key: "seals",      label: "Wax" },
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
      font-family: 'Special Elite', monospace;
    }
    .dl-tabs {
      display: flex;
      flex-wrap: nowrap;
      gap: 0 14px;
      overflow-x: auto;
      padding-bottom: 4px;
      scrollbar-width: thin;
    }
    @media (min-width: 1024px) {
      .dl-tabs { flex-wrap: wrap; overflow-x: visible; }
      .dl-tab { min-height: 1.875rem !important; padding: 3px 1px !important; }
    }
    .dl-tab {
      flex: 0 0 auto;
      min-height: 40px;
      min-width: 0;
      padding: 6px 1px;
      font-size: 0.8125rem;
      border: 0;
      border-bottom: 2px solid transparent;
      background: none;
      color: #2b1d14;
      cursor: pointer;
      white-space: nowrap;
    }
    .dl-tab:hover { color: #861419; }
    .dl-tab.active {
      color: #861419;
      border-color: #861419;
    }
    /* phones: two rows to push sideways, so a sticker can be lifted straight up
       onto the letter. Wide screens: compartments that scroll down. */
    .dl-grid {
      display: grid;
      grid-auto-flow: column;
      grid-template-rows: repeat(2, 84px);
      grid-auto-columns: 84px;
      overflow-x: auto;
      scrollbar-width: thin;
      scrollbar-color: rgba(134, 20, 25, 0.45) transparent;
      background: #F8DEBF;
      box-shadow: inset 0 0 0 1px rgba(134, 20, 25, 0.45), inset 0 2px 7px rgba(90, 45, 20, 0.28);
    }
    @media (min-width: 1024px) {
      .dl-grid {
        grid-auto-flow: row;
        grid-template-rows: none;
        grid-auto-columns: auto;
        grid-template-columns: repeat(3, 1fr);
        grid-auto-rows: 5.5rem;
        max-height: max(180px, calc(100vh - 34.75rem));
        overflow: hidden auto;
      }
      /* a selected photo or voice note opens a strip here: the stickers make room for it */
      body:has(#photo-frame-panel:not(.hidden)) .dl-grid, body:has(#voice-name-panel:not(.hidden)) .dl-grid { max-height: max(6rem, calc(100vh - 40.25rem)); }
    }
    .dl-thumb {
      display: flex;
      align-items: center;
      justify-content: center;
      min-width: 0;
      padding: 8px;
      background: none;
      border: 0;
      box-shadow: 0 0 0 0.5px rgba(134, 20, 25, 0.28);
      cursor: grab;
      touch-action: pan-x;
    }
    @media (min-width: 1024px) { .dl-thumb { touch-action: pan-y; } }
    .dl-thumb:hover { background: #FEF1DE; }
    .dl-thumb:focus-visible { outline-offset: -3px; }
    .dl-thumb img {
      max-height: 100%;
      max-width: 100%;
      object-fit: contain;
      filter: drop-shadow(0 1px 1px rgba(70, 35, 15, 0.45));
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
  const res = await fetch(assetUrl(STICKER_JSON_PATH));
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
  let touchedAt = -1000; // a tap is handled on pointerup; its own click is ignored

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
      const dx = Math.abs(e.clientX - startX);
      const dy = Math.abs(e.clientY - startY);
      // one direction scrolls the stickers, the other lifts one out
      const lifting = window.matchMedia("(min-width: 1024px)").matches ? dx > dy : dy > dx;
      if (!dragging && lifting && Math.hypot(dx, dy) > 10) {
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
    touchedAt = performance.now();

    if (e.type === "pointercancel") {
      // the finger was scrolling through the stickers, not choosing one
    } else if (dragging) {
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
    if (performance.now() - touchedAt < 700) return;
    wrapper.dispatchEvent(
      new CustomEvent("sticker-selected", {
        bubbles: true,
        detail: payload,
      })
    );
  });
}

function buildStickerThumb(sticker, categoryKey) {
  // not a <button>: Firefox cannot drag a picture out of one
  const wrapper = document.createElement("div");
  wrapper.setAttribute("role", "button");
  wrapper.tabIndex = 0;
  wrapper.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    wrapper.click();
  });
  wrapper.className = "dl-thumb";
  const label = sticker.name.replace(/^(post|mark|flower|love|trim|tape)-/, "").replace(/-/g, " ");
  wrapper.title = label;
  wrapper.setAttribute("aria-label", `Add sticker: ${label}`);

  const payload = { ...sticker, category: categoryKey };

  const img = document.createElement("img");
  // the drawer shows a small copy; the letter gets the full sticker
  img.onerror = () => { img.onerror = null; img.src = assetUrl(sticker.file); };
  img.src = assetUrl(`assets/stickers/thumbs/${sticker.name}.webp`);
  img.alt = label;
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
  gridEl.scrollTo(0, 0);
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
    container.innerHTML = `<p style="color:#b91c1c;font-size:13px;">The stickers didn’t load. Check your connection and open this page again; your letter is safe.</p>`;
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
    tabBtn.setAttribute("aria-pressed", String(index === 0));
    tabBtn.className = "dl-tab" + (index === 0 ? " active" : "");

    tabBtn.addEventListener("click", () => {
      [...tabsRow.children].forEach((b) => { b.classList.toggle("active", b === tabBtn); b.setAttribute("aria-pressed", String(b === tabBtn)); });
      renderCategory(grid, data[cat.key], cat.key);
      const hint = document.getElementById("sticker-hint");
      if (hint) hint.textContent = ["tape", "lace"].includes(cat.key) ? "Tap one, then pull its end to make it longer." : "Tap one to put it on your letter.";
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