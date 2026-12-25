// Extend the existing navigator without changing its tiles or location sharing.
if (window.L) {
  L.Map.addInitHook(function () {
    if (this.getContainer().id !== 'liveMap') return;
    const layer = L.layerGroup().addTo(this);
    L.control.layers({}, {'Campus radar': layer}, {collapsed:false, position:'bottomleft'}).addTo(this);
    const render = async () => {
      const response = await fetch('/campus/radar');
      if (!response.ok) return;
      const updates = await response.json();
      const groups = new Map();
      for (const item of updates) {
        if (!groups.has(item.place)) groups.set(item.place, []);
        groups.get(item.place).push(item);
      }
      layer.clearLayers();
      for (const pins of groups.values()) {
        const first = pins[0];
        const content = document.createElement('div');
        content.textContent = first.name;
        for (const pin of pins) {
          const line = document.createElement('p');
          line.textContent = pin.kind+' · '+pin.title+' '+pin.when.replace('T',' ');
          content.append(line);
        }
        L.marker([first.lat,first.lng], {
          icon:L.divIcon({className:'radar-dot', iconSize:[28,28], iconAnchor:[-10,38],
            html:'<strong style="background:#b9fa7e;color:#153d31;display:grid;place-items:center;height:28px;border:2px solid #164e45;border-radius:50%">'+pins.length+'</strong>'}),
          title:'Campus updates at '+first.name
        }).bindPopup(content).addTo(layer);
      }
    };
    const refresh = () => { if(!document.hidden) render().catch(()=>{}); };
    this.whenReady(refresh);
    const timer=setInterval(refresh,120000);
    this.once('unload',()=>clearInterval(timer));
  });
}
