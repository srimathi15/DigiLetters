const editor = document.getElementById('letter-editor');

const fontButtons = document.querySelectorAll('[data-font]');

fontButtons.forEach(button => {
  button.addEventListener('click', () => {
    editor.classList.remove('font-caveat', 'font-apple', 'font-shadows');
    editor.classList.add(button.dataset.font);
    localStorage.setItem('selectedFont', button.dataset.font);
  });
});

const savedFont = localStorage.getItem('selectedFont');
if (editor && savedFont) {
  editor.classList.add(savedFont);
}

const templateCards = document.querySelectorAll('[data-template]');

templateCards.forEach(card => {
  card.addEventListener('click', () => {
    localStorage.setItem('selectedTemplate', card.dataset.template);
    window.location.href = 'write.html';
  });
});

const savedTemplate = localStorage.getItem('selectedTemplate');

// Show which paper is currently chosen on the template page
templateCards.forEach(card => {
  const isChosen = card.dataset.template === (savedTemplate || 'assets/templates/Paper-plain.jpg');
  card.setAttribute('aria-pressed', isChosen ? 'true' : 'false');
});


if (editor && savedTemplate) {
  editor.style.backgroundImage = `url('${savedTemplate}')`;
  editor.style.backgroundSize = 'cover';
} else if (editor) {
  editor.style.backgroundImage = "url('assets/templates/Paper-plain.jpg')";
  editor.style.backgroundSize = 'cover';
}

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

if (inspireBtn && promptDisplay) {
  inspireBtn.addEventListener('click', () => {
    const randomIndex = Math.floor(Math.random() * prompts.length);
    promptDisplay.textContent = prompts[randomIndex];
  });
}

if (editor) {
  editor.addEventListener('input', () => {
    localStorage.setItem('letterDraft', editor.value);
  });

  const savedDraft = localStorage.getItem('letterDraft');
  if (savedDraft) {
    editor.value = savedDraft;
  }
}
