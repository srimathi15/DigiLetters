/**
 * DigiLetters — shared envelope stage
 *
 * Used by the seal page (seal.js) and the recipient page (view.js), so the
 * sender and the recipient always see exactly the same envelope.
 *
 * The stage is 1200 x 1900 "stage pixels", scaled to fit its frame:
 *   - letter at the top (500 x 600 shown at 1.3x, so 650 x 780)
 *   - envelope art (1200 x 1200) placed at y 700
 * Envelope points come from assets/envelope/geometry.json + 700.
 *
 * Needs letter-render.js (window.DigiLetter) to be loaded first.
 */
(function () {
  const STAGE_W = 1200;
  const STAGE_H = 1900;
  const ENV_TOP = 700;              // where the envelope art sits on the stage
  const FOLD_LINE = ENV_TOP + 440;  // flap hinge
  const SEAL_CENTRE = { x: 600, y: ENV_TOP + 760 };
  const SEAL_REST = { left: 960, top: 520 }; // seal waiting beside the letter
  const SEAL_SIZE = 190;
  const LETTER_SCALE = 1.3;
  const LETTER_IN_POCKET_Y = FOLD_LINE + 25; // top of the folded letter inside
  const SETTLE_SHIFT = -350;        // envelope moves up to the middle when sealed

  // how far the seal travels from its resting spot to the flap
  const SEAL_TO = {
    x: SEAL_CENTRE.x - SEAL_SIZE / 2 - SEAL_REST.left,
    y: SEAL_CENTRE.y - SEAL_SIZE / 2 - SEAL_REST.top,
  };

  // The keys are what is saved with a letter (firestore.rules). The names are
  // what people read; the artwork was redrawn in December 2026.
  const ENVELOPES = { kraft: "Peach", ivory: "Cream", sage: "Cherry" };
  const SEALS = {
    "red-floral": "Bow",
    quill: "Quill",
    "gold-wheat": "Heart",
    "green-moon": "Moon",
  };
  const DEFAULT_ENVELOPE = "kraft";
  const DEFAULT_SEAL = "red-floral";
  const ENVELOPE_PARTS = ["flap-open", "back", "front", "flap-closed"];

  function envelopeSrc(colour, part) {
    if (!ENVELOPES[colour]) colour = DEFAULT_ENVELOPE;
    return `assets/envelope/${colour}/env-${part}.webp`;
  }

  /** kind: "whole", "half-left" or "half-right" */
  function sealSrc(design, kind) {
    if (!SEALS[design]) design = DEFAULT_SEAL;
    return `assets/seal/seal-${design}-${kind || "whole"}.png`;
  }

  /** Scale the 1200 px stage to the frame's width, now and on resize. */
  function fitStage(frame, stage) {
    if (!frame || !stage) return;
    const fit = () => {
      const scale = frame.clientWidth / STAGE_W || 1;
      stage.style.transform = `scale(${scale})`;
      stage.dataset.scale = String(scale);
    };
    fit();
    if (window.ResizeObserver) new ResizeObserver(fit).observe(frame);
    else window.addEventListener("resize", fit);
  }

  /** The flap's hinge, measured inside the 1200 x 1200 envelope image. */
  function flapOrigin() {
    return `50% ${(440 / 1200) * 100}%`;
  }

  /**
   * Draw the letter into `container` as two halves so it can fold.
   * Returns { foldTop, foldBottom, foldFront, foldBack, foldShade }.
   */
  function buildFoldingLetter(container, letter, media) {
    if (!container || !letter || !window.DigiLetter) return {};
    container.innerHTML = "";

    // top half: the upper 300 px of the letter
    const foldTop = document.createElement("div");
    foldTop.className = "fold-half";
    foldTop.style.top = "0";
    foldTop.style.zIndex = "1"; // keeps its stickers under the folded-over half
    const topInner = document.createElement("div");
    DigiLetter.renderLetter(topInner, letter, media, { foldPreview: true });
    foldTop.appendChild(topInner);

    // bottom half: the lower 300 px. It hinges on its top edge.
    const foldBottom = document.createElement("div");
    foldBottom.className = "fold-half";
    foldBottom.style.top = "300px";
    foldBottom.style.transformOrigin = "50% 0%";
    foldBottom.style.zIndex = "2";

    const foldFront = document.createElement("div");
    foldFront.style.position = "absolute";
    foldFront.style.left = "0";
    foldFront.style.top = "-300px";
    DigiLetter.renderLetter(foldFront, letter, media, { foldPreview: true });
    foldFront.style.position = "absolute";

    // the back of the paper, seen once the half has turned over.
    // Plain paper: the back of a sheet has no printed corners.
    const foldBack = document.createElement("div");
    foldBack.style.cssText =
      "position:absolute;inset:0;visibility:hidden;background-size:500px 600px;" +
      "background-position:center bottom;filter:brightness(0.96) saturate(1.15);" +
      "transform:scaleY(-1);";
    foldBack.style.backgroundImage = "url('assets/templates/Paper-plain.jpg')";

    // a soft shadow that deepens as the paper turns
    const foldShade = document.createElement("div");
    foldShade.style.cssText =
      "position:absolute;inset:0;opacity:0;pointer-events:none;" +
      "background:linear-gradient(to bottom, rgba(40,25,10,0.35), rgba(40,25,10,0.05));";

    foldBottom.append(foldFront, foldBack, foldShade);
    container.append(foldTop, foldBottom);
    return { foldTop, foldBottom, foldFront, foldBack, foldShade };
  }

  /** Show the printed side (true) or the plain back (false) of the bottom half. */
  function setFaces(parts, showFront) {
    if (!parts || !parts.foldFront || !parts.foldBack) return;
    parts.foldFront.style.visibility = showFront ? "visible" : "hidden";
    parts.foldBack.style.visibility = showFront ? "hidden" : "visible";
  }

  window.DigiStage = {
    STAGE_W, STAGE_H, ENV_TOP, FOLD_LINE, SEAL_CENTRE, SEAL_REST, SEAL_SIZE,
    LETTER_SCALE, LETTER_IN_POCKET_Y, SETTLE_SHIFT, SEAL_TO,
    ENVELOPES, SEALS, DEFAULT_ENVELOPE, DEFAULT_SEAL, ENVELOPE_PARTS,
    envelopeSrc, sealSrc, fitStage, flapOrigin, buildFoldingLetter, setFaces,
  };
})();
