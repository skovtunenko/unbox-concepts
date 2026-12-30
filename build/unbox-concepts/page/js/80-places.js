/* ubc: a place in the page: the target of a link, of the address, of Back and of Forward. What folds it opens, and the focus goes to it, so Tab continues from there. */
const byHash = (hash) => { try { return document.getElementById(decodeURIComponent(hash.slice(1))); } catch { return null; } };
function reveal(t) {
  if (!t?.closest('doc-claim:not(.open), details:not([open])')) return false;
  for (let n = t; n; n = n.parentElement) if (n.tagName === 'DETAILS') n.open = true;
  t.closest('doc-plan')?._reveal?.(t); return true;
}
function land(t) {
  spotlight(t); if ($('.nw-spot')) { t.scrollIntoView({ block: 'center', inline: 'center' }); ['pointerdown', 'keydown'].forEach((k) => document.addEventListener(k, () => spotlight(null), { once: true, capture: true })); }
  if (root && info.has(t)) { focusOn(t); if (touch() || byKeys()) paintMarks(); return; }
  if (t.tabIndex < 0 && !t.hasAttribute('tabindex')) { t.tabIndex = -1; t.addEventListener('blur', () => t.removeAttribute('tabindex'), { once: true }); }
  t.focus({ preventScroll: true });
}
const spots = new Map(), entry = () => window.navigation?.currentEntry?.key;
function placesOn() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]'); if (!a?.hash || bare(a.href) !== bare(location.href) || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const t = byHash(a.hash); if (!t) return;
    const seen = a.closest('main') && a.getClientRects().length ? a : $$('main *').find((n) => { const r = n.getBoundingClientRect(); return r.height && r.top >= 0; });
    if (a.hash === location.hash) setTimeout(() => land(t)); else if (seen && entry()) spots.set(entry(), [seen, seen.getBoundingClientRect().top]);
    reveal(t);
  }, true);
  addEventListener('hashchange', () => {
    closePop(); closeSheet(); const t = byHash(location.hash), spot = spots.get(entry()); spots.delete(entry());
    if (reveal(t)) t.scrollIntoView(); else if (spot?.[0].getClientRects().length) scrollBy(0, spot[0].getBoundingClientRect().top - spot[1]);
    if (t) land(t);
  });
  const t = byHash(location.hash), visit = !/^(back_forward|reload)$/.test(performance.getEntriesByType('navigation')[0]?.type);
  if (t && (reveal(t) || visit)) setTimeout(() => { t.scrollIntoView(); if (t.closest('svg')) land(t); }, 60);
}

