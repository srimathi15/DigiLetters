/* Keep this letter: turns an opened letter into pictures to save, and its voice note
 * into a sound file. Everything is made on this device; nothing is sent anywhere.
 *
 *   DigiKeep.pages(letter, media)  -> [{ blob, width, height }]  one JPEG per sheet
 *   DigiKeep.voice(media.voice)    -> { blob, ext }
 *   DigiKeep.open(letter, media)   -> shows them in #keep-box (view.html)
 *
 * The letter is first laid out by the same renderer as the reading page, off the
 * screen, and every line is then drawn where the browser put it. A short letter is one
 * sheet. A longer one is written over several sheets of the same paper, and a sheet
 * never ends in the middle of a line, a sticker or a photo.
 */
(function () {
  const W = 500;            // letter pixels, as everywhere
  const SHARP = 3;          // picture pixels per letter pixel
  const SHEET = 700;        // height of a sheet
  const ONE_SHEET = 960;    // a letter this long still goes on one (longer) sheet
  const TOP = 44;           // empty paper above the writing, same as .letter-ink
  const PIECE = 300;        // real top and bottom of the paper (letter-render.js)

  function picture(src) {
    return new Promise((done, fail) => {
      const img = new Image();
      img.onload = () => done(img);
      img.onerror = () => fail(new Error("A picture in the letter did not load"));
      img.src = src;
    });
  }

  /* ---------- where everything is ---------- */

  function layOut(letter, media) {
    const host = document.createElement("div");
    host.setAttribute("aria-hidden", "true");
    host.style.cssText = "position:fixed;left:-3000px;top:0;visibility:hidden;pointer-events:none";
    const sheet = document.createElement("div");
    host.appendChild(sheet);
    document.body.appendChild(host);
    DigiLetter.renderLetter(sheet, letter, media);
    return { host, surface: sheet.querySelector(".dl-letter-surface") || sheet, ink: sheet.querySelector(".letter-ink") };
  }

  /* An app that enlarges text (--tz) may or may not do so in a canvas and in the sizes it
     reports. `drawn`: what a canvas font size must be multiplied by; `told`: the same for a
     size read from the page. Both 1 in an ordinary browser. */
  function sizes() {
    const probe = document.createElement("span");
    probe.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;font-family:monospace;font-size:calc(100px / var(--tz, 1))";
    probe.textContent = "mmmmmmmm";
    document.body.appendChild(probe);
    const ctx = document.createElement("canvas").getContext("2d");
    ctx.font = "100px monospace";
    const near = (n) => (Number.isFinite(n) && Math.abs(n - 1) > 0.01 ? n : 1);
    const drawn = near(probe.getBoundingClientRect().width / ctx.measureText(probe.textContent).width);
    const told = near(100 / parseFloat(getComputedStyle(probe).fontSize));
    probe.remove();
    return { drawn, told };
  }

  /* Each written line: { text, font, x, y (baseline), top, bottom }, as the browser broke it. */
  function readLines(ink, origin) {
    const style = getComputedStyle(ink);
    const { drawn, told } = sizes();
    // spaces that are drawn narrower than the font has them: then each word is placed by itself
    const wordByWord = (parseFloat(style.wordSpacing) || 0) !== 0;
    const lines = [];
    const nodes = [];
    const words = document.createTreeWalker(ink, NodeFilter.SHOW_TEXT);
    while (words.nextNode()) nodes.push(words.currentNode);
    if (!nodes.length) return { lines, style };
    const range = document.createRange();
    for (const node of nodes) {
    const own = getComputedStyle(node.parentElement); // a line can be bigger than the rest
    const lineHeight = parseFloat(own.lineHeight) * told;
    let line = null;
    let at = 0;
    for (const letter of node.data) {
      const from = at;
      at += letter.length;
      if (letter === "\n" || (wordByWord && letter === " ")) { line = null; continue; }
      range.setStart(node, from);
      range.setEnd(node, at);
      // at a line break some browsers give two boxes: the empty end of one line, then the letter
      const boxes = [...range.getClientRects()];
      const box = boxes.find((b) => b.width > 0) || boxes[0];
      if (!box) { if (line) line.text += letter; continue; }
      if (!line || Math.abs(box.top - line.boxTop) > lineHeight / 2) {
        line = { text: "", boxTop: box.top, height: box.height, x: Infinity, node, size: own.fontSize, lineHeight };
        lines.push(line);
      }
      line.text += letter;
      if (box.width > 0 && letter.trim()) line.x = Math.min(line.x, box.left);
    }
    }
    // where the writing line runs inside such a box
    const probe = document.createElement("span");
    probe.style.cssText = "display:inline-block;width:0;height:0";
    const drops = {}; // for each size of writing
    for (const { node, size, boxTop } of lines) {
      if (size in drops) continue;
      node.parentNode.insertBefore(probe, node);
      range.setStart(node, 0);
      range.setEnd(node, 1);
      drops[size] = probe.getBoundingClientRect().bottom - (range.getClientRects()[0]?.top ?? boxTop);
      probe.remove();
    }
    const written = lines.filter((l) => l.text.trim()).map((l) => {
      const middle = l.boxTop - origin.top + l.height / 2;
      return {
        text: l.text.trim(), font: `${parseFloat(l.size) * told * drawn}px ${style.fontFamily}`, x: l.x - origin.left, y: l.boxTop - origin.top + drops[l.size],
        top: middle - l.lineHeight / 2, bottom: middle + l.lineHeight / 2,
      };
    });
    return { lines: written, style };
  }

  const number = (value, other) => (Number.isFinite(value) ? value : other);

  /* Stickers, photos and the voice tag, with the room they take once turned. */
  function readThings(letter, media) {
    const things = [];
    const add = (kind, s, w, h, x, y, z) => {
      const turn = number(s.rotation, 0);
      const a = (turn * Math.PI) / 180;
      const half = (w * Math.abs(Math.sin(a)) + h * Math.abs(Math.cos(a))) / 2;
      things.push({ kind, s, w, h, x, y, z, turn: a, top: y + h / 2 - half, bottom: y + h / 2 + half, order: things.length });
    };
    const layer = (s, other) => (Number.isFinite(s.zIndex) && s.zIndex >= 20 ? Math.round(s.zIndex) : other);
    letter.stickers.forEach((s, i) => {
      if (!s || !s.file) return;
      const w = number(s.width, s.w || 90);
      add("sticker", s, w, number(s.height, s.h || w), number(s.x, 0), number(s.y, 0), layer(s, 20 + i));
    });
    (media?.photos || []).forEach((p, i) => {
      if (!p || (!p.file && !p.url)) return;
      const w = p.width > 0 ? p.width : 160;
      add("photo", p, w, p.height > 0 ? p.height : Math.round((w * 845) / 648), number(p.x, 80), number(p.y, 90), layer(p, 20 + letter.stickers.length + i));
    });
    if (media?.voice) {
      const v = media.voice;
      const w = v.width >= 150 ? v.width : 220;
      add("voice", v, w, v.height > 0 ? v.height : Math.round((w * 210) / 470), number(v.x, W - w - 24), number(v.y, 30), layer(v, 20));
    }
    return things.sort((a, b) => a.z - b.z || a.order - b.order);
  }

  /* ---------- sheets ---------- */

  /* [{ from, to, shift, height }]: which part of the letter each sheet holds. */
  function divide(lines, things, height, foot) {
    if (height <= ONE_SHEET) return [{ from: -Infinity, to: Infinity, shift: 0, height }];
    const all = [...lines, ...things].sort((a, b) => a.top - b.top);
    const end = Math.max(...all.map((i) => i.bottom));
    const clean = (y, items) => !items.some((i) => i.top < y - 0.5 && i.bottom > y + 0.5);
    const ends = (items) => items.map((i) => i.bottom).sort((a, b) => a - b);
    const sheets = [];
    let from = 0;
    while (sheets.length < 60) {
      const first = sheets.length === 0;
      const room = first ? SHEET - foot : SHEET - foot - TOP;
      const shift = first ? 0 : TOP - from;
      if (end <= from + room + 1) {
        sheets.push({ from, to: Infinity, shift, height: SHEET });
        break;
      }
      const places = ends(all).filter((y) => y > from + 1 && clean(y, all));
      let cut = places.filter((y) => y <= from + room).pop();
      // things piled over each other: a longer sheet, rather than one cut in two
      const most = cut ? 2.2 : 5; // 5 is about as tall as a phone can draw
      if (!cut || cut < from + room * 0.35) cut = places.find((y) => y > from + room && y <= from + room * most) || cut;
      // nothing but a pile for pages on end: then at least never through a line
      if (!cut) cut = ends(lines).filter((y) => y > from + 1 && y <= from + room && clean(y, lines)).pop() || from + room;
      sheets.push({ from, to: cut, shift, height: Math.max(SHEET, Math.ceil(cut - from + foot + (first ? 0 : TOP))) });
      const rest = all.filter((i) => i.bottom > cut + 0.5);
      if (!rest.length) break;
      from = Math.max(cut, Math.min(...rest.map((i) => i.top)));
    }
    return sheets;
  }

  /* ---------- drawing ---------- */

  function drawPaper(ctx, paper, middle, height) {
    if (height <= 601) { ctx.drawImage(paper, 0, 0, W, 600); return; }
    for (let y = PIECE; y < height; y += 200) ctx.drawImage(middle, 0, y, W, 200.5);
    const ratio = paper.naturalHeight / 600;
    const piece = PIECE * ratio;
    ctx.drawImage(paper, 0, 0, paper.naturalWidth, piece, 0, 0, W, PIECE);
    ctx.drawImage(paper, 0, paper.naturalHeight - piece, paper.naturalWidth, piece, 0, height - PIECE, W, PIECE);
  }

  function drawPhoto(ctx, thing) {
    const { w, h, photo, frame, box } = thing;
    const [left, top, wide, high] = box.map((n, i) => (n / 100) * (i % 2 ? h : w));
    const fill = Math.max(wide / photo.naturalWidth, high / photo.naturalHeight); // object-fit: cover
    const sw = wide / fill;
    const sh = high / fill;
    ctx.drawImage(photo, (photo.naturalWidth - sw) / 2, (photo.naturalHeight - sh) / 2, sw, sh, left, top, wide, high);
    ctx.drawImage(frame, 0, 0, w, h);
  }

  /* A name in one line, or two when it does not fit. */
  function wrapName(ctx, name, width) {
    if (ctx.measureText(name).width <= width) return [name];
    const letters = [...name];
    let fit = letters.length;
    while (fit > 1 && ctx.measureText(letters.slice(0, fit).join("")).width > width) fit--;
    const gap = letters.slice(0, fit + 1).lastIndexOf(" ");
    const at = gap > 0 ? gap : fit;
    let rest = letters.slice(at).join("").trim();
    if (ctx.measureText(rest).width > width) {
      while (rest && ctx.measureText(`${rest}…`).width > width) rest = [...rest].slice(0, -1).join("");
      rest += "…";
    }
    return [letters.slice(0, at).join("").trim(), rest];
  }

  function drawVoice(ctx, thing) {
    const { w, h, image, s } = thing;
    ctx.drawImage(image, 0, 0, w, h);
    const { drawn } = sizes();
    ctx.fillStyle = "#861419";
    const title = (s.name || "").trim() || "Voice note";
    const size = [...title].length > 15 ? 14 : 16;
    ctx.font = `${size * drawn}px 'Libre Caslon Condensed', Georgia, serif`;
    const name = wrapName(ctx, title, w * 0.59 - 38);
    const drop = name.length > 1 ? 8 : 0; // two lines of name push the time down
    name.forEach((part, i) => ctx.fillText(part, w * 0.36, h / 2 - 1 - drop + i * size * 1.1));
    const time = DigiLetter.formatVoiceSeconds(s.duration);
    ctx.fillStyle = "rgba(43, 29, 20, 0.75)";
    ctx.font = `${10 * drawn}px 'Special Elite', 'Courier New', monospace`;
    if (time) ctx.fillText(time, w * 0.36, h / 2 + 14 + drop);
  }

  async function pages(letter, media) {
    const { host, surface, ink } = layOut(letter, media);
    try {
      const style = getComputedStyle(ink);
      await Promise.all([
        document.fonts?.load(`${style.fontSize} ${style.fontFamily}`, letter.text || "a"),
        media?.voice && document.fonts?.load("16px 'Libre Caslon Condensed'"),
        media?.voice && document.fonts?.load("10px 'Special Elite'"),
      ]).catch(() => {});
      const origin = surface.getBoundingClientRect();
      const { lines } = readLines(ink, origin);
      const things = readThings(letter, media);
      const scrolls = letter.layout === "shared-scroll";
      const lowest = Math.max(0, ...lines.map((l) => l.bottom));
      const foot = TOP + DigiHand.roomBelow(letter.paper, letter.createdAt); // empty paper under the writing
      const height = scrolls ? Math.ceil(surface.offsetHeight) : lowest <= 600 ? 600 : Math.ceil(lowest + TOP + 40);
      const colour = style.color;

      const [paper, middle] = await Promise.all([
        picture(assetUrl(letter.paper)), picture(assetUrl(DigiLetter.middlePaper(letter.paper))),
        ...things.map(async (t) => {
          if (t.kind === "sticker") t.image = await picture(assetUrl(t.s.file)).catch(() => null);
          else if (t.kind === "voice") t.image = await picture(assetUrl("assets/ui/voice-tag.webp"));
          else {
            const kind = DigiFrames.FRAMES[DigiFrames.key(t.s.frame)];
            t.box = kind.box;
            [t.photo, t.frame] = await Promise.all([picture(t.s.file || t.s.url), picture(kind.src)]);
          }
        }),
      ]);

      const made = [];
      for (const sheet of divide(lines, things, height, foot)) {
        const canvas = document.createElement("canvas");
        canvas.width = W * SHARP;
        canvas.height = Math.round(sheet.height * SHARP);
        const ctx = canvas.getContext("2d");
        ctx.scale(SHARP, SHARP);
        ctx.imageSmoothingQuality = "high";
        drawPaper(ctx, paper, middle, sheet.height);
        const here = (item) => item.bottom > sheet.from + 0.5 && item.top < sheet.to - 0.5;
        ctx.fillStyle = colour;
        for (const line of lines) {
          if (!here(line)) continue;
          ctx.font = line.font;
          ctx.fillText(line.text, line.x, line.y + sheet.shift);
        }
        for (const thing of things) {
          if (!here(thing) || (thing.kind === "sticker" && !thing.image)) continue;
          ctx.save();
          ctx.translate(thing.x + thing.w / 2, thing.y + sheet.shift + thing.h / 2);
          ctx.rotate(thing.turn);
          ctx.translate(-thing.w / 2, -thing.h / 2);
          if (thing.kind === "photo") drawPhoto(ctx, thing);
          else if (thing.kind === "voice") drawVoice(ctx, thing);
          else {
            const seen = thing.s.opacity;
            if (seen >= 0.2 && seen < 1) ctx.globalAlpha = seen;
            if (window.DigiTape?.is(thing.s.file)) DigiTape.draw(ctx, thing.image, thing.s.file, thing.w, thing.h);
            else ctx.drawImage(thing.image, 0, 0, thing.w, thing.h);
          }
          ctx.restore();
        }
        const blob = await new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.92));
        if (!blob) throw new Error("This browser could not make the picture");
        made.push({ blob, width: canvas.width, height: canvas.height });
        canvas.width = canvas.height = 0; // phones have little room for these
      }
      return made;
    } finally {
      host.remove();
    }
  }

  /* ---------- the voice note ---------- */

  /* An .m4a plays everywhere as it is. Other recordings (Chrome, Firefox) do not open
     on every phone, so they are saved as a plain .wav. */
  async function voice(note) {
    if (/mp4|aac|m4a/.test(note.mime || note.blob.type)) return { blob: new Blob([note.blob], { type: "audio/mp4" }), ext: "m4a" };
    try {
      const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      const data = await note.blob.arrayBuffer();
      const heard = await new Promise((done, fail) => new Offline(1, 1, 24000).decodeAudioData(data, done, fail));
      const size = heard.length;
      const bytes = new DataView(new ArrayBuffer(44 + size * 2));
      const put = (at, word) => [...word].forEach((c, i) => bytes.setUint8(at + i, c.charCodeAt(0)));
      put(0, "RIFF"); bytes.setUint32(4, 36 + size * 2, true); put(8, "WAVEfmt ");
      bytes.setUint32(16, 16, true); bytes.setUint16(20, 1, true); bytes.setUint16(22, 1, true);
      bytes.setUint32(24, heard.sampleRate, true); bytes.setUint32(28, heard.sampleRate * 2, true);
      bytes.setUint16(32, 2, true); bytes.setUint16(34, 16, true); put(36, "data"); bytes.setUint32(40, size * 2, true);
      const channels = Array.from({ length: heard.numberOfChannels }, (_, i) => heard.getChannelData(i));
      for (let i = 0; i < size; i++) {
        const level = channels.reduce((sum, c) => sum + c[i], 0) / channels.length;
        bytes.setInt16(44 + i * 2, Math.max(-1, Math.min(1, level)) * 32767, true);
      }
      return { blob: new Blob([bytes.buffer], { type: "audio/wav" }), ext: "wav" };
    } catch {
      return { blob: note.blob, ext: /ogg/.test(note.mime || "") ? "ogg" : "webm" };
    }
  }

  /* ---------- saving ---------- */

  const $ = (id) => document.getElementById(id);
  let addresses = [];
  let turn = 0;

  function fileName(letter, what) {
    const from = (window.DigiStage?.names(letter).from || "").replace(/[\\/:*?"<>|\p{Cc}]/gu, " ").replace(/\s+/g, " ").trim();
    return `${what}${from ? ` from ${from}` : ""}`;
  }

  function download(file, address) {
    const a = document.createElement("a");
    a.href = address;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  /* On an iPhone or iPad a download disappears into Files, while the share sheet
     offers "Save Image", which goes to Photos. Everywhere else: a download. */
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  async function save(files, places) {
    if (apple && navigator.canShare?.({ files })) {
      try {
        await navigator.share({ files });
        return true;
      } catch (err) {
        if (err.name === "AbortError") return false; // closed without saving
      }
    }
    for (let i = 0; i < files.length; i++) {
      if (i) await new Promise((r) => setTimeout(r, 350)); // browsers drop downloads that come at once
      download(files[i], places[i]);
    }
    return true;
  }

  function close() {
    turn++;
    $("keep-box")?.classList.add("hidden");
    addresses.forEach((a) => URL.revokeObjectURL(a));
    addresses = [];
    $("keep-pages")?.replaceChildren();
  }

  /* the whole box if it fits on the screen, otherwise from its title down */
  function bringIntoView(box) {
    box.scrollIntoView({
      block: box.offsetHeight <= window.innerHeight ? "nearest" : "start",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }

  async function open(letter, media) {
    close();
    const mine = turn;
    const [box, title, note, list, saveBtn, voiceBtn] = ["keep-box", "keep-title", "keep-note", "keep-pages", "keep-save", "keep-voice"].map($);
    title.textContent = "Making your copy";
    note.textContent = "";
    saveBtn.classList.add("hidden");
    voiceBtn.classList.add("hidden");
    box.classList.remove("hidden");
    title.focus({ preventScroll: true });
    bringIntoView(box);
    let sheets;
    try {
      sheets = await pages(letter, media);
    } catch (err) {
      console.warn("DigiLetters: the copy could not be made", err);
      if (mine !== turn) return;
      title.textContent = "That didn’t work";
      note.textContent = "The copy could not be made. Check your connection and tap “Keep this letter” again.";
      return;
    }
    if (mine !== turn) return;
    const many = sheets.length > 1;
    const files = sheets.map((s, i) => new File([s.blob], `${fileName(letter, "Letter")}${many ? `, page ${i + 1}` : ""}.jpg`, { type: "image/jpeg" }));
    const places = files.map((f) => URL.createObjectURL(f));
    addresses.push(...places);
    list.classList.toggle("is-one", !many);
    list.classList.toggle("is-many", sheets.length > 4);
    sheets.forEach((sheet, i) => {
      const item = document.createElement("li");
      const img = document.createElement("img");
      img.src = places[i];
      img.width = sheet.width;
      img.height = sheet.height;
      img.alt = many ? `Page ${i + 1} of ${sheets.length}` : "Your copy of the letter";
      item.appendChild(img);
      list.appendChild(item);
    });
    title.textContent = "Yours to keep";
    const help = matchMedia("(pointer: coarse)").matches ? " If nothing saves, hold your finger on the picture." : "";
    note.textContent = `It stays with you after the link stops working.${help}`;
    saveBtn.textContent = many ? `Save all ${sheets.length} pages` : "Save the picture";
    saveBtn.classList.remove("hidden");
    saveBtn.onclick = async () => {
      saveBtn.disabled = true;
      const saved = await save(files, places);
      saveBtn.disabled = false;
      if (saved && mine === turn) note.textContent = `Saved.${help}`;
    };
    if (media?.voice?.blob) {
      let ready = null;
      voiceBtn.classList.remove("hidden");
      // prepared now, so that a tap can save it straight away
      ready = voice(media.voice).then(({ blob, ext }) => {
        const file = new File([blob], `${fileName(letter, (media.voice.name || "").trim() || "Voice note")}.${ext}`, { type: blob.type });
        const place = URL.createObjectURL(file);
        if (mine === turn) addresses.push(place); else URL.revokeObjectURL(place);
        return { file, place };
      });
      voiceBtn.onclick = async () => {
        const { file, place } = await ready;
        await save([file], [place]);
      };
    }
    bringIntoView(box);
  }

  window.DigiKeep = { pages, voice, divide, open, close };
})();
