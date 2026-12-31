// groups.mjs: the rules of the groups of concepts and their colours. page.mjs runs them; PAGE-BLOCKS.md states them.
//   listOf(manifest, name) returns the list window.<name> of assets/course.js, or null when it is absent or not valid JSON.
//   manifestProblems(manifest) returns [{ text, isError }] for window.GROUPS.
//   groupOfEachConcept(glossary) returns a Map from the id of a row of the glossary to the id of its group.
//   groupProblems(html, { groups, concepts, flowOf }) returns [{ index, text, isError }]: the place in html and what to correct.
//   flowOf(inner) returns { nodes: [{ id, name, href, group }] } for the text inside a <doc-flow>.
import { elementAt } from './claims.mjs';

const LOOKS = 32;
const GROUP_ID = /^[a-z][a-z0-9-]*$/;
const EXAMPLE = 'window.GROUPS = [["build", "Build"], ["run", "Run"]];';
const COLOUR_IN_PLACE_OF_A_GROUP = [
  /<doc-claim\b[^>]*\s(?:tone|group)=/gi,
  /<h2\b[^>]*\sdata-tone=/gi,
  /class=["'][^"']*\bpill (?:blue|accent|purple|green)\b/gi,
];
const COLOUR_OF_THE_PAGE = /var\(\s*--(?:blue|accent|purple|green)(?:-soft)?\s*[,)]/i;
const COLOURS_OF_STATES = ['red', 'amber'];
const SIGNED = /<\w+\b[^>]*\sdata-sign=["'][^"'][^>]*>/gi;
const SIGN_OF_AUTHOR = /\sdata-sign=["'][^"']/i;
const HATCH = /\sclass=["'](?:[^"']*\s)?hatch[\s"']/i;

const attribute = (tag, name) => new RegExp(`\\s${name}=["']([^"']*)["']`, 'i').exec(tag)?.[1];
const blank = (text) => text.replace(/[^\n]/g, ' ');
const seenBy = (html) => html.replace(/<!--[\s\S]*?-->|<(script|template|style)\b[\s\S]*?<\/\1\s*>/gi, blank);
const conceptOf = (href) => href?.split('#')[1];
const isPair = (entry) => Array.isArray(entry) && entry.length === 2 && entry.every((part) => part && typeof part === 'string');
const twice = (list) => list.find((one, at) => list.indexOf(one) !== at);

export function listOf(manifest, name) {
  try {
    const list = JSON.parse(new RegExp(`window\\.${name}\\s*=\\s*(\\[[\\s\\S]*?\\])\\s*(?:;|$)`).exec(manifest)[1]);
    return list.every(isPair) ? list : null;
  } catch {
    return null;
  }
}

export function manifestProblems(manifest) {
  const groups = listOf(manifest, 'GROUPS');
  if (!groups?.length) return [{ text: `no list of the groups — write ${EXAMPLE} with an id and a name for each group of concepts, double quotes and no comma after the last entry`, isError: true }];
  const problems = groups.filter(([id]) => !GROUP_ID.test(id)).map(([id]) => ({ text: `the id "${id}" of a group — use small Latin letters, digits and hyphens, and start with a letter`, isError: true }));
  const [id, name] = [0, 1].map((part) => twice(groups.map((group) => group[part])));
  if (id) problems.push({ text: `two groups have the id "${id}" — give one of them another id, here and in each data-group`, isError: true });
  if (name) problems.push({ text: `two groups have the name "${name}" — give one of them another name, or join them`, isError: true });
  if (groups.length > LOOKS) problems.push({ text: `${groups.length} groups — from number ${LOOKS + 1} on, the colours and the dots repeat. Join near groups when the topic permits it`, isError: false });
  return problems;
}

export function groupOfEachConcept(glossary) {
  const concepts = new Map();
  let group;
  for (const [tag, name] of seenBy(glossary).matchAll(/<(h2|tr)\b[^>]*>/gi)) {
    if (name.toLowerCase() === 'h2') group = attribute(tag, 'data-group');
    else if (group && attribute(tag, 'id')) concepts.set(attribute(tag, 'id'), group);
  }
  return concepts;
}

const takes = (drawing, colour) => new RegExp(`var\\(\\s*--${colour}(?:-soft)?\\s*[,)]`, 'i').test(drawing);
function statesWithNoSign(drawing) {
  const signed = [...drawing.matchAll(SIGNED)].map(({ index }) => elementAt(drawing, index)).join('');
  return COLOURS_OF_STATES.filter((colour) => takes(drawing, colour) && !takes(signed, colour)).map((colour) => `var(--${colour})`).join(' and ');
}
function drawingsIn(html) {
  return [...html.matchAll(/<svg\b[\s\S]*?<\/svg\s*>/gi)];
}
function boxesOfDrawings(html) {
  return drawingsIn(html).flatMap((drawing) => [...drawing[0].matchAll(/<a\b[^>]*\shref=[^>]*>/gi)].map((m) => ({ index: drawing.index + m.index, concept: conceptOf(attribute(m[0], 'href')), group: attribute(m[0], 'data-group'), where: 'data-group="…" on its <a>' })));
}
function claims(html) {
  return [...html.matchAll(/<doc-claim\b[^>]*>/gi)].map((m) => ({ index: m.index, concept: attribute(m[0], 'id'), group: attribute(m[0], 'data-group'), where: 'data-group="…" on the <doc-claim>' }));
}
function nodes(html, flowOf) {
  const seen = html.replace(/<!--[\s\S]*?-->/g, blank);
  return [...seen.matchAll(/<doc-flow\b[^>]*>([\s\S]*?)<\/doc-flow\s*>/gi)].flatMap((m) => flowOf(m[1]).nodes.map((node) => ({ index: m.index, concept: conceptOf(node.href) || node.id, group: node.group, where: `@… in the brackets of the node "${node.id}"` })));
}
function groupsNamed(html, flowOf) {
  const inTags = [...html.matchAll(/<[a-z][\w-]*\b[^>]*\sdata-group=["']([^"']*)["'][^>]*>/gi)].map((m) => ({ index: m.index, group: m[1] }));
  return [...inTags, ...nodes(html, flowOf).filter((node) => node.group)];
}

function placeProblem({ index, concept, group, where }, concepts) {
  const right = concepts.get(concept);
  if (!right || group === right) return [];
  if (group) return [{ index, text: `"${concept}" is in the group "${group}" here and in the group "${right}" in the glossary — a concept has one group on all pages. Write the group of the glossary here, or move its row when the glossary is wrong`, isError: true }];
  return [{ index, text: `"${concept}" has no group here and is in the group "${right}" in the glossary — write ${where.replace('…', right)}`, isError: true }];
}

export function groupProblems(html, { groups, concepts, flowOf }) {
  const seen = seenBy(html);
  const known = new Set(groups.map(([id]) => id));
  const list = [...known].join(', ');
  return [
    ...COLOUR_IN_PLACE_OF_A_GROUP.flatMap((form) => [...seen.matchAll(form)]).map((m) => ({ index: m.index, text: `a colour in place of a group — write data-group="…" with the id of a group of assets/course.js: ${list}`, isError: true })),
    ...groupsNamed(html, flowOf).filter(({ group }) => !known.has(group)).map(({ index, group }) => ({ index, text: `no group "${group}" in assets/course.js — its groups are ${list}. Use one of them, or add a new one at the end`, isError: true })),
    ...drawingsIn(seen).filter(([drawing]) => COLOUR_OF_THE_PAGE.test(drawing) && !SIGN_OF_AUTHOR.test(drawing)).map((m) => ({ index: m.index, text: 'a drawing takes var(--blue), var(--accent), var(--purple) or var(--green) — put data-group="…" on the box: the page gives it the colour of its group and names the group under the drawing. For a colour with another meaning, write data-sign="what it means" on one element that has it', isError: false })),
    ...drawingsIn(seen).filter(([drawing]) => statesWithNoSign(drawing)).map((m) => ({ index: m.index, text: `a drawing takes ${statesWithNoSign(m[0])} and its key does not say what the colour means — write data-sign="what it means" on one element that has it`, isError: false })),
    ...drawingsIn(seen).filter(([drawing]) => HATCH.test(drawing) && !SIGN_OF_AUTHOR.test(drawing)).map((m) => ({ index: m.index, text: 'class="hatch" with no meaning — write data-sign="what it means" on one hatched element: the key shows it', isError: true })),
    ...[...boxesOfDrawings(seen), ...claims(seen), ...nodes(html, flowOf)].flatMap((place) => placeProblem(place, concepts)),
  ].sort((a, b) => a.index - b.index);
}
