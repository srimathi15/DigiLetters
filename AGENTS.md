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
- Firebase Firestore: letter documents (Storage only if photos/voice are enabled)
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
- Every letter = one Firestore document, keyed by crypto.randomUUID().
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
