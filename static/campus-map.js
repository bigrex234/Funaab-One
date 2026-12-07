(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const csrf = document.querySelector('meta[name="csrf-token"]')?.content || "";
  const places = [
    ["Old Need Male H.","hostel"],["Old Need Female H.","hostel"],["New Needs Male","hostel"],["New Needs Female","hostel"],["IYAT","hostel"],["UK Hostel","hostel"],["Marble Hostel","hostel"],
    ["COLERM PH 1","academic"],["COLERM PH 2","academic"],["COLAMRUD","academic"],["COLFHEC","academic"],["COLBIOS","academic"],["COLENG","academic"],["COLVET","academic"],["COLAMIN","academic"],["COLANT","academic"],["COLERM","academic"],["AMREC","academic"],["PISAD","academic"],["AGR IC Lab","academic"],["BT Lab","academic"],["COLCOM","academic"],["COLPHY","academic"],["New COLPHY","academic"],["AUD 3","academic"],
    ["Nimbe Library","facility"],["500 Seater","facility"],["250 Seater","facility"],["SUB","facility"],["SUG Build","facility"],["Motion Ground","facility"],["Senate Building","facility"],["Book Shop","facility"],["Health Center","facility"],["Sport Center","facility"],["ICTREC","facility"],["Unity Building","facility"],["FUNAAB Zoo","facility"],["FUNAAB International School","facility"],["Man O War","facility"],["Park","facility"],["1K CAP","facility"],["PG","facility"],
    ["SCH Gate","landmark"],["Camp","landmark"],["NB 1","landmark"],["NB 2","landmark"],["CENTS","landmark"],["MP","landmark"],["JAO","landmark"],["Colends","landmark"],["Mosque","landmark"],["Church","landmark"],["Ceremonial Building","landmark"],["Wole Soyinka Library","facility"]
  ].map(([name, category]) => ({name, category}));

  let map = null, streetLayer = null, satelliteLayer = null, currentLayer = null;
  let shareHeartbeat = null;
  let userMarker = null, accuracyCircle = null, routeLayer = null, watchId = null;
  let pickMode = false, currentPosition = null, incomingMarkers = new Map(), sharingActive = false;
  let selectedCategory = "all";

  const categoryNames = {academic:"Academic",hostel:"Hostel",facility:"Facility",landmark:"Landmark"};
  const categoryIcons = {academic:"▦",hostel:"⌂",facility:"✦",landmark:"⌖"};
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function renderPlaces() {
    const q = $("placeSearch").value.trim().toLowerCase();
    const filtered = places.filter(p => (selectedCategory === "all" || p.category === selectedCategory) && p.name.toLowerCase().includes(q));
    $("placeCount").textContent = `${filtered.length} places`;
    $("placeList").innerHTML = filtered.map(p => `<button class="cm-place" type="button" data-place="${esc(p.name)}"><span class="cm-place-icon">${categoryIcons[p.category]}</span><span class="cm-place-copy"><b>${esc(p.name)}</b><small>${categoryNames[p.category]} · FUNAAB Map Guide</small></span><span class="cm-unverified">PIN VERIFYING</span></button>`).join("") || '<div class="cm-empty">No matching places. Try another search.</div>';
    $("placeList").querySelectorAll("[data-place]").forEach(btn => btn.addEventListener("click", () => {
      const p = places.find(x => x.name === btn.dataset.place);
      $("mapStatus").textContent = `${p.name} · GPS pin awaiting verification`;
      $("routeStatus").textContent = `${p.name} is listed in the illustrated guide, but its exact GPS pin has not yet been verified.`;
      $("illustratedView").hidden = false;
      $("liveMap").hidden = true;
      document.querySelectorAll("[data-view]").forEach(b => b.classList.toggle("active", b.dataset.view === "illustrated"));
    }));
  }

  function initMap() {
    if (!window.L || map) return;
    // Approximate campus centre from OpenStreetMap's FUNAAB university boundary.
    map = L.map("liveMap", {zoomControl:true, preferCanvas:true}).setView([7.22365, 3.43558], 16);
    streetLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom:19, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    });
    satelliteLayer = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
      maxZoom:19, attribution:'Tiles &copy; Esri'
    });
    currentLayer = streetLayer.addTo(map);
    map.on("click", (event) => {
      if (!pickMode) return;
      pickMode = false;
      $("pickDestination").classList.remove("active");
      routeTo(event.latlng.lat, event.latlng.lng);
    });
    map.whenReady(() => setTimeout(() => map.invalidateSize(), 120));
  }

  function setView(view) {
    const illustrated = view === "illustrated";
    $("liveMap").hidden = illustrated;
    $("illustratedView").hidden = !illustrated;
    document.querySelectorAll("[data-view]").forEach(b => b.classList.toggle("active", b.dataset.view === view));
    if (!illustrated && map) {
      const next = view === "satellite" ? satelliteLayer : streetLayer;
      if (currentLayer && map.hasLayer(currentLayer)) map.removeLayer(currentLayer);
      currentLayer = next.addTo(map);
      setTimeout(() => map.invalidateSize(), 80);
    }
  }

  function getPosition() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject(new Error("This browser doesn't support location services."));
      navigator.geolocation.getCurrentPosition(resolve, reject, {enableHighAccuracy:true, timeout:15000, maximumAge:10000});
    });
  }
  function showPosition(position) {
    const {latitude, longitude, accuracy} = position.coords;
    currentPosition = {latitude, longitude, accuracy};
    if (!map) return;
    const point = [latitude, longitude];
    if (!userMarker) {
      userMarker = L.marker(point, {icon:L.divIcon({className:"",html:'<span class="cm-user-pin"></span>',iconSize:[18,18],iconAnchor:[9,9]})}).addTo(map).bindPopup("<b>Your location</b><br>Visible only on your device unless you share it.");
      accuracyCircle = L.circle(point,{radius:Math.min(accuracy || 20,250),color:"#27a7ff",weight:1,fillOpacity:.08}).addTo(map);
    } else {
      userMarker.setLatLng(point);
      accuracyCircle.setLatLng(point).setRadius(Math.min(accuracy || 20,250));
    }
    $("mapStatus").textContent = `Your location · accuracy about ${Math.round(accuracy || 0)} m`;
  }
  async function locateMe() {
    $("routeStatus").textContent = "Requesting your device location…";
    try {
      const position = await getPosition();
      showPosition(position);
      setView("street");
      map.setView([position.coords.latitude,position.coords.longitude],17);
      $("routeStatus").textContent = `Your location is shown on this device (accuracy about ${Math.round(position.coords.accuracy || 0)} m).`;
    } catch (err) {
      $("routeStatus").textContent = err.code === 1 ? "Location permission was denied. Enable it in your browser settings to use GPS." : (err.message || "Couldn't get your location.");
    }
  }

  async function routeTo(lat, lng) {
    try {
      if (!currentPosition) {
        const pos = await getPosition();
        showPosition(pos);
      }
      setView("street");
      const from = currentPosition;
      $("routeStatus").textContent = "Finding a walking route…";
      // Public Valhalla demo routing endpoint; walking profile, no API key.
      const payload = {locations:[{lat:from.latitude,lon:from.longitude},{lat:Number(lat),lon:Number(lng)}], costing:"pedestrian", units:"kilometers"};
      const response = await fetch("https://valhalla1.openstreetmap.de/route", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
      if (!response.ok) throw new Error("The routing service is unavailable right now.");
      const data = await response.json();
      const coords = data.trip?.legs?.[0]?.shape;
      if (!coords) throw new Error("No walking route was returned for this destination.");
      const decoded = decodePolyline(coords,6);
      if (routeLayer) map.removeLayer(routeLayer);
      routeLayer = L.polyline(decoded,{color:"#16b981",weight:6,opacity:.9}).addTo(map);
      L.marker([lat,lng]).addTo(map).bindPopup("<b>Selected destination</b>").openPopup();
      map.fitBounds(routeLayer.getBounds().pad(.18));
      const summary = data.trip.summary || {};
      $("routeStatus").textContent = `Walking route · ${(summary.length || 0).toFixed(1)} km · ${Math.round((summary.time || 0)/60)} min (estimate).`;
    } catch (err) {
      $("routeStatus").textContent = err.message || "Unable to calculate route. Try again later.";
    }
  }
  function decodePolyline(str, precision) {
    let index=0, lat=0, lng=0, result=[];
    while(index<str.length){
      let b,shift=0,rr=0;
      do{b=str.charCodeAt(index++)-63;rr|=(b&0x1f)<<shift;shift+=5;}while(b>=0x20);
      const dlat=(rr&1)?~(rr>>1):(rr>>1);lat+=dlat;
      shift=0;rr=0;
      do{b=str.charCodeAt(index++)-63;rr|=(b&0x1f)<<shift;shift+=5;}while(b>=0x20);
      const dlng=(rr&1)?~(rr>>1):(rr>>1);lng+=dlng;
      result.push([lat/Math.pow(10,precision),lng/Math.pow(10,precision)]);
    }
    return result;
  }

  async function post(url, body) {
    const response = await fetch(url,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","X-CSRFToken":csrf,"X-Requested-With":"XMLHttpRequest"},body:JSON.stringify(body || {})});
    const data = await response.json();
    if (!response.ok || data.ok === false) throw new Error(data.error || "Request failed.");
    return data;
  }
  async function startSharing() {
    const username = $("shareUsername").value.trim().replace(/^@/,"");
    if (!username) { $("shareStatus").textContent = "Enter a student's username first."; return; }
    $("shareStatus").textContent = "Requesting location permission…";
    try {
      const position = await getPosition();
      const started = await post("/api/campus-map/share/start",{username});
      showPosition(position);
      await post("/api/campus-map/share/update",{latitude:position.coords.latitude,longitude:position.coords.longitude,accuracy:position.coords.accuracy});
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      watchId = navigator.geolocation.watchPosition(async p => {
        showPosition(p);
        try { await post("/api/campus-map/share/update",{latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:p.coords.accuracy}); }
        catch (e) { $("shareStatus").textContent = e.message; }
      }, async err => {
        sharingActive = false;
        if (shareHeartbeat) window.clearInterval(shareHeartbeat);
        shareHeartbeat = null;
        try { await post("/api/campus-map/share/stop",{}); } catch (_) {}
        $("shareStatus").textContent = (err.message || "Location updates stopped.") + " Sharing has been stopped for privacy.";
      }, {enableHighAccuracy:true,maximumAge:5000,timeout:20000});
      sharingActive = true;
      if (shareHeartbeat) window.clearInterval(shareHeartbeat);
      shareHeartbeat = window.setInterval(async () => {
        if (!sharingActive || !currentPosition || document.hidden || !navigator.onLine) return;
        try { await post("/api/campus-map/share/update",currentPosition); }
        catch (e) { $("shareStatus").textContent = e.message; }
      },15000);
      $("shareStatus").textContent = started.message + " It expires after 30 minutes and goes stale if updates stop.";
      refreshShares();
    } catch (err) { $("shareStatus").textContent = err.message || "Couldn't start sharing."; }
  }
  async function stopSharing() {
    try {
      await post("/api/campus-map/share/stop",{});
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      watchId = null; sharingActive = false;
      if (shareHeartbeat) window.clearInterval(shareHeartbeat);
      shareHeartbeat = null;
      $("shareStatus").textContent = "Location sharing stopped. Your shared coordinates were cleared.";
      refreshShares();
    } catch (err) { $("shareStatus").textContent = err.message; }
  }
  async function refreshShares() {
    try {
      const response = await fetch("/api/campus-map/shares",{credentials:"same-origin",cache:"no-store"});
      if (!response.ok) return;
      const data = await response.json();
      $("incomingShares").innerHTML = data.incoming.length ? data.incoming.map(s => `<button class="cm-share-person" data-follow="${esc(s.username)}">● ${esc(s.name)} (@${esc(s.username)})</button>`).join("") : '<span class="cm-empty">No active location shares.</span>';
      $("outgoingShares").innerHTML = data.outgoing.length ? data.outgoing.map(s => `<span class="cm-share-person">Sharing with @${esc(s.username)}${s.has_location?" · live":" · waiting for GPS"}</span>`).join("") : "<span class='cm-empty'>You aren't sharing with anyone.</span>";
      data.incoming.forEach(s => {
        const point = [s.latitude,s.longitude];
        let marker = incomingMarkers.get(s.username);
        const popup = `<b>${esc(s.name)}</b><br>@${esc(s.username)} is sharing their live location with you.`;
        if (!marker) {
          marker = L.marker(point,{icon:L.divIcon({className:"",html:'<span class="cm-friend-pin"></span>',iconSize:[18,18],iconAnchor:[9,9]})}).addTo(map).bindPopup(popup);
          incomingMarkers.set(s.username,marker);
        } else marker.setLatLng(point).setPopupContent(popup);
      });
      for (const [username,marker] of incomingMarkers) {
        if (!data.incoming.some(s=>s.username===username)) { map.removeLayer(marker); incomingMarkers.delete(username); }
      }
    } catch (_) { /* Retry on the next poll. */ }
  }

  document.addEventListener("DOMContentLoaded", () => {
    initMap();
    renderPlaces();
    $("placeSearch").addEventListener("input",renderPlaces);
    $("categories").querySelectorAll("button").forEach(btn => btn.addEventListener("click",()=>{
      selectedCategory=btn.dataset.category;
      $("categories").querySelectorAll("button").forEach(b=>b.classList.toggle("active",b===btn));
      renderPlaces();
    }));
    document.querySelectorAll("[data-view]").forEach(btn=>btn.addEventListener("click",()=>setView(btn.dataset.view)));
    $("locateMe").addEventListener("click",locateMe);
    $("pickDestination").addEventListener("click",()=>{
      pickMode=!pickMode;
      $("pickDestination").classList.toggle("active",pickMode);
      $("routeStatus").textContent=pickMode?"Tap anywhere on the live map to choose a destination.":"Destination selection cancelled.";
      setView("street");
    });
    $("startSharing").addEventListener("click",startSharing);
    $("stopSharing").addEventListener("click",stopSharing);
    refreshShares();
    window.setInterval(()=>{if(!document.hidden&&navigator.onLine)refreshShares();},10000);
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshShares();});
    window.addEventListener("beforeunload",()=>{if(watchId!==null)navigator.geolocation.clearWatch(watchId);if(shareHeartbeat)window.clearInterval(shareHeartbeat);});
    document.addEventListener("keydown",e=>{if(e.key==="/"&&!["INPUT","TEXTAREA"].includes(document.activeElement.tagName)){e.preventDefault();$("placeSearch").focus();}});
  });
})();
