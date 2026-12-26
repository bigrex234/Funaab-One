(() => {
  "use strict";
  const ICONS = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5 11 7-11 7z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3v14H7zM14 5h3v14h-3z"/></svg>',
    volume: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 9a5 5 0 0 1 0 6M18.5 6.5a9 9 0 0 1 0 11"/></svg>',
    mute: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zM17 9l5 6m0-6-5 6"/></svg>',
    fullscreen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/></svg>',
    pip: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 12h7v5h-7z"/></svg>'
  };
  const fmt = value => { if (!Number.isFinite(value)) return "0:00"; const s=Math.max(0,Math.floor(value)); return `${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`; };
  const list = document.querySelector('.watch-list');
  const cards = [...document.querySelectorAll('.watch-card')];
  const steps = document.querySelector('.watch-step');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const save = document.cookie.includes('campusSaver=1') || navigator.connection?.saveData;
  const selector = '.post-media video, .media video, .story-viewer-media video, .watch-card video';
  let active = -1;
  let muted = true;
  function pause(video) {
    if (video !== document.pictureInPictureElement) video.pause();
  }
  const observer = 'IntersectionObserver' in window && new IntersectionObserver(entries => {
    for (const entry of entries) {
      const video = entry.target;
      if (entry.intersectionRatio < 0.45 && !video.closest(':fullscreen')) pause(video);
      const card = video.closest('.watch-card');
      if (card && entry.intersectionRatio >= 0.65) {
        choose(cards.indexOf(card));
        if (!save && !reduced.matches && !document.hidden && !video.dataset.stopped &&
            !document.pictureInPictureElement && video.paused) {
          video.muted = muted;
          video.play().catch(()=>{});
        }
      }
    }
  }, {threshold:[0,0.45,0.65]});

  function enhance(video) {
    if (video.closest('.watch-player') || !video.isConnected) return;
    const shell = document.createElement('div');
    shell.className='watch-player';
    shell.tabIndex=0;
    shell.setAttribute('role','group');
    shell.setAttribute('aria-label','Video player');
    const btn=(name,label,icon)=>`<button type="button" class="wp-${name}" aria-label="${label}" title="${label}">${icon}</button>`;
    shell.innerHTML=btn('center','Play',ICONS.play)+`
      <span class="wp-status" role="status"></span>
      <div class="wp-controls">
        <input class="wp-seek" type="range" aria-label="Seek" min="0" max="1000" value="0">
        <div class="wp-line">
          ${btn('play','Play',ICONS.play)}
          <span class="wp-time"></span>
          ${btn('sound','Mute',ICONS.volume)}
          <input class="wp-volume" type="range" min="0" max="1" step="0.05" aria-label="Volume">
          <select aria-label="Playback speed">${[0.5,0.75,1,1.25,1.5,1.75,2].map(n=>`<option value="${n}" ${n===1?'selected':''}>${n}×</option>`).join('')}</select>
          ${btn('pip','Picture in picture',ICONS.pip)}
          ${btn('full','Fullscreen',ICONS.fullscreen)}
        </div>
      </div>`;
    video.before(shell);
    shell.prepend(video);
    const get = name=>shell.querySelector('.wp-'+name);
    const seek=get('seek'), status=get('status'), volume=get('volume');
    const reel=video.closest('.watch-card');
    let timeout;
    function wake() {
      clearTimeout(timeout);
      shell.classList.remove('idle');
      if (!video.paused) timeout=setTimeout(()=>shell.classList.add('idle'),2600);
    }
    function icon(name,label,svg) {
      const button=get(name);
      button.title=label;
      button.setAttribute('aria-label',label);
      button.innerHTML=svg;
    }
    function state() {
      const on=!video.paused && !video.ended;
      shell.classList.toggle('playing',on);
      for (const name of ['play','center']) icon(name,on?'Pause':'Play',on?ICONS.pause:ICONS.play);
      wake();
    }
    function progress() {
      const d=video.duration;
      seek.disabled=!(Number.isFinite(d) && d>0);
      seek.value=seek.disabled?0:Math.round(1000*video.currentTime/d);
      seek.style.setProperty('--fill',seek.value/10+'%');
      get('time').textContent=fmt(video.currentTime)+' / '+(seek.disabled?'–:––':fmt(d));
      seek.setAttribute('aria-valuetext',get('time').textContent);
      if (video.videoWidth) shell.style.aspectRatio=video.videoWidth+' / '+video.videoHeight;
    }
    function sound() {
      const off=video.muted || !video.volume;
      icon('sound',off?'Unmute':'Mute',off?ICONS.mute:ICONS.volume);
      volume.value=off?0:video.volume;
      volume.style.setProperty("--fill",Number(volume.value)*100+"%");
      if (reel && !video.paused) muted=off;
    }
    async function toggle(){
      if (!video.paused) {
        video.dataset.stopped='yes';
        video.pause();
        return;
      }
      delete video.dataset.stopped;
      if (video.error || shell.classList.contains('failed')) video.load();
      try { await video.play(); } catch (e) {
        if(e.name!=='AbortError') fail();
      }
    }
    function fail(){
      shell.classList.add('failed');
      status.textContent='Couldn’t play · Tap to retry';
      state();
    }
    get('play').onclick=get('center').onclick=toggle;
    const tap=()=>shell.classList.contains('idle')?wake():toggle();
    video.onclick=()=>{
      if(!reel)return tap();
      clearTimeout(video.tap);
      video.tap=setTimeout(tap,330);
    };
    shell.addEventListener('dblclick',e=>{
      if(!reel || e.target!==video)return;
      e.preventDefault();
    });
    get('sound').onclick=()=>{
      video.muted=!(video.muted || !video.volume);
      if (!video.volume) video.volume=0.7;
    };
    volume.oninput=()=>{ video.volume=Number(volume.value); video.muted=!video.volume; };
    seek.oninput=()=>{ if(!seek.disabled) video.currentTime=video.duration*seek.value/1000; };
    shell.querySelector('select').onchange=e=>video.playbackRate=Number(e.target.value);
    get('pip').hidden=!document.pictureInPictureEnabled || !video.requestPictureInPicture;
    get('pip').onclick=async()=>{
      try {
        if(document.pictureInPictureElement) await document.exitPictureInPicture();
        else await video.requestPictureInPicture();
      } catch {status.textContent='Picture in picture unavailable';}
    };
    get('full').onclick=async()=>{
      try {
        if(document.fullscreenElement) await document.exitFullscreen();
        else if(shell.requestFullscreen) await shell.requestFullscreen();
        else video.webkitEnterFullscreen();
      } catch {status.textContent='Fullscreen unavailable';}
    };
    shell.onkeydown=e=>{
      if(e.target!==shell || e.altKey || e.metaKey || e.ctrlKey)return;
      switch(e.key.toLowerCase()){
        case ' ': case 'enter': toggle();break;
        case 'f': get('full').click();break;
        case 'm': get('sound').click();break;
        case 'arrowleft': case 'arrowright':
          if(!seek.disabled) video.currentTime=Math.max(0,Math.min(video.duration,video.currentTime+(e.key==='ArrowRight'?5:-5)));
          break;
        default:return;
      }
      e.preventDefault();wake();
    };
    shell.onpointermove=shell.onfocusin=wake;
    video.addEventListener('play',()=>{
      document.querySelectorAll('.watch-player video').forEach(v=>{if(v!==video)v.pause();});
      shell.classList.remove('failed');
      state();
    });
    for(const event of ['pause','ended'])video.addEventListener(event,state);
    for(const event of ['timeupdate','loadedmetadata','durationchange'])video.addEventListener(event,progress);
    video.addEventListener('volumechange',sound);
    video.addEventListener('waiting',()=>status.textContent='Loading…');
    for(const event of ['playing','canplay','seeking'])video.addEventListener(event,()=>status.textContent='');
    video.addEventListener('error',fail);
    video.querySelector('source')?.addEventListener('error',fail);
    state();progress();sound();
    if(video.error)fail();
    if(observer)observer.observe(video);
    video.controls=false;
  }
  function choose(index) {
    if(index<0 || index>=cards.length)return;
    active=index;
    steps.firstElementChild.disabled=index===0;
    steps.lastElementChild.disabled=index===cards.length-1;
    steps.querySelector('span').textContent=(index+1)+' / '+cards.length;
  }
  function move(index,instant=false){
    if(!cards[index])return;
    choose(index);
    list.scrollTo({top:cards[index].offsetTop,behavior:instant||reduced.matches?'instant':'smooth'});
  }
  if(list){
    const jump=()=>move(Math.max(0,cards.findIndex(c=>'#'+c.id===location.hash)),true);
    jump();
    window.addEventListener('hashchange',jump);
    steps.firstElementChild.onclick=()=>move(active-1);
    steps.lastElementChild.onclick=()=>move(active+1);
    list.onkeydown=e=>{
      if(e.target.closest('select,input,button,p'))return;
      if(['ArrowDown','ArrowUp'].includes(e.key)){
        e.preventDefault();move(active+(e.key==='ArrowDown'?1:-1));
      }
    };
    for(const card of cards){
      const share=card.querySelector('.share'), heart=card.querySelector('.heart');
      const note=card.querySelector('output');
      share.onclick=async()=>{
        const url=location.origin+location.pathname+'?clip='+card.id.slice(5)+'#'+card.id;
        try{await navigator.clipboard.writeText(url);share.textContent='Copied ✓';setTimeout(()=>share.textContent='Copy link',1800);}
        catch{window.prompt('Copy reel link',url);}
      };
      heart.onclick=async()=>{
        heart.disabled=true;
        try {
          const response=await fetch(heart.dataset.like,{method:'POST',headers:{
            'X-CSRFToken':document.querySelector('meta[name=csrf-token]').content,
            'X-Requested-With':'XMLHttpRequest'}});
          const data=await response.json();
          if(!data.ok)throw Error();
          heart.setAttribute('aria-pressed',data.liked);
          heart.querySelector('span').textContent=data.like_count;
          note.textContent='';
        }catch{note.textContent='Couldn’t update like. Try again.';}
        finally{heart.disabled=false;}
      };
    }
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)document.querySelectorAll('.watch-player video').forEach(pause);
  });
  document.querySelectorAll(selector).forEach(enhance);
  new MutationObserver(records=>{
    for(const record of records){
      for(const node of record.addedNodes){
        if(node.nodeType!==1)continue;
        if(node.matches(selector))enhance(node);
        node.querySelectorAll(selector).forEach(enhance);
      }
      for(const node of record.removedNodes){
        if(node.nodeType!==1 || node.isConnected)continue;
        for(const video of node.matches('video')?[node]:node.querySelectorAll('video')){
          if(observer)observer.unobserve(video);
          video.pause();
        }
      }
    }
  }).observe(document.body,{subtree:true,childList:true});
})();
