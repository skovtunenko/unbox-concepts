/* ubc: the map page. The first drawing is the whole map. When the topic does not fit in it, each other drawing is the map of one part, and a box of the whole map opens it. A concept has one home: the box that links to its row or its lesson, which gives the box its id. The same concept on another map is a box that links to that home on this page: it stands with no fill. The band of the map of a part holds a small drawing of the whole map with that part lit, which goes back to it. */
const MAP_PAGE = /\/concepts(?:\.packed)?\.html$/;
const MAP_BOX = 'svg a[href], svg [data-go]';
const BOX_SHAPE = ':scope > :is(rect, path, ellipse, circle, polygon)';
const DOUBLE_FRAME_GAP = 4;
const SMALL_HEIGHT_PX = 20, SMALL_MOST_WIDE_PX = 44;
const wordsOfBox = (box) => ['text.name', 'text'].map((words) => $$(words, box).map((line) => line.textContent).join(' ')).find(Boolean) || box.textContent;
const nameOfBox = (box) => nameOnOneLine(box.dataset.comment || box.dataset.name || box.getAttribute('aria-label') || wordsOfBox(box));
const placeOfBox = (box) => {
  const url = urlOf(box);
  return url?.hash && bare(url.href) === bare(location.href) ? byHash(url.hash) : null;
};
function mapsOfPage() {
  return $$('main :is(figure, doc-flow)').filter((map) => $('svg', map) && !map.parentElement.closest('figure, doc-flow'));
}
function nameHomes(maps) {
  maps.flatMap((map) => $$(MAP_BOX, map)).forEach((box) => {
    const url = urlOf(box);
    const id = url && bare(url.href) !== bare(location.href) ? decodeURIComponent(url.hash.slice(1)) : '';
    if (id && !document.getElementById(id)) box.id = id;
  });
}
function doubleFrame(box) {
  const face = $(BOX_SHAPE, box);
  if (face?.tagName !== 'rect') return;
  const [x, y, width, height] = ['x', 'y', 'width', 'height'].map((name) => face[name].baseVal.value);
  face.after(svg('rect', { class: 'nw-inner', x: x + DOUBLE_FRAME_GAP, y: y + DOUBLE_FRAME_GAP, width: width - 2 * DOUBLE_FRAME_GAP, height: height - 2 * DOUBLE_FRAME_GAP, rx: 4 }));
}
function wholeInSmall(whole, lit) {
  const drawing = $('svg', whole);
  const around = drawing.getBoundingClientRect();
  const boxes = $$(MAP_BOX, whole).map((box) => {
    const at = ($(BOX_SHAPE, box) || box).getBoundingClientRect();
    return svg('rect', { class: box === lit ? 'on' : null, x: at.left - around.left, y: at.top - around.top, width: at.width, height: at.height, rx: 10 });
  });
  const [width, height] = [around.width || 1, around.height || 1];
  return svg('svg', { class: 'nw-small', viewBox: `0 0 ${width} ${height}`, 'aria-hidden': 'true', style: `width: ${Math.min(SMALL_MOST_WIDE_PX, SMALL_HEIGHT_PX * width / height)}px !important; height: ${SMALL_HEIGHT_PX}px !important; min-width: 0 !important` }, boxes);
}
function openPart(box, part, whole) {
  if (box.classList.contains('nw-opens')) return;
  const name = nameOfBox(box);
  box.id ||= 'open-' + part.id;
  box.dataset.name = name;
  box.classList.add('nw-opens');
  box.setAttribute('aria-label', T.partOpen.replace('{name}', name));
  const band = $(':scope > .mk-label', part);
  if (band && !$('.nw-whole', band)) {
    const back = h('a', { class: 'nw-whole anchor', href: '#' + box.id, 'aria-label': T.wholeShow.replace('{name}', name) }, wholeInSmall(whole, box), h('span', null, T.whole));
    band.insertBefore(back, $(':scope > .nw-view-open', band));
  }
  doubleFrame(box);
}
function linkMaps() {
  if (!MAP_PAGE.test(location.pathname)) return;
  document.documentElement.classList.add('nw-map-page');
  const maps = mapsOfPage(), [whole] = maps;
  nameHomes(maps);
  maps.forEach((map) => $$(MAP_BOX, map).forEach((box) => {
    const place = placeOfBox(box);
    if (!place || place === map) return;
    if (map === whole && maps.includes(place)) {
      openPart(box, place, whole);
      return;
    }
    const home = maps.find((one) => one !== map && one.contains(place));
    if (!home) return;
    const name = nameOfBox(box);
    box.dataset.name = name;
    box.classList.add('nw-away');
    box.setAttribute('aria-label', T.onOtherMap.replace('{name}', name).replace('{map}', viewTitle(home)));
  }));
  maps.forEach((map) => addToKey(map, [['opens', T.opensMap], ['away', T.awayFromMap]].filter(([kind]) => $('.nw-' + kind, map)).map(([kind, meaning]) => signOf([h('i', { class: 'box ' + kind }), meaning]))));
}
function boxesOfParts() {
  return $$('.nw-opens').flatMap((opener) => $$('svg [id]', placeOfBox(opener)).filter((box) => box.matches('a[href], [data-go]') && !box.matches('.nw-away')).map((box) => [box, opener]));
}
