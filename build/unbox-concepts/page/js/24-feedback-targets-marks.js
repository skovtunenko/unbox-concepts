/* ubc: from here to openNote, the feedback on any element of the page. S.reqs, S.gone and S.comments keep it by the key of the element; REQS gives each action and its heading in the response, REASONS the reasons that the reader can add. */
const REQS = [['unclear', 'Explain again'], ['deeper', 'Go deeper'], ['why', 'Explain why'], ['example', 'Give an example'], ['wider', 'Go wider'], ['similar', 'Show similar'], ['opposite', 'Show the opposite']];
const REASONS = { unclear: [['simpler', 'use simpler words'], ['redraw', 'show it as a picture'], ['basics', 'the basics are missing'], ['tooGeneric', 'too generic'], ['tooSpecific', 'too specific'], ['verify', 'check it against the source']], gone: [['known', 'I know this'], ['offTopic', 'off topic']] };
const HEAD_OF = Object.fromEntries([...REQS, ['gone', 'Remove']]);
const PAIRED = ['similar', 'opposite'];
const SILHOUETTES = {
  unclear: '<path class="nw-tone nw-echo" d="M7.5 3.5C9.4 2 11.6 1 14.5 1 20 1 23.6 4.5 23.6 9c0 2.2-.8 4-2.1 5.3l.9 4.2-5.3-2.2Z"/><path class="nw-edge" d="M1 12c0-4.9 4.1-8.6 9.5-8.6S20 7.1 20 12s-4.1 8.6-9.5 8.6c-1.1 0-2.2-.1-3.2-.45L2 22.8l1-5.5Q1 15.1 1 12Z"/><g class="nw-cut nw-question"><path fill="none" stroke="currentColor" stroke-width="2.25" d="M7.55 9.7c.5-3.85 6.05-3.45 6.05-.23 0 2.4-3.1 2.2-3.1 4.1"/><circle cx="10.5" cy="16.9" r="1.25"/></g>',
  deeper: '<path d="M2.1 10.1 11 14.55v8.25L3.1 19a1.8 1.8 0 0 1-1-1.6ZM21.9 10.1 13 14.55v8.25l7.9-3.8a1.8 1.8 0 0 0 1-1.6Z"/><g class="nw-tone nw-core"><path d="m6 4.25 6-3.1 6 3.1v5.5L12 12.8 6 9.75Z"/><path class="nw-shade" d="m12 7.35 6-3.1v5.5l-6 3.05Z"/><path class="nw-lit" d="m6 4.25 6-3.1 6 3.1-6 3.1Z"/></g>',
  why: '<path fill="none" stroke="currentColor" stroke-width="3" d="M12.5 3.25a8.9 8.9 0 1 0 8.25 8.25"/><circle cx="11.8" cy="12.2" r="5.25"/><g class="nw-tone nw-arrow"><path class="nw-edge" d="M10.8 11.2 15 7V4.7L19.4 .3V4.6H23.7L19.3 9H17l-4.2 4.2a1.414 1.414 0 0 1-2-2Z"/></g>',
  example: '<path d="M8 18c0-4-3.5-4.2-3.5-9.25a7.5 7.5 0 0 1 15 0C19.5 13.8 16 14 16 18Z"/><path d="M8.6 20h6.8c0 3.7-6.8 3.7-6.8 0Z"/><path class="nw-cut nw-spark" d="M12 3.8c.65 3.65 1.7 4.7 5.1 5.5-3.4.65-4.45 1.9-5.1 5.45-.7-3.55-1.8-4.8-5.1-5.45C10.2 8.5 11.3 7.45 12 3.8Z"/><path class="nw-tone nw-rays" stroke="currentColor" stroke-width="2.2" d="M1.3 4.5 2.4 5m19.2 0 1.1-.5M1.2 13.2l1.2-.5m19.2 0 1.2.5"/>',
  wider: '<g fill="none" stroke="currentColor" stroke-width="2.55"><path d="M12 3.5v9.4"/><path d="m12 12.9 8.3 5.2"/><path d="m12 12.9-8.3 5.2"/></g><circle class="nw-hub1" cx="12" cy="3.5" r="3.1"/><circle class="nw-hub2" cx="3.7" cy="18.1" r="3.1"/><circle class="nw-hub3" cx="20.3" cy="18.1" r="3.1"/><circle class="nw-tone nw-edge nw-joint" cx="12" cy="12.9" r="4"/>',
  similar: '<path class="nw-wave1" d="M2 7.5c8-9 12 6 20-2v4c-8 9-12-6-20 2Z"/><path class="nw-tone nw-wave2" d="M2 15.5c8-9 12 6 20-2v4c-8 9-12-6-20 2Z"/>',
  gone: '<path d="M4.6 9h14.8l-1.1 11.6a2.4 2.4 0 0 1-2.4 2.2H8.1a2.4 2.4 0 0 1-2.4-2.2Z"/><g class="nw-cut" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="m9.7 12.7.4 6.2M14.3 12.7l-.4 6.2"/></g><path class="nw-lid" d="M8.4 3.9 9 2.3A1.8 1.8 0 0 1 10.7 1.2h2.6A1.8 1.8 0 0 1 15 2.3l.6 1.6h4.8a1.5 1.5 0 0 1 0 3.3H3.6a1.5 1.5 0 0 1 0-3.3Z"/>',
  opposite: '<path d="M3 6.25h18v3.8H3ZM3 14h18v3.8H3Z"/><path class="nw-tone nw-edge nw-slash" d="M15.1 1.6h4L8.9 22.4h-4Z"/>',
};
const DRAW = {
  comment: 'M3 3.500h10v7H7.600L4.800 13v-2.500H3z',
  plus: 'M8 3.500v9M3.500 8h9',
  cross: 'M4.5 4.5l7 7M11.5 4.5l-7 7',
  pencil: 'M2.5 13.5l.9-3.300 7.400-7.400a1.350 1.350 0 0 1 1.900 0l.5.5a1.350 1.350 0 0 1 0 1.900L5.800 12.600zM9.500 4.100l2.400 2.400',
  specimen: 'M5 3h6l2 3-5 7-5-7 2-3z',
  source: 'M4.500 2.500h7v11L8 10.500l-3.500 3z',
  place: 'M8 14.200C5 11 3.500 8.800 3.500 6.600a4.500 4.500 0 0 1 9 0C12.500 8.800 11 11 8 14.200zM8 8.200a1.700 1.700 0 1 0 0-3.400 1.700 1.700 0 0 0 0 3.400z',
  stack: 'M2.5 6 8 3l5.5 3L8 9zM2.5 9.500 8 12.500l5.500-3',
  up: 'M4 10l4-4 4 4',
  down: 'M4 6l4 4 4-4',
};
function icon(name) {
  const shape = SILHOUETTES[name];
  if (!shape) return svg('svg', { viewBox: '0 0 16 16', class: 'nw-i', 'aria-hidden': 'true' }, svg('path', { d: DRAW[name] }));
  const el = svg('svg', { viewBox: '0 0 24 24', class: 'nw-i nw-silhouette', 'aria-hidden': 'true' });
  el.innerHTML = shape;
  return el;
}
const reqId = (kind, key) => kind + ':' + key;
const picks = (key) => (S.gone[key] ? ['gone'] : REQS.map(([k]) => k).filter((k) => S.reqs[reqId(k, key)]));
const signs = (key) => [...picks(key), ...(S.comments[key] ? ['comment'] : [])];
const pickOf = (kind, key) => (kind === 'gone' ? S.gone[key] : S.reqs[reqId(kind, key)]);
const val = (x) => (typeof x === 'function' ? x() : x);
const TOUCH = matchMedia('(max-width: 640px), (hover: none)'); const touch = () => TOUCH.matches;
const html = document.documentElement; const byKeys = () => html.classList.contains('nw-keys');

const info = new WeakMap(); let root = null;
function target(el, key, label, { name, face, extra, go } = {}) { el.dataset.nwT = key; info.set(el, { key, label, name, face: face || el, extra, go }); return el; }
const KINDS = [['h1, h2, h3, h4, summary', 'kHeading', 'heading'], ['li', 'kItem', 'item'], ['ul, ol', 'kList', 'list'], ['dl', 'kFacts', 'facts'], ['.table-wrap', 'kTable', 'table'], ['tr', 'kRow', 'row'], ['a', 'kLink', 'link'], ['doc-code, doc-schema, doc-draft', 'kCode', 'code'], ['doc-tree', 'kTree', 'tree'], ['figcaption, .fig-cap', 'kCaption', 'caption'], ['doc-note', 'kNote', 'note'], ['doc-aside', 'kAside', 'aside'], ['doc-contrast', 'kContrast', 'contrast'], ['doc-example', 'kExample', 'example'], ['doc-quote, blockquote', 'kQuote', 'quote'], ['doc-flow, doc-seq, doc-machine, doc-calls', 'kDiagram', 'diagram'], ['figure, doc-shot', 'figure', 'figure'], ['.card', 'kCard', 'card'], ['*', 'kText', '']];
const kindOf = (t) => KINDS.find(([s]) => t.matches(s));
const keyOf = (t) => info.get(t).key, faceOf = (t) => info.get(t).face, refOf = (t) => val(info.get(t).label);
const nameOf = (t) => val(info.get(t).name) || T[kindOf(t)[1]];
const targetOf = (node) => { const from = node?.nodeType === 1 ? node : node?.parentElement; if (from?.closest('.nw-view')) return null; for (let n = from; n; n = n.parentElement || n.getRootNode().host) if (info.has(n)) return n; return null; };
const inText = (t) => t.matches('a, .nw-phrase') && !t.closest('svg');   // ubc: a link in a drawing is a part of the drawing, not a word of a text
const pointOf = (node) => { const t = targetOf(node); return t && inText(t) ? targetOf(t.parentElement) : t; };
const parentOf = (t) => { if (t === root) return null; if (isGroup(t)) return hostOf(membersOf(t)); const up = targetOf(t.parentElement || t.getRootNode().host); if (up && up !== root) return up; const s = sectionOf(t); return s && s !== t && info.has(s) ? s : root; };
/* ubc: what a target covers. A heading covers its section: everything up to the next heading of its level or higher. A summary covers its folded block. Each other target covers what it holds. */
const levelOf = (n) => +(n.matches('h2, h3, h4') && n.tagName[1]);
function scopeOf(t) {
  if (isGroup(t)) return membersOf(t); if (t.matches('summary')) return [t.parentElement]; const level = levelOf(t); if (!level) return [t];
  const ends = (n) => [n, ...$$('h2, h3, h4', n)].some((x) => x !== t && levelOf(x) && levelOf(x) <= level && !x.closest('doc-mock, template'));
  let n = t; while (n.parentElement !== root && n.parentElement.firstElementChild === n && !ends(n.parentElement)) n = n.parentElement;
  const part = [n]; if (n !== t && level > 2) return part;
  while ((n = n.nextElementSibling) && !ends(n)) part.push(n);
  return part;
}
const scopeText = (t) => (!t || t === root || isGroup(t) || t.matches('a, .nw-phrase') ? '' : levelOf(t) ? ' (the whole section: this heading and everything under it)' : t.matches('summary') || t.querySelector('[data-nw-t]:not(a, .nw-phrase)') ? ' (with everything inside it)' : '');
const placeOf = (t) => ({ name: refOf(t).replace(/^ › /, '') + scopeText(t), source: t === root ? null : sourceOf(t), hash: t === root ? undefined : signOfWritten(scopeOf(t)) });
const placesOf = (t) => (isGroup(t) ? placesOfGroup(membersOf(t)) : [placeOf(t)]);
const pathOf = (t) => { const p = []; for (let n = t; n; n = parentOf(n)) p.unshift(n); return p; };
const isGroup = (t) => t.classList.contains('nw-group');
const membersOf = (g) => { const keys = JSON.parse(keyOf(g).slice(3)); return all().filter((t) => !isGroup(t) && keys.includes(keyOf(t))); };
const hostOf = (part) => { let up = parentOf(part[0]) || root; while (up !== root && !part.every((t) => pathOf(t).includes(up))) up = parentOf(up); return up; };
const shown = (t) => t.isConnected && faceOf(t).getClientRects().length > 0 && faceOf(t).checkVisibility?.() !== false;
const all = () => $$('[data-nw-t]').filter((t) => info.has(t));
const onPage = (node) => root.contains(node) || $$('body > header').some((header) => header.contains(node));
const live = (t) => (!t || t.isConnected ? t : all().find((n) => keyOf(n) === keyOf(t)) || null);

const TEXT = 'h1, h2, h3, h4, p, li, dd, summary, figcaption, .fig-cap, a, .nw-phrase, .pl-row, tr, .tr-row, .cl-row';
const isText = (t) => faceOf(t).matches(TEXT) && !faceOf(t).closest('svg');
function linesOf(t) {
  const face = faceOf(t); if (!isText(t)) return [face.getBoundingClientRect()];
  const own = face.querySelector(':scope > .pl-claim, :scope > .src') || face; const r = document.createRange(); r.selectNodeContents(own);
  const link = own.querySelector(':scope > .anchor'), inner = own.matches('li') && own.querySelector(':scope > ul, :scope > ol');
  if (link || inner) r.setEndBefore(link || inner);
  const box = own.closest('.c-body, .table-wrap, doc-tree, .cl-rows')?.getBoundingClientRect(); const rows = [];
  [...r.getClientRects()].forEach((q) => { const left = box ? Math.max(q.left, box.left) : q.left, right = box ? Math.min(q.right, box.right) : q.right; if (right - left < 2) return;
    const row = rows.find((w) => q.top < w.bottom - 4 && q.bottom > w.top + 4); if (row) { row.left = Math.min(row.left, left); row.right = Math.max(row.right, right); row.top = Math.min(row.top, q.top); row.bottom = Math.max(row.bottom, q.bottom); } else rows.push({ left, right, top: q.top, bottom: q.bottom }); });
  return rows.length ? rows : [own.getBoundingClientRect()];
}
const unframed = (n) => { const s = getComputedStyle(n); return !parseFloat(s.borderTopWidth) && s.backgroundColor === 'rgba(0, 0, 0, 0)'; };   // ubc: a block with no border and no ground: its text stands at the very edge of its box
const boxOf = (part) => { const q = part.map((n) => n.getBoundingClientRect()).filter((r) => r.width && r.height); return { left: Math.min(...q.map((r) => r.left)), right: Math.max(...q.map((r) => r.right)), top: Math.min(...q.map((r) => r.top)), bottom: Math.max(...q.map((r) => r.bottom)) }; };
function tint(t) {
  if (isGroup(t)) return frames(membersOf(t).filter(shown)).map((n) => { n._of = t; n.classList.toggle('gone', !!S.gone[keyOf(t)]); return n; });
  const wide = t !== root && (levelOf(t) || t.matches('summary')) && scopeOf(t), whole = !!wide || !isText(t) && !faceOf(t).closest('svg');
  const x = t === root ? 20 : wide ? 10 : whole ? (unframed(faceOf(t)) ? 10 : 0) : 3, y = whole ? Math.min(x, t === root ? 20 : wide ? 10 : 6) : 1, row = faceOf(t).closest('.pl-row'), z = row ? +getComputedStyle(row).zIndex + 1 : '';   // ubc: the row of a concept has a ground of its own, so its tint stands above it
  return (wide ? [boxOf(wide)] : linesOf(t)).map((q) => { const n = h('div', { class: 'nw-tint' + (whole ? ' whole' : '') + (t !== root && S.gone[keyOf(t)] ? ' gone' : '') }); n._of = t; Object.assign(n.style, { left: q.left + scrollX - x + 'px', top: q.top + scrollY - y + 'px', width: q.right - q.left + 2 * x + 'px', height: q.bottom - q.top + 2 * y + 'px', zIndex: z }); return n; });
}

const layer = h('div', { class: 'nw-layer' }), over = h('div', { class: 'nw-layer' }), said = h('div', { class: 'nw-said', role: 'status' });
let active = null, opened = null, pairing = null, plusFor = null, resting = 0, swallow = false, stuck = false, take = null, stop = null;
function seat(b, t, piece) {
  const face = faceOf(t), box = piece ? boxOf(piece.map(faceOf)) : face.getBoundingClientRect(), page = root.getBoundingClientRect(), size = touch() ? 30 : 24, node = (isGroup(t) ? faceOf((piece || membersOf(t))[0]) : face).closest('svg'), first = isText(t) ? linesOf(t)[0] : null;
  const inside = (first || box).left - page.left > 150;
  b._node = !!node; fitPlace(b, !inside, Math.min(page.left - 16, box.left - 6)); const wide = b._place ? b.offsetWidth : size;
  let x = touch() ? Math.min(page.right + 4, html.clientWidth - wide - 2) : inside && first ? first.left - wide - (face.matches('li') ? 24 : 6) : inside ? box.right - size / 2 : Math.min(page.left - wide - 16, box.left - wide - 6);
  if (node) x = Math.min(box.right, node.parentElement.getBoundingClientRect().right) - (b.offsetWidth || size) / 2;
  x = Math.max(2, Math.min(x, html.clientWidth - (node ? b.offsetWidth : wide) - 2)); const tall = b.offsetHeight || size; const y = underPlaceBefore(b, x, wide, Math.max(0, (first ? (first.top + first.bottom) / 2 : node ? box.top : box.top + Math.min((box.bottom - box.top) / 2, 22)) - headOf(b, size) + scrollY));
  while (!node && [...layer.children].some((k) => k !== b && k._t && sideBySide(k, x, wide) && k._y < y + tall && y < k._y + k._h)) x -= wide + MARKS_APART_PX;
  b._x = x; b._y = y; b._w = wide; b._h = tall; b.style.left = x + 'px'; b.style.top = y + 'px';
}
const tagNode = (kids, more) => h('button', { type: 'button', tabindex: -1, onpointerdown: (e) => e.preventDefault(), ...more }, kids);
const plus = tagNode(icon('plus'), { class: 'nw-tag nw-plus', title: T.drag, onclick: (e) => { e.stopPropagation(); openFeedback(plusFor); }, onmouseenter: () => { clearTimeout(resting); if (plusFor) over.prepend(...tint(plusFor)); }, onmouseleave: clearTint });
over.append(plus);
function clearTint() { $$('.nw-tint:not(.chosen, .here, .out)', over).forEach((n) => n.remove()); }
function place(t) {
  clearTint(); plusFor = t && shown(t) ? t : null;
  const on = !!plusFor && !pairing && !picking && !opened && !signs(keyOf(plusFor)).length;
  if (on) { seat(plus, plusFor); plus.setAttribute('aria-label', T.feedback + ': ' + nameOf(plusFor)); if (touch()) over.prepend(...tint(plusFor)); }
  plus.classList.toggle('show', on); if (plusFor && pairing) over.prepend(...tint(plusFor));
}
function mark(t, piece, place) {
  const words = signs(keyOf(t)), said = [place && placeSaid(place), words.map((k) => T[k]).join(', ')].filter(Boolean).join('. '); const b = tagNode(place ? placeFace(words, place) : [words.length > 1 ? h('span', null, String(words.length)) : words.length ? icon(words[0]) : null], { class: 'nw-tag on' + (place ? ' bead' : ''), title: said, 'aria-label': place?.letter ? said : place ? `${T.feedback}: ${said}` : `${T.feedback}: ${nameOf(t)}: ${said}`, onclick: (e) => { e.stopPropagation(); openFeedback(b._t, null, piece?.[0]); }, 'aria-keyshortcuts': place ? 'Delete [ ]' : 'Delete' });
  b._t = t; b._piece = piece; b._place = place; layer.append(b); if (piece && faceOf(piece[0]).closest('svg')) b.classList.add('flat'); seat(b, t, piece);
  if (place) placeWays(b);
  if (t === opened) return;
  const lit = (on) => () => $$('.nw-tint', layer).forEach((n) => { if (n._of === t) n.classList.toggle('leaving', on); });
  const x = tagNode(icon('cross'), { class: 'nw-x', 'aria-label': `${T.clear}: ${nameOf(t)}`, onmouseenter: lit(true), onmouseleave: lit(false), onclick: (e) => { e.stopPropagation(); askClear(t); } }); x.style.left = b._x + b.offsetWidth - 9 + 'px'; x.style.top = Math.max(0, b._y - 5) + 'px'; layer.append(x);
}
function paintMarks() {
  if (!root) return;
  const held = document.activeElement?._t && document.activeElement; layer.replaceChildren(); [...groups.children].forEach(seatGroup); active = live(active); stuck = false;
  const cut = new Set(all().filter((t) => t !== root && S.gone[keyOf(t)]).flatMap(scopeOf)); $$('.nw-gone').forEach((n) => { if (!cut.has(n)) n.classList.remove('nw-gone'); }); cut.forEach((n) => { if (!n.classList.contains('nw-gone')) n.classList.add('nw-gone'); });
  all().forEach((t) => { const key = keyOf(t);
    if (!signs(key).length || !shown(t)) return; layer.append(...tint(t)); if (isGroup(t)) beads(t); else if (t !== opened) mark(t); stuck ||= faceOf(t).matches('doc-claim.open > .pl-row'); });
  $$('doc-mock').forEach((m) => m._marks?.());
  if (opened && !signs(keyOf(opened)).length) { layer.append(...tint(opened)); if (isGroup(opened)) beads(opened); }
  if (opened && isGroup(opened)) light(opened, true);
  place(live(!opened && active && (touch() || byKeys()) ? active : plusFor));
  if (picking) drawPick(); if (held) [...layer.children].find((b) => b._t === held._t && (!held._piece || b._piece?.includes(held._piece[0])))?.focus({ preventScroll: true }); drawRuler();
}

function toggle(t, kind) {
  const key = keyOf(t); const was = !!pickOf(kind, key); const now = { kind, places: placesOf(t), t: Date.now() };
  if (kind === 'gone') { if (was) delete S.gone[key]; else { REQS.forEach(([k]) => delete S.reqs[reqId(k, key)]); S.gone[key] = now; } }
  else if (was) delete S.reqs[reqId(kind, key)]; else { delete S.gone[key]; S.reqs[reqId(kind, key)] = now; }
  said.textContent = nameOf(t) + ': ' + (picks(key).map((k) => T[k]).join(', ') || T.noMarks); learnt(); save(); return !was;
}

/** ubc: the small cross on a mark. It takes the comment and all actions of the element away, after a dialog where Enter clears and Esc keeps. */
function askClear(t) {
  closePop(); t = live(t); if (!t) return; const key = keyOf(t);
  const box = h('dialog', { class: 'nw-ask', 'aria-labelledby': 'nw-ask-title', onclick: (e) => { if (e.target === box) box.close(); }, onclose: () => box.remove() },
    h('div', null, h('h3', { id: 'nw-ask-title' }, T.clearAsk), h('p', null, nameOf(t)), h('ul', null, signs(key).map((k) => h('li', null, icon(k), h('span', null, k === 'comment' ? words(S.comments[key].text, 20) : T[k])))),
      h('footer', null, h('button', { type: 'button', class: 'nw-btn', onclick: () => box.close() }, T.keep, h('kbd', { 'aria-hidden': 'true' }, 'Esc')),
        h('button', { type: 'button', class: 'nw-btn sure', autofocus: true, onclick: () => { box.close(); clearMarks(t); } }, T.clear, h('kbd', { 'aria-hidden': 'true' }, 'Enter')))));
  document.body.append(box); box.showModal();
}
function clearMarks(t) {
  const key = keyOf(t); REQS.forEach(([k]) => delete S.reqs[reqId(k, key)]); delete S.gone[key]; delete S.comments[key];
  $$('.nw-tint, .nw-tag, .nw-thread', layer).forEach((n) => { if (n._t !== t && n._of !== t) return; const ghost = n.cloneNode(true); ghost.classList.add('nw-ghost'); ghost.inert = true; over.append(ghost); setTimeout(() => ghost.remove(), 260); });
  said.textContent = nameOf(t) + ': ' + T.noMarks; if (isGroup(t)) active = null; save(); dropPhrases(); const back = live(t); if (back) focusOn(back); paintMarks();
}

