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
  const LINE_SIZE = { s: "ln-s", m: "ln-m", l: "ln-l", xl: "ln-xl" };
  const BIG = "ln-big"; // only in letters already sent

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

  /* How every line looks: { side: l, c or r, size: one of SIZES, or "" for the size of the
     whole letter }. It is kept as one string of letters (letterAligns, and `aligns` in a
     sent letter): a side per line, and when some lines have their own size, the same number
     of letters again, one SIZE_CODE per line. The codes use only the letters that
     firestore.rules allows in `aligns`; "-" for the usual size would need new rules, so the
     size of the letter is written out. */
  const SIZE_CODE = { s: "l", m: "c", l: "r", xl: "L" };
  const MOST = 5001; // letters allowed in `aligns`

  function looks(text, aligns, base) {
    const count = text.split("\n").length;
    const all = typeof aligns === "string" && /^[lcr]+$/i.test(aligns) ? aligns : "";
    const plain = all.length === count || all.length === count * 2;
    const own = all.length === count * 2 ? all.slice(count) : "";
    return Array.from({ length: count }, (_, i) => {
      const letter = plain ? all[i] : "l";
      const size = SIZES.find((s) => SIZE_CODE[s] === own[i]) || "";
      return {
        side: letter.toLowerCase(),
        size: size === base ? "" : size,
        big: !own && letter !== letter.toLowerCase(), // some letters sent on 26 Dec 2026: a capital was "a step bigger"
      };
    });
  }

  function pack(lines, base) {
    const sides = lines.map((l) => l.side).join("");
    if (!lines.some((l) => l.size && l.size !== base) || lines.length * 2 > MOST) return sides;
    return sides + lines.map((l) => SIZE_CODE[l.size || base] || SIZE_CODE[SIZE]).join("");
  }

  /* How a letter keeps it: one word when every written line looks the same, else a letter per line. */
  function shorten(text, aligns, base) {
    const all = looks(text, aligns, base);
    const used = new Set(text.split("\n").map((line, i) => (line.trim() ? all[i].side : "")).filter(Boolean));
    if (used.size > 1 || all.some((l) => l.size || l.big)) return { textAlign: "left", aligns };
    return { textAlign: used.has("c") ? "center" : used.has("r") ? "right" : "left" };
  }

  /* The text as one block per line, each on its own side and in its own size. */
  function fill(el, text, aligns, base) {
    const all = looks(text, aligns, base);
    el.replaceChildren(...text.split("\n").map((line, i) => {
      const row = document.createElement("div");
      const { side, size, big } = all[i];
      const look = [SIDE[side], LINE_SIZE[size], big && BIG].filter(Boolean).join(" ");
      if (look) row.className = look;
      row.append(line || document.createElement("br"));
      return row;
    }));
  }

  /* Empty paper under the writing (letter pixels, on top of the 44 of .letter-ink), so the
     last lines stay clear of what is printed at the bottom of the sheet. A letter sent
     before ROOM_SINCE keeps the paper its writer saw. */
  const ROOM = { "Paper-floral.jpg": 88, "Paper-crumpled.jpg": 62 };
  const ROOM_SINCE = Date.UTC(2026, 11, 26, 18, 26);
  function roomBelow(paper, sent) {
    if (sent && new Date(sent).getTime() < ROOM_SINCE) return 40;
    return ROOM[String(paper || "").split("/").pop()] || 40;
  }

  /* The writing goes round what lies on the paper: a line stops before a sticker, a photo
     or the voice tag and goes on under it, or starts to the right of it, wherever there is
     more room. `things`: { x, y, w, h, turn (degrees), file } in letter pixels. Washi is thin
     paper meant to lie over words, so it moves nothing. Two rows of empty boxes in front of
     the writing do the work, so every browser breaks the lines by itself. Letters sent
     before FLOW_SINCE stay as their writer saw them. */
  const FLOW_SINCE = Date.UTC(2026, 11, 27, 11, 37);
  const LEFT = 48;   // where the writing column begins and ends (.letter-ink)
  const RIGHT = 452;
  const NARROW = 190; // with less room than this a line goes under the sticker: no thin columns
  const GREETING = 90; // ... but the first line, "Dear Meera,", is short and stays at the top
  function flow(ink, things, sent) {
    const old = ink.previousElementSibling?.classList.contains("ink-flow") ? ink.previousElementSibling : null;
    const areas = sent && new Date(sent).getTime() < FLOW_SINCE ? [] : things.flatMap(({ x, y, w, h, turn, file }) => {
      if (file && (window.DigiTape?.isPaper(file) || file.includes("/washi/"))) return [];
      const rad = ((Number(turn) || 0) * Math.PI) / 180;
      const halfW = (w * Math.abs(Math.cos(rad)) + h * Math.abs(Math.sin(rad))) / 2;
      const halfH = (w * Math.abs(Math.sin(rad)) + h * Math.abs(Math.cos(rad))) / 2;
      const area = { l: Math.round(x + w / 2 - halfW - 6), r: Math.round(x + w / 2 + halfW + 6), t: Math.max(0, Math.round(y + h / 2 - halfH + 3)), b: Math.round(y + h / 2 + halfH - 3) };
      return area.b > area.t && area.r > LEFT + 8 && area.l < RIGHT - 8 ? [area] : [];
    });
    const edges = [...new Set([0, ...(areas.length ? [GREETING] : []), ...areas.flatMap((a) => [a.t, a.b])])].sort((a, b) => a - b);
    const bands = edges.slice(1).map((to, i) => {
      const from = edges[i];
      let at = LEFT;
      let best = [LEFT, LEFT];
      const here = areas.filter((a) => a.t < to && a.b > from).sort((a, b) => a.l - b.l);
      for (const a of [...here, { l: RIGHT, r: RIGHT }]) {
        if (Math.min(a.l, RIGHT) - at > best[1] - best[0]) best = [at, Math.min(a.l, RIGHT)];
        at = Math.max(at, a.r);
      }
      const [l, r] = best[1] - best[0] < (to <= GREETING ? 130 : NARROW) ? [500, 500] : best; // no room: the line goes under it
      return { height: to - from, left: l > LEFT ? l : 0, right: r < RIGHT ? 500 - r : 0 };
    });
    const key = areas.length ? JSON.stringify(bands) : "";
    if ((old?.dataset.key || "") === key) return false;
    old?.remove();
    if (!key) return true;
    const box = document.createElement("div");
    box.className = "ink-flow";
    box.dataset.key = key;
    box.setAttribute("aria-hidden", "true");
    for (const { height, left, right } of bands) {
      for (const [side, width] of [["left", left], ["right", right]]) {
        const piece = document.createElement("div");
        piece.style.cssText = `float:${side};clear:${side};width:${width}px;height:${height}px`;
        box.append(piece);
      }
    }
    ink.before(box);
    return true;
  }

  return { flow, roomBelow, HANDS, SIZES, ALL_HANDS: [...HANDS, ...OLD_HANDS], ALL_SIZES: [...SIZES, ...OLD_SIZES], HAND, SIZE, SIDE, LINE_SIZE, BIG, pack, shorten, fill };
})();
