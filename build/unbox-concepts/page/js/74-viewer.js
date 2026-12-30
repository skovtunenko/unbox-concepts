/* ubc: the view of one drawing or mock on the full screen. viewable(frame) gives the card its Expand button; openView moves the live drawing into a modal dialog, opens it not smaller than it was on the page, turned on its side when a phone shows it larger that way, and lets the reader zoom (including smaller than fit, via buttons, preset menu, +/- keys, wheel or pinch), pan (by arrows, toolbar pan popover, drag or wheel), turn it, and copy or download it (SVG, PNG or JPEG) while keeping the canvas free of overlays; closeView puts it back. While the view is open it owns the keyboard, and while the reader chooses a group no view opens. */
const VIEW_EDGE = 20, VIEW_STEP = 1.4, VIEW_DEEP = 8, VIEW_TINY = 0.25, VIEW_LARGE = 3, VIEW_TURN_GAIN = 1.3, VIEW_PRESS = 6, VIEW_TWICE_MS = 320, VIEW_TWICE_PX = 24, VIEW_PAN = 64, VIEW_PAN_FAST = 192, VIEW_LOW = 520;
const VIEW_PRESETS = [25, 50, 75, 100, 150, 200, 400];
const VIEW_ACTIVE = 'a[href], [role="button"], [role="link"]';
const VIEW_ART = ':scope > .fig-frame > svg, :scope > .mc-fig > svg, :scope > .mk-stage > .mk-port';
const VIEW_STATE = '.nw-view-pan [data-state]';
const VIEW_HINTS = { turn: 'viewTurnHint', turned: 'viewTurned' };
const VIEW_WHY = 'nw-view-why';
let openedView = null;
let viewCaptionShown = true;

const viewIcon = (name) => h('span', { class: 'nw-view-i ' + name, 'aria-hidden': 'true' });
function viewTitle(card) {
  const band = card.querySelector(':scope > .mk-label');
  const own = [...(band?.childNodes || [])].find((part) => !part.matches?.('.nw-view-open') && part.textContent.trim());
  return own?.textContent.trim() || card.getAttribute('label') || card.getAttribute('title') || card.querySelector('svg[aria-label]')?.getAttribute('aria-label') || T.figure;
}

function viewable(frame, card = frame.parentElement) {
  if (PEEK || !card || card.closest('.nw-pop, .nw-sheet') || card.querySelector(':scope > .nw-view-open, :scope > .mk-label > .nw-view-open')) return;
  const open = (e) => {
    e.stopPropagation();
    if (!choosing()) openView(card, button);
  };
  const button = h('button', { type: 'button', class: 'nw-view-open', title: T.viewOpen, 'aria-label': `${T.viewOpen}: ${viewTitle(card)}`, onclick: open }, viewIcon('open'), h('span', null, T.viewOpen));
  (card.querySelector(':scope > .mk-label') || card).append(button);
  if (choosing()) lockViews();
}

function lockViews() {
  const busy = choosing();
  if (busy && !document.getElementById(VIEW_WHY)) document.body.append(h('span', { id: VIEW_WHY, hidden: '' }, T.viewBusy));
  $$('.nw-view-open').forEach((button) => {
    if (busy) {
      button.setAttribute('aria-disabled', 'true');
      button.setAttribute('aria-describedby', VIEW_WHY);
    } else {
      button.removeAttribute('aria-disabled');
      button.removeAttribute('aria-describedby');
    }
    button.title = busy ? T.viewBusy : T.viewOpen;
  });
}

function viewButton(name, label, act, text, keyHint) {
  const onclick = () => {
    viewClosePopovers();
    openedView.fresh = false;
    act();
  };
  const badge = text && keyHint ? h('kbd', { class: 'nw-view-kbd', 'aria-hidden': 'true' }, keyHint) : null;
  return h('button', { type: 'button', class: 'nw-view-btn', 'data-view': name, 'aria-label': text && text !== label ? `${text}, ${label}` : label, 'aria-keyshortcuts': keyHint || null, title: keyHint ? `${label} (${keyHint})` : label, onclick }, text === '1:1' ? null : viewIcon(name), text ? h('span', null, text) : null, badge);
}

function viewPadButton(name, label, keyHint, act) {
  const onclick = () => {
    openedView.fresh = false;
    viewStateLine(false);
    act();
  };
  return h('button', { type: 'button', class: 'nw-view-pad-btn', 'data-pad': name, 'aria-label': label, 'aria-keyshortcuts': keyHint, title: label, onclick }, viewIcon('pad-' + name));
}

function viewPulse(el) {
  if (!el) return;
  clearTimeout(el._hit);
  el.setAttribute('data-hit', 'on');
  el._hit = setTimeout(() => el.removeAttribute('data-hit'), 180);
}

function viewNotify(msg) {
  const v = openedView;
  if (!v) return;
  clearTimeout(v.noting);
  v.note.textContent = msg;
  v.note.hidden = false;
  v.said.textContent = msg;
  v.noting = setTimeout(() => { if (openedView === v) v.note.hidden = true; }, 1800);
}

function lendToView(node, slot, lent = () => slot.childNodes) {
  const hold = h('div', { class: 'nw-view-hold', style: `height:${node.getBoundingClientRect().height}px` });
  node.replaceWith(hold);
  slot.append(node);
  return () => hold.replaceWith(...lent());
}

function viewCaption(card) {
  const now = card.querySelector(':scope > .mc-now');
  const caption = card.querySelector(':scope > .fig-cap, :scope > figcaption, :scope > .mk-cap');
  const pins = card.querySelector(':scope > .nw-pin-list');
  const key = card.querySelector(':scope > .nw-key');
  if (!now && !caption && !pins && !key) return null;
  const nowSlot = h('div', { class: 'nw-view-now', role: 'status' });
  const state = now ? h('div', { class: 'nw-view-state', role: 'status', hidden: '' }) : null;
  const copy = h('div', { html: caption?.innerHTML || '' });
  if (pins) copy.append(pins.cloneNode(true));
  $$('[data-nw-t], [id], [tabindex]', copy).forEach((n) => ['data-nw-t', 'id', 'tabindex'].forEach((name) => n.removeAttribute(name)));
  const keySlot = h('div');
  const text = h('div', { class: 'nw-view-cap', id: 'nw-view-cap' }, nowSlot, copy, keySlot);
  const show = (on) => {
    text.hidden = !on;
    fold.setAttribute('aria-expanded', String(on));
    if (!now) return;
    (on ? nowSlot : state).append(now);
    state.hidden = true;
  };
  const toggle = () => {
    const on = text.hidden;
    if (viewCaptionHasRoom()) viewCaptionShown = on;
    show(on);
  };
  const fold = h('button', { type: 'button', class: 'nw-view-btn nw-view-fold', 'aria-controls': 'nw-view-cap', 'aria-label': T.viewCap, onclick: toggle }, viewIcon('fold'), h('span', null, T.viewCap));
  return { foot: h('div', { class: 'nw-view-foot' }, fold, text), now, nowSlot, key, keySlot, state, show };
}

const viewCaptionHasRoom = () => !openedView.turned && openedView.box.clientHeight >= VIEW_LOW;

function viewStateLine(on) {
  const line = openedView?.caption?.state;
  if (line) line.hidden = !on || !line.firstChild;
}

function viewUnit(art, width) {
  const drawn = art.viewBox?.baseVal?.width;
  if (drawn) return width / drawn;
  const scaled = art.querySelector('.mk-scaler');
  return scaled ? new DOMMatrixReadOnly(getComputedStyle(scaled).transform).a : 1;
}

function viewClosePopovers(refocusTrigger = false) {
  const v = openedView;
  if (!v) return false;
  let closed = false;
  for (const [panel, trigger] of [[v.menu, v.percent], [v.panPop, v.tools.pan], [v.saveMenu, v.tools.save]]) {
    if (!panel || panel.hidden) continue;
    panel.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (refocusTrigger) trigger.focus({ preventScroll: true });
    closed = true;
  }
  return closed;
}

function viewListKey(e, list, selector) {
  if (list.hidden) return;
  const items = $$(selector, list);
  const at = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
    e.preventDefault();
    e.stopPropagation();
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items[next]?.focus({ preventScroll: true });
  }
}

function viewMenuToggle() {
  const v = openedView;
  if (!v) return;
  const wasOpen = !v.menu.hidden;
  viewClosePopovers(false);
  if (wasOpen) return;
  const size = viewRoom();
  const minPct = Math.ceil(v.min * size.unit * 100 - 0.01);
  const maxPct = Math.floor(v.max * size.unit * 100 + 0.01);
  const shown = Math.round(v.k * size.unit * 100);
  const fitPct = Math.round(v.fit * size.unit * 100);
  const centre = () => [v.stage.clientWidth / 2, v.stage.clientHeight / 2];
  const pick = (fn) => {
    v.fresh = false;
    viewStateLine(false);
    fn();
    viewClosePopovers(true);
  };
  const items = VIEW_PRESETS.filter((p) => p >= minPct && p <= maxPct).map((p) => {
    const active = Math.abs(shown - p) <= 1 && !(v.atFit && Math.abs(fitPct - p) > 1);
    return h('button', { type: 'button', class: 'nw-view-item', role: 'menuitemradio', 'aria-checked': String(active), onclick: () => pick(() => viewZoom(p / (100 * size.unit), centre(), true)) }, h('span', { class: 'nw-view-item-val' }, p + '%'), p === 100 ? h('span', { class: 'nw-view-item-tag' }, '1:1') : null);
  });
  const fitItem = h('button', { type: 'button', class: 'nw-view-item', role: 'menuitemradio', 'aria-checked': String(v.atFit), onclick: () => pick(() => viewFit(true)) }, h('span', null, T.viewFit), h('span', { class: 'nw-view-item-tag' }, fitPct + '%'));
  v.menu.replaceChildren(...items, items.length ? h('div', { class: 'nw-view-sep', role: 'separator' }) : null, fitItem);
  v.menu.hidden = false;
  v.percent.setAttribute('aria-expanded', 'true');
  (v.menu.querySelector('[aria-checked="true"]') || v.menu.querySelector('[role="menuitemradio"]'))?.focus({ preventScroll: true });
}

function viewPanToggle() {
  const v = openedView;
  if (!v) return;
  const wasOpen = !v.panPop.hidden;
  viewClosePopovers(false);
  if (wasOpen) return;
  v.panPop.hidden = false;
  v.tools.pan.setAttribute('aria-expanded', 'true');
  (v.panPop.querySelector('.nw-view-pad-btn:not([aria-disabled="true"])') || v.pad.up).focus({ preventScroll: true });
}

function viewSaveToggle() {
  const v = openedView;
  if (!v) return;
  const wasOpen = !v.saveMenu.hidden;
  viewClosePopovers(false);
  if (wasOpen) return;
  const isSvg = v.pan.firstElementChild instanceof SVGSVGElement;
  const canCopy = !!(navigator.clipboard?.write && typeof ClipboardItem === 'function');
  const item = (label, tag, act) => h('button', { type: 'button', class: 'nw-view-item', role: 'menuitem', onclick: () => { viewClosePopovers(true); act(); } }, h('span', null, label), tag ? h('span', { class: 'nw-view-item-tag' }, tag) : null);
  const items = [];
  if (canCopy) {
    items.push(item(T.viewCopyImg, 'PNG', viewExportCopy));
    items.push(h('div', { class: 'nw-view-sep', role: 'separator' }));
  }
  if (isSvg) items.push(item(T.viewSaveSvg, T.viewVector, () => viewExportFile('svg')));
  items.push(item(T.viewSavePng, '2×', () => viewExportFile('png')));
  items.push(item(T.viewSaveJpg, '2×', () => viewExportFile('jpeg')));
  v.saveMenu.replaceChildren(...items);
  v.saveMenu.hidden = false;
  v.tools.save.setAttribute('aria-expanded', 'true');
  v.saveMenu.querySelector('[role="menuitem"]')?.focus({ preventScroll: true });
}

function openView(card, opener) {
  closeView();
  const art = card.querySelector(VIEW_ART);
  if (!art) return;
  const pageUnit = viewUnit(art, art.getBoundingClientRect().width);
  const titleText = viewTitle(card);
  const pan = h('div', { class: 'nw-view-pan' });
  const hint = h('p', { class: 'nw-view-hint', hidden: '' });
  const note = h('p', { class: 'nw-view-note', role: 'status', hidden: '' });
  const caption = viewCaption(card);
  const pad = {
    up: viewPadButton('up', T.viewUp, 'ArrowUp', () => viewPlace(openedView.k, openedView.x, openedView.y + VIEW_PAN, true)),
    left: viewPadButton('left', T.viewLeft, 'ArrowLeft', () => viewPlace(openedView.k, openedView.x + VIEW_PAN, openedView.y, true)),
    center: viewPadButton('center', T.viewCenter, 'Home', () => viewCenter(true)),
    right: viewPadButton('right', T.viewRight, 'ArrowRight', () => viewPlace(openedView.k, openedView.x - VIEW_PAN, openedView.y, true)),
    down: viewPadButton('down', T.viewDown, 'ArrowDown', () => viewPlace(openedView.k, openedView.x, openedView.y - VIEW_PAN, true)),
  };
  const dpad = h('div', { class: 'nw-view-pad', role: 'group', 'aria-label': T.viewPan }, pad.up, pad.left, pad.center, pad.right, pad.down);
  const keysCue = h('div', { class: 'nw-view-keys', 'aria-hidden': 'true' },
    h('span', null, h('kbd', null, '+'), h('kbd', null, '−'), ' ', T.viewKeysZoom),
    h('span', null, h('kbd', null, '←↑↓→'), ' ', T.viewKeysPan),
    h('span', null, h('kbd', null, '⇧'), ' ', T.viewKeysFast));
  const panPop = h('div', { class: 'nw-view-pop', role: 'group', 'aria-label': T.viewPan, hidden: '' }, dpad, keysCue);
  const stage = h('div', { class: 'nw-view-stage', tabindex: '0', role: 'region', 'aria-label': T.viewStage }, pan, hint, note, caption?.state);
  const menu = h('div', { class: 'nw-view-menu', role: 'menu', 'aria-label': T.viewPresets, hidden: '', onkeydown: (e) => viewListKey(e, menu, '[role="menuitemradio"]') });
  const saveMenu = h('div', { class: 'nw-view-menu nw-view-menu-end', role: 'menu', 'aria-label': T.viewSaveMenu, hidden: '', onkeydown: (e) => viewListKey(e, saveMenu, '[role="menuitem"]') });
  const percent = h('button', { type: 'button', class: 'nw-view-btn nw-view-pct', 'aria-haspopup': 'menu', 'aria-expanded': 'false', title: T.viewPresets, onclick: viewMenuToggle });
  const said = h('span', { class: 'nw-said', role: 'status' });
  const centre = () => [stage.clientWidth / 2, stage.clientHeight / 2];
  const panBtn = h('button', { type: 'button', class: 'nw-view-btn', 'data-view': 'pan', 'aria-haspopup': 'true', 'aria-expanded': 'false', 'aria-label': T.viewPan, title: `${T.viewPan} (←↑↓→)`, onclick: viewPanToggle }, viewIcon('pan'));
  const saveBtn = h('button', { type: 'button', class: 'nw-view-btn', 'data-view': 'save', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': T.viewSave, title: T.viewSaveMenu, onclick: viewSaveToggle }, viewIcon('save'), h('span', null, T.viewSave));
  const tools = {
    out: viewButton('out', T.viewOut, () => viewZoom(openedView.k / VIEW_STEP, centre(), true), null, '-'),
    in: viewButton('in', T.viewIn, () => viewZoom(openedView.k * VIEW_STEP, centre(), true), null, '+'),
    fit: viewButton('fit', T.viewFit, () => viewFit(true), T.viewFit, '0'),
    real: viewButton('real', T.viewReal, () => viewZoom(1 / viewRoom().unit, centre(), true), '1:1', '1'),
    pan: panBtn,
    turn: viewButton('turn', T.viewTurn, viewTurn, T.viewTurn),
    save: saveBtn,
    full: document.fullscreenEnabled ? viewButton('full', T.viewFull, viewFullScreen, T.viewFull) : null,
  };
  const zoomBox = h('div', { class: 'nw-view-zoom' }, tools.out, percent, tools.in, menu);
  const panBox = h('div', { class: 'nw-view-anchor' }, tools.pan, panPop);
  const saveBox = h('div', { class: 'nw-view-anchor' }, tools.save, saveMenu);
  const title = h('div', { class: 'nw-view-title', id: 'nw-view-title' }, titleText);
  const close = h('button', { type: 'button', class: 'nw-view-btn nw-view-close', 'aria-label': T.close, 'aria-keyshortcuts': 'Escape', autofocus: '', onclick: closeView }, viewIcon('close'), h('span', null, T.close));
  const bar = h('div', { class: 'nw-view-bar' }, title, h('div', { class: 'nw-view-tools', role: 'group', 'aria-label': T.viewTools }, zoomBox, tools.fit, tools.real, panBox, tools.turn, saveBox, tools.full, said), close);
  const screen = h('div', { class: 'nw-view-box' }, bar, stage, caption?.foot);
  const box = h('dialog', { class: 'nw-view', 'aria-labelledby': 'nw-view-title' }, screen);
  box.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (!viewClosePopovers(true)) closeView();
  });
  box.addEventListener('close', () => { if (openedView?.box === box) closeView(); });
  box.addEventListener('pointerdown', (e) => {
    if (!menu.hidden && !zoomBox.contains(e.target)) viewClosePopovers(false);
    else if (!panPop.hidden && !panBox.contains(e.target)) viewClosePopovers(false);
    else if (!saveMenu.hidden && !saveBox.contains(e.target)) viewClosePopovers(false);
  });
  box.addEventListener('focusin', viewReveal);
  box.addEventListener('wheel', viewWheel, { passive: false });
  stage.addEventListener('click', (e) => { if (e.target.closest(VIEW_STATE)) viewStateLine(true); });
  card.append(box);
  const back = [lendToView(art, pan)];
  if (caption?.now) back.push(lendToView(caption.now, caption.nowSlot, () => [caption.now]));
  if (caption?.key) back.push(lendToView(caption.key, caption.keySlot, () => [caption.key]));
  const stops = new Map($$(VIEW_ACTIVE, pan).map((n) => [n, n.getAttribute('tabindex')]));
  stops.forEach((was, n) => n.setAttribute('tabindex', '0'));
  openedView = { box, screen, stage, pan, hint, note, percent, menu, panPop, saveMenu, said, tools, pad, caption, opener, back, stops, pageUnit, titleText, at: [scrollX, scrollY], k: 1, x: 0, y: 0, fit: 1, min: VIEW_TINY, max: VIEW_DEEP, atFit: true, turned: false, wide: null, dragged: false, fresh: true, hinted: new Set(), hintShown: null };
  box.showModal();
  art._fit?.();
  caption?.show(viewCaptionShown && viewCaptionHasRoom());
  viewPointers(stage);
  openedView.watch = new ResizeObserver(() => { cancelAnimationFrame(openedView?.settling); if (openedView) openedView.settling = requestAnimationFrame(viewResized); });
  openedView.watch.observe(stage);
  openedView.watch.observe(pan);
  viewResized();
  paintMarks();
}

function closeView() {
  const v = openedView;
  if (!v) return;
  openedView = null;
  v.watch.disconnect();
  cancelAnimationFrame(v.settling);
  clearTimeout(v.saying);
  clearTimeout(v.noting);
  if (pop && v.box.contains(pop)) closePop();
  if (document.fullscreenElement && v.box.contains(document.fullscreenElement)) document.exitFullscreen().catch(() => {});
  v.stops.forEach((was, n) => { if (was == null) n.removeAttribute('tabindex'); else n.setAttribute('tabindex', was); });
  v.back.forEach((put) => put());
  if (v.box.open) v.box.close();
  v.box.remove();
  scrollTo(...v.at);
  v.opener?.focus({ preventScroll: true });
  paintMarks();
}

function viewRoom() {
  const { stage, pan, pageUnit } = openedView;
  const art = pan.firstElementChild;
  const unit = art ? viewUnit(art, pan.offsetWidth) : 1;
  const sameAsOnPage = art?.viewBox ? 1 : pageUnit / unit;
  return { room: [stage.clientWidth, stage.clientHeight], own: [pan.offsetWidth, pan.offsetHeight], unit, sameAsOnPage };
}
function viewContain({ room, own }, turned) {
  const [w, tall] = turned ? [own[1], own[0]] : own;
  return Math.min((room[0] - 2 * VIEW_EDGE) / w, (room[1] - 2 * VIEW_EDGE) / tall);
}
function viewBounds(size, turned) {
  const fit = Math.min(viewContain(size, turned), VIEW_LARGE / size.unit);
  return { fit, min: Math.min(fit, 1 / size.unit) * VIEW_TINY, max: fit * VIEW_DEEP };
}
function viewDims(size, turned, k) {
  return (turned ? [size.own[1], size.own[0]] : size.own).map((side) => side * k);
}
function viewRange(side, room) {
  return side <= room - 2 * VIEW_EDGE ? [VIEW_EDGE, room - VIEW_EDGE - side] : [room - VIEW_EDGE - side, VIEW_EDGE];
}

function viewPlace(k, x, y, glide = false) {
  const v = openedView;
  const size = viewRoom();
  if (!size.own[0] || !size.own[1] || size.room[0] <= 2 * VIEW_EDGE || size.room[1] <= 2 * VIEW_EDGE) return;
  const bounds = viewBounds(size, v.turned);
  v.fit = bounds.fit;
  v.min = bounds.min;
  v.max = bounds.max;
  v.k = clamp(k, v.min, v.max);
  const [w, tall] = viewDims(size, v.turned, v.k);
  const [minX, maxX] = viewRange(w, size.room[0]);
  const [minY, maxY] = viewRange(tall, size.room[1]);
  v.x = clamp(x, minX, maxX);
  v.y = clamp(y, minY, maxY);
  v.pan.classList.toggle('glide', glide);
  v.stage.classList.toggle('glide', glide);
  v.stage.classList.toggle('turned', v.turned);
  v.stage.style.setProperty('--vx', v.x.toFixed(1) + 'px');
  v.stage.style.setProperty('--vy', v.y.toFixed(1) + 'px');
  v.pan.style.transform = v.turned ? `translate(${v.x + w}px, ${v.y}px) rotate(90deg) scale(${v.k})` : `translate(${v.x}px, ${v.y}px) scale(${v.k})`;
  viewTell(size, [minX, maxX], [minY, maxY], [w, tall]);
}

function viewFit(glide = false) {
  const v = openedView;
  const size = viewRoom();
  if (!size.own[0] || !size.own[1] || size.room[0] <= 2 * VIEW_EDGE || size.room[1] <= 2 * VIEW_EDGE) return;
  const { fit } = viewBounds(size, v.turned);
  const [w, tall] = viewDims(size, v.turned, fit);
  viewPlace(fit, (size.room[0] - w) / 2, (size.room[1] - tall) / 2, glide);
}

function viewCenter(glide = false) {
  const v = openedView;
  const size = viewRoom();
  if (!size.own[0] || !size.own[1] || size.room[0] <= 2 * VIEW_EDGE || size.room[1] <= 2 * VIEW_EDGE) return;
  const [w, tall] = viewDims(size, v.turned, v.k);
  viewPlace(v.k, (size.room[0] - w) / 2, (size.room[1] - tall) / 2, glide);
}

function viewStart() {
  const v = openedView;
  const before = viewRoom();
  if (!before.own[0] || !before.own[1] || before.room[0] <= 2 * VIEW_EDGE || before.room[1] <= 2 * VIEW_EDGE) return;
  const gain = viewContain(before, true) / viewContain(before, false);
  v.fresh = true;
  v.turned = touch() && before.room[1] > before.room[0] && gain >= VIEW_TURN_GAIN;
  v.caption?.show(viewCaptionShown && viewCaptionHasRoom());
  const size = viewRoom();
  const { fit } = viewBounds(size, v.turned);
  const k = Math.max(fit, size.sameAsOnPage);
  const [w, tall] = viewDims(size, v.turned, k);
  const at = (side, room, edge) => (side <= room - 2 * VIEW_EDGE ? (room - side) / 2 : edge);
  viewPlace(k, at(w, size.room[0], v.turned ? -Infinity : VIEW_EDGE), at(tall, size.room[1], VIEW_EDGE));
}

function viewZoom(k, [px, py], glide = false) {
  const v = openedView;
  const next = clamp(k, v.min, v.max);
  viewPlace(next, px - (px - v.x) * next / v.k, py - (py - v.y) * next / v.k, glide);
}

const viewAtFitScale = () => Math.abs(openedView.k - openedView.fit) <= openedView.fit * 0.001;

function viewTell(size, [minX, maxX], [minY, maxY], [w, tall]) {
  const v = openedView;
  const shown = Math.round(v.k * size.unit * 100);
  const real = 1 / size.unit;
  const centered = Math.abs(v.x - (size.room[0] - w) / 2) < 1 && Math.abs(v.y - (size.room[1] - tall) / 2) < 1;
  v.atFit = viewAtFitScale() && centered;
  v.percent.textContent = shown + '%';
  v.percent.setAttribute('aria-label', `${shown}%, ${T.viewPresets}`);
  v.tools.out.setAttribute('aria-disabled', String(v.k <= v.min * 1.001));
  v.tools.fit.setAttribute('aria-disabled', String(v.atFit));
  v.tools.in.setAttribute('aria-disabled', String(v.k >= v.max * 0.999));
  v.tools.real.hidden = real < v.min * 0.999 || real > v.max * 1.001 || Math.abs(real - v.fit) <= v.fit * 0.02;
  v.tools.real.setAttribute('aria-disabled', String(Math.abs(v.k - real) < real * 0.001));
  v.pad.left.setAttribute('aria-disabled', String(v.x >= maxX - 0.5));
  v.pad.right.setAttribute('aria-disabled', String(v.x <= minX + 0.5));
  v.pad.up.setAttribute('aria-disabled', String(v.y >= maxY - 0.5));
  v.pad.down.setAttribute('aria-disabled', String(v.y <= minY + 0.5));
  v.pad.center.setAttribute('aria-disabled', String(centered));
  v.tools.pan.hidden = touch() || v.box.clientHeight < VIEW_LOW;
  if (v.tools.pan.hidden && !v.panPop.hidden) viewClosePopovers(false);
  const gain = viewContain(size, true) / viewContain(size, false);
  v.tools.turn.hidden = !v.turned && !(touch() && gain >= VIEW_TURN_GAIN);
  v.tools.turn.setAttribute('aria-pressed', String(v.turned));
  v.tools.full?.setAttribute('aria-pressed', String(!!document.fullscreenElement));
  viewHint(!v.fresh || v.tools.turn.hidden ? null : v.turned ? 'turned' : 'turn');
  clearTimeout(v.saying);
  v.saying = setTimeout(() => { v.said.textContent = T.viewScale.replace('{n}', shown); }, 400);
}

function viewHint(name) {
  const v = openedView;
  if (v.hintShown !== name) v.hint.hidden = true;
  if (!name || v.hinted.has(name)) return;
  v.hinted.add(name);
  let seen = null;
  try { seen = localStorage.getItem('nw:view-' + name); localStorage.setItem('nw:view-' + name, '1'); } catch {}
  v.hintShown = name;
  v.hint.textContent = T[VIEW_HINTS[name]];
  v.hint.hidden = !!seen;
}

function viewTurn() {
  const v = openedView;
  v.turned = !v.turned;
  v.hint.hidden = true;
  v.caption?.show(viewCaptionShown && viewCaptionHasRoom());
  viewFit(true);
}

function viewFullScreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else openedView.screen.requestFullscreen().catch(() => {});
}

function viewResized() {
  const v = openedView;
  if (!v) return;
  const wide = v.box.clientWidth > v.box.clientHeight;
  const flipped = v.wide !== null && wide !== v.wide;
  v.wide = wide;
  if (v.fresh || flipped) viewStart();
  else if (v.atFit) viewFit(false);
  else viewPlace(v.k, v.x, v.y);
}

function viewPointers(stage) {
  const held = new Map();
  let lastTap = null;
  const spot = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const tap = (e, at) => {
    const twice = lastTap && e.timeStamp - lastTap.time < VIEW_TWICE_MS && far(at, lastTap.at) < VIEW_TWICE_PX;
    lastTap = twice ? null : { time: e.timeStamp, at };
    if (!twice || e.target.closest?.(VIEW_ACTIVE)) return;
    if (viewAtFitScale()) viewZoom(Math.max(openedView.fit * 2, 1 / viewRoom().unit), at, true);
    else viewFit(true);
  };
  stage.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    if (!e.target.closest?.(VIEW_ACTIVE + ', button')) stage.focus({ preventScroll: true });
    if (!held.size) openedView.dragged = false;
    held.set(e.pointerId, { from: spot(e), at: spot(e) });
    openedView.fresh = false;
    openedView.hint.hidden = true;
    if (!e.target.closest?.(VIEW_STATE)) viewStateLine(false);
  });
  stage.addEventListener('pointermove', (e) => {
    const v = openedView;
    const one = held.get(e.pointerId);
    if (!one) return;
    const now = spot(e);
    const other = [...held.values()].find((p) => p !== one);
    if (!v.dragged && !other && far(now, one.from) < VIEW_PRESS) return;
    if (!v.dragged) {
      v.dragged = true;
      stage.classList.add('drag');
      viewStateLine(false);
    }
    if (!stage.hasPointerCapture(e.pointerId)) stage.setPointerCapture(e.pointerId);
    if (other && far(one.at, other.at) > 0) {
      const middle = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const [was, is] = [middle(one.at, other.at), middle(now, other.at)];
      v.x += is[0] - was[0];
      v.y += is[1] - was[1];
      viewZoom(v.k * far(now, other.at) / far(one.at, other.at), is);
    } else viewPlace(v.k, v.x + now[0] - one.at[0], v.y + now[1] - one.at[1]);
    one.at = now;
  });
  const lift = (e) => {
    if (!held.delete(e.pointerId) || held.size) return;
    stage.classList.remove('drag');
    if (!openedView.dragged && e.type === 'pointerup') tap(e, spot(e));
  };
  stage.addEventListener('dragstart', (e) => e.preventDefault());
  stage.addEventListener('pointerup', lift);
  stage.addEventListener('pointercancel', lift);
}

function viewWheel(e) {
  const v = openedView;
  if (e.target.closest('.nw-view-foot, .nw-view-menu, .nw-view-pop')) return;
  e.preventDefault();
  if (!v.stage.contains(e.target)) return;
  viewClosePopovers(false);
  v.fresh = false;
  viewStateLine(false);
  const unit = e.deltaMode ? 16 : 1;
  const r = v.stage.getBoundingClientRect();
  if (e.ctrlKey || e.metaKey) { viewZoom(v.k * Math.exp(-clamp(e.deltaY * unit, -24, 24) * 0.012), [e.clientX - r.left, e.clientY - r.top]); return; }
  const sideways = e.shiftKey && !e.deltaX;
  viewPlace(v.k, v.x - (sideways ? e.deltaY : e.deltaX) * unit, v.y - (sideways ? 0 : e.deltaY) * unit);
}

function viewReveal(e) {
  const v = openedView;
  if (!v || !v.pan.contains(e.target) || !e.target.matches(':focus-visible')) return;
  const node = e.target.getBoundingClientRect();
  const room = v.stage.getBoundingClientRect();
  const shift = (from, to, low, high) => (from < low ? low - from : to > high ? high - to : 0);
  const across = shift(node.left, node.right, room.left + VIEW_EDGE, room.right - VIEW_EDGE);
  const down = shift(node.top, node.bottom, room.top + VIEW_EDGE, room.bottom - VIEW_EDGE);
  if (!across && !down) return;
  v.fresh = false;
  viewPlace(v.k, v.x + across, v.y + down);
}

function viewKey(e) {
  const v = openedView;
  if (!v || e.altKey) return;
  if (e.target !== document && e.target !== document.body && !v.box.contains(e.target)) return;
  if (e.target.matches?.('input, textarea, select')) return;
  if (!v.menu.hidden || !v.saveMenu.hidden) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      viewClosePopovers(true);
    } else if (e.key === 'Tab') {
      viewClosePopovers(false);
    }
    return;
  }
  if (!v.panPop.hidden && e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    viewClosePopovers(true);
    return;
  }
  const mod = e.metaKey || e.ctrlKey;
  v.dragged = false;
  const node = !mod && v.pan.contains(e.target) && e.target.closest(VIEW_ACTIVE);
  if (node && !node.matches('a[href]') && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    node.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    return;
  }
  const centre = [v.stage.clientWidth / 2, v.stage.clientHeight / 2];
  const stride = e.shiftKey ? VIEW_PAN_FAST : VIEW_PAN;
  const glide = !e.repeat;
  const zoomIn = e.key === '+' || e.key === '=' || e.code === 'Equal' || e.code === 'NumpadAdd';
  const zoomOut = e.key === '-' || e.key === '_' || e.code === 'Minus' || e.code === 'NumpadSubtract';
  const fitKey = e.key === '0' || e.code === 'Digit0' || e.code === 'Numpad0';
  const realKey = e.key === '1' || e.code === 'Digit1' || e.code === 'Numpad1';
  let act = null;
  let flash = null;
  if (zoomIn) {
    act = () => viewZoom(v.k * VIEW_STEP, centre, glide);
    flash = v.tools.in;
  } else if (zoomOut) {
    act = () => viewZoom(v.k / VIEW_STEP, centre, glide);
    flash = v.tools.out;
  } else if (fitKey) {
    act = () => viewFit(glide);
    flash = v.tools.fit;
  } else if (realKey && !v.tools.real.hidden) {
    act = () => viewZoom(1 / viewRoom().unit, centre, glide);
    flash = v.tools.real;
  } else if (!mod) {
    const move = {
      ArrowLeft: [stride, 0, v.pad.left],
      ArrowRight: [-stride, 0, v.pad.right],
      ArrowUp: [0, stride, v.pad.up],
      ArrowDown: [0, -stride, v.pad.down],
    }[e.key];
    if (move) {
      act = () => viewPlace(v.k, v.x + move[0], v.y + move[1], glide);
      flash = move[2];
    } else if (e.key === 'Home') {
      act = () => viewCenter(glide);
      flash = v.pad.center;
    }
  }
  if (!act) return;
  e.preventDefault();
  v.fresh = false;
  viewStateLine(false);
  act();
  viewPulse(flash);
}

document.addEventListener('keydown', viewKey);
addEventListener('click', (e) => {
  const v = openedView;
  if (!v) return;
  if (e.isTrusted && v.dragged && v.stage.contains(e.target)) {
    v.dragged = false;
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  if (e.target.closest?.('a[href]')) closeView();
}, true);
addEventListener('hashchange', closeView);
document.addEventListener('fullscreenchange', () => { if (openedView) viewResized(); });
