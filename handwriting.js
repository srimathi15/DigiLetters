/* The writing in a letter: the hands, the sizes and where each line sits.
   Loaded before every script that shows or edits a letter.

   Letters sent before December 2026 use the older hands and sizes. Those stay in
   the lists and in src/input.css, so such a letter looks as it did when it was sent.
   The same lists are in letter-store.js and firestore.rules. */
window.DigiHand = (() => {
  // what the desk offers now
  const HANDS = ["font-aurore", "font-apple", "font-beth", "font-nothing", "font-haviland", "font-squarepeg", "font-reenie", "font-typed"];
  const SIZES = ["s", "m", "l", "xl"];
  // only in letters already sent
  const OLD_HANDS = ["font-caveat", "font-shadows", "font-kalam", "font-dancing", "font-cedarville"];
  const OLD_SIZES = ["small", "standard", "large"];
  const HAND = "font-aurore";
  const SIZE = "m";
  const SIDE = { c: "ln-c", r: "ln-r" };
  const BIG = "ln-big";

  /* An unfinished letter from before moves to the closest new hand and size, once. */
  (function moveOver() {
    try {
      if (localStorage.getItem("handwriting") === "2") return;
      const swap = (key, to) => {
        const now = localStorage.getItem(key);
        if (to[now]) localStorage.setItem(key, to[now]);
      };
      swap("selectedFont", { "font-caveat": "font-nothing", "font-kalam": "font-nothing", "font-shadows": "font-reenie", "font-dancing": "font-haviland", "font-cedarville": "font-beth" });
      swap("selectedTextSize", { small: "s", standard: "m", large: "l" });
      const side = { center: "c", right: "r" }[localStorage.getItem("selectedTextAlign")];
      const text = localStorage.getItem("letterDraft") || "";
      if (side && text) localStorage.setItem("letterAligns", side.repeat(text.split("\n").length));
      localStorage.removeItem("selectedTextAlign");
      localStorage.setItem("handwriting", "2");
    } catch { /* storage is off: the defaults are used */ }
  })();

  /* One letter per line of the text: l, c or r, and a capital when the line is
     written bigger. Anything else means "all left". */
  function sides(text, aligns) {
    const count = text.split("\n").length;
    return typeof aligns === "string" && aligns.length === count && /^[lcr]+$/i.test(aligns) ? aligns : "l".repeat(count);
  }

  /* How a letter keeps it: one word when every written line sits the same, else a letter per line. */
  function shorten(text, aligns) {
    const all = sides(text, aligns);
    const used = new Set(text.split("\n").map((line, i) => (line.trim() ? all[i] : "")).filter(Boolean));
    if (used.size > 1 || /[LCR]/.test([...used].join(""))) return { textAlign: "left", aligns: all };
    return { textAlign: used.has("c") ? "center" : used.has("r") ? "right" : "left" };
  }

  /* The text as one block per line, each on its own side and in its own size. */
  function fill(el, text, aligns) {
    const all = sides(text, aligns);
    el.replaceChildren(...text.split("\n").map((line, i) => {
      const row = document.createElement("div");
      const side = all[i].toLowerCase();
      const look = [SIDE[side], all[i] !== side && BIG].filter(Boolean).join(" ");
      if (look) row.className = look;
      row.append(line || document.createElement("br"));
      return row;
    }));
  }

  return { HANDS, SIZES, ALL_HANDS: [...HANDS, ...OLD_HANDS], ALL_SIZES: [...SIZES, ...OLD_SIZES], HAND, SIZE, SIDE, BIG, sides, shorten, fill };
})();
