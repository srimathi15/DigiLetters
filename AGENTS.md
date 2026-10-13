# DigiLetters

A whimsical web app: write a digital letter, decorate it with stickers,
seal it, get a shareable link. Recipient opens an animated vintage
envelope. No login, ever.
Planned, NOT built yet: photos (polaroid frames), one voice recording per
letter, and real deletion of letters after 30 days. Do not describe these
as available anywhere on the site until they work.

## Stack
- HTML5 + Tailwind CSS v3
- Vanilla JavaScript, no framework
- interact.js 1.10.28: drag/resize/rotate for stickers (self-hosted,
  assets/vendor/interactjs, MIT licence file kept)
- GSAP 3.15.0: seal, unseal and opening animations (self-hosted,
  assets/vendor/gsap, GreenSock no-charge licence notice kept in the file)
  Versions and licences: assets/vendor/README.md. No other script CDNs.
- Firebase Firestore on the free Spark plan: letter documents only.
  No Storage, no Auth, no Analytics. Firestore Lite 13.0.0 from the gstatic CDN.
  Never turn on billing (Blaze).
- Hosting: Netlify (free), from the private GitHub repo. netlify.toml is
  ready; the Netlify project is not created yet.

## Build commands
- npm run build:css   Tailwind watcher for development. Never use it on Netlify.
- npm run build       Finite build for Netlify: minified CSS, then
  scripts/copy-public.js copies the public files into dist/ (published).
  A new page or browser script must be added to the FILES list there.
Always test through Live Server (http://), never by opening files directly.
The repository stays private. No public source-code link.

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
  `.site-logo`, `.nav-link`, `.quiet-link`, `.site-footer`, `.about-letter`, `.panel`, `.eyebrow`, `.btn`, `.btn-primary`, `.btn-dark`,
  `.tool-btn`, `.font-choice`, `.letter-ink`, and the desk background on
  `body`). Reuse them; add new shared classes
  there only when several pages need the same look.
- All fonts are self-hosted in assets/fonts and loaded by
  assets/fonts/fonts.css. Do not add Google Fonts links.
- Every page has the same <head> block (viewport, favicon, fonts.css,
  src/output.css), the same site header and the same footer.
- Header: logo (home) on the left, "Behind the Letters" (about.html,
  `.nav-link`, aria-current="page" on the about page) on the right. There is
  no header "Write a letter" button; each page has its own main action.
- Footer (`.site-footer`): DigiLetters, "Made for slow, kind words.", links
  to Behind the Letters, Instagram and Email. write and seal add
  `pb-28 sm:pb-10` so their fixed phone bars do not cover it.
- Public contact (the only two): Instagram
  https://www.instagram.com/__theskyediaries__/ (new tab, rel noopener) and
  mailto:srimathiravichandran115@gmail.com. No donations.
- Indexing: index and about are indexable. templates, write, seal and 404
  have robots noindex; view has noindex, nofollow. robots.txt allows all
  (noindex only works if the page can be read). Never put letter text in
  titles, descriptions or previews.
- Metadata: every page has description, og:title, og:description, og:type,
  og:site_name, og:image. PENDING the live https address: absolute og:image
  URL, canonical links, sitemap line in robots.txt.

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

## Shared envelope stage
- stage-common.js (window.DigiStage) holds the stage numbers, envelope and
  seal names, image paths, fitStage(), flapOrigin(), buildFoldingLetter()
  and setFaces(). seal.js and view.js both use it; never copy these numbers
  into a page script.

## The recipient page
- view.html + view.js: reads ?id= (tolerates extra characters and capitals
  that chat apps add), loads the letter with loadLetter(), and shows the
  sealed envelope in the sender's colour and seal, on the same stage.
- States: loading, envelope, problem (none, incomplete, notfound: no retry;
  offline, timeout, failed: Try again).
- The page has robots noindex and referrer no-referrer, so letters are never
  listed by search engines and the link is not passed to other sites.
- Opening (view.js, about 4.5 s): the whole envelope is one button
  (#open-btn, "Break the seal to open the letter"). Wax cracks into the
  half-left/half-right images (same image size as the whole seal, so they
  line up), the halves fall, the envelope moves down, the flap opens, the
  letter slides out and unfolds, the envelope and title fade. Plays once.
  Sounds: wax-crack, paper-slide-out; same soundOn setting as the seal page.
  Reduced motion: quick fades. No GSAP: jumps straight to the letter.
- The stage is aria-hidden on this page, so screen readers do not read the
  letter before it is opened.
- Reading view: renderLetter() into #read-letter at 500 x 600, scaled to
  #read-frame (up to 40rem wide). Keep #read-letter position: absolute after
  rendering (the renderer sets relative). Long letters scroll inside the
  paper, like the write page textarea. Checked pixel-identical to the
  sender's desk for all 6 papers x 7 fonts.
- localStorage openedLetters: IDs opened on this device (newest first, max
  100). A link opened before goes straight to the letter.
- Under the letter, in order: "Replay the opening" (#replay-btn, quiet
  text control, `.quiet-link`, hidden only when GSAP is missing), the
  "Scroll inside the letter" hint, then "Write a letter back" (the main
  button). Fade-ins use gsap.fromTo with explicit end values; gsap.from left
  the replay control invisible.
- "Write a letter back" (and the problem link, data-write-back):
  an unsent draft (not matching sentLetter's fingerprint, same check as
  seal.js) asks first; otherwise it clears letterDraft, letterStickers,
  letterSealed, sentLetter, selectedTemplate and opens templates.html.
  Font, envelope, seal and sound choices are kept.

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
- "Write another letter" (#another-btn, inside #link-box, so only after a
  successful send): when the desk still matches sentLetter it clears
  letterDraft, letterStickers, letterSealed and selectedTemplate (keeps font,
  envelope, seal, sound and sentLetter), then opens templates.html.
- A second tap never sends twice. Failures show a calm message plus Try
  again, and the letter stays on the device.
- The write page textarea has maxlength 5000 to match the rules.
- On localhost / 127.0.0.1 the panel shows a note that the link only opens on
  this computer. To test on a phone, open the site on the phone at the
  computer's Wi-Fi address (for example http://192.168.31.154:5500).
- Before release (Phase 8): restrict the API key to the live domain in Google
  Cloud console (HTTP referrers), consider App Check, delete test letters.
  Retest on the live https address: WhatsApp makes the link tappable (it does
  not for 192.168.x.x addresses), Share button, one-tap copy, link preview
  (og:image needs a full https URL).

## Assets
- assets/templates: 6 letter papers (Paper-*.jpg)
- assets/stickers: sticker library, listed in stickers.json
- assets/envelope/{kraft,ivory,sage}: envelope layers + geometry.json
- assets/seal: 4 wax seals, each whole + two cracked halves
- assets/ui: desk background, icons/ (128 px), logo-seal.png (header logo),
  photo frame, photo corner, voice tag (kept for the planned photos and
  voice note), hero,
  favicons, link previews, "letter not found" envelopes
- assets/sounds: paper-slide-in/out, wax-press, wax-crack (CC0)
- assets/fonts: woff2 files, fonts.css, licences
- assets/vendor: self-hosted GSAP and interact.js (see its README.md)

## Pages
- about.html "Behind the Letters": the page is a letter on Paper-plain.jpg
  (`.about-letter`, flowing text, not the 500 x 600 canvas), with washi
  tape, a bird stamp and a fern. Story text is approved by the owner; do not
  reword it or add personal details. Signed "— Celestia Skye". Then a
  "How your letters are kept" panel (removal requests by Instagram or email,
  no promised response time). The 30-day line is added only after the
  cleanup job works.
- 404.html "Lost in the post": root-relative paths (/src/output.css),
  because Netlify shows it at any missing address.

## Media (partly built, NOT sendable, hidden from visitors)
- media-draft.js (window.DigiMedia): photo and voice blobs in IndexedDB
  (`DigiLetters-media`), never localStorage. Each edit is one IDB transaction;
  localStorage `mediaRevision` (UUID) joins the sent-letter fingerprint.
  Budget 9,000,000 bytes (LIMIT) counts photos, thumbnails and voice.
- media-tools.js: gallery and camera pickers, WebP compression (JPEG fallback)
  to 1280 px plus 320 px thumbnail, one voice note via MediaRecorder
  (3 minutes and 900 KB hard limits, started only by a tap, mime detected),
  size meter. Visible only with write.html?media=1 (remembered; ?media=0 off).
- Photos are placed with the existing polaroid frame (window is transparent;
  photo sits beneath it) and reuse sticker move/resize/rotate/delete code.
- seal.js refuses to send while a media draft exists ("media-pending").
- OPEN DECISION: the Firestore Lite SDK sends Bytes as base64 JSON. 9,000,000
  raw bytes became a 12,001,802-byte request and the live API rejected it
  (limit 11,534,336). 8,500,000 raw bytes passed that gate. Do not connect
  sending until the owner chooses the budget (see the decision record).
- firestore.rules.v2.draft: tested draft, NOT published. Expiry is derived
  from createdAt (clients cannot compute server time + 30 days).
- maintenance/cleanup.cjs + .github/workflows/cleanup.yml: retention job.
  Dry run by default; scheduled runs stay off until repository variable
  DIGILETTERS_CLEANUP_ENABLED is 'true'. Deletes descendants before parent.
  Credentials come only from the FIREBASE_SA_KEY GitHub secret.
- Not built: saving media, recipient photo/audio rendering, 30-day promise on the site.
