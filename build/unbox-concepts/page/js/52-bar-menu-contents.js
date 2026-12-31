/* ───────────────────────── chrome: bar, sheet, toc ───────────────────────── */
let bar, sheetBg;
let sheetOpener = null;
let behindSheet = [];
function closeSheet() {
  behindSheet.forEach((part) => { part.inert = false; });
  behindSheet = [];
  refocus(sheetBg, sheetOpener); sheetBg?.remove(); sheetBg = null;
}
function openSheet(title, bodyNodes, footerNodes) {
  closeSheet(); sheetOpener = document.activeElement;
  sheetBg = h('div', { class: 'nw-sheet-bg', onclick: (e) => { if (e.target === sheetBg) closeSheet(); }, onkeydown: (e) => keepTab(e, sheetBg) },
    h('div', { class: 'nw-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'nw-sheet-title' },
      h('header', null, h('h3', { id: 'nw-sheet-title' }, title), h('button', { type: 'button', class: 'nw-btn', onclick: closeSheet }, h('span', { class: 'nw-view-i close', 'aria-hidden': 'true' }), T.close)),
      h('div', { class: 'body' }, bodyNodes), footerNodes ? h('footer', null, footerNodes) : null));
  behindSheet = [...document.body.children].filter((part) => !part.inert);
  behindSheet.forEach((part) => { part.inert = true; });
  document.body.append(sheetBg); (sheetBg.querySelector('.nw-btn.primary') || sheetBg.querySelector('.nw-btn')).focus({ preventScroll: true });
}
function openResponse() {
  const r = buildResponse();
  const pre = h('pre', null, r.md);
  const ans = readAnswers(); const asks = $$('doc-ask'); const nTodo = asks.filter((a) => askTodo(a, ans)).length;
  const list = asks.length ? h('div', { class: 'nw-asks' }, h('div', { class: 'ttl' }, asks.some(isTest) ? T.questions : T.decisions, h('b', { class: nTodo ? 'todo' : '' }, nTodo ? T.toAnswer.replace('{n}', nTodo) : T.allAnswered)),
    asks.map((a, i) => { const st = isTest(a) ? testState(a) : askChanged(a, ans) ? 'changed' : S.seen[a.id] ? 'kept' : 'todo'; const no = a.closest('doc-claim')?.dataset.no;
      return h('button', { class: 'nw-askrow ' + st, onclick: () => goToAsk(a) }, h('span', { class: 'k' }, String(i + 1)), h('span', { class: 'q' }, askQ(a, i), h('small', null, [no ? `claim ${no}` : '', words(askPick(a, ans), 9)].filter(Boolean).join(' · '))), h('span', { class: 's' }, { todo: T.todo, kept: T.asProposed, changed: T.changed, right: '✓ ' + T.right, wrong: '✗ ' + T.wrong, agent: T.forAgent }[st])); })) : null;
  const copy = h('button', { class: 'nw-btn primary', onclick: async () => { try { await navigator.clipboard.writeText(r.md); toast(T.copied); } catch { const ta = h('textarea'); ta.value = r.md; document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast(T.copied); } } }, T.copy);
  const reset = h('button', { class: 'nw-btn danger', onclick: () => { if (reset.dataset.arm !== '1') { reset.dataset.arm = '1'; reset.textContent = T.resetAsk; setTimeout(() => { reset.dataset.arm = ''; reset.textContent = T.reset; }, 3000); return; } S.comments = {}; S.drafts = {}; S.strikes = {}; S.seen = {}; S.checked = {}; S.reqs = {}; S.gone = {}; S.open = {}; dropPhrases(); $$('ol.rank').forEach((ol) => { delete ol.dataset.moved; }); writeAnswers(S.defaults); $$('doc-calls').forEach((d) => d._reset?.()); $$('doc-draft, doc-schema').forEach((d) => d._reset?.()); try { localStorage.removeItem(KEY); } catch {} onFormChange(); closeSheet(); toast(T.reset); } }, T.reset);
  // ubc: an empty response says how to fill it
  openSheet(T.response, [list, h('p', { class: 'hint' }, r.nAsks || r.nChanged + r.nComments + r.nDrafts ? T.hint : T.howTo), pre], [reset, h('span', { class: 'sp' }), copy]);
}
function refreshChrome() {
  if (!bar) return;
  const r = buildResponse(); const n = r.nChanged + r.nComments + r.nDrafts;
  const btn = bar.querySelector('.nw-respond'); btn.innerHTML = '';
  const ans = readAnswers(); const asks = $$('doc-ask'); const nTodo = asks.filter((a) => askTodo(a, ans)).length;
  btn.append(T.respond, n ? h('span', { class: 'n' }, String(n)) : (asks.length && !nTodo ? h('span', { class: 'n ok' }, '✓') : ''));
  const nx = bar.querySelector('.nw-next'); nx.hidden = !nTodo; nx.textContent = T.toAnswer.replace('{n}', nTodo) + ' ↓';
  asks.forEach((ask, i) => { const ch = askChanged(ask, ans), todo = askTodo(ask, ans); const kd = ask.getAttribute('kind') || (isTest(ask) ? T.question : T.decision); ask.dataset.n = `${kd[0].toUpperCase() + kd.slice(1)} ${i + 1} ${T.of} ${asks.length}`; ask.dataset.ch = T.changed; ask.classList.toggle('changed', ch && !isTest(ask)); ask.classList.toggle('todo', todo); $$(`.nw-toc a[href="#${CSS.escape(ask.id)}"]`).forEach((a) => { a.classList.toggle('changed', ch); a.classList.toggle('todo', todo); }); });
}
function onFormChange() { const ans = readAnswers(); applyIfs(ans); $$('doc-ask input[data-play]:checked').forEach((inp) => { const grp = inp.name || inp.dataset.play; if (lastPlay[grp] === inp.dataset.play) return; lastPlay[grp] = inp.dataset.play; const [mname, tname] = inp.dataset.play.split(/[.:\/]/); const mc = machines[mname] || Object.values(machines)[0]; if (mc) mc.play(tname || mname); }); $$('doc-ask input[type=range]').forEach((r) => { const o = r.parentElement.querySelector('output'); if (o) o.value = r.value; }); $$('doc-ask[test]').forEach(testPaint); save(); }

/* ubc: the links of the course: the manifest that the page loads as assets/course.js */
const bare = (url) => url.split(/[?#]/)[0];
const otherSite = (a) => /^https?:$/.test(a.protocol) && a.origin !== location.origin;
function courseLinks() {
  const src = [...document.scripts].map((s) => s.src).find((s) => /\/course\.js(\?|$)/.test(s));
  if (!src || !Array.isArray(window.COURSE)) return [];
  return window.COURSE.filter(Array.isArray).map(([path, name]) => [new URL(path, new URL('..', src)).href, name]);
}
/* ubc: the height of the two panes. Each pane says how much its list needs; the stylesheet gives a short pane that much and the rest to the long one. */
function edges(box) { box.classList.toggle('more-up', box.scrollTop > 1); box.classList.toggle('more-down', box.scrollTop + box.clientHeight < box.scrollHeight - 1); }
function keepInView(a) {
  const box = a.closest('.nw-list'); if (!box) return; const r = a.getBoundingClientRect(), b = box.getBoundingClientRect(), room = Math.min(32, b.height / 4);
  if (r.top < b.top + room) box.scrollTop += r.top - b.top - room; else if (r.bottom > b.bottom - room) box.scrollTop += r.bottom - b.bottom + room;
  edges(box);
}
function sharePanes(toc) {
  $$('.nw-pane', toc).forEach((p) => { const box = $('.nw-list', p); p.style.setProperty('--need', Math.ceil(box.getBoundingClientRect().top - p.getBoundingClientRect().top + box.scrollHeight) + 'px'); });
  toc.style.setProperty('--all', $$('.nw-pane', toc).reduce((sum, p) => sum + parseFloat(p.style.getPropertyValue('--need')) + parseFloat(getComputedStyle(p).marginTop), 0) + 'px');
  $$('.nw-list', toc).forEach((box) => { const a = $('[aria-current], .on', box); if (a && !toc._placed) keepInView(a); edges(box); });
  toc._placed = true;
}
/* ubc: the number of a lesson is a stop on the line of the course */
function withStop(name) {
  const [, number, title] = /^(\d+) · (.+)$/.exec(name) || [];
  return number ? [h('span', { class: 'nw-stop' }, number), ' ', title] : name;
}
function addressOfPage(course) {
  if (/-check(?:\.packed)?\.html$/.test(location.pathname)) return null;
  const lesson = location.pathname.match(/\/lessons\/\d*(\d\d)-/);
  if (lesson) return lesson[1] + '.';
  const at = course.findIndex(([href]) => bare(href) === bare(location.href));
  return at < 0 ? '' : String.fromCharCode(65 + at) + '.';
}
function buildToc() {
  const course = courseLinks(), items = [], address = addressOfPage(course); let sec = 0;
  $$('h2, h3, doc-ask, doc-plan > doc-claim').forEach((el) => {
    if (el.closest('.nw-sheet, doc-mock, template, [data-toc="off"]')) return;
    if (el.tagName === 'DOC-CLAIM') { items.push({ el, cls: 'concept', no: el.dataset.no, text: el.querySelector(':scope > p > b:first-child')?.textContent || el.dataset.claim }); return; }   // ubc: a concept shows in the contents by its name
    if (el.tagName === 'H2') { sec++; el.dataset.sec = address === null ? '' : address + sec; el.dataset.title = el.textContent.trim(); if (!el.id) el.id = 's' + sec; if (el.dataset.sec) el.prepend(h('span', { class: 'sec-n' }, h('span', null, '§'), el.dataset.sec), ' '); el.append(h('a', { class: 'anchor', href: '#' + el.id, 'aria-label': T.sectionLink.replace('{name}', el.dataset.title) }, '#')); items.push({ el, cls: 'h2', no: el.dataset.sec, text: el.dataset.title }); }
    else if (el.tagName === 'H3') { if (!el.id) el.id = 's' + sec + '-' + (items.length + 1); items.push({ el, cls: 'h3', text: el.textContent.trim() }); }
    else { if (!el.id) el.id = 'ask-' + (items.length + 1); const q = el.querySelector(':scope > p, :scope > h3, :scope > h4')?.textContent.trim() || el.id; items.push({ el, cls: 'ask', text: words(q, 7) }); }
  });
  if (!course.length && items.filter((i) => i.cls !== 'h3').length < 3) return null;   // ubc: a page of a course always has the rail and the menu
  /* ubc: two panes, the course and the contents. Each scrolls by itself. The pages before the first lesson, such as the map and the glossary, stay in view over the scroll, and a self-check stands under its lesson. */
  const pane = (name, cls, links, pinned = []) => (links.length + pinned.length ? h('nav', { class: 'nw-pane ' + cls, 'aria-label': name }, h('div', { class: 'ttl' }, name), pinned, h('div', { class: 'nw-list', onscroll: (e) => edges(e.target) }, links)) : null), link = (attrs, text) => h('a', { ...attrs, onclick: () => closeSheet() }, text);
  const first = course.findIndex(([href]) => /\/lessons\//.test(href)), pins = first > 0 && first < 5 ? first : 0;
  const checks = (i) => /-check\.html$/.test(bare(course[i][0])) && i > 0 && bare(course[i - 1][0]) === bare(course[i][0]).replace('-check.html', '.html');
  const mk = () => {
    const pages = course.map(([href, name], i) => link({ href, class: checks(i) ? 'sub' : null, 'aria-current': bare(href) === bare(location.href) ? 'page' : null }, withStop(name)));
    const toc = h('div', { class: 'nw-toc' }, pane(window.TOPIC || T.pages, 'nw-course', pages.slice(pins), pages.slice(0, pins)), pane(T.contents, 'nw-contents', items.map((it) => link({ href: '#' + it.el.id, class: it.cls }, [it.no ? h('span', { class: 'nw-no' }, it.no) : null, it.no ? ' ' : null, it.text]))));
    new ResizeObserver(() => sharePanes(toc)).observe(toc); return toc;
  };
  mk.title = course.length ? T.menu : T.contents;
  const rail = mk(); rail.classList.add('rail'); document.body.append(rail); document.body.classList.add('has-toc'); minimapOn(rail);
  followReading(rail, items.map((it) => it.el));
  return mk;
}
/* ubc: the section in view is the last entry of the contents whose top stands above the reading line, or the first entry while it is on the screen. At the end of the page no later entry can reach that line, so each entry on the screen counts there. The place of the address comes before both: while its top stands between the top of the screen and that line, or anywhere on the screen at the end of the page, its entry is the section in view, also when the next heading stands directly under it. The contents list marks the section, and the small map reads the mark. */
const READING_LINE = 0.3;
function onScreen(el) {
  const box = el.getBoundingClientRect();
  return el.getClientRects().length > 0 && box.bottom > 0 && box.top < innerHeight;
}
function sectionInView(entries) {
  const line = innerHeight * READING_LINE;
  const atTheEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
  const reachedBy = (el) => {
    const top = el.getBoundingClientRect().top;
    return top <= line || (atTheEnd && top < innerHeight);
  };
  const laidOut = entries.filter((el) => el.getClientRects().length);
  const place = byHash(location.hash);
  const placeLeads = place?.getClientRects().length && place.getBoundingClientRect().top >= -1 && reachedBy(place);
  const ofThePlace = placeLeads ? laidOut.findLast((el) => !(place.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) : null;
  return ofThePlace ?? laidOut.findLast(reachedBy) ?? laidOut.find(onScreen) ?? null;
}
function followReading(rail, entries) {
  const links = new Map($$('a[href^="#"]', rail).map((a) => [a.getAttribute('href').slice(1), a]));
  let marked = null;
  let waiting = 0;
  const mark = () => {
    waiting = 0;
    const link = links.get(sectionInView(entries)?.id) ?? null;
    if (link === marked) return;
    marked?.classList.remove('on');
    link?.classList.add('on');
    marked = link;
    if (link && !link.closest('.nw-list').matches(':hover')) keepInView(link);
  };
  const soon = () => { waiting ||= requestAnimationFrame(mark); };
  addEventListener('scroll', soon, { passive: true });
  addEventListener('resize', soon);
  addEventListener('hashchange', soon);
  new ResizeObserver(soon).observe($('main') || document.body);
  mark();
}

