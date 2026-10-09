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
  const LETTER_H = 600;
  const DEFAULT_PAPER = "assets/templates/Paper-plain.jpg";
  const LETTER_FONTS = [
    "font-caveat", "font-apple", "font-shadows", "font-kalam",
    "font-dancing", "font-cedarville", "font-aurore",
  ];
  const DEFAULT_FONT = "font-caveat";

  function readLetter() {
    let stickers = [];
    try {
      stickers = JSON.parse(localStorage.getItem("letterStickers") || "[]");
    } catch {
      stickers = [];
    }
    const font = localStorage.getItem("selectedFont");
    return {
      text: localStorage.getItem("letterDraft") || "",
      font: LETTER_FONTS.includes(font) ? font : DEFAULT_FONT,
      paper: localStorage.getItem("selectedTemplate") || DEFAULT_PAPER,
      stickers: Array.isArray(stickers) ? stickers : [],
    };
  }

  function isEmpty(letter) {
    return !letter.text.trim() && letter.stickers.length === 0;
  }

  function renderLetter(container, letter) {
    letter = letter || readLetter();
    container.innerHTML = "";
    container.style.position = "relative";
    container.style.width = `${LETTER_W}px`;
    container.style.height = `${LETTER_H}px`;
    container.style.overflow = "hidden";
    container.style.backgroundImage = `url('${letter.paper}')`;
    container.style.backgroundSize = "cover";
    container.style.backgroundPosition = "center";

    // Same classes as the write page textarea, so line breaks match.
    const text = document.createElement("div");
    text.className = `letter-ink ${letter.font}`;
    text.style.position = "absolute";
    text.style.inset = "0";
    text.style.boxSizing = "border-box";
    text.style.whiteSpace = "pre-wrap";
    text.style.overflowWrap = "break-word";
    text.style.overflow = "hidden";
    text.textContent = letter.text;
    container.appendChild(text);

    letter.stickers.forEach((s, i) => {
      if (!s || !s.file) return;
      const img = document.createElement("img");
      img.src = s.file;
      img.alt = s.name || "";
      img.draggable = false;
      img.style.position = "absolute";
      img.style.left = `${s.x}px`;
      img.style.top = `${s.y}px`;
      img.style.width = `${s.width}px`;
      img.style.height = `${s.height}px`;
      img.style.zIndex = String(20 + i);
      img.style.transformOrigin = "center center";
      if (s.rotation) img.style.transform = `rotate(${s.rotation}deg)`;
      container.appendChild(img);
    });
    return container;
  }

  window.DigiLetter = { LETTER_W, LETTER_H, LETTER_FONTS, readLetter, isEmpty, renderLetter };
})();
