(() => {
  const csrf = () => window.F1_CALLS?.csrf || window.F1_ROOM?.csrf || window.F1_CALL?.csrf || document.querySelector('meta[name="csrf-token"]')?.content || '';
  const post = async (url, data={}) => {
    const response = await fetch(url, {method:'POST', headers:{'Content-Type':'application/json','X-CSRFToken':csrf(),'X-Requested-With':'XMLHttpRequest'}, body:JSON.stringify(data)});
    const payload = await response.json().catch(()=>({ok:false,error:'Unexpected server response.'}));
    if (!response.ok || payload.ok === false) throw new Error(payload.error || 'Request failed.');
    return payload;
  };
  const get = async url => { const r=await fetch(url,{headers:{'X-Requested-With':'XMLHttpRequest'}}); const j=await r.json(); if(!r.ok) throw new Error(j.error||'Request failed.'); return j; };
  const escapeHtml = s => String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let activeCallId=null, activeCallRoom=null, ringingHandled=new Set(), liveRoom=null, liveModule=null, micEnabled=false, polling=false;

  async function loadLiveKit() {
    if (!liveModule) liveModule = await import('https://cdn.jsdelivr.net/npm/livekit-client@2.25.0/+esm');
    return liveModule;
  }
  async function connectAudio(tokenPayload, publish) {
    const {Room,RoomEvent,Track}=await loadLiveKit();
    const room=new Room({adaptiveStream:true,dynacast:true});
    room.on(RoomEvent.TrackSubscribed,(track)=>{ if(track.kind===Track.Kind.Audio){const el=track.attach();el.autoplay=true;el.playsInline=true;document.body.appendChild(el);} });
    if(window.F1_CALL){
      const panel=document.getElementById('screens');
      function show(track,local){
        if(track.kind!==Track.Kind.Video)return;
        const element=track.attach();
        element.autoplay=true; element.muted=true; element.playsInline=true;
        element.className=local?'local-view':'remote-view';
        panel.appendChild(element);
      }
      room.on(RoomEvent.TrackSubscribed,track=>show(track,false));
      room.on(RoomEvent.LocalTrackPublished,p=>{if(p.track)show(p.track,true);});
      room.on(RoomEvent.LocalTrackUnpublished,p=>{
        p.track?.detach().forEach(el=>el.remove());
        labels();
      });
      const camera=document.getElementById('cameraBtn'),screen=document.getElementById('screenBtn');
      const person=room.localParticipant;
      function labels(){
        camera.textContent=person.isCameraEnabled?'Camera off':'Camera on';
        screen.textContent=person.isScreenShareEnabled?'Stop sharing':'Share screen';
      }
      room.on(RoomEvent.Connected,()=>{
        camera.disabled=false;
        screen.disabled=!navigator.mediaDevices?.getDisplayMedia;
      });
      for(const button of [camera,screen])button.onclick=async()=>{
        button.disabled=true;
        try{
          if(button===camera)await person.setCameraEnabled(!person.isCameraEnabled);
          else await person.setScreenShareEnabled(!person.isScreenShareEnabled,{audio:false});
          labels();
        }catch{document.getElementById('connectionStatus').textContent='Sharing cancelled or unavailable';}
        finally{button.disabled=false;}
      };
    }
    room.on(RoomEvent.TrackUnsubscribed,track=>track.detach().forEach(el=>el.remove()));
    room.on(RoomEvent.Disconnected,()=>{const s=document.getElementById('connectionStatus');if(s)s.textContent='Disconnected';});
    await room.connect(tokenPayload.server_url,tokenPayload.token);
    if (publish) await room.localParticipant.setMicrophoneEnabled(true);
    liveRoom=room; micEnabled=!!publish;
    const mute=document.getElementById('muteBtn');
    if(mute){mute.disabled=!publish;mute.textContent=publish?'Mute microphone':'Microphone unavailable until the host approves you';}
    const status=document.getElementById('connectionStatus'); if(status)status.textContent=publish?'Connected · Your microphone is live':'Connected · Listening mode';
    return room;
  }
  async function refreshParticipants() {
    if(!window.F1_ROOM)return;
    const data=await get(`/api/voice-rooms/${window.F1_ROOM.id}/participants`);
    const people=document.getElementById('people'); if(!people)return;
    const speakers=data.participants.filter(p=>['host','speaker'].includes(p.role));
    const peopleCount=document.getElementById('roomPeopleCount'), speakerCount=document.getElementById('roomSpeakerCount');
    if(peopleCount)peopleCount.textContent=data.participants.length;
    if(speakerCount)speakerCount.textContent=speakers.length;
    people.innerHTML=data.participants.map(p=>`<div class="person" data-role="${escapeHtml(p.role)}"><div class="avatar">${p.avatar?`<img src="${escapeHtml(p.avatar)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:inherit">`:escapeHtml((p.name||p.username).slice(0,1).toUpperCase())}<i class="presence-dot" aria-hidden="true"></i></div><strong>${escapeHtml(p.name||p.username)}</strong><small>${p.role==='host'?'★ Host':p.role==='speaker'?'● Speaker':p.status==='requested'?'✋ Request pending':'Listening'}</small></div>`).join('') || '<p class="empty">You are the first person here. Invite others to join the conversation.</p>';
    const list=document.getElementById('requestList');
    if(list && window.F1_ROOM.host){const req=data.participants.filter(p=>p.status==='requested');list.innerHTML=req.length?req.map(p=>`<div class="request-row"><span><strong>${escapeHtml(p.name||p.username)}</strong><br><small class="muted">Wants to join the conversation</small></span><span class="request-actions"><button class="btn primary" data-approve="${p.id}">Approve</button><button class="btn" data-deny="${p.id}">Dismiss</button></span></div>`).join(''):'No speaking requests yet. You’ll see them here.';}
    const me=data.participants.find(p=>p.username===window.F1_ROOM.username);
    const reqBtn=document.getElementById('requestBtn'); if(reqBtn && me?.status==='requested'){reqBtn.disabled=true;reqBtn.textContent='✓ Request sent';} else if(reqBtn && me && ['host','speaker'].includes(me.role)){reqBtn.hidden=true;}
    const speakerNow=data.participants.some(p=>p.username===window.F1_ROOM.username && ['host','speaker'].includes(p.role));
    if(speakerNow && !micEnabled && liveRoom){
      const payload=await post('/api/livekit/token',{room_name:window.F1_ROOM.roomName});
      await liveRoom.disconnect(); liveRoom=null; await connectAudio(payload,true);
    }
  }
  async function initRoom(){
    const status=document.getElementById('connectionStatus');
    try{
      await post(`/api/voice-rooms/${window.F1_ROOM.id}/join`);
      const token=await post('/api/livekit/token',{room_name:window.F1_ROOM.roomName});
      await connectAudio(token,token.can_publish);
      await refreshParticipants(); setInterval(()=>refreshParticipants().catch(()=>{}),3500);
    }catch(e){if(status)status.textContent=e.message;}
    document.getElementById('requestBtn')?.addEventListener('click',async()=>{try{await post(`/api/voice-rooms/${window.F1_ROOM.id}/request-mic`);document.getElementById('requestBtn').textContent='Request sent';document.getElementById('requestBtn').disabled=true;await refreshParticipants();}catch(e){alert(e.message);}});
    document.getElementById('requests')?.addEventListener('click',async e=>{const id=e.target.dataset.approve||e.target.dataset.deny;if(!id)return;try{await post(`/api/voice-rooms/${window.F1_ROOM.id}/approve/${id}`,{approve:!!e.target.dataset.approve});await refreshParticipants();}catch(err){alert(err.message);}});
    document.getElementById('muteBtn')?.addEventListener('click',async()=>{if(!liveRoom)return;micEnabled=!micEnabled;await liveRoom.localParticipant.setMicrophoneEnabled(micEnabled);document.getElementById('muteBtn').textContent=micEnabled?'Mute microphone':'Unmute microphone';});
    document.getElementById('leaveBtn')?.addEventListener('click',async()=>{try{await post(`/api/voice-rooms/${window.F1_ROOM.id}/leave`);if(liveRoom)await liveRoom.disconnect();location.href='/calls-live';}catch(e){alert(e.message);}});
  }
  async function initCall(){
    const status=document.getElementById('connectionStatus');
    try{const token=await post('/api/livekit/token',{call_id:window.F1_CALL.id});await connectAudio(token,true);setInterval(async()=>{try{const state=await get(`/api/calls/${window.F1_CALL.id}/status`);if(state.status!=='active'){if(liveRoom)await liveRoom.disconnect();if(status)status.textContent='Call ended';setTimeout(()=>location.href='/calls-live',900);}}catch(e){}},2500);}catch(e){if(status)status.textContent=e.message;}
    document.getElementById('muteBtn')?.addEventListener('click',async()=>{if(!liveRoom)return;micEnabled=!micEnabled;await liveRoom.localParticipant.setMicrophoneEnabled(micEnabled);document.getElementById('muteBtn').textContent=micEnabled?'Mute microphone':'Unmute microphone';});
    document.getElementById('endCallBtn')?.addEventListener('click',async()=>{try{await post(`/api/calls/${window.F1_CALL.id}/end`);}finally{if(liveRoom)await liveRoom.disconnect();location.href='/calls-live';}});
  }
  async function pollCalls(){
    if(polling)return;polling=true;
    try{
      const data=await get('/api/calls/poll');
      for(const call of data.calls){
        if(call.direction==='incoming' && call.status==='ringing'){
          const box=document.getElementById('incoming');if(box){box.classList.add('show');document.getElementById('incomingTitle').textContent=`Incoming call from ${call.other_name} (@${call.other})`;activeCallId=call.id;}
        }
        if(call.direction==='outgoing' && call.status==='active'){location.href=`/voice-calls/${call.id}`;return;}
      }
    }catch(e){} finally{polling=false;}
  }
  if(window.F1_CALLS){
    const modal=document.getElementById('roomModal'), form=document.getElementById('roomForm');let selectedKind='live';
    document.getElementById('createLive')?.addEventListener('click',()=>{selectedKind='live';form.kind.value='live';document.getElementById('modalTitle').textContent='Go Live';modal.classList.add('open');});
    document.getElementById('createGroup')?.addEventListener('click',()=>{selectedKind='group';form.kind.value='group';document.getElementById('modalTitle').textContent='Create a group voice room';modal.classList.add('open');});
    document.getElementById('closeModal')?.addEventListener('click',()=>modal.classList.remove('open'));
    form?.addEventListener('submit',async e=>{e.preventDefault();const data=Object.fromEntries(new FormData(form));try{const result=await post('/api/voice-rooms',data);location.href=result.redirect;}catch(err){document.getElementById('formError').textContent=err.message;}});
    document.getElementById('acceptCall')?.addEventListener('click',async()=>{if(!activeCallId)return;try{const result=await post(`/api/calls/${activeCallId}/respond`,{action:'accept'});location.href=result.redirect;}catch(e){alert(e.message);}});
    document.getElementById('declineCall')?.addEventListener('click',async()=>{if(!activeCallId)return;try{await post(`/api/calls/${activeCallId}/respond`,{action:'decline'});document.getElementById('incoming').classList.remove('show');activeCallId=null;}catch(e){alert(e.message);}});
    if(window.F1_CALLS.configured){pollCalls();setInterval(pollCalls,3500);}
  }
  if(window.F1_ROOM){window.F1_ROOM.username=window.F1_ROOM.username||document.body.dataset.username;initRoom();}
  if(window.F1_CALL)initCall();
  document.addEventListener('click',async e=>{const btn=e.target.closest('[data-call-user]');if(!btn)return;btn.disabled=true;const old=btn.textContent;btn.textContent='Calling…';try{await post(`/api/calls/start/${encodeURIComponent(btn.dataset.callUser)}`);location.href='/calls-live';}catch(err){alert(err.message);btn.disabled=false;btn.textContent=old;}});
})();
