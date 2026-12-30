# DigiLetters

A whimsical web app: write a digital letter, decorate it with stickers,
seal it, get a shareable link. Recipient opens an animated vintage
envelope. No login, ever.
Built and live: photos (four frames: polaroid, old print, photo corners,
ribbon), one voice recording per letter, and deletion of letters 30 days after
sending (nightly job). Keep any wording about these in line with what the
code and rules really do.

## Stack
- HTML5 + Tailwind CSS v3
- Vanilla JavaScript, no framework
- interact.js 1.10.28: drag/resize/rotate for stickers (self-hosted,
  assets/vendor/interactjs, MIT licence file kept)
- GSAP 3.15.0: seal, unseal and opening animations (self-hosted,
  assets/vendor/gsap, GreenSock no-charge licence notice kept in the file)
  Versions and licences: assets/vendor/README.md. No other script CDNs, except
  the Cloudflare Web Analytics beacon below.
- Firebase Firestore on the free Spark plan: letter documents only.
  No Firebase Storage, Auth or Analytics. Firestore Lite 13.0.0 from the gstatic
  CDN. Never turn on billing (Blaze).
- Hosting: Netlify (free), from the private GitHub repo, live at
  https://digiletters-by-skye.netlify.app. A push to main deploys automatically
  (netlify.toml); there is no deploy command to run.
- Cloudflare Web Analytics: the beacon script is in index.html only, so it
  counts home page visits only, not letter recipients.
  - Never add it to view.html: a letter's address holds its secret ID and must
    not reach an outside service.
  - Ask the owner before adding it to any other page.
  - The owner chose not to mention analytics on the site. Site wording must
    never claim there is no analytics or tracking.

## Build commands
- npm run build:css   Tailwind watcher for development. Never use it on Netlify.
- npm run build       Finite build for Netlify: minified CSS, then
  scripts/copy-public.js copies the public files into dist/ (published).
  A new page or browser script must be added to the FILES list there.
- Netlify rewrites links in the live pages (href="seal.html" becomes "/seal"). Never look for a link
  by its address in a script or a test: use a class or an id.
- Code versions: the build also puts ?v=<hash of code> on every script and stylesheet
  of ours, and on imports between them, and writes dist/_headers so browsers keep those
  files. Import other scripts only as "./name.js" so the build finds them.
- warmPages() (asset-url.js) fetches the next pages early, not on slow or metered lines.
- Asset versions: browsers keep /assets/* for a month, so the build adds ?v=<hash
  of assets> to every asset address in the pages, output.css, fonts.css and
  asset-url.js. In browser scripts every asset address that is shown must go
  through assetUrl() (asset-url.js, loaded first). Never put the version in
  saved letters, localStorage or comparisons: those keep the plain path.
  Test a release as a returning visitor (old site first, then the new one, same
  browser): in Dec 2026 old papers and wax were mixed with new pages.
Always test through Live Server (http://), never by opening files directly.
The repository is private for now. The owner plans to make it public after their
checks are done; only the owner changes this. No public source-code link until then.
Commit messages carry no Claude credit, at the owner's request: no Co-Authored-By and
no Claude-Session line, also in cloud sessions. Leave old commits as they are.

## Aesthetic
A real old letter and an old magazine page, with a small Y2K wink. Warm peach
paper and one dark red printing ink (rouge), like the back of a sealed envelope. Big red script titles, small typewriter
labels, straight columns, thin rules, plenty of empty paper. The owner rejected
the earlier dark wood look as "AI": no glowing wood, no glass cards, no pills or
rounded corners, no tilted papers, no scroll-pinned animation, no invented
"vintage" pictures. Use real public domain objects (assets/CREDITS.md).
- Page titles (h1): Pinyon Script (`font-script`), always rouge
- Headings: Libre Caslon Condensed (`font-display`)
- Reading text: Libre Caslon Text (`font-body`, the body default)
- Labels, links and buttons: Special Elite (`font-type`)
- Letter fonts on the desk: La Belle Aurore, Homemade Apple, Beth Ellen, Nothing You Could Do,
  Mr De Haviland, Square Peg, Reenie Beanie, and Special Elite as the typewriter. The owner found the
  earlier ones a let-down: only hands that look like a real person's. Caveat, Shadows Into Light, Kalam,
  Dancing Script and Cedarville Cursive stay for letters already sent.
- Colours live in tailwind.config.js. Page: paper, leaf (lighter sheet), rouge,
  ink, parch (text on rouge). The rest belong to letters and older parts.
- Y2K touches stay few: the mail window at the 1971 stop and the 88 x 31 badges.

## Styling rules
- Apps on Android (Instagram) enlarge all text by the phone's own setting, Chrome does not. A small script in every
  <head> measures it as --tz (1 elsewhere). Divide a font size by var(--tz, 1) where text must keep its size: the letter
  (stickers belong to the words), titles, the header, the cover, the desk bar. Reading text stays larger, because people
  chose that. A new title or a text in a fixed box needs it too, also when set from JavaScript. No zoom on <body>: it would
  move stickers away from the finger. In .letter-ink use px, never em, for spacing (em may not be enlarged).
- Big screens (1440 x 800 and up): the root font size grows with the window
  (src/input.css, top), so the site never sits small in the middle. Use rem for
  sizes, not px, or that part will stay behind.
- Use Tailwind utility classes in the HTML.
- A small set of shared classes lives in src/input.css (`.site-header`,
  `.site-logo`, `.nav-link`, `.quiet-link`, `.site-footer`, `.about-letter`, `.panel`, `.eyebrow`, `.btn`, `.btn-primary`,
  `.tool-btn`, `.font-choice`, `.letter-ink`, and the paper background on
  `body`). Reuse them; add new shared classes
  there only when several pages need the same look.
- All fonts are self-hosted in assets/fonts and loaded by
  assets/fonts/fonts.css. Do not add Google Fonts links.
- Every page has the same <head> block (viewport, favicon, fonts.css,
  src/output.css), the same site header and the same footer. The home page
  header also links to #history.
- Header: logo (home) on the left, "Behind the Letters" (about.html,
  `.nav-link`, aria-current="page" on the about page) on the right. There is
  no header "Write a letter" button; each page has its own main action.
- Footer (`.site-footer`): DigiLetters, "Made for slow, kind words.", links
  to Behind the Letters, A history of letters (index.html#history; the way there on phones), Instagram and Email. write and seal add
  extra bottom padding so their fixed phone bars do not cover it.
- Under the footer links, on every page: "By Srimathi, who also prints The Bedroom
  Broadcast", the owner's portfolio, https://bedroom-broadcast.vercel.app/ (new tab,
  rel noopener). Also in the P.P.S. of the about letter, at the owner's request.
- Public contact (the only two): Instagram
  https://www.instagram.com/__theskyediaries__/ (new tab, rel noopener) and
  mailto:srimathiravichandran115@gmail.com. No donations.
- Indexing: index and about are indexable. templates, write, seal and 404
  have robots noindex; view has noindex, nofollow. robots.txt allows all
  (noindex only works if the page can be read). Never put letter text in
  titles, descriptions or previews.
- Metadata: every page except 404 (description only) has description, og:title,
  og:description, og:type, og:site_name, og:image. og:image is always the
  full https address. index and about have canonical links. robots.txt has the sitemap line.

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

## The home page
- index.html + home.js. Styles: `.cover*`, `.note-sheet`, `.mag-*`, `.stop*`,
  `.mail-*`, `.web-badge` in src/input.css.
- The cover: the back of a sealed envelope over the whole screen (`html.sealed`,
  set in the page head). Breaking the seal opens it and "Dear you," moves into
  its place as the page title. Once per visit (sessionStorage `coverOpened`),
  skipped for #links; the two halves of the broken wax beside "Start writing" (#reseal, "Seal it back
  up") are pressed together and bring it back: the opening backwards, about 2.8 s, the sheet
  sliding back in. No folding here: the owner wants that only for a real letter. The piano fades while the envelope is closed. home.js layOut()
  sizes the flap, title, seal and seams for any screen; the title must never
  cross the flap's edge. Everything printed on it is sized in `--u`, so the
  envelope grows and shrinks as one piece; check phone, phone sideways, tablet,
  laptop and a wide monitor after any change. layOut() runs whenever the cover changes size (ResizeObserver):
  Safari changes it after loading without a resize event. What fills it has a reason: three
  real postmarks from 1830s-40s letters (offices stamped the backs of letters
  that passed through) and one lipstick kiss. No filler, and no S.W.A.K. (the
  owner found it odd). Reduced motion: a fade.
- Under "Dear you,": the first sentence is the owner's own, from about.html; the second says plainly
  what happens. The owner found the earlier text "like AI". Keep it this plain.
- The note: every sentence is copied word for word from about.html; never write
  new ones.
- "Someone wrote" (#column, lines.js): one approved line at random, "Read another"
  and "Leave a line". Never print invented lines; with none, it says so. The database
  code loads only after the cover is open (`cover-open`) and the column is near.
- Order: note, the column, history, "And today, like this" with the six papers.
- Speed: the opening is about 2 s. Moving layers have will-change and keep their
  shadows on an inner `.cover-shade`; a filter on the moving layer itself makes
  it stutter. The cover uses small webp copies in assets/ui/cover, and
  templates.html shows assets/ui/papers, not the full papers.
- "The long way round": eight stops in the history of letters, one shown at a
  time (the owner found the long list a drag). The postmarks are the way around;
  swiping and arrow keys work too (no Back / Next row: the owner found it needless). Each stop ends with "Here": what
  that custom became on this site, and it must be true. Facts and sources:
  assets/CREDITS.md. Check a source before changing a date or number.
- The owner does not want a line typed on the home page to appear in the letter.
- "Pick a paper to start" really picks: write.html?paper=<plain|floral|ornate|speckled|
  blotchy|crumpled> (script.js pickedPaper). Empty desk: that paper, no question.
  Unfinished letter: #paper-ask (move it over, leave it, start a new one). Nothing is
  changed or cleared before an answer.
- assets/ui/papers/*.webp: small copies of the six papers. Remake them if a
  paper changes.

## The letter
- The letter is always 500 x 600 "letter pixels" (#letter-canvas). On small and big
  screens it is scaled with a CSS transform by sticker-canvas.js
  (canvas.dataset.scale). Any pointer maths must divide screen pixels by
  that scale. Saved sticker positions (localStorage `letterStickers`) are in
  letter pixels, so a letter looks the same on every screen.
- Handwriting: handwriting.js (DigiHand) lists the hands and sizes, new and old. `.letter-ink` plus one
  font class and one size class (text-size-s, m, l, xl; m is the default). src/input.css gives each font
  --hand (size), --lead (line height) and --gap (word spacing). Saved in `selectedFont`, `selectedTextSize`.
  No size, or small / standard / large, means a letter from before December 2026: never change those rules.
- One line can sit left, middle or right: `letterAligns`, one letter (l, c, r) per line of the text. In a
  sent letter it is the field `aligns`, only when lines differ; if all are the same it is `textAlign`.
  Lines can also have their own size (`.ln-s` to `.ln-xl`): then the string is twice as long, the sides and then one size
  code per line (looks() and pack() in handwriting.js; the codes reuse the letters the published rules allow). Enter goes
  back to the usual size. A capital in a string of single length is an old "step bigger" (`.ln-big`, sent on 26 Dec 2026 only).
  The panel is the owner's own layout: Size, then This line / The whole letter, which counts for both, then Format. A red
  mark (`.shows-line`) shows which line.
- The sheet (#letter-editor) is not a textarea: writing.js makes a contenteditable with one <div> per line
  behave like one (.value, .focus(), input events, 5000 at most, pasted text becomes plain).
- DigiHand.roomBelow(): extra empty paper under the writing on Roses and Kissed, so the last lines never touch the flower
  or the lips. The desk, letter-render.js and keep.js all use it. Letters sent before ROOM_SINCE keep the paper their writer
  saw; never move that time (it is when this went live). The folded letter on the seal page shows no rose under a long text.
- The writing goes round what lies on it: DigiHand.flow() (handwriting.js) puts rows of empty floats (`.ink-flow`) before
  .letter-ink. A line goes beside a sticker, photo or the voice tag where 190 letter px are free, else under it (no thin
  columns; the owner asked for "next line"). Washi moves nothing: it is meant to lie over words. The desk (flowWriting in
  sticker-canvas.js, live while dragging) and letter-render.js use the same rule, and keep.js reads the result. The text must stay in the
  page's flow (never position: absolute) or it ignores the floats: the folded letter once did. Letters
  sent before FLOW_SINCE are not reflowed; never move that time (it is when this went live).
- A tapped sticker looks for empty paper (freeSpot in sticker-canvas.js).
- A finger that starts on the × and moves drags the sticker; only a tap on the × removes it. Android gives a small
  sticker's touches to the nearest button, so near the top of the paper the middle of a sticker used to delete it.
- What is printed at the top of a paper must end above letter px 41 between x 48 and 452, where the first line starts.
- "Scroll for more" hangs from the bottom edge of the paper (`.scroll-cue`), never over the writing.
- Other saved keys: `selectedTemplate` (paper path), `letterDraft` (text).
- letter-render.js (`DigiLetter.readLetter()`, `DigiLetter.renderLetter(el)`)
  draws a saved letter exactly as on the desk. Use it anywhere a finished
  letter is shown (seal page and recipient page).

## The desk (write.html)
- Real objects are the tools (assets/ui/desk): quill = handwriting, French stamp
  box = stickers, polaroid = photos, gramophone = voice, carved bird = ideas,
  wax = Seal it. The paper lies on a mat of the envelope lining (`.desk-mat`).
- 1024 px and wider: three columns, everything out; the sheet is sized so the
  whole paper and the seal button fit a 768 px high window. Below that: one
  fixed bar (`.dock`) and two drawers (`.desk-drawer`).
- Sticker drawer on phones: stays open until Done, so several can be added (the paper is brought up on short screens);
  two rows that scroll sideways; lifting a sticker up
  drags it. A cancelled touch is a scroll and must never add a sticker.
- Stickers and photos all work by keyboard (add, arrows, Tab for size and turn,
  Delete). A tapped sticker lands on the part of the paper that can be seen.
- Labels in the bar are 14 px, capped by screen width (12 px at 320 px wide), so 200% text never overlaps. What people tap or
  need to read is 14 px or more; the footer is 13 px; the mail window and the badges stay small on purpose.
- Ideas stay gentle: nothing about death or last letters.
- `.bird-line` on the empty paper ("Not sure how to begin? Ask the bird") opens the same ideas. CSS shows
  it only while nothing is written; it is never saved, sent or drawn.

## The seal page
- The stage is 1200 x 1900 stage pixels, scaled to fit (seal.js). Letter at
  the top (500 x 600 at 1.3x), envelope art (1200 x 1200) at y 700. Envelope
  points come from assets/envelope/geometry.json plus 700. While it waits on the
  recipient page the envelope sits higher and larger (waitShift in view.js).
- GSAP animations: seal (fold in thirds, slide in, flap, wax press, settle;
  about 4.2 s) and unseal (the same in reverse, about 5 s, then the desk fades in).
  Reduced motion uses quick fades. Sounds play only after a tap.
- Saved keys: `envelopeColour` (kraft, ivory, sage), `sealDesign`
  (red-floral, quill, gold-wheat, green-moon), `letterSealed`, `soundOn`.
- Any edit on the desk or a new paper removes `letterSealed`
  (markEdited in script.js).

## The name on the envelope
- DigiStage.addressee(text) reads the greeting in the letter's first line
  ("Dear Meera," = Meera; also Tamil, Hindi, Spanish, French, German, Italian,
  Portuguese, Chinese). Anything else is "For you". Never print other words
  from the letter on the outside.
- DigiStage.names(letter) is what everything uses: { to, from }, the typed names
  first, else read from the text; "" = none.
- DigiStage.sender(text) reads the signature for the From line: a last line
  after a closing ("Yours,"), after a dash, or a name alone after an empty line.
  Not clearly signed = no From line. When unsure, show nothing.
- The writer has the last word: after sealing, the envelope turns over and
  #names-box has a To and a From line (max 40), filled in from the letter. They
  appear on the envelope as they are typed (face.write()). Either may be empty.
  Only a name that differs from the letter's text is kept (localStorage
  `envelopeNames`). The optional record fields `to` and `from` hold the names. After sending,
  "Change the names" makes a new letter and a new link.
- DigiStage.buildFace() draws the front: "From" and "To" in red script, each on one
  line with its name in the same red-label script, Pinyon, in ink (the owner did not
  like handwriting there; other alphabets fall back to the device's font) (no name = "For you", no "To"), a
  real stamp that goes with the wax (STAMPS), and a postmark only when there is
  a real date (sent time / createdAt). turnOver() turns the envelope.
- Seal page: "Seal letter" folds and closes, then waits (waitForPress) for the
  writer to press the wax (envelope or main button, tap or key). It then turns
  over; sending prints the postmark.
- Recipient: name first, tap to turn it over, tap to break the seal. Header and
  footer fade while it opens (`html.hush`). Under the letter: the real sent date
  and the last day it can be opened (createdAt + 30 days, same as the rules).
- Paper chooser: each sheet shows the letter's own first line; the tapped sheet
  is carried to the desk with a view transition named `sheet`.

## Names people see (artwork redrawn December 2026, saved keys unchanged)
- The saved keys and file names stay as they are, because firestore.rules lists
  them. Only the pictures and the names on screen changed.
- Papers: plain = Peach, floral = Roses, ornate = Ribbon, speckled = Gingham,
  blotchy = Tea-stained, crumpled = Kissed. 1000 x 1200, and the middle third
  (assets/templates/middle) must repeat without a visible join.
  Tea-stained is a photograph of the back of a real 1840s letter; the grain in
  the others comes from the same sheet and never repeats within a page.
- Envelopes: kraft = Peach, ivory = Cream, sage = Cherry.
- Seals: red-floral = Bow, quill = Quill, gold-wheat = Heart, green-moon = Moon.

## Shared envelope stage
- stage-common.js (window.DigiStage) holds the stage numbers, envelope and
  seal names, image paths, fitStage(), flapOrigin(), buildFoldingLetter(),
  addressee(), sender() and buildFace(). seal.js and view.js both use it; never copy these numbers
  into a page script.

- The letter folds in thirds (buildFoldingLetter): bottom up, then top down.
  Each moving third is three hinged strips, so the paper bends; tween
  fold.state and call fold.pose(). Opening shows the greeting first. Strips are placed one by one,
  never nested with preserve-3d or backface-visibility: Safari broke those (lines, writing on the back). After
  opening, two faint creases stay on the letter (`.read-crease`).
- Wax breaks the same way everywhere: hairline crack, halves part, then fall
  (dropWax in stage-common.js; home.js has its own copy).

## Sound (sound.js, on every page that makes any)
- Effects are fetched and unpacked while the page loads and played with Web Audio,
  so they start with the picture. One that is not ready is left out, never late.
  Trigger them from the GSAP timeline, not from a separate timer. The page names
  what it needs in data-effects.
- Music: gymnopedie.mp3, soft, loaded only when wanted. Home: after the seal is
  broken. Recipient: after the letter is open. Other pages: at once if it was
  playing on the page before (DigiSound.follow(); Chrome allows it after a tapped link, Safari and apps may not), else
  after the first tap. It carries on from page to page (sessionStorage
  `musicAt`, `musicOn`), stops when the tab is hidden, and steps back under an effect.
- It must be silent before the microphone opens and while a voice note is played
  (DigiSound.quiet(reason, yes)), and come back after. quiet() must always resolve,
  or recording would never start.
- The first tap of a visit also wakes the speaker, and a short sound played before that is lost (the crack of the wax was).
  Whatever may be the first sound on a page waits for DigiSound.awake(name): usually 0.15 s, never more than 0.8 s.
- One switch for all sound, `.sound-toggle` in every header but the 404 page's, kept
  in `soundOn`. Sources: assets/sounds/CREDITS.md.

## Movement
- Natural, not smooth: a hand, not a curve. DigiStage.HANDS are eases made from lists
  of speeds (wax and flap hold and then give, the letter comes out in two tugs and a
  little crooked). Keep the total times; reduced motion stays a fade.

## The recipient page
- view.html + view.js: reads ?id= (tolerates extra characters and capitals
  that chat apps add), loads the letter with loadLetter(), and shows the
  sealed envelope in the sender's colour and seal, on the same stage.
- States: loading, envelope, problem (none, incomplete, notfound, refused:
  no retry; offline, timeout, failed: Try again). "refused" is a letter the
  database will not show (it does not exist, or is past 30 days).
- The page has robots noindex and referrer strict-origin, so letters are never
  listed by search engines and other sites only ever see the site name, never
  the letter's address.
- Opening (view.js, about 4.5 s): the whole envelope is one button
  (#open-btn, "Break the seal to open the letter"). Wax cracks into the
  half-left/half-right images (same image size as the whole seal, so they
  line up), the halves fall, the envelope moves down, the flap opens, the
  letter slides out and unfolds, the envelope and title fade. Plays once.
  The light behind the wax (`.seal-glow`) only fades; never animate a filter there.
  Reduced motion: quick fades. No GSAP: jumps straight to the letter.
- The envelope is shown only when everything is here and unpacked (whenImagesReady, whenHandwritingReady, 15 s at most):
  envelope, wax, stamp, paper, stickers, handwriting. It once gave up after 4 s, and on a slow first visit the flap and wax
  dropped in during the opening. A new picture on this page goes into preloadReadingImages(). Layers that come later wait at
  opacity 0.002 (AHEAD), not hidden, so the phone draws them beforehand. Test cold, on a slow line, tapping at once.
- The stage is aria-hidden on this page, so screen readers do not read the
  letter before it is opened.
- Reading view: renderLetter() into #read-letter at 500 x 600, scaled to
  #read-frame (up to 40rem wide). Keep #read-letter position: absolute after
  rendering (the renderer sets relative). Long letters scroll inside the
  paper, like the write page textarea. Checked pixel-identical to the
  sender's desk for all 6 papers x 7 fonts.
- localStorage openedLetters: IDs opened on this device (newest first, max
  100). A link opened before goes straight to the letter.
- Under the letter, in order: "Keep this letter" (#keep-btn) beside "Replay the opening" (#replay-btn, quiet
  text control, `.quiet-link`, hidden only when GSAP is missing), the
  "Scroll inside the letter" hint (screen readers only; the label on the paper is what people see), then "Write a letter back" (the main
  button). Fade-ins use gsap.fromTo with explicit end values; gsap.from left
  the replay control invisible.
- "Write a letter back" (and the problem link, data-write-back):
  an unsent draft (not matching sentLetter's fingerprint, same check as
  seal.js) asks first; otherwise it clears letterDraft, letterStickers,
  letterSealed, sentLetter, selectedTemplate and opens templates.html.
  Font, envelope, seal and sound choices are kept.

## Keep this letter (keep.js, only on view.html)
- Makes JPEG pictures of the opened letter (1500 px wide) and a sound file of the voice
  note, all on the reader's device. No service, no upload, no Firebase change.
- renderLetter() lays the letter out off screen; every line is then drawn where the browser
  put it, so a change in letter-render.js must be matched in keep.js (paper, photos, voice tag).
- Up to 960 letter pixels = one sheet; longer = sheets of 700 with the same paper. A sheet
  never cuts a line, sticker or photo; a pile of overlapping photos makes a taller sheet.
- iPhone and iPad use the share sheet ("Save Image" goes to Photos), all others download.
  .m4a recordings are saved as they are, others as .wav, which opens everywhere.

## The picture in a chat (names preview)
- netlify/edge-functions/letter-link.js: only for chat apps (by user agent), points the
  preview picture of view.html?id=... at /preview/<id>.jpg. People get the page untouched;
  on any failure Netlify serves the page as it is (onError bypass).
- netlify/functions/letter-picture.mjs draws that picture: envelope colour, stamp, To and
  From. It asks Firestore for four fields only (envelope, seal, to, from), never the text,
  under the same rules as everyone. Anything unexpected = the plain "For you" picture.
- Chat apps may show only the middle square of the picture, so all writing stays inside it (ROOM):
  "To", the name on one to three lines, "From". Sent as 960 x 504, about 40 KB.
- So seal.js saves the names with every letter, also when they are only read from the text.
  Letters sent before this show "For you" or only the names that were typed.
- HarfBuzz shapes the names (Tamil and Hindi must join correctly), Resvg paints. Latin,
  Tamil and Hindi are covered; other alphabets show "For you". Emoji are left out.
  Fonts and empty envelopes: netlify/preview (its README.md). Never log a letter's ID.
- The first drawing can take 5 s (Netlify wakes the function), too slow for a chat app, so
  seal.js asks for the picture as soon as the letter is saved and Netlify keeps it a day.
  /preview/wake.jpg (wakePicture) makes one practice drawing while the names are being written.
  The empty envelopes are stored at the size that is sent; shrinking them was half the work.
  Share waits for it (preparePicture, 3 s at most); sharing sooner gave a small, cropped picture.
- The writer is told on the seal page that the names show in the chat; keep that true.

## Firebase
- Project `digiletters-ed886`, Firestore database in `asia-south1` (Mumbai).
- firebase.js is the only file with the config. The config is public by design;
  firestore.rules is what protects the data.
- letter-store.js: `saveLetter(record)` returns the new ID, `loadLetter(id)`
  returns the letter or null, `readSendable()` builds the record from this
  device. Errors have a `code`: offline, timeout, refused, invalid, failed.
- Record (version 1): v, text (max 5000), font, optional textSize / textAlign / aligns, paper, stickers (max 30, each
  file, name, x, y, width, height, rotation), envelope, seal, createdAt
  (server time), and optional to / from (max 40, names on the envelope). cleanLetter() whitelists every field before saving and again
  after loading, so a hand-made record can never inject other images or fonts.
- firestore.rules: create once with exactly that shape, get by ID, never list,
  update or delete. The record shape in letter-store.js and firestore.rules
  must change together; republish the rules in the console after any change.
- `lines` (leaveLine / readLines in letter-store.js): { to, text (max 140), pick
  (random 0 to 1), shown, createdAt }. Anyone may leave one with shown false; only
  the owner sets shown to true, by hand in the console. The site may only list
  shown lines, 3 at most per request. Random = start at a random document ID; that
  needs no index (asking by `pick` would). Lines have no 30-day limit.
- Rules tests: tests/rules-v2 (needs Java and `npm ci` there). They read
  firestore.rules.v2.draft, which must stay the same as firestore.rules.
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
- The write page stops at 5000 characters (writing.js) to match the rules.
- On localhost / 127.0.0.1 the panel shows a note that the link only opens on
  this computer. To test on a phone, open the site on the phone at the
  computer's Wi-Fi address (for example http://<wifi-address>:5500).
- Owner's launch checklist (README.md; not confirmed done): restrict the API key
  to the live domain in Google Cloud console (HTTP referrers; done only after the
  strict-origin referrer change is live), consider App Check, delete test letters.
  Retest on the live https address: WhatsApp makes the link tappable (it does
  not for 192.168.x.x addresses), Share button, one-tap copy, link preview
  (og:image needs a full https URL).

## Assets
- assets/templates: 6 letter papers (Paper-*.jpg)
- assets/stickers: sticker library, listed in stickers.json (tab names are in
  sticker-picker.js). thumbs/ holds a small webp per listed sticker for the
  drawer; add one for every new sticker. Folders no longer listed (postage,
  botanical, doodles, ephemera, washi) and single files no longer listed must
  stay: letters already sent use them. Never replace a sticker file with one of a
  different shape; give the new one a new name.
- assets/stickers/tape: washi (tape-*), ribbon and lace that repeat sideways without a join.
  tape.js (DigiTape) draws them on the desk, in letter-render.js and in keep.js: pulling the
  end gives more pattern, never a stretched one; paper tape gets torn ends. They have a length
  and a width handle in place of the corner one; washi starts at 80% strength. The old washi,
  ribbon and lace files (and tape/lace-vine, which looked like a beige strip) stay for letters already sent. Other stickers keep their shape.
- assets/ui/cover, assets/ui/history: pictures for the home page only
- assets/ui/print: the dotted porch photograph and the paper grain (true-love,
  cover-new-york and bicycle are no longer used)
- assets/ui/frames: tiny frame previews for the desk only (photo.webp is the
  picture inside them, from assets/ui/history/owney.webp)
- assets/CREDITS.md: where every real object came from (all CC0)
- assets/envelope/{kraft,ivory,sage}: envelope layers + geometry.json
- assets/seal: 4 wax seals (webp), each whole + two cracked halves
- assets/ui: link-home-2.jpg and link-letter-2.jpg (both 960 x 504, words inside the middle square): link previews of the site, a letter.
  Chat apps remember a preview by its address, so a changed picture needs a new file name
  (og-letter.jpg, link-letter.jpg and link-home.jpg are old names). Also: , icons/ (128 px), photo frame, photo corner, voice tag (kept for the planned photos and
  voice note), hero,
  favicons, link previews, "letter not found" envelopes
- assets/sounds: wax-crack, wax-press, paper-in/out/fold/turn, gymnopedie (CREDITS.md)
- assets/fonts: woff2 files, fonts.css, licences
- assets/vendor: self-hosted GSAP and interact.js (see its README.md)

## Pages
- about.html "Behind the Letters": the page is a letter on Paper-plain.jpg
  (`.about-letter`, flowing text, not the 500 x 600 canvas), with a real
  stamp and postmark. Story text is approved by the owner; do not
  reword it or add personal details. Written in La Belle Aurore, the same hand and size
  as the note on the home page (the owner found Beth Ellen too much there, and the two must match), with one of its own sentences pulled into the
  middle in red (`.about-middle`), at the owner's request. Signed "— Srimathi". Then a
  "How your letters are kept" panel (removal requests by Instagram or email,
  no promised response time). The 30-day retention line is live: the nightly
  cleanup job is on and has been checked (see "Media" below).
- 404.html "Lost in the post": root-relative paths (/src/output.css),
  because Netlify shows it at any missing address.

## Media (built and live for everyone; no URL flag)
- media-draft.js (window.DigiMedia): photo and voice blobs in IndexedDB
  (`DigiLetters-media`), never localStorage. Each edit is one IDB transaction;
  localStorage `mediaRevision` (UUID) joins the sent-letter fingerprint.
  Budget 7,000,000 bytes (LIMIT, also MAX_MEDIA_BYTES in letter-store.js and
  mediaBytes in firestore.rules) counts photos, thumbnails and voice.
- media-tools.js: gallery picker, WebP compression (JPEG fallback) to 1280 px
  plus 320 px thumbnail, one voice note via MediaRecorder (3 minutes and 900 KB
  hard limits, started only by a tap, mime detected), size meter.
- The voice note can have a name (voice.name, max 28, MAX_VOICE_NAME in letter-store.js), typed in
  #voice-name-panel while its tag is selected. Missing = "Voice note". Always put in as text. The
  published rules only ask that voice is a map with a known mime, so it needed no rule change.
- Photos are placed in a frame (the frame image has a transparent window; the
  photo sits beneath it) and reuse sticker move/resize/rotate/delete code.
  Frames live in photo-frames.js (window.DigiFrames: key, box, apply). Each
  photo stores an optional `frame` ("deckle", "corners" or "tape"); none means
  the polaroid, so older letters are unchanged. letter-store.js cleanPhoto
  allows only known keys. To add a frame: a 648 x 845 PNG with a transparent
  window, an entry in photo-frames.js and PHOTO_FRAMES in letter-store.js, and
  a button in write.html's #photo-frame-panel.
- Sending works: letter-store.js writes the letter plus media chunk documents
  (max 900 KB each, max 80 per letter). Rules: firestore.rules (published).
  Letters are hidden from reading 30 days after createdAt.
- maintenance/cleanup.cjs + .github/workflows/cleanup.yml: nightly retention
  job. Runs on schedule because repository variable
  DIGILETTERS_CLEANUP_ENABLED is 'true'; a manual run is a dry run unless
  "execute" is ticked. Deletes descendants before the parent. Signs in to
  Google through workload identity (no stored key) as the service account
  digiletters-cleanup, which needs the IAM role Cloud Datastore User to delete.
  From 10 Nov 2026 every run failed with code 7 (permission denied): the
  account could find expired letters but not delete them. The owner added the
  role on 21 Nov 2026 and a manual run with "execute" passed. If runs turn red
  with code 7 again, check that role first.
  On a public repository GitHub pauses scheduled jobs after 60 days with no
  repository activity; re-enable the workflow in the Actions tab if that happens.
- Draft handling: an unsent letter is kept in the browser (localStorage plus
  IndexedDB media). A sent letter is cleared on the next visit
  (`letterFinished`), with a quiet link to its address kept in `sentLetter`.
  The desk and paper chooser both ask before an unfinished letter is cleared.
- Recipient page (view.html) sends only the site name as referrer (not
  no-referrer), so the Firebase API key can be restricted to the live address.
