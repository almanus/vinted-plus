// Location + upload-time filters for Vinted search pages.
// Adds two filter chips ("Standort", "Hochgeladen") to Vinted's own filter bar,
// built from Vinted's own UI classes, and hides listings on the page that don't match.
//
// Data sources:
//  - seller city/country: /api/v2/users/{id} (shared with the rating lookup in content.js)
//  - city coordinates: open-meteo geocoding (cached forever)
//  - upload time: exact photo timestamps from /api/v2/wardrobe/{seller}/items, and for
//    every other listing an estimate from its ID (IDs only ever go up over time)
(function () {
  'use strict';

  const C = window.VPLC;
  if (!C) return;
  const root = document.documentElement;
  const DE = () => VPL.lang(root.lang || navigator.language) === 'de';
  const isSearchPage = () => location.pathname.startsWith('/catalog');
  const S = (de, en) => (DE() ? de : en);

  const SVG = {
    chevron: '<svg fill="none" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M2.97 10.558a.75.75 0 0 0 1.06 0l4.47-4.47 4.47 4.47a.75.75 0 1 0 1.06-1.061l-5-5a.75.75 0 0 0-1.06 0l-5 5a.75.75 0 0 0 0 1.06Z"></path></svg>',
    x: '<svg fill="none" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M14.03 3.03a.75.75 0 0 0-1.06-1.06L8 6.94 3.03 1.97a.75.75 0 0 0-1.06 1.06L6.94 8l-4.97 4.97a.75.75 0 1 0 1.06 1.06L8 9.06l4.97 4.97a.75.75 0 1 0 1.06-1.06L9.06 8z" clip-rule="evenodd"></path></svg>',
  };

  const TIME_PRESETS = [
    ['1h', 1, 'Letzte Stunde', 'Last hour'],
    ['6h', 6, 'Letzte 6 Stunden', 'Last 6 hours'],
    ['24h', 24, 'Letzte 24 Stunden', 'Last 24 hours'],
    ['3d', 72, 'Letzte 3 Tage', 'Last 3 days'],
    ['7d', 168, 'Letzte 7 Tage', 'Last 7 days'],
    ['30d', 720, 'Letzte 30 Tage', 'Last 30 days'],
  ];

  // =========================================================================
  // STATE
  // filters.loc  = null | {mode:'radius', lat, lon, label, km} | {mode:'countries', ccs:[...]}
  // filters.time = null | {preset:'24h'} | {from: ms|null, to: ms|null}
  // =========================================================================
  let filters = { loc: null, time: null, rating: null };
  VPL.store.get('filters').then(({ filters: f }) => {
    filters = Object.assign({ loc: null, time: null, rating: null }, f || {});
    refresh();
  });
  function saveFilters() {
    VPL.store.set({ filters });
    refresh();
    // a watched search follows the location filter you set on it
    if (!isSearchPage()) return;
    const sk = 'w:' + VPL.searchKey(location.href, location.origin);
    VPL.store.get(sk).then((o) => {
      const w = o[sk];
      if (!w) return;
      const want = { loc: activeLoc(), rating: activeRating() };
      if (JSON.stringify([w.loc || null, w.rating || null]) !== JSON.stringify([want.loc, want.rating])) VPL.store.set({ [sk]: Object.assign(w, want) });
    });
  }
  C.currentLoc = () => activeLoc();
  C.currentRating = () => activeRating();
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area === 'local' && ch.filters) {
      filters = Object.assign({ loc: null, time: null, rating: null }, ch.filters.newValue || {});
      refresh();
    }
  });

  // a radius without a centre yet, or "countries" with none picked, filters nothing
  function activeLoc() {
    const l = filters.loc;
    if (!l) return null;
    if (l.mode === 'radius') return l.lat != null ? l : null;
    return l.ccs && l.ccs.length ? l : null;
  }

  // filters.rating = null | {min: 4.5, minCount: 10}
  function activeRating() {
    const r = filters.rating;
    return r && (r.min > 0 || r.minCount > 0) ? r : null;
  }
  const fmtStars = (n) => (DE() ? String(n).replace('.', ',') : String(n));

  function timeWindow() {
    const t = filters.time;
    if (!t) return null;
    if (t.preset) {
      const p = TIME_PRESETS.find((x) => x[0] === t.preset);
      return p ? { from: Date.now() - p[1] * 3600e3, to: Infinity } : null;
    }
    if (!t.from && !t.to) return null;
    return { from: t.from || 0, to: t.to || Infinity };
  }

  // =========================================================================
  // UPLOAD TIME: exact anchors + estimate by listing ID
  // =========================================================================
  let anchors = []; // [[id, ms]] sorted by id, cleaned of draft outliers
  let anchorsLoaded = VPL.store.get('anchors').then(({ anchors: a }) => { anchors = clean(a || []); });
  let anchorSave;

  // photos uploaded long before publishing (drafts) would bend the curve: drop
  // anchors that are much older than an anchor with a smaller ID
  function clean(list) {
    const byId = new Map();
    list.forEach(([id, t]) => byId.set(+id, +t));
    const sorted = [...byId.entries()].sort((a, b) => a[0] - b[0]);
    const out = [];
    let max = 0;
    for (const a of sorted) {
      if (a[1] >= max - 30 * 60e3) { out.push(a); max = Math.max(max, a[1]); }
    }
    return out.slice(-5000);
  }
  function addAnchors(list) {
    if (!list.length) return;
    anchors = clean(anchors.concat(list));
    clearTimeout(anchorSave);
    anchorSave = setTimeout(() => VPL.store.set({ anchors }), 1500);
  }

  // {t, exact, span}: span = how far off the estimate could be (ms)
  function estimate(id) {
    id = +id;
    const n = anchors.length;
    if (n < 2) return null;
    let lo = 0, hi = n;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (anchors[mid][0] < id) lo = mid + 1; else hi = mid; }
    if (lo < n && anchors[lo][0] === id) return { t: anchors[lo][1], exact: true, span: 0 };
    let a = anchors[lo - 1], b = anchors[lo], inside = true;
    if (!a) { a = anchors[0]; b = anchors[1]; inside = false; }
    else if (!b) { a = anchors[n - 2]; b = anchors[n - 1]; inside = false; }
    const rate = b[0] === a[0] ? 0 : (b[1] - a[1]) / (b[0] - a[0]);
    const t = Math.min(Date.now(), a[1] + (id - a[0]) * rate);
    const span = inside ? b[1] - a[1] : Math.max(30 * 60e3, Math.abs(t - (id < a[0] ? a[1] : b[1])));
    return { t, exact: false, span };
  }

  const wardrobeDone = new Set();
  function photoTime(it) {
    const p = (it.photos && it.photos[0]) || it.photo;
    const h = p && p.high_resolution;
    return h && h.timestamp ? h.timestamp * 1000 : null;
  }
  // one request gives exact times for the seller's 20 newest listings
  function fetchWardrobe(userId) {
    if (!userId || wardrobeDone.has(userId)) return Promise.resolve();
    wardrobeDone.add(userId);
    return C.enqueue(async () => {
      const r = await fetch(`/api/v2/wardrobe/${userId}/items?page=1&per_page=20&order=newest_first`, {
        credentials: 'same-origin', headers: { accept: 'application/json' },
      });
      if (!r.ok) {
        if (r.status === 429) C.pause(10000);
        wardrobeDone.delete(userId); // may be retried later
        C.report('VP-TIME', 'time', `HTTP ${r.status}`);
        throw new Error(r.status);
      }
      C.resolve('time');
      const j = await r.json();
      addAnchors((j.items || []).map((it) => [+it.id, photoTime(it)]).filter((a) => a[1]));
    });
  }

  function userOf(id) {
    let u = C.itemToUser.get(String(id));
    if (!u) { C.harvestScripts(); u = C.itemToUser.get(String(id)); }
    return u;
  }

  // spread a few exact lookups across the page so every listing can be estimated
  let sampled = '';
  async function sampleAnchors(ids) {
    const sig = ids.join(',');
    if (sampled === sig) return;
    sampled = sig;
    await anchorsLoaded;
    const sorted = ids.map(Number).sort((a, b) => a - b);
    const picks = [...new Set([0, 0.2, 0.4, 0.6, 0.8, 1].map((q) => sorted[Math.round(q * (sorted.length - 1))]))];
    const jobs = picks
      .filter((id) => { const e = estimate(id); return !e || e.span > 20 * 60e3; })
      .map((id) => fetchWardrobe(userOf(id)));
    await Promise.all(jobs);
  }

  // =========================================================================
  // LOCATION (geocoding + distance live in shared.js, also used for alerts)
  // =========================================================================
  const geocode = VPL.geocode;
  const km = VPL.km;

  const regionName = (cc) => {
    try { return new Intl.DisplayNames([DE() ? 'de' : 'en'], { type: 'region' }).of(cc) || cc; } catch (e) { return cc; }
  };

  // =========================================================================
  // JUDGING CARDS
  // =========================================================================
  function cardsOnPage() {
    return [...document.querySelectorAll('[data-vpl-item]')].filter((c) => !c.closest('.vpl-hidden'));
  }
  const wrapperOf = (card) => card.closest('[data-testid="grid-item"]') || card;
  function setCardState(card, state) {
    const w = wrapperOf(card);
    const f = state === 'out', p = state === 'pending';
    if (w.classList.contains('vpl-filtered') !== f) w.classList.toggle('vpl-filtered', f);
    if (w.classList.contains('vpl-pending') !== p) w.classList.toggle('vpl-pending', p);
  }

  // the small grey line under each listing: "Wien, AT · vor 2 Std. · 12 km"
  function setMeta(card, parts) {
    const target = card.querySelector('[data-testid$="--description--content"]') || card;
    let m = card.querySelector('.vpl-meta');
    if (!m) { m = document.createElement('div'); m.className = 'vpl-meta'; target.appendChild(m); }
    const txt = parts.filter(Boolean).join(' · ');
    if (m.textContent !== txt) m.textContent = txt;
  }

  // "Wien, AT · vor 2 Std. · 12 km" (age is re-read so it's always current)
  function writeMeta(card, seller, dist) {
    const parts = [];
    if (seller && seller.city) parts.push(`${seller.city}, ${seller.cc}`);
    else if (seller && seller.cc) parts.push(seller.cc);
    const e = estimate(card.dataset.vplItem);
    if (e) parts.push(`${!e.exact && e.span > 45 * 60e3 ? '≈ ' : ''}${VPL.ago(e.t, DE() ? 'de' : 'en')}`);
    if (dist != null) parts.push(`${Math.round(dist)} km`);
    setMeta(card, parts);
  }

  // seller location -> {pass, dist}; only called when a location filter is on
  async function checkLocation(seller, loc) {
    if (loc.mode === 'radius' && seller && seller.city) {
      const pt = await VPL.geocode(seller.city, seller.cc);
      if (pt === undefined) { C.report('VP-GEO', 'geo'); return { pass: true, dist: null }; }
      C.resolve('geo');
    }
    return VPL.matchLocation(seller, loc);
  }

  async function judge(card, win, loc, myGen, urgent) {
    const id = card.dataset.vplItem;
    const uid = userOf(id);
    let pass = true;
    writeMeta(card, null, null); // show the (estimated) age right away

    // upload time first: needs no request unless the listing sits right at the edge
    if (win) {
      let e = estimate(id);
      if (e && !e.exact) {
        const edge = Math.min(Math.abs(e.t - win.from), win.to === Infinity ? Infinity : Math.abs(e.t - win.to));
        if (edge < e.span && refineBudget > 0) {
          refineBudget--;
          await fetchWardrobe(uid); // exact times for this seller's newest listings
          e = estimate(id);
        }
      }
      pass = !e || (e.t >= win.from && e.t <= win.to);
    }

    // seller (rating + town): only fetched when a filter needs it and the card isn't out already
    const rat = activeRating();
    let seller = null, dist = null;
    if ((loc || rat) && pass) {
      setMeta(card, [S('Verkäufer wird geprüft …', 'Checking seller …')]);
      seller = uid ? await C.getSeller(uid, urgent) : null;
      if (seller) {
        if (rat) pass = VPL.matchRating(seller, rat);
        if (pass && loc) {
          const r = await checkLocation(seller, loc);
          pass = r.pass;
          dist = r.dist;
        }
      } // lookup failed (see the problem panel): keep the card rather than hide it wrongly
    }

    if (myGen !== gen) return null;
    setCardState(card, pass ? 'in' : 'out');
    writeMeta(card, seller, dist);
    if (!seller && pass) metaIO.observe(card); // fill in the seller's town once it's on screen
    return pass;
  }


  let gen = 0;
  let refineBudget = 0;
  let lastSig = '';
  // Vinted re-renders cards (same IDs, new elements), so remember elements too
  const seenEls = new WeakSet();

  function updateStatus(cards) {
    if (!timeWindow() && !activeLoc() && !activeRating()) return setStatus('');
    if (cards.some((c) => wrapperOf(c).classList.contains('vpl-pending'))) return;
    const shown = cards.filter((c) => !wrapperOf(c).classList.contains('vpl-filtered')).length;
    setStatus(S(`${shown} von ${cards.length} Artikeln auf dieser Seite passen`, `${shown} of ${cards.length} items on this page match`));
  }

  // cards on screen first, then the ones below, then the ones above
  function byScreen(list) {
    const h = innerHeight;
    const rank = (top) => (top > -400 && top < h ? 0 : top >= h ? 1 : 2);
    return list
      .map((c) => [c, c.getBoundingClientRect().top])
      .sort((a, b) => rank(a[1]) - rank(b[1]) || (rank(a[1]) === 2 ? b[1] - a[1] : a[1] - b[1]))
      .map((x) => x[0]);
  }

  async function refresh(force) {
    renderChips();
    if (!isSearchPage()) return;
    const cards = cardsOnPage();
    const newEls = cards.filter((c) => !seenEls.has(c));
    cards.forEach((c) => seenEls.add(c));
    const sig = JSON.stringify(filters) + '|' + cards.map((c) => c.dataset.vplItem).join(',');
    const changed = force || sig !== lastSig;
    if (!changed && !newEls.length) return;
    lastSig = sig;
    const list = changed ? cards : newEls;
    const myGen = changed ? ++gen : gen;
    if (changed) refineBudget = 15;
    const win = timeWindow();
    const loc = activeLoc();
    const rat = activeRating();
    const ids = cards.map((c) => c.dataset.vplItem);

    // more exact upload times arrive in the background; re-check once they do
    const known = anchors.length;
    sampleAnchors(ids).then(() => { if (anchors.length !== known && timeWindow() && myGen === gen) refresh(true); });

    if (!win && !loc && !rat) {
      // nothing to filter: just fill in location/age as cards scroll into view
      list.forEach((c) => { setCardState(c, 'in'); metaIO.observe(c); });
      setStatus('');
      return;
    }

    // cards stay visible while they're being checked; non-matching ones drop out as results come in
    let done = 0;
    const progress = () => {
      if (myGen !== gen) return;
      if ((loc || rat) && done < list.length) setStatus(S(`Verkäufer werden geprüft … ${done}/${list.length}`, `Checking sellers … ${done}/${list.length}`));
      else updateStatus(cardsOnPage());
    };
    progress();
    await Promise.all(byScreen(list).map((c, i) =>
      judge(c, win, loc, myGen, i < 24)
        .catch(() => setCardState(c, 'in'))
        .finally(() => { done++; progress(); })));
    if (myGen !== gen) return;
    updateStatus(cardsOnPage());
  }


  const metaIO = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const card = e.target;
      metaIO.unobserve(card);
      const uid = userOf(card.dataset.vplItem);
      if (!uid) continue;
      anchorsLoaded.then(() => C.getSeller(uid, true)).then(async (seller) => {
        const loc = activeLoc();
        const dist = loc && loc.mode === 'radius' && seller ? (await checkLocation(seller, loc)).dist : null;
        writeMeta(card, seller, dist);
      }).catch(() => {});
    }
  }, { rootMargin: '400px' });

  // keep up with new cards (filters, pagination, infinite loading)
  let hookTimer;
  C.hooks.push((force) => { clearTimeout(hookTimer); hookTimer = setTimeout(() => refresh(force === true), 300); });
  // presets like "last hour" move with the clock
  setInterval(() => { if (filters.time && filters.time.preset) refresh(true); }, 60e3);

  // =========================================================================
  // UI: chips + dropdowns, built from Vinted's own classes
  // =========================================================================
  let openPanel = null; // 'time' | 'loc' | null

  function chipLabel(kind) {
    if (kind === 'rating') {
      const r = activeRating();
      if (!r) return S('Bewertung', 'Rating');
      const parts = [];
      if (r.min > 0) parts.push(`★ ${fmtStars(r.min)}+`);
      if (r.minCount > 0) parts.push(`${r.minCount}+ ${S('Bewertungen', 'reviews')}`);
      return parts.join(' · ');
    }
    if (kind === 'time') {
      const t = filters.time;
      if (!t) return S('Hochgeladen', 'Uploaded');
      if (t.preset) { const p = TIME_PRESETS.find((x) => x[0] === t.preset); return p ? p[DE() ? 2 : 3] : S('Hochgeladen', 'Uploaded'); }
      const f = (ms) => new Date(ms).toLocaleString(DE() ? 'de-AT' : 'en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      return `${t.from ? f(t.from) : '…'} – ${t.to ? f(t.to) : S('jetzt', 'now')}`;
    }
    const l = activeLoc();
    if (!l) return S('Standort', 'Location');
    if (l.mode === 'radius') return `${l.km} km ${S('um', 'around')} ${l.label || S('Punkt', 'point')}`;
    return l.ccs.length <= 2 ? l.ccs.map(regionName).join(', ') : `${l.ccs.length} ${S('Länder', 'countries')}`;
  }

  function makeChip(kind) {
    const wrap = document.createElement('div');
    wrap.className = 'u-ui-margin-right-regular u-ui-margin-bottom-regular vpl-chip-wrap';
    wrap.dataset.vplChip = kind;
    wrap.innerHTML =
      '<div><div class="u-position-relative">' +
      '<button type="button" class="web_ui__Chip__chip web_ui__Chip__outlined web_ui__Chip__round vpl-chip">' +
      '<div class="web_ui__Chip__text"><span class="web_ui__Text__text web_ui__Text__subtitle web_ui__Text__left web_ui__Text__amplified web_ui__Text__truncated vpl-chip-label"></span></div>' +
      `<div class="web_ui__Chip__suffix"><span class="u-flexbox u-align-items-center"><span class="web_ui__Icon__icon vpl-chevron">${SVG.chevron}</span></span></div>` +
      '</button></div></div>';
    const btn = wrap.querySelector('button');
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openPanel = openPanel === kind ? null : kind;
      renderChips(true);
    });
    return wrap;
  }

  function setStatus(text) {
    let s = document.getElementById('vpl-filter-status');
    const bar = document.querySelector('.vpl-chip-wrap') && document.querySelector('.vpl-chip-wrap').parentElement;
    if (!text) { if (s) s.remove(); return; }
    if (!bar) return;
    if (!s) { s = document.createElement('div'); s.id = 'vpl-filter-status'; s.className = 'vpl-filter-status'; }
    if (s.parentElement !== bar) bar.appendChild(s);
    if (s.textContent !== text) s.textContent = text;
  }

  function renderChips(rebuildPanels) {
    if (!isSearchPage()) return;
    const sort = document.querySelector('[data-testid="catalog--sort-filter--trigger"]');
    const anchor = sort && sort.closest('.u-ui-margin-right-regular');
    if (!anchor) return;
    const ORDER = ['loc', 'time', 'rating'];
    for (const kind of ORDER) {
      let wrap = document.querySelector(`.vpl-chip-wrap[data-vpl-chip="${kind}"]`);
      if (!wrap) wrap = makeChip(kind);
      // keep ours right after Vinted's "Sort by" chip, location first
      const prev = ORDER[ORDER.indexOf(kind) - 1];
      const after = (prev && document.querySelector(`.vpl-chip-wrap[data-vpl-chip="${prev}"]`)) || anchor;
      if (after.nextElementSibling !== wrap) after.after(wrap);
      const btn = wrap.querySelector('button');
      const on = !!(kind === 'time' ? timeWindow() : kind === 'rating' ? activeRating() : activeLoc()) || openPanel === kind;
      if (btn.classList.contains('web_ui__Chip__activated') !== on) btn.classList.toggle('web_ui__Chip__activated', on);
      const label = wrap.querySelector('.vpl-chip-label');
      const text = chipLabel(kind);
      if (label.textContent !== text) label.textContent = text;
      const chev = wrap.querySelector('.vpl-chevron');
      const up = openPanel === kind;
      if (chev.classList.contains('vpl-up') !== up) chev.classList.toggle('vpl-up', up);
      const holder = wrap.querySelector('.u-position-relative');
      let panel = holder.querySelector('.vpl-dd');
      if (openPanel !== kind) { if (panel) { if (kind === 'loc') destroyMap(); panel.remove(); } continue; }
      if (!panel || rebuildPanels) {
        if (panel) { if (kind === 'loc') destroyMap(); panel.remove(); }
        panel = kind === 'time' ? buildTimePanel() : kind === 'rating' ? buildRatingPanel() : buildLocPanel();
        holder.appendChild(panel);
        if (kind === 'loc') initMap(panel);
      }
    }
  }

  document.addEventListener('click', (e) => {
    if (!openPanel) return;
    if (e.target.closest && e.target.closest('.vpl-chip-wrap')) return;
    openPanel = null;
    renderChips(true);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && openPanel) { openPanel = null; renderChips(true); }
  });

  // a Vinted dropdown card with a list of radio cells
  function dropdown(width) {
    const dd = document.createElement('div');
    dd.className = 'u-fill-width u-zindex-large vpl-dd';
    dd.style.setProperty('width', `${width}px`, 'important'); // Vinted's u-fill-width would squeeze it to the chip's width
    dd.addEventListener('click', (e) => e.stopPropagation());
    const card = document.createElement('div');
    card.className = 'web_ui__Card__card web_ui__Card__elevated web_ui__Card__overflowAuto';
    dd.appendChild(card);
    return { dd, card };
  }
  function radioCell(label, checked, onPick) {
    const li = document.createElement('li');
    li.className = 'vpl-li';
    li.innerHTML =
      '<div class="web_ui__Cell__cell web_ui__Cell__default web_ui__Cell__navigating" role="button" tabindex="0">' +
      '<div class="web_ui__Cell__content"><div class="web_ui__Cell__body"><span class="web_ui__Text__text web_ui__Text__title web_ui__Text__left vpl-cell-label"></span></div></div>' +
      '<div class="web_ui__Cell__suffix"><div class="web_ui__Cell__cell web_ui__Cell__tight"><div class="web_ui__Cell__content"><div class="web_ui__Cell__body">' +
      '<div class="u-no-pointer-events"><label class="web_ui__Radio__radio"><input type="radio" tabindex="-1"><span class="web_ui__Radio__button"></span><span class="web_ui__Radio__label"></span></label></div>' +
      '</div></div></div></div></div>';
    li.querySelector('.vpl-cell-label').textContent = label;
    li.querySelector('input').checked = checked;
    const cell = li.firstChild;
    cell.addEventListener('click', onPick);
    cell.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(); } });
    return li;
  }
  function vButton(text, primary, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `web_ui__Button__button ${primary ? 'web_ui__Button__filled web_ui__Button__primary' : 'web_ui__Button__outlined web_ui__Button__muted'} web_ui__Button__small web_ui__Button__truncated vpl-dd-btn`;
    b.innerHTML = '<span class="web_ui__Button__content"><span class="web_ui__Button__label"></span></span>';
    b.querySelector('.web_ui__Button__label').textContent = text;
    b.addEventListener('click', onClick);
    return b;
  }

  // ---- time -----------------------------------------------------------------
  const toLocalInput = (ms) => {
    if (!ms) return '';
    const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60e3);
    return d.toISOString().slice(0, 16);
  };
  function buildTimePanel() {
    const { dd, card } = dropdown(280);
    const list = document.createElement('ul');
    list.className = 'vpl-ul u-ui-padding-vertical-x-small';
    const t = filters.time;
    const custom = !!(t && !t.preset);
    const pick = (val) => { filters.time = val; openPanel = val && !val.preset ? 'time' : null; saveFilters(); renderChips(true); };
    list.appendChild(radioCell(S('Jederzeit', 'Any time'), !t, () => pick(null)));
    TIME_PRESETS.forEach(([key, , de, en]) => list.appendChild(radioCell(DE() ? de : en, !!(t && t.preset === key), () => pick({ preset: key }))));
    list.appendChild(radioCell(S('Zeitraum wählen …', 'Custom range …'), custom, () => pick({ from: Date.now() - 24 * 3600e3, to: null })));
    card.appendChild(list);
    if (custom) {
      const box = document.createElement('div');
      box.className = 'vpl-range';
      const mk = (lbl, val, key) => {
        const l = document.createElement('label');
        l.className = 'vpl-field';
        const s = document.createElement('span');
        s.textContent = lbl;
        const i = document.createElement('input');
        i.type = 'datetime-local';
        i.className = 'vpl-input';
        i.value = toLocalInput(val);
        i.addEventListener('change', () => {
          filters.time = Object.assign({}, filters.time, { [key]: i.value ? new Date(i.value).getTime() : null });
          saveFilters();
        });
        l.append(s, i);
        return l;
      };
      box.append(mk(S('Von', 'From'), t.from, 'from'), mk(S('Bis (leer = jetzt)', 'To (empty = now)'), t.to, 'to'));
      card.appendChild(box);
    }
    const note = document.createElement('div');
    note.className = 'vpl-note';
    note.textContent = S('Filtert die Artikel auf dieser Seite. Tipp: „Neues zuerst“ sortieren.', 'Filters the items on this page. Tip: sort by "Newest first".');
    card.appendChild(note);
    return dd;
  }

  // ---- rating -------------------------------------------------------------------
  const STAR_OPTIONS = [0, 4.8, 4.5, 4, 3.5];
  const COUNT_OPTIONS = [0, 1, 10, 50, 200];
  function buildRatingPanel() {
    const { dd, card } = dropdown(300);
    const cur = filters.rating || { min: 0, minCount: 0 };
    const set = (patch) => {
      const next = Object.assign({ min: 0, minCount: 0 }, cur, patch);
      filters.rating = next.min > 0 || next.minCount > 0 ? next : null;
      openPanel = 'rating';
      saveFilters();
      renderChips(true);
    };
    const section = (text) => {
      const h = document.createElement('div');
      h.className = 'vpl-dd-section';
      h.textContent = text;
      return h;
    };
    card.appendChild(section(S('Mindestbewertung des Verkäufers', 'Minimum seller rating')));
    const stars = document.createElement('ul');
    stars.className = 'vpl-ul';
    STAR_OPTIONS.forEach((v) => stars.appendChild(radioCell(v ? `★ ${fmtStars(v)} ${S('oder besser', 'or better')}` : S('Alle', 'Any'), (cur.min || 0) === v, () => set({ min: v }))));
    card.appendChild(stars);
    card.appendChild(section(S('Mindestanzahl Bewertungen', 'Minimum number of reviews')));
    const counts = document.createElement('ul');
    counts.className = 'vpl-ul';
    COUNT_OPTIONS.forEach((v) => counts.appendChild(radioCell(v ? `${v}+` : S('Egal', 'Any'), (cur.minCount || 0) === v, () => set({ minCount: v }))));
    card.appendChild(counts);
    const note = document.createElement('div');
    note.className = 'vpl-note';
    note.textContent = S('Verkäufer ohne Bewertungen fallen raus, sobald ein Minimum gewählt ist.', 'Sellers without reviews drop out once a minimum is set.');
    card.appendChild(note);
    return dd;
  }

  // ---- location ----------------------------------------------------------------
  let map = null, countriesLayer = null, centerLayer = null;
  let countriesData = null;

  function buildLocPanel() {
    const { dd, card } = dropdown(560);
    const l = filters.loc;
    const mode = l ? l.mode : 'any';
    const list = document.createElement('ul');
    list.className = 'vpl-ul vpl-ul-row u-ui-padding-vertical-x-small';
    const setMode = (m) => {
      if (m === 'any') filters.loc = null;
      else if (m === 'radius') filters.loc = l && l.mode === 'radius' ? l : { mode: 'radius', lat: null, lon: null, label: '', km: 50 };
      else filters.loc = l && l.mode === 'countries' ? l : { mode: 'countries', ccs: [] };
      openPanel = 'loc';
      saveFilters();
      renderChips(true);
    };
    list.appendChild(radioCell(S('Überall', 'Anywhere'), mode === 'any', () => setMode('any')));
    list.appendChild(radioCell(S('Umkreis', 'Radius'), mode === 'radius', () => setMode('radius')));
    list.appendChild(radioCell(S('Länder', 'Countries'), mode === 'countries', () => setMode('countries')));
    card.appendChild(list);

    const body = document.createElement('div');
    body.className = 'vpl-loc-body';
    if (mode === 'radius') {
      const search = document.createElement('input');
      search.type = 'search';
      search.className = 'vpl-input';
      search.placeholder = S('Ort suchen, z. B. Wien', 'Search a place, e.g. Vienna');
      search.addEventListener('keydown', async (e) => {
        if (e.key !== 'Enter' || !search.value.trim()) return;
        e.preventDefault();
        try {
          const u = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(search.value.trim())}&count=1&language=${DE() ? 'de' : 'en'}&format=json`;
          const r = (await (await fetch(u)).json()).results;
          if (r && r[0]) setCenter(r[0].latitude, r[0].longitude, r[0].name);
          else search.setCustomValidity(S('Ort nicht gefunden', 'Place not found')), search.reportValidity();
        } catch (err) {}
      });
      search.addEventListener('input', () => search.setCustomValidity(''));
      body.appendChild(search);
    }
    if (mode !== 'any') {
      const mapEl = document.createElement('div');
      mapEl.className = 'vpl-map';
      body.appendChild(mapEl);
      const hint = document.createElement('div');
      hint.className = 'vpl-note';
      hint.textContent = mode === 'radius'
        ? S('Klicke auf die Karte, um den Mittelpunkt zu setzen.', 'Click the map to set the centre.')
        : S('Klicke auf Länder, um sie auszuwählen oder abzuwählen.', 'Click countries to select or deselect them.');
      body.appendChild(hint);
    }
    if (mode === 'radius') {
      const row = document.createElement('div');
      row.className = 'vpl-radius';
      const range = document.createElement('input');
      range.type = 'range';
      range.min = '5'; range.max = '1000'; range.step = '5';
      range.value = String(filters.loc.km);
      const out = document.createElement('span');
      out.className = 'vpl-radius-val';
      out.textContent = `${filters.loc.km} km`;
      range.addEventListener('input', () => {
        out.textContent = `${range.value} km`;
        filters.loc.km = +range.value;
        drawCenter();
      });
      range.addEventListener('change', () => { drawCenter(true); saveFilters(); });
      row.append(range, out);
      body.appendChild(row);
    }
    if (mode === 'countries') {
      const chips = document.createElement('div');
      chips.className = 'vpl-cc-chips';
      filters.loc.ccs.forEach((cc) => {
        const c = document.createElement('button');
        c.type = 'button';
        c.className = 'web_ui__Chip__chip web_ui__Chip__filled web_ui__Chip__round vpl-cc-chip';
        c.innerHTML = `<div class="web_ui__Chip__text"><span class="web_ui__Text__text web_ui__Text__subtitle web_ui__Text__left web_ui__Text__amplified"></span></div><div class="web_ui__Chip__suffix"><span class="web_ui__Icon__icon">${SVG.x}</span></div>`;
        c.querySelector('.web_ui__Text__text').textContent = regionName(cc);
        c.addEventListener('click', () => toggleCountry(cc));
        chips.appendChild(c);
      });
      body.appendChild(chips);
    }
    card.appendChild(body);

    const foot = document.createElement('div');
    foot.className = 'vpl-dd-foot';
    foot.append(
      vButton(S('Zurücksetzen', 'Reset'), false, () => { filters.loc = null; openPanel = 'loc'; saveFilters(); renderChips(true); }),
      vButton(S('Fertig', 'Done'), true, () => { openPanel = null; renderChips(true); }),
    );
    card.appendChild(foot);
    return dd;
  }

  function destroyMap() {
    if (map) { map.remove(); map = null; countriesLayer = null; centerLayer = null; }
  }

  async function initMap(panel) {
    const el = panel.querySelector('.vpl-map');
    if (!el || typeof L === 'undefined') return;
    destroyMap();
    map = L.map(el, { zoomControl: true, attributionControl: true, worldCopyJump: true }).setView([50, 10], 4);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 12, subdomains: 'abc', attribution: '© OpenStreetMap',
    }).addTo(map);
    const l = filters.loc;
    if (l.mode === 'radius') {
      map.on('click', (e) => setCenter(e.latlng.lat, e.latlng.lng, null));
      drawCenter(true);
    } else {
      if (!countriesData) {
        try { countriesData = await (await fetch(chrome.runtime.getURL('countries.json'))).json(); } catch (e) { return; }
      }
      if (!map) return;
      const style = (f) => {
        const on = filters.loc && filters.loc.ccs && filters.loc.ccs.includes(f.properties.cc);
        return { color: '#007782', weight: on ? 1.5 : 0.8, opacity: on ? 0.9 : 0.35, fillColor: '#007782', fillOpacity: on ? 0.35 : 0.04 };
      };
      countriesLayer = L.geoJSON(countriesData, {
        style,
        onEachFeature: (f, layer) => {
          layer.bindTooltip(regionName(f.properties.cc), { sticky: true, direction: 'top', className: 'vpl-tip' });
          layer.on('click', () => toggleCountry(f.properties.cc));
          layer.on('mouseover', () => layer.setStyle({ fillOpacity: 0.2 }));
          layer.on('mouseout', () => countriesLayer && countriesLayer.resetStyle(layer));
        },
      }).addTo(map);
      countriesLayer._vplStyle = style;
    }
    setTimeout(() => map && map.invalidateSize(), 50);
  }

  function toggleCountry(cc) {
    const l = filters.loc;
    if (!l || l.mode !== 'countries') return;
    l.ccs = l.ccs.includes(cc) ? l.ccs.filter((x) => x !== cc) : l.ccs.concat(cc);
    saveFilters();
    // redraw the chip list, keep the map as it is
    const panel = document.querySelector('.vpl-chip-wrap[data-vpl-chip="loc"] .vpl-dd');
    if (countriesLayer) countriesLayer.setStyle(countriesLayer._vplStyle);
    if (panel) {
      const fresh = buildLocPanel();
      const oldChips = panel.querySelector('.vpl-cc-chips');
      const newChips = fresh.querySelector('.vpl-cc-chips');
      if (oldChips && newChips) oldChips.replaceWith(newChips);
    }
  }

  async function setCenter(lat, lon, label) {
    const l = filters.loc;
    if (!l || l.mode !== 'radius') return;
    l.lat = lat; l.lon = lon; l.label = label || S('Punkt auf der Karte', 'map point');
    drawCenter(true);
    saveFilters();
    if (!label) {
      try {
        const u = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=10&accept-language=${DE() ? 'de' : 'en'}`;
        const a = (await (await fetch(u)).json()).address || {};
        const name = a.city || a.town || a.village || a.municipality || a.county || a.state;
        if (name && filters.loc === l) { l.label = name; saveFilters(); }
      } catch (e) {}
    }
  }

  function drawCenter(fit) {
    if (!map) return;
    const l = filters.loc;
    if (centerLayer) { centerLayer.remove(); centerLayer = null; }
    if (!l || l.mode !== 'radius' || l.lat == null) return;
    centerLayer = L.layerGroup([
      L.circle([l.lat, l.lon], { radius: l.km * 1000, color: '#007782', weight: 1.5, fillColor: '#007782', fillOpacity: 0.12 }),
      L.circleMarker([l.lat, l.lon], { radius: 6, color: '#fff', weight: 2, fillColor: '#007782', fillOpacity: 1 }),
    ]).addTo(map);
    if (fit) map.fitBounds(centerLayer.getLayers()[0].getBounds(), { padding: [20, 20], maxZoom: 10 });
  }

  // the remove ("x") chips Vinted shows for applied filters don't know ours,
  // so the chip label + "Reset" in the dropdown are how you clear them
})();
