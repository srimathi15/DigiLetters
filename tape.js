/* Washi tape, ribbon and lace that can be pulled to any length.
 *
 * Every picture in assets/stickers/tape repeats sideways without a join, so a longer
 * strip shows more of the pattern instead of a stretched one. Paper tape gets torn ends;
 * ribbon and lace are cut straight. Used by the desk, the letter (letter-render.js) and
 * the saved copy (keep.js), so a strip looks the same in all three.
 */
(function () {
  const FOLDER = "assets/stickers/tape/";
  // how far each tooth of a torn end goes in, as a part of the tape's width
  const TEETH = [0.05, 0.16, 0.02, 0.13, 0.04, 0.18, 0.01, 0.12, 0.05, 0.15, 0.03];

  const is = (file) => typeof file === "string" && file.startsWith(FOLDER);
  const isPaper = (file) => is(file) && file.startsWith(`${FOLDER}tape-`);

  /* The outline of a strip: [[x, y], ...] */
  function outline(file, w, h) {
    if (!isPaper(file)) return [[0, 0], [w, 0], [w, h], [0, h]];
    const last = TEETH.length - 1;
    const right = TEETH.map((t, i) => [w - t * h, (i / last) * h]);
    const left = TEETH.map((t, i) => [TEETH[(i + 4) % TEETH.length] * h, h - (i / last) * h]);
    return [...right, ...left];
  }

  /* Dress an <img> of the strip in its repeated pattern, at this size. */
  function dress(img, file, w, h) {
    if (!is(file)) return;
    Object.assign(img.style, {
      objectFit: "none",
      objectPosition: "-9999px 0", // the picture itself steps aside for the pattern behind it
      backgroundImage: `url('${assetUrl(file)}')`,
      backgroundSize: "auto 100%",
      backgroundRepeat: "repeat-x",
      clipPath: isPaper(file) ? `polygon(${outline(file, w, h).map(([x, y]) => `${x.toFixed(2)}px ${y.toFixed(2)}px`).join(",")})` : "",
    });
  }

  function draw(ctx, image, file, w, h) {
    ctx.save();
    ctx.beginPath();
    outline(file, w, h).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.clip();
    const tile = (image.naturalWidth * h) / image.naturalHeight;
    for (let x = 0; x < w; x += tile) ctx.drawImage(image, x, 0, tile + 0.3, h);
    ctx.restore();
  }

  window.DigiTape = { is, isPaper, dress, draw };
})();
