/* Photos and one user-started voice recording. No upload occurs on the desk. */
(function () {
  const tools = document.querySelector('.media-tools');
  if (!tools) return;
  tools.classList.remove('hidden');
  const $ = id => document.getElementById(id), M = window.DigiMedia;
  // Maximum decoration Y coordinate allowed for shared-scroll layout.
  // Keep in sync with MAX_DECORATION_Y_SHARED_SCROLL in letter-store.js and sticker-canvas.js.
  const MAX_DECORATION_Y_SHARED_SCROLL = (typeof window !== "undefined" && (window.DigiCanvas?.MAX_DECORATION_Y_SHARED_SCROLL || window.DigiLetterStore?.MAX_DECORATION_Y_SHARED_SCROLL)) || 10000;
  let busy=false, recording=false, recorder, stream, timer, chunks=[], started=0, bytes=0, previewUrl;
  let photoUrls=[];
  let lastVoiceBlob=null;
  const status = text => { $('media-status').textContent=text; };
  const report = e => status(e?.message || 'We could not save this media. Your earlier draft is unchanged.');
  function isSecure() {
    if (typeof window.isSecureContext === 'boolean') return window.isSecureContext;
    return location.protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  }
  function updateVoiceAvailability() {
    const el = $('voice-unavailable');
    const btn = $('voice-record');
    if (!el) return;
    if (!isSecure()) {
      el.textContent = "Voice recording needs HTTPS. It isn’t available on this local HTTP connection.";
      el.classList.remove('hidden');
      btn?.setAttribute('aria-describedby', 'voice-unavailable');
    } else if (!supportedMime()) {
      el.textContent = "Voice recording is not supported by this browser.";
      el.classList.remove('hidden');
      btn?.setAttribute('aria-describedby', 'voice-unavailable');
    } else {
      el.textContent = "";
      el.classList.add('hidden');
      btn?.removeAttribute('aria-describedby');
    }
  }
  function buttonStates() {
    $('photo-gallery').disabled = busy || recording;
    const voiceRecorded = !!M.snapshot().voice;
    const canRecord = isSecure() && !!supportedMime();
    $('voice-record').disabled = busy || recording || voiceRecorded || !canRecord;
    $('voice-delete').disabled = busy || recording;
    $('voice-play-btn').disabled = busy || recording;
    $('voice-stop').classList.toggle('hidden',!recording);
    updateVoiceAvailability();
  }
  function supportedMime() {
    if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) return null;
    return ['audio/webm;codecs=opus','audio/mp4;codecs=mp4a.40.2','audio/mp4','audio/ogg;codecs=opus']
      .find(t=>MediaRecorder.isTypeSupported(t)) || null;
  }
  buttonStates();
  function fmtTime(s) { s=Math.max(0,Math.floor(s||0)); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); }
  function setPlayIcon(playing) {
    $('voice-play-icon').src = assetUrl(playing ? 'assets/ui/icons/icon-pause.png' : 'assets/ui/icons/icon-play.png');
    $('voice-play-btn').setAttribute('aria-label', playing ? 'Pause voice note' : 'Play voice note');
  }
  function showTime(cur, total) { $('voice-time').textContent = fmtTime(cur) + ' / ' + fmtTime(total); }
  function voiceDuration() { const a=$('voice-audio'); return isFinite(a.duration) ? a.duration : (M.snapshot().voice?.duration||0); }
  const LETTER_W = 500, VIEW_H = 700; // VIEW_H: the visible window, not the folded letter
  const MIN_TAG_WIDTH = 150, MAX_TAG_WIDTH = 450;
  // Existing handles extend 11px outside the tag wrapper (width 22px with -11px offset in CSS).
  // Insetting bounds by 11px accounts for their footprint so controls remain fully reachable and on-canvas.
  const HANDLE_OVERHANG_TOP = 11, HANDLE_OVERHANG_RIGHT = 11, HANDLE_OVERHANG_BOTTOM = 11, HANDLE_OVERHANG_LEFT = 0;
  function naturalTagRatio() {
    const img = $('voice-tag-img');
    return (img && img.naturalWidth && img.naturalHeight)
      ? (img.naturalHeight / img.naturalWidth)
      : (210 / 470);
  }
  function parseRotation(el) {
    if (!el) return 0;
    if (el.dataset.rotation !== undefined && el.dataset.rotation !== '') {
      const r = parseFloat(el.dataset.rotation);
      if (Number.isFinite(r)) return r;
    }
    const match = (el.style.transform || '').match(/rotate\((-?[\d.]+)deg\)/);
    return match ? parseFloat(match[1]) : 0;
  }
  function getDocHeight() {
    const canvas = $('letter-canvas');
    if (window.DigiCanvas?.getDocHeight) return window.DigiCanvas.getDocHeight(canvas);
    const surface = $('letter-surface');
    const editor = $('letter-editor');
    let h = 0;
    if (surface) {
      h = Math.max(h, parseFloat(surface.style.minHeight) || surface.offsetHeight || 0);
    }
    if (editor) {
      h = Math.max(h, (editor.scrollHeight || 0) + 40);
    }
    if (h && h > VIEW_H) return h;
    return VIEW_H;
  }
  function clampVoiceLayout(layout, options = {}) {
    const ratio = naturalTagRatio();
    let w = Number(layout?.width);
    if (!isFinite(w)) w = 220;
    w = Math.min(Math.max(w, MIN_TAG_WIDTH), MAX_TAG_WIDTH);
    const h = Math.round(w * ratio);

    let rot = Number(layout?.rotation);
    if (!Number.isFinite(rot)) rot = 0;
    rot = Math.round(rot * 10) / 10;
    if (Math.abs(((rot + 540) % 360) - 180) < 0.1) rot = 0;

    const rad = rot * (Math.PI / 180);
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    // The handles are sized in SCREEN pixels (CSS uses var(--inv) = 1 / canvas scale),
    // so in letter pixels they stick out further when the canvas is scaled down on phones.
    // Same formula as fitCanvas() in sticker-canvas.js (that script may not have run yet).
    const frame = $('letter-frame');
    const scale = (frame && frame.clientWidth) ? (Math.min(1, frame.clientWidth / LETTER_W) || 1) : 1;
    const inv = 1 / scale;
    const EDGE = 12 * inv;        // delete / resize handle: centre on the corner, radius 12 screen px
    const ROT_CENTRE = 46 * inv;  // rotate handle centre: 46 screen px above the tag top (.dl-rotate-handle)
    const ROT_RADIUS = 12 * inv;  // rotate handle radius (24 screen px wide)

    // Key points relative to tag center (0, 0), rotated with the tag below.
    const pts = [
      { x: w / 2 + EDGE, y: -h / 2 - EDGE },                 // delete handle
      { x: w / 2 + EDGE, y: h / 2 + EDGE },                  // resize handle
      { x: -w / 2 - EDGE, y: h / 2 + EDGE },                 // bottom-left
      { x: -w / 2 - EDGE, y: -h / 2 - EDGE },                // top-left
      { x: 0, y: -h / 2 - ROT_CENTRE - ROT_RADIUS },         // rotate handle top
      { x: ROT_RADIUS, y: -h / 2 - ROT_CENTRE },             // rotate handle right
      { x: -ROT_RADIUS, y: -h / 2 - ROT_CENTRE },            // rotate handle left
    ];

    let minDx = Infinity, maxDx = -Infinity, minDy = Infinity, maxDy = -Infinity;
    for (const p of pts) {
      const rx = p.x * cos - p.y * sin;
      const ry = p.x * sin + p.y * cos;
      if (rx < minDx) minDx = rx;
      if (rx > maxDx) maxDx = rx;
      if (ry < minDy) minDy = ry;
      if (ry > maxDy) maxDy = ry;
    }

    let rawX = Number(layout?.x);
    if (!isFinite(rawX)) rawX = LETTER_W - w - 24;
    let rawY = Number(layout?.y);
    if (!isFinite(rawY)) rawY = 30;

    let cx = rawX + w / 2;
    let cy = rawY + h / 2;

    const minCx = -minDx;
    const maxCx = LETTER_W - maxDx;
    if (minCx <= maxCx) {
      cx = Math.min(Math.max(cx, minCx), maxCx);
    } else {
      cx = LETTER_W / 2;
    }

    const minCy = -minDy;
    const capCy = MAX_DECORATION_Y_SHARED_SCROLL + h / 2;
    const maxCy = options.isRestore
      ? capCy
      : Math.min(getDocHeight() - maxDy, capCy);
    if (minCy <= maxCy) {
      cy = Math.min(Math.max(cy, minCy), maxCy);
    } else {
      cy = minCy;
    }

    const x = Math.round(cx - w / 2);
    let y = Math.round(cy - h / 2);
    y = Math.min(y, MAX_DECORATION_Y_SHARED_SCROLL);

    let z = Number(layout?.zIndex);
    const zIndex = (Number.isFinite(z) && z >= 20) ? Math.round(z) : null;

    return {
      x,
      y,
      width: Math.round(w),
      height: Math.round(h),
      rotation: rot,
      zIndex,
    };
  }
  function applyVoiceLayout(v, isRestore = false) {
    const el = $('voice-preview');
    if (!el || !v) return;
    const layout = clampVoiceLayout(v, { isRestore });
    if (layout.x !== v.x || layout.y !== v.y) {
      M.edit(s => {
        if (s.voice) {
          s.voice.x = layout.x;
          s.voice.y = layout.y;
        }
      }).catch(() => {});
    }
    el.style.left = `${layout.x}px`;
    el.style.top = `${layout.y}px`;
    el.style.width = `${layout.width}px`;
    el.style.height = `${layout.height}px`;
    el.dataset.x = String(layout.x);
    el.dataset.y = String(layout.y);
    el.dataset.rotation = String(layout.rotation);
    el.style.transform = layout.rotation ? `rotate(${layout.rotation}deg)` : '';
    if (layout.zIndex !== null) {
      el.style.zIndex = String(layout.zIndex);
    } else if (!el.style.zIndex || el.style.zIndex === '20') {
      const existingZ = [...$('letter-canvas').querySelectorAll('.dl-sticker-wrap')]
        .map(c => parseInt(c.style.zIndex, 10) || 20);
      const targetZ = existingZ.length ? (Math.max(...existingZ) + 1) : 20;
      el.style.zIndex = String(targetZ);
    }
    window.DigiCanvas?.updateDocHeight?.();
  }
  async function saveVoiceLayout() {
    const el = $('voice-preview');
    if (!el) return;
    const rawX = parseFloat(el.dataset.x) || parseFloat(el.style.left) || 0;
    const rawY = parseFloat(el.dataset.y) || parseFloat(el.style.top) || 0;
    const rawW = parseFloat(el.style.width) || el.offsetWidth;
    const rawZ = parseInt(el.style.zIndex, 10);
    const rawRot = parseRotation(el);
    const valid = clampVoiceLayout({ x: rawX, y: rawY, width: rawW, zIndex: rawZ, rotation: rawRot });
    const targetZ = valid.zIndex !== null ? valid.zIndex : 20;
    try {
      await M.edit(s => {
        if (s.voice) {
          s.voice.x = valid.x;
          s.voice.y = valid.y;
          s.voice.width = valid.width;
          s.voice.height = valid.height;
          s.voice.rotation = valid.rotation;
          s.voice.zIndex = targetZ;
        }
      });
      window.DigiCanvas?.updateDocHeight?.();
    } catch (e) {
      report(e);
    }
  }
  /* the name on the tag; the box keeps what is being typed */
  function showVoiceName(name) {
    const label = $('voice-label'), box = $('voice-name');
    if (document.activeElement !== box) box.value = name;
    else name = box.value.trim();
    label.textContent = name || 'Voice note';
    label.style.lineHeight = name ? '1.1' : '1.25'; // both the same as letter-render.js
    label.style.fontSize = [...name.trim()].length > 15 ? '0.875rem' : '';
  }
  function initVoiceName() {
    const tag = $('voice-preview'), panel = $('voice-name-panel'), box = $('voice-name');
    let waiting = 0;
    const save = () => {
      clearTimeout(waiting);
      const name = box.value.replace(/\s+/g, ' ').trim();
      const now = M.snapshot().voice;
      if (!now || (now.name || '') === name) return;
      M.edit(s => { if (s.voice) { if (name) s.voice.name = name; else delete s.voice.name; } }).catch(report);
    };
    box.addEventListener('input', () => { showVoiceName(box.value); clearTimeout(waiting); waiting = setTimeout(save, 400); });
    box.addEventListener('change', save);
    box.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); box.blur(); } });
    window.addEventListener('pagehide', save);
    // shown for as long as the tag is selected, whoever selects or lets go of it
    new MutationObserver(() => {
      const on = tag.classList.contains('dl-selected') && !tag.classList.contains('hidden');
      if (on === !panel.classList.contains('hidden')) return;
      if (!on) save();
      panel.classList.toggle('hidden', !on);
      panel.classList.toggle('flex', on);
      if (on) window.DigiCanvas?.updateOpacityPanel?.(null);
    }).observe(tag, { attributes: true, attributeFilter: ['class'] });
  }
  function refresh() {
    const s=M.snapshot(), n=M.size();
    const limit = (M && M.LIMIT) || 7000000;
    const meter = $('media-meter');
    if (meter) {
      meter.max = limit;
      meter.value = n;
    }
    const isOver = n > limit;
const parts = [];
    if (s.photos.length) parts.push(`${s.photos.length} photo${s.photos.length===1?'':'s'}`);
    if (s.voice) parts.push('a voice note');
    $('media-size').textContent = isOver ? 'Too much for one letter. Take a photo out.' : `${parts.join(' and ')}, ${Math.max(1, Math.round(n / limit * 100))}% of the room used`;
    if (isOver && !recording && !busy) {
      status(`This draft has ${(n/1000000).toFixed(2)} MB of media, which exceeds the ${Math.round(limit/1000000)} MB budget. Reduce media before sending.`);
    } else if (!isOver && $('media-status').textContent.includes('exceeds the')) {
      status('');
    }
    const hasMedia = (s.photos && s.photos.length > 0) || !!s.voice;
    const usage = $('media-usage') || $('media-size')?.parentElement;
    if (usage) {
      usage.classList.toggle('hidden', !hasMedia && !isOver);
      usage.classList.toggle('flex', hasMedia || isOver);
    }
    $('voice-preview').classList.toggle('hidden',!s.voice);
    showVoiceName(s.voice?.name || '');
    if(s.voice) {
      if(s.voice.blob!==lastVoiceBlob) {
        if(previewUrl) { M.revoke(previewUrl); previewUrl=null; }
        lastVoiceBlob=s.voice.blob;
        previewUrl=M.url(s.voice.blob);
        $('voice-audio').src=previewUrl;
        setPlayIcon(false);
        showTime(0, s.voice.duration||0);
        applyVoiceLayout(s.voice, true);
      }
    } else {
      if(previewUrl) { M.revoke(previewUrl); previewUrl=null; }
      lastVoiceBlob=null;
      $('voice-audio').removeAttribute('src'); $('voice-audio').load();
      setPlayIcon(false);
      showTime(0,0);
      $('voice-preview').classList.remove('dl-selected');
      window.DigiCanvas?.setDragEnabled?.($('voice-preview'), false);
      $('voice-preview').style.zIndex = '';
      $('voice-preview').style.transform = '';
      delete $('voice-preview').dataset.rotation;
      window.DigiCanvas?.updateDocHeight?.();
    }
    buttonStates();
  }
  function restorePhotos() {
    const canvas=$('letter-canvas');
    canvas.querySelectorAll('[data-photo-id]').forEach(el=>{if(window.interact)interact(el).unset();el.remove();});
    photoUrls.forEach(M.revoke);photoUrls=[];
    const stickerCount = canvas.querySelectorAll('.dl-sticker-wrap:not([data-photo-id])').length;
    const clampedUpdates = [];
    M.snapshot().photos.forEach((p, i)=>{
      const u=M.url(p.blob);photoUrls.push(u);
      const z = (Number.isFinite(p.zIndex) && p.zIndex >= 20) ? Math.round(p.zIndex) : (20 + stickerCount + i);
      const w = p.width || 160;
      const h = p.height || Math.round(w * 845 / 648);
      const clamped = (window.DigiCanvas && window.DigiCanvas.clampPosition)
        ? window.DigiCanvas.clampPosition(p.x, p.y, w, h, canvas, { isRestore: true })
        : { x: p.x, y: Math.min(p.y, MAX_DECORATION_Y_SHARED_SCROLL) };
      if (clamped.x !== p.x || clamped.y !== p.y) {
        clampedUpdates.push({ id: p.id, x: clamped.x, y: clamped.y });
      }
      createPlacedSticker(canvas,{file:u,name:'Your photo',photoId:p.id,frame:p.frame},{ ...p, x: clamped.x, y: clamped.y, width: w, height: h, zIndex: z },false);
    });
    if (clampedUpdates.length > 0) {
      M.edit(s => {
        s.photos.forEach(ph => {
          const matched = clampedUpdates.find(u => u.id === ph.id);
          if (matched) { ph.x = matched.x; ph.y = matched.y; }
        });
      }).catch(() => {});
    }
    canvas.dataset.photosRestored = "true";
    window.DigiCanvas?.updateDocHeight?.();
  }
  function encode(canvas,type,quality) {
    return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('This browser could not compress the photo.')),type,quality));
  }
  async function compress(file) {
    if (!file.type.startsWith('image/') || file.size>25000000) throw new Error('Choose an image no larger than 25 MB. HEIC may need conversion to JPEG first.');
    const u=M.url(file), image=new Image();
    try { image.src=u;await image.decode();
      if(!image.naturalWidth || image.naturalWidth*image.naturalHeight>50000000) throw new Error('This photo is too large to safely process. Choose a smaller copy.');
      async function resized(edge,quality) {
        const ratio=Math.min(1,edge/Math.max(image.naturalWidth,image.naturalHeight));
        const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));
        const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
        let b=await encode(canvas,'image/webp',quality);
        if(b.type!=='image/webp')b=await encode(canvas,'image/jpeg',quality);
        return b;
      }
      const blob=await resized(1280,.8),thumb=await resized(320,.65);
      return {id:crypto.randomUUID?crypto.randomUUID():String(Date.now())+'-'+Math.random().toString(16).slice(2),blob,thumb,x:80+(M.snapshot().photos.length%6)*32,y:90+(M.snapshot().photos.length%6)*36,width:160,height:160*845/648,rotation:0};
    } catch(e) { throw new Error(e.message==='The source image cannot be decoded.'?'This image format cannot be read here. Try JPEG or PNG.':e.message); }
    finally {M.revoke(u);}
  }
  /* where the writing ends, in letter pixels */
  function textBottom() {
    const ed = $('letter-editor');
    if (!ed || !ed.value.trim()) return 0;
    const probe = ed.cloneNode();
    probe.removeAttribute('id');
    probe.value = ed.value;
    probe.rows = 1;
    probe.style.cssText += ';position:absolute;visibility:hidden;height:0;min-height:0;';
    ed.parentNode.appendChild(probe);
    const bottom = probe.scrollHeight - 12;
    probe.remove();
    return bottom;
  }
  async function addFiles(files) {
    if(busy||recording)return;
    busy=true;buttonStates();let added=0;
    try {
      await M.ready;
      for(const file of files) {
        status(`Compressing photo ${added+1} of ${files.length}…`);
        const p=await compress(file);
        const canvas = $('letter-canvas');
        const scrollY = canvas ? (canvas.scrollTop || 0) : 0;
        p.y = Math.max(p.y, Math.min(textBottom(), 460)) + scrollY; // below the writing when there is room
        const canvasZ = [...canvas.querySelectorAll('.dl-sticker-wrap, #voice-preview:not(.hidden)')].map(el => parseInt(el.style.zIndex, 10) || 20);
        const photoZ = M.snapshot().photos.map(ph => Number.isFinite(ph.zIndex) ? ph.zIndex : 20);
        const top = Math.max(20, ...canvasZ, ...photoZ);
        p.zIndex = top + 1;
        await M.edit(s=>s.photos.push(p));added++;
      }
      status(`${added} photo${added===1?'':'s'} saved on this device. Tap a photo to move, resize, rotate or delete it, or to choose its frame.`);
    } catch(e) {report(e);}
    finally {busy=false;restorePhotos();refresh();}
  }
  $('photo-gallery').onclick=()=>$('photo-input').click();
  $('photo-input').onchange=e=>{const files=[...e.target.files];e.target.value='';addFiles(files);};
  let musicBack=0; // the piano comes back a moment after the microphone closes
  function release() {clearInterval(timer);clearTimeout(musicBack);musicBack=setTimeout(()=>window.DigiSound?.quiet('recording',false),600);stream?.getTracks().forEach(t=>t.stop());stream=null;$('record-guidance')?.classList.add('hidden');}
  function stop(reason='') {
    if(!recording||!recorder || recorder.state==='inactive')return;
    if(reason)status(reason);
    recorder.stop();release();
  }
  $('voice-stop').onclick=()=>stop();
  $('voice-record').onclick=async()=>{
    if(busy||recording||M.snapshot().voice||!isSecure())return;
    const mime=supportedMime();
    if(!mime) return;
    busy=true;buttonStates();
    try {
      await M.ready;
      clearTimeout(musicBack);
      await window.DigiSound?.quiet("recording",true); // faded out before the microphone opens
      stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
      recorder=new MediaRecorder(stream,{mimeType:mime,audioBitsPerSecond:32000});
      chunks=[];bytes=0;started=performance.now();recording=true;
      recorder.ondataavailable=e=>{
        if(e.data.size){chunks.push(e.data);bytes+=e.data.size;}
        if(bytes>M.VOICE_LIMIT)stop('The recording reached its byte limit.');
      };
      recorder.onerror=()=>{status('Recording failed. Try again; your other draft media is unchanged.');release();recording=false;busy=false;buttonStates();};
      recorder.onstop=async()=>{
        release();recording=false;
        const seconds=(performance.now()-started)/1000;
        const blob=new Blob(chunks,{type:recorder.mimeType});chunks=[];
        try {
          if(seconds>M.VOICE_SECONDS+.75)throw new Error('This recording ran past three minutes while the browser was suspended. It was not kept; please record again.');
          if(!blob.size)throw new Error('No audio was recorded. Please try again.');
          if(blob.size>M.VOICE_LIMIT)throw new Error('This recording exceeds 900 KB and was not kept. Try a shorter recording.');
          const canvas = $('letter-canvas');
          const scrollY = canvas ? (canvas.scrollTop || 0) : 0;
          const canvasZ = [...canvas.querySelectorAll('.dl-sticker-wrap, #voice-preview:not(.hidden)')].map(el => parseInt(el.style.zIndex, 10) || 20);
          const top = Math.max(20, ...canvasZ);
          const initialZ = top + 1;
          const initial = clampVoiceLayout({
            x: LETTER_W - 220 - 24,
            y: scrollY + 30,
            width: 220,
            rotation: 0,
            zIndex: initialZ,
          });
          await M.edit(s=>s.voice={
            blob,
            duration: seconds,
            mime: blob.type,
            x: initial.x,
            y: initial.y,
            width: initial.width,
            height: initial.height,
            rotation: 0,
            zIndex: initial.zIndex || initialZ,
          });
          status('Voice note saved on your letter. You can give it a name, move it, or delete it to record again.');
          setTimeout(() => { if (M.snapshot().voice) $('voice-preview').click(); }, 60); // its name box opens
        } catch(e) {report(e);}
        finally {busy=false;$('record-time').textContent='';$('record-guidance')?.classList.add('hidden');refresh();}
      };
      recorder.start(250);busy=false;buttonStates();$('record-guidance')?.classList.remove('hidden');
      timer=setInterval(()=>{
        const seconds=(performance.now()-started)/1000;
        $('record-time').textContent=`Recording ${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')} / 3:00 · ${(bytes/1000).toFixed(0)} / 900 KB`;
        if(seconds>=M.VOICE_SECONDS)stop('Three minutes reached. Saving your voice note…');
      },100);
      status('Recording. Stop when you are ready.');
    } catch(e) {release();recording=false;busy=false;buttonStates();status(e.name==='NotAllowedError'?'Microphone permission was denied. Photos and text still work.':e.name==='NotFoundError'?'No microphone was found.':e.name==='NotReadableError'?'The microphone is busy. Close another recording app and try again.':e.message);}
  };
  $('voice-delete').onclick=async(e)=>{e?.stopPropagation();$('voice-audio').pause();busy=true;buttonStates();try{await M.edit(s=>s.voice=null);status('Voice note deleted. You can record another.');}catch(e){report(e);}finally{busy=false;refresh();}};
  document.addEventListener('media-changed',refresh);
  document.addEventListener('media-error',e=>report({message:e.detail}));
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&recording)stop('Recording stopped because the page was hidden.');if(document.hidden)$('voice-audio').pause();});
  window.addEventListener('pagehide',release);
  // Voice playback controls — registered once
  {
    const a=$('voice-audio');
    $('voice-play-btn').onclick=function(e){
      e?.stopPropagation();
      if(!a.src||a.networkState===a.NETWORK_NO_SOURCE)return;
      if(a.paused){ a.play().catch(function(err){ setPlayIcon(false); if(err.name!=='AbortError') status('Could not play the voice note. Tap play to try again.'); }); }
      else a.pause();
    };
    a.addEventListener('play',function(){ setPlayIcon(true); window.DigiSound?.quiet('voice',true); });
    a.addEventListener('pause',function(){ setPlayIcon(false); window.DigiSound?.quiet('voice',false); });
    a.addEventListener('ended',function(){ setPlayIcon(false); window.DigiSound?.quiet('voice',false); a.currentTime=0; showTime(0,voiceDuration()); });
    a.addEventListener('error',function(){ setPlayIcon(false); if(a.getAttribute('src')) status('Could not play the voice note. Tap play to try again.'); });
    a.addEventListener('timeupdate',function(){ showTime(a.currentTime,voiceDuration()); });
    a.addEventListener('loadedmetadata',function(){ showTime(a.paused?0:a.currentTime, voiceDuration()); });
  }
  function initVoiceInteract() {
    const el = $('voice-preview');
    const canvas = $('letter-canvas');
    if (!el || !canvas || !window.interact) return;

    function getScale() {
      return parseFloat(canvas.dataset.scale) || 1;
    }
    const setDrag = (target, on) => window.DigiCanvas?.setDragEnabled?.(target, on);

    function selectTag() {
      canvas.querySelectorAll('.dl-sticker-wrap.dl-selected').forEach(s => {
        s.classList.remove('dl-selected');
        setDrag(s, false);
      });
      el.classList.add('dl-selected');
      setDrag(el, true);   // only a selected tag moves, so a drag never steals the scroll
      const others = [...canvas.querySelectorAll('.dl-sticker-wrap')];
      const maxOtherZ = others.length ? Math.max(...others.map(c => parseInt(c.style.zIndex, 10) || 20)) : 19;
      const currentZ = parseInt(el.style.zIndex, 10) || 20;
      if (currentZ <= maxOtherZ || currentZ < 20) {
        const newZ = Math.max(20, maxOtherZ) + 1;
        el.style.zIndex = String(newZ);
        saveVoiceLayout();
      }
    }

    function enableVoiceRotate(canvasEl, targetEl, handleEl) {
      let rotating = false;
      let centerX = 0;
      let centerY = 0;

      handleEl.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        selectTag();
        const rect = targetEl.getBoundingClientRect();
        centerX = rect.left + rect.width / 2;
        centerY = rect.top + rect.height / 2;
        rotating = true;
        handleEl.setPointerCapture(e.pointerId);
      });

      handleEl.addEventListener('pointermove', (e) => {
        if (!rotating) return;
        let angle = Math.atan2(e.clientY - centerY, e.clientX - centerX) * (180 / Math.PI) + 90;
        if (Math.abs(((angle + 540) % 360) - 180) < 4) angle = 0;
        angle = Math.round(angle * 10) / 10;
        targetEl.dataset.rotation = String(angle);
        targetEl.style.transform = angle ? `rotate(${angle}deg)` : '';
      });

      function stop(e) {
        if (!rotating) return;
        rotating = false;
        if (handleEl.hasPointerCapture(e.pointerId)) {
          handleEl.releasePointerCapture(e.pointerId);
        }
        const curX = parseFloat(targetEl.dataset.x) || parseFloat(targetEl.style.left) || 0;
        const curY = parseFloat(targetEl.dataset.y) || parseFloat(targetEl.style.top) || 0;
        const curW = parseFloat(targetEl.style.width) || targetEl.offsetWidth;
        const curRot = parseRotation(targetEl);
        const next = clampVoiceLayout({
          x: curX,
          y: curY,
          width: curW,
          rotation: curRot,
          zIndex: parseInt(targetEl.style.zIndex, 10) || 20,
        });
        targetEl.style.left = `${next.x}px`;
        targetEl.style.top = `${next.y}px`;
        targetEl.dataset.x = String(next.x);
        targetEl.dataset.y = String(next.y);
        saveVoiceLayout();
      }
      handleEl.addEventListener('pointerup', stop);
      handleEl.addEventListener('pointercancel', stop);

      handleEl.addEventListener('keydown', (e) => {
        if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
        e.preventDefault();
        selectTag();
        let a = parseRotation(targetEl) + (e.key === 'ArrowRight' ? 5 : -5);
        if (Math.abs(((a + 540) % 360) - 180) < 4) a = 0;
        a = Math.round(a * 10) / 10;
        targetEl.dataset.rotation = String(a);
        targetEl.style.transform = a ? `rotate(${a}deg)` : '';

        const curX = parseFloat(targetEl.dataset.x) || parseFloat(targetEl.style.left) || 0;
        const curY = parseFloat(targetEl.dataset.y) || parseFloat(targetEl.style.top) || 0;
        const curW = parseFloat(targetEl.style.width) || targetEl.offsetWidth;
        const next = clampVoiceLayout({
          x: curX,
          y: curY,
          width: curW,
          rotation: a,
          zIndex: parseInt(targetEl.style.zIndex, 10) || 20,
        });
        targetEl.style.left = `${next.x}px`;
        targetEl.style.top = `${next.y}px`;
        targetEl.dataset.x = String(next.x);
        targetEl.dataset.y = String(next.y);
        saveVoiceLayout();
      });
    }

    interact(el)
      .draggable({
        enabled: false, // switched on by selectTag when the tag is tapped
        ignoreFrom: '#voice-play-btn, #voice-delete, #voice-rotate, .dl-resize-handle, .dl-voice-handle, .dl-rotate-handle',
        listeners: {
          start() {
            selectTag();
          },
          move(event) {
            const scale = getScale();
            const w = parseFloat(el.style.width) || el.offsetWidth;
            const curX = parseFloat(el.dataset.x) || parseFloat(el.style.left) || 0;
            const curY = parseFloat(el.dataset.y) || parseFloat(el.style.top) || 0;
            const curRot = parseRotation(el);
            const next = clampVoiceLayout({
              x: curX + event.dx / scale,
              y: curY + event.dy / scale,
              width: w,
              rotation: curRot,
              zIndex: parseInt(el.style.zIndex, 10) || 20,
            });
            el.style.left = `${next.x}px`;
            el.style.top = `${next.y}px`;
            el.dataset.x = String(next.x);
            el.dataset.y = String(next.y);
          },
          end() {
            saveVoiceLayout();
          },
        },
      })
      .resizable({
        edges: { right: true, bottom: true },
        allowFrom: '.dl-resize-handle',
        listeners: {
          move(event) {
            const scale = getScale();
            const w = parseFloat(el.style.width) || el.offsetWidth;
            const ratio = naturalTagRatio();
            const curRot = parseRotation(el);
            const rad = curRot * (Math.PI / 180);
            const cos = Math.cos(rad);
            const sin = Math.sin(rad);

            const localDx = (event.dx * cos + event.dy * sin) / scale;
            const localDy = (-event.dx * sin + event.dy * cos) / scale;
            const grow = Math.abs(localDx) >= Math.abs(localDy / ratio)
              ? localDx
              : localDy / ratio;

            const newW = Math.min(Math.max(w + grow, MIN_TAG_WIDTH), MAX_TAG_WIDTH);
            const newH = Math.round(newW * ratio);

            const curX = parseFloat(el.dataset.x) || parseFloat(el.style.left) || 0;
            const curY = parseFloat(el.dataset.y) || parseFloat(el.style.top) || 0;
            const curH = parseFloat(el.style.height) || Math.round(w * ratio);
            const curCx = curX + w / 2;
            const curCy = curY + curH / 2;

            const tlX = curCx - (w / 2) * cos + (curH / 2) * sin;
            const tlY = curCy - (w / 2) * sin - (curH / 2) * cos;

            const newCx = tlX + (newW / 2) * cos - (newH / 2) * sin;
            const newCy = tlY + (newW / 2) * sin + (newH / 2) * cos;

            const next = clampVoiceLayout({
              x: newCx - newW / 2,
              y: newCy - newH / 2,
              width: newW,
              rotation: curRot,
              zIndex: parseInt(el.style.zIndex, 10) || 20,
            });
            el.style.left = `${next.x}px`;
            el.style.top = `${next.y}px`;
            el.style.width = `${next.width}px`;
            el.style.height = `${next.height}px`;
            el.dataset.x = String(next.x);
            el.dataset.y = String(next.y);
          },
          end() {
            saveVoiceLayout();
          },
        },
      });

    el.addEventListener('click', (e) => {
      e.stopPropagation();
      selectTag();
    });

    // a tap on the tag selects it; the handles and dragging follow from that
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      selectTag();
    });

    canvas.addEventListener('click', (e) => {
      if (e.target.closest('#voice-preview')) return;
      el.classList.remove('dl-selected');
      setDrag(el, false);
    });

    document.addEventListener('sticker-selected', () => {
      el.classList.remove('dl-selected');
      setDrag(el, false);
    });

    el.tabIndex = 0;
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', 'Voice note: drag or use arrow keys to move; handles to resize, rotate or delete');
    el.addEventListener('focus', selectTag);
    el.addEventListener('keydown', (e) => {
      if (e.target !== el || !e.key.startsWith('Arrow')) return;
      e.preventDefault();
      const step = e.shiftKey ? 10 : 2;
      const w = parseFloat(el.style.width) || el.offsetWidth;
      const curX = parseFloat(el.dataset.x) || parseFloat(el.style.left) || 0;
      const curY = parseFloat(el.dataset.y) || parseFloat(el.style.top) || 0;
      const curRot = parseRotation(el);
      const next = clampVoiceLayout({
        x: curX + (e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0),
        y: curY + (e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0),
        width: w,
        rotation: curRot,
        zIndex: parseInt(el.style.zIndex, 10) || 20,
      });
      el.style.left = `${next.x}px`;
      el.style.top = `${next.y}px`;
      el.dataset.x = String(next.x);
      el.dataset.y = String(next.y);
      saveVoiceLayout();
    });

    const resizeHandle = el.querySelector('.dl-resize-handle');
    if (resizeHandle) {
      resizeHandle.addEventListener('keydown', (e) => {
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
        e.preventDefault();
        const w = parseFloat(el.style.width) || el.offsetWidth;
        const ratio = naturalTagRatio();
        const step = ['ArrowRight', 'ArrowUp'].includes(e.key) ? 5 : -5;
        const newW = Math.min(Math.max(w + step, MIN_TAG_WIDTH), MAX_TAG_WIDTH);
        const newH = Math.round(newW * ratio);

        const curRot = parseRotation(el);
        const rad = curRot * (Math.PI / 180);
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);

        const curX = parseFloat(el.dataset.x) || parseFloat(el.style.left) || 0;
        const curY = parseFloat(el.dataset.y) || parseFloat(el.style.top) || 0;
        const curH = parseFloat(el.style.height) || Math.round(w * ratio);
        const curCx = curX + w / 2;
        const curCy = curY + curH / 2;

        const tlX = curCx - (w / 2) * cos + (curH / 2) * sin;
        const tlY = curCy - (w / 2) * sin - (curH / 2) * cos;

        const newCx = tlX + (newW / 2) * cos - (newH / 2) * sin;
        const newCy = tlY + (newW / 2) * sin + (newH / 2) * cos;

        const next = clampVoiceLayout({
          x: newCx - newW / 2,
          y: newCy - newH / 2,
          width: newW,
          rotation: curRot,
          zIndex: parseInt(el.style.zIndex, 10) || 20,
        });
        el.style.left = `${next.x}px`;
        el.style.top = `${next.y}px`;
        el.style.width = `${next.width}px`;
        el.style.height = `${next.height}px`;
        el.dataset.x = String(next.x);
        el.dataset.y = String(next.y);
        saveVoiceLayout();
      });
    }

    const rotateHandle = $('voice-rotate') || el.querySelector('.dl-rotate-handle');
    if (rotateHandle) {
      enableVoiceRotate(canvas, el, rotateHandle);
    }

    const delBtn = $('voice-delete');
    if (delBtn) {
      delBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    }

    const tagImg = $('voice-tag-img');
    if (tagImg && !tagImg.complete) {
      tagImg.addEventListener('load', () => {
        const v = M.snapshot().voice;
        if (v) applyVoiceLayout(v, true);
      }, { once: true });
    }
  }
  initVoiceInteract();
  initVoiceName();
  // by class: Netlify turns seal.html into /seal, so the address cannot be looked for
  document.querySelectorAll('a.dock-seal').forEach(a=>a.addEventListener('click',async e=>{
    if(busy||recording){e.preventDefault();status('Finish adding media or stop recording before sealing.');return;}
    e.preventDefault();
    try {
      await M.settled();
      location.href = a.href;
    } catch(err) {
      report(err);
    }
  }));
  M.ready.then(()=>{restorePhotos();refresh();})
    .catch(()=>{busy=true;buttonStates();status('Media draft storage is unavailable. No media has been saved. Enable site storage or try another browser.');});
})();
