// maps.mjs: the rules of the map page (reference/concepts.html). page.mjs runs them; MAP-FORMAT.md states them.
//   homesOnMaps(html, flowOf) returns { id, index, href, names } of each box that is the one home of a concept: its place in html, its link, and its name and all its text.
//   mapProblems(html, flowOf) returns [{ index, text, isError }]: the place in html and what to correct.
//   flowOf(inner) returns { nodes: [{ name, href }], width, height } for the text inside a <doc-flow>.
const WIDTH_PX = 870;
const HEIGHT_PX = 520;
const MOST_BOXES = 12;
const CAPTION_LETTERS = 240;
const LEAST_HOMES = 3;

const attribute = (tag, name) => new RegExp(`\\s${name}=["']([^"']*)["']`, 'i').exec(tag)?.[1];
const blank = (text) => ' '.repeat(text.length);
const textOf = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const roundUp = (n) => Math.ceil(n);

function boxesOfSvg(svg, at) {
  return [...svg.matchAll(/(<a\b[^>]*>)([\s\S]*?)<\/a>/gi)]
    .filter(([, tag]) => attribute(tag, 'href'))
    .map((m) => ({ index: at + m.index, href: attribute(m[1], 'href'), id: attribute(m[1], 'id'), name: attribute(m[1], 'data-comment') || textOf(m[2]), text: textOf(m[2]) }));
}
function sizeOfSvg(tag) {
  const [, , width, height] = (attribute(tag, 'viewBox') || '').trim().split(/[\s,]+/).map(Number);
  return { width: width || parseFloat(attribute(tag, 'width')) || 0, height: height || parseFloat(attribute(tag, 'height')) || 0 };
}
function figureMap(m) {
  const drawings = [...m[0].matchAll(/(<svg\b[^>]*>)[\s\S]*?<\/svg\s*>/gi)];
  if (!drawings.length) return null;
  const sizes = drawings.map(([, tag]) => sizeOfSvg(tag));
  const widest = sizes.reduce((one, other) => (other.width > one.width ? other : one));
  const caption = textOf(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i.exec(m[0])?.[1] || '');
  const boxes = drawings.map((drawing) => boxesOfSvg(drawing[0], m.index + drawing.index));
  return { ...widest, caption, boxes: boxes.flat(), boxesInView: Math.max(...boxes.map((one) => one.length)) };
}
function flowMap(m, flowOf) {
  const { nodes, width, height } = flowOf(m[3]);
  return { width, height, caption: attribute(m[2], 'caption') || '', boxesInView: nodes.length, boxes: nodes.map((node) => ({ index: m.index, href: node.href, name: node.name })) };
}
function mapsOf(html, flowOf) {
  const seen = html.replace(/<!--[\s\S]*?-->/g, blank);
  return [...seen.matchAll(/<(figure|doc-flow)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi)].map((m) => {
    const map = m[1].toLowerCase() === 'figure' ? figureMap(m) : flowMap(m, flowOf);
    return map && { ...map, index: m.index, id: attribute(m[2], 'id') };
  }).filter(Boolean);
}
const isOnThisPage = (box) => box.href?.startsWith('#');
const homeOf = (box) => (box.href && !isOnThisPage(box) ? box.id || box.href.split('#')[1] : undefined);
const homesIn = (map) => [...new Map(map.boxes.filter(homeOf).map((box) => [homeOf(box), box])).values()];

export function homesOnMaps(html, flowOf) {
  return mapsOf(html, flowOf).flatMap((map) => homesIn(map).map((box) => ({ id: homeOf(box), index: box.index, href: box.href, names: [box.name, box.text].filter(Boolean) })));
}

function fitProblems(map, isWhole) {
  const problems = [];
  const how = isWhole
    ? 'draw each large group as one box that names what is in it, and put its parts in a map of their own under this one'
    : 'keep the concepts of this part, and leave the inside of a concept to its lesson';
  if (map.width > WIDTH_PX || map.height > HEIGHT_PX) problems.push(`the map is ${roundUp(map.width)} by ${roundUp(map.height)} and does not fit on one screen — ${WIDTH_PX} by ${HEIGHT_PX} at most: ${how}`);
  if (map.boxesInView > MOST_BOXES) problems.push(`the map has ${map.boxesInView} boxes — ${MOST_BOXES} at most: ${how}`);
  if (map.caption.length > CAPTION_LETTERS) problems.push(`the caption of the map has ${map.caption.length} letters — ${CAPTION_LETTERS} at most, two lines: the map and its caption stand on one screen. Put the rest in the text under the maps`);
  return problems.map((text) => ({ index: map.index, text, isError: true }));
}
function partProblems(part, opened, maps) {
  const problems = [];
  const at = (text, isError) => problems.push({ index: part.index, text, isError });
  if (!part.id) at('the map of a part has no id — give it one, and link a box of the first map to it with href="#id"', true);
  else if (!opened.has(part.id)) at(`no box of the first map opens the map "${part.id}" — link the box of this part to it with href="#${part.id}"`, true);
  const homes = homesIn(part).length;
  if (homes < LEAST_HOMES) at(`the map "${part.id || 'without id'}" is the home of ${homes} concepts — under ${LEAST_HOMES}, put them on the first map or on the map of a near part`, false);
  const elsewhere = new Set(maps.filter((map) => map !== part).flatMap((map) => homesIn(map).map(homeOf)));
  if (!part.boxes.some((box) => isOnThisPage(box) && elsewhere.has(box.href.slice(1)))) at(`the map "${part.id || 'without id'}" shows no concept of another map — add the box that its lines go to, with a link to its home on this page, href="#id"`, false);
  return problems;
}
function boxesWithNoId({ boxes }) {
  const named = new Set(boxes.filter(homeOf).map((box) => box.href));
  return boxes.filter((box) => box.href && !/^(?:#|[a-z]+:)/i.test(box.href) && !homeOf(box) && !named.has(box.href));
}
function homeProblems(maps) {
  const problems = [];
  const first = new Map();
  const ids = new Set(maps.map((map) => map.id).filter(Boolean));
  for (const map of maps) {
    for (const box of boxesWithNoId(map)) problems.push({ index: box.index, text: `the box "${box.name}" has no id — give it the id of its row in the glossary`, isError: true });
    for (const box of homesIn(map)) {
      const id = homeOf(box);
      if (ids.has(id)) problems.push({ index: box.index, text: `the box "${box.name}" and a map have the same id "${id}" — give the map another id, such as "map-${id}"`, isError: true });
      if (first.has(id)) problems.push({ index: box.index, text: `"${box.name}" has its home on two maps — keep the link on the map of its part, and write href="#${id}" on the other one`, isError: true });
      else first.set(id, map);
    }
  }
  return problems;
}

export function mapProblems(html, flowOf) {
  const maps = mapsOf(html, flowOf), [whole, ...parts] = maps;
  if (!whole) return [];
  const opened = new Set(whole.boxes.filter(isOnThisPage).map((box) => box.href.slice(1)));
  return [
    ...maps.flatMap((map) => fitProblems(map, map === whole)),
    ...parts.flatMap((part) => partProblems(part, opened, maps)),
    ...homeProblems(maps),
  ];
}
