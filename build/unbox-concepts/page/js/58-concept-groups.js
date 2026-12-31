/* ubc: the groups of concepts and their colours. assets/course.js names each group one time, in window.GROUPS, and its place in that list gives its colour. Neighbours in the list differ in lightness too, so a reader who does not tell red from green still tells the first six apart. When the colours end, they come again with dots inside. An element with data-group="id" takes the colour of the group, and an empty heading or pill takes its name. Under each drawing stands a key: the groups that the drawing shows and its signs. A press on a group of the key leaves only its boxes bright. */
const GROUP_COLOURS = [[255, 1], [145, 0], [315, 0], [118, 1], [350, 1], [195, 0], [285, 0], [165, 1]];
const conceptGroups = new Map(window.GROUPS || []);
const NAMED_BY_GROUP = ':is(h2, .pill)[data-group]:empty';
const ofGroup = (id) => `[data-group="${CSS.escape(id)}"]`;
const isDotted = (at) => at >= 2 * GROUP_COLOURS.length;
function colourOfGroup(id, at) {
  const [hue, shade] = GROUP_COLOURS[at % GROUP_COLOURS.length];
  const nextRound = Math.floor(at / GROUP_COLOURS.length) % 2;
  return `${ofGroup(id)} { --hue: ${hue}; --tone-step: ${Math.abs(nextRound - shade)}; --chroma: 1; --dots: ${isDotted(at) ? 'var(--dots-of-tone)' : 'none'}; }`;
}
document.head.append(h('style', null, [...conceptGroups.keys()].map(colourOfGroup).join('\n')));
function nameGroups() {
  $$(NAMED_BY_GROUP).forEach((node) => {
    node.textContent = conceptGroups.get(node.dataset.group) || node.dataset.group;
  });
}
function showOnly(drawing, id) {
  const lit = id && ofGroup(id);
  $$('.node, .box, a, [data-group]', drawing).forEach((box) => {
    box.classList.toggle('nw-faded', !!lit && !box.matches(lit) && !$(lit, box));
  });
}
function groupsIn(drawing) {
  const shown = new Set($$('[data-group]', drawing).map((box) => box.dataset.group));
  return [...conceptGroups].filter(([id]) => shown.has(id));
}
function drawKey(card, drawing, signs = []) {
  fillWithPatterns(drawing);
  const buttons = groupsIn(drawing).map(([id, name]) => h('button', { type: 'button', 'data-group': id, 'aria-pressed': 'false', title: T.keyOnly }, name));
  const press = (pressed) => {
    const on = pressed.getAttribute('aria-pressed') !== 'true';
    buttons.forEach((button) => button.setAttribute('aria-pressed', String(on && button === pressed)));
    showOnly(drawing, on ? pressed.dataset.group : '');
  };
  buttons.forEach((button) => button.addEventListener('click', () => press(button)));
  addToKey(card, [...buttons, ...signs.map(signOf)]);
}
const lineSign = (kind) => h('i', { class: kind });
const manySign = () => [h('b', null, 'N'), T.manyOf];
function signsOfFigure(drawing) {
  const isDashedArrow = (line) => {
    const style = getComputedStyle(line);
    return style.strokeDasharray !== 'none' && [style.markerStart, style.markerEnd].some((head) => head && head !== 'none');
  };
  const lines = $$('path, line, polyline', drawing), isMain = (line) => line.matches('.link.main');
  const hasNoMeaning = (look) => lines.some(look) && !lines.some((line) => line.closest('[data-sign]') && look(line));
  return [
    hasNoMeaning(isMain) && [lineSign('main'), T.mainPath],
    hasNoMeaning(isDashedArrow) && [lineSign('dash'), T.dashed],
    $$('text', drawing).some((text) => /^(\d\.\.)?N$/.test(text.textContent.trim())) && manySign(),
    ...signsOfAuthor(drawing),
  ].filter(Boolean);
}
const signOf = ([sign, meaning]) => h('span', null, sign, meaning);
function addToKey(card, entries) {
  if (!entries.length) return;
  const key = $(':scope > .nw-key', card) || card.appendChild(h('div', { class: 'nw-key', role: 'group', 'aria-label': T.key }));
  key.append(...entries);
}
