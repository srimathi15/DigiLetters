const preview = document.getElementById("letter-preview");
const textEl = document.getElementById("letter-text");
const stickersEl = document.getElementById("letter-stickers");
const sealBtn = document.getElementById("seal-send-btn");

const draft = localStorage.getItem("letterDraft") || "";
const font = localStorage.getItem("selectedFont") || "font-caveat";
const template =
  localStorage.getItem("selectedTemplate") || "assets/templates/Paper-plain.jpg";

if (textEl) {
  textEl.textContent = draft;
  if (font) {
    textEl.classList.add(font);
  }
}

if (preview) {
  preview.style.backgroundImage = `url("${template}")`;
}

let stickers = [];
try {
  stickers = JSON.parse(localStorage.getItem("letterStickers") || "[]");
} catch {
  stickers = [];
}

if (stickersEl && Array.isArray(stickers)) {
  stickers.forEach((sticker) => {
    if (!sticker?.file) return;
    const img = document.createElement("img");
    img.src = sticker.file;
    img.alt = sticker.name || "";
    img.style.position = "absolute";
    img.style.left = `${sticker.x}px`;
    img.style.top = `${sticker.y}px`;
    img.style.width = `${sticker.width}px`;
    img.style.height = `${sticker.height}px`;
    img.style.transformOrigin = "center center";
    if (sticker.rotation) {
      img.style.transform = `rotate(${sticker.rotation}deg)`;
    }
    stickersEl.appendChild(img);
  });
}

if (sealBtn) {
  let sealing = false;

  sealBtn.addEventListener("click", () => {
    if (sealing || sealBtn.disabled) return;
    sealing = true;
    sealBtn.disabled = true;

    const wax = document.getElementById("wax-seal");
    if (!wax || typeof gsap === "undefined") {
      sealBtn.textContent = "Sealed";
      return;
    }

    gsap.set(wax, { xPercent: -50, transformOrigin: "50% 50%" });

    gsap
      .timeline({
        onComplete() {
          sealBtn.textContent = "Sealed";
        },
      })
      .fromTo(
        wax,
        { scale: 1.55, rotation: -14 },
        { scale: 0.78, rotation: 10, duration: 0.16, ease: "power3.in" }
      )
      .to(wax, { scale: 1.14, rotation: -5, duration: 0.14, ease: "power2.out" })
      .to(wax, { scale: 1, rotation: -8, duration: 0.22, ease: "back.out(2.4)" });
  });
}
