/* Photo frames, shared by the desk, the seal preview and the recipient page.
 *
 * Every frame image is 648 x 845 with a transparent window for the photo.
 * "box" is where the photo sits inside the frame, as percentages of the
 * frame: [left, top, width, height]. The photo is cropped to fill it.
 *
 * A photo saved without a frame (every letter sent before frames existed)
 * is shown in the polaroid, so old letters look exactly as they did.
 * Keep the keys in sync with PHOTO_FRAMES in letter-store.js.
 */
(function () {
  const FRAMES = {
    polaroid: { label: "Polaroid",      src: assetUrl("assets/ui/frame-polaroid.webp"), box: [11.2, 9.2, 78.2, 67.7] },
    deckle:   { label: "Old print",     src: assetUrl("assets/ui/frame-deckle.webp"),   box: [7.72, 5.92, 84.57, 84.02] },
    corners:  { label: "Photo corners", src: assetUrl("assets/ui/frame-corners.webp"),  box: [2.47, 1.89, 95.06, 96.21] },
    tape:     { label: "Ribbon",        src: assetUrl("assets/ui/frame-tape.webp"),     box: [6.79, 7.57, 86.42, 87.1] },
  };
  const ORDER = ["polaroid", "deckle", "corners", "tape"];

  function key(k) {
    return Object.prototype.hasOwnProperty.call(FRAMES, k) ? k : "polaroid";
  }

  // Puts a photo wrapper (.dl-photo-image + .dl-photo-frame inside) in a frame.
  function apply(wrap, k) {
    if (!wrap) return;
    const name = key(k);
    const f = FRAMES[name];
    wrap.dataset.frame = name;
    const frame = wrap.querySelector(".dl-photo-frame");
    if (frame && frame.getAttribute("src") !== f.src) frame.src = f.src;
    const img = wrap.querySelector(".dl-photo-image");
    if (img) {
      const [l, t, w, h] = f.box;
      // "important" because the stylesheet sizes desk stickers with !important
      img.style.setProperty("position", "absolute");
      img.style.setProperty("left", `${l}%`, "important");
      img.style.setProperty("top", `${t}%`, "important");
      img.style.setProperty("width", `${w}%`, "important");
      img.style.setProperty("height", `${h}%`, "important");
      img.style.setProperty("object-fit", "cover");
    }
  }

  window.DigiFrames = { FRAMES, ORDER, key, apply };
})();
