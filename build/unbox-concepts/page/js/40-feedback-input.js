const CONTROLS = '.nw-layer, .nw-pop, .nw-sheet-bg, .nw-bar, .nw-toc, .nw-hint, .nw-tray, button, input, select, textarea, label, option';
const LINE_OF = 'doc-code, doc-schema, doc-tree', LINE = '.c-body tr, .tr-row';
const lineBox = (t) => (t.matches(LINE) ? t.closest(LINE_OF) : null);
let taught = null;
function learnt() { if (!taught) return; taught.remove(); taught = null; try { localStorage.setItem('nw:taught', '1'); } catch {} }
function leaveKeys() { if (!byKeys()) return; html.classList.remove('nw-keys'); clearTimeout(resting); if (!touch()) place(null); }
const hoverable = (node) => { const t = pointOf(node); return t && t !== root && (isText(t) ? faceOf(t).contains(node) : !t.querySelector('[data-nw-t]:not(a)')) ? t : null; };
document.addEventListener('pointermove', (e) => {
  if (!root || touch() || e.pointerType === 'touch' || opened || take || picking || offered || e.buttons || e.target.closest?.('.nw-layer')) return;
  leaveKeys(); clearTimeout(resting); const t = hoverable(e.target); if (t && t !== plusFor) resting = setTimeout(() => byKeys() || place(t), 90);
});
html.addEventListener('pointerleave', () => { clearTimeout(resting); if (!touch() && !byKeys()) place(null); });
document.addEventListener('pointerdown', (e) => {
  swallow = false; grown = keyHeld(e) ? opened : null; if (e.target.closest?.('.nw-layer')) return; leaveKeys();
  if (pop && !e.composedPath().includes(pop)) { swallow = !!opened && !e.target.closest?.(CONTROLS); closePop(); }
}, true);
document.addEventListener('click', (e) => {
  if (!root || (!swallow && !pairing) || e.target.closest?.(pairing ? '.nw-layer, .nw-hint, .nw-bar, .nw-sheet-bg, .nw-toc' : CONTROLS)) return;
  e.preventDefault(); e.stopImmediatePropagation(); const t = pointOf(e.target); if (pairing) { if (t) endPair(t); return; }
  swallow = false; if (touch() && t) choose(t);
}, true);
document.addEventListener('click', (e) => {
  if (!root || pop || pairing || e.target.closest?.(CONTROLS) || !getSelection().isCollapsed) return;
  const link = e.target.closest?.('a[href]'); if (link) { const to = touch() && link.hash && document.getElementById(link.hash.slice(1)); if (to && info.has(to)) choose(to); return; }
  const t = live(pointOf(e.target)); if (!t) return;
  if (touch() && t === active && !info.get(t).go && !e.target.closest?.('.pl-row, summary')) openFeedback(t); else choose(t);
});
document.addEventListener('selectionchange', () => { clearTimeout(selected.t); selected.t = setTimeout(offerPhrase, 120); });
addEventListener('scroll', () => { if (!stuck && !plusFor?.matches('doc-claim.open')) return; cancelAnimationFrame(paintMarks.t); paintMarks.t = requestAnimationFrame(paintMarks); }, { passive: true });
document.addEventListener('focusin', (e) => { const t = root && byKeys() && !pop && info.has(targetOf(e.target)) && targetOf(e.target); if (t && faceOf(t) === e.target && t !== active) { active = t; paintMarks(); } });
document.addEventListener('keydown', (e) => {
  if (openedView) return;
  if (e.key === 'Escape') { if (choice()) cancelChoice(); else if (pairing) endPair(); else { closePop(); closeSheet(); } return; }
  if (!root || pop || e.metaKey || e.ctrlKey || e.altKey) return;
  if (choice() && e.key === 'Enter' && !e.target.closest?.(picking ? 'button' : 'button, a[href], summary, input, textarea, select')) { e.preventDefault(); e.stopImmediatePropagation(); finishChoice(); return; }
  if (e.key === 'Tab' && !byKeys()) { html.classList.add('nw-keys'); const at = targetOf(e.target); if (at && faceOf(at) === e.target) active = at; paintMarks(); }
  const tag = e.target.closest?.('.nw-tag'); if (tag) { if (e.key === 'Tab') { focusOn(tag._t || plusFor); if (e.shiftKey) e.preventDefault(); } else if (tag._t && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); askClear(tag._t); } else if (tag._place && STEP_OF_KEY[e.code]) { e.preventDefault(); stepPlace(tag, STEP_OF_KEY[e.code]); } return; }
  const t = targetOf(e.target); if (!t || faceOf(t) !== e.target) return;
  const open = e.key === 'Enter' || e.key === ' ';
  if (e.key === ' ' && e.shiftKey && t !== root && !pairing) { e.preventDefault(); if (!picking) startPick([]); pickOne(t); return; }
  if (pairing) { if (open) { e.preventDefault(); e.stopImmediatePropagation(); endPair(t); return; } }
  else if (e.key === 'Tab') { const b = [...layer.children].find((x) => x._t === t) || (plusFor === t && plus.classList.contains('show') && plus); if (b && !e.shiftKey) { e.preventDefault(); b.focus({ preventScroll: true }); } return; }
  else if (/^[1-7]$/.test(e.key)) { e.preventDefault(); toggle(t, REQS[e.key - 1][0]); return; }
  else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); toggle(t, 'gone'); return; }
  else if (open) { if (e.target.matches('a, summary, .pl-row')) return; e.preventDefault(); if (e.repeat) return; if (info.get(t).go) e.target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); else openFeedback(t); return; }
  if (!byKeys() || !/^Arrow/.test(e.key)) return;
  const order = [root, ...all().filter((n) => n !== root && shown(n) && !isGroup(n) && (!lineBox(n) || lineBox(n) === lineBox(t)))]; [...groups.children].filter(shown).forEach((g) => order.splice(order.indexOf(membersOf(g).find(shown)), 0, g)); const at = order.indexOf(t);
  if (e.shiftKey && /Up|Down/.test(e.key)) { e.preventDefault(); extend(t, e.key === 'ArrowDown' ? 1 : -1); return; }
  const next = { ArrowDown: () => order[at + 1], ArrowUp: () => order[at - 1], ArrowLeft: () => parentOf(t), ArrowRight: () => all().find((n) => n !== t && parentOf(n) === t && shown(n)) }[e.key]();
  if (next) { e.preventDefault(); focusOn(next); paintMarks(); faceOf(next).scrollIntoView({ block: 'nearest' }); }
}, true);

const PARTS = 'h1, h2, h3, h4, p, ul, ol, li, dl.kv, dl.kv > dd, figure, figcaption, .fig-cap, .table-wrap, .table-wrap tr, blockquote, summary, .card, doc-note, doc-aside, doc-contrast, doc-example, doc-quote, doc-code, doc-schema, doc-tree, doc-flow, doc-seq, doc-calls, doc-machine, doc-shot, doc-draft, a[href]:not(.anchor), [data-comment]';
const CLOSED = 'doc-ask, doc-mock, template, nav, .nw-sheet, .nw-toc, .nw-pin-list, .pl-tools, .pl-back, .q-body, .eg-head, doc-code, doc-schema, doc-tree, doc-calls, .mc-strip, .mc-now';
function feedbackOn() {
  const main = $('main') || document.body; target(main, 'lesson', 'the whole page', { name: T.kLesson }); const count = {};
  $$(PARTS).forEach((el) => {
    const tag = el.tagName.toLowerCase(); count[tag] = (count[tag] || 0) + 1; if (info.has(el) || !el.closest('main, body > header') && main !== document.body || el.parentElement.closest(CLOSED) || el.matches('.pl-claim') || (el.matches('p') && el.parentElement.closest('li, dd, tr, blockquote, doc-note, doc-aside, doc-contrast'))) return;
    const kind = kindOf(el); const own = () => el.dataset.comment || ['title', 'label', 'caption', 'file', 'from'].map((k) => attributeAsWritten(el, k)).find(Boolean);
    const text = () => own() || words(el.matches('tr') && nameOfRow(el) || textAsWritten(!el.matches(TEXT) && (el.querySelector(':scope > .mk-label') || el.querySelector('figcaption, h3, h4, strong, tr, .fig-cap')) || el), 12);
    target(el, el.id ? 'el:' + el.id : `at:${tag}:${count[tag]}`, () => { const s = secLabel(el); const art = el.closest('svg') && el.closest('figure')?.querySelector(':scope > .mk-label')?.firstChild.textContent.trim();   // ubc: a part of a drawing names its drawing
      const drawn = art && `drawing “${words(art, 12)}”`;
      return el.dataset.comment ? [s, drawn, el.dataset.comment].filter(Boolean).join(' › ') : el.matches('h2') && s ? s : [s, drawn, `${kind[2] && kind[2] + ' '}“${text()}”`].filter(Boolean).join(' › '); },
      { name: () => el.dataset.comment || (el.matches('h2') && el.dataset.title && words(el.dataset.title, 5)) || (el.matches('a') && `${T.kLink} «${words(textAsWritten(el), 4)}»`) || (el.matches('dd') && el.previousElementSibling?.textContent.trim()) || '' });
  });
  root = main; all().forEach((t) => { if (!faceOf(t).matches(TAB_STOP)) faceOf(t).tabIndex = -1; }); main.tabIndex = 0; if (!main.hasAttribute('aria-label')) main.setAttribute('aria-label', T.mainName); stop = main; document.body.append(groups, layer, over, said); restorePhrases(); restoreGroups();
  let seen = false; try { seen = localStorage.getItem('nw:taught'); } catch {}
  if (touch() && !seen) { taught = h('p', { class: 'nw-hint' }, T.firstTap); document.body.append(taught); }
  new ResizeObserver(() => paintMarks()).observe(main); addEventListener('resize', paintMarks); document.fonts?.ready.then(paintMarks); paintMarks();
}
/** A read-only popover: what a pin on a mockup or screenshot points at. */
function openNote({ anchor, num, title, html }) {
  closePop();
  pop = h('div', { class: 'nw-pop note', role: 'tooltip' }, h('span', { class: 'k' }, String(num)), h('div', { class: 'b' }, title ? h('b', null, title) : null, h('div', { html })));
  const view = anchor.closest('dialog.nw-view');
  const [left, top] = view ? [0, 0] : [window.scrollX, window.scrollY];
  (view || document.body).append(pop);
  const r = anchor.getBoundingClientRect(); const pw = pop.offsetWidth;
  pop.style.left = clamp(r.left + left - 12, left + 8, left + document.documentElement.clientWidth - pw - 8) + 'px';
  pop.style.top = (r.bottom + top + 8) + 'px';
  anchor.classList.add('nw-cmark');
}

