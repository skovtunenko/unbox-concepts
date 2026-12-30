import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { open } from './browser.mjs';
import { partNames, partsFolder } from '../page/build.mjs';
import { inEachFrame, openFeedbackWindow, widthsOf } from '../page/type-report.mjs';
import { landed, until as untilIn } from './browser.mjs';
import { skip } from './chrome-starts.mjs';
import { discard, pageOf, skill, workspace } from './workspace.mjs';

const SCALE = '02-type-scale.css';
const ROOT_PX = 16;
const FLOOR_PX = 12;
const FIELD_ON_TOUCH_PX = 16;
const DESKTOP = 1440;
const PHONE = 390;
const HEIGHT = 900;

const partText = (kind, name) => readFileSync(join(partsFolder(kind), name), 'utf8');
const rulesOf = (name) => partText('css', name).replace(/\/\*[\s\S]*?\*\//g, '');
const otherCssParts = partNames('css').filter((name) => name !== SCALE);
const declarationsOf = (name, property) => [...rulesOf(name).matchAll(new RegExp(`(?<![-\\w])${property}\\s*:\\s*([^;{}]+)`, 'g'))].map(([, value]) => `${name}: ${property}: ${value.trim()}`);
const outside = (property, allowed) => otherCssParts.flatMap((name) => declarationsOf(name, property)).filter((line) => !allowed.test(line.split(': ').slice(2).join(': ')));

const scale = rulesOf(SCALE);
const tokens = Object.fromEntries([...scale.matchAll(/(--(?:fs|fw|lh)-[a-z0-9-]+)\s*:\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()]));
const pxOf = (value) => {
  const [, number, unit] = /^(\.?\d[\d.]*)(rem|px)?$/.exec(value.trim()) ?? [];
  assert.ok(number, `a size that this test can read: ${value}`);
  return Number(number) * (unit === 'rem' ? ROOT_PX : 1);
};
const [, h1Least, h1Most] = /^clamp\(([^,]+),[^,]+,([^,]+)\)$/.exec(tokens['--fs-h1']) ?? [];
const ascends = (values) => values.every((value, i) => i === 0 || value > values[i - 1]);
const neverDescends = (values) => values.every((value, i) => i === 0 || value >= values[i - 1]);

test('a font size in a part of page.css is a token of the type scale or inherit', () => {
  assert.deepEqual(outside('font-size', /^(?:var\(--fs-[a-z0-9-]+\)|inherit)$/), []);
});

test('a font weight in a part of page.css is a token of the type scale or inherit', () => {
  assert.deepEqual(outside('font-weight', /^(?:var\(--fw-[a-z]+\)|inherit)$/), []);
});

test('a line height in a part of page.css is a token of the type scale or inherit', () => {
  assert.deepEqual(outside('line-height', /^(?:var\(--lh-[a-z]+\)|inherit)$/), []);
});

test('a font shorthand in a part of page.css names its weight, its size and its line height by tokens', () => {
  assert.deepEqual(outside('font', /^(?:inherit|(?:italic )?var\(--fw-[a-z]+\) var\(--fs-[a-z0-9-]+\)(?:\/var\(--lh-[a-z]+\))? \D+)$/), []);
});

test('only the type scale part gives a value to a type token', () => {
  const set = otherCssParts.flatMap((name) => [...rulesOf(name).matchAll(/(?<![\w(])--(?:fs|fw|lh)-[a-z0-9-]+\s*:/g)].map(([found]) => `${name}: ${found}`));
  assert.deepEqual(set, []);
});

test('each type token that a part of the page uses is in the type scale, and the scale says the role of each token', () => {
  const used = ['css', 'js'].flatMap((kind) => partNames(kind).flatMap((name) => [...partText(kind, name).matchAll(/var\((--(?:fs|fw|lh)-[a-z0-9-]+)\)/g)].map(([, token]) => token)));
  assert.deepEqual([...new Set(used)].filter((token) => !(token in tokens)), []);
  const header = /\/\*[\s\S]*?\*\//.exec(partText('css', SCALE))[0];
  assert.deepEqual(Object.keys(tokens).filter((token) => !header.includes(token)), []);
  assert.deepEqual(Object.keys(tokens).filter((token) => !used.includes(token)), []);
});

test('the sizes of the type scale stand in the order h1 > h2 > h3 > h4 > title >= body >= small >= micro, and none is under 12 px', () => {
  const size = (name) => pxOf(tokens[`--fs-${name}`]);
  assert.ok(ascends([size('title'), size('h4'), size('h3'), size('h2'), pxOf(h1Least), pxOf(h1Most)]), JSON.stringify(tokens));
  assert.ok(neverDescends([size('micro'), size('small'), size('body'), size('title')]), JSON.stringify(tokens));
  assert.equal(size('body'), ROOT_PX);
  assert.ok(size('code') >= size('micro') && size('code') <= size('body'));
  assert.ok(size('micro') >= FLOOR_PX && size('draw') >= FLOOR_PX);
  assert.match(tokens['--fs-draw'], /px$/);
  assert.equal(tokens['--fs-in-text'], 'max(.875em, var(--fs-micro))');
});

test('the weights and the line heights of the type scale rise with their roles', () => {
  assert.ok(ascends(['text', 'medium', 'strong', 'title'].map((name) => Number(tokens[`--fw-${name}`]))), JSON.stringify(tokens));
  assert.ok(ascends(['solid', 'head', 'title', 'small', 'text'].map((name) => Number(tokens[`--lh-${name}`]))), JSON.stringify(tokens));
  assert.ok(Number(tokens['--fw-text']) >= 400);
});

const TOKENS_ONLY = {
  'font-size': /^(?:var\(--fs-[a-z0-9-]+\)|inherit)$/,
  'font-weight': /^(?:var\(--fw-[a-z]+\)|inherit)$/,
  'line-height': /^(?:var\(--lh-[a-z]+\)|inherit)$/,
  font: /^(?:inherit|(?:italic )?var\(--fw-[a-z]+\) var\(--fs-[a-z0-9-]+\)(?:\/var\(--lh-[a-z]+\))? \D+)$/,
};
const DECLARATION_IN_A_SCRIPT = /(?<![-\w.])(font-size|font-weight|line-height|font)['"]?\s*:\s*['"`]?([^;'"`}]+)/g;
const rawTypeIn = (script) => script.split('\n').flatMap((line, i) => [...line.matchAll(DECLARATION_IN_A_SCRIPT)].filter(([, property, value]) => !TOKENS_ONLY[property].test(value.trim())).map(([found]) => `${i + 1}: ${found}`));

test('no script part sets a raw font size, weight or line height: not in a style that it writes, and not in a stylesheet that it holds as text', () => {
  assert.deepEqual(partNames('js').flatMap((name) => rawTypeIn(partText('js', name)).map((found) => `${name}:${found}`)), []);
});

test('the scan of the script parts finds a raw value in a stylesheet held as text, in a style attribute and beside a token', () => {
  const held = 'const BASE = `.screen{font:13px/1.5 monospace} .bar{font-size:12px;line-height:1.4}`;';
  const written = "h('b', { style: 'font-weight:700' });";
  const besideAToken = "h('p', { style: 'font:var(--fw-text) 13px/1.5 var(--mono)' });";
  assert.deepEqual(rawTypeIn([held, written, besideAToken].join('\n')).map((found) => found.replace(/:.*/, '')), ['1', '1', '1', '2', '3']);
  assert.deepEqual(rawTypeIn("h('p', { style: 'font:var(--fw-text) var(--fs-code)/var(--lh-small) var(--mono);font-weight:var(--fw-strong)' });"), []);
});

test('the type report takes its widths with spaces or with commas, and refuses a width that is no number', () => {
  assert.deepEqual([widthsOf(['1440,390']), widthsOf(['1440', '390']), widthsOf(['1440, 390']), widthsOf([])], [[1440, 390], [1440, 390], [1440, 390], [1200]]);
  assert.throws(() => widthsOf(['1440', 'wide']), /a width is a whole number of px.*: wide$/);
  const { status, stdout, stderr } = spawnSync('node', [join(import.meta.dirname, '../page/type-report.mjs'), join(import.meta.dirname, 'fixtures'), '1440,wide'], { encoding: 'utf8' });
  assert.equal(status, 2);
  assert.match(stderr, /a width is a whole number of px.*: wide\nusage: /);
  assert.doesNotMatch(stdout + stderr, /NaN|\n\s+at /);
});

const LESSON = 'lessons/0001-image.html';
const checkerSays = (change, stylesOfTheCourse) => {
  const folder = workspace('type-checker-');
  try {
    if (stylesOfTheCourse) writeFileSync(join(folder, 'assets/course.css'), stylesOfTheCourse);
    writeFileSync(join(folder, LESSON), change(readFileSync(join(folder, LESSON), 'utf8')));
    const { stdout, stderr } = spawnSync('node', [join(skill, 'scripts/page.mjs'), join(folder, LESSON)], { encoding: 'utf8' });
    return stdout + stderr;
  } finally {
    discard(folder);
  }
};

test('the checker of a page refuses a font size under 12 px in the styles of the page, in a drawing and in the stylesheet of the course', () => {
  const UNDER = /under 12 px/;
  assert.doesNotMatch(checkerSays((page) => page), UNDER);
  assert.doesNotMatch(checkerSays((page) => page.replace('</head>', '<style>.own { font-size: var(--fs-small); } .big { font: 600 12px/1 sans-serif; }</style></head>')), UNDER);
  assert.match(checkerSays((page) => page.replace('</head>', '<style>.own { font-size: 11.5px; }</style></head>')), /a font size of 11\.5 px .* is under 12 px/);
  assert.match(checkerSays((page) => page.replace('</main>', '<svg viewBox="0 0 100 40"><text font-size="10">a</text></svg></main>')), /a font size of 10 px/);
  assert.match(checkerSays((page) => page.replace('</head>', '<link rel="stylesheet" href="../assets/course.css"></head>'), '.draw text { font: 500 11px var(--sans); }'), /a font size of 11 px/);
});

const pageWithDek = (title, body) => pageOf(title, body, { header: `<header><h1>${title}</h1><p class="dek">What stands on this page.</p></header>` });
const drawing = (title) => `<figure><p class="mk-label">${title}</p><svg viewBox="0 0 240 60" width="240" height="60"><text x="10" y="30">a box of the drawing</text></svg><figcaption>The caption of the drawing.</figcaption></figure>`;
const table = '<table><thead><tr><th>Name</th><th>What it is</th></tr></thead><tbody><tr><td><b>Pod</b></td><td>A group of containers with <code>one</code> address.</td></tr></tbody></table>';
const blocks = (place) => `
<p>Text of ${place} with <code>code</code>, <kbd>K</kbd>, <small>a small remark</small> and <b>a strong word</b>.</p>
<ul><li>A point of ${place}.</li></ul>
<dl class="kv"><dt>What it is physically</dt><dd>A process on a machine.</dd><dt>How many</dt><dd>One or more.</dd></dl>
<details><summary>How does ${place} work?</summary><p>The answer of the fold.</p></details>
${drawing(`The drawing of ${place}`)}
${table}
<div class="card"><h4>The title of a card</h4><p>The text of a card.</p></div>
<doc-note tone="warn"><strong>Trap</strong> A note of ${place}.</doc-note>
<doc-note tone="rule"><strong>Rule</strong> An invariant of ${place}.</doc-note>
<doc-aside label="Footnote"><p>A short remark of ${place}.</p></doc-aside>
<doc-contrast><div>Wrong model of ${place}.</div><div>What happens in ${place}.</div></doc-contrast>
<doc-example label="Two copies of one service" invented><p>The text of an example.</p></doc-example>
<doc-code title="main.go" lang="go"><script type="text/plain">
package main
func main() {}
</script><doc-pin line="1" title="Name">The package of the program.</doc-pin></doc-code>`;
const lesson = pageWithDek('Pod', `
<div class="tldr"><p>A Pod is a container with its conditions.</p></div>
<h2 id="parts">The parts of a Pod</h2>
<p id="intro">See <a id="to-term" href="../reference/glossary.html#pod">the term</a> and <a id="to-map" href="../reference/concepts.html#pod">the map</a>.</p>
<h3>A heading of level three</h3><p>Text under it.</p>
<h4>A heading of level four</h4><p>Text under it.</p>
<h5>A heading of level five</h5><p>Text under it.</p>
<h6>A heading of level six</h6><p>Text under it.</p>
<blockquote><p>A quoted sentence.</p></blockquote>
${blocks('the page')}
<doc-flow label="From a file to a process" caption="The caption of the flow.">
<script type="text/plain">
df  = Dockerfile / text file [note @build]
img = Image / layers and settings [@build]
| df | img |
df -> img : docker build
</script>
</doc-flow>
<doc-machine name="ctr" label="One container: its life in time" caption="The caption of the machine.">
<script type="text/plain">
machine ctr initial created
state created  # No process yet.
state running  # The process runs.
| created | running |
created -start-> running : start
</script>
</doc-machine>
<doc-tree label="The files of a layer" caption="The caption of the tree.">
<script type="text/plain">
/var/lib/docker/
  layer/   # one layer
</script>
</doc-tree>
<doc-mock frame="terminal" title="addresses of the Pod" w="560"><template><span class="dim">$</span> kubectl get pods <b>pod01</b>
10.244.1.4</template></doc-mock>
<doc-mock frame="desktop" title="The window of the tool" w="600"><template><div><p>Text of the window with <b>a strong word</b>.</p></div></template></doc-mock>
<doc-plan>
<doc-claim id="one" data-group="build"><p><b>One</b> is a concept of the first level with <code>code</code>.</p>${blocks('level one')}<h3>A heading inside a concept</h3><p>Text under it.</p>
  <doc-claim id="two"><p><b>Two</b> is a concept of the second level.</p>${blocks('level two')}
    <doc-claim id="three"><p><b>Three</b> is a concept of the third level.</p>${blocks('level three')}<h4>A heading inside a concept</h4><p>Text under it.</p></doc-claim>
  </doc-claim>
</doc-claim>
</doc-plan>
<doc-ask id="next"><p>Which box do we open next?</p>
  <label><input type="radio" name="next" value="volumes"> Volumes <small>the mission needs them first</small></label>
  <label><input type="radio" name="next" value="own"> My own subject</label>
  <textarea name="next.own" rows="1" aria-label="My own subject" placeholder="For example: logs"></textarea>
</doc-ask>`);
const check = pageWithDek('Self-check: Pod', `
<doc-ask test id="q-run"><p>What do you get when you run an image?</p>
  <label><input type="radio" name="q-run" value="a"> A new layer <small>in the image</small></label>
  <label><input type="radio" name="q-run" value="b" data-ok> A process</label>
  <div class="why">A run makes a container.</div></doc-ask>
<doc-ask test id="q-order"><p>Put the steps in order.</p>
  <ol class="rank" data-name="q-order"><li data-pos="2">docker build</li><li data-pos="1">Write the Dockerfile</li></ol>
  <div class="why">A build comes before a run.</div></doc-ask>
<doc-ask test id="q-form"><p>What is each concept physically?</p>
  <ul class="match" data-options="A text file|A process"><li data-ok="A process">Container</li><li data-ok="A text file">Dockerfile</li></ul>
  <div class="why">See the lesson.</div></doc-ask>
<doc-ask test id="q-own"><p>Say it in your own words.</p><textarea name="q-own"></textarea><div class="reveal">The answer.</div></doc-ask>`);
const glossary = pageWithDek('Glossary', `<h2 id="basics" data-group="run"></h2><table><thead><tr><th>Name</th><th>What it is</th><th>What it is physically</th><th data-own>What survives a restart</th></tr></thead><tbody>
<tr id="pod"><td><b>Pod</b> <a id="on-map" href="concepts.html#pod">on the map</a></td><td>A group of containers.</td><td>Processes on one machine.</td><td>Nothing: its files go with it.</td></tr>
<tr id="node"><td><b>Node</b></td><td>A machine.</td><td>A server.</td><td>All of it.</td></tr></tbody></table>`);
const map = pageWithDek('Map', `<figure><p class="mk-label">The cluster: what stands where</p><svg viewBox="0 0 600 200" width="600" height="200"><a id="pod" href="glossary.html#pod" data-comment="Pod"><rect x="40" y="40" width="120" height="50" fill="none" stroke="currentColor"/><text x="60" y="70">Pod</text></a></svg><figcaption>A frame is a border.</figcaption></figure>`);
const PAGES = {
  'lessons/pod.html': lesson,
  'lessons/pod-check.html': check,
  'reference/glossary.html': glossary,
  'reference/concepts.html': map,
  'assets/course.js': 'window.TOPIC = "Kubernetes"; window.COURSE = [["reference/concepts.html", "Map"], ["reference/glossary.html", "Glossary"], ["lessons/pod.html", "01 · Pod"], ["lessons/pod-check.html", "Self-check 01"]];',
};

const press = (selector) => `document.querySelector(${JSON.stringify(selector)})?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))`;
const EVERYTHING_OPEN = "(() => { document.querySelector('.pl-depth button:last-child')?.click(); for (const d of document.querySelectorAll('details')) d.open = true; })()";
const ANSWERED_AND_CHECKED = "(() => { for (const i of document.querySelectorAll('doc-ask[test] label:first-of-type input')) i.click(); for (const b of document.querySelectorAll('.t-check')) b.click(); })()";
const keyOn = (selector, key) => `document.querySelector(${JSON.stringify(selector)}).dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...${JSON.stringify(key)} }))`;
const addToGroup = (selector) => keyOn(selector, { key: ' ', shiftKey: true });
const twoBlocksChosen = async (page) => {
  await page.run(addToGroup('#intro'));
  await page.run(addToGroup('main > blockquote'));
};
const groupOfTwoPlaces = async (page) => {
  await twoBlocksChosen(page);
  await page.run(press('.nw-tray .nw-btn.primary'));
  await page.passes(200);
  await page.run(press('.nw-pop.feedback .nw-sign'));
  await page.run(press('.nw-pop.feedback .nw-btn.primary'));
};
const drawingInTheViewWithItsCaption = async (page) => {
  await page.run(press('doc-flow .nw-view-open'));
  await page.passes(300);
  await page.run("(() => { if (document.querySelector('.nw-view-cap').hidden) document.querySelector('.nw-view-fold').click(); })()");
};
const VIEWS = {
  'the lesson': { file: 'lessons/pod.html' },
  'the tray of a group': { file: 'lessons/pod.html', then: twoBlocksChosen },
  'a group in two places': { file: 'lessons/pod.html', then: groupOfTwoPlaces },
  'the view of a drawing': { file: 'lessons/pod.html', then: drawingInTheViewWithItsCaption },
  'the self-check': { file: 'lessons/pod-check.html', then: (page) => page.run(ANSWERED_AND_CHECKED) },
  'the glossary': { file: 'reference/glossary.html' },
  'the map': { file: 'reference/concepts.html' },
  'the course menu': { file: 'lessons/pod.html', then: (page) => page.run(press('.nw-toc-btn')) },
  'the feedback window': { file: 'lessons/pod.html', then: openFeedbackWindow },
  'the response window': { file: 'lessons/pod.html', then: (page) => page.run(press('.nw-respond')) },
  'the window over the page with a term': { file: 'lessons/pod.html', then: (page) => page.run(press('#to-term')), frame: true },
  'the window over the page with the map': { file: 'reference/glossary.html', then: (page) => page.run(press('#on-map')), frame: true },
};

const inConcept = (level) => `doc-claim[data-l="${level}"] > .pl-body`;
const DRAWINGS = ':is(doc-flow, doc-seq, doc-machine, doc-tree, figure)';
const PAIRS = [
  ['the title of the page and the text under it', 'header h1', 'header .dek, main > p', 'the lesson'],
  ['a heading of a section and a paragraph', 'main > h2', 'main > p', 'the lesson'],
  ['a heading of level three and a paragraph', 'main > h3', 'main > p', 'the lesson'],
  ['a heading of level four and a paragraph', 'main > h4', 'main > p', 'the lesson'],
  ['a heading of level five or six and a paragraph', 'main > :is(h5, h6)', 'main > p', 'the lesson'],
  ['the name of a concept of level one and all that the concept holds', 'doc-claim[data-l="1"] > .pl-row > .pl-claim', inConcept(1), 'the lesson'],
  ['the name of a concept of level two and all that the concept holds', 'doc-claim[data-l="2"] > .pl-row > .pl-claim', inConcept(2), 'the lesson'],
  ['the name of a concept of level three and all that the concept holds', 'doc-claim[data-l="3"] > .pl-row > .pl-claim', inConcept(3), 'the lesson'],
  ['the summary of a fold and the text inside', 'details > summary', 'details > :not(summary)', 'the lesson'],
  ['the header row of a table and its cells', 'main th', 'main td', 'the lesson'],
  ['the label of a fact and the fact', 'dl.kv dt', 'dl.kv dd', 'the lesson'],
  ['the title of a drawing and its caption', `${DRAWINGS} > .mk-label`, `${DRAWINGS} > :is(.fig-cap, figcaption, .tr-cap, .mc-now)`, 'the lesson'],
  ['the title of a drawing and the text inside the drawing', `${DRAWINGS} > .mk-label`, `${DRAWINGS} svg text, .tr-row`, 'the lesson'],
  ['the title of a card and the text of the card', '.card > h4', '.card > p', 'the lesson'],
  ['the title of a note and the note', 'doc-note > strong:first-child', 'doc-note', 'the lesson'],
  ['the title of a rule note and its text', 'doc-note[tone="rule"] .note-rule-head strong', 'doc-note[tone="rule"] > .note-sheet', 'the lesson'],
  ['the title of an aside and its text', 'doc-aside .as-title', 'doc-aside > .as-body', 'the lesson'],
  ['the title of a contrast column and its text', 'doc-contrast .ct-label', 'doc-contrast > .ct-col', 'the lesson'],
  ['the title of an example and all that the example holds', '.eg-title', 'doc-example > :not(.eg-head)', 'the lesson'],
  ['the name of a file and its code', '.c-head .c-file', '.c-body td', 'the lesson'],
  ['the title of a remark on a line of code and the remark', '.c-pin b.t', '.c-pin', 'the lesson'],
  ['the name of a state and what the state means', '.mc-now b', '.mc-now', 'the lesson'],
  ['the title bar of a mock and the text of its screen', '.mk-frame > .mk-bar', '.mk-frame > .mk-host', 'the lesson'],
  ['the label of the tray of a group and its count and its hint', '.nw-tray-head > b', '.nw-tray :is(.nw-tray-count, .nw-tray-hint)', 'the tray of a group'],
  ['the head of the capsule of a group and the place under it', '.nw-tag.bead > .nw-sign-of', '.nw-tag.bead > .nw-place', 'a group in two places'],
  ['the title of the view of a drawing and its caption', '.nw-view-title', '.nw-view-cap', 'the view of a drawing'],
  ['a question of a decision and its options', 'doc-ask > p:first-of-type', 'doc-ask label, doc-ask textarea', 'the lesson'],
  ['the label of a field and the field', 'doc-ask label', 'doc-ask textarea', 'the lesson'],
  ['a question of the self-check and its options, its fields and its explanation', 'doc-ask > p:first-of-type', 'doc-ask :is(label, li, textarea, select, .why, .reveal, .t-verdict)', 'the self-check'],
  ['the header row of the glossary and its cells', 'main th', 'main td', 'the glossary', [DESKTOP]],
  ['the name of a term on its card in the glossary and the facts under it', '.nw-cards tbody td:first-child', '.nw-cards tbody td', 'the glossary', [PHONE]],
  ['the title of the map and its caption', 'figure > .mk-label', 'figure > figcaption', 'the map'],
  ['a heading of the course menu at the side and the links under it', '.nw-toc.rail .ttl', '.nw-toc.rail a', 'the lesson', [DESKTOP]],
  ['a heading of the course menu in its window and the links under it', '.nw-sheet .nw-toc .ttl', '.nw-sheet .nw-toc a', 'the course menu'],
  ['the name of the place in the feedback window and all that the window holds', '.nw-pop.feedback .nw-path b', '.nw-pop.feedback :is(textarea, p, button, .nw-path)', 'the feedback window'],
  ['the title of the response window and all that the window holds', '.nw-sheet header h3', '.nw-sheet :is(.body, footer)', 'the response window'],
  ['the title of the window over the page and the term inside', '.nw-sheet header h3', '.nw-peeked main', 'the window over the page with a term'],
  ['the name of a term in the window over the page and the facts under it', '.nw-peeked.nw-cards tbody td:first-child', '.nw-peeked.nw-cards tbody td', 'the window over the page with a term'],
  ['the title of the window over the page and the drawing of the map inside', '.nw-sheet header h3', '.nw-peeked main', 'the window over the page with the map'],
];

const MEASURE = (selectors) => `(() => {
  const shown = (e) => e.checkVisibility({ checkOpacity: false, checkVisibilityCSS: true }) && e.getClientRects().length > 0;
  const hasText = (e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || e.matches('textarea, input[type=text], select');
  const sizeOf = (e, pseudo) => parseFloat(getComputedStyle(e, pseudo).fontSize);
  const nameOf = (e) => e.tagName.toLowerCase() + [...e.classList].map((c) => '.' + c).join('');
  const inside = (root) => [...root.querySelectorAll('*')].flatMap((e) => [e, ...(e.shadowRoot ? inside(e.shadowRoot) : [])]);
  const withAllInside = (e) => [e, ...(e.shadowRoot ? inside(e.shadowRoot) : []), ...inside(e)];
  const texts = inside(document.body).filter((e) => !e.closest('script, style, template, .nw-said') && shown(e) && hasText(e));
  const styleOf = (e) => { const s = getComputedStyle(e); return { size: parseFloat(s.fontSize), weight: Number(s.fontWeight), line: Math.round(parseFloat(s.lineHeight) / parseFloat(s.fontSize) * 100) / 100 }; };
  const terminal = document.querySelector('.mk-frame.terminal');
  const screen = terminal?.querySelector('.mk-host').shadowRoot.querySelector('.nw-root');
  const marks = [...document.querySelectorAll('body *')].filter(shown).flatMap((e) => ['::before', '::after'].filter((p) => /^"[^"]*[^" ][^"]*"/.test(getComputedStyle(e, p).content)).map((p) => [nameOf(e) + p, sizeOf(e, p)]));
  const sizes = {};
  for (const selector of ${JSON.stringify(selectors)}) {
    const found = [...document.querySelectorAll(selector)].filter(shown);
    const within = [...new Set(found.flatMap(withAllInside))].filter((e) => shown(e) && hasText(e));
    sizes[selector] = { own: found.map((e) => sizeOf(e)), text: within.map((e) => [nameOf(e), sizeOf(e)]) };
  }
  return {
    sizes,
    small: [...texts.map((e) => [nameOf(e), sizeOf(e)]), ...marks].filter(([, size]) => size < ${FLOOR_PX}),
    fields: texts.filter((e) => e.matches('textarea, input[type=text], select')).map((e) => [nameOf(e), sizeOf(e)]),
    terminal: screen ? { screen: styleOf(screen), strong: styleOf(screen.querySelector('b')), bar: styleOf(terminal.querySelector('.mk-bar')) } : null,
  };
})()`;

describe('the sizes of the text that the reader gets', { skip }, () => {
  let folder, page;
  const seen = { [DESKTOP]: {}, [PHONE]: {} };
  const until = (code) => untilIn(page, code);
  const look = async (width, view) => {
    const { file, then, frame } = VIEWS[view];
    await page.send('Emulation.setDeviceMetricsOverride', { width, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
    await page.run('try { localStorage.clear(); } catch {} window.stale = true');
    await page.send('Page.navigate', { url: `${pathToFileURL(folder).href}/${file}` });
    await landed(page, file);
    await page.run(EVERYTHING_OPEN);
    await page.passes(150);
    await then?.(page);
    if (frame) assert.ok(await until("parseFloat(document.querySelector('.nw-peek')?.style.height) > 0"), `${view} shows its place`);
    await page.passes(250);
    const selectors = PAIRS.filter(([, , , where]) => where === view).flatMap(([, title, text]) => [title, text]);
    const documents = (await inEachFrame(page, MEASURE(selectors))).filter(Boolean);
    const sizes = Object.fromEntries(selectors.map((selector) => [selector, { own: documents.flatMap((d) => d.sizes[selector].own), text: documents.flatMap((d) => d.sizes[selector].text) }]));
    return { sizes, small: documents.flatMap((d) => d.small), fields: documents.flatMap((d) => d.fields), terminal: documents.map((d) => d.terminal).find(Boolean) };
  };

  before(async () => {
    folder = workspace('type-');
    for (const [name, text] of Object.entries(PAGES)) writeFileSync(join(folder, name), text);
    page = await open('about:blank', folder, 'true', `${DESKTOP},${HEIGHT}`);
    for (const width of [DESKTOP, PHONE]) for (const view of Object.keys(VIEWS)) seen[width][view] = await look(width, view);
  });
  after(async () => { await page?.close(); discard(folder); });

  for (const width of [DESKTOP, PHONE]) {
    for (const [what, title, text, view] of PAIRS.filter(([, , , , widths = [DESKTOP, PHONE]]) => widths.includes(width))) {
      test(`at ${width} px, ${what}: the title is not set smaller than the text that it names`, () => {
        const titles = seen[width][view].sizes[title].own, texts = seen[width][view].sizes[text].text;
        assert.ok(titles.length > 0, `${view} has no ${title}`);
        assert.ok(texts.length > 0, `${view} has no text at ${text}`);
        const least = Math.min(...titles);
        assert.deepEqual(texts.filter(([, size]) => size > least), [], `the title ${title} is ${least} px`);
      });
    }

    test(`at ${width} px, no text of a page or of a window is under 12 px`, () => {
      for (const view of Object.keys(VIEWS)) assert.deepEqual(seen[width][view].small, [], view);
    });

    test(`at ${width} px, the names of concepts step down with their level and the headings step down with theirs`, () => {
      const least = (selector) => Math.min(...seen[width]['the lesson'].sizes[selector].own);
      const levels = [3, 2, 1].map((level) => least(`doc-claim[data-l="${level}"] > .pl-row > .pl-claim`));
      assert.ok(ascends(levels), JSON.stringify(levels));
      const headings = ['main > :is(h5, h6)', 'main > h4', 'main > h3', 'main > h2', 'header h1'].map(least);
      assert.ok(ascends(headings), JSON.stringify(headings));
    });
  }

  test('the screen of a terminal mock takes its size, its weights and its line height from the type scale, inside its own tree of styles', () => {
    const { screen, strong, bar } = seen[DESKTOP]['the lesson'].terminal;
    assert.deepEqual(screen, { size: pxOf(tokens['--fs-code']), weight: Number(tokens['--fw-text']), line: Number(tokens['--lh-small']) });
    assert.equal(strong.weight, Number(tokens['--fw-strong']));
    assert.equal(bar.weight, Number(tokens['--fw-title']));
    assert.ok(bar.size >= screen.size, JSON.stringify({ bar, screen }));
  });

  test('on a phone, each text field is 16 px, so that the browser does not zoom into it', () => {
    const fields = Object.keys(VIEWS).flatMap((view) => seen[PHONE][view].fields.map(([name, size]) => [view, name, size]));
    assert.ok(fields.length >= 4, JSON.stringify(fields));
    assert.deepEqual(fields.filter(([, , size]) => size < FIELD_ON_TOUCH_PX), []);
  });
});
