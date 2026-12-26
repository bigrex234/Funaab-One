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
