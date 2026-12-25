/*
 * Copies only the files the live site needs into dist/, which is what
 * Netlify publishes. Keeps node_modules, notes, rules and config off the web.
 * Run by `npm run build` (after the CSS is built). Plain Node, no packages.
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "dist");

const FILES = [
  // pages
  "index.html", "about.html", "templates.html", "write.html", "seal.html", "view.html", "404.html",
  // browser scripts
  "home.js", "script.js", "sticker-canvas.js", "sticker-picker.js", "letter-render.js", "stage-common.js",
  "seal.js", "view.js", "letter-store.js", "firebase.js", "media-draft.js", "media-tools.js",
  "photo-frames.js",
  // styles and indexing
  "src/output.css", "robots.txt", "sitemap.xml",
];
const FOLDERS = ["assets"];

fs.rmSync(OUT, { recursive: true, force: true });
for (const file of FILES) {
  const from = path.join(ROOT, file);
  if (!fs.existsSync(from)) throw new Error(`Missing file for the live site: ${file}`);
  fs.mkdirSync(path.dirname(path.join(OUT, file)), { recursive: true });
  fs.copyFileSync(from, path.join(OUT, file));
}
for (const folder of FOLDERS) {
  fs.cpSync(path.join(ROOT, folder), path.join(OUT, folder), { recursive: true });
}
console.log(`dist/ ready: ${FILES.length} files + ${FOLDERS.join(", ")}`);
