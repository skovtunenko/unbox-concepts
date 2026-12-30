/* ubc: the tray of a group. While the reader chooses the blocks of one remark, by any way, this one bar stands at the bottom of the window: the count in words, a numbered bead for each chosen place, one hint, Done and Cancel. It keeps its place and its size while the count changes. */
const TRAY_NEEDS_PX = 560;
const ON_A_MAC = /mac|iphone|ipad/i.test(navigator.userAgentData?.platform || navigator.platform);
const KEY_OF_ONE_BLOCK = ON_A_MAC ? '⌘' : 'Ctrl';
const trayTitle = h('b', null, T.group);
const trayCount = h('span', { class: 'nw-tray-count' });
const trayBeads = h('ol', { class: 'nw-tray-beads', 'aria-label': T.places });
const trayHint = h('p', { class: 'nw-tray-hint' });
const keyHint = (name) => h('kbd', { 'aria-hidden': 'true' }, name);
const trayDone = h('button', { type: 'button', class: 'nw-btn primary', onclick: () => finishChoice() }, T.done, keyHint('Enter'));
const trayCancel = h('button', { type: 'button', class: 'nw-btn', onclick: () => cancelChoice() }, T.cancel, keyHint('Esc'));
const tray = h('div', { class: 'nw-tray', role: 'group', 'aria-label': T.group, hidden: true, onpointerdown: (e) => e.preventDefault() },
  h('div', { class: 'nw-tray-head' }, icon('stack'), trayTitle, trayCount),
  trayBeads,
  h('div', { class: 'nw-tray-acts' }, trayCancel, trayDone),
  trayHint);
let trayPlaces = [];
function hintOf(way) {
  if (way === 'held') return `${T.hintClick.replace('{key}', KEY_OF_ONE_BLOCK)} ${T.letGo}`;
  if (way === 'sweep') return T.hintSweep;
  if (way === 'selection') return T.hintSelection;
  if (touch()) return T.hintTap;
  return byKeys() ? T.hintKeys : T.hintPick;
}
function trayBead(some, i, places) {
  const name = placeName(some);
  const leaveWithKey = (e) => {
    if (e.key !== 'Delete' && e.key !== 'Backspace') return;
    e.preventDefault();
    leavePlace(some);
  };
  const go = h('button', { type: 'button', class: 'nw-tray-bead', title: name, 'aria-label': `${placeNo(i + 1, places.length)}: ${name}`, 'aria-keyshortcuts': 'Delete', onclick: () => showPlace(some), onkeydown: leaveWithKey }, String(i + 1));
  const out = h('button', { type: 'button', class: 'nw-tray-out', title: T.leaveOut, 'aria-label': `${T.leaveOut}: ${name}`, onclick: () => leavePlace(some) }, icon('cross'));
  return h('li', null, go, out);
}
function samePlaces(a, b) {
  return a.length === b.length && a.every((some, i) => some.length === b[i].length && some.every((t, j) => t === b[i][j]));
}
function markTrayEdges() {
  const first = trayBeads.firstElementChild, last = trayBeads.lastElementChild;
  trayBeads.classList.toggle('more-before', !!first && first.offsetLeft < trayBeads.scrollLeft);
  trayBeads.classList.toggle('more-after', !!last && last.offsetLeft + last.offsetWidth > trayBeads.scrollLeft + trayBeads.clientWidth);
}
function keepInTray(li) {
  if (li) trayBeads.scrollLeft = clamp(trayBeads.scrollLeft, li.offsetLeft + li.offsetWidth - trayBeads.clientWidth + 8, li.offsetLeft - 8);
  markTrayEdges();
}
trayBeads.addEventListener('scroll', markTrayEdges, { passive: true });
trayBeads.addEventListener('wheel', (e) => {
  if (trayBeads.scrollWidth <= trayBeads.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  e.preventDefault();
  trayBeads.scrollLeft += e.deltaY;
}, { passive: false });
function drawTray(now) {
  html.classList.toggle('nw-choosing', !!now);
  if (!now && !tray.hidden) keepSpotsOfTheTray();
  tray.hidden = !now;
  if (!now) {
    trayCount.textContent = '';
    return;
  }
  if (!tray.isConnected) document.body.append(tray);
  const barWidth = bar?.offsetWidth || 0;
  html.style.setProperty('--nw-bar-w', `${barWidth}px`);
  tray.classList.toggle('up', html.clientWidth - 2 * (barWidth + 36) < TRAY_NEEDS_PX);
  const title = groupTitle(now.of);
  trayTitle.textContent = title;
  tray.setAttribute('aria-label', title);
  const count = countOf(now.part);
  if (trayCount.textContent !== count) said.textContent = `${T.group}: ${count}`;
  trayCount.textContent = count;
  trayHint.textContent = hintOf(now.way);
  trayDone.disabled = !now.part.length;
  if (samePlaces(chosenPlaces, trayPlaces) && trayBeads.childElementCount === chosenPlaces.length) return;
  const held = [...trayBeads.children].findIndex((li) => li.contains(document.activeElement));
  trayPlaces = chosenPlaces;
  trayBeads.replaceChildren(...chosenPlaces.map(trayBead));
  if (held >= 0) (trayBeads.children[Math.min(held, chosenPlaces.length - 1)]?.firstChild || trayDone).focus();
  keepInTray(trayBeads.children[chosenPlaces.findIndex((some) => some.includes(picking?.last))]);
}
