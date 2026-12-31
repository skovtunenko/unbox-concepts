/* ── doc-mock / doc-shot ──────────────────────────── */
const MOCK_BASE = `:host{all:initial;display:block;color-scheme:inherit} *,*::before,*::after{box-sizing:border-box} .nw-root{font:var(--fw-text) var(--fs-small)/var(--lh-small) var(--sans);color:var(--ink);-webkit-font-smoothing:antialiased} :where(.nw-root) b,:where(.nw-root) strong{font-weight:var(--fw-strong)}
 .nw-root.terminal{font:var(--fw-text) var(--fs-code)/var(--lh-small) var(--mono);color:var(--term-ink);background:var(--term);padding:12px 14px;white-space:pre-wrap;text-indent:2ch hanging each-line} .nw-root.terminal b{color:var(--term-strong)}.nw-root.terminal .dim{color:var(--term-dim)}.nw-root.terminal .g{color:var(--term-green)}.nw-root.terminal .r{color:var(--term-red)}.nw-root.terminal .y{color:var(--term-yellow)}.nw-root.terminal .b{color:var(--term-blue)}.nw-root.terminal .m{color:var(--term-magenta)}.nw-root.terminal .o{color:var(--term-orange)}.nw-root.terminal .inv{background:var(--term-ink);color:var(--term)}.nw-root.terminal .box{border:1px solid var(--term-edge);border-radius:6px;padding:6px 10px;margin:4px 0;display:block}
 [data-ref]{cursor:pointer;transition:outline-color var(--t-press);outline:2px solid transparent;outline-offset:2px;border-radius:2px}[data-ref]:hover{outline-color:color-mix(in srgb,var(--accent) 55%,transparent)}[data-ref].nw-on{outline-color:var(--accent)}`;
/** Numbered pins over a mock/shot. `layer` is an absolutely-positioned box matching the *content* (chrome excluded);
    getScale() gives the current visual scale so badges stay legible; resolveRef(name) → {x,y} in % for ref= pins. */
function mountPins(host, layer, keyBase, labelBase, getScale = () => 1, resolveRef = () => null) {
  const pins = $$(':scope > doc-pin', host); if (!pins.length) return () => {};
  const dots = pins.map((p, i) => {
    const num = i + 1;
    const dot = h('button', { class: 'nw-pin-dot', 'aria-label': T.pin.replace('{n}', num) }, String(num));
    const body = p.innerHTML;
    dot.addEventListener('click', (ev) => { ev.stopPropagation(); openNote({ anchor: dot, num, title: p.getAttribute('title'), html: body }); });   // a pin only describes; comments go on the mockup itself
    layer.append(dot); p.remove();
    return { dot, p };
  });
  const list = h('ol', { class: 'nw-pin-list' }); pins.forEach((p) => list.append(h('li', null, p.getAttribute('title') ? h('b', null, p.getAttribute('title') + (p.innerHTML.trim() ? ' — ' : '')) : null, h('span', { html: p.innerHTML }))));
  host.append(list);
  const place = () => { const s = getScale(); const size = clamp(Math.round(24 * Math.sqrt(s)), 20, 24);
    dots.forEach(({ dot, p }) => { let x, y; const ref = p.getAttribute('ref'); const anc = p.getAttribute('anchor') || 'tr'; let [dx, dy] = (p.getAttribute('offset') || '').split(',').map(parseFloat); if (isNaN(dx)) { dx = ref ? (/l/.test(anc) ? -1 : /r/.test(anc) ? 1 : 0) * size * 0.4 : 0; dy = ref ? (/t/.test(anc) ? -1 : /b/.test(anc) ? 1 : 0) * size * 0.4 : 0; }
      if (ref) { const r = resolveRef(ref, p.getAttribute('anchor') || 'tr'); if (r) { x = r.x; y = r.y; dot.classList.remove('lost'); dot.removeAttribute('title'); } else { x = 50; y = 50; dot.title = `ref="${ref}" not found`; dot.classList.add('lost'); } }
      else { [x, y] = (p.getAttribute('at') || '50,50').split(',').map(parseFloat); }
      dot.style.cssText = `left:calc(${x}% + ${dx || 0}px);top:calc(${y}% + ${dy || 0}px);width:${size}px;height:${size}px`; }); };
  place(); return place;
}
define('doc-mock', (el) => {
  const frame = el.getAttribute('frame') || 'browser';
  let W = +(el.getAttribute('w') || { phone: 390, browser: 1024, terminal: 640, desktop: 900, none: 600 }[frame] || 800);
  const Hfix = +(el.getAttribute('h') || el.getAttribute('height') || 0);
  const tpl = el.querySelector(':scope > template:not([data-node])');
  const label = el.getAttribute('label'); const mid = el.id || $$('doc-mock').indexOf(el);
  const bar = frame === 'browser' ? h('div', { class: 'mk-bar' }, h('i'), h('i'), h('i'), h('span', { class: 'url' }, el.getAttribute('url') || '')) : frame === 'terminal' || frame === 'desktop' ? h('div', { class: 'mk-bar' }, h('i'), h('i'), h('i'), h('span', null, el.getAttribute('title') || '')) : frame === 'phone' ? h('div', { class: 'mk-bar' }) : null;
  const hostEl = h('div', { class: 'mk-host' });
  const sh = hostEl.attachShadow({ mode: 'open' });
  const rootDiv = h('div', { class: 'nw-root ' + frame }); if (tpl) { const frag = tpl.content.cloneNode(true); if (frame === 'terminal') { const f = frag.firstChild, l = frag.lastChild; if (f?.nodeType === 3) f.textContent = f.textContent.replace(/^\s*\n/, ''); if (l?.nodeType === 3) l.textContent = l.textContent.replace(/\s+$/, ''); } rootDiv.append(frag); }
  const shared = $$('style[data-mock-shared], template[data-mock-shared]').map((x) => x.tagName === 'TEMPLATE' ? x.innerHTML : `<style>${x.textContent}</style>`).join('');
  sh.append(h('style', null, MOCK_BASE)); if (shared) { const d = document.createElement('div'); d.innerHTML = shared; sh.append(...d.childNodes); } sh.append(rootDiv);
  if (Hfix) hostEl.style.cssText = `height:${Hfix}px;overflow:hidden`;
  const fr = h('div', { class: 'mk-frame ' + frame, style: `width:${W}px` }, bar, hostEl);
  const scaler = h('div', { class: 'mk-scaler' }, fr);
  const layer = h('div', { class: 'nw-pin-layer' });
  const port = h('div', { class: 'mk-port' }, scaler, layer);
  const stage = h('div', { class: 'mk-stage' }, port);
  const band = h('div', { class: 'mk-label' }, label || '');
  tpl?.remove();
  el.prepend(band, stage, el.getAttribute('caption') ? h('div', { class: 'mk-cap', html: capHtml(el.getAttribute('caption')) }) : '');
  const maxS = +(el.getAttribute('max-scale') || 1);
  const given = W, grows = frame === 'terminal';
  if (!grows) [band, stage, port].forEach((part) => { part.style.maxWidth = Math.ceil((W + 2) * maxS) + 'px'; });
  const withText = () => [rootDiv, ...$$('*', rootDiv)].filter((node) => [...node.childNodes].some((kid) => kid.nodeType === 3 && kid.textContent.trim()));
  let least = 0;
  const cue = scrollCue(port);
  let cur = 1;
  const resolveRef = (name, anchor = 'tr') => { const t = rootDiv.querySelector(`[data-ref="${CSS.escape(name)}"]`); if (!t) return null; const rr = rootDiv.getBoundingClientRect(), tr = t.getBoundingClientRect(); if (!rr.width || !rr.height) return null; const ax = /l/.test(anchor) ? tr.left : /r/.test(anchor) ? tr.right : (tr.left + tr.right) / 2, ay = /t/.test(anchor) ? tr.top : /b/.test(anchor) ? tr.bottom : (tr.top + tr.bottom) / 2; return { x: (ax - rr.left) / rr.width * 100, y: (ay - rr.top) / rr.height * 100 }; };
  const placePins = mountPins(el, layer, `mock:${mid}`, () => `${secLabel(el)} › mockup${label ? ' “' + label + '”' : ''}`, () => cur, resolveRef);
  const fit = () => {
    if (!port.clientWidth) return;
    if (grows) { W = Math.max(given, el.clientWidth); fr.style.width = W + 'px'; }
    least ||= Math.min(readableScale(withText()), maxS);
    const s = clamp(port.clientWidth / W, least, maxS);
    cur = s;
    scaler.style.transform = `scale(${s})`;
    scaler.style.width = W + 'px';
    stage.dataset.scale = s.toFixed(2);
    port.classList.toggle('scrolls', W * s > port.clientWidth + 1);
    const scrollbar = port.offsetHeight - port.clientHeight;
    port.style.height = (fr.offsetHeight * s + scrollbar) + 'px';
    const start = getComputedStyle(port).direction === 'rtl' ? port.clientWidth - W * s : 0;
    layer.style.cssText = `left:${start + (hostEl.offsetLeft + (fr.clientLeft || 0)) * s}px;top:${(hostEl.offsetTop + (fr.clientTop || 0)) * s}px;width:${hostEl.offsetWidth * s}px;height:${hostEl.offsetHeight * s}px`;
    placePins();
    cue();
  };
  new ResizeObserver(fit).observe(port);
  new ResizeObserver(fit).observe(fr);
  requestAnimationFrame(fit);
  fit();
  port._fit = fit;
  viewable(port, el);
  // data-ref targets inside the mock
  sh.addEventListener('click', (ev) => { const t = ev.composedPath().find((n) => n.dataset?.ref); if (!t) return; ev.preventDefault(); ev.stopPropagation(); openFeedback(t); });
  sh.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset?.ref) { e.preventDefault(); e.target.click(); } });
  $$('[data-ref]', rootDiv).forEach((t) => { t.tabIndex = 0; t.title = t.dataset.ref; target(t, `mock:${mid}:${t.dataset.ref}`, () => `${secLabel(el)} › mockup${label ? ' “' + label + '”' : ''} › ${t.dataset.ref}`, { name: t.dataset.ref }); });
  el._marks = () => $$('[data-ref]', rootDiv).forEach((t) => t.classList.toggle('nw-on', signs(keyOf(t)).length > 0));   // ubc: the marks of the page do not reach into a mockup
  sh.addEventListener('submit', (e) => e.preventDefault());
  target(el, `mock:${mid}`, () => `${secLabel(el)} › mockup${label ? ' “' + label + '”' : ''}`, { name: label || T.figure, face: stage });
});
define('doc-shot', (el) => {
  const src = el.getAttribute('src'); const label = el.getAttribute('label'); const sid = el.id || $$('doc-shot').indexOf(el);
  const frame = el.getAttribute('frame');
  const img = h('img', { src, alt: label || el.getAttribute('caption') || 'screenshot', style: 'display:block;width:100%;height:auto' });
  const inner = frame ? h('div', { class: 'mk-frame ' + frame }, frame === 'browser' ? h('div', { class: 'mk-bar' }, h('i'), h('i'), h('i'), h('span', { class: 'url' }, el.getAttribute('url') || '')) : null, img) : h('div', { style: 'border:1px solid var(--line);border-radius:var(--r);overflow:hidden;background:var(--card)' }, img);
  const stage = h('div', { class: 'mk-stage', style: el.getAttribute('w') ? `max-width:${el.getAttribute('w')}px` : '' }, inner);
  el.style.display = 'block'; el.style.margin ||= '0 0 20px';
  el.prepend(label ? h('div', { class: 'mk-label' }, label) : '', stage, el.getAttribute('caption') ? h('div', { class: 'mk-cap' }, el.getAttribute('caption')) : '');
  stage.style.position = 'relative'; const layer = h('div', { class: 'nw-pin-layer' }); stage.append(layer);
  const placeS = mountPins(el, layer, `shot:${sid}`, () => `${secLabel(el)} › screenshot${label ? ' “' + label + '”' : ''}`, () => clamp(stage.clientWidth / (+(el.getAttribute('w')) || img.naturalWidth || stage.clientWidth || 1), 0.3, 1));
  const fitS = () => { layer.style.cssText = `left:${img.offsetLeft + (inner.clientLeft || 0)}px;top:${img.offsetTop + (img.previousElementSibling ? img.previousElementSibling.offsetHeight : 0)}px;width:${img.clientWidth}px;height:${img.clientHeight}px`; placeS(); };
  img.addEventListener('load', fitS); new ResizeObserver(fitS).observe(stage); fitS();
});

