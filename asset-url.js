/* The address of a picture, sound or list in assets/, with the version of this
 * release on the end. Browsers keep these files for a day; a new version makes
 * them fetch the new ones at once, so old and new art are never mixed.
 *
 * `npm run build` writes the version in (scripts/copy-public.js). Without a
 * build (Live Server) the address stays as it is. Only use this where something
 * is shown: saved letters keep the plain path.
 */
(function () {
  const VERSION = "";
  window.assetUrl = (path) =>
    VERSION && /^assets\/[^?#]+$/.test(path) ? `${path}?v=${VERSION}` : path;
})();
