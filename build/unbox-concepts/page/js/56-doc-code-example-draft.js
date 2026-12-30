/* ───────────────────────── elements ───────────────────────── */
const defs = [];
function define(tag, setup) { defs.push([tag, setup]); }
function upgradeAll() { defs.forEach(([tag, setup]) => $$(tag).forEach((el) => { if (el._nw) return; el._nw = true; try { setup(el); } catch (e) { console.error(`[htmlplan] <${tag}>`, e); el.prepend(h('div', { class: 'nw-err' }, `<${tag}> failed: ${e.message}`)); } })); }

/* ── doc-code ─────────────────────────────────────── */
function parseRanges(s) { const set = new Set(); String(s || '').split(',').forEach((p) => { const mm = p.trim().match(/^(\d+)(?:-(\d+))?$/); if (mm) { const a = +mm[1], b = +(mm[2] || mm[1]); for (let i = a; i <= b; i++) set.add(i); } }); return set; }
define('doc-code', (el) => {
  const src = srcOf(el); const file = el.getAttribute('file') || ''; const linesAttr = el.getAttribute('lines') || '';
  const start = +(el.getAttribute('start') || (linesAttr.match(/^\d+/) || [1])[0]);
  const lang = el.getAttribute('lang') || (file.match(/\.(\w+)$/) || [])[1] || 'plain';
  const isDiff = el.hasAttribute('diff') || lang === 'diff' || lang === 'patch';
  const hl = parseRanges(el.getAttribute('hl'));
  const pins = {}, oldPins = {}; $$(':scope > doc-pin', el).forEach((p) => { if (p.hasAttribute('old')) (oldPins[+p.getAttribute('old')] ||= []).push(p); else (pins[+p.getAttribute('line')] ||= []).push(p); });
  const lines = src.split('\n');
  const hiLang = isDiff ? (el.getAttribute('lang') && lang !== 'diff' ? lang : 'plain') : lang;
  // highlight whole text then split by line so multi-line tokens survive
  let hlSrc = isDiff ? lines.map((l) => /^[+\- ]/.test(l) ? l.slice(1) : l).join('\n') : src;
  const ci = hlSrc.indexOf('*/'), oi = hlSrc.indexOf('/*'); const midComment = ci >= 0 && (oi < 0 || ci < oi);  // slice opens inside /* … */
  let hlLines = NW.highlight(midComment ? '/*' + hlSrc : hlSrc, hiLang).split('\n'); if (midComment) hlLines[0] = hlLines[0].replace('/*', '');
  let lnA = start, lnB = +(el.getAttribute('old-start') || start); const rows = []; let numbered = !isDiff || el.hasAttribute('start') || !!linesAttr || /^@@ .*\+\d/m.test(src);
  const pinRow = (p, orphan) => h('tr', { class: 'pin-row' }, h('td', { class: 'ln' }), h('td', null, h('div', { class: 'c-pin', 'data-tone': orphan ? 'risk' : (p.getAttribute('tone') || '') }, orphan ? h('b', { class: 't' }, `pin line=${p.getAttribute('line') || p.getAttribute('old')} matches no line shown`) : null, p.getAttribute('title') ? h('b', { class: 't' }, p.getAttribute('title')) : null, h('span', { html: p.innerHTML }))));
  lines.forEach((raw, i) => {
    let cls = '', gutter = '', codeHtml = hlLines[i] ?? esc(raw); let oldNo = null;
    if (isDiff) { const c = raw[0];
      if (raw.startsWith('@@')) { cls = 'hunk'; codeHtml = esc(raw); const ma = raw.match(/\+(\d+)/), mb = raw.match(/-(\d+)/); numbered = !!ma || el.hasAttribute('start') || !!linesAttr; if (ma) lnA = +ma[1]; if (mb) lnB = +mb[1]; gutter = '⋯'; }
      else if (c === '+') { cls = 'add'; gutter = numbered ? '+' + lnA : '+'; lnA++; }
      else if (c === '-') { cls = 'rem'; oldNo = lnB; gutter = numbered ? '−' + lnB : '−'; lnB++; }
      else { gutter = numbered ? String(lnA) : ' '; oldNo = lnB; lnA++; lnB++; } }
    else { gutter = String(start + i); if (hl.has(start + i)) cls = 'hl'; }
    const lineNo = isDiff ? (cls === 'rem' || cls === 'hunk' ? null : lnA - 1) : start + i;
    const tr = h('tr', { class: cls }, h('td', { class: 'ln', 'data-ln': lineNo ?? (oldNo != null ? 'old' + oldNo : '') }, gutter), h('td', { class: 'src', html: codeHtml || ' ' }));
    rows.push(tr);
    if (cls !== 'hunk') { const ref = lineNo != null ? `L${lineNo}` : `old L${oldNo} (removed)`; const key = `code:${file || el.id || 'snippet'}:${ref}`; const label = () => `${codeRef(tr)}${raw.trim() ? ` “${words(raw, 12)}”` : ''}`; tr._ref = () => [secLabel(el), `${file || el.getAttribute('title') || 'code'}:${ref}`].filter(Boolean).join(' › '); target(tr, key, label, { name: gutter.trim() || T.kRow }); }
    if (lineNo != null && pins[lineNo]) { pins[lineNo].forEach((p) => { rows.push(pinRow(p)); p.remove(); }); delete pins[lineNo]; }
    if (cls === 'rem' && oldPins[oldNo]) { oldPins[oldNo].forEach((p) => { rows.push(pinRow(p)); p.remove(); }); delete oldPins[oldNo]; }
  });
  [...Object.values(pins), ...Object.values(oldPins)].flat().forEach((p) => { console.warn(`[htmlplan] doc-code ${file}: <doc-pin line=${p.getAttribute('line') || p.getAttribute('old')}> matches no rendered line (use the file line number shown in the gutter; old="N" for removed diff lines)`); rows.push(pinRow(p, true)); p.remove(); });
  const range = linesAttr || (lines.length > 1 && (file || start !== 1) && !isDiff ? `${start}–${start + lines.length - 1}` : '');
  const head = (file || range || el.getAttribute('title')) ? h('div', { class: 'c-head' }, h('span', { class: 'c-file' }, h('bdi', null, el.getAttribute('title') || file)), range ? h('span', { class: 'c-lines' }, 'L' + range) : null, h('span', { class: 'c-lang' }, isDiff && lang !== 'diff' ? lang + ' · diff' : lang)) : null;
  if (head && el.hasAttribute('collapsed')) head.addEventListener('click', () => el.toggleAttribute('collapsed'));
  const cap = el.getAttribute('caption') ? h('div', { class: 'c-cap', html: capHtml(el.getAttribute('caption')) }) : null;
  $$(':scope > script', el).forEach((s) => s.remove()); [...el.childNodes].forEach((n) => { if (n.nodeType === 3) n.remove(); });
  el.prepend(...[head, cap, h('div', { class: 'c-body' + (el.hasAttribute('wrap') ? ' wrap' : '') }, h('table', null, h('tbody', null, rows)))].filter(Boolean));
  if (el.getAttribute('sha') && head) head.querySelector('.c-lines, .c-file').after(h('span', { class: 'c-lines', title: 'commit' }, '@' + el.getAttribute('sha').slice(0, 8)));
});

/* ubc: an example (Editorial Specimen). Its title band says "Example", then the label, then where the example comes from: a dashed chip for an invented one, a clickable source keycap when one exact external URL is known (from source="..." or a single unique external link inside), or a static site chip when several external links appear. */
define('doc-example', (el) => {
  const label = el.getAttribute('label') || '';
  const invented = el.hasAttribute('invented');
  const attrSource = !invented && el.getAttribute('source');
  let exact = null;
  if (attrSource) {
    try {
      const parsed = new URL(attrSource, location.href);
      if (otherSite(parsed)) exact = parsed;
    } catch {}
  }
  const external = invented ? [] : $$('a[href]', el).filter(otherSite);
  if (!exact) {
    const unique = [...new Map(external.map((a) => [a.href, a])).values()];
    if (unique.length === 1) exact = unique[0];
  }
  const host = (exact || external[0])?.hostname.replace(/^www\./, '');
  const origin = invented ? h('small', { class: 'eg-chip', 'aria-hidden': 'true' }, icon('pencil'), T.invented)
    : exact ? h('a', { class: 'eg-chip real', href: exact.href, target: '_blank', rel: 'noopener', title: `${T.source}: ${exact.href}` }, icon('source'), h('span', null, host), h('span', { class: 'nw-view-i go', 'aria-hidden': 'true' }))
    : host ? h('small', { class: 'eg-chip real', 'aria-hidden': 'true' }, icon('source'), h('span', null, host))
    : null;
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', [T.exampleTag, label, invented ? T.invented : host && `${T.source}: ${host}`].filter(Boolean).join(' · '));
  el.prepend(h('div', { class: 'eg-head' }, h('b', { class: 'eg-tag', 'aria-hidden': 'true' }, icon('specimen'), T.exampleTag), h('span', { class: 'eg-title', 'aria-hidden': 'true' }, label), origin));
});

/* ubc: a rule note wraps its content in a Folio inner sheet with a section-sign heading. */
define('doc-note', (el) => {
  if (el.getAttribute('tone') !== 'rule') return;
  const sheet = h('div', { class: 'note-sheet' });
  while (el.firstChild) sheet.append(el.firstChild);
  while (sheet.firstChild?.nodeType === 3 && !sheet.firstChild.data.trim()) sheet.firstChild.remove();
  const lead = sheet.firstChild?.nodeType === 1 && sheet.firstChild.tagName === 'STRONG' ? sheet.firstChild : null;
  if (lead) lead.remove();
  while (sheet.firstChild?.nodeType === 3 && !sheet.firstChild.data.trim()) sheet.firstChild.remove();
  if (sheet.firstChild?.nodeType === 3) sheet.firstChild.data = sheet.firstChild.data.replace(/^\s+/, '');
  sheet.prepend(h('div', { class: 'note-rule-head' }, h('span', { class: 'note-rule-mark', 'aria-hidden': 'true' }, '§'), lead || h('strong', null, T.ruleTag)));
  el.append(sheet);
});

/* ubc: an editorial aside (Folio marginalia) keeps footnotes and nuances out of the main rule flow. */
define('doc-aside', (el) => {
  const label = el.getAttribute('label') || '';
  const body = h('div', { class: 'as-body' });
  while (el.firstChild) body.append(el.firstChild);
  if (label) body.prepend(h('strong', { class: 'as-title' }, label));
  el.setAttribute('role', 'note');
  if (label) el.setAttribute('aria-label', label);
  el.append(h('span', { class: 'as-mark', 'aria-hidden': 'true' }, '※'), body);
});

/* ubc: a two-column contrast block sets a misconception beside what is actually true. */
define('doc-contrast', (el) => {
  const [bad, good] = [...el.children];
  if (!bad || !good) { errBox(el, ['needs two child blocks'], 'doc-contrast'); return; }
  const badLabel = bad.getAttribute('label') || el.getAttribute('bad') || T.contrastBad;
  const goodLabel = good.getAttribute('label') || el.getAttribute('good') || T.contrastGood;
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', `${badLabel} / ${goodLabel}`);
  bad.classList.add('ct-col', 'bad');
  good.classList.add('ct-col', 'good');
  bad.prepend(h('p', { class: 'ct-head' }, h('span', { class: 'ct-mark', 'aria-hidden': 'true' }, '×'), h('strong', { class: 'ct-label' }, badLabel)));
  good.prepend(h('p', { class: 'ct-head' }, h('span', { class: 'ct-mark', 'aria-hidden': 'true' }, '✓'), h('strong', { class: 'ct-label' }, goodLabel)));
});
/* ubc: an example value in a drawing has a dashed outline, and the title band of the drawing shows the key of the outline. A group that is an example has the dashes on its own shape. A drawing in a folded claim gets its outlines when it opens. */
const EG_SHAPE = 'rect, path, ellipse, circle';
const EG_PAD = { x: 4, y: 2 };
function markValues(sv) {
  const texts = $$('text.eg, tspan.eg, .eg text', sv).filter((n) => !n.closest('.eg').querySelector(EG_SHAPE));
  const band = sv.closest('figure')?.querySelector(':scope > .mk-label');
  if (band && $('.eg', sv) && !$('.eg-key', band)) band.insertBefore(h('span', { class: 'eg-key' }, h('i'), T.exampleValue), $('button', band));
  const draw = () => {
    const toDrawing = sv.getScreenCTM()?.inverse();
    if (!toDrawing || !sv.getBoundingClientRect().width) return false;
    texts.forEach((n) => {
      const box = n.getBoundingClientRect();
      const from = new DOMPoint(box.left, box.top).matrixTransform(toDrawing);
      const to = new DOMPoint(box.right, box.bottom).matrixTransform(toDrawing);
      sv.append(svg('rect', { class: 'eg-mark', x: from.x - EG_PAD.x, y: from.y - EG_PAD.y, width: to.x - from.x + 2 * EG_PAD.x, height: to.y - from.y + 2 * EG_PAD.y, rx: 5 }));
    });
    return true;
  };
  if (texts.length && !draw()) {
    const wait = new ResizeObserver(() => { if (draw()) wait.disconnect(); });
    wait.observe(sv);
  }
}

/* ── doc-draft (editable text; response carries a diff) ── */
define('doc-draft', (el) => {
  const orig = srcOf(el); const id = el.id || ('draft-' + $$('doc-draft').indexOf(el)); const label = el.getAttribute('label') || el.id || 'Draft';
  let cur = S.drafts[id] ?? orig; let editing = false;
  $$(':scope > script', el).forEach((s) => s.remove()); [...el.childNodes].forEach((n) => { if (n.nodeType === 3) n.remove(); });
  const flag = h('span', { class: 'c-edited' }); const body = h('div');
  const btnEdit = h('button', { class: 'nw-btn', style: 'margin-left:auto;padding:5px 9px' }); const btnRevert = h('button', { class: 'nw-btn danger', style: 'padding:5px 9px' }, 'Revert');
  const render = () => {
    body.innerHTML = ''; flag.textContent = cur !== orig ? '✎ edited — diff goes in your response' : ''; btnRevert.hidden = cur === orig; btnEdit.textContent = editing ? 'Done' : 'Edit';
    if (editing) { const ta = h('textarea', { class: 'c-edit', spellcheck: 'false' }); ta.value = cur; const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 4, window.innerHeight * .7) + 'px'; }; ta.addEventListener('input', () => { cur = ta.value; S.drafts[id] = cur; if (cur === orig) delete S.drafts[id]; flag.textContent = cur !== orig ? '✎ edited' : ''; btnRevert.hidden = cur === orig; fit(); save(); }); body.append(ta); requestAnimationFrame(fit); setTimeout(() => ta.focus(), 0); }
    else { const html = cur === orig ? esc(cur) : (NW.diffWords(orig, cur) ?? esc(cur)); body.append(h('div', { class: 'c-body', style: 'padding:10px 14px;white-space:pre-wrap', html })); }
  };
  btnEdit.onclick = () => { editing = !editing; render(); }; btnRevert.onclick = () => { cur = orig; delete S.drafts[id]; editing = false; render(); save(); };
  body.addEventListener('dblclick', () => { if (!editing) { editing = true; render(); } });
  el.classList.add('doc-code'); el.style.cssText += 'display:block;border:1px solid var(--line);border-radius:var(--r);background:var(--card);overflow:hidden;margin:0 0 20px';
  el.append(h('div', { class: 'c-head' }, h('span', { class: 'c-file' }, label), flag, btnEdit, btnRevert), body);
  el._diff = () => cur !== orig ? { label, diff: NW.unifiedDiff(orig, cur, label) } : null;
  el._reset = () => { cur = orig; editing = false; render(); };
  render();
});

