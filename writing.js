/* The sheet you write on (#letter-editor, write.html only).
   A plain text box cannot put one line in the middle, so the sheet is a field with
   one <div> per line. To the other scripts it still behaves like a text box:
   .value, .focus() and "input" events. It holds words only: anything pasted loses
   its own fonts, colours and pictures. */
(() => {
  const sheet = document.getElementById("letter-editor");
  if (!sheet) return;
  const { SIDE, SIZES, SIZE, LINE_SIZE, BIG, pack, fill } = DigiHand;
  const MOST = 5000; // the same as MAX_TEXT in letter-store.js
  const MARK = "\uE000"; // stands in for the cursor while the lines are rebuilt
  let last = null; // where the cursor was, also after a button took the focus

  const sideOf = (row) => (row.classList?.contains(SIDE.c) ? "c" : row.classList?.contains(SIDE.r) ? "r" : "l");

  const sizeOf = (row) => SIZES.find((s) => row.classList?.contains(LINE_SIZE[s])) || ""; // "" = as the whole letter
  const base = () => SIZES.find((s) => sheet.classList.contains(`text-size-${s}`)) || SIZE;

  /* { text, looks } from whatever the browser has made of the lines. */
  function read() {
    const lines = [];
    let open = false;
    const start = (look) => { lines.push({ text: "", ...look }); open = true; };
    const walk = (node, look) => {
      if (node.nodeType === 3) {
        node.data.split("\n").forEach((part, i) => {
          if (i || !open) start(look);
          lines[lines.length - 1].text += part;
        });
      } else if (node.nodeName === "BR") {
        if (!open) start(look);
        if (node.nextSibling) open = false; // a last <br> only holds the line open
      } else if (/^(DIV|P|LI|UL|OL|BLOCKQUOTE|H[1-6])$/.test(node.nodeName)) {
        const side = sideOf(node);
        const own = { side: side === "l" ? look.side : side, size: sizeOf(node) || look.size };
        open = false;
        if (!node.childNodes.length) start(own);
        node.childNodes.forEach((child) => walk(child, own));
        open = false;
      } else node.childNodes.forEach((child) => walk(child, look));
    };
    sheet.childNodes.forEach((child) => walk(child, { side: "l", size: "" }));
    if (!lines.length) start({ side: "l", size: "" });
    return { text: lines.map((l) => l.text).join("\n"), looks: lines };
  }

  function placeCursor(row, at) {
    const words = row.firstChild?.nodeType === 3 ? row.firstChild : null;
    const range = document.createRange();
    range.setStart(words || row, words ? Math.min(at, words.length) : 0);
    range.collapse(true);
    const chosen = getSelection();
    chosen.removeAllRanges();
    chosen.addRange(range);
    last = range.cloneRange();
  }

  /* One plain <div> per line, and nothing else. Browsers sometimes leave other things behind. */
  function tidy() {
    const neat = sheet.childNodes.length > 0 && [...sheet.childNodes].every((row) =>
      row.nodeName === "DIV" && !row.hasAttribute("style") && row.childNodes.length > 0
      && [...row.childNodes].every((n) => (n.nodeType === 3 ? !n.data.includes("\n") : n.nodeName === "BR" && row.childNodes.length === 1)));
    const chosen = getSelection();
    const inside = chosen.rangeCount && sheet.contains(chosen.anchorNode);
    if (!neat || read().text.length > MOST) {
      if (inside) {
        const range = chosen.getRangeAt(0);
        range.collapse(false);
        range.insertNode(document.createTextNode(MARK));
      }
      let { text, looks } = read();
      let at = text.indexOf(MARK);
      text = text.replace(MARK, "");
      if (text.length > MOST) {
        text = text.slice(0, MOST);
        looks = looks.slice(0, text.split("\n").length);
        at = Math.min(at, MOST);
      }
      fill(sheet, text, pack(looks, base()), base());
      if (inside && at >= 0) {
        const before = text.slice(0, at).split("\n");
        placeCursor(sheet.children[before.length - 1], before[before.length - 1].length);
      }
    }
    mark();
  }

  const mark = () => sheet.classList.toggle("is-empty", sheet.childNodes.length < 2 && !sheet.textContent);

  /* ---------- like a text box ---------- */

  Object.defineProperty(sheet, "value", {
    get: () => read().text,
    set: (text) => sheet.write(text),
  });
  Object.defineProperty(sheet, "aligns", { get: () => pack(read().looks, base()) });
  sheet.write = (text, aligns) => {
    fill(sheet, String(text || "").slice(0, MOST), aligns, base());
    for (const row of sheet.querySelectorAll(`.${BIG}`)) { // an unfinished letter from the day of "a step bigger"
      const next = SIZES[SIZES.indexOf(base()) + 1];
      row.classList.remove(BIG);
      if (next) row.classList.add(LINE_SIZE[next]);
    }
    last = null;
    mark();
  };
  sheet.focus = (options) => {
    HTMLElement.prototype.focus.call(sheet, options);
    const chosen = getSelection();
    if (last && sheet.contains(last.startContainer)) {
      chosen.removeAllRanges();
      chosen.addRange(last);
    } else placeCursor(sheet.lastElementChild, Infinity);
  };
  /* where the writing ends, in letter pixels */
  sheet.textEnd = () => sheet.lastElementChild.offsetTop + sheet.lastElementChild.offsetHeight;

  /* ---------- where a line sits ---------- */

  function rowsNow(whole) {
    const rows = [...sheet.children];
    if (whole) return rows;
    const now = last && sheet.contains(last.startContainer) ? rows.filter((row) => last.intersectsNode(row)) : [];
    return now.length ? now : rows.slice(-1);
  }
  /* "l", "c" or "r"; "" when the chosen lines differ */
  sheet.side = (whole) => {
    const found = new Set(rowsNow(whole).map(sideOf));
    return found.size === 1 ? [...found][0] : "";
  };
  sheet.setSide = (side, whole) => {
    for (const row of rowsNow(whole)) {
      row.classList.remove(SIDE.c, SIDE.r);
      if (SIDE[side]) row.classList.add(SIDE[side]);
      if (!row.className) row.removeAttribute("class");
    }
    sheet.dispatchEvent(new Event("input", { bubbles: true }));
  };
  /* the size of the chosen lines; "" when they differ */
  sheet.lineSize = (whole) => {
    const found = new Set(rowsNow(whole).map((row) => sizeOf(row) || base()));
    return found.size === 1 ? [...found][0] : "";
  };
  /* one size for the chosen lines; for the whole letter its own size class does it (script.js) */
  sheet.setLineSize = (size, whole) => {
    for (const row of rowsNow(whole)) {
      row.classList.remove(...Object.values(LINE_SIZE));
      if (!whole && size !== base()) row.classList.add(LINE_SIZE[size]);
      if (!row.className) row.removeAttribute("class");
    }
    sheet.dispatchEvent(new Event("input", { bubbles: true }));
  };
  /* where the chosen line is on the sheet, in letter pixels */
  sheet.lineBox = () => {
    const rows = rowsNow();
    const end = rows[rows.length - 1];
    return { top: rows[0].offsetTop, height: end.offsetTop + end.offsetHeight - rows[0].offsetTop };
  };
  /* Enter after a line with its own size: the next one is written as usual again. */
  function nextLine() {
    const chosen = getSelection();
    const row = [...sheet.children].find((r) => chosen.anchorNode && r.contains(chosen.anchorNode));
    if (!row || row.textContent || !row.previousElementSibling || !sizeOf(row)) return;
    row.classList.remove(...Object.values(LINE_SIZE));
    if (!row.className) row.removeAttribute("class");
  }
  document.addEventListener("selectionchange", () => {
    const chosen = getSelection();
    if (!chosen.rangeCount || !sheet.contains(chosen.anchorNode) || !sheet.contains(chosen.focusNode)) return;
    last = chosen.getRangeAt(0).cloneRange();
    sheet.dispatchEvent(new Event("linechange"));
  });

  /* ---------- typing and pasting ---------- */

  const room = () => MOST - read().text.length + getSelection().toString().length;

  function put(words) {
    words.replace(/\r\n?/g, "\n").slice(0, Math.max(0, room())).split("\n").forEach((line, i) => {
      if (i) document.execCommand("insertParagraph");
      if (line) document.execCommand("insertText", false, line);
    });
  }

  sheet.addEventListener("beforeinput", (e) => {
    const kind = e.inputType || "";
    if (kind.startsWith("format")) e.preventDefault(); // no bold or colours on the sheet
    else if (kind === "insertLineBreak") { e.preventDefault(); document.execCommand("insertParagraph"); }
    else if (/^insert(FromPaste|FromDrop|FromYank)/.test(kind)) {
      e.preventDefault();
      put(e.dataTransfer?.getData("text/plain") || e.data || "");
    } else if (kind.startsWith("insert") && !e.isComposing && room() < (e.data?.length || 1)) e.preventDefault();
  });
  sheet.addEventListener("paste", (e) => {
    e.preventDefault();
    put(e.clipboardData?.getData("text/plain") || "");
  });
  // before the listeners of the other scripts, so they read tidy lines
  sheet.addEventListener("input", (e) => {
    if (e.inputType === "insertParagraph") nextLine();
    return e.isComposing ? mark() : tidy();
  });
  sheet.addEventListener("compositionend", () => {
    tidy();
    sheet.dispatchEvent(new Event("input", { bubbles: true }));
  });

  try { document.execCommand("defaultParagraphSeparator", false, "div"); } catch { /* it is the default */ }
  sheet.write("");
})();
