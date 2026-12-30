# DigiLetters

Write a letter by hand, decorate it, seal it with wax and send it as a link.
No account needed. The person you send it to opens an envelope, breaks the
seal and reads what you made.

Live at https://digiletters-by-skye.netlify.app.

The code is here to read, not to reuse: all rights reserved, see [LICENSE](LICENSE).

## What works today

- Choose a paper, write in one of eight handwriting styles, add stickers.
- Add photos (four frames) and one voice recording.
- Seal the letter in an envelope (three colours, four wax seals).
- Put names on the envelope.
- Send it: the letter is saved and you get a link to copy or share.
- The recipient opens the envelope, reads the letter, can replay the
  opening, keep the letter as pictures and can write a letter back.
- Letters can be opened for 30 days, then a nightly job deletes them.
- "Behind the Letters" page, shared footer, friendly 404 page.

## Run it on your computer

1. `npm install` (once).
2. `npm run build:css` and leave it running (Tailwind watches for changes).
3. Open the folder in VS Code and start Live Server. Always use the
   `http://` address from Live Server, never open the files directly.
4. To try it on your phone, open `http://<your-computer's-Wi-Fi-address>:5500`
   on the same Wi-Fi.

## Project layout

| Path | What it is |
|---|---|
| `index.html`, `about.html`, `templates.html`, `write.html`, `seal.html`, `view.html`, `404.html` | The pages |
| `home.js`, `lines.js` | Home page, "Someone wrote" |
| `script.js`, `writing.js`, `handwriting.js`, `sticker-canvas.js`, `sticker-picker.js`, `tape.js` | Writing desk |
| `letter-render.js`, `stage-common.js`, `seal.js`, `view.js` | Showing, sealing and opening letters |
| `keep.js`, `sound.js` | Keeping a letter as pictures, sound and music |
| `netlify/` | The envelope picture shown when a link is shared in a chat |
| `letter-store.js`, `firebase.js`, `firestore.rules` | Saving and loading letters (Firebase Firestore, free Spark plan) |
| `src/input.css` → `src/output.css` | Tailwind source and built CSS |
| `assets/` | Papers, stickers, envelopes, seals, sounds, fonts, icons |
| `assets/vendor/` | Self-hosted GSAP and interact.js, with licences (see its README) |
| `media-draft.js`, `media-tools.js` | Photos and the voice recording |
| `maintenance/`, `.github/workflows/cleanup.yml` | Nightly 30-day cleanup job |
| `firestore.rules.v2.draft` | Same text as `firestore.rules`; the tests read this copy |
| `scripts/copy-public.js` | Copies the public files into `dist/` for Netlify |
| `netlify.toml`, `robots.txt` | Hosting settings and search-engine rules |
| `AGENTS.md` | Detailed notes for anyone (or any AI) working on the code |

## Build for hosting

`npm run build` makes minified CSS and copies only the public files into
`dist/`. `dist/` is not committed.

Netlify settings come from `netlify.toml`:

- Build command: `npm run build` (never the `build:css` watcher)
- Publish directory: `dist`
- Node 20
- Headers: no-sniff, referrer policy, letters (`view.html`) never indexed and
  never pass their address on (only the site name is sent as referrer),
  writing pages not indexed, assets cached for a month.

## Contact

Instagram [@\_\_theskyediaries\_\_](https://www.instagram.com/__theskyediaries__/)
or email srimathiravichandran115@gmail.com.

— Srimathi
