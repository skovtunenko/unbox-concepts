
const FLIGHT_MS = 340;
const FLIGHT_GAP_MS = 35;
const lessMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const spotsOf = (nodes) => nodes.map((node) => node.getBoundingClientRect());
const beadsInWindow = () => (pop ? $$('.nw-member-bead', pop) : []);
const beadsInTray = () => $$('.nw-tray-bead', tray);
let leftTheTray = [];
function keepSpotsOfTheTray() {
  leftTheTray = spotsOf(beadsInTray());
  queueMicrotask(() => { leftTheTray = []; });
}
function ghostOf(node, spot, steps, timing) {
  const ghost = node.cloneNode(true);
  ghost.classList.add('nw-flying');
  ghost.inert = true;
  Object.assign(ghost.style, { left: `${spot.left}px`, top: `${spot.top}px`, width: `${spot.width}px`, height: `${spot.height}px` });
  document.body.append(ghost);
  const run = ghost.animate(steps, timing);
  run.onfinish = () => ghost.remove();
  run.oncancel = () => ghost.remove();
}
function fly(from, to) {
  if (lessMotion()) return;
  to.slice(0, from.length).forEach((bead, i) => {
    const [start, end] = [from[i], bead.getBoundingClientRect()];
    if (!start.width || !end.width) return;
    const timing = { duration: FLIGHT_MS, delay: i * FLIGHT_GAP_MS, easing: 'cubic-bezier(.3, 1.25, .5, 1)', fill: 'backwards' };
    ghostOf(bead, end, [{ transform: `translate(${start.left - end.left}px, ${start.top - end.top}px)` }, { transform: 'none' }], timing);
    bead.animate([{ opacity: 0 }, { opacity: 0 }], { ...timing, easing: 'linear' });
  });
}
function leaveOut(t, some, bead, fromKeyboard) {
  const [spot, place] = [bead.getBoundingClientRect(), beadsInWindow().indexOf(bead)];
  const rest = oneOf(membersOf(t).filter((one) => !some.includes(one)));
  moveMarks(t, rest);
  openFeedback(rest);
  if (fromKeyboard) ($$('.nw-member', pop)[place] || $$('.nw-member', pop).at(-1))?.focus();
  if (!lessMotion()) ghostOf(bead, spot, [{ opacity: 1 }, { opacity: 0, transform: 'scale(2)' }], { duration: FLIGHT_MS, easing: 'ease-out' });
}
const clearShownPlace = () => $$('.nw-tint:is(.here, .out)', over).forEach((frame) => frame.remove());
function showOnPage(some, look) {
  const show = () => {
    clearShownPlace();
    over.prepend(...frames(some.filter(shown)).map((frame) => { frame.classList.add(look); return frame; }));
  };
  return { onmouseenter: show, onmouseleave: clearShownPlace, onfocus: () => { if (byKeys()) show(); }, onblur: clearShownPlace };
}
function memberRow(t, some, number) {
  const name = placeName(some);
  const title = inRow(some) ? countOf(some) : titleOf(some[0]);
  const kind = some.length > 1 && !inRow(some) ? countOf(some) : kindName(some[0]);
  const bead = h('span', { class: 'nw-member-bead' }, number);
  const go = h('button', { type: 'button', class: 'nw-member', title: name, 'aria-label': number ? `${number}. ${name}` : name, 'aria-keyshortcuts': 'Delete', onclick: () => goToPlace(t, some), ...showOnPage(some, 'here') },
    bead, h('span', { class: 'nw-member-name' }, title), h('small', null, kind));
  const out = h('button', { type: 'button', class: 'nw-out', title: T.leaveOut, 'aria-label': `${T.leaveOut}: ${name}`, onclick: (e) => leaveOut(t, some, bead, e.detail === 0), ...showOnPage(some, 'out') },
    icon('cross'), h('span', { 'aria-hidden': 'true' }, T.takeOut));
  const leaveWithKey = (e) => {
    if (e.key !== 'Delete' && e.key !== 'Backspace') return;
    e.preventDefault();
    e.stopPropagation();
    leaveOut(t, some, bead, true);
  };
  return h('li', { onkeydown: leaveWithKey }, go, out);
}
function membersBox(t) {
  const part = isGroup(t) ? membersOf(t) : [];
  const places = part.length ? pieces(part) : [];
  const inPlaces = places.length > 1;
  const rows = inPlaces ? places : inRow(part) ? [] : part.map((one) => [one]);
  const free = h('button', { type: 'button', class: 'nw-gather', title: T.gatherTitle, onclick: () => gather(t) },
    h('span', { class: 'nw-member-bead free' }, icon('plus')), h('span', { class: 'nw-member-name' }, T.gather), h('kbd', { 'aria-hidden': 'true' }, T.keyClick.replace('{key}', KEY_OF_ONE_BLOCK)));
  return h('div', { class: 'nw-members' }, h('ol', { class: 'nw-parts', 'aria-label': T.places }, rows.map((some, i) => memberRow(t, some, inPlaces ? String(i + 1) : null))), free);
}
