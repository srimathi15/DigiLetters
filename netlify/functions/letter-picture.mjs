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
  const to = write(kit, plain(letter.to));
  const from = write(kit, plain(letter.from));
  const [ink, label] = INK[colour];
  /* "To Meera" on one line, as large as the name allows */
  const line = (word, name, size, room, x, y, centred) => {
    const small = word ? write(kit, `${word} `) : null;
    const lead = small ? small.width * 0.72 : 0;
    const px = Math.min(size, room / (lead + name.width));
    const left = centred ? x - ((lead + name.width) * px) / 2 : x;
    return `<g transform="translate(${left} ${y}) scale(${px})">` +
      (small ? `<g fill="${label}" transform="scale(0.72)">${small.shapes}</g>` : "") +
      `<g fill="${ink}" transform="translate(${lead} 0)">${name.shapes}</g></g>`;
  };
  const paper = read(`netlify/preview/${colour}-${seal}.jpg`).toString("base64");
  const drawing = new Resvg(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}">` +
    `<image href="data:image/jpeg;base64,${paper}" width="${WIDTH}" height="${HEIGHT}"/>` +
    (from ? line("From", from, 84, 760, 64, 128, false) : "") +
    line(to ? "To" : "", to || write(kit, "For you"), 220, 1040, WIDTH / 2, 438, true) +
    "</svg>", { font: { loadSystemFonts: false } });
  const image = drawing.render();
  const jpg = jpeg.encode({ data: image.pixels, width: image.width, height: image.height }, 86).data;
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
    const letter = UUID.test(id) ? await outside(id) : null;
    if (letter) return send(await draw(letter), 86400);
  } catch (err) {
    console.error("letter-picture:", err.name); // never the letter's ID
  }
  return send(read("assets/ui/link-letter.jpg"), 300);
};

export const config = { path: "/preview/:file" };
