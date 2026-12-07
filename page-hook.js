// Runs inside the page itself (MAIN world). Vinted loads more listings with
// fetch/XHR (filters, page 2, promoted closets, …); this watches those responses
// for "listing id -> seller id" pairs and hands them to the content script.
(function () {
  'use strict';

  const CATALOG_RE = /"id":(\d{6,}),"productItem":\{[\s\S]{0,3000}?"user":\{"id":(\d+)/g;
  const FEED_RE = /"id":(\d{6,}),"title":"(?:[^"\\]|\\.)*","user":\{"id":(\d+)/g;

  // JSON answers (e.g. /api/v2/promoted_closets): listings carry user_id, or sit
  // inside an object whose "user" is the seller
  function walk(node, seller, pairs, depth) {
    if (!node || typeof node !== 'object' || depth > 8) return;
    if (Array.isArray(node)) { for (const x of node) walk(x, seller, pairs, depth + 1); return; }
    const own = node.user && typeof node.user === 'object' && node.user.id ? node.user.id : null;
    if (node.id && typeof node.title === 'string') {
      const uid = node.user_id || own || seller;
      if (uid) pairs.push([String(node.id), String(uid)]);
    }
    for (const k in node) if (node[k] && typeof node[k] === 'object') walk(node[k], own || seller, pairs, depth + 1);
  }

  function harvest(text) {
    if (typeof text !== 'string' || text.indexOf('user') === -1) return;
    const pairs = [];
    const t = text.trimStart();
    if (t[0] === '{' || t[0] === '[') {
      try { walk(JSON.parse(t), null, pairs, 0); } catch (e) {}
    }
    const flat = text.replace(/\\"/g, '"');
    for (const re of [CATALOG_RE, FEED_RE]) {
      let m;
      re.lastIndex = 0;
      while ((m = re.exec(flat))) pairs.push([m[1], m[2]]);
    }
    if (pairs.length) window.postMessage({ __vpl: 'pairs', pairs }, location.origin);
  }

  const origFetch = window.fetch;
  window.fetch = function (...args) {
    const p = origFetch.apply(this, args);
    p.then((r) => r.clone().text().then(harvest).catch(() => {})).catch(() => {});
    return p;
  };

  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener('load', () => {
      try { if (this.responseType === '' || this.responseType === 'text') harvest(this.responseText); } catch (e) {}
    });
    return origSend.apply(this, args);
  };
})();
