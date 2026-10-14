/* Photos and one user-started voice recording. No upload occurs on the desk. */
(function () {
  // Unfinished feature: hidden from visitors. Owner testing only: write.html?media=1 (remembered); ?media=0 turns it off.
  const q = new URLSearchParams(location.search).get('media');
  if (q === '1') localStorage.setItem('mediaPreview', '1');
  if (q === '0') localStorage.removeItem('mediaPreview');
  if (localStorage.getItem('mediaPreview') !== '1') return;
  document.querySelector('.media-tools').classList.remove('hidden');
  const $ = id => document.getElementById(id), M = window.DigiMedia;
  let busy=false, recording=false, recorder, stream, timer, chunks=[], started=0, bytes=0, previewUrl;
  let photoUrls=[];
  let lastVoiceBlob=null;
  const status = text => { $('media-status').textContent=text; };
  const report = e => status(e?.message || 'We could not save this media. Your earlier draft is unchanged.');
  function buttonStates() {
    $('photo-gallery').disabled = busy || recording;
    $('photo-camera').disabled = busy || recording;
    $('voice-record').disabled = busy || recording || !!M.snapshot().voice || !supportedMime();
    $('voice-delete').disabled = busy || recording;
    $('voice-play-btn').disabled = busy || recording;
    $('voice-stop').classList.toggle('hidden',!recording);
  }
  function supportedMime() {
    if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) return null;
    return ['audio/webm;codecs=opus','audio/mp4;codecs=mp4a.40.2','audio/mp4','audio/ogg;codecs=opus']
      .find(t=>MediaRecorder.isTypeSupported(t)) || null;
  }
  function fmtTime(s) { s=Math.max(0,Math.floor(s||0)); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); }
  function setPlayIcon(playing) {
    $('voice-play-icon').src = playing ? 'assets/ui/icons/icon-pause.png' : 'assets/ui/icons/icon-play.png';
    $('voice-play-btn').setAttribute('aria-label', playing ? 'Pause voice note' : 'Play voice note');
  }
  function showTime(cur, total) { $('voice-time').textContent = fmtTime(cur) + ' / ' + fmtTime(total); }
  function voiceDuration() { const a=$('voice-audio'); return isFinite(a.duration) ? a.duration : (M.snapshot().voice?.duration||0); }
  function naturalTagRatio() {
    const img = $('voice-tag-img');
    return (img && img.naturalWidth && img.naturalHeight)
      ? (img.naturalHeight / img.naturalWidth)
      : (210 / 470);
  }
  function applyVoiceLayout(v) {
    const el = $('voice-preview');
    if (!el || !v) return;
    const ratio = naturalTagRatio();
    const w = v.width || 220;
    const h = v.height || Math.round(w * ratio);
    const x = (typeof v.x === 'number') ? v.x : Math.round(500 - w - 24);
    const y = (typeof v.y === 'number') ? v.y : 30;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.width = `${w}px`;
    el.style.height = `${h}px`;
    el.dataset.x = String(x);
    el.dataset.y = String(y);
  }
  async function saveVoiceLayout() {
    const el = $('voice-preview');
    if (!el) return;
    const x = parseFloat(el.dataset.x) || parseFloat(el.style.left) || 0;
    const y = parseFloat(el.dataset.y) || parseFloat(el.style.top) || 0;
    const width = parseFloat(el.style.width) || el.offsetWidth;
    const height = parseFloat(el.style.height) || el.offsetHeight;
    try {
      await M.edit(s => {
        if (s.voice) {
          s.voice.x = Math.round(x);
          s.voice.y = Math.round(y);
          s.voice.width = Math.round(width);
          s.voice.height = Math.round(height);
        }
      });
    } catch (e) {
      report(e);
    }
  }
  function refresh() {
    const s=M.snapshot(), n=M.size();
    $('media-meter').value=n;
    $('media-size').textContent=`${(n/1000000).toFixed(2)} / 9.00 MB · ${s.photos.length} photo${s.photos.length===1?'':'s'}${s.voice?' + voice':''}`;
    $('voice-preview').classList.toggle('hidden',!s.voice);
    if(s.voice) {
      if(s.voice.blob!==lastVoiceBlob) {
        if(previewUrl) { M.revoke(previewUrl); previewUrl=null; }
        lastVoiceBlob=s.voice.blob;
        previewUrl=M.url(s.voice.blob);
        $('voice-audio').src=previewUrl;
        setPlayIcon(false);
        showTime(0, s.voice.duration||0);
        applyVoiceLayout(s.voice);
      }
    } else {
      if(previewUrl) { M.revoke(previewUrl); previewUrl=null; }
      lastVoiceBlob=null;
      $('voice-audio').removeAttribute('src'); $('voice-audio').load();
      setPlayIcon(false);
      showTime(0,0);
      $('voice-preview').classList.remove('dl-selected');
    }
    buttonStates();
  }
  function restorePhotos() {
    const canvas=$('letter-canvas');
    canvas.querySelectorAll('[data-photo-id]').forEach(el=>{if(window.interact)interact(el).unset();el.remove();});
    photoUrls.forEach(M.revoke);photoUrls=[];
    M.snapshot().photos.forEach(p=>{
      const u=M.url(p.blob);photoUrls.push(u);
      createPlacedSticker(canvas,{file:u,name:'Your photo',photoId:p.id},p,false);
    });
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
  async function addFiles(files) {
    if(busy||recording)return;
    busy=true;buttonStates();let added=0;
    try {
      await M.ready;
      for(const file of files) {
        status(`Compressing photo ${added+1} of ${files.length}…`);
        const p=await compress(file);
        await M.edit(s=>s.photos.push(p));added++;
      }
      status(`${added} photo${added===1?'':'s'} saved on this device. Tap a photo to move, resize, rotate or delete it.`);
    } catch(e) {report(e);}
    finally {busy=false;restorePhotos();refresh();}
  }
  $('photo-gallery').onclick=()=>$('photo-input').click();
  $('photo-camera').onclick=()=>$('camera-input').click();
  ['photo-input','camera-input'].forEach(id=>$(id).onchange=e=>{const files=[...e.target.files];e.target.value='';addFiles(files);});
  function release() {clearInterval(timer);stream?.getTracks().forEach(t=>t.stop());stream=null;}
  function stop(reason='') {
    if(!recording||!recorder || recorder.state==='inactive')return;
    if(reason)status(reason);
    recorder.stop();release();
  }
  $('voice-stop').onclick=()=>stop();
  $('voice-record').onclick=async()=>{
    if(busy||recording||M.snapshot().voice)return;
    const mime=supportedMime();
    if(!mime) {status('Voice recording needs a supported browser and HTTPS (or localhost). Plain Wi-Fi HTTP cannot request the microphone.');return;}
    busy=true;buttonStates();
    try {
      await M.ready;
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
          const defaultW = 220;
          const defaultH = Math.round(defaultW * naturalTagRatio());
          const defaultX = Math.round(500 - defaultW - 24);
          const defaultY = 30;
          await M.edit(s=>s.voice={
            blob,
            duration: seconds,
            mime: blob.type,
            x: defaultX,
            y: defaultY,
            width: defaultW,
            height: defaultH
          });
          status('Voice note saved on your letter. Drag or resize it, or delete it to record again.');
        } catch(e) {report(e);}
        finally {busy=false;$('record-time').textContent='';refresh();}
      };
      recorder.start(250);busy=false;buttonStates();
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
    a.addEventListener('play',function(){ setPlayIcon(true); });
    a.addEventListener('pause',function(){ setPlayIcon(false); });
    a.addEventListener('ended',function(){ setPlayIcon(false); a.currentTime=0; showTime(0,voiceDuration()); });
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
    function clampPos(x, y, w, h) {
      return {
        x: Math.min(Math.max(x, -w * 0.75), 500 - w * 0.25),
        y: Math.min(Math.max(y, -h * 0.75), 600 - h * 0.25),
      };
    }
    function selectTag() {
      canvas.querySelectorAll('.dl-sticker-wrap.dl-selected').forEach(s => s.classList.remove('dl-selected'));
      el.classList.add('dl-selected');
      const maxZ = Math.max(20, ...[...canvas.children].map(c => parseInt(c.style.zIndex, 10) || 0));
      el.style.zIndex = String(maxZ + 1);
    }

    interact(el)
      .draggable({
        ignoreFrom: '#voice-play-btn, #voice-delete, .dl-resize-handle, .dl-voice-handle',
        listeners: {
          start() {
            selectTag();
          },
          move(event) {
            const scale = getScale();
            const w = parseFloat(el.style.width) || el.offsetWidth;
            const h = parseFloat(el.style.height) || el.offsetHeight;
            const curX = parseFloat(el.dataset.x) || parseFloat(el.style.left) || 0;
            const curY = parseFloat(el.dataset.y) || parseFloat(el.style.top) || 0;
            const next = clampPos(curX + event.dx / scale, curY + event.dy / scale, w, h);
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
            const grow = Math.abs(event.deltaRect.width) >= Math.abs(event.deltaRect.height)
              ? event.deltaRect.width / scale
              : event.deltaRect.height / scale / ratio;
            const newW = Math.min(Math.max(w + grow, 150), 450);
            const newH = Math.round(newW * ratio);
            el.style.width = `${newW}px`;
            el.style.height = `${newH}px`;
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

    canvas.addEventListener('click', (e) => {
      if (e.target.closest('#voice-preview')) return;
      el.classList.remove('dl-selected');
    });

    document.addEventListener('sticker-selected', () => {
      el.classList.remove('dl-selected');
    });

    el.tabIndex = 0;
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', 'Voice note: drag or use arrow keys to move; handles to resize or delete');
    el.addEventListener('focus', selectTag);
    el.addEventListener('keydown', (e) => {
      if (e.target !== el || !e.key.startsWith('Arrow')) return;
      e.preventDefault();
      const step = e.shiftKey ? 10 : 2;
      const w = parseFloat(el.style.width) || el.offsetWidth;
      const h = parseFloat(el.style.height) || el.offsetHeight;
      const curX = parseFloat(el.dataset.x) || parseFloat(el.style.left) || 0;
      const curY = parseFloat(el.dataset.y) || parseFloat(el.style.top) || 0;
      const next = clampPos(
        curX + (e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0),
        curY + (e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0),
        w,
        h
      );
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
        const nw = Math.min(Math.max(w + step, 150), 450);
        el.style.width = `${nw}px`;
        el.style.height = `${Math.round(nw * ratio)}px`;
        saveVoiceLayout();
      });
    }

    const delBtn = $('voice-delete');
    if (delBtn) {
      delBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    }

    const tagImg = $('voice-tag-img');
    if (tagImg && !tagImg.complete) {
      tagImg.addEventListener('load', () => {
        const v = M.snapshot().voice;
        if (v) applyVoiceLayout(v);
      }, { once: true });
    }
  }
  initVoiceInteract();
  document.querySelectorAll('a[href="seal.html"]').forEach(a=>a.addEventListener('click',async e=>{
    if(busy||recording){e.preventDefault();status('Finish adding media or stop recording before sealing.');return;}
    e.preventDefault();try{await M.settled();if(M.size()>0){status('Your media draft is saved here. Sending media is not connected yet; resolve the size budget before sealing.');return;}location.href=a.href;}catch(err){report(err);}
  }));
  M.ready.then(()=>{restorePhotos();refresh();if(!supportedMime())status('Voice recording is unavailable here. Use HTTPS (or localhost) and a browser that supports MediaRecorder.');})
    .catch(()=>{busy=true;buttonStates();status('Media draft storage is unavailable. No media has been saved. Enable site storage or try another browser.');});
})();
