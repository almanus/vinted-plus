// Runs on every Vinted page (isolated world). Adds: dark mode, seller ratings
// under each listing, an X to hide listings, "hide" on item pages, a
// "notify me" button next to "Save search", and a Vinted Plus menu in the header.
(function () {
  'use strict';

  const root = document.documentElement;
  const tr = (key) => VPL.t(root.lang || navigator.language, key);
  const locale = () => root.lang || navigator.language || 'de-AT';

  const ICONS = {
    cross: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M12.9 3.1a.75.75 0 0 1 0 1.06L9.06 8l3.84 3.84a.75.75 0 1 1-1.06 1.06L8 9.06l-3.84 3.84a.75.75 0 0 1-1.06-1.06L6.94 8 3.1 4.16A.75.75 0 0 1 4.16 3.1L8 6.94l3.84-3.84a.75.75 0 0 1 1.06 0Z"/></svg>',
    bell: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5A4.5 4.5 0 0 0 3.5 6v2.4l-1.3 2.2a.75.75 0 0 0 .65 1.15h10.3a.75.75 0 0 0 .65-1.15L12.5 8.4V6A4.5 4.5 0 0 0 8 1.5Zm-1.75 11.5a1.75 1.75 0 0 0 3.5 0h-3.5Z"/></svg>',
    eyeOff: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.28 1.22a.75.75 0 0 0-1.06 1.06l1.6 1.6C1.6 4.9.75 6.2.38 7.4a.75.75 0 0 0 0 .44C1.3 10.9 4.4 13 8 13c1.3 0 2.5-.27 3.6-.76l2.12 2.12a.75.75 0 1 0 1.06-1.06l-12.5-12.5ZM8 11.5c-2.8 0-5.2-1.5-6.1-3.8.35-.9.98-1.8 1.97-2.75l1.6 1.6A2.75 2.75 0 0 0 9.2 10.2l1.25 1.25c-.77.03-1.6.05-2.45.05ZM8 3c3.6 0 6.7 2.1 7.62 5.16a.75.75 0 0 1 0 .44 7.6 7.6 0 0 1-1.64 2.68l-1.06-1.06c.48-.52.86-1.1 1.17-1.72C13.2 6.2 10.8 4.5 8 4.5c-.5 0-1 .05-1.48.15L5.3 3.43C6.15 3.15 7.05 3 8 3Z"/></svg>',
    eye: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3c3.6 0 6.7 2.1 7.62 5.16a.75.75 0 0 1 0 .44C14.7 11.6 11.6 13.5 8 13.5S1.3 11.6.38 8.6a.75.75 0 0 1 0-.44C1.3 5.1 4.4 3 8 3Zm0 1.5c-2.8 0-5.2 1.6-6.1 3.83C2.8 10.4 5.2 12 8 12s5.2-1.6 6.1-3.67C13.2 6.1 10.8 4.5 8 4.5Zm0 1.25a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5Z"/></svg>',
    sliders: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 3.5a3.25 3.25 0 0 1 3.15 2.5h1.1a.75.75 0 0 1 0 1.5h-1.1a3.25 3.25 0 0 1-6.3 0H3.75a.75.75 0 0 1 0-1.5h9.1A3.25 3.25 0 0 1 16 3.5Zm0 1.5a1.75 1.75 0 1 0 0 3.5A1.75 1.75 0 0 0 16 5ZM8 13.25a3.25 3.25 0 0 1 3.15 2.5h9.1a.75.75 0 0 1 0 1.5h-9.1a3.25 3.25 0 0 1-6.3 0h-1.1a.75.75 0 0 1 0-1.5h1.1A3.25 3.25 0 0 1 8 13.25Zm0 1.5a1.75 1.75 0 1 0 0 3.5 1.75 1.75 0 0 0 0-3.5Z"/></svg>',
  };

  // =========================================================================
  // PROBLEMS: short error codes in a small panel at the bottom right
  // =========================================================================
  const CODES = {
    'VP-429': ['Vinted bremst gerade (zu viele Anfragen). Vinted Plus macht kurz Pause und versucht es dann erneut.',
      'Vinted is slowing requests down (too many). Vinted Plus pauses briefly and retries.'],
    'VP-401': ['Vinted hat die Anfrage nicht angenommen (Sitzung abgelaufen). Seite neu laden oder einloggen.',
      'Vinted rejected the request (session expired). Reload the page or log in.'],
    'VP-403': ['Vinteds Bot-Schutz hat Anfragen blockiert. Seite neu laden, ggf. Captcha lösen.',
      "Vinted's bot protection blocked requests. Reload the page and solve a captcha if one shows up."],
    'VP-HTTP': ['Vinted hat mit einem Fehler geantwortet.', 'Vinted answered with an error.'],
    'VP-NET': ['Keine Verbindung zu Vinted (Netzwerkfehler).', 'Could not reach Vinted (network error).'],
    'VP-ID': ['Zu manchen Artikeln wurde der Verkäufer nicht gefunden. Vinted hat evtl. die Seite geändert.',
      'Could not find the seller for some listings. Vinted may have changed the page.'],
    'VP-TIME': ['Hochladezeiten konnten nicht geladen werden; Zeiten sind geschätzt.',
      'Could not load upload times; times are estimated.'],
    'VP-GEO': ['Ortssuche (open-meteo.com) nicht erreichbar; Umkreisfilter ungenau.',
      'Place lookup (open-meteo.com) unreachable; radius filter may be off.'],
    'VP-ALERT': ['Eine Suchbenachrichtigung hat ein Problem.', 'A search alert has a problem.'],
  };
  const issues = new Map(); // code -> {cat, detail, n, t}
  let issuesDismissed = 0;
  let issueEl = null;
  let issuesOpen = false;

  function report(code, cat, detail) {
    const cur = issues.get(code);
    issues.set(code, { cat, detail: detail || (cur && cur.detail) || '', n: (cur ? cur.n : 0) + 1, t: Date.now() });
    renderIssues();
  }
  // a later success clears the problems of that kind
  function resolve(cat) {
    let changed = false;
    for (const [code, v] of issues) if (v.cat === cat) { issues.delete(code); changed = true; }
    if (changed) renderIssues();
  }
  // HTTP status -> code
  function codeFor(status) {
    if (status === 429) return 'VP-429';
    if (status === 401) return 'VP-401';
    if (status === 403) return 'VP-403';
    return status ? 'VP-HTTP' : 'VP-NET';
  }

  function renderIssues() {
    if (!document.body) return;
    const list = [...issues.entries()].filter(([, v]) => v.t > issuesDismissed);
    if (!list.length) { if (issueEl) { issueEl.remove(); issueEl = null; } return; }
    if (!issueEl) {
      issueEl = document.createElement('div');
      issueEl.className = 'vpl-issues';
      issueEl.addEventListener('click', (e) => e.stopPropagation());
    }
    if (!issueEl.isConnected) document.body.appendChild(issueEl);
    issueEl.classList.toggle('vpl-above-fab', !!document.getElementById('vpl-fab'));
    issueEl.classList.toggle('vpl-open', issuesOpen);
    const de = VPL.lang(locale()) === 'de';
    issueEl.textContent = '';
    const head = document.createElement('button');
    head.type = 'button';
    head.className = 'vpl-issues-head';
    head.innerHTML = '<span class="vpl-issues-dot"></span>';
    head.append(`Vinted Plus · ${list.length} ${de ? (list.length === 1 ? 'Problem' : 'Probleme') : (list.length === 1 ? 'problem' : 'problems')}`);
    head.addEventListener('click', () => { issuesOpen = !issuesOpen; renderIssues(); });
    issueEl.appendChild(head);
    if (!issuesOpen) return;
    for (const [code, v] of list) {
      const row = document.createElement('div');
      row.className = 'vpl-issue';
      const c = document.createElement('div');
      c.className = 'vpl-issue-code';
      c.textContent = `${code}${v.n > 1 ? ` · ${v.n}×` : ''} · ${VPL.ago(v.t, de ? 'de' : 'en')}`;
      const m = document.createElement('div');
      m.className = 'vpl-issue-msg';
      m.textContent = (CODES[code] || [code, code])[de ? 0 : 1] + (v.detail ? ` (${v.detail})` : '');
      row.append(c, m);
      issueEl.appendChild(row);
    }
    const foot = document.createElement('div');
    foot.className = 'vpl-issues-foot';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'vpl-issues-btn vpl-primary';
    retry.textContent = de ? 'Erneut versuchen' : 'Retry';
    retry.addEventListener('click', () => { retryFailed(); issues.clear(); renderIssues(); });
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'vpl-issues-btn';
    close.textContent = de ? 'Ausblenden' : 'Dismiss';
    close.addEventListener('click', () => { issuesDismissed = Date.now(); issuesOpen = false; renderIssues(); });
    foot.append(close, retry);
    issueEl.appendChild(foot);
  }

  // problems with search alerts come from the background worker (saved on each watch)
  async function syncAlertIssues() {
    const bad = (await VPL.getWatches()).filter((w) => w.enabled && w.error);
    if (bad.length) report('VP-ALERT', 'alert', bad.map((w) => `${w.name}: ${w.error}`).join('; '));
    else resolve('alert');
  }

  // =========================================================================
  // DARK MODE
  // The stylesheet comes from the manifest (Vinted can't remove it); this only
  // keeps the html[data-vpl-dark] switch on, even when Vinted resets <html>.
  // A copy of the setting in the site's localStorage lets the first paint be
  // dark already, before the extension storage has answered.
  // =========================================================================
  const DARK_MIRROR = 'vpl-dark';
  let dark = false;
  try { dark = localStorage.getItem(DARK_MIRROR) === '1'; } catch (e) {}

  function applyDark() {
    if (dark) { if (!root.hasAttribute('data-vpl-dark')) root.setAttribute('data-vpl-dark', ''); }
    else if (root.hasAttribute('data-vpl-dark')) root.removeAttribute('data-vpl-dark');
  }
  applyDark();
  new MutationObserver(applyDark).observe(root, { attributes: true, attributeFilter: ['data-vpl-dark'] });

  function setDark(v) {
    dark = !!v;
    try { localStorage.setItem(DARK_MIRROR, dark ? '1' : '0'); } catch (e) {}
    applyDark();
    renderMenu();
  }

  VPL.store.get('dark').then(({ dark: d }) => {
    if (d === undefined) { // first run: follow the system setting
      d = matchMedia('(prefers-color-scheme: dark)').matches;
      VPL.store.set({ dark: d });
    }
    setDark(d);
  });

  // =========================================================================
  // SELLER RATINGS
  // =========================================================================
  const itemToUser = new Map(); // listing id -> seller id
  const CATALOG_RE = /"id":(\d{6,}),"productItem":\{[\s\S]{0,3000}?"user":\{"id":(\d+)/g;
  const FEED_RE = /"id":(\d{6,}),"title":"(?:[^"\\]|\\.)*","user":\{"id":(\d+)/g;

  function harvest(text) {
    if (!text || text.indexOf('user') === -1) return;
    text = text.replace(/\\"/g, '"');
    for (const re of [CATALOG_RE, FEED_RE]) {
      let m;
      re.lastIndex = 0;
      while ((m = re.exec(text))) itemToUser.set(m[1], m[2]);
    }
  }
  function harvestScripts() {
    for (const s of document.scripts) harvest(s.textContent);
  }
  // pairs found in data Vinted loads later (sent by page-hook.js)
  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || e.data.__vpl !== 'pairs') return;
    for (const [i, u] of e.data.pairs) itemToUser.set(String(i), String(u));
  });

  // ratings are cached for 12 h so the same sellers aren't fetched again and again
  // Seller cache: ratings count as fresh for 12 h, town/country for 30 days
  // (people rarely move), so location filters mostly need no request at all.
  const RATING_TTL = 12 * 3600e3;
  const LOCATION_TTL = 30 * 24 * 3600e3;
  let ratingCache = null;
  let cacheWrite;
  async function loadCache() {
    if (!ratingCache) ratingCache = (await VPL.store.get('ratings')).ratings || {};
    return ratingCache;
  }
  async function cached(userId, maxAge) {
    const c = (await loadCache())[userId];
    return c && c.length >= 5 && Date.now() - c[2] < maxAge ? { stars: c[0], count: c[1], city: c[3], cc: c[4] } : null;
  }
  function remember(userId, r) {
    ratingCache[userId] = [r.stars, r.count, Date.now(), r.city, r.cc];
    clearTimeout(cacheWrite);
    cacheWrite = setTimeout(async () => {
      const cur = Object.assign((await VPL.store.get('ratings')).ratings || {}, ratingCache);
      const fresh = Object.entries(cur)
        .filter(([, v]) => Date.now() - v[2] < LOCATION_TTL)
        .sort((a, b) => b[1][2] - a[1][2])
        .slice(0, 8000);
      VPL.store.set({ ratings: Object.fromEntries(fresh) });
    }, 2000);
  }

  // All Vinted API calls (ratings, locations, upload times) share this queue:
  // at most 2 at a time, ~4 per second. When Vinted answers "429 Too Many
  // Requests" it pauses 10 s and then goes slower, speeding up again bit by bit.
  // Jobs for listings on screen can jump the line.
  const MAX_PARALLEL = 2;
  const MIN_GAP = 250, MAX_GAP = 2000;
  let gap = MIN_GAP;
  const queue = []; // [{run, key}]
  let running = 0;
  let nextStart = 0;
  let pauseUntil = 0;
  let pumpTimer = null;
  function enqueue(task, key, urgent) {
    return new Promise((resolve) => {
      const job = { key, run: () => task().then(resolve, () => resolve(null)) };
      if (urgent) queue.unshift(job); else queue.push(job);
      pump();
    });
  }
  function promote(key) {
    const i = queue.findIndex((j) => j.key === key);
    if (i > 0) queue.unshift(queue.splice(i, 1)[0]);
  }
  // called on every 429
  function pause(ms) {
    pauseUntil = Math.max(pauseUntil, Date.now() + ms);
    gap = Math.min(MAX_GAP, Math.round(gap * 1.6));
  }
  function eased() { gap = Math.max(MIN_GAP, gap - 15); }
  function pump() {
    if (pumpTimer) return;
    while (running < MAX_PARALLEL && queue.length) {
      const wait = Math.max(pauseUntil, nextStart) - Date.now();
      if (wait > 0) { pumpTimer = setTimeout(() => { pumpTimer = null; pump(); }, wait); return; }
      nextStart = Date.now() + gap;
      const job = queue.shift();
      running++;
      job.run().finally(() => { running--; pump(); });
    }
  }

  const inflight = new Map();
  const failCode = new Map(); // seller id -> last error code
  function getRating(userId, urgent) {
    if (inflight.has(userId)) {
      if (urgent) promote('u' + userId);
      return inflight.get(userId);
    }
    inflight.set(userId, (async () => {
      const c = await cached(userId, RATING_TTL);
      if (c) return c;
      const r = await enqueue(async () => {
        let res;
        try {
          res = await fetch(`/api/v2/users/${userId}`, { credentials: 'same-origin', headers: { accept: 'application/json' } });
        } catch (e) {
          failCode.set(userId, 'VP-NET');
          report('VP-NET', 'api');
          throw e;
        }
        if (!res.ok) {
          const code = codeFor(res.status);
          failCode.set(userId, code);
          report(code, 'api', code === 'VP-HTTP' ? `HTTP ${res.status}` : '');
          if (res.status === 429) pause(10000);
          throw new Error(res.status);
        }
        eased();
        failCode.delete(userId);
        resolve('api');
        const u = (await res.json()).user;
        return u ? {
          stars: (u.feedback_reputation || 0) * 5,
          count: u.feedback_count || 0,
          city: u.city || '',
          cc: (u.country_iso_code || u.country_code || '').toUpperCase(),
        } : null;
      }, 'u' + userId, urgent);
      if (r) remember(userId, r);
      else inflight.delete(userId); // allow a retry later
      return r;
    })());
    return inflight.get(userId);
  }

  // for the location filter: a month-old cached town is fine, no request needed
  async function getSeller(userId, urgent) {
    const c = await cached(userId, LOCATION_TTL);
    return c || getRating(userId, urgent);
  }

  function renderRating(badge, r, code) {
    badge.className = 'vpl-rating';
    badge.style.background = '';
    badge.title = '';
    if (!r || !r.count) {
      badge.classList.add('vpl-muted');
      badge.textContent = r ? tr('noReviews') : `${tr('ratingUnknown')}${code ? ` · ${code}` : ''}`;
      if (!r) {
        badge.classList.add('vpl-retry');
        badge.title = VPL.lang(locale()) === 'de' ? 'Klicken, um es erneut zu versuchen' : 'Click to try again';
      }
      return;
    }
    badge.textContent = `★ ${r.stars.toFixed(1).replace('.', VPL.lang(locale()) === 'de' ? ',' : '.')} (${r.count})`;
    badge.style.background = VPL.starColor(r.stars);
  }

  const failedBadges = new Set(); // badges showing "Rating ?" (for "Retry")
  let idMisses = 0;
  async function fillRating(badge, itemId, attempt = 0, tries = 0) {
    let userId = itemToUser.get(itemId);
    if (!userId && attempt < 3) { harvestScripts(); userId = itemToUser.get(itemId); }
    if (!userId) {
      if (attempt < 5) setTimeout(() => fillRating(badge, itemId, attempt + 1, tries), 1000);
      else {
        renderRating(badge, null, 'VP-ID');
        failedBadges.add(badge);
        idMisses++;
        if (idMisses >= 3) report('VP-ID', 'id', `${idMisses}×`); // one odd card isn't worth an alarm
      }
      return;
    }
    const r = await getRating(userId, true); // on screen: jump the queue
    if (r) {
      failedBadges.delete(badge);
      renderRating(badge, r);
      return;
    }
    renderRating(badge, null, failCode.get(userId));
    failedBadges.add(badge);
    // try again by itself: after Vinted's pause, then with growing gaps
    if (tries < 3) setTimeout(() => badge.isConnected && fillRating(badge, itemId, 0, tries + 1), Math.max(pauseUntil - Date.now(), 0) + 4000 * (tries + 1));
  }

  // "Retry" in the problem panel or a click on a "Rating ?" badge
  function retryFailed() {
    pauseUntil = 0;
    for (const b of failedBadges) {
      const card = b.closest('[data-vpl-item]');
      if (b.isConnected && card) { b.textContent = '…'; fillRating(b, card.dataset.vplItem); }
    }
    failedBadges.clear();
    VPLC.hooks.forEach((f) => { try { f(true); } catch (e) {} });
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.vpl-rating.vpl-retry');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    const card = b.closest('[data-vpl-item]');
    if (card) { b.textContent = '…'; b.classList.remove('vpl-retry'); fillRating(b, card.dataset.vplItem); }
  }, true);

  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      const badge = e.target.querySelector('.vpl-rating');
      if (badge) fillRating(badge, e.target.dataset.vplItem);
    }
  }, { rootMargin: '400px' });

  // =========================================================================
  // HIDING LISTINGS
  // =========================================================================
  let hidden = {};
  VPL.store.get('hidden').then(({ hidden: h }) => { hidden = h || {}; applyHidden(); });

  const wrapperOf = (card) => card.closest('[data-testid="grid-item"]') || card;
  const currentItemId = () => (location.pathname.match(/\/items\/(\d+)/) || [])[1];

  function applyHidden() {
    document.querySelectorAll('[data-vpl-item]').forEach((card) => {
      const want = !!hidden[card.dataset.vplItem];
      const w = wrapperOf(card);
      if (w.classList.contains('vpl-hidden') !== want) w.classList.toggle('vpl-hidden', want);
    });
    refreshItemButton();
    renderMenu();
  }

  async function setHidden(id, info) {
    const cur = (await VPL.store.get('hidden')).hidden || {};
    if (info) cur[id] = { title: (info.title || '').trim() || `#${id}`, img: info.img || '', url: info.url || `/items/${id}`, origin: location.origin, t: Date.now() };
    else delete cur[id];
    hidden = cur;
    applyHidden();
    await VPL.store.set({ hidden: cur });
  }

  function hideFromCard(card, a, id) {
    const img = card.querySelector('img');
    const desc = card.querySelector('[data-testid$="--description-title"]');
    const info = {
      title: (img && img.alt) || (desc && desc.textContent),
      img: img && (img.currentSrc || img.src),
      url: a.getAttribute('href').split('?')[0],
    };
    setHidden(id, info);
    toast(VPL.lang(locale()) === 'de' ? 'Artikel ausgeblendet' : 'Item hidden', () => setHidden(id, null));
  }

  function toast(text, undo) {
    document.querySelectorAll('.vpl-toast').forEach((t) => t.remove());
    const t = document.createElement('div');
    t.className = 'vpl-toast';
    const span = document.createElement('span');
    span.textContent = text;
    t.appendChild(span);
    if (undo) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = VPL.lang(locale()) === 'de' ? 'Rückgängig' : 'Undo';
      b.addEventListener('click', () => { undo(); t.remove(); });
      t.appendChild(b);
    }
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 6000);
  }

  function decorateCard(card, a, id) {
    const overlay = card.querySelector('[data-testid$="--overlay-link"]');
    const host = (overlay || a).parentElement || card;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'vpl-x';
    x.title = tr('hideTitle');
    x.setAttribute('aria-label', tr('hideTitle'));
    x.innerHTML = ICONS.cross;
    x.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      hideFromCard(card, a, id);
    });
    host.appendChild(x);
  }

  // =========================================================================
  // BUTTONS THAT LOOK LIKE VINTED'S (they reuse Vinted's own classes)
  // =========================================================================
  function vintedButton(id, icon) {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = id;
    b.className = 'web_ui__Button__button web_ui__Button__outlined web_ui__Button__default web_ui__Button__muted web_ui__Button__truncated web_ui__Button__icon-left vpl-btn';
    b.innerHTML =
      '<span class="web_ui__Button__content">' +
      '<span class="web_ui__Button__label"><span class="web_ui__Text__text web_ui__Text__subtitle web_ui__Text__left web_ui__Text__amplified vpl-label"></span></span>' +
      `<span class="web_ui__Button__icon"><span class="web_ui__Icon__icon web_ui__Icon__greyscale-level-1 vpl-icon">${icon}</span></span>` +
      '</span>';
    return b;
  }
  // only touch the DOM when something actually changes (our MutationObserver would loop otherwise)
  function setButton(b, label, icon, on) {
    const l = b.querySelector('.vpl-label');
    if (l.textContent !== label) l.textContent = label;
    const ic = b.querySelector('.vpl-icon');
    if (ic.dataset.icon !== icon) { ic.dataset.icon = icon; ic.innerHTML = ICONS[icon]; }
    if (b.classList.contains('vpl-on') !== on) b.classList.toggle('vpl-on', on);
  }

  // item page: "Hide this item" under the buy/offer buttons
  function refreshItemButton() {
    const id = currentItemId();
    let b = document.getElementById('vpl-item-btn');
    if (!id) { if (b) b.remove(); return; }
    const before = document.querySelector('[data-testid="buyer-protection-information-block"]');
    const after = document.querySelector('[data-testid="item-shipping-banner"]') || document.querySelector('[data-testid="item-sidebar-price-container"]');
    if (!before && !after) return;
    if (!b) {
      b = vintedButton('vpl-item-btn', ICONS.eyeOff);
      b.classList.add('vpl-full');
      b.addEventListener('click', () => {
        const cur = currentItemId();
        if (hidden[cur]) return setHidden(cur, null);
        const og = document.querySelector('meta[property="og:image"]');
        setHidden(cur, { title: document.title.replace(/\s*\|\s*Vinted.*$/, ''), img: og && og.content, url: location.pathname });
      });
    }
    if (before) { if (b.nextElementSibling !== before) before.before(b); }
    else if (after.nextElementSibling !== b) after.after(b);
    setButton(b, hidden[id] ? tr('showItem') : tr('hideItem'), hidden[id] ? 'eye' : 'eyeOff', !!hidden[id]);
  }

  // =========================================================================
  // SEARCH ALERTS (the checking itself runs in background.js)
  // =========================================================================
  const isSearchPage = () => location.pathname.startsWith('/catalog');
  const currentKey = () => VPL.searchKey(location.href, location.origin);
  let watched = new Set();

  async function loadWatched() {
    watched = new Set((await VPL.getWatches()).map((w) => w.key));
    refreshWatchButton();
    renderMenu();
  }
  loadWatched();

  function searchName() {
    const q = new URLSearchParams(location.search).get('search_text');
    const h1 = document.querySelector('h1');
    return [q && `"${q}"`, h1 && h1.textContent.trim()].filter(Boolean).join(' · ') || 'Vinted';
  }

  async function toggleWatch() {
    const key = currentKey();
    const sk = 'w:' + key;
    if (watched.has(key)) {
      await VPL.store.remove(sk);
    } else {
      await VPL.store.set({ [sk]: { origin: location.origin, name: searchName(), enabled: true, seen: [], added: Date.now(), loc: VPLC.currentLoc ? VPLC.currentLoc() : null, rating: VPLC.currentRating ? VPLC.currentRating() : null } });
      chrome.runtime.sendMessage({ type: 'watchAdded', key: sk }).catch(() => {});
      toast(VPL.lang(locale()) === 'de'
        ? 'Du bekommst eine Benachrichtigung, sobald neue Artikel zu dieser Suche hochgeladen werden.'
        : "You'll get a notification when new items are listed for this search.");
    }
  }

  // "Notify me" next to Vinted's "Save search"
  function refreshWatchButton() {
    let b = document.getElementById('vpl-watch-btn');
    const save = isSearchPage() && document.querySelector('[data-testid="catalog-search-save-button"]');
    if (!save) { if (b) b.remove(); return; }
    if (!b) {
      b = vintedButton('vpl-watch-btn', ICONS.bell);
      b.addEventListener('click', toggleWatch);
    }
    if (save.nextElementSibling !== b) save.after(b);
    const on = watched.has(currentKey());
    setButton(b, on ? tr('notifyOn') : tr('notify'), 'bell', on);
  }

  // answer the background worker when it needs a search fetched from a real tab
  chrome.runtime.onMessage.addListener((msg, sender, send) => {
    if (msg && msg.type === 'fetchSeller') {
      getSeller(msg.uid).then((r) => send({ seller: r }), () => send({ seller: null }));
      return true;
    }
    if (!msg || msg.type !== 'fetchSearch') return;
    fetch(msg.url, { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((html) => send({ items: VPL.parseSearchItems(html) }))
      .catch((e) => send({ error: String(e.message || e) }));
    return true;
  });

  // =========================================================================
  // HEADER MENU (icon next to Vinted's bell and heart)
  // =========================================================================
  let menu = null;
  function openSettings(section) {
    chrome.runtime.sendMessage({ type: 'openSettings', section }).catch(() => {});
  }

  function buildMenuShell() {
    menu = document.createElement('div');
    menu.className = 'vpl-menu';
    menu.hidden = true;
    menu.addEventListener('click', (e) => e.stopPropagation());
    document.addEventListener('click', () => { if (menu && !menu.hidden) menu.hidden = true; });
    return menu;
  }

  function menuRow(label, sub, right, onClick) {
    const r = document.createElement('button');
    r.type = 'button';
    r.className = 'vpl-menu-row';
    const left = document.createElement('span');
    left.textContent = label;
    if (sub) {
      const s = document.createElement('div');
      s.className = 'vpl-sub';
      s.textContent = sub;
      left.appendChild(s);
    }
    r.appendChild(left);
    if (right) r.appendChild(right);
    r.addEventListener('click', onClick);
    return r;
  }
  function sw(on) {
    const s = document.createElement('span');
    s.className = 'vpl-switch' + (on ? ' vpl-on' : '');
    return s;
  }

  function renderMenu() {
    if (!menu || menu.hidden) return;
    const de = VPL.lang(locale()) === 'de';
    menu.textContent = '';
    const title = document.createElement('div');
    title.className = 'vpl-menu-title';
    title.textContent = 'Vinted Plus';
    menu.appendChild(title);
    menu.appendChild(menuRow(tr('dark'), '', sw(dark), () => VPL.store.set({ dark: !dark })));
    if (isSearchPage()) {
      const on = watched.has(currentKey());
      menu.appendChild(menuRow(tr('watchThis'), '', sw(on), toggleWatch));
    }
    const nW = watched.size;
    menu.appendChild(menuRow(tr('alerts'), de ? `${nW} ${nW === 1 ? 'Suche' : 'Suchen'}` : `${nW} search${nW === 1 ? '' : 'es'}`, null, () => openSettings('alerts')));
    const nH = Object.keys(hidden).length;
    menu.appendChild(menuRow(tr('hidden'), de ? `${nH} Artikel` : `${nH} item${nH === 1 ? '' : 's'}`, null, () => openSettings('hidden')));
    menu.appendChild(menuRow(tr('settings'), '', null, () => openSettings('settings')));
  }

  function toggleMenu(e) {
    e.preventDefault();
    e.stopPropagation();
    menu.hidden = !menu.hidden;
    renderMenu();
  }

  function ensureHeader() {
    if (!menu) buildMenuShell();
    const bell = document.querySelector('[data-testid="header-notification-button"]');
    const slot = bell && bell.closest('.u-position-relative');
    const row = slot && slot.parentElement;
    let wrap = document.getElementById('vpl-head-wrap');
    if (row) {
      if (!wrap) {
        wrap = document.createElement('div');
        wrap.id = 'vpl-head-wrap';
        wrap.className = 'u-position-relative';
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'web_ui__Button__button web_ui__Button__flat web_ui__Button__default web_ui__Button__primary web_ui__Button__truncated web_ui__Button__icon-left web_ui__Button__without-text vpl-head';
        b.title = 'Vinted Plus';
        b.setAttribute('aria-label', 'Vinted Plus');
        b.innerHTML = `<span class="web_ui__Button__content"><span class="web_ui__Button__icon"><span class="web_ui__Icon__icon web_ui__Icon__greyscale-level-2">${ICONS.sliders}</span></span></span>`;
        b.addEventListener('click', toggleMenu);
        wrap.appendChild(b);
      }
      if (wrap.parentElement !== row || row.lastElementChild !== wrap) row.appendChild(wrap);
      if (menu.parentElement !== wrap) wrap.appendChild(menu);
      const fab = document.getElementById('vpl-fab');
      if (fab) fab.remove();
    } else if (document.readyState === 'complete' && !document.getElementById('vpl-fab')) {
      // no Vinted header on this page: fall back to a round button
      const fab = document.createElement('button');
      fab.type = 'button';
      fab.id = 'vpl-fab';
      fab.className = 'vpl-fab';
      fab.title = 'Vinted Plus';
      fab.innerHTML = ICONS.sliders;
      fab.querySelector('svg').style.cssText = 'width:24px;height:24px;fill:currentColor';
      fab.addEventListener('click', toggleMenu);
      fab.appendChild(menu);
      document.body.appendChild(fab);
    }
  }

  // =========================================================================
  // FINDING LISTING CARDS
  // =========================================================================
  // nearest ancestor that is a whole listing card (not one of its own links,
  // whose testids also start with "product-item-id-")
  function findCard(a) {
    for (let el = a; el && el !== document.body; el = el.parentElement) {
      const t = el.getAttribute('data-testid') || '';
      if (t === 'grid-item' || t === 'feed-item' || /^product-item-id-\d+$/.test(t)) return el;
    }
    return null;
  }

  // shared with filters.js (same extension world): seller lookups, request queue, scan hooks
  const VPLC = (window.VPLC = { itemToUser, getSeller, enqueue, pause, harvestScripts, report, resolve, codeFor, hooks: [] });

  function scan() {
    ensureHeader();
    if (issueEl && !issueEl.isConnected) renderIssues();
    if (issueEl) issueEl.classList.toggle('vpl-above-fab', !!document.getElementById('vpl-fab'));
    refreshItemButton();
    refreshWatchButton();
    document.querySelectorAll('a[href*="/items/"]').forEach((a) => {
      const m = a.getAttribute('href').match(/\/items\/(\d+)/);
      if (!m) return;
      const card = findCard(a);
      if (!card || card.dataset.vplItem) return;
      const id = m[1];
      card.dataset.vplItem = id;
      decorateCard(card, a, id);
      const target = card.querySelector('[data-testid$="--description--content"]') || card;
      const badge = document.createElement('div');
      badge.className = 'vpl-rating vpl-muted';
      badge.textContent = '…';
      target.appendChild(badge);
      if (hidden[id]) wrapperOf(card).classList.add('vpl-hidden');
      io.observe(card);
    });
    VPLC.hooks.forEach((f) => { try { f(); } catch (e) {} });
  }

  // =========================================================================
  // SYNC + START
  // =========================================================================
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local') return;
    if (ch.dark) setDark(ch.dark.newValue);
    if (ch.hidden) { hidden = ch.hidden.newValue || {}; applyHidden(); }
    if (Object.keys(ch).some((k) => k.startsWith('w:'))) { loadWatched(); syncAlertIssues(); }
  });

  function start() {
    syncAlertIssues();
    harvestScripts();
    scan();
    let t;
    new MutationObserver(() => { clearTimeout(t); t = setTimeout(scan, 200); })
      .observe(root, { childList: true, subtree: true });
    window.addEventListener('load', scan);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
