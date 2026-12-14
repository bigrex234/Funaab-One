(() => {
  'use strict';
  const KEY = 'funaab-one:personalization:v1';
  const DEFAULTS = {
    theme:'violet', accent:'#a78bfa', font:'system', density:'comfortable', radius:'round',
    mode:'standard', hideStories:false, hideComposer:false, navHidden:[], profileFrame:'glow',
    quietNotifications:false, browserNotifications:false, routines:{study:false,night:false,weekend:false},
    reducedMotion:false
  };
  const clone = value => JSON.parse(JSON.stringify(value));
  const read = () => { try { return {...clone(DEFAULTS), ...JSON.parse(localStorage.getItem(KEY) || '{}')}; } catch (_) { return clone(DEFAULTS); } };
  let prefs = read();
  // Keep the existing smart-notification controls and this studio in sync.
  if (localStorage.getItem('funaab-one:notifications:quiet') !== null) prefs.quietNotifications = localStorage.getItem('funaab-one:notifications:quiet') === '1';
  if (localStorage.getItem('funaab-one:notifications:browser') !== null) prefs.browserNotifications = localStorage.getItem('funaab-one:notifications:browser') === '1';
  const root = document.documentElement;
  const fonts = {system:'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif', rounded:'"Trebuchet MS", ui-sans-serif, sans-serif', serif:'Georgia, "Times New Roman", serif', mono:'ui-monospace, SFMono-Regular, Menlo, monospace'};
  const navPaths = ['/search','/marketplace','/academics','/messages','/notifications','/profile','/more'];
  function effectiveMode() {
    const hour = new Date().getHours(), day = new Date().getDay();
    if (prefs.routines.night && (hour >= 21 || hour < 7)) return 'night';
    if (prefs.routines.study && day >= 1 && day <= 5 && hour >= 8 && hour < 17) return 'study';
    if (prefs.routines.weekend && (day === 0 || day === 6)) return 'weekend';
    return prefs.mode;
  }
  function apply() {
    const mode = effectiveMode();
    root.dataset.foTheme = prefs.theme;
    root.dataset.foDensity = prefs.density;
    root.dataset.foRadius = prefs.radius;
    root.dataset.foMode = mode;
    root.dataset.foProfileFrame = prefs.profileFrame;
    root.dataset.foMotion = prefs.reducedMotion ? 'reduced' : 'full';
    root.style.setProperty('--fo-user-accent', prefs.accent, 'important');
    root.style.setProperty('--fo-user-font', fonts[prefs.font] || fonts.system);
    root.dataset.foHideStories = prefs.hideStories ? '1' : '0';
    root.dataset.foHideComposer = prefs.hideComposer ? '1' : '0';
    document.querySelectorAll('.sidebar .nav a, .dock a').forEach(link => {
      let path = ''; try { path = new URL(link.href, location.href).pathname; } catch (_) {}
      const hide = prefs.navHidden.includes(path);
      if (hide && path !== location.pathname) link.setAttribute('data-fo-nav-hidden','');
      else link.removeAttribute('data-fo-nav-hidden');
    });
    document.querySelectorAll('[data-fo-preview]').forEach(el => {
      el.style.setProperty('--fo-preview-accent', prefs.accent);
      el.dataset.theme = prefs.theme;
    });
    document.dispatchEvent(new CustomEvent('funaab:preferences-applied', {detail:clone(prefs)}));
  }
  function save() { localStorage.setItem(KEY, JSON.stringify(prefs)); apply(); }
  function hydrateForm() {
    document.querySelectorAll('[data-pref]').forEach(el => {
      const key = el.dataset.pref;
      const value = prefs[key];
      if (el.type === 'checkbox') el.checked = !!value;
      else if (value !== undefined) el.value = value;
    });
    document.querySelectorAll('[data-routine]').forEach(el => { el.checked = !!prefs.routines[el.dataset.routine]; });
    document.querySelectorAll('[data-nav-path]').forEach(el => { el.checked = !prefs.navHidden.includes(el.dataset.navPath); });
    const accent = document.querySelector('[data-pref="accent"]'); if (accent) accent.value = prefs.accent;
    const quiet = document.querySelector('[data-pref="quietNotifications"]'); if (quiet) quiet.checked = prefs.quietNotifications;
  }
  document.addEventListener('change', event => {
    const el = event.target;
    if (el.matches('[data-pref]')) {
      const key = el.dataset.pref;
      prefs[key] = el.type === 'checkbox' ? el.checked : el.value;
      if (key === 'quietNotifications') localStorage.setItem('funaab-one:notifications:quiet', prefs.quietNotifications ? '1' : '0');
      save();
    }
    if (el.matches('[data-routine]')) { prefs.routines[el.dataset.routine] = el.checked; save(); }
    if (el.matches('[data-nav-path]')) {
      const path = el.dataset.navPath;
      prefs.navHidden = el.checked ? prefs.navHidden.filter(item => item !== path) : [...new Set([...prefs.navHidden,path])];
      save();
    }
  });
  document.querySelectorAll('[data-theme-preset]').forEach(button => button.addEventListener('click', () => {
    const presets = {
      emerald:{theme:'emerald',accent:'#54f0a7'}, amoled:{theme:'amoled',accent:'#8df5c0'}, light:{theme:'light',accent:'#159b65'}, violet:{theme:'violet',accent:'#bd8cff'}, ocean:{theme:'ocean',accent:'#58c9f2'}, midnight:{theme:'midnight',accent:'#91a5ff'}
    };
    Object.assign(prefs,presets[button.dataset.themePreset] || presets.emerald); save(); hydrateForm();
  }));
  document.querySelectorAll('[data-reset-preferences]').forEach(button => button.addEventListener('click', () => {
    prefs = clone(DEFAULTS); save(); hydrateForm();
  }));
  document.querySelectorAll('[data-export-preferences]').forEach(button => button.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(prefs,null,2)],{type:'application/json'});
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href=url; a.download='funaab-one-preferences.json'; a.click(); URL.revokeObjectURL(url);
  }));
  document.querySelectorAll('[data-import-preferences]').forEach(input => input.addEventListener('change', async () => {
    const file = input.files && input.files[0]; if (!file) return;
    try { const incoming = JSON.parse(await file.text()); prefs = {...clone(DEFAULTS),...incoming,routines:{...DEFAULTS.routines,...(incoming.routines||{})}}; save(); hydrateForm(); }
    catch (_) { alert('That preferences file could not be read.'); }
    input.value='';
  }));
  document.querySelectorAll('[data-enable-browser-alerts]').forEach(button => button.addEventListener('click', async () => {
    if (!('Notification' in window)) { alert('This browser does not support desktop notifications.'); return; }
    try { const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission; prefs.browserNotifications = permission === 'granted'; localStorage.setItem('funaab-one:notifications:browser',prefs.browserNotifications?'1':'0'); save(); button.textContent = prefs.browserNotifications ? 'Desktop alerts enabled' : 'Desktop alerts not enabled'; }
    catch (_) { alert('Could not enable browser notifications on this device.'); }
  }));
  apply();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',hydrateForm,{once:true}); else hydrateForm();
  // Routines are evaluated on page load and when a tab resumes; no background tracking.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) apply(); });
})();
