(() => {
  'use strict';
  const root = document.getElementById('f1-smart-notifications');
  if (!root || root.dataset.initialized === 'true') return;
  root.dataset.initialized = 'true';

  const STORAGE_QUIET = 'funaab-one:notifications:quiet';
  const STORAGE_BROWSER = 'funaab-one:notifications:browser';
  const POLL_MS = 25000;
  let cursor = Number.parseInt(root.dataset.cursor || '0', 10) || 0;
  let bootstrapped = false;
  let polling = false;
  let timer = null;
  let quietMode = localStorage.getItem(STORAGE_QUIET) === '1';
  let browserAlerts = localStorage.getItem(STORAGE_BROWSER) === '1';

  const glyphs = { message: '✉', follow: '＋', like: '♥', comment: '▤', reply: '↳', activity: '✦' };
  const labels = { message: 'NEW MESSAGE', follow: 'NEW FOLLOWER', like: 'POST ACTIVITY', comment: 'NEW COMMENT', reply: 'NEW REPLY', activity: 'CAMPUS ACTIVITY' };
  const escapeText = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[char]));

  let stack = document.getElementById('f1-smart-notification-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'f1-smart-notification-stack';
    stack.setAttribute('aria-label', 'New notifications');
    stack.setAttribute('aria-live', 'polite');
    document.body.appendChild(stack);
  }

  function updatePreferenceButtons() {
    const quietButton = document.getElementById('toggleQuietMode');
    const browserButton = document.getElementById('enableBrowserNotifications');
    if (quietButton) {
      quietButton.textContent = quietMode ? 'Resume pop-ups' : 'Pause pop-ups';
      quietButton.setAttribute('aria-pressed', String(quietMode));
    }
    if (browserButton) {
      const supported = 'Notification' in window;
      browserButton.hidden = !supported;
      if (supported) {
        browserButton.textContent = Notification.permission === 'denied'
          ? 'Browser alerts blocked'
          : (Notification.permission === 'granted' && browserAlerts ? 'Desktop alerts enabled' : 'Enable desktop alerts');
        browserButton.setAttribute('aria-pressed', String(browserAlerts && Notification.permission === 'granted'));
      }
    }
  }

  document.getElementById('toggleQuietMode')?.addEventListener('click', () => {
    quietMode = !quietMode;
    localStorage.setItem(STORAGE_QUIET, quietMode ? '1' : '0');
    updatePreferenceButtons();
  });

  document.getElementById('enableBrowserNotifications')?.addEventListener('click', async () => {
    if (!('Notification' in window)) return;
    try {
      const permission = Notification.permission === 'default'
        ? await Notification.requestPermission() : Notification.permission;
      browserAlerts = permission === 'granted';
      localStorage.setItem(STORAGE_BROWSER, browserAlerts ? '1' : '0');
      updatePreferenceButtons();
    } catch (_) {
      browserAlerts = false;
      localStorage.setItem(STORAGE_BROWSER, '0');
      updatePreferenceButtons();
    }
  });
  updatePreferenceButtons();

  function groupNotifications(items) {
    const groups = new Map();
    const output = [];
    items.forEach(item => {
      // Group bursts of likes/comments on one target; never combine private messages.
      const canGroup = ['like', 'comment', 'reply', 'follow'].includes(item.kind);
      const key = canGroup ? `${item.kind}:${item.kind === 'follow' ? 'all' : `${item.target_type}:${item.target_id}`}` : `single:${item.id}`;
      if (!groups.has(key)) {
        const group = { ...item, actors: [item.actor_name], count: 1, ids: [item.id] };
        groups.set(key, group);
        output.push(group);
      } else {
        const group = groups.get(key);
        group.count += 1;
        group.ids.push(item.id);
        if (item.actor_name && !group.actors.includes(item.actor_name)) group.actors.push(item.actor_name);
        group.id = item.id; // Open the newest activity in the burst.
        group.actor_name = item.actor_name;
      }
    });
    return output;
  }

  function groupedCopy(item) {
    const first = item.actors[0] || 'A student';
    if (item.count === 1) return `${first} ${item.activity}.`;
    const others = item.count - 1;
    const otherText = others === 1 ? '1 other' : `${others} others`;
    const verb = item.kind === 'follow' ? 'started following you' : item.kind === 'like' ? 'liked your post' : item.kind === 'comment' ? 'commented on your post' : 'replied to your discussion';
    return `${first} and ${otherText} ${verb}.`;
  }

  function removeToast(toast) {
    if (!toast || toast.dataset.closing === 'true') return;
    toast.dataset.closing = 'true';
    toast.classList.add('f1-toast-out');
    window.setTimeout(() => toast.remove(), 220);
  }

  function showToast(item) {
    const toast = document.createElement('article');
    toast.className = 'f1-smart-toast';
    toast.dataset.kind = item.kind || 'activity';
    const title = item.count > 1 ? `${item.count} ${item.kind === 'follow' ? 'new followers' : item.kind === 'like' ? 'new likes' : item.kind === 'comment' ? 'new comments' : 'new replies'}` : (item.actor_name || 'A student');
    const body = groupedCopy(item);
    const label = labels[item.kind] || labels.activity;
    toast.innerHTML = `<div class="f1-toast-icon" aria-hidden="true">${glyphs[item.kind] || glyphs.activity}</div><div class="f1-toast-copy"><div class="f1-toast-kicker">${escapeText(label)}</div><p class="f1-toast-title">${escapeText(title)}</p><p class="f1-toast-body">${escapeText(body)}</p><div class="f1-toast-actions"><button class="f1-toast-open" type="button">Open</button><span class="f1-toast-time">Just now</span></div></div><button class="f1-toast-close" type="button" aria-label="Dismiss notification">×</button>`;
    toast.querySelector('.f1-toast-close').addEventListener('click', () => removeToast(toast));
    toast.querySelector('.f1-toast-open').addEventListener('click', () => {
      const form = document.createElement('form');
      form.method = 'POST';
      form.action = `/notifications/${encodeURIComponent(item.id)}/open`;
      const token = document.createElement('input');
      token.type = 'hidden'; token.name = 'csrf_token'; token.value = root.dataset.csrf || '';
      form.appendChild(token);
      document.body.appendChild(form);
      form.submit();
    });
    stack.prepend(toast);
    while (stack.children.length > 3) stack.lastElementChild.remove();
    window.setTimeout(() => removeToast(toast), 8500);
  }

  function showBrowserAlert(item) {
    if (quietMode || !browserAlerts || !('Notification' in window) || Notification.permission !== 'granted') return;
    try {
      const notification = new Notification(item.count > 1 ? `${item.count} new ${item.kind} notifications` : (item.actor_name || 'FUNAAB ONE'), {
        body: groupedCopy(item),
        icon: item.actor_avatar || undefined,
        tag: `funaab-one-${item.kind}-${item.target_id || item.id}`,
        renotify: false,
      });
      notification.onclick = () => { window.focus(); window.location.href = root.dataset.centerUrl || '/notifications'; };
    } catch (_) { /* Some mobile browsers expose but restrict the Notification API. */ }
  }

  function updateUnreadBadges(value) {
    const total = Math.max(0, Number(value) || 0);
    document.querySelectorAll('a').forEach(link => {
      try {
        if (new URL(link.href, window.location.href).pathname !== '/notifications') return;
        let badge = link.querySelector('.nav-unread-badge');
        if (total > 0) {
          if (!badge) {
            badge = document.createElement('span');
            badge.className = 'nav-unread-badge';
            link.appendChild(badge);
          }
          badge.textContent = total > 99 ? '99+' : String(total);
          badge.setAttribute('aria-label', `${total} unread notifications`);
        } else if (badge) {
          badge.remove();
        }
      } catch (_) { /* Ignore malformed navigation links. */ }
    });
  }

  async function poll() {
    if (polling || !navigator.onLine) return;
    polling = true;
    try {
      const params = new URLSearchParams({ after_id: String(cursor) });
      if (!bootstrapped) params.set('bootstrap', '1');
      const response = await fetch(`${root.dataset.pollUrl}?${params.toString()}`, {
        credentials: 'same-origin', cache: 'no-store', headers: { 'Accept': 'application/json' }
      });
      if (!response.ok) return;
      const data = await response.json();
      bootstrapped = true;
      const items = Array.isArray(data.notifications) ? data.notifications : [];
      if (Number.isFinite(Number(data.next_cursor))) cursor = Math.max(cursor, Number(data.next_cursor));
      if (items.length) {
        updateUnreadBadges(data.unread_count);
        const groups = groupNotifications(items);
        if (document.hidden) groups.forEach(showBrowserAlert);
        else if (!quietMode) groups.forEach(showToast);
      }
      if (data.has_more) window.setTimeout(poll, 500);
    } catch (_) {
      // A missed poll is harmless; the next cursor-based request retries safely.
    } finally {
      polling = false;
    }
  }

  function schedulePoll() {
    if (timer) window.clearInterval(timer);
    timer = window.setInterval(poll, document.hidden ? POLL_MS * 2 : POLL_MS);
  }
  document.addEventListener('visibilitychange', () => { schedulePoll(); if (!document.hidden) poll(); });
  window.addEventListener('online', poll);
  window.addEventListener('focus', poll);
  schedulePoll();
  // Catch anything created while this page was rendering.
  window.setTimeout(poll, 1800);
})();
