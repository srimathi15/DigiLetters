const editor = document.getElementById('letter-editor');

// Any change to the letter breaks the seal: it has to be sealed again.
function markEdited() {
  localStorage.removeItem('letterSealed');
}

/* ---------- handwriting (font) ---------- */

const LETTER_FONTS = [
  'font-caveat', 'font-apple', 'font-shadows', 'font-kalam',
  'font-dancing', 'font-cedarville', 'font-aurore'
];
const DEFAULT_FONT = 'font-caveat';

const fontButtons = document.querySelectorAll('[data-font]');

function applyFont(fontClass) {
  if (!LETTER_FONTS.includes(fontClass)) fontClass = DEFAULT_FONT;
  if (editor) {
    editor.classList.remove(...LETTER_FONTS);
    editor.classList.add(fontClass);
  }
  fontButtons.forEach(button => {
    button.setAttribute('aria-pressed', button.dataset.font === fontClass ? 'true' : 'false');
  });
}

fontButtons.forEach(button => {
  button.addEventListener('click', () => {
    applyFont(button.dataset.font);
    localStorage.setItem('selectedFont', button.dataset.font);
    markEdited();
    showSaved();
    // close the tray once a handwriting is picked so the letter is in view
    const tray = document.getElementById('font-tray');
    const trayBtn = document.getElementById('font-btn');
    if (tray && trayBtn) {
      tray.classList.add('hidden');
      trayBtn.setAttribute('aria-expanded', 'false');
    }
  });
});

if (editor) {
  applyFont(localStorage.getItem('selectedFont') || DEFAULT_FONT);
}

/* ---------- paper (template) ---------- */

const templateCards = document.querySelectorAll('[data-template]');

templateCards.forEach(card => {
  card.addEventListener('click', () => {
    localStorage.setItem('selectedTemplate', card.dataset.template);
    markEdited();
    window.location.href = 'write.html';
  });
});

const savedTemplate = localStorage.getItem('selectedTemplate');

// Show which paper is currently chosen on the template page
templateCards.forEach(card => {
  const isChosen = card.dataset.template === (savedTemplate || 'assets/templates/Paper-plain.jpg');
  card.setAttribute('aria-pressed', isChosen ? 'true' : 'false');
});

if (editor) {
  editor.style.backgroundImage = `url('${savedTemplate || 'assets/templates/Paper-plain.jpg'}')`;
  editor.style.backgroundSize = 'cover';
}

/* ---------- inspiration ---------- */

const prompts = [
  "Describe a memory from this year that made you smile.",
  "What's something you never got to say out loud?",
  "Tell them about a place that reminds you of them.",
  "What's a small moment you don't want to forget?",
  "Write about something you're grateful for right now.",
  "What would you want them to know if this were your last letter?",
  "Describe how you felt the day you met them.",
  "What's a piece of advice you'd give them today?"
];

const inspireBtn = document.getElementById('inspire-btn');
const promptDisplay = document.getElementById('prompt-display');
const promptCard = document.getElementById('prompt-card');
let lastPrompt = -1;

function showPrompt() {
  let index;
  do {
    index = Math.floor(Math.random() * prompts.length);
  } while (index === lastPrompt && prompts.length > 1);
  lastPrompt = index;
  promptDisplay.textContent = prompts[index];
  if (promptCard) promptCard.classList.remove('hidden');
}

if (inspireBtn && promptDisplay) {
  inspireBtn.addEventListener('click', showPrompt);
  document.getElementById('prompt-next')?.addEventListener('click', showPrompt);
  document.getElementById('prompt-close')?.addEventListener('click', () => {
    promptCard.classList.add('hidden');
  });
}

/* ---------- toolbar panels: font tray and sticker drawer ---------- */

const fontBtn = document.getElementById('font-btn');
const fontTray = document.getElementById('font-tray');

if (fontBtn && fontTray) {
  fontBtn.addEventListener('click', () => {
    const open = fontTray.classList.toggle('hidden') === false;
    fontBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
}

const stickersBtn = document.getElementById('stickers-btn');
const drawer = document.getElementById('sticker-drawer');

const phoneLayout = window.matchMedia('(max-width: 1023px)');

function setDrawer(open) {
  if (!drawer) return;
  drawer.classList.toggle('translate-y-full', !open);
  // while the drawer is hidden off-screen, the keyboard and screen readers skip it
  drawer.inert = phoneLayout.matches && !open;
  if (stickersBtn) stickersBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
}

if (stickersBtn && drawer) {
  stickersBtn.addEventListener('click', () => {
    setDrawer(drawer.classList.contains('translate-y-full'));
  });
  document.getElementById('drawer-close')?.addEventListener('click', () => setDrawer(false));
  setDrawer(false);
  // on desktop the panel is always shown beside the letter
  phoneLayout.addEventListener('change', () => setDrawer(false));
  // On phones, close the drawer after a sticker is added so it can be seen
  ['sticker-selected', 'sticker-place'].forEach(name => {
    document.addEventListener(name, () => {
      if (phoneLayout.matches) setDrawer(false);
    });
  });
}

/* ---------- autosave ---------- */

const saveHint = document.getElementById('save-hint');
let saveHintTimer = null;

function showSaved() {
  if (!saveHint) return;
  saveHint.classList.remove('opacity-0');
  clearTimeout(saveHintTimer);
  saveHintTimer = setTimeout(() => saveHint.classList.add('opacity-0'), 1500);
}

// sticker-canvas.js fires this whenever stickers are saved
document.addEventListener('letter-saved', () => {
  markEdited();
  showSaved();
});

if (editor) {
  let typingTimer = null;
  editor.addEventListener('input', () => {
    localStorage.setItem('letterDraft', editor.value);
    markEdited();
    clearTimeout(typingTimer);
    typingTimer = setTimeout(showSaved, 600);
  });

  const savedDraft = localStorage.getItem('letterDraft');
  if (savedDraft) {
    editor.value = savedDraft;
  }
}

/* ---------- arriving from "Unseal and edit" ---------- */
// The seal page fades out; the desk fades back in so it does not feel like a jump.
if (editor && sessionStorage.getItem('dlArrive') === 'unseal') {
  sessionStorage.removeItem('dlArrive');
  const calm = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // only the letter column moves: the fixed bottom bar and drawer stay put
  const column = document.querySelector('section[aria-label="Your letter"]');
  if (column && column.animate) {
    column.animate(
      calm
        ? [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }]
        : [{ opacity: 0 }, { opacity: 1 }],
      { duration: calm ? 650 : 200, easing: 'ease-out' }
    );
  }
  // the sticker panel fades only (no movement), so the phone drawer stays hidden
  const panel = document.getElementById('sticker-drawer');
  if (panel && panel.animate) {
    panel.animate([{ opacity: 0 }, { opacity: 1 }], { duration: calm ? 650 : 200, easing: 'ease-out' });
  }
}
