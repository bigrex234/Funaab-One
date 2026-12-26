(()=>{
  const root=document.documentElement;
  const read=k=>{try{return localStorage.getItem('fo.'+k);}catch{return null;}};
  const store=(k,v)=>{try{localStorage.setItem('fo.'+k,v);}catch{}};
  const low=matchMedia('(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce)').matches ||
    navigator.connection?.saveData || document.cookie.includes('campusSaver=1') ||
    navigator.deviceMemory<=4 || navigator.hardwareConcurrency<=4 || root.classList.contains('funaab-lite');
  const colors={Lagoon:'#84f2c6',Sky:'#98d6ff',Iris:'#c6b6ff',Sunrise:'#ffcc91',Lime:'#c5fa87'};
  function apply(){
    const accent=colors[read('accent')]||colors.Lagoon;
    root.style.setProperty('--ice-accent',accent);
    root.classList.toggle('ice-lite',!!low || read('lite')==='1');
    root.classList.add('ice');
  }
  apply();
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-close]'))e.target.closest('dialog')?.close();
  });
  function dialog(markup){
    const d=document.createElement('dialog');
    d.className='ice-modal';
    d.innerHTML='<button data-close aria-label="Close">×</button>'+markup;
    document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();
    return d;
  }
  document.querySelectorAll('[data-customize]').forEach(el=>el.onclick=()=>{
    const d=dialog('<small>ON THIS DEVICE</small><h2>Appearance</h2><p>Choose an accent colour</p><div class="swatches"></div><label><input type="checkbox"> Lightweight mode</label><p></p>');
    for(const [name,color] of Object.entries(colors)){
      const b=document.createElement('button');
      b.style.setProperty('--swatch',color);b.textContent=name;
      b.onclick=()=>{store('accent',name);apply();};
      d.querySelector('.swatches').append(b);
    }
    const check=d.querySelector('input');check.checked=root.classList.contains('ice-lite');check.disabled=!!low;
    check.onchange=()=>{store('lite',check.checked?'1':'0');apply();};
    d.lastElementChild.textContent=low?'Enabled automatically for device or accessibility settings.':'Reduces blur and transitions.';
  });
  const coverPhoto=document.querySelector('.profile-card .cover-photo');
  if(coverPhoto){
    const expand=document.createElement('button');
    expand.className='ice-expand';expand.type='button';
    expand.textContent='↗';expand.setAttribute('aria-label','View cover photo');
    expand.onclick=()=>{
      const d=dialog('<h2>Cover photo</h2>');
      const img=new Image();img.src=coverPhoto.src;img.alt=coverPhoto.alt;
      img.style.width='100%';d.append(img);
    };
    coverPhoto.parentElement.append(expand);
  }
  if(document.body.classList.contains('fo-dashboard') && !read('tour')){
    const tour=document.createElement('section');
    tour.className='ice-tour';
    tour.innerHTML='<button aria-label="Dismiss">×</button><strong>Start exploring</strong><p>Plan your week, find student creators or make this space yours.</p><a href="/campus/plan">Set timetable</a> <a href="/campus/reels">Watch Reels</a> <a href="/campus/privacy">Privacy</a>';
    tour.querySelector('button').onclick=()=>{store('tour','done');tour.remove();};
    document.querySelector('#campus-hero')?.after(tour);
  }
  document.querySelectorAll('[data-set-frame]').forEach(b=>b.onclick=()=>{
    const video=document.querySelector('#composerPreviewStage video');
    if(video)b.previousElementSibling.value=video.currentTime.toFixed(2);
  });
  if(!document.cookie.includes('campusSaver=1') && !navigator.connection?.saveData){
    const cover=video=>{
      const src=video.getAttribute('src')||video.querySelector('source')?.getAttribute('src')||'';
      if(!src.startsWith('https://res.cloudinary.com/') || !src.includes('/video/upload/'))return;
      const [path,frame]=src.split('#cover=');
      const second=Number(frame)||0;
      video.poster=path.replace(/\.[a-z0-9]+$/i,'.jpg').replace(/(\/video\/upload\/(?:so_[0-9.]+,eo_[0-9.]+\/)?)/,'$1so_'+second+',w_640,q_auto/');
    };
    const lazy='IntersectionObserver' in window && new IntersectionObserver(entries=>{
      for(const e of entries)if(e.isIntersecting){cover(e.target);lazy.unobserve(e.target);}
    },{rootMargin:'150px'});
    if(lazy)document.querySelectorAll('.watch-card video,.post-media video,.media video').forEach(v=>lazy.observe(v));
  }
  document.querySelectorAll('.post-media img,.chat-image').forEach(img=>{
    if(!img.complete){
      img.classList.add('ice-loading');
      const finish=()=>img.classList.remove('ice-loading');
      img.addEventListener('load',finish,{once:true});img.addEventListener('error',finish,{once:true});
    }
  });
})();

// Native web gestures inspired by mikelikesdesign/SwiftUI-experiments.
(() => {
  const root = document.documentElement;
  const hero = document.querySelector('#campus-hero');
  const dock = document.querySelector('.fo-dashboard .dock');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => reduced.matches || root.matches('.ice-lite,.funaab-lite,[data-fo-motion=reduced]');
  if (!hero || !dock) return;

  // One vector drawing. Move the layer, never redraw the curves during a gesture.
  const ns = 'http://www.w3.org/2000/svg';
  const ribbon = document.createElementNS(ns, 'svg');
  ribbon.setAttribute('viewBox', '0 0 600 240');
  ribbon.setAttribute('preserveAspectRatio','none');
  ribbon.setAttribute('aria-hidden','true');
  ribbon.classList.add('ice-ribbon');
  for (let n = 0; n < 23; n++) {
    const line = document.createElementNS(ns, 'path');
    line.setAttribute('d', 'M0 '+(180+n*3)+' C245 '+(275-n*10)+' 335 '+(35+n*13)+' 620 '+(-25+n*4));
    line.setAttribute('stroke', n < 11 ? '#bcfff0' : '#e6daff');
    line.setAttribute('opacity', String(.14 + .48*Math.pow(Math.cos(n/7), 4)));
    ribbon.append(line);
  }
  const glow = document.createElement('span');
  glow.className = 'ice-halo';
  hero.prepend(glow, ribbon);
  let frame = 0;
  function reset() {
    cancelAnimationFrame(frame);
    hero.classList.remove('ice-follow');
    glow.style.transform = ribbon.style.transform = '';
  }
  function follow(e) {
    if (still()) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const box = hero.getBoundingClientRect();
      const x = e.clientX - box.left, y = e.clientY - box.top;
      hero.classList.add('ice-follow');
      glow.style.transform = 'translate3d('+x+'px,'+y+'px,0)';
      ribbon.style.transform = 'translate3d('+((x-box.width/2)*.09)+'px,'+((y-box.height/2)*.32)+'px,0)';
    });
  }
  hero.addEventListener('pointermove',follow);
  hero.addEventListener('pointerdown',follow);
  for (const type of ['pointerleave','pointercancel','pointerup']) hero.addEventListener(type,reset);

  const tiles = [...document.querySelectorAll('.kit-grid a')];
  let wave = [];
  function bounce(index) {
    if (still() || !Element.prototype.animate) return;
    wave.forEach(a => a.cancel());
    wave = tiles.map((tile, i) => {
      const distance = Math.abs(i%3-index%3)+Math.abs(Math.floor(i/3)-Math.floor(index/3));
      const h = 9/(1+distance);
      return tile.animate([
        {transform:'none'}, {transform:'translateY(-'+h+'px) scale(1.025)',offset:.32},
        {transform:'translateY(2px)',offset:.62}, {transform:'none'}
      ], {duration:390,delay:distance*37,easing:'ease-out'});
    });
  }
  tiles.forEach((tile,i) => {
    tile.addEventListener('pointerenter',e => { if (e.pointerType==='mouse') bounce(i); });
    tile.addEventListener('pointerdown',e => { if (e.pointerType!=='mouse') bounce(i); });
    tile.addEventListener('focus',() => { if (tile.matches(':focus-visible')) bounce(i); });
  });

  // Keep normal links for taps, keyboard, and browsers without pointer capture.
  if (!dock.setPointerCapture) return;
  const lens = document.createElement('span');
  lens.className = 'ice-lens';
  lens.setAttribute('aria-hidden','true');
  dock.append(lens);
  let drag, suppressUntil = 0;
  function clear() {
    dock.classList.remove('ice-sliding');
    drag?.target?.classList.remove('ice-picked');
    drag = null;
  }
  dock.addEventListener('pointerdown', e => {
    suppressUntil = 0;
    if (!e.isPrimary || e.button !== 0 || still() || !e.target.closest('a')) return;
    drag = {id:e.pointerId, x:e.clientX, y:e.clientY};
  });
  function slide(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = Math.abs(e.clientX-drag.x), dy = Math.abs(e.clientY-drag.y);
    if (!drag.items) {
      if (dy>9 && dy>dx) return clear();
      if (dx<12 || !e.buttons) return;
      dock.setPointerCapture(e.pointerId);
      drag.box = dock.getBoundingClientRect();
      drag.items = [...dock.querySelectorAll('a')].filter(a=>a.offsetWidth).map(a=>{
        const b = a.getBoundingClientRect();
        return {a, center:b.left+b.width/2};
      });
      dock.classList.add('ice-sliding');
    }
    const b = drag.box;
    const inside = e.clientY>=b.top-12 && e.clientY<=b.bottom+12 && e.clientX>=b.left && e.clientX<=b.right;
    const nearest = inside && drag.items.reduce((best,item) =>
      Math.abs(item.center-e.clientX)<Math.abs(best.center-e.clientX)?item:best);
    drag.target?.classList.remove('ice-picked');
    drag.target = nearest ? nearest.a : null;
    drag.target?.classList.add('ice-picked');
    lens.style.transform = 'translateX('+(e.clientX-b.left-31)+'px)';
    lens.style.opacity = inside ? '1':'0';
  }
  dock.addEventListener('pointermove',slide);
  dock.addEventListener('pointerup',e=>{
    if (!drag || drag.id!==e.pointerId) return;
    if (!drag.items) return clear();
    slide(e);
    const chosen = drag.target;
    clear();
    suppressUntil = performance.now()+450;
    if (chosen && !still()) chosen.click();
  });
  dock.addEventListener('click',e=>{
    if (e.isTrusted && e.detail && performance.now()<suppressUntil) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  },true);
  for (const type of ['pointercancel','dragstart']) dock.addEventListener(type,clear);
  dock.addEventListener('lostpointercapture',e=>{ if(e.target===dock) clear(); });
  dock.addEventListener('pointerleave',()=>{ if (!drag?.items) clear(); });
})();
