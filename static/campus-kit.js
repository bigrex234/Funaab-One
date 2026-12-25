(() => {
  const byId = id => document.getElementById(id);
  const show = id => {
    const dialog = byId(id);
    // Keep native dialogs outside transformed cards and unrelated forms.
    document.body.append(dialog);
    dialog.showModal();
  };
  document.querySelectorAll('[data-dialog]').forEach(link => {
    link.onclick = event => { event.preventDefault(); show(link.dataset.dialog); };
  });
  document.querySelectorAll('.kit-close').forEach(button => {
    button.onclick = () => button.closest('dialog').close();
  });
  document.querySelectorAll('#campus-hero [data-open]').forEach(button => {
    button.onclick = () => {
      byId(button.dataset.open).click();
      if (button.dataset.open === 'pollModeBtn') byId('postBody').focus();
    };
  });
  document.querySelectorAll('[data-tag]').forEach(button => {
    button.onclick = () => {
      const body = byId('postBody');
      const draft = button.dataset.tag + body.value.replace(/^#(lost|found) /i, '');
      if (draft.length > body.maxLength) return alert('Shorten your draft to make room for the tag.');
      byId('standardModeBtn').click();
      body.value = draft;
      body.dispatchEvent(new Event('input'));
      body.focus();
    };
  });
  document.querySelectorAll('[data-photo]').forEach(button => {
    button.onclick = () => {
      const photo = new Image();
      photo.alt = 'Campus post photo';
      photo.src = button.dataset.photo;
      button.replaceWith(photo);
    };
  });
  byId('kit-saver')?.addEventListener('click', event => {
    const next = event.target.getAttribute('aria-pressed') === 'true' ? 0 : 1;
    document.cookie = 'campusSaver=' + next + '; Max-Age=31536000; Path=/; SameSite=Lax';
    location.reload();
  });
  const rows = byId('grade-rows');
  if (rows) {
    const result = byId('grade-result');
    const add = () => {
      const row = byId('grade-template').content.firstElementChild.cloneNode(true);
      row.querySelector('button').onclick = () => {
        row.remove();
        result.value = '';
        if (!rows.children.length) add();
      };
      rows.append(row);
    };
    add();
    byId('grade-add').onclick = add;
    byId('grade-form').oninput = () => { result.value = ''; };
    byId('grade-form').onsubmit = event => {
      event.preventDefault();
      let points = 0, units = 0;
      for (const row of rows.children) {
        const credit = row.querySelector('input[type=number]').valueAsNumber;
        units += credit;
        points += credit * Number(row.querySelector('select').value);
      }
      const previous = byId('prev-units').valueAsNumber;
      const total = points + previous * byId('prev-grade').valueAsNumber;
      result.value = 'GPA ' + (points / units).toFixed(2) + '   ·   CGPA ' + (total / (units + previous)).toFixed(2);
    };
  }
  if (byId('study')) {
    const notes = byId('study-notes'), error = byId('study-error');
    byId('study-file').onchange = async event => {
      const file = event.target.files[0];
      if (!file) return;
      try {
        if (file.size > 16000 || !/\.(txt|md)$/i.test(file.name)) throw Error();
        const text = await file.text();
        if (!text.trim() || text.length > 3800) throw Error();
        notes.value = text;
        error.textContent = '';
      } catch {
        error.textContent = 'Choose a .txt or .md file with up to 3,800 characters.';
      }
    };
    byId('study-form').onsubmit = event => {
      event.preventDefault();
      if (!notes.value.trim()) return;
      const input = byId('message-input');
      if (input.value.trim() && !confirm('Replace your current draft?')) return;
      input.value = byId('study-format').value + ' using only these notes:\n\n' + notes.value.trim();
      byId('study').close();
      input.dispatchEvent(new Event('input'));
      input.focus();
    };
    if (new URLSearchParams(location.search).get('mode') === 'study') show('study');
  }
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/campus-worker.js').catch(console.warn);
  }
})();
