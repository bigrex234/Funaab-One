(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const csrf = document.querySelector('meta[name="csrf-token"]')?.content || "";
  const categoryLabels = {building:"College / building",lecture:"Lecture hall",laboratory:"Laboratory",library:"Library"};
  const categorySymbols = {building:"▦",lecture:"▤",laboratory:"⌬",library:"▥"};
  const esc = s => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  let places=[], markers=new Map(), map, streetLayer, satelliteLayer, activeLayer, selected=null;
  let userMarker=null, accuracyCircle=null, routeLayer=null, destinationMarker=null;
  let currentPosition=null, incomingMarkers=new Map(), watchId=null, shareHeartbeat=null, sharingActive=false;
  let category="all", nearFirst=false;

  async function loadPlaces(){
    const res=await fetch("/static/campus-map-locations.json",{cache:"force-cache"});
    if(!res.ok) throw new Error("Campus place directory could not be loaded.");
    places=await res.json();
    $("placeCount").textContent=`${places.length} mapped locations`;
    populateDestination();
    renderPlaces();
  }
  function iconFor(p,active=false){
    const type=p.category||"building";
    return L.divIcon({className:"",html:`<div class="cm-pin ${esc(type)} ${active?"selected":""}"><span>${categorySymbols[type]||"⌖"}</span></div>`,iconSize:[30,30],iconAnchor:[15,27],popupAnchor:[0,-25]});
  }
  function initMap(){
    map=L.map("liveMap",{zoomControl:false,preferCanvas:true,scrollWheelZoom:true}).setView([7.2295,3.4380],16);
    L.control.zoom({position:"bottomright"}).addTo(map);
    streetLayer=L.tileLayer("https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=cb1_5m8j_1_29e7d6a9a4899dafa82f7eeb",{maxZoom:20,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'});
    satelliteLayer=L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",{maxZoom:19,attribution:"Tiles &copy; Esri"});
    activeLayer=streetLayer.addTo(map);
    map.whenReady(()=>{
      const refreshMapSize=()=>{if(map){map.invalidateSize({animate:false});}};
      [80,250,600,1200].forEach(delay=>setTimeout(refreshMapSize,delay));
      window.addEventListener("resize",refreshMapSize,{passive:true});
      window.addEventListener("orientationchange",()=>setTimeout(refreshMapSize,350),{passive:true});
      window.addEventListener("pageshow",()=>setTimeout(refreshMapSize,100),{passive:true});
      if("ResizeObserver" in window){
        const observer=new ResizeObserver(()=>refreshMapSize());
        const stage=$("liveMap");
        if(stage)observer.observe(stage.parentElement);
      }
    });
  }
  function addMarkers(){
    places.forEach(p=>{
      const marker=L.marker([p.lat,p.lng],{icon:iconFor(p)}).addTo(map);
      marker.bindPopup(`<b>${esc(p.name)}</b><br>${esc(p.description)}<br><small>${esc(categoryLabels[p.category])}</small>`);
      marker.on("click",()=>selectPlace(p,false));
      markers.set(p.id,marker);
    });
    const bounds=L.latLngBounds(places.map(p=>[p.lat,p.lng]));
    map.fitBounds(bounds.pad(.13),{maxZoom:16});
  }
  function populateDestination(){
    $("routeDestination").innerHTML='<option value="">Choose a campus place</option>'+places.map(p=>`<option value="${esc(p.id)}">${esc(p.name)} — ${esc(categoryLabels[p.category])}</option>`).join("");
  }
  function distanceKm(a,b){
    const rad=x=>x*Math.PI/180, dLat=rad(b.lat-a.lat),dLng=rad(b.lng-a.lng);
    const v=Math.sin(dLat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLng/2)**2;
    return 6371*2*Math.atan2(Math.sqrt(v),Math.sqrt(1-v));
  }
  function renderPlaces(){
    const q=$("placeSearch").value.trim().toLowerCase();
    let list=places.filter(p=>(category==="all"||p.category===category)&&[p.name,p.description,...(p.aliases||[])].join(" ").toLowerCase().includes(q));
    if(nearFirst&&currentPosition) list.sort((a,b)=>distanceKm(currentPosition,{lat:a.lat,lng:a.lng})-distanceKm(currentPosition,{lat:b.lat,lng:b.lng}));
    $("placeCount").textContent=`${list.length} of ${places.length} mapped places`;
    $("placeList").innerHTML=list.map(p=>{
      const dist=currentPosition?` · ${distanceKm(currentPosition,{lat:p.lat,lng:p.lng}).toFixed(1)} km away`:"";
      return `<button type="button" class="cm-place ${selected?.id===p.id?"selected":""}" data-id="${esc(p.id)}"><span class="cm-place-pin">${categorySymbols[p.category]||"⌖"}</span><span class="cm-place-copy"><b>${esc(p.name)}</b><small>${esc(categoryLabels[p.category])}${dist}</small></span><span class="cm-place-arrow">›</span></button>`;
    }).join("")||'<div class="cm-empty">No matching places. Try another name or category.</div>';
    $("placeList").querySelectorAll("[data-id]").forEach(btn=>btn.addEventListener("click",()=>selectPlace(places.find(p=>p.id===btn.dataset.id),true)));
  }
  function selectPlace(place,pan=true){
    if(!place)return;
    selected=place;
    $("routeDestination").value=place.id;
    $("selectedPlace").hidden=false;
    $("selectedPlace").innerHTML=`<div class="cm-selected-top"><b>${esc(place.name)}</b><button class="cm-selected-close" id="closeSelected" type="button" aria-label="Close">×</button></div><p>${esc(place.description)}<br>${esc(categoryLabels[place.category])} · Coordinates available</p><button id="routeSelected" type="button">Directions to this place →</button>`;
    $("closeSelected").addEventListener("click",()=>{$("selectedPlace").hidden=true;selected=null;renderPlaces();});
    $("routeSelected").addEventListener("click",buildRoute);
    $("mapStatus").innerHTML=`<span class="cm-live-dot"></span> Selected · ${esc(place.name)}`;
    markers.forEach((m,id)=>m.setIcon(iconFor(places.find(p=>p.id===id),id===place.id)));
    if(pan){setView("street");map.setView([place.lat,place.lng],18,{animate:true});markers.get(place.id)?.openPopup();}
    renderPlaces();
  }
  function setView(view){
    const illustrated=view==="illustrated";
    $("illustratedView").hidden=!illustrated;
    $("liveMap").style.visibility=illustrated?"hidden":"visible";
    document.querySelectorAll("[data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view===view));
    if(!illustrated&&map){
      const next=view==="satellite"?satelliteLayer:streetLayer;
      if(activeLayer&&map.hasLayer(activeLayer))map.removeLayer(activeLayer);
      activeLayer=next.addTo(map);
      setTimeout(()=>map.invalidateSize(),100);
    }
  }
  function getPosition(){
    return new Promise((resolve,reject)=>{
      if(!navigator.geolocation)return reject(new Error("This browser does not support GPS."));
      navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,timeout:16000,maximumAge:10000});
    });
  }
  function showPosition(pos){
    const {latitude,longitude,accuracy}=pos.coords;
    currentPosition={lat:latitude,lng:longitude,accuracy:accuracy||0};
    const ll=[latitude,longitude];
    if(!userMarker)userMarker=L.marker(ll,{icon:L.divIcon({className:"",html:'<span class="cm-user-pin"></span>',iconSize:[18,18],iconAnchor:[9,9]})}).addTo(map).bindPopup("<b>You are here</b><br>Your location is private on this device.");
    else userMarker.setLatLng(ll);
    if(!accuracyCircle)accuracyCircle=L.circle(ll,{radius:Math.min(accuracy||25,250),color:"#258eea",weight:1,fillOpacity:.07}).addTo(map);
    else accuracyCircle.setLatLng(ll).setRadius(Math.min(accuracy||25,250));
    $("mapStatus").innerHTML=`<span class="cm-live-dot"></span> GPS active · ±${Math.round(accuracy||0)} m`;
    renderPlaces();
  }
  async function locateMe(){
    $("routeStatus").className="cm-route-result";
    $("routeStatus").textContent="Requesting GPS permission…";
    try{const p=await getPosition();showPosition(p);setView("street");map.setView([p.coords.latitude,p.coords.longitude],18);$("routeStatus").textContent=`Your location is on this device only (accuracy about ${Math.round(p.coords.accuracy||0)} m).`;}
    catch(e){$("routeStatus").className="cm-route-result error";$("routeStatus").textContent=e.code===1?"Location permission was denied. Enable GPS permission in your browser settings.":e.message||"Could not access your location.";}
  }
  function decodePolyline(str,precision=6){
    let i=0,lat=0,lng=0,out=[];
    while(i<str.length){let b,s=0,r=0;do{b=str.charCodeAt(i++)-63;r|=(b&31)<<s;s+=5;}while(b>=32);lat+=(r&1)?~(r>>1):(r>>1);s=0;r=0;do{b=str.charCodeAt(i++)-63;r|=(b&31)<<s;s+=5;}while(b>=32);lng+=(r&1)?~(r>>1):(r>>1);out.push([lat/10**precision,lng/10**precision]);}
    return out;
  }
  async function buildRoute(){
    const place=places.find(p=>p.id===$("routeDestination").value)||selected;
    if(!place){$("routeStatus").className="cm-route-result error";$("routeStatus").textContent="Choose a destination first.";return;}
    $("routeStatus").className="cm-route-result";
    $("routeStatus").textContent="Getting your location and finding a route…";
    try{
      if(!currentPosition){const p=await getPosition();showPosition(p);}
      const costing=$("travelMode").value;
      const payload={locations:[{lat:currentPosition.lat,lon:currentPosition.lng},{lat:place.lat,lon:place.lng}],costing,units:"kilometers"};
      const res=await fetch("https://valhalla1.openstreetmap.de/route",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
      if(!res.ok)throw new Error("The route service is busy. Try again shortly.");
      const data=await res.json(),leg=data.trip?.legs?.[0],shape=leg?.shape;
      if(!shape)throw new Error("No route was returned for this journey.");
      if(routeLayer)map.removeLayer(routeLayer);
      if(destinationMarker)map.removeLayer(destinationMarker);
      routeLayer=L.polyline(decodePolyline(shape),{color:"#0aa873",weight:6,opacity:.92,lineCap:"round",lineJoin:"round"}).addTo(map);
      destinationMarker=L.marker([place.lat,place.lng],{icon:iconFor(place,true)}).addTo(map);
      setView("street");map.fitBounds(routeLayer.getBounds().pad(.2));
      const summary=data.trip.summary||{};
      $("routeStatus").className="cm-route-result success";
      $("routeStatus").textContent=`${place.name} · ${costing==="pedestrian"?"Walking":costing==="bicycle"?"Cycling":"Driving"} · ${(summary.length||0).toFixed(2)} km · about ${Math.max(1,Math.round((summary.time||0)/60))} min. Route estimates depend on available map data.`;
    }catch(e){$("routeStatus").className="cm-route-result error";$("routeStatus").textContent=e.code===1?"Allow location permission to calculate directions.":e.message||"Could not calculate the route.";}
  }
  async function post(url,body){
    const res=await fetch(url,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","X-CSRFToken":csrf,"X-Requested-With":"XMLHttpRequest"},body:JSON.stringify(body||{})});
    const data=await res.json();if(!res.ok||data.ok===false)throw new Error(data.error||"Request failed.");return data;
  }
  async function startSharing(){
    const username=$("shareUsername").value.trim().replace(/^@/,"");
    if(!username){$("shareStatus").textContent="Enter a student's username.";return;}
    $("shareStatus").textContent="Requesting GPS permission…";
    try{
      const pos=await getPosition();
      const started=await post("/api/campus-map/share/start",{username});
      showPosition(pos);
      await post("/api/campus-map/share/update",{latitude:pos.coords.latitude,longitude:pos.coords.longitude,accuracy:pos.coords.accuracy});
      if(watchId!==null)navigator.geolocation.clearWatch(watchId);
      watchId=navigator.geolocation.watchPosition(async p=>{
        showPosition(p);
        try{await post("/api/campus-map/share/update",{latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:p.coords.accuracy});}
        catch(e){$("shareStatus").textContent=e.message;}
      },async e=>{
        sharingActive=false;if(shareHeartbeat)clearInterval(shareHeartbeat);shareHeartbeat=null;
        try{await post("/api/campus-map/share/stop",{});}catch(_){}
        $("shareStatus").textContent=(e.message||"GPS updates stopped.")+" Sharing has been stopped for privacy.";
      },{enableHighAccuracy:true,maximumAge:5000,timeout:20000});
      sharingActive=true;if(shareHeartbeat)clearInterval(shareHeartbeat);
      shareHeartbeat=setInterval(async()=>{if(!sharingActive||!currentPosition||document.hidden||!navigator.onLine)return;try{await post("/api/campus-map/share/update",{latitude:currentPosition.lat,longitude:currentPosition.lng,accuracy:currentPosition.accuracy});}catch(e){$("shareStatus").textContent=e.message;}},15000);
      $("shareStatus").textContent=started.message+" Sharing expires after 30 minutes.";
      refreshShares();
    }catch(e){$("shareStatus").textContent=e.message||"Could not start sharing.";}
  }
  async function stopSharing(){
    try{await post("/api/campus-map/share/stop",{});if(watchId!==null)navigator.geolocation.clearWatch(watchId);watchId=null;sharingActive=false;if(shareHeartbeat)clearInterval(shareHeartbeat);shareHeartbeat=null;$("shareStatus").textContent="Sharing stopped. Your shared coordinates have been cleared.";refreshShares();}
    catch(e){$("shareStatus").textContent=e.message;}
  }
  async function refreshShares(){
    try{
      const res=await fetch("/api/campus-map/shares",{credentials:"same-origin",cache:"no-store"});if(!res.ok)return;
      const data=await res.json();
      $("incomingShares").innerHTML=data.incoming.length?data.incoming.map(s=>`<span class="cm-share-person">● ${esc(s.name)} (@${esc(s.username)})</span>`).join(""):'<span class="cm-empty">No active shares.</span>';
      $("outgoingShares").innerHTML=data.outgoing.length?data.outgoing.map(s=>`<span class="cm-share-person">Sharing with @${esc(s.username)}${s.has_location?" · live":" · waiting for GPS"}</span>`).join(""):"<span class='cm-empty'>You aren't sharing with anyone.</span>";
      data.incoming.forEach(s=>{
        const ll=[s.latitude,s.longitude],popup=`<b>${esc(s.name)}</b><br>@${esc(s.username)} is sharing their location with you.`;
        let m=incomingMarkers.get(s.username);
        if(!m){m=L.marker(ll,{icon:L.divIcon({className:"",html:'<span class="cm-friend-pin"></span>',iconSize:[18,18],iconAnchor:[9,9]})}).addTo(map).bindPopup(popup);incomingMarkers.set(s.username,m);}
        else m.setLatLng(ll).setPopupContent(popup);
      });
      for(const [u,m] of incomingMarkers)if(!data.incoming.some(s=>s.username===u)){map.removeLayer(m);incomingMarkers.delete(u);}
    }catch(_){}
  }
  document.addEventListener("DOMContentLoaded",async()=>{
    initMap();
    try{await loadPlaces();addMarkers();}catch(e){$("placeList").innerHTML=`<div class="cm-empty">${esc(e.message)}</div>`;}
    $("placeSearch").addEventListener("input",renderPlaces);
    $("clearSearch").addEventListener("click",()=>{$("placeSearch").value="";renderPlaces();$("placeSearch").focus();});
    $("categories").querySelectorAll("[data-category]").forEach(b=>b.addEventListener("click",()=>{category=b.dataset.category;$("categories").querySelectorAll("button").forEach(x=>x.classList.toggle("active",x===b));renderPlaces();}));
    document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>setView(b.dataset.view)));
    $("locateMe").addEventListener("click",locateMe);
    $("fitCampus").addEventListener("click",()=>{if(places.length)map.fitBounds(L.latLngBounds(places.map(p=>[p.lat,p.lng])).pad(.13));});
    $("nearbySort").addEventListener("click",async()=>{if(!currentPosition){await locateMe();}if(currentPosition){nearFirst=!nearFirst;$("nearbySort").textContent=nearFirst?"◎ Nearby first":"◎ Nearby";renderPlaces();}});
    $("routeDestination").addEventListener("change",()=>{const p=places.find(x=>x.id===$("routeDestination").value);if(p)selectPlace(p,true);});
    $("buildRoute").addEventListener("click",buildRoute);
    $("startSharing").addEventListener("click",startSharing);
    $("stopSharing").addEventListener("click",stopSharing);
    refreshShares();setInterval(()=>{if(!document.hidden&&navigator.onLine)refreshShares();},10000);
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshShares();});
    window.addEventListener("beforeunload",()=>{if(watchId!==null)navigator.geolocation.clearWatch(watchId);if(shareHeartbeat)clearInterval(shareHeartbeat);});
    document.addEventListener("keydown",e=>{if(e.key==="/"&&!["INPUT","TEXTAREA","SELECT"].includes(document.activeElement.tagName)){e.preventDefault();$("placeSearch").focus();}});
  });
})();
