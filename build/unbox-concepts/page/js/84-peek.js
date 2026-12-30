/* ubc: a concept has two places, the map says where it stands and the glossary says what it is. A link to a box of the map or to a row of the glossary shows that place over the page, so the reader does not leave it; a click with a key, or the button, goes there. The page inside the window is the same page with ?peek: only that box or that row. */
const PACKED = document.documentElement.hasAttribute('data-htmlplan-packed');
const MAP = /\/reference\/concepts\.html$/, TERMS = /\/reference\/glossary\.html$/, PEEK = window.parent !== window && /^\?peek/.test(location.search);
const nameOnOneLine = (text) => text.trim().replace(/\s+/g, ' ').replace(/(?<=\p{L})-\s(?=\p{L})/gu, '-');
const urlOf = (a) => { try { return new URL(a.dataset.go || a.getAttribute('href'), location.href); } catch { return null; } };
function nameOfRow(row) {
  const cell = row?.cells[0];
  if (!cell) return '';
  const name = cell.cloneNode(true);
  $$('.nw-onmap', name).forEach((chip) => chip.remove());
  return nameOnOneLine(name.textContent);
}
function chipsToTheMap() {
  const chips = $$('main td a[href]').filter((a) => {
    const url = urlOf(a);
    return url?.hash && MAP.test(url.pathname);
  });
  chips.forEach((chip) => chip.classList.add('nw-onmap'));
  chips.forEach((chip) => {
    const concept = nameOfRow(chip.closest('tr'));
    if (concept) chip.setAttribute('aria-label', concept + ' ' + nameOnOneLine(chip.textContent));
    chip.prepend(icon('place'));
    chip.append(h('span', { class: 'nw-view-i go', 'aria-hidden': 'true' }));
  });
}
function spotlight(t) {
  const frame = t?.closest('svg')?.closest('.fig-frame'); $$('.nw-spot').forEach((n) => n.remove()); if (!frame) return; const r = t.getBoundingClientRect(), f = frame.getBoundingClientRect();
  frame.append(h('span', { class: 'nw-spot', style: `left:${r.left - f.left - frame.clientLeft + frame.scrollLeft - 5}px;top:${r.top - f.top - frame.clientTop + frame.scrollTop - 5}px;width:${r.width + 10}px;height:${r.height + 10}px` }));
}
function openPeek(url, written) {
  const name = nameOnOneLine(written);
  const inner = new URL(url); inner.search = MAP.test(location.pathname) ? '?peek=map' : '?peek'; const map = MAP.test(url.pathname), page = (Array.isArray(window.COURSE) && courseLinks().find(([href]) => bare(href) === bare(url.href))?.[1]) || '';
  const box = h('iframe', { class: 'nw-peek' + (map ? ' map' : ''), src: inner.href, title: [name, page].filter(Boolean).join(' · ') });
  openSheet([name, page].filter(Boolean).join(' · '), box, [h('span', { class: 'sp' }), h('button', { type: 'button', class: 'nw-btn primary', onclick: () => { closeSheet(); location.href = url.href; } }, T.openPage, h('span', { class: 'nw-view-i go', 'aria-hidden': 'true' }))]); sheetBg.classList.add('peek');
  box._to = url.href; box._late = setTimeout(() => { if (box.isConnected) location.href = url.href; }, 4000);
}
function peeksOn() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]'); if (!a || e.defaultPrevented || e.button || keyHeld(e) || e.altKey || pairing || picking || PACKED) return;
    const url = urlOf(a); if (!url?.hash || !inTheCourse(url.href) || bare(url.href) === bare(location.href) || !(MAP.test(url.pathname) || TERMS.test(url.pathname))) return;
    e.preventDefault(); openPeek(url, a.dataset.comment || a.dataset.name || (MAP.test(url.pathname) && a.closest('tr')?.querySelector('b')?.textContent) || a.textContent);
  });
  addEventListener('message', (e) => {
    const box = $('.nw-peek');
    if (!box || e.source !== box.contentWindow || !fromThisSite(e)) return;
    const says = e.data?.peek;
    if (says === 'close') closeSheet();
    if (says === 'open') {
      clearTimeout(box._late);
      location.href = box._to;
    }
    if (Number.isFinite(says) && says > 0) {
      clearTimeout(box._late);
      box.style.height = says + 'px';
    }
  });
}
function rowAlone(row) {
  const table = row.closest('table');
  $$('tbody tr', table).filter((other) => other !== row).forEach((other) => other.remove());
  return table.closest('.table-wrap') || table;
}
function linksLeaveTheWindow() {
  document.addEventListener('click', (e) => {
    const link = e.target.closest?.('a[href]');
    if (!link) return;
    const url = urlOf(link);
    if (url?.hash && bare(url.href) === bare(location.href)) link.setAttribute('href', bare(location.href) + url.hash);
    link.setAttribute('target', '_top');
  }, true);
}
function bootPeek() {
  const t = byHash(location.hash), row = t?.closest('tr'), art = t?.closest('figure, doc-flow'), tell = (peek) => tellThePageAround({ peek }); document.documentElement.classList.add('nw-peeked'); if (!row && !art) { tell('open'); return; }
  const view = art || rowAlone(row);
  if (row && location.search === '?peek=map') $$('a', view).filter((a) => MAP.test(urlOf(a)?.pathname)).forEach((a) => a.remove());
  $('svg', view)?.append(...$$('main defs').filter((defs) => !view.contains(defs)));
  $('main').replaceChildren(view); linksLeaveTheWindow(); document.addEventListener('keydown', (e) => { if (e.key === 'Escape') tell('close'); });
  const fit = () => { if (art) { t.scrollIntoView({ block: 'center', inline: 'center' }); spotlight(t); } tell(Math.ceil($('main').getBoundingClientRect().height)); };
  new ResizeObserver(fit).observe($('main')); document.fonts.ready.then(fit);
}

