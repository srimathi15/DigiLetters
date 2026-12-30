# DigiLetters

**Write a letter by hand, decorate it, seal it with wax and send it as a link.** No account needed. The person you send it to gets an envelope, breaks the seal and reads what you made.

### [Write a letter →](https://digiletters-by-skye.netlify.app)

[![The DigiLetters home page, a peach envelope closed with a red wax seal, with postmarks, a stamp and the words "break the seal"](pictures/home.jpg)](https://digiletters-by-skye.netlify.app)

## Why I made it

There were sites that let you type a message and send it, but none had the whole ritual: the desk, the paper, the decorations you move around until they feel right, and then the envelope and the seal.

I wanted receiving it to feel like receiving a letter too. Not just opening a link and finding some text, but breaking the seal on something that was made for you.

## How a letter gets made

| 1. Choose a paper | 2. Write it | 3. Seal it |
| --- | --- | --- |
| ![Six sheets of letter paper to choose from](pictures/choose-paper.jpg) | ![The writing desk, with handwriting styles, a letter with roses, and a drawer of stickers](pictures/write.jpg) | ![A letter above an open envelope, with a choice of envelopes and wax seals](pictures/seal.jpg) |

- Six papers, eight writing styles and sixty stickers.
- Photos in four frames, and one voice recording.
- Three envelopes and four wax seals, with the names written on the front.
- The reader can replay the opening, keep the letter as pictures, and write one back.
- Letters open for 30 days. Then a nightly job deletes them.

## What was hard

- **Making a link feel like a letter.** The envelope, the breaking seal and the letter sliding out are all animated, each with its own sound.
- **Phones.** For a while, tapping a sticker could also press the Seal button underneath it, so a letter could leave before it was ready. On iPhones, the folding paper showed thin lines between its folds.
- **The envelope in the chat.** The picture has to be ready the moment the link is pasted, so it's drawn while the writer is still putting the names on.

## Where it started

The first version was a dark wooden desk with a candle on it. In December 2026 I redesigned all of it as old paper and red ink.

![The first version, with a sealed envelope, a quill and a candle on a dark wooden desk](pictures/first-version.jpg)

You can read the whole story in the [launch report](https://bedroom-broadcast.vercel.app/tech-and-trade/digiletters).

## Made with

HTML, Tailwind CSS and JavaScript, with GSAP for the animation, Firebase for the letters and Netlify for hosting. Idea, design, code and writing by me. AI lends a hand. What stays, what goes and the final touch are always mine.

The code is here to read, not to reuse: all rights reserved, see [LICENSE](LICENSE).

---

# For developers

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
| `pictures/` | Screenshots for this page (not part of the website) |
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
