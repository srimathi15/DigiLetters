const editor = document.getElementById('letter-editor');

// Any change to the letter breaks the seal: it has to be sealed again.
// Changes to an existing draft also adopt shared-scroll layout.
function markEdited() {
  localStorage.removeItem('letterSealed');
  if (localStorage.getItem('letterLayout') !== 'shared-scroll') {
    localStorage.setItem('letterLayout', 'shared-scroll');
  }
}
window.markEdited = markEdited;

/* ---------- draft layout migration and recoverable snapshot ---------- */
(function checkDraftSnapshot() {
  const SNAPSHOT_KEY = "letterDraftSnapshot_preSharedScroll";
  const draft = localStorage.getItem("letterDraft");
  const stickers = localStorage.getItem("letterStickers");
  let hasStickers = false;
  if (stickers && stickers !== "[]") {
    try {
      const parsed = JSON.parse(stickers);
      hasStickers = Array.isArray(parsed) && parsed.length > 0;
    } catch {}
  }
  const hasMedia = Boolean(localStorage.getItem("mediaRevision"));
  const isNonEmptyDraft = Boolean((draft && draft.trim()) || hasStickers || hasMedia);

  if (!localStorage.getItem(SNAPSHOT_KEY)) {
    const template = localStorage.getItem("selectedTemplate");
    const font = localStorage.getItem("selectedFont");
    const size = localStorage.getItem("selectedTextSize");
    const align = localStorage.getItem("selectedTextAlign");
    if (isNonEmptyDraft) {
      const snap = {
        timestamp: new Date().toISOString(),
        letterDraft: draft || "",
        letterStickers: stickers || "[]",
        selectedTemplate: template || "",
        selectedFont: font || "",
        selectedTextSize: size || "",
        selectedTextAlign: align || "",
      };
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snap));
    }
  }
  // Brand-new or empty drafts may adopt shared-scroll layout immediately.
  // Existing non-empty drafts keep their layout until an actual edit occurs.
  if (!isNonEmptyDraft && !localStorage.getItem("letterLayout")) {
    localStorage.setItem("letterLayout", "shared-scroll");
  }
})();

/* ---------- handwriting (font), size, and alignment ---------- */

const LETTER_FONTS = [
  'font-caveat', 'font-apple', 'font-shadows', 'font-kalam',
  'font-dancing', 'font-cedarville', 'font-aurore'
];
const DEFAULT_FONT = 'font-caveat';
const TEXT_SIZES = ['small', 'standard', 'large'];
const DEFAULT_SIZE = 'standard';
const TEXT_ALIGNS = ['left', 'center', 'right'];
const DEFAULT_ALIGN = 'left';

const fontButtons = document.querySelectorAll('[data-font]');
const sizeRadios = document.querySelectorAll('input[name="text-size"]');
const alignRadios = document.querySelectorAll('input[name="text-align"]');

function applyFont(fontClass) {
  if (!LETTER_FONTS.includes(fontClass)) fontClass = DEFAULT_FONT;
  if (editor) {
    editor.classList.remove(...LETTER_FONTS);
    editor.classList.add(fontClass);
  }
  fontButtons.forEach(button => {
    button.setAttribute('aria-pressed', button.dataset.font === fontClass ? 'true' : 'false');
  });
  window.DigiCanvas?.updateDocHeight?.();
}

function applyTextSize(size) {
  if (!TEXT_SIZES.includes(size)) size = DEFAULT_SIZE;
  if (editor) {
    editor.classList.remove('text-size-small', 'text-size-standard', 'text-size-large');
    if (size !== 'standard') {
      editor.classList.add(`text-size-${size}`);
    }
  }
  sizeRadios.forEach(radio => {
    radio.checked = radio.value === size;
  });
  window.DigiCanvas?.updateDocHeight?.();
}

function applyTextAlign(align) {
  if (!TEXT_ALIGNS.includes(align)) align = DEFAULT_ALIGN;
  if (editor) {
    editor.classList.remove('text-align-left', 'text-align-center', 'text-align-right');
    if (align !== 'left') {
      editor.classList.add(`text-align-${align}`);
    }
  }
  alignRadios.forEach(radio => {
    radio.checked = radio.value === align;
  });
  window.DigiCanvas?.updateDocHeight?.();
}

fontButtons.forEach(button => {
  button.addEventListener('click', () => {
    applyFont(button.dataset.font);
    localStorage.setItem('selectedFont', button.dataset.font);
    markEdited();
    showSaved();
  });
});

sizeRadios.forEach(radio => {
  radio.addEventListener('change', () => {
    if (radio.checked) {
      applyTextSize(radio.value);
      localStorage.setItem('selectedTextSize', radio.value);
      markEdited();
      showSaved();
    }
  });
});

alignRadios.forEach(radio => {
  radio.addEventListener('change', () => {
    if (radio.checked) {
      applyTextAlign(radio.value);
      localStorage.setItem('selectedTextAlign', radio.value);
      markEdited();
      showSaved();
    }
  });
});

if (editor) {
  applyFont(localStorage.getItem('selectedFont') || DEFAULT_FONT);
  applyTextSize(localStorage.getItem('selectedTextSize') || DEFAULT_SIZE);
  applyTextAlign(localStorage.getItem('selectedTextAlign') || DEFAULT_ALIGN);
}

if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    window.DigiCanvas?.updateDocHeight?.();
  });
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

function applyTemplate(paperUrl) {
  const template = paperUrl || savedTemplate || 'assets/templates/Paper-plain.jpg';
  const surface = document.getElementById('letter-surface');
  if (surface) {
    surface.style.backgroundImage = `url('${template}')`;
    surface.style.backgroundRepeat = 'repeat-y';
    surface.style.backgroundSize = '500px auto';
    surface.style.backgroundPosition = 'top center';
  }
  if (editor) {
    editor.style.backgroundImage = 'none';
    editor.style.backgroundColor = 'transparent';
  }
}

if (editor) {
  applyTemplate(savedTemplate);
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
  fontBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = fontTray.classList.toggle('hidden') === false;
    fontBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  document.addEventListener('click', (e) => {
    if (fontTray.classList.contains('hidden')) return;
    if (fontTray.contains(e.target) || fontBtn.contains(e.target)) return;
    fontTray.classList.add('hidden');
    fontBtn.setAttribute('aria-expanded', 'false');
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !fontTray.classList.contains('hidden')) {
      e.preventDefault();
      fontTray.classList.add('hidden');
      fontBtn.setAttribute('aria-expanded', 'false');
      fontBtn.focus();
    }
  });
  const trayTabFont = document.getElementById('tray-tab-font');
  const trayTabLayout = document.getElementById('tray-tab-layout');
  const traySectionFont = document.getElementById('tray-section-font');
  const traySectionLayout = document.getElementById('tray-section-layout');
  const traySectionLabel = document.getElementById('tray-section-label');

  function switchTraySection(section) {
    const isFont = section === 'font';
    if (trayTabFont) trayTabFont.setAttribute('aria-selected', isFont ? 'true' : 'false');
    if (trayTabLayout) trayTabLayout.setAttribute('aria-selected', isFont ? 'false' : 'true');
    if (traySectionFont) traySectionFont.classList.toggle('hidden', !isFont);
    if (traySectionLayout) traySectionLayout.classList.toggle('hidden', isFont);
    if (traySectionLabel) {
      traySectionLabel.textContent = isFont ? 'Choose handwriting' : 'Letter formatting';
    }
  }

  trayTabFont?.addEventListener('click', () => switchTraySection('font'));
  trayTabLayout?.addEventListener('click', () => switchTraySection('layout'));

  [trayTabFont, trayTabLayout].filter(Boolean).forEach(tab => {
    tab.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const target = (e.currentTarget === trayTabFont) ? trayTabLayout : trayTabFont;
        if (target) {
          target.focus();
          switchTraySection(target === trayTabFont ? 'font' : 'layout');
        }
      }
    });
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
    window.DigiCanvas?.updateDocHeight?.();
    clearTimeout(typingTimer);
    typingTimer = setTimeout(showSaved, 600);
  });

  const savedDraft = localStorage.getItem('letterDraft');
  if (savedDraft) {
    editor.value = savedDraft;
  }
  window.DigiCanvas?.updateDocHeight?.();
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
