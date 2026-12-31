/* ── doc-tree ─────────────────────────────────────── */

/* ── doc-machine ──────────────────────────────────── */
define('doc-machine', (el) => {
  const m = NW.parseMachine(srcOf(el)); errBox(el, m.errors, 'doc-machine');
  const name = el.getAttribute('name') || m.name || el.id || 'machine' + $$('doc-machine').indexOf(el); m.name = name;
  const title = el.getAttribute('label') || el.getAttribute('title') || name.replace(/[_-]+/g, ' ');
  $$(':scope > script', el).forEach((x) => x.remove()); [...el.childNodes].forEach((n) => { if (n.nodeType === 3) n.remove(); });
  const FINAL = (id) => m.states[id]?.final;
  let cur = m.initial, n = 0, lastEv = -1; const log = []; const been = new Set([cur]);
  const evNames = [...new Set(m.events.map((e) => e.ev))];
  // three views. default: the diagram, a one-line “now”, and the screen for that state. blocks: a row of state cards. graph: the diagram with an event bar and a path.
  const view = el.hasAttribute('blocks') ? 'blocks' : el.hasAttribute('graph') ? 'graph' : 'clean'; const simple = view === 'blocks'; m.short = view === 'clean';
  const screens = $$(':scope > [data-state]', el);
  // ── svg (built per direction; LR on wide frames, TB on phones) ──
  let lay, root, edgeEls = [], nodeEls = {}, curDir = null;
  const headOf = (e) => (e.mark === 'new' ? 'nw-arr-new' : e.mark === 'gone' ? 'nw-arr-gone' : 'nw-arr');
  const build = (dir) => {
    const drawn = root; lay = NW.layoutMachine(m, dir); curDir = dir;
    root = svg('svg', { class: 'nw machine', xmlns: SVGNS, viewBox: `0 0 ${lay.W} ${lay.H}`, width: lay.W, height: lay.H, role: 'group', 'aria-label': el.getAttribute('label') || el.getAttribute('caption') }); root.append(arrowDefs());
    const edgeG = svg('g'), nodeG = svg('g'); root.append(edgeG, nodeG);
    const pos = lay.pos, NWID = lay.NW, NH = lay.NH;
    edgeEls = m.events.map((e, ei) => {
      const g = svg('g', { class: 'tr' + (e.mark ? ' ' + e.mark : ''), 'data-ev': e.ev, 'data-from': e.from }); const txt = m.short ? (e.label || e.ev) : e.ev + (e.label ? ' · ' + e.label : '');
      const [x1, y1] = pos[e.from], [x2, y2] = pos[e.to]; let d, lx, ly, anchor = 'middle';
      const anti = m.events.some((o, oi) => oi !== ei && o.from === e.to && o.to === e.from); const dup = m.events.filter((o) => o.from === e.from && o.to === e.to).indexOf(e);
      if (e.from === e.to) { d = `M${x1 + NWID - 20},${y1} C${x1 + NWID + 10},${y1 - 34} ${x1 + NWID + 40},${y1 + 10} ${x1 + NWID},${y1 + NH / 2 - 4}`; lx = x1 + NWID + 26; ly = y1 - 20; anchor = 'start'; }
      else if (y1 === y2) { const dir2 = x2 > x1 ? 1 : -1; const off = anti ? (dir2 > 0 ? -7 : 7) : 0; const sx = dir2 > 0 ? x1 + NWID : x1, tx = dir2 > 0 ? x2 - 2 : x2 + NWID + 2; if (Math.abs(x2 - x1) > NWID + lay.GX + 10) { const arc = 34 + dup * 12; d = `M${x1 + NWID / 2},${y1} C${x1 + NWID / 2},${y1 - arc} ${x2 + NWID / 2},${y2 - arc} ${x2 + NWID / 2},${y2 - 2}`; lx = (x1 + x2 + NWID) / 2; ly = y1 - arc * 0.75 - 6; } else { d = `M${sx},${y1 + NH / 2 + off} L${tx},${y2 + NH / 2 + off}`; lx = (sx + tx) / 2; ly = y1 + NH / 2 + off + (off <= 0 ? -9 : 12); } }
      else if (x1 === x2) { const down = y2 > y1; const off = anti ? (down ? 16 : -16) : 0; if (Math.abs(y2 - y1) > NH + lay.GY + 10) { const arc = 30 + dup * 12; d = `M${x1 + (down ? NWID : 0)},${y1 + NH / 2} C${x1 + (down ? NWID + arc : -arc)},${y1 + NH / 2} ${x2 + (down ? NWID + arc : -arc)},${y2 + NH / 2} ${x2 + (down ? NWID + 2 : -2)},${y2 + NH / 2}`; lx = x1 + (down ? NWID + arc * 0.8 : -arc * 0.8); ly = (y1 + y2 + NH) / 2; anchor = down ? 'start' : 'end'; } else { d = `M${x1 + NWID / 2 + off},${down ? y1 + NH : y1} L${x2 + NWID / 2 + off},${down ? y2 - 2 : y2 + NH + 2}`; const leftSide = anti && !down; lx = x1 + NWID / 2 + off + (leftSide ? -8 : 8); ly = (y1 + y2 + NH) / 2; anchor = leftSide ? 'end' : 'start'; } }
      else if (lay.grid) { const down = y2 > y1, right = x2 > x1; const sx = x1 + NWID / 2, sy = down ? y1 + NH : y1, tx = right ? x2 - 2 : x2 + NWID + 2, ty = y2 + NH / 2; d = `M${sx},${sy} C${sx},${ty} ${sx + (tx - sx) * 0.35},${ty} ${tx},${ty}`; lx = sx + (tx - sx) * 0.45; ly = ty + (down ? 15 : -15); }   // leave from the top or bottom, arrive from the side
      else if (curDir === 'TB') { const down = y2 > y1; const sx = x1 + (x2 > x1 ? NWID - 24 : 24), tx = x2 + NWID / 2 + (x2 > x1 ? -30 : 30); const sy = down ? y1 + NH : y1, ty = down ? y2 - 2 : y2 + NH + 2; d = `M${sx},${sy} C${sx},${sy + (ty - sy) * 0.55} ${tx},${sy + (ty - sy) * 0.45} ${tx},${ty}`; lx = tx + (tx > sx ? 6 : -6); ly = ty - (down ? 22 : -22); anchor = tx > sx ? 'start' : 'end'; }
      else { const dir2 = x2 > x1 ? 1 : -1; const sx = dir2 > 0 ? x1 + NWID : x1, tx = dir2 > 0 ? x2 - 2 : x2 + NWID + 2; const sy = y1 + NH / 2 + (dup ? dup * 8 : 0), ty = y2 + NH / 2; d = `M${sx},${sy} C${sx + dir2 * 40},${sy} ${tx - dir2 * 40},${ty} ${tx},${ty}`; lx = (sx + tx) / 2 + (dir2 > 0 ? 6 : -6); ly = (sy + ty) / 2 + (ty > sy ? -8 : 10) + dup * 14; anchor = dir2 > 0 ? 'start' : 'end'; if (Math.abs(x2 - x1) > NWID + lay.GX + 10) { lx = (sx + tx) / 2; anchor = 'middle'; } }
      const tw = columnsOf(txt) * 6.4 + 10; g.append(svg('path', { d, 'marker-end': `url(#${headOf(e)})` }), svg('rect', { class: 'lbl', x: anchor === 'start' ? lx - 4 : anchor === 'end' ? lx - tw + 4 : lx - tw / 2, y: ly - 8, width: tw, height: 15, rx: 3 }), svg('text', { x: lx, y: ly, style: `text-anchor:${anchor}` }, txt));
      edgeG.append(g);
      const key = `machine:${name}:${e.from}-${e.ev}`; target(g, key, () => `${secLabel(el)} › ${title} › ${e.from} —${e.ev}→ ${e.to}`, { name: txt });
      return g;
    });
    nodeEls = {};
    m.order.forEach((id) => { const st = m.states[id]; const [x, y] = pos[id]; const g = svg('g', { class: 'st' + (st.final ? ' final' : '') + (st.mark ? ' ' + st.mark : ''), 'data-state': id, role: 'button', 'aria-label': st.label });
      g.append(svg('rect', { x, y, width: NWID, height: NH, rx: NH / 2 }), svg('text', { x: x + NWID / 2, y: y + NH / 2 }, st.label)); if (st.bind.say) g.append(svg('title', null, st.bind.say)); nodeG.append(g); nodeEls[id] = g;
      const key = `machine:${name}:${id}`; target(g, key, () => `${secLabel(el)} › ${title} › state “${st.label}”`, { name: st.label, go: true }); g.addEventListener('click', () => { if (id === cur) return; const e = m.events.find((x) => x.from === cur && x.to === id && x.mark !== 'gone'); if (e) api.fire(e.ev); else api.goto(id); }); });
    if (drawn?.isConnected) drawn.replaceWith(root); else { frame.innerHTML = ''; frame.append(root); } root.style.width = '';
  };
  // ── chrome ──
  const head = h('div', { class: 'mc-head' }, h('span', { class: 'mc-kind' }, T.stateMachine), h('span', { class: 'mc-title' }, title), h('span', { class: 'mc-meta' }), h('span', { class: 'mc-sp' }));
  const resetBtn = h('button', { class: 'mc-btn', onclick: () => api.reset() }, T.startOver); head.append(resetBtn);
  const say = h('div', { class: 'mc-say' }); const frame = h('div', { class: 'mc-fig' });
  const evRow = h('div', { class: 'mc-events' }, h('span', { class: 'lbl' }, T.sendEvent)); const evBtns = {}; evNames.forEach((ev) => { const b = h('button', { class: 'mc-ev', onclick: () => api.fire(ev) }, ev); evBtns[ev] = b; evRow.append(b); });
  evRow.append(h('span', { class: 'mc-hint' }, T.notLegal));
  const logBox = h('div', { class: 'mc-path' }); const now = h('div', { class: 'mc-now' });
  const cap = el.getAttribute('caption') ? h('div', { class: 'fig-cap' }, el.getAttribute('caption')) : null;
  const captionSaysHow = (el.getAttribute('caption') || '').toLowerCase().includes(T.tapState.toLowerCase());
  // ── simple view: one block per state; the current block's ways out are buttons ──
  const strip = h('div', { class: 'mc-strip' });
  const renderStrip = () => {
    strip.innerHTML = '';
    m.order.forEach((id) => {
      const st = m.states[id]; const here = id === cur; const outs = m.events.filter((e) => e.from === id && e.mark !== 'gone');
      const way = (e) => `${e.ev}${e.label ? ' · ' + e.label : ''} → ${m.states[e.to].label}`;
      const card = h('div', { class: ['mc-card', here && 'cur', been.has(id) && !here && 'been'].filter(Boolean).join(' '), 'data-state': id },
        h('div', { class: 'mc-name' }, st.label, here ? h('span', { class: 'mc-here' }, T.stateNow) : null),
        st.bind.say ? h('div', { class: 'mc-desc' }, st.bind.say) : null,
        h('div', { class: 'mc-outs' }, outs.length ? outs.map((e) => here
          ? h('button', { class: 'mc-go' + (e.mark === 'new' ? ' new' : ''), onclick: (ev) => { ev.stopPropagation(); api.fire(e.ev); } }, way(e))
          : h('span', { class: 'mc-to' + (e.mark === 'new' ? ' new' : '') }, way(e))) : h('span', { class: 'mc-to' }, T.stateEnd)));
      card.addEventListener('click', (ev) => { if (ev.target.closest('button') || here) return; const e = m.events.find((x) => x.from === cur && x.to === id && x.mark !== 'gone'); if (e) api.fire(e.ev); else api.goto(id); });
      target(card, `machine:${name}:${id}`, () => `${secLabel(el)} › ${title} › state “${st.label}”`, { name: st.label, go: !here });
      strip.append(card);
    });
  };
  if (simple) { head.innerHTML = ''; head.append(h('span', { class: 'mc-title' }, title), h('span', { class: 'mc-sp' }), resetBtn); el.append(head, strip, cap || ''); }
  else if (view === 'clean') { el.classList.add('clean'); el.append(el.getAttribute('label') || el.getAttribute('title') ? h('div', { class: 'mk-label' }, title) : '', frame, now, screens.length ? h('div', { class: 'mc-scr' }, screens) : '', cap || ''); }
  else el.append(head, say, frame, evRow, logBox, cap || '');
  const forced = el.getAttribute('dir'); const lrLay = NW.layoutMachine(m, 'LR');
  let least = 0;
  const cue = scrollCue(frame);
  const refit = () => {
    const avail = frame.clientWidth - 28;
    if (avail <= 0) return;
    least ||= readableScale($$('text', root));
    const want = forced || (!lrLay.grid && lrLay.W > avail / least ? 'TB' : 'LR');
    if (want !== curDir) {
      build(want);
      applyBind();
    }
    const sc = clamp(avail / lay.W, least, 1);
    root.style.width = (lay.W * sc) + 'px';
    cue();
  };
  if (!simple) {
    new ResizeObserver(refit).observe(frame);
    build(forced || 'LR');
  }
  if (view === 'clean') viewable(frame);
  // ── bindings ──
  const fields = new Map(); m.order.forEach((id) => (m.states[id].bind.set || []).forEach((kv) => { const k = kv.split('=')[0]; $$(`[data-field="${CSS.escape(k)}"]`).forEach((t) => { if (!fields.has(t)) fields.set(t, t.textContent); }); }));
  const codeBlocks = () => $$('doc-code'); const findCode = (spec) => { const [f, l] = spec.split(':'); const b = codeBlocks().find((c) => (c.getAttribute('file') || c.getAttribute('title') || '').endsWith(f) || (c.id && c.id === f)); return { block: b, line: +l }; };
  const applyBind = () => {
    const st = m.states[cur]; const b = st.bind;
    // shows/hide: any element with data-state inside the machine's scope, or ids named in shows
    m.order.forEach((id) => { const bb = m.states[id].bind; (bb.shows || []).forEach((sel) => { const t = document.querySelector(sel.startsWith('#') || sel.startsWith('.') ? sel : '#' + sel); if (t) t.hidden = id !== cur; }); });
    $$(`[data-state]`).forEach((t) => { if (t.matches('doc-machine') || t.closest('svg, .mc-strip')) return; const host = t.closest('doc-machine'); if (host && host !== el) return; const scope = t.dataset.machine; if (scope && scope !== name) return; t.hidden = t.dataset.state.split(/[\s,]+/).indexOf(cur) < 0; });
    // code line
    codeBlocks().forEach((c) => $$('tr.mc-cur', c).forEach((tr) => tr.classList.remove('mc-cur')));
    if (b.code) { const specs = [].concat(b.code); specs.forEach((spec) => { const { block, line } = findCode(spec); if (!block) return; const tr = block.querySelector(`td.ln[data-ln="${line}"]`)?.parentElement; if (tr) { tr.classList.add('mc-cur'); if (!block.hasAttribute('collapsed')) tr.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } }); }
    // seq step
    $$('doc-seq').forEach((sq) => { $$('g.msg', sq).forEach((g) => g.classList.remove('mc-cur', 'mc-past')); if (b.seq != null) { const stepN = +[].concat(b.seq)[0]; $$('g.msg', sq).forEach((g) => { const k = +g.dataset.step; if (k === stepN) g.classList.add('mc-cur'); else if (k < stepN) g.classList.add('mc-past'); }); } });
    // flow node
    $$('doc-flow').forEach((fl) => { $$('g.node', fl).forEach((g) => g.classList.toggle('mc-lit', b.node != null && [].concat(b.node).includes(g.dataset.node))); });
    // set field=value on payload/schema rows: <… data-field="Draft.status"> gets its text replaced
    m.order.forEach((id) => (m.states[id].bind.set || []).forEach((kv) => { const [k] = kv.split('='); $$(`[data-field="${CSS.escape(k)}"]`).forEach((t) => t.classList.remove('mc-set')); }));
    (b.set || []).forEach((kv) => { const i = kv.indexOf('='); const k = i < 0 ? kv : kv.slice(0, i), v = i < 0 ? '' : kv.slice(i + 1); $$(`[data-field="${CSS.escape(k)}"]`).forEach((t) => { if (i >= 0) t.textContent = v; t.classList.add('mc-set'); }); });
    if (simple) renderStrip(); else {
    now.replaceChildren(h('b', null, st.label), h('span', null, b.say || ''), captionSaysHow ? '' : h('i', null, T.tapState));
    // say
    say.innerHTML = ''; say.append(h('span', { class: 'now' }, T.stateNow), h('code', null, st.label), b.say ? ' — ' + b.say : (st.final ? ' — ' + T.stateFinal : ''));
    // header meta + events
    head.querySelector('.mc-meta').textContent = T.machineCount.replace('{n}', m.order.length).replace('{events}', m.events.length).replace('{step}', n);
    evNames.forEach((ev) => { const legal = m.events.some((e) => e.from === cur && e.ev === ev && e.mark !== 'gone'); evBtns[ev].disabled = !legal; });
    // svg classes
    m.order.forEach((id) => { const g = nodeEls[id]; g.classList.toggle('cur', id === cur); g.classList.toggle('been', been.has(id) && id !== cur); const e = m.events.find((x) => x.from === cur && x.to === id && x.mark !== 'gone'); g.classList.toggle('next', !!e); const t = g.querySelector('title'); if (e) { if (!t) g.append(svg('title', null, `${e.ev} →`)); else t.textContent = `${e.ev} →`; } else if (t) t.textContent = m.states[id].bind.say || ''; });
    edgeEls.forEach((g, i) => {
      const e = m.events[i];
      const can = e.from === cur && e.mark !== 'gone';
      const took = i === lastEv;
      g.classList.toggle('can', can);
      g.classList.toggle('took', took);
      g.querySelector('path').setAttribute('marker-end', `url(#${took ? 'nw-arr-took' : can ? 'nw-arr-can' : headOf(e)})`);
    });
    }
    el.dataset.state = cur;
  };
  const addLog = (ev, to) => { log.push({ n, ev, to }); logBox.innerHTML = ''; logBox.append(h('span', { class: 'lbl' }, T.statePath)); log.forEach((l, i) => { if (i) logBox.append(h('span', { class: 'ev' }, l.ev), h('span', { class: 'arr' }, '→')); logBox.append(h('b', { class: i === log.length - 1 ? 'cur' : '' }, l.to)); }); logBox.hidden = log.length < 2; };
  const api = {
    name, get state() { return cur; }, has: (id) => !!m.states[id],
    fire(ev, silent) { const e = m.events.find((x) => x.from === cur && x.ev === ev && x.mark !== 'gone'); if (!e) return false; lastEv = m.events.indexOf(e); cur = e.to; been.add(cur); n++; addLog(ev, m.states[cur].label); applyBind(); if (!silent) { onFormChange(); } return true; },
    goto(id, silent) { if (!m.states[id]) return; cur = id; been.add(id); lastEv = -1; n++; addLog('⤳', m.states[cur].label); applyBind(); if (!silent) onFormChange(); },
    reset(silent) { fields.forEach((orig, t) => { t.textContent = orig; t.classList.remove("mc-set"); }); cur = m.initial; n = 0; lastEv = -1; been.clear(); been.add(cur); log.length = 0; addLog('', m.states[cur].label); applyBind(); if (!silent) onFormChange(); },
    play(trace) { const evs = m.traces[trace]; if (!evs) return; api.reset(true); let k = 0; const step = () => { if (k >= evs.length) { onFormChange(); return; } api.fire(evs[k++], true); setTimeout(step, 650); }; setTimeout(step, 250); },
    summary() { if (view === 'clean' || !log.length || (log.length === 1 && n === 0)) return null;   // in the default view a tap is browsing, not an answer
      return [`### ${title} (${name})`, `walked: ${log.filter((l) => l.ev).map((l) => `${l.ev} → ${l.to}`).join(', ') || '(no events)'} — now in **${m.states[cur].label}**${FINAL(cur) ? ' (final)' : ''}`]; },
  };
  machines[name] = api;
  api.reset(true); if (!simple) refit();
  if (view === 'graph' && lrLay.W > 700 && !forced) el.classList.add('wide');
});

define('doc-tree', (el) => {
  const m = NW.parseTree(srcOf(el)); const tid = el.id || $$('doc-tree').indexOf(el);
  $$(':scope > script', el).forEach((s) => s.remove()); [...el.childNodes].forEach((n) => { if (n.nodeType === 3) n.remove(); });
  const path = [];
  m.rows.forEach((r) => {
    path.length = r.depth; path[r.depth] = r.name.replace(/\/$/, '');
    let guide = ''; for (let d = 1; d <= r.depth; d++) guide += d === r.depth ? (r.last[d] ? '└─ ' : '├─ ') : (r.last[d] ? '   ' : '│  ');
    const full = path.filter(Boolean).join('/').replace(/\/+/g, '/');
    const row = h('div', { style: `--tr-depth:${r.depth}`, class: ['tr-row', r.dir && 'dir', r.mark === 'new' && 'add', r.mark === 'gone' && 'rem', r.mark === 'mod' && 'mod', r.mark === 'hl' && 'hl'].filter(Boolean).join(' ') }, h('span', null, h('span', { class: 'tr-guide' }, guide), h('span', { class: 'tr-name' }, r.name)), r.note ? h('span', { class: 'tr-note', title: r.note, html: capHtml(r.note) }) : null);
    const key = `tree:${tid}:${full}`; target(row, key, () => `${secLabel(el)} › tree › ${full}`, { name: r.name });
    el.append(row);
  });
  if (el.getAttribute('caption')) el.append(h('div', { class: 'fig-cap tr-cap', html: capHtml(el.getAttribute('caption')) }));
  if (el.getAttribute('label')) el.prepend(h('div', { class: 'mk-label' }, el.getAttribute('label')));
});

