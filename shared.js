// Shared by the content script, the background worker and the settings page.
// Must not touch the DOM at load time (the background worker has none).
/* exported VPL */
var VPL = (function () {
  'use strict';

  // ---- storage --------------------------------------------------------------
  // dark: bool · hidden: {id: {title,img,url,t}} · ratings: {userId: [stars,count,t]}
  // settings: {desktop, webhook, interval} · w:<searchKey>: one watched search each
  const store = {
    get: (keys) => chrome.storage.local.get(keys),
    set: (obj) => chrome.storage.local.set(obj),
    remove: (keys) => chrome.storage.local.remove(keys),
  };

  const DEFAULT_SETTINGS = { desktop: true, webhook: '', interval: 3 };
  async function getSettings() {
    const { settings } = await store.get('settings');
    return Object.assign({}, DEFAULT_SETTINGS, settings || {});
  }

  async function getWatches() {
    const all = await store.get(null);
    return Object.keys(all)
      .filter((k) => k.startsWith('w:'))
      .map((k) => Object.assign({ key: k.slice(2) }, all[k]));
  }

  // ---- searches -------------------------------------------------------------
  // the same search always maps to the same key: newest first, no paging/tracking params
  function searchKey(href, base) {
    const u = new URL(href, base);
    const p = new URLSearchParams();
    [...u.searchParams.entries()]
      .filter(([k]) => !['search_id', 'page', 'time', 'order', 'search_by_image_uuid'].includes(k))
      .sort(([a, av], [b, bv]) => (a + '=' + av).localeCompare(b + '=' + bv))
      .forEach(([k, v]) => p.append(k, v));
    p.set('order', 'newest_first');
    return `${u.pathname}?${p}`;
  }

  function jsonObjectAt(s, i) {
    let depth = 0, inStr = false, esc = false;
    for (let j = i; j < s.length; j++) {
      const c = s[j];
      if (inStr) {
        if (esc) esc = false;
        else if (c === '\\') esc = true;
        else if (c === '"') inStr = false;
        continue;
      }
      if (c === '"') inStr = true;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) return s.slice(i, j + 1);
    }
    return null;
  }

  // listings embedded in a search page's HTML (Next.js payload), without paid "boosted" ones
  function parseSearchItems(html) {
    let payload = '';
    const re = /self\.__next_f\.push\((\[[\s\S]*?\])\)<\/script>/g;
    let m;
    while ((m = re.exec(html))) {
      try {
        const a = JSON.parse(m[1]);
        if (typeof a[1] === 'string') payload += a[1];
      } catch (e) {}
    }
    const items = new Map();
    const MARK = '"productItem":{';
    let i = 0;
    while ((i = payload.indexOf(MARK, i)) !== -1) {
      const obj = jsonObjectAt(payload, i + MARK.length - 1);
      i += MARK.length;
      if (!obj) continue;
      try {
        const it = JSON.parse(obj);
        if (it.id && !it.isPromoted) {
          items.set(String(it.id), {
            id: String(it.id),
            title: it.title || '',
            url: it.url || `/items/${it.id}`,
            price: it.price || null,
            total: it.totalItemPrice || null,
            thumb: it.thumbnailUrl || '',
            uid: it.user && it.user.id ? String(it.user.id) : '',
          });
        }
      } catch (e) {}
    }
    return [...items.values()];
  }

  // ---- places -----------------------------------------------------------------
  // town + country -> [lat, lon] via open-meteo (free, no key); 0 = not found.
  // Cached in storage forever, shared by the page and the background worker.
  let geoCache = null;
  const geoInflight = {};
  let geoSave;
  async function geocode(city, cc) {
    if (!city || !cc) return 0;
    if (!geoCache) geoCache = (await store.get('geo')).geo || {};
    const k = `${cc}|${city}`;
    if (k in geoCache) return geoCache[k];
    if (!geoInflight[k]) {
      geoInflight[k] = (async () => {
        // "Wien 10. Bezirk" -> also try "Wien"
        const names = [city, city.replace(/[\d.,()-].*$/, '').trim()].filter((x, i, a) => x && a.indexOf(x) === i);
        for (const name of names) {
          const u = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&format=json&countryCode=${cc}`;
          const j = await (await fetch(u)).json(); // network trouble throws: nothing gets cached
          const r = j.results && j.results[0];
          if (r) { geoCache[k] = [r.latitude, r.longitude]; break; }
        }
        if (!(k in geoCache)) geoCache[k] = 0;
        clearTimeout(geoSave);
        geoSave = setTimeout(async () => {
          const cur = (await store.get('geo')).geo || {};
          store.set({ geo: Object.assign(cur, geoCache) });
        }, 1500);
        return geoCache[k];
      })().catch(() => undefined).finally(() => { delete geoInflight[k]; });
    }
    return geoInflight[k];
  }

  function km(a, b) {
    const R = 6371, rad = Math.PI / 180;
    const dLat = (b[0] - a[0]) * rad, dLon = (b[1] - a[1]) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  // seller {city, cc} vs a location filter -> {pass, dist}
  async function matchLocation(seller, loc) {
    if (!loc) return { pass: true, dist: null };
    if (loc.mode === 'radius') {
      const pt = seller ? await geocode(seller.city, seller.cc) : 0;
      if (!pt) return { pass: false, dist: null }; // unknown town can't be inside the radius
      const dist = km([loc.lat, loc.lon], pt);
      return { pass: dist <= loc.km, dist };
    }
    return { pass: !!seller && (loc.ccs || []).includes(seller.cc), dist: null };
  }

  // seller {stars, count} vs a rating filter {min, minCount}
  function matchRating(seller, r) {
    if (!r) return true;
    if (!seller) return false;
    if ((seller.count || 0) < (r.minCount || 0)) return false;
    return !r.min || ((seller.count || 0) > 0 && seller.stars >= r.min - 1e-9);
  }

  // ---- formatting -----------------------------------------------------------
  function money(p, locale) {
    if (!p) return '';
    try { return new Intl.NumberFormat(locale || 'de-AT', { style: 'currency', currency: p.currencyCode }).format(+p.amount); }
    catch (e) { return `${p.amount} ${p.currencyCode}`; }
  }

  // stars -> hue: 5 green, 4 lime, 3 yellow, 2 orange, 1 red, 0 dark red (blended in between)
  const HUE_STOPS = [[0, -5], [1, 0], [2, 28], [3, 50], [4, 90], [5, 130]];
  function starColor(stars) {
    const s = Math.max(0, Math.min(5, stars));
    let i = 0;
    while (i < HUE_STOPS.length - 2 && s > HUE_STOPS[i + 1][0]) i++;
    const [s0, h0] = HUE_STOPS[i];
    const [s1, h1] = HUE_STOPS[i + 1];
    const hue = h0 + ((s - s0) / (s1 - s0)) * (h1 - h0);
    const light = s < 1 ? 22 + s * 14 : 36;
    return `hsl(${hue.toFixed(0)}, 75%, ${light.toFixed(0)}%)`;
  }

  function ago(t, lang) {
    const m = Math.round((Date.now() - t) / 60000);
    const de = lang === 'de';
    if (m < 1) return de ? 'gerade eben' : 'just now';
    if (m < 60) return de ? `vor ${m} Min.` : `${m} min ago`;
    const h = Math.round(m / 60);
    if (h < 48) return de ? `vor ${h} Std.` : `${h} h ago`;
    const d = Math.round(h / 24);
    return de ? `vor ${d} Tagen` : `${d} days ago`;
  }

  // ---- text -----------------------------------------------------------------
  const STRINGS = {
    de: {
      hideItem: 'Artikel ausblenden', showItem: 'Wieder anzeigen', hideTitle: 'Ausblenden',
      notify: 'Benachrichtigen', notifyOn: 'Benachrichtigung aktiv',
      noReviews: 'Noch keine Bewertungen', ratingUnknown: 'Bewertung ?',
      dark: 'Dunkelmodus', alerts: 'Suchbenachrichtigungen', hidden: 'Ausgeblendete Artikel',
      settings: 'Einstellungen', watchThis: 'Diese Suche beobachten', unwatchThis: 'Diese Suche nicht mehr beobachten',
    },
    en: {
      hideItem: 'Hide this item', showItem: 'Show again', hideTitle: 'Hide',
      notify: 'Notify me', notifyOn: 'Notifications on',
      noReviews: 'No reviews yet', ratingUnknown: 'Rating ?',
      dark: 'Dark mode', alerts: 'Search alerts', hidden: 'Hidden items',
      settings: 'Settings', watchThis: 'Watch this search', unwatchThis: 'Stop watching this search',
    },
  };
  function lang(code) { return String(code || '').toLowerCase().startsWith('de') ? 'de' : 'en'; }
  function t(code, key) { return STRINGS[lang(code)][key]; }

  return { store, getSettings, getWatches, DEFAULT_SETTINGS, searchKey, parseSearchItems, geocode, km, matchLocation, matchRating, money, starColor, ago, lang, t };
})();
