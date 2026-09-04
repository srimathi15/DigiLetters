# DigiLetters

A whimsical web app: write a digital letter, decorate it with stickers/
photos/audio, seal it, get a shareable link. Recipient opens an animated
vintage envelope. No login, ever.

## Stack
- HTML5 + Tailwind CSS v3 (utility classes only, no hand-written CSS files)
- Vanilla JavaScript, no framework
- interact.js — drag/resize/rotate for stickers and photos
- GSAP — seal-crack, envelope-open, letter-slide animations
- MediaRecorder API — in-browser voice recording
- Firebase Firestore — letter documents; Firebase Storage — photo/audio files
- Hosting: Netlify or Vercel, auto-deploy from GitHub

## Build command
npm run build:css   (Tailwind watcher — must be running during dev)

## Aesthetic
Vintage, candlelit, botanical, parchment textures. Warm ambers, soft
shadows. Handwritten/typewriter font pairing. Never sterile or corporate.

## Rules
- No accounts/auth anywhere, ever.
- Every letter = one Firestore document, keyed by crypto.randomUUID().
- Never introduce React/Vue/any framework — stay vanilla JS.
- Mobile-first responsive design always.
- Tailwind config content path is ./index.html — update if new HTML files added.