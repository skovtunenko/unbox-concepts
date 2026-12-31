/* ubc: a group: several blocks that take one mark. Its element is an empty box over the blocks, in a layer of its own, so the frame, the circle, the window and the keys treat it as any other element. Its key holds the keys of the blocks. */
const groups = h('div', { class: 'nw-layer nw-groups' });
const groupKey = (part) => 'gr:' + JSON.stringify(part.map(keyOf));
const seatGroup = (g) => { g.setAttribute('aria-label', nameOf(g)); const part = membersOf(g).filter(shown); g.hidden = !part.length; if (g.hidden) return; const b = boxOf(pieces(part)[0].map(faceOf)); Object.assign(g.style, { left: b.left + scrollX + 'px', top: b.top + scrollY + 'px', width: b.right - b.left + 'px', height: b.bottom - b.top + 'px', zIndex: part.some((t) => faceOf(t).matches('.pl-row')) ? 31 : '' }); };
function groupOf(part, key = groupKey(part)) {
  const old = [...groups.children].find((g) => keyOf(g) === key); if (old) return old;
  const g = h('div', { class: 'nw-group', tabindex: -1, role: 'group' }); groups.append(g);
  target(g, key, () => nameOf(g), { name: () => groupName(membersOf(g), g) }); seatGroup(g); return g;
}
const hasMarkOrWindow = (g) => g === opened || g === picking?.was || signs(keyOf(g)).length > 0;
function letterOf(g) {
  const named = [...groups.children].filter(hasMarkOrWindow);
  if (named.length < 2 || !named.includes(g)) return '';
  const blocks = all();
  const startOf = new Map(named.map((one) => [one, blocks.indexOf(membersOf(one)[0])]));
  const at = named.sort((a, b) => startOf.get(a) - startOf.get(b)).indexOf(g);
  const letters = T.groupLetters;
  return letters[at % letters.length].repeat(1 + Math.floor(at / letters.length));
}
const groupWithLetter = (letter) => T.groupNamed.replace('{letter}', letter);
function groupTitle(g) {
  const letter = g ? letterOf(g) : '';
  return letter ? groupWithLetter(letter) : T.group;
}
/* ubc: the frame of a group. Blocks that stand together get one frame. When another block stands between them, each one gets its own. */
const codeRef = (row) => row._ref();
const isLine = (t) => t.matches('.c-body tr'), lineNo = (t) => +t.querySelector('.ln')?.dataset.ln || 0;
const inRow = (part) => part.length > 1 && part.every((t, i) => isLine(t) && lineNo(t) && t.closest('doc-code') === part[0].closest('doc-code') && lineNo(t) === lineNo(part[0]) + i);
function pluralOf(n) {
  const { lang } = document.documentElement, translated = window.PAGE_LABELS?.blocks || LABELS[lang.slice(0, 2).toLowerCase()];
  try { return new Intl.PluralRules(translated ? lang : 'en').select(n); } catch { return 'other'; }
}
function countOf(part) {
  if (inRow(part)) return `${T.lines} ${lineNo(part[0])}–${lineNo(part.at(-1))}`;
  const forms = T.blocks.split('|');
  const form = forms[Math.min({ one: 0, few: 1 }[pluralOf(part.length)] ?? 2, forms.length - 1)];
  return form.replace('{n}', part.length);
}
function groupName(part, g) {
  if (part.length < 2) return part.length ? nameOf(part[0]) : T.group;
  const title = groupTitle(g);
  return inRow(part) && title === T.group ? countOf(part) : `${title} · ${countOf(part)}`;
}
const oneOf = (part) => (part.length > 1 ? groupOf(part) : part[0]);
const half = (r, b) => { const w = Math.min(r.right, b.right) - Math.max(r.left, b.left), tall = Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top); return w > 0 && tall > 0 && w * tall >= r.width * r.height / 2; };
const together = (part) => { const b = boxOf(part.map(faceOf)); return !all().some((n) => n !== root && !isGroup(n) && !inText(n) && shown(n) && !part.some((m) => m.contains(n) || n.contains(m)) && half(faceOf(n).getBoundingClientRect(), b)); };
function pieces(part) {
  if (part.every(shown) && together(part)) return [part]; const out = [];
  part.forEach((t) => { const last = out.at(-1); if (last && shown(t) && shown(last[0]) && together([...last, t])) last.push(t); else out.push([t]); }); return out;
}
function frames(part, places = pieces(part)) {
  const lines = part.every(isLine), x = lines ? -4 : part.every((t) => faceOf(t).closest('svg')) ? 6 : 10, y = lines ? 0 : part.some((t) => faceOf(t).matches('thead + tbody tr')) ? -1 : 6, z = part.some((t) => faceOf(t).matches('.pl-row')) ? 31 : '';
  return places.map((some) => { const b = boxOf(some.map(faceOf)); const n = h('div', { class: 'nw-tint whole' + (lines ? ' band' : '') }); n._piece = some; Object.assign(n.style, { left: b.left + scrollX - x + 'px', top: b.top + scrollY - y + 'px', width: b.right - b.left + 2 * x + 'px', height: b.bottom - b.top + 2 * y + 'px', zIndex: z }); return n; });
}
/* ubc: a group in several places is beads on a thread. Each place has a capsule that says in words which place it is, such as "2 of 5". A dotted thread joins two places only when they stand near on the page; toward a far place the capsule has three dots that fade. In a drawing there is no thread, because a line there is a relation. The hand or the focus on one capsule lights every place and shows two arrows, to the place before and to the place after. */
const NEAR_PLACES_PX = 160;
const FADING_DOTS = [[7, 0.8], [14, 0.5], [21, 0.25]];
const FLASH_MS = 900;
const PLACES_APART_PX = 4;
const MARKS_APART_PX = 4;
const WAY_NEEDS_PX = 28;
const HEAD_LEAVES_ITS_LINE_PX = 8;
const THREAD_FROM_PX = 12;
const STEP_OF_KEY = { BracketLeft: -1, BracketRight: 1, ArrowUp: -1, ArrowDown: 1 };
let spot = null, flashed = null;
const placeNo = (n, all) => T.placeNo.replace('{n}', n).replace('{all}', all);
function placeSaid(place) {
  const remark = T.oneRemark.replace('{blocks}', place.blocks).replace('{n}', place.n).replace('{all}', place.all);
  return place.letter ? `${groupWithLetter(place.letter)}. ${remark}` : remark;
}
const placeFace = (signsOfGroup, place) => [
  h('span', { class: 'nw-sign-of' }, icon(signsOfGroup[0] || 'stack'), place.letter ? h('b', { class: 'nw-letter' }, place.letter) : null),
  h('span', { class: 'nw-place' }, h('b', null, String(place.n)), h('i', null, T.of), h('b', null, String(place.all))),
];
const sideBySide = (k, x, wide) => k._x < x + wide && x < k._x + k._w;
const freeFrom = () => Math.max(2, $('.nw-toc.rail')?.getBoundingClientRect().right || 0);
function fitPlace(b, inMargin, leftOfBlock) {
  if (!b._place || b._node) return;
  b.classList.remove('slim');
  const fits = !touch() && (!inMargin || leftOfBlock - b.offsetWidth >= freeFrom());
  b.classList.toggle('slim', !fits);
}
function headOf(b, size) {
  const head = b._place && !b._node ? b.firstElementChild : null;
  return head ? b.clientTop + head.offsetTop + head.offsetHeight / 2 : size / 2;
}
function underPlaceBefore(b, x, wide, y) {
  if (!b._place || b._node) return y;
  const before = [...layer.children].findLast((k) => k !== b && k._t === b._t && k._place && !k._node && sideBySide(k, x, wide));
  if (!before) return y;
  const under = Math.max(y, before._y + before._h + PLACES_APART_PX);
  const staysBesideItsBlock = under - y <= HEAD_LEAVES_ITS_LINE_PX;
  const hasColumnAtLeft = !touch() && x - wide - MARKS_APART_PX >= freeFrom();
  return staysBesideItsBlock || !hasColumnAtLeft ? under : y;
}
const kindName = (t) => (faceOf(t).closest('svg') ? T.kDiagram : T[kindOf(t)[1]]);
const TITLE_IN_A_BLOCK = 'h3, h4, h5, h6, .mk-label';
function titleOf(t) {
  const named = val(info.get(t).name);
  if (named) return named;
  const from = faceOf(t).querySelector(TITLE_IN_A_BLOCK) ?? faceOf(t);
  return words((from.innerText ?? from.textContent).trim().replace(/#$/, ''), 7);
}
const partName = (t) => val(info.get(t).name) || `${kindName(t)}: ${titleOf(t)}`;
const placeName = (some) => (inRow(some) ? groupName(some) : some.map(partName).join(', '));
function beads(t) {
  const part = membersOf(t);
  const places = pieces(part);
  t._places = places;
  if (places.length < 2) {
    if (t !== opened) mark(t);
    return;
  }
  const blocks = countOf(part);
  const letter = letterOf(t);
  places.forEach((some, i) => {
    if (shown(some[0])) mark(t, some, { n: i + 1, all: places.length, blocks, letter });
  });
  thread(t);
  flash([...layer.children].filter((n) => n._of === t));
}
function placeWays(b) {
  const t = b._t;
  const show = (on) => () => {
    light(t, on);
    drawRuler();
  };
  b.addEventListener('mouseenter', show(true));
  b.addEventListener('mouseleave', show(false));
  b.addEventListener('focus', show(true));
  b.addEventListener('blur', show(false));
  const way = (step, name, glyph) => tagNode(icon(glyph), { class: `nw-way ${glyph}`, title: T[name], 'aria-label': T[name], onclick: (e) => { e.stopPropagation(); stepPlace(b, step); } });
  const ways = h('div', { class: 'nw-ways' }, way(-1, 'prevPlace', 'up'), way(1, 'nextPlace', 'down'));
  ways._of = t;
  ways.classList.toggle('side', !touch() && !b._node && b._x - WAY_NEEDS_PX >= freeFrom());
  Object.assign(ways.style, { left: `${b.offsetLeft}px`, top: `${b._y}px`, width: `${b.offsetWidth}px`, height: `${b._h}px` });
  b.before(ways);
}
function thread(t) {
  const marks = [...layer.children].filter((b) => b._t === t && b._place && !b._node);
  if (!marks.length) return;
  const middle = (b) => b.offsetLeft + b.offsetWidth / 2;
  const edge = (b, side) => (side < 0 ? b._y : b._y + b._h);
  const gap = (a, b) => boxOf(b._piece.map(faceOf)).top - boxOf(a._piece.map(faceOf)).bottom;
  const near = marks.map((a, i) => { const b = marks[i + 1]; return !!b && b._place.n === a._place.n + 1 && gap(a, b) <= NEAR_PLACES_PX; });
  const dots = (b, side) => FADING_DOTS.map(([far, opacity]) => svg('circle', { cx: middle(b), cy: edge(b, side) + side * far, r: 1.25, opacity }));
  const line = svg('svg', { class: 'nw-thread', 'aria-hidden': 'true' });
  marks.forEach((a, i) => {
    const b = marks[i + 1];
    if (near[i] && b._y - edge(a, 1) >= THREAD_FROM_PX) {
      const [ax, ay, bx, by] = [middle(a), edge(a, 1) + 4, middle(b), b._y - 4];
      line.append(svg('path', { d: ax === bx ? `M${ax} ${ay}V${by}` : `M${ax} ${ay}V${(ay + by) / 2}H${bx}V${by}` }));
    }
    if (!near[i] && a._place.n < a._place.all) line.append(...dots(a, 1));
    if (!near[i - 1] && a._place.n > 1) line.append(...dots(a, -1));
  });
  line._of = t;
  layer.prepend(line);
}
function light(t, on) { $$('.nw-tint, .nw-thread, .bead, .nw-ways', layer).forEach((n) => { if (n._of === t || n._t === t) n.classList.toggle('lit', on || t === opened); }); }
function flash(nodes) {
  if (!flashed) return;
  const run = performance.now() - flashed.at;
  if (run >= FLASH_MS) {
    flashed = null;
    return;
  }
  nodes.filter((n) => n._piece?.includes(flashed.block)).forEach((n) => {
    n.classList.add('nw-flash');
    n.style.animationDelay = `${-Math.round(run)}ms`;
  });
}
function goToPlace(t, some) {
  reveal(some[0]);
  spot = some[0];
  flashed = { block: spot, at: performance.now() };
  faceOf(spot).scrollIntoView({ block: 'center' });
  paintMarks();
  if (opened === t) {
    seatWindow(t);
    return;
  }
  [...layer.children].find((b) => b._t === t && b._piece?.includes(spot))?.focus({ preventScroll: true });
}
function stepPlace(b, step) {
  const places = b._t._places;
  const at = places.findIndex((some) => some.includes(b._piece[0]));
  goToPlace(b._t, places[(at + step + places.length) % places.length]);
}
function placesOfGroup(part) {
  const out = []; part.forEach((t) => { const last = out.at(-1); if (last && inRow([...last, t])) last.push(t); else out.push([t]); }); const text = (t) => words(t.querySelector('.src').textContent.trim(), 8);
  return out.map((some) => (some.length > 1 ? { ...placeOf(some[0]), name: `${codeRef(some[0])}-L${lineNo(some.at(-1))} “${text(some[0])} … ${text(some.at(-1))}”` } : placeOf(some[0])));
}

/* ubc: more ways to a group. picking: the blocks chosen one by one, with a key and a click, from the button of the window, or with Shift and Space. sweep: one drag of the "+", of a line number, or over a drawing. offered: the blocks under a selection of text. While one of the three stands, the frames of the chosen places carry their numbers and the tray of the group is up. */
let picking = null, sweep = null, swept = false, offered = null, kept = null, chosenPlaces = [];
const inOrder = (part) => all().filter((t) => part.includes(t));
function choice() {
  if (picking) return { part: inOrder(picking.part), way: picking.held ? 'held' : 'pick', of: picking.was };
  if (sweep?.part) return { part: sweep.part, way: 'sweep' };
  if (offered) return { part: offered, way: 'selection' };
  return null;
}
const choosing = () => !!choice();
function drawChoice() {
  clearTint();
  $$('.nw-tint.chosen', over).forEach((n) => n.remove());
  const now = choice();
  const seen = now ? now.part.filter(shown) : [];
  chosenPlaces = seen.length ? pieces(seen) : [];
  const nodes = frames(seen, chosenPlaces);
  nodes.forEach((n, i) => {
    n.classList.add('chosen');
    n.append(h('span', { class: 'nw-no' }, String(i + 1)));
  });
  over.prepend(...nodes);
  flash(nodes);
  drawTray(now);
  drawRuler();
  lockViews();
}
function endChoice() {
  picking = null;
  sweep = null;
  offered = null;
  drawChoice();
}
function gather(t) {
  const left = spotsOf(beadsInWindow());
  closePop();
  startPick(isGroup(t) ? membersOf(t) : [t], t);
  fly(left, beadsInTray());
}
function startPick(part, was) {
  getSelection().removeAllRanges();
  take?.remove();
  take = null;
  offered = null;
  picking = { part, was };
  place(null);
  drawPick();
}
function pickOne(t) {
  const { part } = picking;
  picking.part = part.includes(t) ? part.filter((n) => n !== t) : [...part.filter((n) => !n.contains(t) && !t.contains(n)), t];
  picking.last = t;
  if (!picking.part.length && !picking.was) {
    endPick();
    return;
  }
  drawPick();
  said.textContent = `${T.group}: ${countOf(inOrder(picking.part))}. ${nameOf(t)}`;
}
function blocksUpTo(t, selection) {
  const from = picking.last && live(picking.last);
  if (!from) return selection || [t];
  if (from === t || from.contains(t) || t.contains(from) || !shown(from)) return [t];
  const fromIsFirst = from.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING;
  const range = document.createRange();
  range.setStartBefore(fromIsFirst ? from : t);
  range.setEndAfter(fromIsFirst ? t : from);
  const part = blocksIn(range);
  return part.length ? part : [t];
}
function pickUpTo(t, selection) {
  const part = blocksUpTo(t, selection);
  const apart = (one) => !part.some((other) => other === one || other.contains(one) || one.contains(other));
  getSelection().removeAllRanges();
  picking.part = [...picking.part.filter(apart), ...part];
  picking.last = t;
  drawPick();
  said.textContent = `${T.group}: ${countOf(inOrder(picking.part))}. ${nameOf(t)}`;
}
function drawPick() {
  picking.part = picking.part.map(live).filter(Boolean);
  drawChoice();
}
function endPick(back) {
  const was = picking?.was;
  picking = null;
  drawChoice();
  if (back && was) openFeedback(was);
}
function takePick() {
  const { part, was } = picking;
  if (!part.length) return;
  endPick();
  const to = oneOf(inOrder(part));
  if (was && was !== to) moveMarks(was, to);
  openFeedback(to, null, part.at(-1));
}
function takeSweep() {
  const { part } = sweep;
  endSweep();
  if (part.length) openFeedback(oneOf(part));
}
function finishChoice() {
  if (picking) {
    takePick();
    return;
  }
  if (sweep?.part) {
    swept = true;
    takeSweep();
    return;
  }
  if (!offered) return;
  const part = offered;
  getSelection().removeAllRanges();
  openFeedback(oneOf(part), null, part.at(-1));
}
function cancelChoice() {
  if (sweep) endSweep();
  else if (picking) endPick(true);
  else endChoice();
}
function leavePlace(some) {
  const from = picking?.part || offered;
  if (!from || sweep) return;
  const rest = from.filter((t) => !some.includes(t));
  if (picking) picking.part = rest;
  else startPick(rest);
  if (rest.length || picking.was) drawPick();
  else endPick();
}
function showPlace(some) {
  flashed = { block: some[0], at: performance.now() };
  faceOf(some[0]).scrollIntoView({ block: 'center' });
  drawChoice();
}
/* ubc: the reader holds a key and clicks the blocks; when the key goes up, the window opens. A click with Cmd or Ctrl takes one block or lets it go. A click with Shift takes all the blocks from the block chosen before, or from the place of the last click, up to this one: they are whole blocks with frames and numbers, and no selection of text stays. A click with the key while a window is open adds a block to that element, so a key that went up too early costs nothing. A click with Cmd or Ctrl after a selection of text adds a block to the selected ones. */
const keyHeld = (e) => e.shiftKey || e.metaKey || e.ctrlKey; let grown = null;
function letGo() { if (!picking?.held) return; if (picking.part.length) takePick(); else endPick(true); }
document.addEventListener('keyup', (e) => { if (/^(Shift|Meta|Control)$/.test(e.key) && !keyHeld(e)) letGo(); });
document.addEventListener('pointermove', (e) => { if (!keyHeld(e) && !e.buttons) letGo(); });
function moveMarks(a, b) {
  const [ka, kb] = [keyOf(a), keyOf(b)], places = placesOf(b), text = [S.comments[kb]?.text, S.comments[ka]?.text].filter(Boolean).join('\n');
  if (text) S.comments[kb] = { t: Date.now(), ...S.comments[ka], places, text }; delete S.comments[ka];
  REQS.forEach(([k]) => { const d = S.reqs[reqId(k, ka)]; if (d) S.reqs[reqId(k, kb)] = { ...d, places }; delete S.reqs[reqId(k, ka)]; }); if (S.gone[ka]) S.gone[kb] = { ...S.gone[ka], places }; delete S.gone[ka]; save();
}
document.addEventListener('mousedown', (e) => { if (sweep || ((e.shiftKey || e.metaKey || e.ctrlKey) && e.target.closest?.('svg') && root?.contains(e.target))) e.preventDefault(); });
function drawingUnder({ target, offsetX, offsetY }) {
  const frame = target.closest?.('.fig-frame, .mc-fig');
  const onScrollBar = target === frame && (offsetX >= frame.clientWidth || offsetY >= frame.clientHeight);
  return frame && !onScrollBar ? $(':scope > svg', frame) : null;
}
document.addEventListener('pointerdown', (e) => {
  kept = (e.metaKey || e.ctrlKey) && !picking ? offered : null; sweep = null; swept = false; if (!root || picking || pairing || e.button || e.pointerType === 'touch' || touch() || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
  const at = [e.pageX, e.pageY], no = e.target.closest?.('td.ln'), art = drawingUnder(e), from = e.target.closest?.('.nw-plus') ? plusFor : no && targetOf(no);
  if (from && !from.closest('svg') && !isGroup(from)) sweep = { at, from, row: rowOf(from) }; else if (art && onPage(art) && !e.target.closest('button')) sweep = { at, art };
});
document.addEventListener('pointermove', (e) => {
  if (!sweep) return; if (!(e.buttons & 1)) { endSweep(); return; } const { at: [x, y], from, row, art } = sweep; if (!sweep.part && Math.hypot(e.pageX - x, e.pageY - y) < 5) return;
  if (row) { const a = row.indexOf(from), z = Math.max(0, row.findLastIndex((n) => faceOf(n).getBoundingClientRect().top <= e.clientY)); sweep.part = row.slice(Math.min(a, z), Math.max(a, z) + 1); }
  const b = { left: Math.min(x, e.pageX) - scrollX, right: Math.max(x, e.pageX) - scrollX, top: Math.min(y, e.pageY) - scrollY, bottom: Math.max(y, e.pageY) - scrollY };
  if (art) sweep.part = all().filter((n) => faceOf(n).closest('svg') === art && half(faceOf(n).getBoundingClientRect(), b));
  clearTimeout(resting); drawChoice();
  if (art) over.prepend(h('div', { class: 'nw-tint nw-lasso', style: `left:${b.left + scrollX}px;top:${b.top + scrollY}px;width:${b.right - b.left}px;height:${b.bottom - b.top}px` }));
});
function endSweep() { sweep = null; drawChoice(); }
document.addEventListener('pointerup', () => { if (!sweep?.part) { sweep = null; return; } swept = true; setTimeout(() => { swept = false; }, 50); takeSweep(); });
document.addEventListener('pointercancel', endSweep);
addEventListener('click', (e) => {
  if (swept) { swept = false; e.preventDefault(); e.stopImmediatePropagation(); return; }
  if (!root || pairing || e.target.closest?.('.nw-layer, .nw-pop, .nw-hint, .nw-tray, .nw-bar, .nw-sheet-bg, .nw-toc, input, select, textarea, label')) return;
  const t = pointOf(e.target), far = e.metaKey || e.ctrlKey, no = e.target.closest?.('td.ln'), more = grown && live(grown), was = more || live(active);
  if (e.target.closest?.('button') && (!t?.matches('[data-comment]') || !(picking || keyHeld(e)))) return;
  grown = null; const start = kept; kept = null; const upTo = !!t && t !== root && e.shiftKey && !far && !no && !t.closest('svg') && !e.target.closest('a[href], summary, .pl-row') && (!!picking || !selected());
  const wants = t && t !== root && (upTo || (picking && !picking.held) || (t.closest('svg') ? far || e.shiftKey : no ? far || e.shiftKey : far && !e.target.closest('a[href]')));
  if (!wants) { if (picking?.held) endPick(); return; }
  e.preventDefault(); e.stopImmediatePropagation();
  if (no && e.shiftKey && !picking && was && was !== t && lineBox(was) && lineBox(was) === lineBox(t)) { const row = rowOf(t), ends = [row.indexOf(was), row.indexOf(t)].sort((a, b) => a - b); const to = groupOf(row.slice(ends[0], ends[1] + 1)); if (more) moveMarks(more, to); openFeedback(to, null, t); return; }
  const selection = upTo ? selectedBlocks() : null;
  if (!picking) { if (start) startPick(start); else if (more && more !== root) startPick(isGroup(more) ? membersOf(more) : [more], more); else startPick(!upTo && was && was !== t && was !== root && !isGroup(was) && shown(was) && !signs(keyOf(was)).length && was.closest('svg') === t.closest('svg') && parentOf(was) === parentOf(t) ? [was] : []); }
  if (keyHeld(e)) picking.held = true;
  if (upTo) pickUpTo(t, selection); else pickOne(t);
}, true);

const dropGroups = () => [...groups.children].forEach((g) => { if (g !== opened && g !== active && !signs(keyOf(g)).length) g.remove(); });
const restoreGroups = () => markKeys('gr:').forEach((key) => { const keys = JSON.parse(key.slice(3)), part = all().filter((t) => keys.includes(keyOf(t))); if (part.length) groupOf(part, key); });
function blocksIn(range) {
  const touched = (t) => { if (!range.intersectsNode(t)) return false; const r = document.createRange(); r.selectNodeContents(t); if (!r.toString().trim()) return true;
    if (range.compareBoundaryPoints(Range.START_TO_START, r) > 0) r.setStart(range.startContainer, range.startOffset); if (range.compareBoundaryPoints(Range.END_TO_END, r) < 0) r.setEnd(range.endContainer, range.endOffset); return !!r.toString().trim(); };
  const pool = all().filter((t) => t !== root && !isGroup(t) && !inText(t) && !t.closest('svg') && onPage(t) && shown(t));
  const inside = (up) => pool.filter((t) => { const p = targetOf(t.parentElement); return (p?.matches('a, .nw-phrase') ? targetOf(p.parentElement) : p || root) === up; });
  const seen = (text) => !!text.data.trim() && text.parentElement.checkVisibility?.() !== false;
  const ownTexts = (t, kids) => {
    const walk = document.createTreeWalker(t, NodeFilter.SHOW_TEXT);
    const texts = [];
    for (let text = walk.nextNode(); text; text = walk.nextNode()) if (seen(text) && !kids.some((kid) => kid.contains(text))) texts.push(text);
    return texts;
  };
  const isAllOf = (t, kids, hit) => {
    if (hit.length < kids.length) return false;
    const own = ownTexts(t, kids);
    return !own.length || own.some(touched);
  };
  const take = (t) => {
    const kids = inside(t);
    const hit = kids.filter(touched);
    return !hit.length || isAllOf(t, kids, hit) ? [t] : hit.flatMap(take);
  };
  return inside(root).filter(touched).flatMap(take);
}

