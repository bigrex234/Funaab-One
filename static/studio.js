(() => {
  const id = key => document.getElementById(key);
  const token = document.querySelector('meta[name="csrf-token"]').content;
  const times = [...document.querySelectorAll('time[data-time]')];
  function next(el) {
    const start = Date.parse(el.dataset.time + '+01:00');
    const week = 604800000;
    return el.dataset.kind === 'lecture' ? start + Math.max(0, Math.ceil((Date.now()-start)/week))*week : start;
  }
  const formatter = new Intl.DateTimeFormat('en-NG', {
    weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'numeric',timeZone:'Africa/Lagos'
  });
  times.forEach(el => {
    const what = el.dataset;
    el.textContent = formatter.format(next(el)) + ' WAT · ' +
      (what.kind==='lecture'?'Weekly':what.state==='done'?'Done':el.textContent.split('WAT').pop().trim());
  });
  id('remind')?.addEventListener('click',async () => {
    const out = id('reminder');
    if (!('Notification' in window) || await Notification.requestPermission() !== 'granted') {
      out.textContent = 'Notifications unavailable or blocked.';
      return;
    }
    const reg = await navigator.serviceWorker.register('/campus-worker.js');
    await navigator.serviceWorker.ready;
    const sent = new Set();
    function check() {
      times.forEach(el => {
        const at = next(el);
        if (el.dataset.state === 'done' || sent.has(el) || at < Date.now() || at-Date.now()>900000) return;
        sent.add(el);
        reg.showNotification('Coming up · FUNAAB ONE',{body:el.dataset.title,tag:el.dataset.title});
      });
    }
    check();
    setInterval(check,30000);
    id('remind').disabled = true;
    out.textContent = 'Reminders enabled for this tab until you leave or reload.';
  });
  id('predict')?.addEventListener('submit', event => {
    event.preventDefault();
    const form = event.target;
    const [cg,units,target,credits] = [...form.querySelectorAll('input')].map(x=>x.valueAsNumber);
    const needed = (target*(units+credits)-cg*units)/credits;
    const best = (cg*units+5*credits)/(units+credits);
    form.querySelector('output').textContent = needed>5+1e-9 ? 'Highest possible CGPA this term is '+best.toFixed(2)
      : 'Required term GPA ≥ '+(Math.ceil(Math.max(0,needed-1e-9)*100)/100).toFixed(2);
  });
  for (const form of document.querySelectorAll('.ask')) {
    form.onsubmit = async e => {
      e.preventDefault();
      const btn=form.querySelector('button'), out=form.querySelector('output');
      btn.disabled=true;
      out.textContent='Reading…';
      try {
        const response=await fetch('/campus/ask',{method:'POST',body:new FormData(form)});
        const result=await response.json();
        out.textContent=result.answer||result.error;
      } catch { out.textContent='Unable to read the response. Try a smaller file or reload.'; }
      finally { btn.disabled=false; }
    };
  }
  id('cbt')?.addEventListener('submit',e=>{
    e.preventDefault();
    const form=e.target, exam=id('exam'), result=id('result'), save=id('record');
    const questions=form.querySelector('textarea').value.trim().split(/\r?\n/).map(q=>q.split('|').map(s=>s.trim()));
    if(questions.length>100 || questions.some(q=>q.length<3 || q.includes('') || new Set(q.slice(1)).size!==q.length-1)){
      result.textContent='Use 1–100 questions with at least two distinct options each.';return;
    }
    result.textContent='';
    save.hidden=form.hidden=true;
    exam.hidden=false;
    const clock=document.createElement('h2');
    exam.replaceChildren(clock);
    questions.forEach(([title,...answers],i)=>{
      const group=document.createElement('fieldset'), legend=document.createElement('legend');
      legend.textContent=(i+1)+'. '+title;
      group.append(legend);
      for(let n=answers.length-1;n>0;n--){
        const j=Math.floor(Math.random()*(n+1));
        [answers[n],answers[j]]=[answers[j],answers[n]];
      }
      for(const text of answers){
        const label=document.createElement('label'), input=document.createElement('input');
        input.type='radio';input.name='q'+i;input.value=text;
        label.append(input,' '+text);
        group.append(label);
      }
      exam.append(group);
    });
    const end=Date.now()+60000*form.querySelector('[type=number]').valueAsNumber;
    const submit=document.createElement('button');
    submit.textContent='Finish exam';exam.append(submit);
    function finish(){
      clearInterval(timer);
      const answers=new FormData(exam);
      const missed=questions.filter((q,i)=>answers.get('q'+i)!==q[1]);
      const correct=questions.length-missed.length;
      result.textContent=correct+'/'+questions.length+' correct\n'+missed.map(q=>q[0]+' → '+q[1]).join('\n');
      save.elements.title.value=form.elements.title.value;
      save.elements.correct.value=correct;
      save.elements.total.value=questions.length;
      exam.hidden=true;
      form.hidden=save.hidden=false;
    }
    exam.onsubmit=e=>{e.preventDefault();finish();};
    function tick(){
      const left=Math.ceil((end-Date.now())/1000);
      if(left<=0) return finish();
      clock.textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
    }
    const timer=setInterval(tick,500);tick();
  });
  for(const clock of document.querySelectorAll('[data-start]')){
    const tick=()=>{
      const elapsed=Math.max(0,Math.floor((Date.now()-Date.parse(clock.dataset.start))/1000))%1800;
      const left=(elapsed<1500?1500:1800)-elapsed;
      clock.textContent=(elapsed<1500?'Focus · ':'Break · ')+Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
    };
    tick();setInterval(tick,1000);
  }
  if ('IntersectionObserver' in window) {
    const observer=new IntersectionObserver(items=>items.forEach(i=>{if(!i.isIntersecting)i.target.pause();}));
    document.querySelectorAll('.reels video').forEach(v=>observer.observe(v));
  }
  id('push')?.addEventListener('click',async e=>{
    const btn=e.currentTarget,out=btn.nextElementSibling;
    try {
      if(!('PushManager' in window)) throw Error();
      await navigator.serviceWorker.register('/campus-worker.js');
      const reg=await navigator.serviceWorker.ready;
      const old=await reg.pushManager.getSubscription();
      const sub=old?null:await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:btn.dataset.key});
      const response=await fetch('/campus/push',{method:'POST',headers:{'X-CSRFToken':token,'Content-Type':'application/json'},body:JSON.stringify(sub)});
      if(!response.ok){if(sub)await sub.unsubscribe();throw Error();}
      if(old) await old.unsubscribe();
      out.textContent=old?'Notifications off':'Message notifications on';
    } catch {out.textContent='Check browser support, permission and server configuration.';}
  });
})();
