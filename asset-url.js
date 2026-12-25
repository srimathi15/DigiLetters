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

  /* Fetch the next pages and what they need while this one is being read, so
     they open at once. Not on a slow or metered connection. */
  window.warmPages = (...pages) => {
    const net = navigator.connection;
    if (net?.saveData || /2g/.test(net?.effectiveType || "")) return;
    const go = () => setTimeout(async () => {
      for (const page of pages) {
        try {
          const html = await (await fetch(page, { priority: "low" })).text();
          const doc = new DOMParser().parseFromString(html, "text/html");
          doc.querySelectorAll('script[src], link[rel="stylesheet"], img[src]:not([loading="lazy"])').forEach((el) => {
            const at = el.getAttribute("src") || el.getAttribute("href");
            if (/^https?:/.test(at)) return;
            fetch(new URL(at, location.href), { priority: "low" }).catch(() => {});
          });
        } catch { /* it will simply load when it is opened */ }
      }
    }, 1800);
    if (document.readyState === "complete") go(); else window.addEventListener("load", go, { once: true });
  };
})();
