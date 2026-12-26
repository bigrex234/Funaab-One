(()=>{
  const panel=document.getElementById('filmPanel'), content=document.getElementById('filmContent');
  const csrf=document.querySelector('meta[name="csrf-token"]').content;
  const block=(tag,text)=>{
    const el=document.createElement(tag);
    el.textContent=text;return el;
  };
  async function send(url,data,keepalive=false){
    const res=await fetch(url,{method:'POST',body:new URLSearchParams(data),keepalive,
      headers:{'X-CSRFToken':csrf,'X-Requested-With':'XMLHttpRequest'}});
    const result=await res.json();
    if(!res.ok)throw Error(result.error||'Please try again.');
    return result;
  }
  const folders=document.getElementById('folders');
  if(folders)folders.onchange=()=>location.assign('?view=saved&folder='+encodeURIComponent(folders.value));
  document.querySelectorAll('.watch-card').forEach(card=>{
    const video=card.querySelector('video'), base=video.src.split('#')[0];
    const extra=card.querySelector('template').content.firstElementChild;
    const endpoint='/campus/reel/'+card.dataset.pid;
    const heart=card.querySelector('.heart');
    let start=0, playing=false;
    const record=()=>{
      if(!playing)return;
      const elapsed=Math.floor((performance.now()-start)/1000);
      if(elapsed>=1){
        start=performance.now();
        send(endpoint,{op:'watch',seconds:elapsed},true).catch(()=>{});
      }
    };
    video.addEventListener('playing',()=>{start=performance.now();playing=true;});
    for(const event of ['pause','waiting','ended'])video.addEventListener(event,()=>{record();playing=false;});
    video.addEventListener('timeupdate',()=>{if(playing && performance.now()-start>15000)record();});
    window.addEventListener('pagehide',record);
    const insertCaptions=cues=>{
      if(!cues.length || !window.VTTCue)return;
      const track=video.addTextTrack('captions','Auto captions');
      for(const cue of cues)track.addCue(new VTTCue(cue.start,cue.end,cue.text));
      track.mode='showing';
      const cc=block('button','CC');
      cc.className='cc';cc.setAttribute('aria-label','Toggle captions');cc.setAttribute('aria-pressed','true');
      cc.onclick=()=>{
        track.mode=track.mode==='showing'?'disabled':'showing';
        cc.setAttribute('aria-pressed',track.mode==='showing');
      };
      card.querySelector('.film-tools').append(cc);
    };
    insertCaptions(JSON.parse(extra.dataset.cues));
    card.querySelectorAll('[data-panel]').forEach(button=>button.onclick=async()=>{
      const type=button.dataset.panel;
      const area=document.createElement('div');
      content.replaceChildren(area);
      panel.showModal();
      try{
        if(type==='save'){
          area.append(block('h2','Save to collection'));
          const input=document.createElement('input');
          input.maxLength=40;input.value=card.dataset.folder||'Favourites';
          input.setAttribute('aria-label','Collection name');
          area.append(input);
          for(const label of card.dataset.folder?['Save','Remove']:['Save']){
            const save=block('button',label);
            save.onclick=async()=>{
              const folder=label==='Remove'?'':input.value.trim();
              if(label==='Save'&&!folder)return;
              try{
                await send(endpoint,{op:'save',folder});
                button.textContent=folder?'Saved':'Save';card.dataset.folder=folder;panel.close();
              }catch{save.textContent='Try again';}
            };
            area.append(save);
          }
        }else if(type==='comments'){
          const title=block('h2','Comments'), form=document.createElement('form');
          const input=document.createElement('input'), feed=document.createElement('div');
          input.placeholder='Add a comment';input.required=true;input.maxLength=500;
          const submit=block('button','Post');
          form.append(input,submit);area.append(title,form,feed);
          function comment(name,body){
            const p=block('p','');p.append(block('strong','@'+name+' '),document.createTextNode(body));return p;
          }
          form.onsubmit=async e=>{
            e.preventDefault();submit.disabled=true;
            try{
              const data=await send(card.dataset.comment,{body:input.value});
              feed.querySelector('small')?.remove();
              feed.prepend(comment(data.username,data.body));input.value='';
            }catch{area.append(block('small','Unable to post. Please try again.'));}
            finally{submit.disabled=false;}
          };
          const data=await (await fetch(endpoint)).json();
          for(const row of data.comments)feed.append(comment(row.author,row.body));
          if(!feed.childElementCount)feed.append(block('small','Start the conversation.'));
        }else{
          area.append(block('h2','Playback'));
          if(base.startsWith('https://res.cloudinary.com/') && base.includes('/video/upload/')){
            const quality=document.createElement('select');
            quality.setAttribute('aria-label','Quality');
            quality.add(new Option('Original',''));
            for(const size of [360,480,720,1080])quality.add(new Option(size+'p · up to',size));
            quality.value=video.dataset.size||'';
            quality.onchange=()=>{
              const size=quality.value, at=video.currentTime, resume=!video.paused,rate=video.playbackRate;
              video.dataset.size=size;
              video.src=size?base.replace('/video/upload/','/video/upload/c_limit,h_'+size+',w_'+Math.round(size*16/9)+',q_auto/'):base;
              video.addEventListener('loadedmetadata',()=>{
                video.currentTime=at;video.playbackRate=rate;
                if(resume) video.play().catch(()=>{});
              },{once:true});
              video.load();panel.close();
            };
            area.append(quality);
          }else area.append(block('p','Original quality only for this upload.'));
          const info=extra.cloneNode(true);
          area.append(info);
          const generate=info.querySelector('[data-transcribe]');
          if(generate)generate.onclick=async()=>{
            generate.disabled=true;generate.textContent='Listening…';
            try{
              const data=await send(endpoint,{op:'caption'});
              insertCaptions(data.cues);
              extra.querySelector('[data-transcribe]')?.remove();panel.close();
            }catch(e){generate.textContent=e.message;generate.disabled=false;}
          };
          area.append(block('p','For you prioritizes unwatched videos, your profile interests and creators you watch. Clear your history to reset it.'));
        }
      }catch{area.append(block('p','Unable to load this panel. Please try again.'));}
    });
    let last=0;
    video.addEventListener('click',e=>{
      if(performance.now()-last<320 && last){
        clearTimeout(video.tap);
        if(heart.getAttribute('aria-pressed')!=='true')heart.click();
        const burst=block('span','♥');
        burst.className='burst-like';card.append(burst);setTimeout(()=>burst.remove(),600);
        last=0;
      }else last=performance.now();
    });
  });
})();
