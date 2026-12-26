/* The picture a chat app shows for a letter's link: the front of that envelope,
 * with its colour, stamp and names. Address: /preview/<letter id>.jpg
 *
 * It asks the database for four fields only (envelope, seal, to, from) and never
 * for the letter itself. The rules decide, as for everyone else: a letter that is
 * missing or past 30 days is refused. Anything unexpected gives the plain
 * "For you" envelope, so a link never comes without a picture.
 */
import fs from "node:fs";
import path from "node:path";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import hbModule from "harfbuzzjs/hb.js";
import hbWrap from "harfbuzzjs/hbjs.js";
import jpeg from "jpeg-js";

const LETTERS = "https://firestore.googleapis.com/v1/projects/digiletters-ed886/databases/(default)/documents/letters/";
const FIELDS = ["envelope", "seal", "to", "from"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const INK = { kraft: ["#2b1d14", "#8a1a1c"], ivory: ["#2b1d14", "#8a1a1c"], sage: ["#fdf6e8", "#fdf6e8"] }; // name, "To"
const SEALS = ["red-floral", "quill", "gold-wheat", "green-moon"];
const WIDTH = 1200;
const HEIGHT = 630;
const MIDDLE = WIDTH / 2;
const ROOM = 560; // widest line: inside the middle 630 x 630 square
const SENT_WIDTH = 960; // 960 x 504 as sent (also in letter-link.js and view.html): loads faster

const read = (file) => {
  for (const root of [process.env.LAMBDA_TASK_ROOT, process.cwd()]) {
    if (root && fs.existsSync(path.join(root, file))) return fs.readFileSync(path.join(root, file));
  }
  throw new Error(`missing ${file}`);
};

/* HarfBuzz (what browsers use) places the letters, so joined scripts such as Tamil
   and Hindi come out right; Resvg only paints the finished shapes. */
let tools = null;
const prepare = () => (tools ??= (async () => {
  const [hb] = await Promise.all([
    hbModule({ wasmBinary: read("node_modules/harfbuzzjs/hb.wasm") }).then(hbWrap),
    initWasm(read("node_modules/@resvg/resvg-wasm/index_bg.wasm")),
  ]);
  const load = (name, size) => {
    const face = hb.createFace(hb.createBlob(read(`netlify/preview/${name}.ttf`)), 0);
    return { font: hb.createFont(face), unit: size / face.upem };
  };
  return {
    hb,
    // the Noto letters are drawn a little smaller, to sit well beside the script
    latin: [load("pinyon-script", 1), load("libre-caslon-text", 0.72)],
    tamil: [load("noto-serif-tamil", 0.72)],
    hindi: [load("noto-serif-devanagari", 0.72)],
  };
})());

const TAMIL = "\\u0B80-\\u0BFF";
const HINDI = "\\u0900-\\u097F";
const PARTS = new RegExp(`([${TAMIL}\\u200C\\u200D]+(?: +[${TAMIL}\\u200C\\u200D]+)*|[${HINDI}\\u200C\\u200D]+(?: +[${HINDI}\\u200C\\u200D]+)*)`);

/* One line of writing at size 1: { shapes, width }, or null when we have no letters
   for it (better no name than empty boxes). */
function write(kit, words) {
  const shapes = [];
  let x = 0;
  for (const part of words.split(PARTS).filter(Boolean)) {
    const fonts = new RegExp(`[${TAMIL}]`).test(part) ? kit.tamil : new RegExp(`[${HINDI}]`).test(part) ? kit.hindi : kit.latin;
    let done = false;
    for (const { font, unit } of fonts) {
      const buffer = kit.hb.createBuffer();
      buffer.addText(part);
      buffer.guessSegmentProperties();
      kit.hb.shape(font, buffer);
      const glyphs = buffer.json();
      buffer.destroy();
      if (glyphs.some((g) => g.g === 0)) continue;
      for (const g of glyphs) {
        const d = font.glyphToPath(g.g);
        if (d) shapes.push(`<path transform="translate(${x + g.dx * unit} ${-g.dy * unit}) scale(${unit} ${-unit})" d="${d}"/>`);
        x += g.ax * unit;
      }
      done = true;
      break;
    }
    if (!done) return null;
  }
  return shapes.length ? { shapes: shapes.join(""), width: x } : null;
}

/* The words on up to three lines, as large as they can be: { lines, px }. */
function largest(kit, words) {
  const all = words.split(" ");
  let best = null;
  const attempt = (lines) => {
    const drawn = lines.map((l) => write(kit, l.join(" ")));
    const px = Math.min(220, ROOM / Math.max(...drawn.map((d) => d.width)), 300 / drawn.length);
    if (!best || px > best.px * 1.08) best = { lines: drawn, px }; // fewer lines when it is close
  };
  attempt([all]);
  for (let a = 1; a < all.length; a++) attempt([all.slice(0, a), all.slice(a)]);
  for (let a = 1; a < all.length - 1; a++) {
    for (let b = a + 1; b < all.length; b++) attempt([all.slice(0, a), all.slice(a, b), all.slice(b)]);
  }
  return best;
}

/* Emoji are left out; the length limit is the same as everywhere else. */
const plain = (value) => (typeof value === "string" ? value : "")
  .replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\u{1F1E6}-\u{1F1FF}\uFE0F\u20E3]/gu, "")
  .replace(/(?<![\u0900-\u097F\u0B80-\u0BFF])\u200D/g, "")
  .replace(/[\p{Cc}\s]+/gu, " ").trim().slice(0, 40).trim();

/** The JPEG for { envelope, seal, to, from }. */
export async function draw(letter) {
  const kit = await prepare();
  const colour = INK[letter.envelope] ? letter.envelope : "kraft";
  const seal = SEALS.includes(letter.seal) ? letter.seal : "red-floral";
  const [ink, label] = INK[colour];
  /* Chat apps often show only the middle square, so all writing stays inside it.
     The name takes one, two or three lines, whichever lets it be largest. */
  const name = plain(letter.to);
  const to = largest(kit, write(kit, name) ? name : "For you");
  const named = write(kit, name);
  const line = (shape, fill, px, y, x = MIDDLE - (shape.width * px) / 2) =>
    `<g fill="${fill}" transform="translate(${x} ${y}) scale(${px})">${shape.shapes}</g>`;
  const step = to.px * 1.02;
  const base = (named ? 338 : 330) + to.px * 0.3 - ((to.lines.length - 1) * step) / 2;
  const writing = to.lines.map((l, n) => line(l, ink, to.px, base + n * step));
  if (named) writing.push(line(write(kit, "To"), label, 104, 142));
  const from = write(kit, plain(letter.from));
  if (from) {
    const word = write(kit, "From ");
    const px = Math.min(68, ROOM / (word.width * 0.8 + from.width));
    const left = MIDDLE - ((word.width * 0.8 + from.width) * px) / 2;
    writing.push(line(word, label, px * 0.8, 568, left), line(from, ink, px, 568, left + word.width * 0.8 * px));
  }
  const paper = read(`netlify/preview/${colour}-${seal}.jpg`).toString("base64");
  const drawing = new Resvg(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}">` +
    `<image href="data:image/jpeg;base64,${paper}" width="${WIDTH}" height="${HEIGHT}" image-rendering="optimizeSpeed"/>${writing.join("")}</svg>`,
    { font: { loadSystemFonts: false }, fitTo: { mode: "width", value: SENT_WIDTH } });
  const image = drawing.render();
  const jpg = jpeg.encode({ data: image.pixels, width: image.width, height: image.height }, 80).data;
  image.free();
  drawing.free();
  return jpg;
}

async function outside(id) {
  const mask = FIELDS.map((f) => `mask.fieldPaths=${f}`).join("&");
  const answer = await fetch(`${LETTERS}${id}?${mask}`, { signal: AbortSignal.timeout(3000) });
  if (!answer.ok) return null;
  const { fields } = await answer.json();
  return Object.fromEntries(FIELDS.map((f) => [f, fields?.[f]?.stringValue]));
}

const send = (body, seconds) => new Response(body, {
  headers: {
    "Content-Type": "image/jpeg",
    "Cache-Control": `public, max-age=${seconds}`,
    "Netlify-CDN-Cache-Control": `public, durable, max-age=${seconds}`,
    "X-Robots-Tag": "noindex",
  },
});

export default async (request) => {
  const id = new URL(request.url).pathname.replace(/^\/preview\//, "").replace(/\.jpg$/, "");
  try {
    // asked by seal.js while the names are written: one practice drawing (the first is
    // the slow one) and an open line to the database, without reading anything from it
    if (id === "wake") {
      await Promise.all([
        draw({ to: "Dear you", from: "DigiLetters" }),
        fetch(new URL("/", LETTERS), { method: "HEAD", signal: AbortSignal.timeout(2000) }).catch(() => {}),
      ]);
      return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    }
    const letter = UUID.test(id) ? await outside(id) : null;
    if (letter) return send(await draw(letter), 86400);
  } catch (err) {
    console.error("letter-picture:", err.name); // never the letter's ID
  }
  return send(read("assets/ui/link-letter-2.jpg"), 300);
};

export const config = { path: "/preview/:file" };
