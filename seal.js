/**
 * DigiLetters — Seal page
 *
 * Shows the letter above an open envelope, lets the writer choose the
 * envelope colour and the wax seal, and (Step 4.2) runs the sealing
 * animation.
 *
 * The stage is 1200 x 1900 "stage pixels": the letter at the top
 * (y 0–780) and the envelope below it (y 700–1900, the 1200 x 1200
 * envelope art). It is scaled to fit the screen, like the letter canvas
 * on the write page.
 *
 * Saved choices (localStorage): envelopeColour, sealDesign.
 */

const STAGE_W = 1200;

const ENVELOPES = { kraft: "Kraft", ivory: "Ivory", sage: "Sage" };
const SEALS = {
  "red-floral": "Red floral",
  quill: "Quill",
  "gold-wheat": "Gold wheat",
  "green-moon": "Green moon",
};
const DEFAULT_ENVELOPE = "kraft";
const DEFAULT_SEAL = "red-floral";

const frame = document.getElementById("seal-frame");
const stage = document.getElementById("seal-stage");
const stageLetter = document.getElementById("stage-letter");
const stageSeal = document.getElementById("stage-seal");
const sealName = document.getElementById("seal-name");
const message = document.getElementById("seal-message");
const sealButtons = [
  document.getElementById("seal-btn"),
  document.getElementById("seal-btn-mobile"),
].filter(Boolean);

/* ---------- scale the stage to the screen ---------- */

function fitStage() {
  if (!frame || !stage) return;
  const scale = frame.clientWidth / STAGE_W || 1;
  stage.style.transform = `scale(${scale})`;
  stage.dataset.scale = String(scale);
}

if (frame && stage) {
  fitStage();
  if (window.ResizeObserver) {
    new ResizeObserver(fitStage).observe(frame);
  } else {
    window.addEventListener("resize", fitStage);
  }
}

/* ---------- the letter ---------- */

const letter = window.DigiLetter ? DigiLetter.readLetter() : null;
if (letter && stageLetter) {
  DigiLetter.renderLetter(stageLetter, letter);
}

/* ---------- envelope colour ---------- */

function applyEnvelope(colour) {
  if (!ENVELOPES[colour]) colour = DEFAULT_ENVELOPE;
  ["flap-open", "back", "front", "flap-closed"].forEach((part) => {
    const img = document.getElementById(`env-${part}`);
    if (img) img.src = `assets/envelope/${colour}/env-${part}.webp`;
  });
  document.querySelectorAll("[data-envelope]").forEach((btn) => {
    btn.setAttribute("aria-pressed", btn.dataset.envelope === colour ? "true" : "false");
  });
  return colour;
}

document.querySelectorAll("[data-envelope]").forEach((btn) => {
  btn.addEventListener("click", () => {
    localStorage.setItem("envelopeColour", applyEnvelope(btn.dataset.envelope));
  });
});

/* ---------- wax seal ---------- */

function applySeal(design) {
  if (!SEALS[design]) design = DEFAULT_SEAL;
  if (stageSeal) {
    stageSeal.src = `assets/seal/seal-${design}-whole.png`;
    stageSeal.alt = `${SEALS[design]} wax seal`;
  }
  if (sealName) sealName.textContent = SEALS[design];
  document.querySelectorAll("[data-seal]").forEach((btn) => {
    btn.setAttribute("aria-pressed", btn.dataset.seal === design ? "true" : "false");
  });
  return design;
}

document.querySelectorAll("[data-seal]").forEach((btn) => {
  btn.addEventListener("click", () => {
    localStorage.setItem("sealDesign", applySeal(btn.dataset.seal));
  });
});

applyEnvelope(localStorage.getItem("envelopeColour") || DEFAULT_ENVELOPE);
applySeal(localStorage.getItem("sealDesign") || DEFAULT_SEAL);

/* ---------- seal button ---------- */

function showMessage(html) {
  if (!message) return;
  message.innerHTML = html;
  message.classList.remove("hidden");
}

sealButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!letter || DigiLetter.isEmpty(letter)) {
      showMessage('Your letter is empty. <a href="write.html" class="underline underline-offset-4">Write a few words first</a>, then come back to seal it.');
      message.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    // Step 4.2 adds the folding, envelope and wax animation here.
    showMessage("Sealing arrives in the next step.");
  });
});
