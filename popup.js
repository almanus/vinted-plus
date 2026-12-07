// Toolbar popup and full settings page (same file; "full" when opened in a tab).
(function () {
  'use strict';

  const DE = VPL.lang(navigator.language) === 'de';
  const T = DE ? {
    tabAlerts: 'Benachrichtigungen', tabHidden: 'Ausgeblendet', tabSettings: 'Einstellungen', expand: 'In neuem Tab öffnen',
    watched: 'Beobachtete Suchen', noSearches: 'Noch keine Suchen',
    noSearchesHint: 'Öffne eine Suche auf Vinted und klicke neben „Suche speichern“ auf „Benachrichtigen“.',
    checkNow: 'Jetzt prüfen', checking: 'Wird geprüft …', notChecked: 'Noch nicht geprüft', checked: 'Geprüft', lastNew: 'zuletzt neu',
    viaTab: 'über offenen Tab', open: 'Suche öffnen', remove: 'Nicht mehr beobachten', on: 'Benachrichtigungen an/aus',
    found: 'Neu gefunden', noHidden: 'Keine ausgeblendeten Artikel',
    noHiddenHint: 'Klicke auf das X auf einem Artikelbild, um ihn auszublenden.',
    restore: 'Wiederherstellen', restoreAll: 'Alle wiederherstellen', hiddenAt: 'Ausgeblendet',
    dark: 'Dunkelmodus', darkHint: 'Gilt für alle Vinted-Seiten.',
    desktop: 'Desktop-Benachrichtigungen', desktopHint: 'Mitteilung von Chrome, wenn ein neuer Artikel auftaucht.',
    interval: 'Prüfen alle', minutes: (n) => `${n} Minute${n === 1 ? '' : 'n'}`,
    intervalHint: 'Jede Prüfung lädt die Suchseite einmal. Sehr kurze Abstände können von Vinted gebremst werden.',
    webhook: 'Discord-Webhook (optional)', webhookHint: 'Neue Artikel werden zusätzlich in diesen Discord-Kanal gepostet.',
    test: 'Test senden', testOk: 'Gesendet ✓', testNone: 'Schalte zuerst Desktop-Benachrichtigungen ein oder trage einen Webhook ein.',
    saved: 'Gespeichert',
  } : {
    tabAlerts: 'Alerts', tabHidden: 'Hidden', tabSettings: 'Settings', expand: 'Open in a new tab',
    watched: 'Watched searches', noSearches: 'No searches yet',
    noSearchesHint: 'Open a search on Vinted and click "Notify me" next to "Save search".',
    checkNow: 'Check now', checking: 'Checking…', notChecked: 'Not checked yet', checked: 'Checked', lastNew: 'last new',
    viaTab: 'via open tab', open: 'Open search', remove: 'Stop watching', on: 'Alerts on/off',
    found: 'Recently found', noHidden: 'No hidden items',
    noHiddenHint: 'Click the X on a listing photo to hide it.',
    restore: 'Restore', restoreAll: 'Restore all', hiddenAt: 'Hidden',
    dark: 'Dark mode', darkHint: 'Applies to all Vinted pages.',
    desktop: 'Desktop notifications', desktopHint: 'A Chrome notification when a new listing appears.',
    interval: 'Check every', minutes: (n) => `${n} minute${n === 1 ? '' : 's'}`,
    intervalHint: 'Each check loads the search page once. Very short intervals may get slowed down by Vinted.',
    webhook: 'Discord webhook (optional)', webhookHint: 'New listings are also posted to this Discord channel.',
    test: 'Send test', testOk: 'Sent ✓', testNone: 'Turn on desktop notifications or add a webhook first.',
    saved: 'Saved',
  };

  const ICON = {
    open: '<svg viewBox="0 0 16 16"><path d="M9.5 1.75A.75.75 0 0 1 10.25 1h4a.75.75 0 0 1 .75.75v4a.75.75 0 0 1-1.5 0V3.56L8.78 8.28a.75.75 0 0 1-1.06-1.06l4.72-4.72h-2.19a.75.75 0 0 1-.75-.75ZM3 4.5a.5.5 0 0 0-.5.5v8a.5.5 0 0 0 .5.5h8a.5.5 0 0 0 .5-.5V9.75a.75.75 0 0 1 1.5 0V13a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.25a.75.75 0 0 1 0 1.5H3Z"/></svg>',
    trash: '<svg viewBox="0 0 16 16"><path d="M6.5 1h3A1.5 1.5 0 0 1 11 2.5V3h3a.75.75 0 0 1 0 1.5h-.6l-.7 9.1A1.5 1.5 0 0 1 11.2 15H4.8a1.5 1.5 0 0 1-1.5-1.4l-.7-9.1H2A.75.75 0 0 1 2 3h3v-.5A1.5 1.5 0 0 1 6.5 1Zm0 2h3v-.5h-3V3Zm-2.4 1.5.7 9h6.4l.7-9H4.1Z"/></svg>',
  };

  const $ = (sel) => document.querySelector(sel);
  function el(tag, props, kids) {
    const e = document.createElement(tag);
    if (props) for (const [k, v] of Object.entries(props)) {
      if (k === 'html') e.innerHTML = v;
      else if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e[k] = v;
    }
    if (kids) e.append(...kids.filter((k) => k !== null && k !== undefined && k !== false));
    return e;
  }
  function toggle(checked, onChange, title) {
    const input = el('input', { type: 'checkbox', checked, title: title || '', onchange: () => onChange(input.checked) });
    return el('label', { class: 'switch' }, [input, el('span')]);
  }

  // ---- shell ---------------------------------------------------------------
  const full = window.innerWidth > 500 || location.hash.length > 1;
  document.body.classList.toggle('full', full);
  document.documentElement.lang = DE ? 'de' : 'en';
  $('#expand').title = T.expand;
  $('#expand').addEventListener('click', () => {
    chrome.tabs.create({ url: `${chrome.runtime.getURL('popup.html')}#${current}` });
    window.close();
  });

  let current = (location.hash.slice(1) || 'alerts');
  if (!['alerts', 'hidden', 'settings'].includes(current)) current = 'alerts';
  document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => show(b.dataset.tab)));
  function show(tab) {
    current = tab;
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('active', p.id === tab));
    if (full) history.replaceState(null, '', `#${tab}`);
  }

  async function renderTabs() {
    const [watches, { hidden = {} }] = await Promise.all([VPL.getWatches(), VPL.store.get('hidden')]);
    const label = (txt, n) => [txt, n ? el('span', { class: 'count', textContent: String(n) }) : null];
    const set = (tab, kids) => { const b = $(`.tab[data-tab="${tab}"]`); b.textContent = ''; b.append(...kids.filter(Boolean)); };
    set('alerts', label(T.tabAlerts, watches.filter((w) => w.enabled).length));
    set('hidden', label(T.tabHidden, Object.keys(hidden).length));
    set('settings', [T.tabSettings]);
  }

  // ---- alerts ----------------------------------------------------------------
  async function renderAlerts() {
    const p = $('#alerts');
    // don't redraw while a name is being edited
    if (p.contains(document.activeElement) && document.activeElement.classList.contains('rename')) return;
    const [watches, { log = [] }] = await Promise.all([VPL.getWatches(), VPL.store.get('log')]);
    p.textContent = '';
    if (!watches.length) {
      p.append(el('div', { class: 'empty' }, [el('div', { class: 'big', textContent: T.noSearches }), el('div', { textContent: T.noSearchesHint })]));
    } else {
      p.append(el('div', { class: 'section-title', textContent: T.watched }));
      watches.sort((a, b) => (b.added || 0) - (a.added || 0)).forEach((w) => {
        const sk = 'w:' + w.key;
        const name = el('input', { class: 'rename', value: w.name, title: w.name });
        name.addEventListener('change', async () => {
          const cur = (await VPL.store.get(sk))[sk];
          if (cur) { cur.name = name.value.trim() || cur.name; await VPL.store.set({ [sk]: cur }); }
        });
        name.addEventListener('keydown', (e) => { if (e.key === 'Enter') name.blur(); });
        let status;
        if (w.error) status = el('div', { class: 'sub error', textContent: `⚠️ ${w.error}` });
        else if (w.lastCheck) {
          const bits = [`${T.checked} ${VPL.ago(w.lastCheck, DE ? 'de' : 'en')}`];
          if (w.lastNew) bits.push(`${T.lastNew} ${VPL.ago(w.lastNew, DE ? 'de' : 'en')}`);
          if (w.via === 'tab') bits.push(T.viaTab);
          status = el('div', { class: 'sub', textContent: bits.join(' · ') });
        } else status = el('div', { class: 'sub', textContent: T.notChecked });
        if (w.loc) {
          const region = (cc) => { try { return new Intl.DisplayNames([DE ? 'de' : 'en'], { type: 'region' }).of(cc); } catch (e) { return cc; } };
          const txt = w.loc.mode === 'radius'
            ? `📍 ${w.loc.km} km ${DE ? 'um' : 'around'} ${w.loc.label || (DE ? 'Punkt' : 'point')}`
            : `📍 ${(w.loc.ccs || []).map(region).join(', ')}`;
          status.textContent += ` · ${txt}`;
        }
        if (w.rating) {
          const st = (n) => (DE ? String(n).replace('.', ',') : String(n));
          status.textContent += ` · ${[w.rating.min ? `★ ${st(w.rating.min)}+` : '', w.rating.minCount ? `${w.rating.minCount}+ ${DE ? 'Bewertungen' : 'reviews'}` : ''].filter(Boolean).join(' ')}`;
        }
        const host = (() => { try { return new URL(w.origin).hostname.replace(/^www\./, ''); } catch (e) { return ''; } })();
        if (host && host !== 'vinted.at') status.textContent += ` · ${host}`;

        p.append(el('div', { class: 'cell' }, [
          toggle(!!w.enabled, async (on) => {
            const cur = (await VPL.store.get(sk))[sk];
            if (cur) { cur.enabled = on; await VPL.store.set({ [sk]: cur }); }
          }, T.on),
          el('div', { class: 'body' }, [name, status]),
          el('button', { class: 'icon-btn', title: T.open, html: ICON.open, onclick: () => chrome.tabs.create({ url: w.origin + w.key }) }),
          el('button', { class: 'icon-btn danger', title: T.remove, html: ICON.trash, onclick: () => VPL.store.remove(sk) }),
        ]));
      });
      const btn = el('button', { class: 'btn outlined', textContent: T.checkNow });
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        btn.textContent = T.checking;
        await chrome.runtime.sendMessage({ type: 'checkNow' }).catch(() => {});
        btn.disabled = false;
        btn.textContent = T.checkNow;
      });
      p.append(el('div', { class: 'actions' }, [btn]));
    }

    if (log.length) {
      p.append(el('div', { class: 'section-title', textContent: T.found }));
      const loc = navigator.language;
      log.slice(0, 20).forEach((it) => {
        p.append(el('div', { class: 'cell link', onclick: () => chrome.tabs.create({ url: it.url }) }, [
          it.thumb ? el('img', { class: 'thumb', src: it.thumb, alt: '' }) : el('div', { class: 'thumb' }),
          el('div', { class: 'body' }, [
            el('div', { class: 'title', textContent: it.title }),
            el('div', { class: 'sub' }, [
              el('span', { class: 'price', textContent: VPL.money(it.price, loc) }),
              ` · ${[it.where, it.search, VPL.ago(it.t, DE ? 'de' : 'en')].filter(Boolean).join(' · ')}`,
            ]),
          ]),
        ]));
      });
    }
  }

  // ---- hidden ----------------------------------------------------------------
  async function renderHidden() {
    const p = $('#hidden');
    const { hidden = {} } = await VPL.store.get('hidden');
    p.textContent = '';
    const ids = Object.keys(hidden).sort((a, b) => hidden[b].t - hidden[a].t);
    if (!ids.length) {
      p.append(el('div', { class: 'empty' }, [el('div', { class: 'big', textContent: T.noHidden }), el('div', { textContent: T.noHiddenHint })]));
      return;
    }
    p.append(el('div', { class: 'section-title', textContent: `${ids.length} ${DE ? 'Artikel' : ids.length === 1 ? 'item' : 'items'}` }));
    ids.forEach((id) => {
      const it = hidden[id];
      const url = new URL(it.url, it.origin || 'https://www.vinted.at').href;
      const restore = async () => {
        const { hidden: cur = {} } = await VPL.store.get('hidden');
        delete cur[id];
        await VPL.store.set({ hidden: cur });
      };
      p.append(el('div', { class: 'cell' }, [
        it.img ? el('img', { class: 'thumb', src: it.img, alt: '' }) : el('div', { class: 'thumb' }),
        el('div', { class: 'body link', style: 'cursor:pointer', onclick: () => chrome.tabs.create({ url }) }, [
          el('div', { class: 'title', textContent: it.title }),
          el('div', { class: 'sub', textContent: `${T.hiddenAt} ${VPL.ago(it.t, DE ? 'de' : 'en')}` }),
        ]),
        el('button', { class: 'text-btn', textContent: T.restore, onclick: restore }),
      ]));
    });
    p.append(el('div', { class: 'actions' }, [
      el('button', { class: 'btn outlined', textContent: T.restoreAll, onclick: () => VPL.store.set({ hidden: {} }) }),
    ]));
  }

  // ---- settings ---------------------------------------------------------------
  async function renderSettings() {
    const p = $('#settings');
    if (p.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && document.activeElement.type !== 'checkbox') return;
    const s = await VPL.getSettings();
    const { dark = false } = await VPL.store.get('dark');
    const saveSetting = async (patch) => VPL.store.set({ settings: Object.assign(await VPL.getSettings(), patch) });
    p.textContent = '';

    p.append(el('div', { class: 'cell' }, [
      el('div', { class: 'body' }, [el('div', { class: 'title', textContent: T.dark }), el('div', { class: 'sub', textContent: T.darkHint })]),
      toggle(dark, (on) => VPL.store.set({ dark: on })),
    ]));
    p.append(el('div', { class: 'cell' }, [
      el('div', { class: 'body' }, [el('div', { class: 'title', textContent: T.desktop }), el('div', { class: 'sub', textContent: T.desktopHint })]),
      toggle(s.desktop, (on) => saveSetting({ desktop: on })),
    ]));

    const sel = el('select', { class: 'input', onchange: () => saveSetting({ interval: +sel.value }) },
      [1, 2, 3, 5, 10, 15, 30, 60].map((n) => el('option', { value: String(n), textContent: T.minutes(n), selected: n === s.interval })));
    p.append(el('div', { class: 'field' }, [el('label', { textContent: T.interval }), sel, el('div', { class: 'hint', textContent: T.intervalHint })]));

    const hook = el('input', { class: 'input', type: 'url', value: s.webhook, placeholder: 'https://discord.com/api/webhooks/…', spellcheck: false });
    hook.addEventListener('change', () => saveSetting({ webhook: hook.value.trim() }));
    p.append(el('div', { class: 'field' }, [el('label', { textContent: T.webhook }), hook, el('div', { class: 'hint', textContent: T.webhookHint })]));

    const status = el('div', { class: 'status' });
    const test = el('button', { class: 'btn primary', textContent: T.test });
    test.addEventListener('click', async () => {
      await saveSetting({ webhook: hook.value.trim() });
      test.disabled = true;
      const r = (await chrome.runtime.sendMessage({ type: 'test' }).catch((e) => ({ error: e.message }))) || {};
      test.disabled = false;
      const parts = [];
      if (r.desktop) parts.push(`Desktop: ${r.desktop === 'ok' ? T.testOk : r.desktop}`);
      if (r.discord) parts.push(`Discord: ${r.discord === 'ok' ? T.testOk : r.discord}`);
      if (r.error) parts.push(r.error);
      const bad = parts.some((x) => !x.includes('✓'));
      status.className = 'status ' + (parts.length && !bad ? 'ok' : 'err');
      status.textContent = parts.length ? parts.join(' · ') : T.testNone;
    });
    p.append(el('div', { class: 'actions' }, [test]), status);
    p.append(el('div', { class: 'foot', textContent: `Vinted Plus ${chrome.runtime.getManifest().version}` }));
  }

  // ---- theme + live updates ------------------------------------------------------
  async function applyTheme() {
    const { dark = false } = await VPL.store.get('dark');
    document.body.classList.toggle('dark', !!dark);
  }

  async function renderAll() {
    await Promise.all([applyTheme(), renderTabs(), renderAlerts(), renderHidden(), renderSettings()]);
  }

  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local') return;
    const keys = Object.keys(ch);
    if (keys.includes('dark')) { applyTheme(); renderSettings(); }
    if (keys.includes('hidden')) { renderHidden(); renderTabs(); }
    if (keys.includes('settings')) renderSettings();
    if (keys.includes('log') || keys.some((k) => k.startsWith('w:'))) { renderAlerts(); renderTabs(); }
  });

  show(current);
  renderAll();
  VPL.store.set({ unread: 0 }); // opening the popup clears the toolbar badge
})();
