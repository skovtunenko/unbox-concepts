/* ── doc-plan / doc-claim (a tree of claims; each claim shows the one exhibit that proves it) ── */
const claimKids = (c) => $$(':scope > doc-claim, :scope > .pl-body > doc-claim', c);
/** Runs before the TOC is built: level, number, id and plain text of every claim. */
function prepPlans() {
  $$('doc-plan').forEach((pl, pi) => {
    const walk = (list, pre, l) => { let i = 0; list.forEach((c) => {
      const aux = c.getAttribute('aux'); c.dataset.l = l; c.dataset.no = aux ? '' : (pre ? pre + '.' : '') + (++i);
      const at = c.getAttribute('at'); if (!c.querySelector(':scope > p') && at) c.prepend(h('p', null, h('b', null, at.split('/').pop())));
      c.dataset.claim = (c.querySelector(':scope > p')?.textContent || '').trim().replace(/\s+/g, ' ');
      if (!c.id) c.id = `claim${pi ? pi + 1 : ''}-${(c.dataset.no || aux).replace(/\W+/g, '-')}`;
      walk(claimKids(c), c.dataset.no || aux, l + 1); }); };
    walk(claimKids(pl), '', 1);
  });
}
define('doc-plan', (el) => {
  const all = $$('doc-claim', el); if (!all.length) { errBox(el, ['no <doc-claim> inside'], 'doc-plan'); return; }
  const maxL = Math.max(...all.map((c) => +c.dataset.l)), folds = $$('details', el), deep = Math.max(maxL, folds.length ? 2 : 1); const st = { depth: null, needs: false };
  const pk = el.id || 'plan' + $$('doc-plan').indexOf(el); const keep = () => { S.open[pk] = all.filter((c) => c.classList.contains('open')).map((c) => c.id); save(); };   // ubc: the open claims come back after a reload
  const ownAsk = (c) => !!c.querySelector(':scope > .pl-body > doc-ask');
  const setOpen = (c, on) => { c.classList.toggle('open', on); c.querySelector(':scope > .pl-body').hidden = !on; c.querySelector(':scope > .pl-row').setAttribute('aria-expanded', String(on)); };
  const openPath = (c) => { for (let p = c; p && p !== el; p = p.parentElement) if (p.tagName === 'DOC-CLAIM') setOpen(p, true); };
  all.forEach((c) => {
    const claim = c.querySelector(':scope > p') || h('p', null, '(no claim)'); claim.classList.add('pl-claim');
    const body = h('div', { class: 'pl-body' }); while (c.firstChild) body.append(c.firstChild);
    const aux = c.getAttribute('aux');
    const row = h('div', { class: 'pl-row', role: 'button' , tabindex: 0 }, h('span', { class: 'pl-knob' }, h('span', { class: 'pl-num' }, c.dataset.no || (aux === 'scope' ? '—' : '＊'))), claim, h('span', { class: 'pl-meta' }));
    /* ubc: the group of a concept, as a colour and a written name */
    if (c.dataset.group) row.lastChild.append(h('span', { class: 'pill', 'data-group': c.dataset.group }, conceptGroups.get(c.dataset.group) || c.dataset.group));
    c.append(row, body); body.hidden = true;
    const flip = (deep) => { st.depth = null; st.needs = false; const before = row.getBoundingClientRect().top; const on = !c.classList.contains('open'); setOpen(c, on); if (on && deep) $$('doc-claim', c).forEach((k) => setOpen(k, true)); paint(); keep();   /* ubc: a tap opens one level, one black box at a time; with Alt or Shift it opens every claim under it */ window.scrollBy(0, row.getBoundingClientRect().top - before); };
    body.append(h('button', { type: 'button', class: 'pl-rail', tabindex: -1, 'aria-hidden': 'true', title: T.fold, onclick: () => { flip(); if (row.getBoundingClientRect().top < -1) c.scrollIntoView(); } }));
    row.addEventListener('click', (e) => { if (e.target.closest('button, a')) return; flip(e.altKey || e.shiftKey); });
    row.addEventListener('keydown', (e) => { if (e.target === row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); flip(); } });
    target(c, `claim:${c.id}`, () => claimRef(c), { name: claim.querySelector('b')?.textContent || words(c.dataset.claim, 4), face: row });
  });
  // control bar: open the whole tree to one depth, or only where an answer is needed
  const setDepth = (d) => { st.depth = d; st.needs = false; all.forEach((c) => setOpen(c, +c.dataset.l <= d)); paint(); };
  const needsYou = () => { st.needs = true; st.depth = null; all.forEach((c) => setOpen(c, false)); all.filter(ownAsk).forEach(openPath); paint(); };
  const nAsk = $$('doc-ask', el).length;
  const sticky = () => { const walk = (c, top) => { const row = c.querySelector(':scope > .pl-row'); row.style.setProperty('--top', top + 'px'); if (c.classList.contains('open')) claimKids(c).forEach((k) => walk(k, top + row.offsetHeight)); }; claimKids(el).forEach((c) => walk(c, 0)); };
  /* ubc: how much the outline shows: the names, then each concept with its explanation, then every folded detail. The pressed step is the present state; a tap on one concept can leave no step pressed. */
  const steps = [['names', 0, 'M3 4h10M3 8h10M3 12h10'], ['gist', 1, 'M3 3h10M6 6.500h7M3 10h10M6 13.500h7'], ...(deep > 1 ? [['full', deep, 'M3 2.500h10M6 5.250h7M9 8h4M9 10.750h4M6 13.500h7']] : [])].map(([k, d, path]) => {
    const b = h('button', { type: 'button', title: T[k + 'Title'], onclick: () => { depthBox.classList.add('ready'); const before = b.getBoundingClientRect().top; folds.forEach((x) => { x.open = d >= deep; }); setDepth(d); keep(); scrollBy(0, b.getBoundingClientRect().top - before); } }, svg('svg', { viewBox: '0 0 16 16', class: 'nw-i', 'aria-hidden': 'true' }, svg('path', { d: path })), h('span', null, T[k])); b._depth = d; return b; });
  const depthBox = h('div', { class: 'pl-depth', role: 'group', 'aria-label': T.depth }, steps);
  const placeThumb = () => {
    const active = steps.find((b) => b.getAttribute('aria-pressed') === 'true');
    if (active && active.offsetWidth) {
      depthBox.style.setProperty('--thumb-x', `${active.offsetLeft}px`);
      depthBox.style.setProperty('--thumb-w', `${active.offsetWidth}px`);
      depthBox.dataset.thumb = 'on';
    } else {
      delete depthBox.dataset.thumb;
    }
  };
  folds.forEach((x) => x.addEventListener('toggle', () => paint()));
  function paint() {
    all.forEach((c) => { const meta = c.querySelector(':scope > .pl-row > .pl-meta'); meta.querySelector('.pl-bdg')?.remove(); const asks = $$('doc-ask', c), test = c.querySelector('doc-ask[test]'); if (asks.length) meta.prepend(h('span', { class: 'pl-bdg' + (ownAsk(c) ? '' : ' deep') }, asks.length > 1 ? (test ? T.questions : T.decisions) : test ? T.question : T.decision)); });
    sticky();
    const at = (d) => all.every((c) => c.classList.contains('open') === (+c.dataset.l <= d)) && (d === 0 || folds.every((x) => x.open === (d >= deep)));
    steps.forEach((b) => b.setAttribute('aria-pressed', String(at(b._depth))));
    placeThumb();
  }
  new ResizeObserver(() => { sticky(); placeThumb(); }).observe(el);
  document.fonts?.ready.then(placeThumb);
  // a call row opens the code claim that sits under the same claim (matched by at="path:line")
  el.addEventListener('click', (e) => { const r = e.target.closest?.('.cl-row'); if (!r) return; const loc = r.querySelector('.cl-loc')?.textContent.trim(); const host = e.composedPath().find((n) => n.tagName === 'DOC-CLAIM');   /* the row may already be redrawn, so read the path, not the DOM */ const t = loc && host && claimKids(host).find((k) => k.getAttribute('at') === loc); if (!t) return; setOpen(t, true); paint(); t.classList.add('flash'); setTimeout(() => t.classList.remove('flash'), 1000); t.scrollIntoView({ block: 'nearest', behavior: scrollPace() }); });
  // a link (or the contents list) to something inside a closed claim opens the way to it first
  el._reveal = (t) => { const c = t.closest('doc-claim'); if (!c || !el.contains(c)) return; st.depth = null; st.needs = false; openPath(t === c ? c.parentElement.closest('doc-claim') || c : c); if (t === c) setOpen(c, true); paint(); keep(); };
  /* ubc: each link to a claim shows on that claim as a link back, so every relation can be followed in both directions */
  const back = all.map((c) => [c, [...new Set($$(`a[href="#${CSS.escape(c.id)}"]`, el).map((a) => a.closest('doc-claim')).filter((s) => s && s !== c && !c.contains(s) && !s.contains(c)))]]);
  back.forEach(([c, from]) => { if (from.length) c.querySelector(':scope > .pl-body').append(h('p', { class: 'pl-back' }, T.linkedFrom + ': ', from.map((s, i) => [i ? ', ' : '', h('a', { href: '#' + s.id }, s.querySelector(':scope > .pl-row b')?.textContent || words(s.dataset.claim, 5))]))); });
  el.prepend(h('div', { class: 'pl-tools' }, depthBox));
  const d0 = el.getAttribute('open'); if (S.open[pk]) { all.forEach((c) => setOpen(c, S.open[pk].includes(c.id))); paint(); } else if (d0 === 'needs') needsYou(); else setDepth(d0 == null ? 0 : Math.max(0, Math.min(maxL, +d0 || 0)));
});

/* ── doc-quote (provenance) ───────────────────────── */
define('doc-quote', (el) => {
  const via = el.getAttribute('via') || 'source'; const from = el.getAttribute('from'); const at = el.getAttribute('at'); const href = el.getAttribute('href'); const role = el.getAttribute('role');
  const body = h('div', { class: 'q-body' }); while (el.firstChild) body.append(el.firstChild);
  const viaTxt = { prompt: 'prompt', slack: 'slack', github: 'github', pr: 'PR', transcript: role || 'transcript', doc: 'doc', tools: 'tools', email: 'email', meeting: 'meeting' }[via] || via;
  el.append(h('div', { class: 'q-head' }, h('span', { class: 'q-via' }, viaTxt), from ? h('span', { class: 'q-from' }, from) : null, el.getAttribute('where') ? h('span', null, el.getAttribute('where')) : null, h('span', { class: 'q-at' }, href ? h('a', { href, target: '_blank', rel: 'noopener' }, at || 'link ↗') : (at || ''))), body);
  if (via === 'tools') { body.style.cssText = 'font:var(--fw-text) var(--fs-code)/var(--lh-text) var(--mono);color:var(--ink-2);padding:7px 14px'; }
});

/* ── doc-ask ──────────────────────────────────────── */
function nameFields(ask) {
  const question = ask.querySelector(':scope > p, :scope > h3, :scope > h4');
  if (!question) return;
  question.id ||= `${ask.id || 'ask' + $$('doc-ask').indexOf(ask)}-q`;
  $$('textarea, select', ask).forEach((field) => {
    if (field.labels.length || field.hasAttribute('aria-label') || field.hasAttribute('aria-labelledby')) return;
    const left = field.closest('ul.match > li')?.querySelector(':scope > .m-left');
    field.setAttribute('aria-labelledby', left ? `${question.id} ${left.id}` : question.id);
  });
}
define('doc-ask', (el) => {
  el._sig = sigOf(el.innerHTML);   // ubc: before the page changes the markup
  if (el.getAttribute('q') && !el.querySelector(':scope > p')) el.prepend(h('p', null, el.getAttribute('q')));
  $$('label', el).forEach((lab) => { const inp = lab.querySelector(':scope > input[type=radio], :scope > input[type=checkbox]'); if (!inp) return; const span = h('span'); [...lab.childNodes].forEach((n) => { if (n !== inp) span.append(n); }); lab.append(span); });
  $$('input[type=range]', el).forEach((r) => { if (r.parentElement.classList.contains('range-row')) return; const row = h('div', { class: 'range-row' }); r.replaceWith(row); row.append(h('span', null, r.min || '0'), r, h('span', null, r.max || '100'), h('output', null, r.value)); });
  $$('ol.rank', el).forEach((ol) => { let drag = null; $$(':scope > li', ol).forEach((li) => { li.draggable = true; const item = li.textContent.trim().replace(/\s+/g, ' '); if (!li.dataset.value) li.dataset.value = li.textContent.trim(); li.append(h('button', { type: 'button', 'aria-label': T.moveUp.replace('{item}', item), onclick: (e) => { e.preventDefault(); if (ol.classList.contains('locked')) return; li.previousElementSibling && ol.insertBefore(li, li.previousElementSibling); ol.dataset.moved = '1'; onFormChange(); } }, '↑'), h('button', { type: 'button', 'aria-label': T.moveDown.replace('{item}', item), onclick: (e) => { e.preventDefault(); if (ol.classList.contains('locked')) return; li.nextElementSibling && ol.insertBefore(li.nextElementSibling, li); ol.dataset.moved = '1'; onFormChange(); } }, '↓'), h('span', { class: 'grip', 'aria-hidden': 'true' }, '⋮⋮'));
    li.addEventListener('dragstart', (e) => { if (ol.classList.contains('locked')) { e.preventDefault(); return; } drag = li; li.classList.add('dragging'); }); li.addEventListener('dragend', () => { li.classList.remove('dragging'); drag = null; ol.dataset.moved = '1'; onFormChange(); }); li.addEventListener('dragover', (e) => { e.preventDefault(); if (!drag || drag === li) return; const r = li.getBoundingClientRect(); ol.insertBefore(drag, (e.clientY - r.top) > r.height / 2 ? li.nextSibling : li); }); }); });
  /* ubc: an option with a text field: <textarea name="next.own"> belongs to the option "own" of "next". The text chooses the option, and it counts only while the option is chosen. */
  $$('textarea[name]', el).forEach((ta) => { const r = ownOf(ta), lab = r?.closest('label'); if (!r) return; const box = h('div', { class: 'nw-own' }); lab.before(box); box.append(lab, ta); ta.addEventListener('focus', () => { if (r.checked) return; r.checked = true; onFormChange(); }); lab.addEventListener('click', (e) => { if (e.detail) setTimeout(() => ta.focus()); }); });
  el.addEventListener('input', onFormChange); el.addEventListener('change', onFormChange);
  target(el, 'ask:' + el.id, () => `${T.question} “${words(askQ(el, 0), 8)}”`, { name: T.question });   // ubc: a question and a choice take a comment like any other block
  if (!isTest(el)) { nameFields(el); return; }
  /* ubc: a question. <ul class="match" data-options="a|b|c"><li data-ok="b">text</li> becomes one select for each line; the Check row comes before the explanation. */
  $$('ul.match', el).forEach((ul) => {
    const opts = (ul.dataset.options || '').split('|').map((x) => x.trim()).filter(Boolean);
    $$(':scope > li', ul).forEach((li, i) => {
      const name = `${ul.dataset.name || el.id}.${i + 1}`;
      const left = h('span', { class: 'm-left', id: `${name}-left` });
      left.append(...li.childNodes);
      li.dataset.left = left.textContent.trim().replace(/\s+/g, ' ');
      li.append(left, h('select', { name, 'data-ok': li.dataset.ok }, h('option', { value: '' }, T.choose), opts.map((o) => h('option', null, o))));
    });
  });
  nameFields(el);
  const rowEl = h('div', { class: 't-row' }, h('button', { class: 'nw-btn primary t-check', type: 'button', disabled: true, onclick: () => { if (S.checked[el.id]) return; S.checked[el.id] = { ok: testGrade(el), t: Date.now(), sig: el._sig }; onFormChange(); } }, testAuto(el) ? T.check : el.querySelector('.reveal') ? T.reveal : T.done), h('span', { class: 't-verdict', role: 'status' }));
  const after = el.querySelector(':scope > .why, :scope > .reveal'); if (after) el.insertBefore(rowEl, after); else el.append(rowEl);
});

/* ── generic: [data-ref] outside mocks, tables ── */
function upgradeWithin(root) { $$('doc-code, doc-flow, doc-seq, doc-schema, doc-tree, doc-calls, doc-mock, doc-shot, doc-quote, doc-note, doc-aside, doc-contrast, doc-example', root).forEach((el) => { const d = defs.find(([t]) => t === el.tagName.toLowerCase()); if (d && !el._nw) { el._nw = true; d[1](el); } }); }

