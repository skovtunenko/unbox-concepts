/* ── doc-seq ──────────────────────────────────────── */
define('doc-seq', (el) => {
  const m = NW.parseSeq(srcOf(el)); errBox(el, m.errors, 'doc-seq');
  const n = m.actors.length; const wrapA = (t) => t.length > 18 && /[\s/]/.test(t) ? (() => { const mid = Math.round(t.length / 2); let at = -1; for (let d = 0; d < mid; d++) { if (/[\s/]/.test(t[mid - d])) { at = mid - d; break; } if (/[\s/]/.test(t[mid + d])) { at = mid + d; break; } } return at > 0 ? [t.slice(0, at + (t[at] === ' ' ? 0 : 1)).trim(), t.slice(at + 1).trim()] : [t]; })() : [t];
  m.actors.forEach((a) => { a.lines = wrapA(a.label); });
  const COL = clamp(Math.ceil(Math.max(...m.actors.map((a) => Math.max(...a.lines.map((l) => l.length)) * 7.4 + 44))), 112, 240), PAD = 24, TOP = 20, AH = m.actors.some((a) => a.lines.length > 1) ? 44 : 34;
  const X = (id) => PAD + m.actors.findIndex((a) => a.id === id) * COL + COL / 2;
  let W = PAD * 2 + n * COL; let y = TOP + AH + 18; let maxRight = 0;
  const root = svg('svg', { class: 'nw seq', xmlns: SVGNS }); root.append(arrowDefs());
  const lifeG = svg('g'); root.append(lifeG);
  const wrapTxt = (t, max = 26) => { const out = []; let cur = ''; t.split(/\s+/).forEach((w) => { if ((cur + ' ' + w).trim().length > max && cur) { out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }); if (cur) out.push(cur); return out; };
  m.steps.forEach((s, i) => {
    if (s.kind === 'div') { root.append(svg('g', { class: 'sdiv' }, svg('line', { x1: PAD - 10, x2: W - PAD + 10, y1: y + 10, y2: y + 10 }), s.text ? svg('text', { x: W / 2, y: y + 4 }, s.text) : null)); y += 34; return; }
    if (s.kind === 'note') { const xs = s.over.map(X); let cx = (Math.min(...xs) + Math.max(...xs)) / 2; const lines = wrapTxt(s.text, 30); const bw = Math.max(120, Math.min(220, Math.max(...lines.map((l) => l.length)) * 6.6 + 20), Math.abs(Math.max(...xs) - Math.min(...xs)) + 40); const bh = 12 + lines.length * 15; cx = clamp(cx, bw / 2 + 6, W - bw / 2 - 6); const g = svg('g', { class: 'snote' }, svg('rect', { x: cx - bw / 2, y, width: bw, height: bh })); lines.forEach((l, k) => g.append(svg('text', { x: cx, y: y + 13 + k * 15 }, l))); root.append(g); y += bh + 14; return; }
    const x1 = X(s.from), x2 = X(s.to); const self = s.from === s.to; const left = self && m.actors.findIndex((a) => a.id === s.from) === n - 1 && n > 1; const lines = s.text ? wrapTxt(s.text, self ? 24 : Math.max(16, Math.abs(x2 - x1) / 6.3)) : [];
    const cls = ['msg', s.dash && 'reply', s.mark].filter(Boolean).join(' '); const mk = s.mark === 'new' ? 'nw-arr-new' : s.mark === 'gone' ? 'nw-arr-gone' : 'nw-arr';
    const g = svg('g', { class: cls });
    const textH = lines.length * 14; lines.forEach((l, k) => { g.append(svg('text', { x: self ? (left ? x1 - 40 : x1 + 40) : (x1 + x2) / 2, y: y + k * 14 + 4, style: self ? `text-anchor:${left ? 'end' : 'start'}` : null }, l)); maxRight = Math.max(maxRight, self ? (left ? 0 : x1 + 40 + l.length * 6.8) : (x1 + x2) / 2 + l.length * 3.4); });
    const ay = y + textH + 3;
    if (self) { const d = left ? -1 : 1; g.append(svg('path', { d: `M${x1},${ay} L${x1 + 30 * d},${ay} L${x1 + 30 * d},${ay + 18} L${x1 + 2 * d},${ay + 18}`, 'marker-end': `url(#${mk})` })); }
    else g.append(svg('path', { d: `M${x1},${ay} L${x2 + (x2 > x1 ? -2 : 2)},${ay}`, 'marker-end': `url(#${mk})` }));
    if (s.lost) g.append(svg('text', { x: x2, y: ay + 1, style: 'fill:var(--red);font-weight:var(--fw-title)' }, '✕'));
    g.append(svg('rect', { x: Math.min(x1, x2) - 4, y: y - 8, width: Math.abs(x2 - x1) + 8 || 60, height: textH + 30, fill: 'transparent', stroke: 'none' }));
    g.dataset.step = String(m.steps.slice(0, i + 1).filter((x) => x.kind === 'msg').length); root.append(g);
    const key = `seq:${el.id || $$('doc-seq').indexOf(el)}:${i}`; target(g, key, () => `${secLabel(el)} › sequence › ${s.from} → ${s.to}${s.text ? ': ' + words(s.text, 6) : ''}`, { name: s.text ? words(s.text, 5) : `${s.from} → ${s.to}` });
    y += textH + (self ? 34 : 20);
  });
  const H = y + 16; W = Math.max(W, Math.ceil(maxRight + 16)); $$('.sdiv line', root).forEach((l) => l.setAttribute('x2', W - PAD + 10));
  m.actors.forEach((a) => { const x = X(a.id); lifeG.append(svg('line', { class: 'life', x1: x, x2: x, y1: TOP + AH, y2: H - 8 })); const tw = Math.max(80, Math.min(COL - 10, Math.max(...a.lines.map((l) => l.length)) * 7.4 + 24)); const ag = svg('g', { class: 'actor', 'data-group': a.group || null }, svg('rect', { x: x - tw / 2, y: TOP, width: tw, height: AH, rx: 6 })); a.lines.forEach((l, k) => ag.append(svg('text', { x, y: TOP + AH / 2 + (k - (a.lines.length - 1) / 2) * 14 }, l))); lifeG.append(ag); });
  root.setAttribute('viewBox', `0 0 ${W} ${H}`); root.setAttribute('width', W); root.setAttribute('height', H);
  $$(':scope > script', el).forEach((s) => s.remove()); [...el.childNodes].forEach((n) => { if (n.nodeType === 3) n.remove(); });
  const frame = h('div', { class: 'fig-frame' }); frame.append(root);
  el.prepend(el.getAttribute('label') ? h('div', { class: 'mk-label' }, el.getAttribute('label')) : '', frame, el.getAttribute('caption') ? h('div', { class: 'fig-cap', html: capHtml(el.getAttribute('caption')) }) : '');
  const dash = m.steps.some((step) => step.dash) && el.getAttribute('dash');
  root.classList.toggle('dashed', !!dash);
  drawKey(el, root, dash ? [[lineSign('dash'), dash]] : []);
  if (W > 760) el.classList.add('wide');
  fitFigure(frame, root, W);
});

/* ── doc-schema ───────────────────────────────────── */
/** A schema is text, in whatever language states it best (TypeScript, SQL, proto, JSON Schema…). It reads like a code block, and the reader can edit it. */
define('doc-schema', (el) => {
  const code = defs.find(([t]) => t === 'doc-code')[1];
  const raw = srcOf(el); const isDiff = el.hasAttribute('diff');
  const base = isDiff ? raw.split('\n').filter((l) => !/^(-|@@)/.test(l)).map((l) => (/^[+ ]/.test(l) ? l.slice(1) : l)).join('\n') : raw;   // what the reader edits: the proposed side
  const id = el.id || 'schema-' + $$('doc-schema').indexOf(el); const file = el.getAttribute('file'); const label = el.getAttribute('title') || file || 'schema';
  const pins = $$(':scope > doc-pin', el); el.replaceChildren();
  let cur = S.drafts[id] ?? base, editing = false;
  const btn = (txt, fn, cls = '') => h('button', { class: 'nw-btn ' + cls, style: 'padding:5px 9px', onclick: fn }, txt);
  const revert = () => btn('Revert', () => { cur = base; delete S.drafts[id]; editing = false; render(); save(); }, 'danger');
  const render = () => {
    const changed = cur !== base; const c = h('doc-code', { id: id + '-text' }); c._nw = true;
    if (editing) {
      const ta = h('textarea', { class: 'c-edit', spellcheck: 'false', 'aria-label': label }); ta.value = cur;
      const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 4, window.innerHeight * .7) + 'px'; };
      ta.addEventListener('input', () => { cur = ta.value; if (cur === base) delete S.drafts[id]; else S.drafts[id] = cur; fit(); save(); });
      c.append(h('div', { class: 'c-head' }, h('span', { class: 'c-file' }, label), h('span', { class: 'c-lang' }, el.getAttribute('lang') || ''), btn('Done', () => { editing = false; render(); })), ta);
      el.replaceChildren(c); requestAnimationFrame(fit); setTimeout(() => ta.focus({ preventScroll: true }), 0); return;
    }
    ['lang', 'caption', 'wrap'].forEach((k) => { if (el.hasAttribute(k)) c.setAttribute(k, el.getAttribute(k)); });
    if (changed) { c.setAttribute('title', label); c.setAttribute('diff', ''); }
    else { ['file', 'lines', 'start', 'sha', 'hl'].forEach((k) => { if (el.hasAttribute(k)) c.setAttribute(k, el.getAttribute(k)); }); if (!file) c.setAttribute('title', label); if (isDiff) c.setAttribute('diff', ''); }
    c.append(h('script', { type: 'text/plain' }, changed ? NW.diffLines(base, cur).map((x) => x.t + x.s).join('\n') : raw)); if (!changed) c.append(...pins.map((p) => p.cloneNode(true)));
    code(c);
    c.querySelector('.c-head').append(changed ? h('span', { class: 'c-edited' }, '✎ edited') : '', btn('Edit', () => { editing = true; render(); }), changed ? revert() : '');
    el.replaceChildren(c);
  };
  el._diff = () => (cur !== base ? { label, diff: NW.unifiedDiff(base, cur, label) } : null);
  el._reset = () => { cur = base; editing = false; render(); };
  render();
});

/* ── doc-calls (call-tree diff) ───────────────────── */
define('doc-calls', (el) => {
  const m = NW.parseCalls(srcOf(el)); errBox(el, m.errors, 'doc-calls');
  const cid = el.id || 'calls' + $$('doc-calls').indexOf(el);
  const templates = new Map(); $$(':scope > template[for]', el).forEach((t) => { const n = m.find(t.getAttribute('for')); if (n) templates.set(n, t); });
  const excerpts = {}; $$(':scope > script[data-excerpt]', el).forEach((sc) => { excerpts[sc.dataset.excerpt] = { text: NW.util.dedent ? sc.textContent.replace(/^\n/, '') : sc.textContent, start: +sc.dataset.start || 1, sha: sc.dataset.sha || '' }; sc.remove(); });
  const excerptFor = (n) => n.loc && (excerpts[n.loc] || excerpts[n.file + ':' + n.line] || null);
  const hasCtx = (n) => templates.get(n) || excerptFor(n);
  $$(':scope > script', el).forEach((s) => s.remove()); [...el.childNodes].forEach((n) => { if (n.nodeType === 3) n.remove(); });
  const compact = el.hasAttribute('compact');
  const strikeKey = (n) => `calls:${cid}:${n.id}`;
  const path = (n) => { const p = []; for (let x = n; x; x = x.parent) p.unshift(n === x ? x.name : x.name.replace(/\(.*\)$/, '()')); return p.join(' › '); };
  const label = (n) => [secLabel(el), 'calls' + (el.getAttribute('title') ? ' “' + el.getAttribute('title') + '”' : ''), path(n) + (n.loc ? ' · ' + n.loc : '')].filter(Boolean).join(' › ');
  const struck = (n) => { for (let x = n; x; x = x.parent) if (S.strikes[strikeKey(x)]) return true; return false; };
  // files touched: derived from + / - / ~ rows with a file
  // a file is touched when a row modifies it: ~ / − rows, + rows that define a new symbol, or + rows whose file already
  // hosts a new/modified symbol (an edit inside a file we are already writing). A + edge to an existing symbol in an
  // untouched file is "called into", not touched — that is the whole point of the tree.
  const touches = (n, touchedFiles) => n.file && !struck(n) && (n.mark === '~' || n.mark === '-' || (n.mark === '+' && (n.isNew || touchedFiles.has(n.file))));
  const fileRows = () => { const owned = new Set(); m.walk((n) => { if (n.file && !struck(n) && (n.mark === '~' || n.mark === '-' || (n.mark === '+' && n.isNew))) owned.add(n.file); });
    const f = {}; m.walk((n) => { if (touches(n, owned)) { (f[n.file] ||= { new: false }); if (n.isNew && n.mark === '+' && !m.nodes.some((o) => o.file === n.file && (o.mark === '~' || o.mark === '-' || o.mark === ' '))) f[n.file].new = true; } }); return f; };
  const rows = h('div', { class: 'cl-rows' });
  const head = h('div', { class: 'cl-head' });
  const filesBox = el.hasAttribute('files') ? h('div', { class: 'cl-files' }) : null;
  const glyph = (n) => { const bits = []; for (let x = n; x.parent; x = x.parent) { const sibs = x.parent.children; bits.unshift(x === sibs[sibs.length - 1] ? (x === n ? '└─ ' : '   ') : (x === n ? '├─ ' : '│  ')); } return bits.join(''); };
  let open = null;
  const render = () => {
    rows.innerHTML = '';
    m.roots.forEach((root, ri) => {
      if (ri) rows.append(h('div', { class: 'cl-sep' }));
      const walk = (n) => {
        const isStruck = struck(n); const self = !!S.strikes[strikeKey(n)];
        if (compact && n.mark === ' ' && !n.gap && !n.children.some((c) => c.mark !== ' ' || c.children.length)) return;
        const row = h('div', { class: ['cl-row', 'm-' + (n.mark === ' ' ? 'ctx' : n.mark === '+' ? 'add' : n.mark === '-' ? 'rem' : n.mark === '~' ? 'mod' : 'ask'), 'k-' + n.kind, isStruck && 'struck', n.gap && 'gap', open === n && 'open'].filter(Boolean).join(' '), 'data-id': n.id });
        row.append(h('span', { class: 'cl-rail' }, self ? '✕' : n.mark === ' ' ? '·' : n.mark === '-' ? '−' : n.mark));
        row.append(h('span', { class: 'cl-tg' }, glyph(n)));
        const nm = h('span', { class: 'cl-nm' + (n.isNew ? ' new' : '') }, n.name); row.append(nm);
        if (n.note) row.append(h('span', { class: 'cl-note' }, n.note));
        if (n.loc) row.append(h('span', { class: 'cl-loc' }, n.loc));
        const tpl = templates.get(n); const exc = excerptFor(n); if (tpl || exc) row.classList.add('has-detail');
        const acts = h('span', { class: 'cl-acts' });
        target(row, `calls:${cid}:${n.id}`, () => label(n), { name: n.name, go: !!(tpl || exc) });
        const doStrike = (ev) => { ev?.stopPropagation(); if (self) { delete S.strikes[strikeKey(n)]; save(); render(); return; } const before = fileRows(); const reason = '';   /* no dialog: the artifact viewer blocks prompt(); the reader gives a reason with the row's comment */ S.strikes[strikeKey(n)] = { label: `${path(n)}${n.loc ? ' · ' + n.loc : ''}`, reason: reason.trim(), t: Date.now() }; const after = fileRows(); S.strikes[strikeKey(n)].drops = Object.keys(before).filter((f) => !after[f]); save(); render(); };
        if (n.mark !== ' ' && !n.gap) acts.append(h('button', { class: 'x', onclick: doStrike }, self ? 'restore' : '⊘ strike'));
        row.append(acts);
        if (!n.gap) row.addEventListener('click', (ev) => { if (ev.target.closest('.cl-acts')) return; if (tpl || exc) { open = open === n ? null : n; render(); } else { row.classList.add('cl-flash'); setTimeout(() => row.classList.remove('cl-flash'), 500); } $$('.cl-row.sel', rows).forEach((r) => r.classList.remove('sel')); rows.querySelector(`.cl-row[data-id="${n.id}"]`)?.classList.add('sel'); });   // a tapped row keeps its actions showing: touch screens have no hover
        rows.append(row);
        if (open === n && (tpl || exc)) {
          const det = h('div', { class: 'cl-det', style: `--d:${n.depth}` });
          if (exc) {
            // code excerpt: file · line header, ±N lines, target line highlighted
            const lines = exc.text.replace(/\n$/, '').split('\n'); const target = +n.line;
            const hd = h('div', { class: 'cl-ex-hd' }, h('span', { class: 'cl-ex-path' }, n.file), h('span', { class: 'cl-ex-kind' }, 'code'), h('span', { class: 'cl-ex-range' }, `L${exc.start}–${exc.start + lines.length - 1}${exc.sha ? ' @ ' + exc.sha : ''}`), n.note ? h('span', { class: 'cl-ex-note' }, n.note) : null);
            const lang = (n.file.match(/\.(\w+)$/) || [])[1] || 'plain';
            // an excerpt that starts mid block-comment: leading " * " lines up to the closing "*/" are comment, not code
            let lead = 0; if (/^\s*\*/.test(lines[0]) && !/^\s*\*\//.test(lines[0])) { while (lead < lines.length && /^\s*\*/.test(lines[lead])) { lead++; if (/\*\//.test(lines[lead - 1])) break; } }
            const hl = [...lines.slice(0, lead).map((l) => `<span class="tk-c">${esc(l)}</span>`), ...NW.highlight(lines.slice(lead).join('\n'), lang).split('\n')];
            const tb = h('table', { class: 'cl-ex' }, h('tbody', null, lines.map((ln, i) => { const no = exc.start + i; return h('tr', { class: no === target ? 'hl' : '' }, h('td', { class: 'ln' }, String(no)), h('td', { class: 'src', html: hl[i] || ' ' })); })));
            det.append(hd, h('div', { class: 'cl-ex-body' }, tb));
          }
          if (tpl) det.append(tpl.content.cloneNode(true));
          rows.append(det); requestAnimationFrame(() => upgradeWithin(det));
        }
        n.children.forEach(walk);
      };
      walk(root);
    });
    head.innerHTML = ''; head.append(h('span', { class: 'cl-kind' }, 'calls'), el.getAttribute('title') ? h('span', { class: 'cl-title' }, el.getAttribute('title')) : '');
    if (filesBox) { const f = fileRows(); filesBox.innerHTML = ''; filesBox.append(h('div', { class: 'cl-files-h' }, 'files touched')); Object.entries(f).sort(([a], [b]) => a.localeCompare(b)).forEach(([file, v]) => { const i = file.lastIndexOf('/'); filesBox.append(h('div', { class: 'cl-file' + (v.new ? ' new' : ' mod') }, h('span', { class: 'mk' }, v.new ? '+' : '~'), h('span', { class: 'nm' }, h('i', null, i >= 0 ? file.slice(0, i + 1) : ''), file.slice(i + 1)))); }); }
  };
  render();
  const body = filesBox ? h('div', { class: 'cl-split' }, rows, filesBox) : rows;
  el.prepend(head, body, el.getAttribute('caption') ? h('div', { class: 'fig-cap' }, el.getAttribute('caption')) : '');
  el._reset = () => { open = null; render(); };
  if (m.nodes.some((n) => (n.name.length + (n.note || '').length) > 70) || filesBox) el.classList.add('wide');
});

