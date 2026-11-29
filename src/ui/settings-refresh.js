'use strict';
// Settings layout refresh (shared by desktop and phone): regroups flat accessibility controls into rows and
// folds long explanatory notes in the updates panel. Only moves existing nodes; behaviour stays in the owning scripts.
(() => {
  const say = (key, ar, en) => {
    const locale = window.mihrabLocale;
    if (locale?.has?.(key)) return locale.t(key);
    return (document.documentElement.lang || 'ar').startsWith('ar') ? ar : en;
  };
  const icon = body => '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
  const a11yIcons = {
    zoom: icon('<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4M8 11h6M11 8v6"/>'),
    readingSize: icon('<path d="M4 7V5h10v2M9 5v14m-2 0h4M14 12v-1h6v1m-3-1v8m-1.5 0h3"/>'),
    contrast: icon('<circle cx="12" cy="12" r="8"/><path d="M12 4v16a8 8 0 0 0 0-16z" fill="currentColor"/>'),
    clearFont: icon('<path d="M5 19 10.5 5h1L17 19M7.5 14h7"/>'),
    reduceMotion: icon('<path d="M4 12h3l2-5 4 10 2-5h5"/>'),
  };

  // Accessibility: [label, control, hint] siblings -> one .a11y-row each; switches get an icon; reset goes last.
  function regroupA11y(box) {
    if (box.dataset.regrouped) return;
    box.dataset.regrouped = '';
    const nodes = [...box.children];
    const rows = [];
    let row = null;
    for (const node of nodes) {
      const isLabel = node.tagName === 'LABEL' && !node.classList.contains('settings-switch');
      if (isLabel || node.classList.contains('settings-switch') || node.matches('button.btn')) row = null;
      if (node.matches('button.btn')) { node.classList.add('a11y-reset'); rows.push(node); continue; }
      if (!row) { row = document.createElement('div'); row.className = 'a11y-row'; rows.push(row); }
      row.append(node);
      if (node.classList.contains('settings-switch')) row.classList.add('a11y-row-switch');
    }
    for (const r of rows) {
      if (!r.classList.contains('a11y-row')) continue;
      const key = r.querySelector('[data-a11y-key],[data-a11y-output]');
      const name = key?.dataset.a11yKey || key?.dataset.a11yOutput;
      const head = document.createElement('div'); head.className = 'a11y-row-head';
      const glyph = document.createElement('span'); glyph.className = 'a11y-row-icon'; glyph.innerHTML = a11yIcons[name] || '';
      const text = document.createElement('div'); text.className = 'a11y-row-text';
      const label = r.querySelector(':scope > label:not(.settings-switch)') || r.querySelector('.settings-switch > span');
      const hint = r.querySelector(':scope > small');
      if (label) { if (label.tagName === 'SPAN') label.classList.add('a11y-switch-name'); text.append(label); }
      if (hint) text.append(hint);
      head.append(glyph, text);
      const control = document.createElement('div'); control.className = 'a11y-row-control';
      control.append(...[...r.childNodes].filter(n => n.nodeType === 1));
      r.dataset.a11yRow = name || '';
      r.append(head, control);
    }
    box.replaceChildren(...rows);
    // A switch row keeps its <label> wrapper around the input so clicking the row still toggles it.
    for (const r of box.querySelectorAll('.a11y-row-switch')) {
      const wrapper = r.querySelector('.settings-switch');
      const head = r.querySelector('.a11y-row-head');
      if (wrapper && head) wrapper.prepend(head);
    }
  }

  // Updates: fold the two long notes into one disclosure.
  function foldUpdateNotes() {
    const panel = document.getElementById('data-settings-section-panel-updates');
    const card = panel?.querySelector('.card-panel');
    if (!card || card.dataset.folded) return;
    card.dataset.folded = '';
    card.classList.add('updates-card');
    const notes = [...card.querySelectorAll(':scope > p.resource-note')];
    if (notes.length) {
      const details = document.createElement('details'); details.className = 'updates-notes';
      const summary = document.createElement('summary');
      summary.dataset.say = 'settings.updates.notes';
      summary.textContent = say('settings.updates.notes', 'عن النسخ التجريبية والخصوصية', 'About pre-releases and privacy');
      notes[0].before(details); details.append(summary, ...notes);
    }
    const version = document.getElementById('update-current-version')?.closest('p');
    version?.classList.add('updates-version');
  }

  function refreshText() {
    for (const node of document.querySelectorAll('[data-say="settings.updates.notes"]'))
      node.textContent = say('settings.updates.notes', 'عن النسخ التجريبية والخصوصية', 'About pre-releases and privacy');
  }

  function run() {
    document.querySelectorAll('.a11y-controls').forEach(regroupA11y);
    foldUpdateNotes();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run, { once: true }); else run();
  document.addEventListener('mihrab:interface-language-changed', refreshText);
  window.addEventListener('mihrab:interface-language-changed', refreshText);
})();

// ---- Phone only: settings hub. The section rail becomes a grouped menu; a section opens as its own sub-page. ----
(() => {
  const settings = document.getElementById('tab-settings');
  const rail = settings?.querySelector('.settings-segments');
  if (!rail || settings.dataset.hub !== undefined) return;
  settings.dataset.hub = '';
  const say = (key, ar, en) => window.mihrabLocale?.has?.(key) ? window.mihrabLocale.t(key) : ((document.documentElement.lang || 'ar').startsWith('ar') ? ar : en);
  const paths = {
    language: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c4 4 4 14 0 18-4-4-4-14 0-18z',
    appearance: 'M12 3v2m0 14v2M3 12h2m14 0h2M6 6l1 1m10 10 1 1M6 18l1-1M17 7l1-1M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
    notifications: 'M6 10a6 6 0 0 1 12 0v5l2 2H4l2-2zm4 10h4',
    resources: 'M4 5h16v14H4zm0 8h16m-12 3h1',
    performance: 'M4 19a9 9 0 1 1 16 0M12 14l4-5',
    sync: 'M10 7l2-2a4 4 0 0 1 6 6l-2 2m-2 4-2 2a4 4 0 0 1-6-6l2-2m1 4 6-6',
    report: 'M5 4h14v12H11l-4 4v-4H5zm7 4v3m0 2h.01',
    other: 'M5 12h.01m7 0h.01m7 0h.01',
  };
  const tints = { language: '#4f97e8', appearance: '#e0a23a', notifications: '#e8675a', resources: '#7f7ce8', performance: '#3db57c', sync: '#35aebf', report: '#d672b0', other: '#7d8a97' };
  const groups = [
    ['interface', 'الواجهة', 'Interface', ['language', 'appearance', 'notifications']],
    ['system', 'التطبيق والجهاز', 'App and device', ['sync', 'resources', 'performance']],
    ['help', 'المساعدة', 'Help', ['report']],
  ];
  const hub = document.createElement('nav');
  hub.className = 'phone-settings-hub';
  const title = document.createElement('h2'); title.className = 'phone-settings-title';
  hub.append(title);
  const labels = [];
  for (const [key, ar, en, ids] of groups) {
    const items = ids.map(id => rail.querySelector('[data-settings-section="' + id + '"]')).filter(Boolean);
    if (!items.length) continue;
    const head = document.createElement('p'); head.className = 'phone-settings-group-title'; labels.push([head, key, ar, en]);
    const list = document.createElement('div'); list.className = 'phone-settings-group';
    for (const source of items) {
      const id = source.dataset.settingsSection;
      const item = document.createElement('button'); item.type = 'button'; item.className = 'phone-settings-item'; item.dataset.target = id;
      item.innerHTML = '<span class="phone-settings-icon" style="--tint:' + tints[id] + '"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + paths[id] + '"/></svg></span><span class="phone-settings-name"></span><svg class="phone-settings-chevron" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>';
      item.onclick = () => open(id);
      list.append(item);
    }
    hub.append(head, list);
  }
  const bar = document.createElement('div'); bar.className = 'phone-settings-bar';
  const back = document.createElement('button'); back.type = 'button'; back.className = 'phone-settings-back';
  back.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg><span></span>';
  const current = document.createElement('h2'); current.className = 'phone-settings-current';
  const spacer = document.createElement('span'); spacer.className = 'phone-settings-bar-spacer'; spacer.setAttribute('aria-hidden', 'true');
  bar.append(back, current, spacer);
  rail.before(hub, bar);
  const scroller = () => document.querySelector('.app-shell > .main-content');
  const sync = () => {
    title.textContent = say('nav.settings', 'الإعدادات', 'Settings');
    back.querySelector('span').textContent = title.textContent;
    for (const [node, key, ar, en] of labels) node.textContent = say('settings.window.' + key, ar, en);
    for (const item of hub.querySelectorAll('.phone-settings-item'))
      item.querySelector('.phone-settings-name').textContent = rail.querySelector('[data-settings-section="' + item.dataset.target + '"]')?.textContent.trim() || '';
    current.textContent = rail.querySelector('[aria-selected="true"]')?.textContent.trim() || '';
  };
  function open(id) {
    rail.querySelector('[data-settings-section="' + id + '"]')?.click();
    settings.dataset.view = 'section';
    document.body.dataset.settingsView = 'section';
    sync();
    scroller()?.scrollTo({ top: 0, behavior: 'instant' });
    window.scrollTo({ top: 0 });
    back.focus({ preventScroll: true });
  }
  function home() {
    settings.dataset.view = 'hub';
    document.body.dataset.settingsView = 'hub';
    scroller()?.scrollTo({ top: 0, behavior: 'instant' });
    window.scrollTo({ top: 0 });
  }
  back.onclick = home;
  settings.dataset.view = 'hub';
  document.body.dataset.settingsView = 'hub';
  new MutationObserver(sync).observe(rail, { subtree: true, attributes: true, attributeFilter: ['aria-selected'], characterData: true, childList: true });
  // Leaving Settings returns to the hub; code that selects a section directly (deep links) opens it as a sub-page.
  new MutationObserver(() => { if (!settings.classList.contains('active')) home(); }).observe(settings, { attributes: true, attributeFilter: ['class'] });
  rail.addEventListener('click', event => { if (event.target.closest('[data-settings-section]')) { settings.dataset.view = 'section'; document.body.dataset.settingsView = 'section'; } });
  window.addEventListener('mihrab:interface-language-changed', sync);
  document.addEventListener('mihrab:interface-language-changed', sync);
  sync();
  window.mihrabLocale?.ready?.then(sync);
})();
