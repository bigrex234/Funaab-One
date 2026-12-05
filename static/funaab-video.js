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
  const button=(label,icon,extra="")=>`<button class="fo-vc-btn ${extra}" type="button" aria-label="${label}" title="${label}">${icon}</button>`;
  function enhance(video) {
    if (video.dataset.foPlayer === "1" || video.closest(".fo-video-player")) return;
    video.dataset.foPlayer="1"; video.removeAttribute("controls"); video.controls=false; video.setAttribute("playsinline","");
    const shell=document.createElement("div"); shell.className="fo-video-player"; shell.tabIndex=0; shell.setAttribute("role","group"); shell.setAttribute("aria-label","Video player");
    video.parentNode.insertBefore(shell,video); shell.appendChild(video);
    const center=document.createElement("button"); center.className="fo-vc-center"; center.type="button"; center.setAttribute("aria-label","Play video"); center.innerHTML=ICONS.play;
    const controls=document.createElement("div"); controls.className="fo-vc-controls";
    controls.innerHTML=`<div class="fo-vc-progress-wrap"><input class="fo-vc-seek" type="range" min="0" max="1000" value="0" step="1" aria-label="Seek video"></div><div class="fo-vc-toolbar"><div class="fo-vc-left">${button("Play video",ICONS.play,"fo-vc-toggle")}<span class="fo-vc-time"><span class="fo-vc-current">0:00</span><i>/</i><span class="fo-vc-duration">0:00</span></span></div><div class="fo-vc-right"><div class="fo-vc-volume-wrap">${button("Mute video",ICONS.volume,"fo-vc-mute")}<input class="fo-vc-volume" type="range" min="0" max="1" step="0.05" value="${video.muted?0:video.volume}" aria-label="Volume"></div><label class="fo-vc-speed-label"><span class="fo-vc-speed-value">1×</span><select class="fo-vc-speed" aria-label="Playback speed"><option value="0.5">0.5×</option><option value="0.75">0.75×</option><option value="1" selected>1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="1.75">1.75×</option><option value="2">2×</option></select></label>${button("Picture in picture",ICONS.pip,"fo-vc-pip")}${button("Fullscreen",ICONS.fullscreen,"fo-vc-fullscreen")}</div></div>`;
    shell.append(center,controls);
    function syncAspectRatio(){
      const width=video.videoWidth, height=video.videoHeight;
      if(width>0 && height>0){
        const ratio=width/height;
        shell.style.setProperty("--fo-video-ratio-value", String(ratio));
        shell.style.aspectRatio=`${width} / ${height}`;
      }
    }
    video.addEventListener("loadedmetadata",syncAspectRatio,{passive:true});
    video.addEventListener("loadeddata",syncAspectRatio,{passive:true});
    syncAspectRatio();
    const $=selector=>shell.querySelector(selector),toggle=$(".fo-vc-toggle"),seek=$(".fo-vc-seek"),volume=$(".fo-vc-volume"),mute=$(".fo-vc-mute"),current=$(".fo-vc-current"),duration=$(".fo-vc-duration"),speed=$(".fo-vc-speed"),speedValue=$(".fo-vc-speed-value");
    if (!document.pictureInPictureEnabled || typeof video.requestPictureInPicture !== "function") $(".fo-vc-pip").hidden = true;
    function syncPlay(){const playing=!video.paused&&!video.ended,icon=playing?ICONS.pause:ICONS.play;toggle.innerHTML=icon;center.innerHTML=icon;toggle.setAttribute("aria-label",playing?"Pause video":"Play video");center.setAttribute("aria-label",playing?"Pause video":"Play video");shell.classList.toggle("is-playing",playing);}
    function syncProgress(){const d=video.duration;current.textContent=fmt(video.currentTime);duration.textContent=fmt(d);const p=Number.isFinite(d)&&d>0?video.currentTime/d:0;seek.value=String(Math.round(p*1000));seek.style.setProperty("--fo-progress",`${p*100}%`);}
    function syncVolume(){mute.innerHTML=video.muted||video.volume===0?ICONS.mute:ICONS.volume;mute.setAttribute("aria-label",video.muted||video.volume===0?"Unmute video":"Mute video");volume.value=video.muted?"0":String(video.volume);volume.style.setProperty("--fo-progress",`${(video.muted?0:video.volume)*100}%`);}
    async function play(){document.querySelectorAll(".fo-video-player video").forEach(other=>{if(other!==video)other.pause();});try{await video.play();}catch(_){shell.classList.add("fo-vc-error");}}
    function togglePlay(){if(video.paused||video.ended)play();else video.pause();}
    center.addEventListener("click",togglePlay);toggle.addEventListener("click",togglePlay);video.addEventListener("click",togglePlay);
    video.addEventListener("play",()=>{shell.classList.remove("fo-vc-error");syncPlay();});video.addEventListener("pause",syncPlay);video.addEventListener("ended",syncPlay);video.addEventListener("timeupdate",syncProgress);video.addEventListener("durationchange",syncProgress);video.addEventListener("loadedmetadata",()=>{syncAspectRatio();syncProgress();syncVolume();});video.addEventListener("volumechange",syncVolume);
    seek.addEventListener("input",()=>{if(Number.isFinite(video.duration)){video.currentTime=Number(seek.value)/1000*video.duration;seek.style.setProperty("--fo-progress",`${Number(seek.value)/10}%`);}});
    mute.addEventListener("click",()=>{if(video.muted||video.volume===0){video.muted=false;if(video.volume===0)video.volume=.7;}else video.muted=true;syncVolume();});
    volume.addEventListener("input",()=>{video.volume=Number(volume.value);video.muted=video.volume===0;syncVolume();});
    speed.addEventListener("change",()=>{video.playbackRate=Number(speed.value);speedValue.textContent=`${speed.value}×`;});
    $(".fo-vc-fullscreen").addEventListener("click",async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(shell.requestFullscreen)await shell.requestFullscreen();else if(video.webkitEnterFullscreen)video.webkitEnterFullscreen();}catch(_){}});
    $(".fo-vc-pip").addEventListener("click",async()=>{try{if(document.pictureInPictureElement)await document.exitPictureInPicture();else if(document.pictureInPictureEnabled&&video.requestPictureInPicture)await video.requestPictureInPicture();}catch(_){}});
    document.addEventListener("fullscreenchange",()=>{
      shell.classList.toggle("is-fullscreen",document.fullscreenElement===shell);
    });
    shell.addEventListener("keydown",event=>{if(["INPUT","SELECT","TEXTAREA"].includes(event.target.tagName))return;if(event.code==="Space"||event.code==="Enter"){event.preventDefault();togglePlay();}else if(event.key==="ArrowRight")video.currentTime=Math.min(video.duration||Infinity,video.currentTime+5);else if(event.key==="ArrowLeft")video.currentTime=Math.max(0,video.currentTime-5);else if(event.key.toLowerCase()==="m"){video.muted=!video.muted;syncVolume();}else if(event.key.toLowerCase()==="f")$(".fo-vc-fullscreen").click();});
    shell.addEventListener("dblclick",event=>{if(event.target.closest(".fo-vc-controls"))return;if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});else shell.requestFullscreen?.().catch(()=>{});});
    video.addEventListener("error",()=>shell.classList.add("fo-vc-error"));syncPlay();syncProgress();syncVolume();
  }
  function scan(root=document){root.querySelectorAll?.(".post-media video, .media video, video.media, .story-viewer-media video").forEach(enhance);if(root.matches?.(".post-media video, .media video, video.media, .story-viewer-media video"))enhance(root);}
  scan();new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{if(node.nodeType===1)scan(node);}))).observe(document.documentElement,{childList:true,subtree:true});
})();
