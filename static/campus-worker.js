// Never cache authenticated HTML, API responses, or student media.
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.mode !== 'navigate' || request.method !== 'GET') return;
  event.respondWith(fetch(request).catch(() => new Response(
    '<meta name="viewport" content="width=device-width"><title>FUNAAB ONE</title><body style="background:#092e28;color:white;font:18px system-ui;padding:12%"><h1>You’re offline</h1><p>Reconnect to open FUNAAB ONE.</p><button onclick="location.reload()">Try again</button>',
    {headers: {'Content-Type':'text/html; charset=utf-8'}}
  )));
});
