/* ── doc-flow ─────────────────────────────────────── */
function svg(tag, attrs, ...kids) { const el = document.createElementNS(SVGNS, tag); if (attrs) for (const k in attrs) if (attrs[k] != null && attrs[k] !== false) el.setAttribute(k, attrs[k]); kids.flat().forEach((k) => k != null && el.append(k.nodeType ? k : document.createTextNode(k))); return el; }
function shapePath(shape, x, y, w, hh) {
  switch (shape) {
    case 'pill': return svg('rect', { x, y, width: w, height: hh, rx: hh / 2 });
    case 'circle': return svg('ellipse', { cx: x + w / 2, cy: y + hh / 2, rx: Math.min(w, hh * 1.3) / 2, ry: hh / 2 });
    case 'diamond': return svg('path', { d: `M${x + w / 2},${y - 6} L${x + w + 10},${y + hh / 2} L${x + w / 2},${y + hh + 6} L${x - 10},${y + hh / 2} Z` });
    case 'hex': return svg('path', { d: `M${x + 12},${y} L${x + w - 12},${y} L${x + w + 4},${y + hh / 2} L${x + w - 12},${y + hh} L${x + 12},${y + hh} L${x - 4},${y + hh / 2} Z` });
    case 'note': return svg('path', { d: `M${x},${y} L${x + w - 14},${y} L${x + w},${y + 14} L${x + w},${y + hh} L${x},${y + hh} Z M${x + w - 14},${y} L${x + w - 14},${y + 14} L${x + w},${y + 14}` });
    case 'db': { const ry = 7; return svg('path', { d: `M${x},${y + ry} A${w / 2},${ry} 0 0 1 ${x + w},${y + ry} L${x + w},${y + hh - ry} A${w / 2},${ry} 0 0 1 ${x},${y + hh - ry} Z M${x},${y + ry} A${w / 2},${ry} 0 0 0 ${x + w},${y + ry}` }); }
    case 'actor': { const g = svg('g'); g.append(svg('rect', { x, y, width: w, height: hh, rx: hh / 2 }), svg('path', { d: `M${x + 18},${y + hh / 2 - 3} m-4.5,0 a4.5,4.5 0 1 0 9,0 a4.5,4.5 0 1 0 -9,0 M${x + 9.5},${y + hh / 2 + 11} q8.5,-12 17,0`, style: 'fill:none;stroke-width:1.4' })); return g; }
    default: return svg('rect', { x, y, width: w, height: hh, rx: 8 });
  }
}
const READABLE_PX = 10, SMALLEST_SCALE = 0.5;
function readableScale(texts) {
  const sizes = texts.map((node) => parseFloat(getComputedStyle(node).fontSize)).filter((px) => px > 0);
  return sizes.length ? Math.min(1, READABLE_PX / Math.min(...sizes)) : SMALLEST_SCALE;
}
function scrollCue(frame) {
  const mark = () => {
    const hidden = frame.scrollWidth - frame.clientWidth, atLeft = getComputedStyle(frame).direction === 'rtl' ? hidden + frame.scrollLeft : frame.scrollLeft;
    frame.classList.toggle('more-before', atLeft > 1);
    frame.classList.toggle('more-after', atLeft < hidden - 1);
  };
  const repaint = () => {
    cancelAnimationFrame(paintMarks.t);
    paintMarks.t = requestAnimationFrame(paintMarks);
  };
  frame.addEventListener('scroll', mark, { passive: true });
  frame.addEventListener('scroll', repaint, { passive: true });
  return mark;
}
function letKeysScroll(frame) {
  const isWide = frame.scrollWidth > frame.clientWidth + 1;
  const title = $(':scope > .mk-label', frame.parentElement)?.firstChild?.textContent.trim();
  Object.entries({ tabindex: '0', role: 'region', 'aria-label': title }).forEach(([name, value]) => (isWide && value ? frame.setAttribute(name, value) : frame.removeAttribute(name)));
}
function fitFigure(frame, svgEl, W) {
  frame.style.position = 'relative';
  const cue = scrollCue(frame);
  let least = 0;
  const fit = () => {
    const avail = frame.clientWidth - 28;
    if (!least && avail > 0) least = readableScale($$('text', svgEl));
    const s = clamp(avail / W, least || SMALLEST_SCALE, 1);
    frame.dataset.scale = s.toFixed(2);
    svgEl.style.width = (W * s) + 'px';
    cue();
    letKeysScroll(frame);
  };
  new ResizeObserver(fit).observe(frame);
  fit();
  viewable(frame);
}
/* ubc: one set of arrow heads for the whole page, in an svg that is always drawn. With a set in each diagram, every arrow used the first set of the document, and the browser draws no head from a set in a folded claim. */
function arrowDefs() {
  if (document.getElementById('nw-arr')) return '';
  const mk = (id, size = 7) => svg('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: size, markerHeight: size, orient: 'auto-start-reverse' }, svg('path', { d: 'M0,0 L10,5 L0,10 z' }));
  document.body.append(svg('svg', { class: 'nw', width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute' }, svg('defs', null, mk('nw-arr'), mk('nw-arr-new'), mk('nw-arr-gone'), mk('nw-arr-bold', 4.6), mk('nw-arr-took'), mk('nw-arr-can'))));
  return '';
}
const drawingName = (el) => { const name = el.getAttribute('label') || el.getAttribute('caption'); return name ? ` “${words(name, 12)}”` : ''; };
define('doc-flow', (el) => {
  const m = NW.parseFlow(srcOf(el)); errBox(el, m.errors, 'doc-flow');
  const lay = NW.layoutFlow(m);
  const root = svg('svg', { class: 'nw flow', xmlns: SVGNS, viewBox: `0 0 ${lay.W} ${lay.H}`, width: lay.W, height: lay.H, role: 'group', 'aria-label': el.getAttribute('label') || el.getAttribute('caption') });
  root.append(arrowDefs());
  lay.groups.forEach((g) => root.append(svg('g', { class: 'group', 'data-group': g.group || null }, svg('rect', { x: g.x, y: g.y, width: g.w, height: g.h })))); const names = lay.groups.map((g) => svg('g', { class: 'group', 'data-group': g.group || null }, svg('text', { x: g.x + 14, y: g.y + 20 }, g.label)));
  lay.routes.forEach(({ e, pts, lx, ly, counts }) => {
    const cls = ['edge', e.dash && 'dash', e.bold && 'bold', e.mark].filter(Boolean).join(' ');
    const mk = e.mark === 'new' ? 'nw-arr-new' : e.mark === 'gone' ? 'nw-arr-gone' : e.bold ? 'nw-arr-bold' : 'nw-arr';
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
    const g = svg('g', { class: cls }, svg('path', { d, 'marker-end': e.plain ? null : `url(#${mk})` })); (counts || []).forEach((c) => g.append(svg('text', { class: 'count', x: c.x, y: c.y }, c.text)));
    if (e.label) { const { tw, th, lines } = e; g.append(svg('rect', { class: 'lbl', x: lx - tw / 2, y: ly - th / 2, width: tw, height: th, rx: 4 })); lines.forEach((ln, i) => g.append(svg('text', { x: lx, y: ly + (i - (lines.length - 1) / 2) * 13 + 0.5 }, ln))); }
    root.append(g); if (!e.label) return; g.prepend(svg('path', { d, class: 'hit' }));   // ubc: a relation takes feedback as a node does; the wide unseen path is its place for the mouse
    const [a, z] = [e.from, e.to].map((id) => m.nodes[id].label.replace(/\n/g, ' ')), face = $('rect.lbl', g); face.setAttribute('role', 'group'); face.setAttribute('aria-label', `${a} — ${e.label} → ${z}`);
    target(g, `flow:${el.id || $$('doc-flow').indexOf(el)}:${e.from}->${e.to}:${e.label}`, () => `${secLabel(el)} › diagram${drawingName(el)} › arrow “${a} —${e.label}→ ${z}”`, { name: e.label, face });
  });
  root.append(...names);
  const templates = {}; $$(':scope > template[data-node], :scope > template[for]', el).forEach((t) => { templates[t.dataset.node || t.getAttribute('for')] = t; });
  Object.values(lay.boxes).forEach((b) => {
    const n = b.n; const cls = ['node', n.tone && 't-' + n.tone, n.hatch && 'hatch', n.mark, (n.detail.length || templates[n.id] || n.href) && 'has-detail'].filter(Boolean).join(' ');
    const g = svg('g', { class: cls, 'data-node': n.id, 'data-group': n.group || null }); g.append(shapePath(n.shape, b.x, b.y, b.w, b.h));
    const subs = n.subLines || []; const lh = 16, slh = 13.5; let ty = b.cy - ((n.lines.length - 1) * lh + subs.length * slh) / 2 + (n.shape === 'db' ? 5 : 0); const tx = b.cx + (n.shape === 'actor' ? 10 : 0);
    n.lines.forEach((ln) => { g.append(svg('text', { x: tx, y: ty }, ln)); ty += lh; }); ty -= 2; subs.forEach((ln) => { g.append(svg('text', { class: 'sub', x: tx, y: ty }, ln)); ty += slh; });
    if (n.detail.length || templates[n.id] || n.href) g.append(svg('text', { class: 'more', x: b.x + b.w - 10, y: n.shape === 'db' ? b.y + 19 : n.shape === 'note' ? b.y + b.h - 10 : b.y + 10 }, '…'));   // ubc: the top right corner of a cylinder and of a note holds a line of the shape
    root.append(g);
    const key = `flow:${el.id || $$('doc-flow').indexOf(el)}:${n.id}`;
    const extra = () => h('div', { style: 'margin:0 0 8px;font-size:var(--fs-small)' }, h('div', { style: 'font-weight:var(--fw-title);margin-bottom:4px' }, n.label.replace(/\n/g, ' '), n.sub ? h('small', { style: 'margin-left:6px;font-family:var(--mono)' }, n.sub) : null),
        n.detail.length ? h('div', { style: 'color:var(--ink-2);white-space:pre-wrap' }, n.detail.join('\n')) : null,
        templates[n.id] ? h('div', { style: 'margin-top:8px' }, templates[n.id].content.cloneNode(true)) : null,
        n.href ? h('a', { href: n.href, style: 'display:inline-block;margin-top:6px;font-size:var(--fs-small)', onclick: () => closePop() }, T.jump + ' ' + n.href + ' →') : null);
    const more = n.detail.length || templates[n.id];
    target(g, key, () => `${secLabel(el)} › diagram${drawingName(el)} › node “${n.label.replace(/\n/g, ' ')}”`, { name: n.label.replace(/\n/g, ' '), extra: more ? extra : null, go: !!(n.href || more) }); if (n.href) g.dataset.go = n.href;
    g.setAttribute('role', n.href ? 'link' : more ? 'button' : 'group'); if (n.href || more) g.setAttribute('tabindex', '0'); g.setAttribute('aria-label', n.label.replace(/\n/g, ' '));
    /* ubc: a tap on a node with a link goes there; a tap on a node with a detail opens it */
    if (n.href) g.addEventListener('click', () => { const a = h('a', { href: n.href, hidden: '', 'data-name': n.label.replace(/\n/g, ' ') }); el.append(a); a.click(); a.remove(); }); else if (more) g.addEventListener('click', () => openFeedback(g));
  });
  $$(':scope > script', el).forEach((s) => s.remove()); [...el.childNodes].forEach((n) => { if (n.nodeType === 3) n.remove(); });
  const frame = h('div', { class: 'fig-frame' }); frame.append(root);
  const has = (mk) => m.edges.some((e) => e.mark === mk) || Object.values(m.nodes).some((n) => n.mark === mk); const hasDash = m.edges.some((e) => e.dash);
  const [lNew, lGone, lMod] = (el.getAttribute('marks') || 'proposed,removed,changed').split(',').map((x) => x.trim());
  const hatched = new Set(Object.values(m.nodes).filter((n) => n.hatch).map((n) => n.group));
  const signs = [
    m.edges.some((e) => e.bold) && [lineSign('main'), el.getAttribute('bold') || T.mainPath],
    hasDash && [lineSign('dash'), el.getAttribute('dash') || T.dashed],
    m.edges.some((e) => e.counts?.includes('N')) && manySign(),
    ...['amber', 'red'].map((tone) => Object.values(m.nodes).some((n) => NW.shownTone(n) === tone) && [lineSign('box ' + tone), el.getAttribute(tone) || T.trap]),
    has('new') && [lineSign('new'), lNew],
    has('gone') && [lineSign('gone'), lGone],
    has('mod') && [lineSign('mod'), lMod || 'changed'],
    el.getAttribute('hatch') && [h('i', { class: 'box hatch', 'data-group': hatched.size === 1 ? [...hatched][0] : null }), el.getAttribute('hatch')],
  ].filter(Boolean);
  el.prepend(el.getAttribute('label') ? h('div', { class: 'mk-label' }, el.getAttribute('label')) : '', frame, el.getAttribute('caption') ? h('div', { class: 'fig-cap', html: capHtml(el.getAttribute('caption')) }) : '');
  drawKey(el, root, signs);
  if (el.classList.contains('wide') || lay.W > 760) el.classList.add('wide');
  fitFigure(frame, root, lay.W);
});

