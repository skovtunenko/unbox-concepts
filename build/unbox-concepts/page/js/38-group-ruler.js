/* ubc: the ruler of a group. While a group is in use (the hand or the focus on one of its capsules or on the ruler, its window open, or blocks being chosen), a thin strip at the right edge of the window stands for the whole page. It has one tick for each place of the group, the ticks of the places in view are stronger, and a click on a tick goes to the place. It stays for a moment after the hand left the capsule, so the hand can cross the page to it. It stands left of the scrollbar and only in a free margin, so it covers no text; a tick takes the pointer on 24 px by 24 px, at the left of the scrollbar, and two near ticks share the space between them. It is not there on a touch screen and in print. */
const RULER_NEEDS_PX = 28;
const RULER_STAYS_MS = 1500;
const TICK_HIT_PX = 24;
const rulerView = h('div', { class: 'nw-ruler-view' });
const lightRuled = (on) => () => {
  if (ruled.group) light(ruled.group, on);
};
const ruler = h('div', { class: 'nw-layer nw-ruler', role: 'group', 'aria-label': T.ruler, hidden: true, onpointerdown: (e) => e.preventDefault(), onmouseenter: lightRuled(true), onmouseleave: lightRuled(false) }, rulerView);
let ruled = { places: [], go: null, group: null };
let pointedGroup = null, pointerLeft = 0;
function groupUnder(node) {
  const capsule = node.closest?.('.nw-tag.bead');
  if (capsule) return capsule._t;
  const ways = node.closest?.('.nw-ways');
  if (ways) return ways._of;
  return node.closest?.('.nw-ruler') ? ruled.group : null;
}
function forgetPointedGroup() {
  pointerLeft = 0;
  pointedGroup = null;
  drawRuler();
}
function pointerIsOff() {
  if (pointedGroup && !pointerLeft) pointerLeft = setTimeout(forgetPointedGroup, RULER_STAYS_MS);
}
document.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  const t = groupUnder(e.target);
  if (!t) {
    pointerIsOff();
    return;
  }
  clearTimeout(pointerLeft);
  pointerLeft = 0;
  if (pointedGroup === t) return;
  pointedGroup = t;
  drawRuler();
});
html.addEventListener('pointerleave', pointerIsOff);
function groupInUse() {
  if (opened && isGroup(opened)) return opened;
  const held = document.activeElement;
  if (held?._place) return held._t;
  if (ruler.contains(held) && ruled.group?.isConnected) return ruled.group;
  return pointedGroup?.isConnected ? pointedGroup : null;
}
function placesToRule() {
  if (touch() || !root || root.getBoundingClientRect().right > html.clientWidth - RULER_NEEDS_PX) return null;
  if (choice()) return { places: chosenPlaces, go: showPlace, group: null };
  const t = groupInUse();
  const places = t && (t._places || pieces(membersOf(t)));
  return places?.length > 1 ? { places, go: (some) => goToPlace(t, some), group: t } : null;
}
function boxOnPage(some) {
  const seen = some.filter(shown);
  if (seen.length) return boxOf(seen.map(faceOf));
  let holder = faceOf(some[0]);
  while (holder.parentElement && !holder.getClientRects().length) holder = holder.parentElement;
  return holder.getBoundingClientRect();
}
function shareHitAreas(ticks) {
  const boxes = ticks.map((tick) => tick.getBoundingClientRect());
  const roomBetween = (upper, lower) => (upper && lower ? Math.max(0, (lower.top - upper.bottom) / 2) : Infinity);
  ticks.forEach((tick, i) => {
    const missing = Math.max(0, TICK_HIT_PX - boxes[i].height);
    const above = roomBetween(boxes[i - 1], boxes[i]);
    const below = roomBetween(boxes[i], boxes[i + 1]);
    const up = Math.min(missing / 2, above);
    const down = Math.min(missing - up, below);
    tick.style.setProperty('--hit-up', `${Math.min(missing - down, above)}px`);
    tick.style.setProperty('--hit-down', `${down}px`);
  });
}
function seatRuler() {
  if (ruler.hidden) return;
  const tall = html.scrollHeight;
  const share = (px) => `${(100 * px) / tall}%`;
  rulerView.style.top = share(scrollY);
  rulerView.style.height = share(innerHeight);
  const ticks = [...ruler.children].slice(1);
  ruled.places.forEach((some, i) => {
    const tick = ticks[i];
    const box = boxOnPage(some);
    tick.style.top = share(box.top + scrollY);
    tick.style.height = share(box.bottom - box.top);
    tick.classList.toggle('in', box.bottom > 0 && box.top < innerHeight);
  });
  shareHitAreas(ticks);
}
function drawRuler() {
  const now = placesToRule();
  ruler.hidden = !now;
  if (!now) return;
  if (!ruler.isConnected) document.body.append(ruler);
  if (!samePlaces(now.places, ruled.places) || ruler.childElementCount !== now.places.length + 1) {
    const tick = (some, i) => {
      const name = `${placeNo(i + 1, now.places.length)}: ${placeName(some)}`;
      return h('button', { type: 'button', title: name, 'aria-label': name, onclick: () => ruled.go(some) });
    };
    ruler.replaceChildren(rulerView, ...now.places.map(tick));
  }
  ruled = now;
  seatRuler();
}
ruler.addEventListener('focusout', () => setTimeout(drawRuler));
addEventListener('scroll', seatRuler, { passive: true });
