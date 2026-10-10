# DigiLetters

A whimsical web app: write a digital letter, decorate it with stickers/
photos/audio, seal it, get a shareable link. Recipient opens an animated
vintage envelope. No login, ever.

## Stack
- HTML5 + Tailwind CSS v3
- Vanilla JavaScript, no framework
- interact.js: drag/resize/rotate for stickers and photos
- GSAP: seal-crack, envelope-open, letter-slide animations
- MediaRecorder API: in-browser voice recording
- Firebase Firestore on the free Spark plan (Option A): letter documents only.
  No Storage, no Auth, no Analytics. Firestore Lite 13.0.0 from the gstatic CDN.
- Hosting: Netlify or Vercel, auto-deploy from GitHub

## Build command
npm run build:css   (Tailwind watcher, must be running during dev)
Always test through Live Server (http://), never by opening files directly.

## Aesthetic
Vintage, candlelit, botanical, parchment textures. Warm ambers, soft
shadows. Handwritten/typewriter font pairing. Never sterile or corporate.
- Headings: Cormorant Garamond (`font-display`)
- Interface text and buttons: Special Elite (`font-type`)
- Letter fonts: Caveat, Homemade Apple, Shadows Into Light, Kalam,
  Dancing Script, Cedarville Cursive, La Belle Aurore
- Colours live in tailwind.config.js (parch, cream, tan, brass, walnut,
  desk, ink, oxblood, rose, sage)

## Styling rules
- Use Tailwind utility classes in the HTML.
- A small set of shared classes lives in src/input.css (`.site-header`,
  `.site-logo`, `.panel`, `.eyebrow`, `.btn`, `.btn-primary`, `.btn-dark`,
  `.tool-btn`, `.font-choice`, `.letter-ink`, and the desk background on
  `body`). Reuse them; add new shared classes
  there only when several pages need the same look.
- All fonts are self-hosted in assets/fonts and loaded by
  assets/fonts/fonts.css. Do not add Google Fonts links.
- Every page has the same <head> block (viewport, favicon, fonts.css,
  src/output.css) and the same site header.

## Rules
- No accounts/auth anywhere, ever.
- Every letter = one Firestore document in `letters`, keyed by a random v4 UUID
  (newLetterId() in letter-store.js; it also works on plain http over Wi-Fi).
- Never introduce React/Vue/any framework. Stay vanilla JS.
- Mobile-first responsive design always.
- Keep each page under 1.5 MB on first load. Compress new PNGs
  (pngquant) and size images close to how big they are shown.
- Tailwind scans ./*.html, ./*.js and ./src/**/*.{html,js}. Classes added
  from JavaScript must be written out in full so Tailwind can find them.

## The letter
- The letter is always 500 x 600 "letter pixels" (#letter-canvas). On small
  screens it is scaled with a CSS transform by sticker-canvas.js
  (canvas.dataset.scale). Any pointer maths must divide screen pixels by
  that scale. Saved sticker positions (localStorage `letterStickers`) are in
  letter pixels, so a letter looks the same on every screen.
- Handwriting: `.letter-ink` plus one font class (font-caveat, font-apple,
  font-shadows, font-kalam, font-dancing, font-cedarville, font-aurore).
  Each font has its own size and line height in src/input.css. Default is
  font-caveat. Saved in localStorage `selectedFont`.
- Other saved keys: `selectedTemplate` (paper path), `letterDraft` (text).
- letter-render.js (`DigiLetter.readLetter()`, `DigiLetter.renderLetter(el)`)
  draws a saved letter exactly as on the desk. Use it anywhere a finished
  letter is shown (seal page now, recipient page in Phase 6).

## The seal page
- The stage is 1200 x 1900 stage pixels, scaled to fit (seal.js). Letter at
  the top (500 x 600 at 1.3x), envelope art (1200 x 1200) at y 700. Envelope
  points come from assets/envelope/geometry.json plus 700.
- GSAP animations: seal (fold, slide in, flap, wax press, settle; about
  4.2 s) and unseal (the same in reverse, about 5 s, then the desk fades in).
  Reduced motion uses quick fades. Sounds play only after a tap.
- Saved keys: `envelopeColour` (kraft, ivory, sage), `sealDesign`
  (red-floral, quill, gold-wheat, green-moon), `letterSealed`, `soundOn`.
- Any edit on the desk or a new paper removes `letterSealed`
  (markEdited in script.js).

## Firebase
- Project `digiletters-ed886`, Firestore database in `asia-south1` (Mumbai).
- firebase.js is the only file with the config. The config is public by design;
  firestore.rules is what protects the data.
- letter-store.js: `saveLetter(record)` returns the new ID, `loadLetter(id)`
  returns the letter or null, `readSendable()` builds the record from this
  device. Errors have a `code`: offline, timeout, refused, invalid, failed.
- Record (version 1): v, text (max 5000), font, paper, stickers (max 30, each
  file, name, x, y, width, height, rotation), envelope, seal, createdAt
  (server time). cleanLetter() whitelists every field before saving and again
  after loading, so a hand-made record can never inject other images or fonts.
- firestore.rules: create once with exactly that shape, get by ID, never list,
  update or delete. The record shape in letter-store.js and firestore.rules
  must change together; republish the rules in the console after any change.
- Letters are never edited. Editing after sending makes a new letter and link.
- Seal page "Get the link" (seal.js, send and share): saves once, then shows
  the link `view.html?id=<id>` with Copy (clipboard, or select + copy on plain
  http) and Share (only where navigator.share exists). localStorage
  `sentLetter` = {id, fingerprint, sentAt}; the same link is shown again only
  while the letter, envelope and seal still match the fingerprint.
- A second tap never sends twice. Failures show a calm message plus Try
  again, and the letter stays on the device.
- The write page textarea has maxlength 5000 to match the rules.
- On localhost / 127.0.0.1 the panel shows a note that the link only opens on
  this computer. To test on a phone, open the site on the phone at the
  computer's Wi-Fi address (for example http://192.168.31.154:5500).
- Before release (Phase 8): restrict the API key to the live domain in Google
  Cloud console (HTTP referrers), consider App Check, delete test letters.

## Assets
- assets/templates: 6 letter papers (Paper-*.jpg)
- assets/stickers: sticker library, listed in stickers.json
- assets/envelope/{kraft,ivory,sage}: envelope layers + geometry.json
- assets/seal: 4 wax seals, each whole + two cracked halves
- assets/ui: desk background, icons/ (128 px), logo-seal.png (header logo),
  photo frame, voice tag, hero,
  favicons, link previews, "letter not found" envelopes
- assets/sounds: paper-slide-in/out, wax-press, wax-crack (CC0)
- assets/fonts: woff2 files, fonts.css, licences
