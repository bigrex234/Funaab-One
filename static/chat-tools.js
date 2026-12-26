(()=>{
  const id=k=>document.getElementById(k);
  const chat=id('messages'), menu=id('chatTools'), box=id('chatAction'), content=box.querySelector('div');
  const url=menu.dataset.route, form=id('sendForm'), clock=id('lifetime');
  const marks=JSON.parse(id('marks').textContent);
  const btn=(label,fn)=>{
    const b=document.createElement('button');
    b.type='button'; b.textContent=label;
    b.onclick=async()=>{
      b.disabled=true;
      try{await fn(b);}catch{alert('Could not complete this action. Refresh and try again.');}
      finally{b.disabled=false;}
    };
    return b;
  };
  async function change(op,values={}){
    const response=await fetch(url,{method:'POST',body:new URLSearchParams({
      op,...values,csrf_token:form.elements.csrf_token.value
    })});
    if(!response.ok || !(await response.json()).ok)throw Error();
  }
  function open(title){
    content.replaceChildren();
    box.querySelector('h2').textContent=title;
    box.showModal();
  }
  function update(row,mark){
    if(!mark)return;
    const body=row.querySelector('.body');
    if(mark.edited && body && mark.body && body.textContent!==mark.body){
      body.textContent=mark.body;
      row.querySelector('[data-reply-id]').dataset.replyBody=mark.body;
    }
    let tag=row.querySelector('.stamp');
    if(!tag){
      tag=document.createElement('small');tag.className='stamp';
      row.querySelector('.time')?.append(tag);
    }
    const label=(mark.edited?' · Edited':'')+(mark.until?' · Expires '+new Date(mark.until).toLocaleString():'');
    if(tag.textContent!==label)tag.textContent=label;
    if(mark.until && !row.dataset.expires){
      row.dataset.expires=mark.until;
      row.querySelector('.forward')?.remove();
      setTimeout(()=>{
        row.remove();
        chat.querySelectorAll('[data-quote="'+row.dataset.messageId+'"]').forEach(q=>q.remove());
        if(id('replyToMessageId').value===row.dataset.messageId)id('cancelReply').click();
        id('matches').replaceChildren();
      },Math.max(0,Date.parse(mark.until)-Date.now()));
    }
  }
  function setup(row){
    const tools=row.querySelector('.message-tools'), mid=row.dataset.messageId, body=row.querySelector('.body');
    if(!tools || row.dataset.ready)return;
    row.dataset.ready='yes';
    if(row.classList.contains('mine') && body){
      tools.append(btn('Edit',()=>{
        open('Edit message');
        const input=document.createElement('textarea');
        input.maxLength=2000;input.value=body.textContent;
        content.append(input,btn('Save changes',async()=>{
          const text=input.value.trim();
          if(!text)return;
          await change('edit',{mid,body:text});
          update(row,{...marks[mid],edited:true,body:text});
          box.close();
        }));
        input.focus();
      }));
    }
    const forward=btn('Forward',async()=>{
      open('Forward to');
      content.textContent='Loading…';
      const result=await (await fetch(url)).json();
      content.textContent=result.targets.length?'Choose an existing conversation.':'No other conversations yet.';
      for(const [target,label] of result.targets){
        const choice=btn(label,async()=>{
          await change('forward',{mid,target});
          content.textContent='Sent to '+label;
        });
        choice.className='target';
        content.append(choice);
      }
    });
    forward.className='forward';tools.append(forward);
    update(row,marks[mid]);
    if(body && ['🔥','💚','😂','🤝','🥳','👏','🚀','😭'].includes(body.textContent))body.classList.add('sticker');
    let x,y;
    row.addEventListener('touchstart',e=>{x=e.touches[0].clientX;y=e.touches[0].clientY;},{passive:true});
    row.addEventListener('touchend',e=>{
      const t=e.changedTouches[0];
      if(!e.target.closest('button,a,.voice-message') && t.clientX-x>65 && Math.abs(t.clientY-y)<30)row.querySelector('.reply-btn')?.click();
    },{passive:true});
  }
  chat.querySelectorAll('.bubble').forEach(setup);
  new MutationObserver(items=>items.forEach(item=>item.addedNodes.forEach(n=>{
    if(n.matches?.('.bubble'))setup(n);
  }))).observe(chat,{childList:true});
  window.addEventListener('chat-sync',e=>{
    Object.assign(marks,e.detail);
    for(const [mid,mark] of Object.entries(e.detail)){
      const row=chat.querySelector('[data-message-id="'+mid+'"]');
      if(row)update(row,mark);
    }
  });
  id('chatMenu').onclick=()=>menu.showModal();
  id('lookup').oninput=e=>{
    const term=e.target.value.trim().toLowerCase();
    id('matches').replaceChildren();
    if(!term)return;
    for(const body of chat.querySelectorAll('.bubble .body')){
      if(!body.textContent.toLowerCase().includes(term))continue;
      id('matches').append(btn(body.textContent.slice(0,90),()=>{
        menu.close();body.scrollIntoView({block:'center'});
        body.classList.add('found');setTimeout(()=>body.classList.remove('found'),1800);
      }));
    }
    if(!id('matches').childElementCount)id('matches').textContent='No matches';
  };
  id('pinChat').onclick=async()=>{
    try{await change('pin');location.assign('/messages');}catch{alert('Could not change pin.');}
  };
  id('paper').onchange=async e=>{
    const paper=e.target.value;
    try{await change('paper',{paper});chat.dataset.paper=paper;}catch{alert('Could not save wallpaper.');}
  };
  id('duration').onchange=e=>{
    clock.value=e.target.value;
    id('chatMenu').textContent=clock.value==='0'?'•••':'⏱ '+e.target.selectedOptions[0].textContent;
  };
  window.addEventListener('chat-sent',()=>{
    clock.value=id('duration').value='0';
    id('chatMenu').textContent='•••';
  });
  id('artMenu').onclick=()=>{
    open('Stickers & GIFs');
    for (const emoji of ['🔥','💚','😂','🤝','🥳','👏','🚀','😭']){
      const tile=btn(emoji,()=>{
        id('body').value+=emoji;id('body').dispatchEvent(new Event('input'));
        box.close();id('body').focus();
      });
      tile.className='art';content.append(tile);
    }
    content.append(btn('Choose a GIF',()=>{box.close();id('image').accept='image/gif';id('image').click();}));
  };
  id('chooseImage').addEventListener('click',()=>id('image').accept='image/jpeg,image/png,image/gif,image/webp',true);
  for(const name of ['play','pause','ended'])document.addEventListener(name,e=>{
    if(e.target.tagName==='AUDIO')e.target.closest('.voice-message,.voice-area')?.classList.toggle('speaking',name==='play');
  },true);
})();
