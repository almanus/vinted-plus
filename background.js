// Background worker: checks watched searches on a timer and sends alerts
// (Chrome notification and/or Discord webhook), even with no Vinted tab open.
importScripts('shared.js', 'plus-bg.js');

const ALARM = 'vpl-check';
const MAX_SEEN = 600;
const MAX_LOG = 40;
const de = () => VPL.lang(navigator.language) === 'de';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function setup() {
  chrome.alarms.create(ALARM, { periodInMinutes: 1 });
  chrome.action.setBadgeBackgroundColor({ color: '#007782' });
  VPL.store.get('unread').then(({ unread }) => showBadge(unread));
}
chrome.runtime.onInstalled.addListener(setup);
chrome.runtime.onStartup.addListener(setup);
chrome.alarms.onAlarm.addListener((a) => { if (a.name === ALARM) runChecks(false); });

// ---- checking ---------------------------------------------------------------
let running = null;
function runChecks(force) {
  if (!running) running = doChecks(force).finally(() => { running = null; });
  return running;
}

async function doChecks(force) {
  const settings = await VPL.getSettings();
  for (const w of await VPL.getWatches()) {
    if (!w.enabled) continue;
    if (!force && Date.now() - (w.lastCheck || 0) < settings.interval * 60000) continue;
    await checkOne(w.key, settings);
    await sleep(2000); // go easy on Vinted
  }
}

// 1) fetch directly from the background (uses your Vinted login cookies);
// 2) if Vinted blocks that, let an open Vinted tab of the same country fetch it
async function fetchItems(origin, path) {
  const url = origin + path;
  try {
    const r = await fetch(url, { credentials: 'include' });
    if (r.ok) {
      const items = VPL.parseSearchItems(await r.text());
      if (items.length) return { items, via: 'background' };
    }
  } catch (e) {}
  const tabs = await chrome.tabs.query({ url: `${origin}/*` });
  let lastErr = '';
  for (const tab of tabs) {
    try {
      const res = await chrome.tabs.sendMessage(tab.id, { type: 'fetchSearch', url });
      if (res && res.items && res.items.length) return { items: res.items, via: 'tab' };
      if (res && res.error) lastErr = res.error;
    } catch (e) {}
  }
  if (!tabs.length) {
    throw new Error(de()
      ? 'Vinted blockiert die Abfrage im Hintergrund – öffne einen Vinted-Tab'
      : 'Vinted blocked the background check – open a Vinted tab');
  }
  throw new Error(lastErr || (de() ? 'Keine Artikel gefunden' : 'No listings found'));
}

// seller town/country for the location filter: the page's 30-day cache first,
// then Vinted's API, then (if Vinted blocks the worker) an open Vinted tab
const LOCATION_TTL = 30 * 24 * 3600e3;
async function sellerOf(origin, uid) {
  if (!uid) return null;
  const { ratings = {} } = await VPL.store.get('ratings');
  const c = ratings[uid];
  if (c && c.length >= 5 && Date.now() - c[2] < LOCATION_TTL) return { stars: c[0], count: c[1], city: c[3], cc: c[4] };
  try {
    const r = await fetch(`${origin}/api/v2/users/${uid}`, { credentials: 'include', headers: { accept: 'application/json' } });
    if (r.ok) {
      const u = (await r.json()).user;
      if (u) {
        return {
          stars: (u.feedback_reputation || 0) * 5, count: u.feedback_count || 0,
          city: u.city || '', cc: (u.country_iso_code || u.country_code || '').toUpperCase(),
        };
      }
    }
  } catch (e) {}
  for (const tab of await chrome.tabs.query({ url: `${origin}/*` })) {
    try {
      const res = await chrome.tabs.sendMessage(tab.id, { type: 'fetchSeller', uid });
      if (res && res.seller) return res.seller;
    } catch (e) {}
  }
  return null;
}

// keep only new listings whose seller passes the watched search's location/rating filter
async function bySeller(items, w) {
  if (!w.loc && !w.rating) return items;
  const out = [];
  for (const it of items) {
    const seller = await sellerOf(w.origin, it.uid);
    if (seller && VPL.matchRating(seller, w.rating)) {
      const m = await VPL.matchLocation(seller, w.loc);
      if (m.pass) {
        out.push(Object.assign({}, it, {
          where: [seller.city, seller.cc].filter(Boolean).join(', '),
          dist: m.dist,
          stars: seller.count ? seller.stars : null,
          reviews: seller.count,
        }));
      }
    }
    await sleep(300); // one request per seller: go easy on Vinted
  }
  return out;
}

async function patch(sk, obj) {
  const cur = (await VPL.store.get(sk))[sk];
  if (cur) await VPL.store.set({ [sk]: Object.assign(cur, obj) });
}

async function checkOne(key, settings) {
  settings = settings || (await VPL.getSettings());
  const sk = 'w:' + key;
  const start = (await VPL.store.get(sk))[sk];
  if (!start) return;
  let result;
  try {
    result = await fetchItems(start.origin, key);
  } catch (e) {
    await patch(sk, { error: String(e.message || e), lastCheck: Date.now() });
    return;
  }
  const w = (await VPL.store.get(sk))[sk];
  if (!w) return; // removed while we were fetching
  const { hidden = {} } = await VPL.store.get('hidden');
  const seen = new Set(w.seen || []);
  // the first check of a new search only records what's already listed
  const fresh = seen.size ? result.items.filter((it) => !seen.has(it.id) && !hidden[it.id]) : [];
  await patch(sk, Object.assign(
    {
      seen: [...new Set([...result.items.map((it) => it.id), ...(w.seen || [])])].slice(0, MAX_SEEN),
      lastCheck: Date.now(),
      error: '',
      via: result.via,
    },
    fresh.length ? { lastNew: Date.now() } : {},
  ));
  if (!fresh.length) return;
  const matching = await bySeller(fresh, w);
  if (!matching.length) return;

  await logAlerts(matching, w);
  if (settings.desktop) for (const it of matching.slice(0, 5)) await desktop(it, w).catch(() => {});
  if (settings.webhook) await discord(settings.webhook, matching, w).catch((e) => patch(sk, { error: `Discord: ${e.message}` }));
}

// ---- alert history + toolbar badge --------------------------------------------
async function logAlerts(items, w) {
  const { log = [], unread = 0 } = await VPL.store.get(['log', 'unread']);
  const add = items.map((it) => ({
    id: it.id, title: it.title, price: it.price, total: it.total, thumb: it.thumb, where: whereLine(it),
    url: new URL(it.url, w.origin).href, search: w.name, t: Date.now(),
  }));
  await VPL.store.set({ log: add.concat(log).slice(0, MAX_LOG), unread: unread + items.length });
}
function showBadge(n) {
  chrome.action.setBadgeText({ text: n ? (n > 99 ? '99+' : String(n)) : '' });
}
chrome.storage.onChanged.addListener((ch, area) => {
  if (area === 'local' && ch.unread) showBadge(ch.unread.newValue);
});

// ---- sending -------------------------------------------------------------------
function priceLine(it) {
  const loc = navigator.language || 'de-AT';
  const p = VPL.money(it.price, loc);
  const t = VPL.money(it.total, loc);
  return t && t !== p ? `${p} (${t} ${de() ? 'inkl.' : 'incl.'})` : p;
}
function whereLine(it) {
  const stars = it.stars != null ? `★ ${it.stars.toFixed(1).replace('.', de() ? ',' : '.')} (${it.reviews})` : '';
  return [stars, it.where, it.dist != null ? `${Math.round(it.dist)} km` : ''].filter(Boolean).join(' · ');
}

async function toDataUrl(src) {
  const r = await fetch(src);
  if (!r.ok) throw new Error(r.status);
  const type = r.headers.get('content-type') || 'image/jpeg';
  const buf = new Uint8Array(await r.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return `data:${type};base64,${btoa(s)}`;
}

async function desktop(it, w) {
  const id = `vpl-${it.id}-${Date.now()}`;
  let iconUrl = 'icons/128.png';
  if (it.thumb) { try { iconUrl = await toDataUrl(it.thumb); } catch (e) {} }
  await chrome.notifications.create(id, {
    type: 'basic',
    iconUrl,
    title: it.title || 'Vinted',
    message: `${priceLine(it)}\n${[whereLine(it), w.name].filter(Boolean).join(' · ')}`,
    contextMessage: 'Vinted Plus',
    priority: 1,
  });
  await chrome.storage.session.set({ [id]: new URL(it.url, w.origin).href });
}
chrome.notifications.onClicked.addListener(async (id) => {
  const url = (await chrome.storage.session.get(id))[id];
  if (url) chrome.tabs.create({ url });
  chrome.notifications.clear(id);
});

async function discord(webhook, items, w) {
  for (let i = 0; i < items.length; i += 10) { // Discord allows 10 embeds per message
    const embeds = items.slice(i, i + 10).map((it) => ({
      title: (it.title || 'Vinted').slice(0, 250),
      url: new URL(it.url, w.origin).href,
      description: `**${priceLine(it)}**\n${[whereLine(it), w.name].filter(Boolean).join(' · ')}`,
      thumbnail: it.thumb ? { url: it.thumb } : undefined,
      color: 0x007782,
    }));
    const r = await fetch(webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Vinted Plus', embeds }),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
  }
}

async function sendTest() {
  const s = await VPL.getSettings();
  const it = {
    id: 'test', title: de() ? 'Test von Vinted Plus' : 'Test from Vinted Plus', url: '/', thumb: '',
    price: { amount: '10.00', currencyCode: 'EUR' }, total: { amount: '11.20', currencyCode: 'EUR' },
  };
  const w = { origin: 'https://www.vinted.at', name: de() ? 'Testbenachrichtigung' : 'Test alert' };
  const out = {};
  if (s.desktop) {
    try { await desktop(it, w); out.desktop = 'ok'; } catch (e) { out.desktop = String(e.message || e); }
  }
  if (s.webhook) {
    try { await discord(s.webhook, [it], w); out.discord = 'ok'; } catch (e) { out.discord = String(e.message || e); }
  }
  return out;
}

// ---- messages from the page and the settings page -------------------------------
chrome.runtime.onMessage.addListener((msg, sender, send) => {
  if (!msg) return;
  if (msg.type === 'openSettings') {
    chrome.tabs.create({ url: `${chrome.runtime.getURL('popup.html')}#${msg.section || 'alerts'}` });
  } else if (msg.type === 'watchAdded') {
    checkOne(msg.key.replace(/^w:/, ''));
  } else if (msg.type === 'checkNow') {
    runChecks(true).then(() => send({ ok: true }));
    return true;
  } else if (msg.type === 'test') {
    sendTest().then(send);
    return true;
  }
});
