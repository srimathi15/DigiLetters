/*
 * Copies only the files the live site needs into dist/, which is what
 * Netlify publishes. Keeps node_modules, notes, rules and config off the web.
 * Run by `npm run build` (after the CSS is built). Plain Node, no packages.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "dist");

const FILES = [
  // pages
  "index.html", "about.html", "templates.html", "write.html", "seal.html", "view.html", "404.html",
  // browser scripts
  "asset-url.js", "sound.js", "home.js", "lines.js", "script.js", "handwriting.js", "writing.js", "sticker-canvas.js", "sticker-picker.js", "letter-render.js", "stage-common.js",
  "seal.js", "view.js", "keep.js", "letter-store.js", "firebase.js", "media-draft.js", "media-tools.js",
  "photo-frames.js", "tape.js",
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
/* Every address of a file in assets/ gets this release's version, so a browser
   never mixes art it kept from an earlier release with the new pages. */
const listFiles = (dir) => fs.readdirSync(dir, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? listFiles(path.join(dir, e.name)) : [path.join(dir, e.name)])).sort();
const hash = crypto.createHash("sha1");
for (const folder of FOLDERS) {
  for (const file of listFiles(path.join(ROOT, folder))) hash.update(path.relative(ROOT, file)).update(fs.readFileSync(file));
}
const version = hash.digest("hex").slice(0, 8);
const rewrite = (file, change) => {
  const at = path.join(OUT, file);
  const before = fs.readFileSync(at, "utf8");
  const after = change(before);
  if (after === before) throw new Error(`No version was added to ${file}`);
  fs.writeFileSync(at, after);
};
const cssUrls = (s) => s.replace(/url\((["']?)(?!data:|#|https?:)([^"')?#]+)\1\)/g, `url($1$2?v=${version}$1)`);
for (const page of FILES.filter((f) => f.endsWith(".html"))) {
  rewrite(page, (s) => cssUrls(s).replace(/\b(src|href)="(\/?assets\/[^"?#]+)"/g, `$1="$2?v=${version}"`));
}
rewrite("src/output.css", cssUrls);
rewrite("assets/fonts/fonts.css", cssUrls);
rewrite("asset-url.js", (s) => s.replace('VERSION = ""', `VERSION = "${version}"`));

/* The code and the styles too: each address carries the version of the code, so a
   browser can keep it for good and still gets a new release at once. */
const CODE = FILES.filter((f) => f.endsWith(".js") || f.endsWith(".css"));
const codeHash = crypto.createHash("sha1").update(version);
for (const file of CODE) codeHash.update(file).update(fs.readFileSync(path.join(OUT, file)));
const codeVersion = codeHash.digest("hex").slice(0, 8);
const names = CODE.map((f) => f.replace(/[.\/]/g, "\\$&")).join("|");
for (const page of FILES.filter((f) => f.endsWith(".html"))) {
  rewrite(page, (s) => s.replace(new RegExp(`\\b(src|href)="(\\/?(?:${names}))"`, "g"), `$1="$2?v=${codeVersion}"`));
}
for (const file of CODE.filter((f) => f.endsWith(".js"))) {
  const at = path.join(OUT, file);
  fs.writeFileSync(at, fs.readFileSync(at, "utf8").replace(new RegExp(`(from |import\\()"(\\.\\/(?:${names}))"`, "g"), `$1"$2?v=${codeVersion}"`));
}
fs.writeFileSync(path.join(OUT, "_headers"), CODE.map((f) => `/${f}\n  Cache-Control: public, max-age=31536000, immutable\n`).join(""));

console.log(`dist/ version ${version}, code ${codeVersion}`);
console.log(`dist/ ready: ${FILES.length} files + ${FOLDERS.join(", ")}`);
