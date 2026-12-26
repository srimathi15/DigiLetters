const editor = document.getElementById('letter-editor');

// Any change to the letter breaks the seal: it has to be sealed again.
// Changes to an existing draft also adopt shared-scroll layout.
// An edit also means the letter is no longer "finished": whatever was sent
// before, this is now a letter the writer is still working on.
function markEdited() {
  localStorage.removeItem('letterSealed');
  localStorage.removeItem('letterFinished');
  if (localStorage.getItem('letterLayout') !== 'shared-scroll') {
    localStorage.setItem('letterLayout', 'shared-scroll');
  }
}
window.markEdited = markEdited;

/* ---------- a sent letter is finished: the desk starts fresh ---------- */
/* The draft is kept on the device so a refresh, a closed tab or a flat
   battery never loses an unsent letter. Once a letter has been sent it is
   safe in the database, so coming back to the desk starts a new one instead
   of reopening the old words.

   "letterFinished" is set by seal.js only after a letter is really sent, and
   is removed by markEdited() above and by "Unseal and edit". So an unsent
   draft is never cleared, and neither is a sent letter the writer has gone
   back to work on. This runs on the paper chooser as well as the desk,
   because choosing a paper is the other way a new letter begins. */
(function clearFinishedLetter() {
  if (localStorage.getItem('letterFinished') !== '1') return;
  ['letterDraft', 'letterAligns', 'letterStickers', 'letterSealed', 'envelopeNames', 'selectedTemplate', 'letterFinished', 'mediaRevision', 'letterDraftSnapshot_preSharedScroll']
    .forEach((key) => localStorage.removeItem(key));
  try {
    // the photos and the voice note live in IndexedDB, not localStorage
    window.DigiMedia?.clear?.();
  } catch {
    /* the desk still opens empty; stale media is cleared on the next edit */
  }
  // lets the desk offer the link to that letter one last time
  try { sessionStorage.setItem('showLastLink', '1'); } catch {}
})();

/* ---------- a paper picked on the home page (write.html?paper=floral) ---------- */
/* An empty desk simply gets that paper. A letter that is still being written is
   never changed without asking: see askAboutPaper below. */
const pickedPaper = (() => {
  const picked = new URLSearchParams(window.location.search).get('paper');
  if (picked === null || !document.getElementById('letter-editor')) return null;
  window.history.replaceState(null, '', window.location.pathname + window.location.hash);
  if (!/^(plain|floral|ornate|speckled|blotchy|crumpled)$/.test(picked)) return null;
  const path = `assets/templates/Paper-${picked}.jpg`;
  if (letterInProgress()) return { path, picture: `assets/ui/papers/${picked}.webp` };
  localStorage.setItem('selectedTemplate', path);
  markEdited();
  try { sessionStorage.removeItem('showLastLink'); } catch {}
  return null;
})();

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

  // Only a draft written before the shared-scroll layout (it has no
  // "letterLayout" yet) needs a safety copy. A current draft is already
  // safe, and a copy would keep the words in the browser after the writer
  // clears the letter or sends it.
  if (!localStorage.getItem(SNAPSHOT_KEY) && !localStorage.getItem("letterLayout")) {
    const template = localStorage.getItem("selectedTemplate");
    const font = localStorage.getItem("selectedFont");
    const size = localStorage.getItem("selectedTextSize");
    if (isNonEmptyDraft) {
      const snap = {
        timestamp: new Date().toISOString(),
        letterDraft: draft || "",
        letterStickers: stickers || "[]",
        selectedTemplate: template || "",
        selectedFont: font || "",
        selectedTextSize: size || "",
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

const { ALL_HANDS, ALL_SIZES, HAND, SIZE } = DigiHand;
const fontButtons = document.querySelectorAll('[data-font]');
const sizeRadios = document.querySelectorAll('input[name="text-size"]');
const alignRadios = document.querySelectorAll('input[name="text-align"]');
const lineSizes = document.querySelectorAll('input[name="line-size"]');
const alignWhat = document.querySelectorAll('input[name="align-what"]');
const wholeLetter = () => [...alignWhat].some((radio) => radio.checked && radio.value === 'all');

function applyFont(fontClass) {
  if (!ALL_HANDS.includes(fontClass)) fontClass = HAND;
  if (editor) {
    editor.classList.remove(...ALL_HANDS);
    editor.classList.add(fontClass);
  }
  fontButtons.forEach(button => {
    button.setAttribute('aria-pressed', button.dataset.font === fontClass ? 'true' : 'false');
  });
  if (editor?.classList.contains('shows-line')) showSide();
  window.DigiCanvas?.updateDocHeight?.();
}

function applyTextSize(size) {
  if (!ALL_SIZES.includes(size)) size = SIZE;
  if (editor) {
    editor.classList.remove(...ALL_SIZES.map((s) => `text-size-${s}`));
    editor.classList.add(`text-size-${size}`);
  }
  sizeRadios.forEach(radio => {
    radio.checked = radio.value === size;
  });
  if (editor?.classList.contains('shows-line')) showSide();
  window.DigiCanvas?.updateDocHeight?.();
}

/* The buttons show where the line with the cursor sits, and whether it is a bigger one. */
function showSide() {
  const side = editor?.side(wholeLetter());
  alignRadios.forEach((radio) => { radio.checked = radio.value === side; });
  if (!editor || !alignRadios.length) return;
  const whole = wholeLetter();
  lineSizes.forEach((radio) => { radio.checked = radio.value === (editor.isBig() ? 'b' : 'n'); });
  document.getElementById('size-all').classList.toggle('hidden', !whole);
  document.getElementById('size-line').classList.toggle('hidden', whole);
  document.getElementById('line-hint').classList.toggle('hidden', whole);
  // the red mark beside the chosen line; never part of the letter
  const { top, height } = editor.lineBox();
  editor.classList.toggle('shows-line', !whole);
  editor.style.setProperty('--line-top', `${top}px`);
  editor.style.setProperty('--line-height', `${height}px`);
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

alignRadios.forEach((radio) => {
  radio.addEventListener('change', () => { if (radio.checked) editor.setSide(radio.value, wholeLetter()); });
});
alignWhat.forEach((radio) => radio.addEventListener('change', showSide));
lineSizes.forEach((radio) => radio.addEventListener('change', () => {
  if (radio.checked) editor.setBig(radio.value === 'b');
  showSide();
}));

if (editor) {
  applyFont(localStorage.getItem('selectedFont') || HAND);
  applyTextSize(localStorage.getItem('selectedTextSize') || SIZE);
  editor.addEventListener('linechange', showSide);
  editor.addEventListener('input', showSide);
}

if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    window.DigiCanvas?.updateDocHeight?.();
  });
}

/* ---------- paper (template) ---------- */

const templateCards = document.querySelectorAll('[data-template]');

/* Every sheet shows how the letter really begins, in the chosen handwriting. */
if (templateCards.length) {
  const text = localStorage.getItem('letterDraft') || '';
  const line = text.split('\n').find((l) => l.trim());
  const font = localStorage.getItem('selectedFont');
  document.querySelectorAll('[data-first-line]').forEach((el) => {
    if (line) el.textContent = line.trim().slice(0, 120);
    if (font && /^font-[a-z]+$/.test(font)) el.classList.replace('font-aurore', font);
  });
}

/* Fetch what the next page needs before it is asked for, so nothing blinks:
   the full sheet as soon as a finger lands on it, and on the desk the
   envelope the letter will go into. */
const fetchAhead = (urls) => urls.forEach((u) => { new Image().src = assetUrl(u); });
if (document.getElementById('letter-editor')) {
  window.addEventListener('load', () => setTimeout(() => {
    const colour = localStorage.getItem('envelopeColour') || 'kraft';
    if (!/^(kraft|ivory|sage)$/.test(colour)) return;
    fetchAhead(['flap-open', 'back', 'front', 'flap-closed'].map((p) => `assets/envelope/${colour}/env-${p}.webp`));
  }, 1500));
}

templateCards.forEach(card => {
  card.addEventListener('pointerdown', () => fetchAhead([
    card.dataset.template,
    card.dataset.template.replace('templates/', 'templates/middle/'),
  ]));
  card.addEventListener('click', () => {
    localStorage.setItem('selectedTemplate', card.dataset.template);
    markEdited();
    // they have committed to a letter, so the last one's link is no longer
    // what they are looking for
    try { sessionStorage.removeItem('showLastLink'); } catch {}
    // the sheet that was tapped is the one that lands on the desk
    document.querySelectorAll('.paper-sheet').forEach((s) => (s.style.viewTransitionName = ''));
    const sheet = card.querySelector('.paper-sheet');
    if (sheet) sheet.style.viewTransitionName = 'sheet';
    window.location.href = 'write.html';
  });
});

if (templateCards.length) window.warmPages?.('write.html');
if (editor) window.warmPages?.('seal.html');

const savedTemplate = localStorage.getItem('selectedTemplate');

// Show which paper is currently chosen on the template page
templateCards.forEach(card => {
  const isChosen = card.dataset.template === savedTemplate;
  card.setAttribute('aria-pressed', isChosen ? 'true' : 'false');
});

function applyTemplate(paperUrl) {
  const template = paperUrl || savedTemplate || 'assets/templates/Paper-plain.jpg';
  const surface = document.getElementById('letter-surface');
  if (surface) {
    // The sheet is one 500 x 600 picture, and some papers are decorated at the
    // corners. A letter can be any length, so repeating the whole sheet would
    // repeat those corners down the page. The paper is painted in three parts
    // instead: the top of the sheet, the bottom of the sheet, and a plain
    // strip from the middle of the same sheet repeating between them.
    // letter-render.js does the same thing for the person reading the letter.
    const cut = template.lastIndexOf('/');
    const middle = cut < 0 ? template : `${template.slice(0, cut)}/middle${template.slice(cut)}`;
    surface.style.backgroundImage = `url('${assetUrl(middle)}')`;
    surface.style.backgroundRepeat = 'repeat-y';
    surface.style.backgroundSize = '500px 200px';
    surface.style.backgroundPosition = 'center 300px';
    surface.querySelectorAll('.dl-paper-top, .dl-paper-bottom').forEach((piece) => {
      piece.style.backgroundImage = `url('${assetUrl(template)}')`;
    });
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
  "What would you tell them if they were sitting next to you?",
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
  if (promptCard) {
    promptCard.classList.remove('hidden');
    promptCard.scrollIntoView({ block: 'nearest' });
  }
}

if (inspireBtn && promptDisplay) {
  inspireBtn.addEventListener('click', showPrompt);
  // the line on the empty paper; it steps aside for the card, so the focus goes there
  document.getElementById('ask-bird')?.addEventListener('click', () => {
    showPrompt();
    document.getElementById('prompt-next')?.focus({ preventScroll: true });
  });
  document.getElementById('prompt-next')?.addEventListener('click', showPrompt);
  document.getElementById('prompt-close')?.addEventListener('click', () => {
    promptCard.classList.add('hidden');
  });
}

/* ---------- toolbar panels: font tray and sticker drawer ---------- */

const fontBtn = document.getElementById('font-btn');
const fontTray = document.getElementById('font-tray');

if (fontBtn && fontTray) {
  /* With "This line" chosen, a tap on the paper picks a line: the panel stays, and on
     phones the keyboard does not come up over it. */
  const layoutPart = document.getElementById('tray-section-layout');
  const choosingLine = () => !wholeLetter() && ![fontTray, layoutPart].some((el) => el.classList.contains('hidden'));
  const holdKeyboard = () => {
    if (choosingLine() && matchMedia('(max-width: 1023px)').matches) editor.setAttribute('inputmode', 'none');
    else editor.removeAttribute('inputmode');
  };
  const watch = new MutationObserver(holdKeyboard);
  [fontTray, layoutPart].forEach((el) => watch.observe(el, { attributeFilter: ['class'] }));
  alignWhat.forEach((radio) => radio.addEventListener('change', holdKeyboard));

  fontBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = fontTray.classList.toggle('hidden') === false;
    fontBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  document.addEventListener('click', (e) => {
    if (fontTray.classList.contains('hidden')) return;
    if (fontTray.contains(e.target) || fontBtn.contains(e.target)) return;
    if (choosingLine() && editor.contains(e.target)) return;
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
  document.getElementById('tray-close')?.addEventListener('click', () => {
    fontTray.classList.add('hidden');
    fontBtn.setAttribute('aria-expanded', 'false');
    fontBtn.focus();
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
      traySectionLabel.textContent = isFont ? 'Choose handwriting' : 'Size and alignment';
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
  // On phones, close the drawer after a sticker is added so it can be seen.
  // For a moment afterwards, a stray click from that same tap is ignored, so it
  // cannot land on the Seal & send bar that was underneath the sticker.
  let ignoreClicksUntil = 0;
  document.addEventListener('click', (e) => {
    if (performance.now() < ignoreClicksUntil && !drawer.contains(e.target)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
  ['sticker-selected', 'sticker-place'].forEach(name => {
    document.addEventListener(name, () => {
      if (!phoneLayout.matches) return;
      setDrawer(false);
      ignoreClicksUntil = performance.now() + 500;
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
    if (/[^l]/.test(editor.aligns)) localStorage.setItem('letterAligns', editor.aligns);
    else localStorage.removeItem('letterAligns');
    showSide();
    markEdited();
    window.DigiCanvas?.typed?.();
    clearTimeout(typingTimer);
    typingTimer = setTimeout(showSaved, 600);
  });

  const savedDraft = localStorage.getItem('letterDraft');
  if (savedDraft) {
    editor.write(savedDraft, localStorage.getItem('letterAligns'));
    showSide();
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

/* ---------- the link to the letter that was just sent ---------- */
/* The desk clears itself after a letter is sent (see the top of this file).
   The link to that letter is offered once, on the next visit to the desk, so
   a writer who closed the tab before pasting it anywhere is not stranded.
   "Hide" or any navigation away ends the offer; the letter itself stays in
   the database for its usual 30 days either way. */
(function offerLastLink() {
  const note = document.getElementById('last-link-note');
  if (!note) return;
  let shouldShow = false;
  try { shouldShow = sessionStorage.getItem('showLastLink') === '1'; } catch {}
  if (!shouldShow) return;
  // only while the desk is still empty: once a new letter is under way the
  // offer would be talking about something the writer has moved on from
  if ((localStorage.getItem('letterDraft') || '').trim()) return;

  let sent = null;
  try { sent = JSON.parse(localStorage.getItem('sentLetter') || 'null'); } catch {}
  if (!sent || typeof sent.id !== 'string' || !sent.id) return;

  const url = new URL(`view.html?id=${encodeURIComponent(sent.id)}`, window.location.href).href;
  const status = document.getElementById('last-link-status');
  note.classList.remove('hidden');

  const close = () => {
    note.classList.add('hidden');
    try { sessionStorage.removeItem('showLastLink'); } catch {}
  };

  document.getElementById('last-link-copy')?.addEventListener('click', async () => {
    let copied = false;
    if (navigator.clipboard && window.isSecureContext) {
      try { await navigator.clipboard.writeText(url); copied = true; } catch { copied = false; }
    }
    if (!copied) {
      // older browsers, and phones on plain http: offer the link to select
      const field = document.createElement('input');
      field.readOnly = true;
      field.value = url;
      field.className = 'mt-2 w-full border border-rouge/60 bg-white/70 px-2 py-1 font-type text-xs text-ink';
      note.insertBefore(field, note.firstChild.nextSibling);
      field.focus();
      field.select();
      try { copied = document.execCommand('copy'); } catch { copied = false; }
    }
    if (status) {
      status.textContent = copied
        ? 'Copied. Paste it into a message to send your letter.'
        : 'Press and hold the link above to copy it.';
    }
    if (copied) setTimeout(close, 2000);
  });

  document.getElementById('last-link-close')?.addEventListener('click', close);
})();

/* ---------- starting a new letter on purpose ---------- */
/* The desk keeps an unsent letter through a refresh, a closed tab or a flat
   battery, and clears itself only once a letter has been sent. A browser
   cannot tell "I have finished with this" apart from "the page went away",
   so the writer has to say so. They are asked in the two places where they
   would think of it: on the desk, and on the paper chooser where a letter
   begins. */

async function clearTheLetter() {
  try {
    // the photos and the voice note live in IndexedDB, not localStorage
    await window.DigiMedia?.clear?.();
  } catch {
    /* the letter is cleared anyway; leftover media is replaced on the next edit */
  }
  ['letterDraft', 'letterAligns', 'letterStickers', 'letterSealed', 'envelopeNames', 'selectedTemplate', 'letterFinished', 'letterDraftSnapshot_preSharedScroll']
    .forEach((key) => localStorage.removeItem(key));
  try { sessionStorage.removeItem('showLastLink'); } catch {}
}

function letterInProgress() {
  if ((localStorage.getItem('letterDraft') || '').trim()) return true;
  if (localStorage.getItem('mediaRevision')) return true;
  try {
    const stickers = JSON.parse(localStorage.getItem('letterStickers') || '[]');
    return Array.isArray(stickers) && stickers.length > 0;
  } catch {
    return false;
  }
}

/* On the desk: a way out for a letter the writer has decided against. */
(function startOver() {
  const btn = document.getElementById('start-over');
  const card = document.getElementById('start-over-card');
  if (!btn || !card) return;

  const hide = () => card.classList.add('hidden');

  btn.addEventListener('click', () => {
    if (!card.classList.contains('hidden')) return hide();
    card.classList.remove('hidden');
    // the card sits above the letter, so bring it into view from down here
    card.scrollIntoView({ block: 'center', behavior: 'smooth' });
    document.getElementById('start-over-no')?.focus();
  });

  document.getElementById('start-over-no')?.addEventListener('click', hide);

  document.getElementById('start-over-yes')?.addEventListener('click', async (event) => {
    event.currentTarget.disabled = true;
    await clearTheLetter();
    window.location.href = 'templates.html';
  });
})();

/* On the desk, coming from a paper on the home page with a letter unfinished. */
(function askAboutPaper() {
  const card = document.getElementById('paper-ask');
  if (!card || !pickedPaper) return;
  document.getElementById('paper-ask-picture').src = assetUrl(pickedPaper.picture);
  card.classList.remove('hidden');
  const hide = () => { card.classList.add('hidden'); editor?.focus({ preventScroll: true }); };
  const use = () => {
    localStorage.setItem('selectedTemplate', pickedPaper.path);
    markEdited();
    applyTemplate(pickedPaper.path);
  };
  document.getElementById('paper-ask-keep')?.addEventListener('click', hide);
  document.getElementById('paper-ask-move')?.addEventListener('click', () => { use(); hide(); });
  document.getElementById('paper-ask-new')?.addEventListener('click', () => {
    document.getElementById('paper-ask-sure').classList.remove('hidden');
    document.getElementById('paper-ask-no').focus();
  });
  document.getElementById('paper-ask-no')?.addEventListener('click', () => {
    document.getElementById('paper-ask-sure').classList.add('hidden');
  });
  document.getElementById('paper-ask-yes')?.addEventListener('click', async (event) => {
    event.currentTarget.disabled = true;
    await clearTheLetter();
    use();
    window.location.reload();
  });
})();

/* On the paper chooser: says that a letter is already waiting, so picking a
   sheet is never a surprise. Picking one is still allowed and still means
   "change my paper", which is what this page offers. */
(function noticeLetterInProgress() {
  const card = document.getElementById('in-progress-card');
  if (!card || !letterInProgress()) return;
  card.classList.remove('hidden');

  const confirmPanel = document.getElementById('in-progress-confirm');
  document.getElementById('in-progress-new')?.addEventListener('click', () => {
    confirmPanel?.classList.toggle('hidden');
    document.getElementById('in-progress-no')?.focus();
  });
  document.getElementById('in-progress-no')?.addEventListener('click', () => {
    confirmPanel?.classList.add('hidden');
  });
  document.getElementById('in-progress-yes')?.addEventListener('click', async (event) => {
    event.currentTarget.disabled = true;
    await clearTheLetter();
    // start the page again, so the chosen-paper mark and this card are right
    window.location.reload();
  });
})();
