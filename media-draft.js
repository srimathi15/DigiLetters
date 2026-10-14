/* Local media draft. Blobs live in IndexedDB, never in localStorage.
   One atomic IDB replacement per edit; memory changes only after persistence.
   UUID revision joins the existing text fingerprint, without embedding bytes. */
(function () {
  const LIMIT = 7000000, VOICE_LIMIT = 900000, VOICE_SECONDS = 180;
  let state = { photos: [], voice: null }, database, queue = Promise.resolve();
  const urls = new Set();
  const req = r => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
  const done = t => new Promise((resolve, reject) => { t.oncomplete = resolve; t.onerror = () => reject(t.error); t.onabort = () => reject(t.error || new Error('Draft storage was interrupted.')); });
  const ready = (async () => {
    const r = indexedDB.open('DigiLetters-media', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('draft');
    database = await req(r);
    const saved = await req(database.transaction('draft').objectStore('draft').get('current'));
    if (saved) state = saved;
    // Recover revision if a previous tab closed between IDB and localStorage writes.
    if (state.revision) localStorage.setItem('mediaRevision', state.revision);
    else localStorage.removeItem('mediaRevision');
    return state;
  })();
  ready.catch(() => {}); // callers display the failure and disable unsafe navigation
  function size(s = state) {
    return s.photos.reduce((n, p) => n + p.blob.size + p.thumb.size, 0) + (s.voice?.blob.size || 0);
  }
  function edit(change) {
    const task = queue.then(async () => {
      await ready;
      const next = { ...state, photos: state.photos.map(p => ({ ...p })), voice: state.voice && { ...state.voice } };
      change(next);
      const prevSize = size(state);
      const nextSize = size(next);
      if (nextSize > LIMIT) {
        // Preserve existing oversized drafts: allow reductions and layout edits, reject additions
        if (prevSize > LIMIT && nextSize <= prevSize) {
          // Allowed: reducing or maintaining size on existing oversized draft
        } else {
          const limitMb = Math.round(LIMIT / 1000000);
          if (prevSize > LIMIT) {
            throw new Error(`This draft has ${(prevSize / 1000000).toFixed(2)} MB of media, exceeding the ${limitMb} MB limit. Delete media before adding more.`);
          }
          throw new Error(`This would exceed the ${limitMb} MB media budget. Remove something first.`);
        }
      }
      next.revision = crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].join('-');
      const t = database.transaction('draft', 'readwrite'); const complete = done(t);
      t.objectStore('draft').put(next, 'current'); await complete;
      state = next;
      localStorage.setItem('mediaRevision', next.revision);
      localStorage.removeItem('letterSealed');
      document.dispatchEvent(new CustomEvent('media-changed'));
      document.dispatchEvent(new CustomEvent('letter-saved'));
      return next;
    });
    queue = task.catch(() => {});
    return task;
  }
  async function clear() {
    await queue; await ready;
    const t = database.transaction('draft', 'readwrite'); const complete = done(t);
    t.objectStore('draft').delete('current'); await complete;
    state = { photos: [], voice: null }; localStorage.removeItem('mediaRevision');
    document.dispatchEvent(new CustomEvent('media-changed'));
  }
  function url(blob) { const u = URL.createObjectURL(blob); urls.add(u); return u; }
  function revoke(u) { if (urls.delete(u)) URL.revokeObjectURL(u); }
  window.addEventListener('pagehide', () => { for (const u of urls) URL.revokeObjectURL(u); urls.clear(); });
  window.DigiMedia = { LIMIT, VOICE_LIMIT, VOICE_SECONDS, ready, edit, clear, size, url, revoke,
    snapshot: () => state, settled: async () => { await ready; await queue; return state; } };
})();
