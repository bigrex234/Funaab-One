(() => {
  if (window.F1_CALLS || !document.getElementById('f1-smart-notifications')) return;
  const mount = document.getElementById('f1-smart-notifications');
  const csrf = mount?.dataset.csrf || '';
  let current = null;
  let polling = false;

  const request = async (url, data) => {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': csrf,
        'X-Requested-With': 'XMLHttpRequest'
      },
      body: JSON.stringify(data)
    });
    const result = await response.json();
    if (!response.ok || result.ok === false) throw new Error(result.error || 'Call action failed');
    return result;
  };

  const ensure = () => {
    let box = document.getElementById('f1-incoming-call');
    if (box) return box;
    box = document.createElement('aside');
    box.id = 'f1-incoming-call';
    box.style.cssText = 'position:fixed;z-index:99999;left:14px;right:14px;bottom:18px;margin:auto;max-width:430px;padding:18px;border:1px solid #43e6a4;border-radius:20px;background:#123b28;color:#effff5;box-shadow:0 18px 70px #0009;font:600 14px system-ui;display:none';
    box.innerHTML = '<div id="f1-incoming-title">Incoming voice call</div><div style="display:flex;gap:8px;margin-top:12px"><button id="f1-call-accept" style="flex:1;padding:12px;border:0;border-radius:12px;background:#75f0b4;color:#052516;font-weight:800">Accept</button><button id="f1-call-decline" style="flex:1;padding:12px;border:1px solid #ffffff44;border-radius:12px;background:#284638;color:white;font-weight:800">Decline</button></div>';
    document.body.appendChild(box);
    box.querySelector('#f1-call-accept').onclick = async () => {
      if (!current) return;
      try {
        const result = await request(`/api/calls/${current.id}/respond`, { action: 'accept' });
        location.href = result.redirect;
      } catch (error) { alert(error.message); }
    };
    box.querySelector('#f1-call-decline').onclick = async () => {
      if (!current) return;
      try {
        await request(`/api/calls/${current.id}/respond`, { action: 'decline' });
        box.style.display = 'none';
        current = null;
      } catch (error) { alert(error.message); }
    };
    return box;
  };

  async function poll() {
    if (polling || document.hidden || !navigator.onLine) return;
    polling = true;
    try {
      const response = await fetch('/api/calls/poll', {
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'same-origin',
        cache: 'no-store'
      });
      if (!response.ok) return;
      const data = await response.json();
      const call = (Array.isArray(data.calls) ? data.calls : [])
        .find(item => item.direction === 'incoming' && item.status === 'ringing');
      if (call) {
        current = call;
        const box = ensure();
        box.querySelector('#f1-incoming-title').textContent = `Incoming voice call from ${call.other_name} (@${call.other})`;
        box.style.display = 'block';
      } else {
        const box = document.getElementById('f1-incoming-call');
        if (box) box.style.display = 'none';
        current = null;
      }
    } catch (_) {
      // Network interruptions are retried by the next scheduled poll.
    } finally {
      polling = false;
    }
  }

  poll();
  window.setInterval(poll, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
  window.addEventListener('online', poll);
})();
