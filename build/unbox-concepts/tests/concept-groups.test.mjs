import { createRequire } from 'node:module';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { TEXTS_WITH_LOW_CONTRAST, clickOn, holds, inPage, open, until as untilIn, visit } from './browser.mjs';
import { skip } from './chrome-starts.mjs';
import { discard, pageOf, skill, workspace } from './workspace.mjs';

const COURSE = 'assets/course.js', MAP = 'reference/concepts.html', GLOSSARY = 'reference/glossary.html', LESSON = 'lessons/0001-image.html';
const GROUPS = '[["build", "Build"], ["run", "Run"], ["ship", "Ship"]]';
const manyGroups = (count) => JSON.stringify(Array.from({ length: count }, (_, at) => [`group-${at + 1}`, `Group ${at + 1}`]));

const ON_THE_MAP = ['image', 'container'];
const groupOfGlossary = (group, concepts) => `<h2 id="${group}" data-group="${group}"></h2><table id="${group}-table"><thead><tr><th>Name</th><th>What it is</th><th>What it is physically</th></tr></thead><tbody>${concepts.map((id) => `<tr id="${id}"><td><b>${id}</b> <a href="${ON_THE_MAP.includes(id) ? 'concepts.html' : '../lessons/0001-image.html'}#${id}">where it is</a></td><td>A thing.</td><td>A file.</td></tr>`).join('')}</tbody></table>`;
const course = (name) => {
  const folder = workspace(name);
  writeFileSync(join(folder, GLOSSARY), pageOf('Glossary', groupOfGlossary('build', ['dockerfile', 'image']) + groupOfGlossary('run', ['container']) + groupOfGlossary('ship', ['registry'])));
  return folder;
};

const checkAfter = (changes, page = LESSON) => {
  const folder = course('groups-check-');
  for (const [file, from, to] of changes) {
    const before = readFileSync(join(folder, file), 'utf8');
    assert.ok(before.includes(from), `${file} has no ${from}`);
    writeFileSync(join(folder, file), before.replaceAll(from, () => to));
  }
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(skill, 'scripts/page.mjs'), join(folder, page)], { encoding: 'utf8' });
  return { code: status, out: stdout + stderr };
};

describe('the check of the groups', () => {
  for (const page of [LESSON, MAP, GLOSSARY]) test(`${page} of the fixture passes with no warning`, () => {
    const { code, out } = checkAfter([], page);
    assert.equal(code, 0, out);
    assert.doesNotMatch(out, /✗|⚠/);
  });

  const claim = 'id="dockerfile" data-group="build"', node = '[note @build #dockerfile]';
  const refused = [
    ['a group that course.js does not have', [[LESSON, claim, 'id="dockerfile" data-group="bild"']], /no group "bild" in assets\/course\.js — its groups are build, run, ship/],
    ['a node with a group that course.js does not have', [[LESSON, node, '[note @bild #dockerfile]']], /no group "bild"/],
    ['a colour of its own on a concept', [[LESSON, claim, 'id="dockerfile" tone="blue" group="Build"']], /a colour in place of a group/],
    ['a concept that has another group in the glossary', [[LESSON, claim, 'id="dockerfile" data-group="run"']], /"dockerfile" is in the group "run" here and in the group "build" in the glossary/],
    ['a node that has another group in the glossary', [[LESSON, node, '[note @run #dockerfile]']], /"dockerfile" is in the group "run" here and in the group "build" in the glossary/],
    ['a node with no group whose concept has one in the glossary', [[LESSON, node, '[note #dockerfile]']], /"dockerfile" has no group here .*write @build in the brackets of the node "df"/],
    ['two groups with one id', [[COURSE, '["run", "Run"]', '["build", "Run"]']], /two groups have the id "build"/],
    ['two groups with one name', [[COURSE, '["run", "Run"]', '["run", "Build"]']], /two groups have the name "Build"/],
    ['an id of a group with a capital letter', [[COURSE, '["run", "Run"]', '["Run", "Run"]']], /the id "Run" of a group/],
    ['a course with no groups', [[COURSE, 'window.GROUPS', 'window.OTHER']], /no list of the groups — write window\.GROUPS/],
  ];
  for (const [name, changes, want] of refused) test(`refuses ${name}`, () => {
    const { code, out } = checkAfter(changes);
    assert.equal(code, 1, out);
    assert.match(out, want);
  });

  const inALesson = (drawing) => [[LESSON, '</main>', `<figure id="own-drawing"><p class="mk-label">Own: from above</p><svg viewBox="0 0 300 100">${drawing}</svg><figcaption>One.</figcaption></figure></main>`]];
  const hatched = '<g class="box hatch"><rect x="10" y="10" width="90" height="40"/></g>';
  for (const [name, changes, want] of [
    ['a line with two heads', [[LESSON, 'img -> reg : docker push', 'img <-> reg : docker push']], /✗.*"img <-> reg" has two arrow heads — write one line for each direction/],
    ['a hatched node with no meaning', [[LESSON, node, '[note @build hatch #dockerfile]']], /✗.*"df" has hatch with no meaning — write hatch=/],
    ['each box whose group hides its tone', [[LESSON, node, '[note @build red #dockerfile]']], /⚠.*node "df" has red and the group "build", and the colour of the group hides red — write hatch in place of red, with hatch="what it means" on the <doc-flow>; or, when the box is no concept of the glossary, take @build out/],
    ['a hatched box of the author with no meaning', inALesson(hatched), /✗.*class="hatch" with no meaning — write data-sign=/],
    ['a line with no verb', [[LESSON, 'img -> reg : docker push', 'img -> reg']], /⚠.*the line img->reg has no verb/],
    ['a line of the author with a head at each end', inALesson('<path d="M10 50H200" marker-start="url(#nw-arr)" marker-end="url(#nw-arr)"/>'), /⚠.*a line with an arrow head at each end — draw two lines/],
    ['a colour of the page in place of a group', inALesson('<rect x="10" y="10" width="90" height="40" fill="var(--blue-soft)"/>'), /⚠.*put data-group=/],
    ['a red box with no meaning', inALesson('<rect x="10" y="10" width="90" height="40" fill="var(--red-soft)"/>'), /⚠.*its key does not say what the colour means/],
    ['an amber box with no meaning beside a red sign', inALesson('<circle data-sign="no answer" cx="50" cy="50" r="9" fill="var(--red)"/><rect x="110" y="10" width="90" height="40" fill="var(--amber-soft)"/>'), /⚠.*takes var\(--amber\) and its key does not say what the colour means/],
    ['a red box with no meaning beside another sign', inALesson('<rect x="10" y="10" width="90" height="40" fill="var(--red-soft)"/>' + hatched.replace('<g ', '<g data-sign="is new" ')), /⚠.*its key does not say what the colour means/],
  ]) test(`names ${name}`, () => assert.match(checkAfter(changes).out, want));

  for (const [name, changes] of [
    ['a red box with its meaning', inALesson('<rect data-sign="no answer" x="10" y="10" width="90" height="40" fill="var(--red-soft)"/>')],
    ['a hatched node with its meaning', [[LESSON, node, '[note @build hatch #dockerfile]'], [LESSON, '<doc-flow ', '<doc-flow hatch="is new" ']]],
    ['a red sign of several shapes, with a group of shapes in it', inALesson('<g data-sign="costs money"><g><path d="M10 10h20"/></g><circle cx="50" cy="50" r="9" fill="var(--red)"/></g>')],
    ['a red node with no group', [[LESSON, '</main>', '<doc-flow id="pull-answer" label="Pull: who answers" caption="The second box fails." red="the request fails"><script type="text/plain">\none = One [@run]\nbad = No answer [red]\none -> bad : asks\n</script></doc-flow></main>']]],
    ['a sign and a colour of the author with a meaning', inALesson(hatched.replace('<g ', '<g data-sign="is new" ') + '<rect data-sign="costs money" x="110" y="10" width="90" height="40" fill="light-dark(#fff3c4, #4a4220)"/><rect x="210" y="10" width="80" height="40" fill="var(--blue-soft)"/>')],
  ]) test(`takes ${name}`, () => {
    const { code, out } = checkAfter(changes);
    assert.equal(code, 0, out);
    assert.doesNotMatch(out, /✗|⚠/);
  });

  test('warns when a course has more groups than looks, and takes 32', () => {
    const withGroups = (count) => checkAfter([[COURSE, GROUPS, GROUPS.replace(']]', '], ') + manyGroups(count - 3).slice(1)]]);
    assert.match(withGroups(33).out, /⚠.*33 groups — from number 33 on, the colours and the dots repeat/);
    assert.doesNotMatch(withGroups(32).out, /repeat/);
  });
});

const ALL = 16, REPEATED = 17;
const samples = pageOf('Samples', `${Array.from({ length: ALL }, (_, at) => `<p><span class="pill" data-group="group-${at + 1}"></span></p>`).join('')}<figure id="boxes"><p class="mk-label">Boxes</p><svg viewBox="0 0 800 400">${Array.from({ length: ALL }, (_, at) => `<a href="#x${at}" data-comment="Box ${at + 1}" data-group="group-${at + 1}"><rect x="${10 + 200 * (at % 4)}" y="${10 + 90 * Math.floor(at / 4)}" width="180" height="60"/><text x="${20 + 200 * (at % 4)}" y="${45 + 90 * Math.floor(at / 4)}">Box ${at + 1}</text></a>`).join('')}</svg><figcaption>Boxes.</figcaption></figure>`);
const signs = pageOf('Signs', `<style>.badge circle { fill: rgb(179, 38, 30) }</style><doc-flow id="signs" label="All signs" caption="One box is hatched." hatch="is lost"><script type="text/plain">
one = One [@group-1]
two = Two [@group-17 hatch]
six = Six
| one | two |
| six | . |
group "Here" @group-2: one six
one => two : makes a new one
two -> one : tells the result
one --> six : asks
</script></doc-flow><doc-flow id="hatched" label="Hatched boxes" caption="Each colour of a box." hatch="is lost"><script type="text/plain">
ink = Ink / small [ink hatch]
red = Red / small [red hatch]
amber = Amber / small [amber hatch]
muted = Muted / small [muted hatch]
plain = Plain / small [hatch]
| ink | red | amber | muted | plain |
</script></doc-flow><figure id="author"><p class="mk-label">Own signs</p><svg viewBox="0 0 400 200"><g class="frame"><rect x="5" y="5" width="390" height="190"/></g><path class="link main" d="M100 40H200"/><path class="link plain" d="M100 60H200"/><g class="box" id="white"><rect x="10" y="20" width="90" height="60"/></g><a href="#signs" class="hatch" data-group="group-1" data-sign="is lost"><rect x="200" y="20" width="90" height="60"/><text x="210" y="50">Lost</text></a><rect data-sign="costs money" x="10" y="100" width="90" height="60" fill="light-dark(#fff3c4, #4a4220)"/><text data-sign="works alone" x="200" y="130">★</text><g class="badge"><g data-sign="is new" id="badge"><circle cx="330" cy="120" r="9"/><text x="330" y="124" fill="#fff">!</text></g></g></svg><figcaption>Signs.</figcaption></figure><doc-flow id="tabs" label="Two boxes" caption="One leads on."><script type="text/plain">
goes = Goes [@group-1 #author]
stays = Stays
goes -> stays : leads to
</script></doc-flow>`);
const talk = pageOf('Talk', `<doc-seq id="talk" label="Who asks whom" caption="A pull."><script type="text/plain">
participants: cli "docker" @run, reg "Registry" @ship
cli -> reg : pull
reg --> cli : layers
</script></doc-seq><doc-flow id="bare" label="No groups" caption="Two boxes."><script type="text/plain">
one = One
two = Two
one -> two : asks
</script></doc-flow><doc-flow id="many" label="Signs" caption="A drawing with signs."><script type="text/plain">
one = One [@run]
two = Two [@build]
bad = Mistake [red]
one -> two : asks [1:N]
two --> one : when it fails
</script></doc-flow><doc-flow id="fails" red="the request fails" label="One sign" caption="A drawing with a red box."><script type="text/plain">
one = One [@run]
bad = No answer [red]
one -> bad : asks
</script></doc-flow><doc-flow id="hidden" red="legacy grant" label="A tone under a group" caption="The group gives the colour."><script type="text/plain">
one = One [@run red]
two = Two [@build amber]
one -> two : asks
</script></doc-flow><doc-flow id="marked" red="legacy grant" label="A tone over a mark" caption="The mark takes the colour of the group away."><script type="text/plain">
one = One [@run]
+ two = Two [@build red]
one -> two : asks
</script></doc-flow><figure id="own"><p class="mk-label">Own drawing</p><svg viewBox="0 0 300 100"><defs><marker id="tip-own"><path d="M0 0 8 4 0 8z"/></marker></defs><path d="M10 50H200" stroke="var(--ink)" stroke-dasharray="5 4" marker-end="url(#tip-own)"/><text x="210" y="54">0..N</text></svg><figcaption>A line.</figcaption></figure><figure id="chart"><p class="mk-label">Own drawing</p><svg viewBox="0 0 300 100"><defs><marker id="tip-chart"><path d="M0 0 8 4 0 8z"/></marker></defs><path d="M10 50H200" stroke="var(--ink)" stroke-dasharray="5 4"/><text x="210" y="54">No</text></svg><figcaption>A line.</figcaption></figure>`);

const meanings = pageOf('Meanings', `<doc-flow id="flow" label="A long row of three boxes" caption="Own meanings." dash="over the network" bold="costs money"><script type="text/plain">
one = One
two = Two
six = Six
| one | two | six |
one --> two : asks
two => six : pays
</script></doc-flow><doc-seq id="seq" label="Call" caption="Own meaning." dash="an answer"><script type="text/plain">
participants: a "Client", b "Server"
a -> b : asks
b --> a : answers
</script></doc-seq><figure id="svg"><p class="mk-label">Own drawing</p><svg viewBox="0 0 300 100"><path class="link dash" data-sign="a guess" d="M10 20H200"/><path class="link dash" d="M10 40H200"/><path class="link main" data-sign="the slow way" d="M10 60H200"/></svg><figcaption>Lines.</figcaption></figure>`);

const keyUnder = (selector) => {
  const key = document.querySelector(`${selector} > .nw-key`);
  return key && { label: key.getAttribute('aria-label'), groups: [...key.querySelectorAll('button')].map((one) => one.textContent), signs: [...key.querySelectorAll(':scope > span')].map((one) => one.textContent) };
};
const coloursOf = (count) => {
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = (colour) => { probe.fillStyle = colour; probe.fillRect(0, 0, 1, 1); return [...probe.getImageData(0, 0, 1, 1).data.slice(0, 3)]; };
  const card = rgb(getComputedStyle(document.querySelector('#boxes')).backgroundColor);
  return Array.from({ length: count }, (_, at) => {
    const box = getComputedStyle(document.querySelector(`#boxes [data-group="group-${at + 1}"] rect`));
    return { stroke: rgb(box.stroke), fill: rgb(box.fill), card };
  });
};
const lettersOf = (selector) => {
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = (colour) => { probe.fillStyle = colour; probe.fillRect(0, 0, 1, 1); return [...probe.getImageData(0, 0, 1, 1).data.slice(0, 3)]; };
  return [...document.querySelectorAll(selector)].map((one) => { const { fill, stroke } = getComputedStyle(one); return { text: one.textContent, box: one.closest('.node').dataset.node, fill: rgb(fill), around: rgb(stroke) }; });
};
const light = (colour) => {
  const [r, g, b] = colour.map((value) => { const part = value / 255; return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const RED_GREEN_BLINDNESS = {
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
};
const seenWith = (blindness, colour) => {
  const linear = colour.map((value) => { const part = value / 255; return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4; });
  const [r, g, b] = blindness.map((row) => Math.min(1, Math.max(0, row.reduce((sum, weight, at) => sum + weight * linear[at], 0))));
  const [l, m, s] = [[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]].map(([x, y, z]) => Math.cbrt(x * r + y * g + z * b));
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const contrast = (one, other) => {
  const [more, less] = [light(one), light(other)].sort((a, b) => b - a);
  return (more + 0.05) / (less + 0.05);
};

const crossing = (grid) => `a = Image\nb = Container\n${grid}\ngroup "Registry of the whole company": a\ngroup "Your computer": b\na -> b : starts [1:0..N]`;
for (const [way, grid] of [['side by side', '| a | b |'], ['one above the other', '| a |\n| b |']]) test(`two frames ${way} hold their names, and no count or word of a line between them touches a frame`, () => {
  createRequire(import.meta.url)(join(skill, 'assets/page.js'));
  const { groups, routes: [route] } = globalThis.HtmlPlan.layoutFlow(globalThis.HtmlPlan.parseFlow(crossing(grid)));
  const names = groups.map(({ label, x, y }) => ({ text: label, x: x + 14 + label.length * 3.65, y: y + 20, w: label.length * 7.3, h: 14 }));
  const words = [...names, ...route.counts, { text: route.e.label, x: route.lx, y: route.ly, w: route.e.tw - 12, h: 14 }];
  const cuts = ({ x, y, w, h }, group) => {
    const [left, right, top, bottom] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2];
    const inside = left > group.x && right < group.x + group.w && top > group.y && bottom < group.y + group.h;
    const outside = right < group.x || left > group.x + group.w || bottom < group.y || top > group.y + group.h;
    return !inside && !outside;
  };
  assert.deepEqual(words.filter((word) => groups.some((group) => cuts(word, group))).map(({ text }) => text), []);
  for (const count of route.counts) assert.ok(names.every((name) => Math.abs(name.x - count.x) > (name.w + count.w) / 2 || Math.abs(name.y - count.y) > (name.h + count.h) / 2), `${count.text} stands on the name of a frame`);
});

describe('the colours and the key of the groups', { skip }, () => {
  let folder, page;
  const run = (code) => page.run(code);
  const load = (file, size = [1280, 900]) => visit(page, pathToFileURL(folder).href + '/' + file, size);
  before(async () => {
    folder = course('groups-');
    writeFileSync(join(folder, 'lessons/talk.html'), talk);
    writeFileSync(join(folder, 'lessons/meanings.html'), meanings);
    writeFileSync(join(folder, 'lessons/samples.html'), samples.replace('../assets/course.js', '../assets/many.js'));
    writeFileSync(join(folder, 'lessons/signs.html'), signs.replace('../assets/course.js', '../assets/many.js'));
    writeFileSync(join(folder, 'assets/many.js'), `window.TOPIC = "Samples"; window.GROUPS = ${manyGroups(REPEATED)}; window.COURSE = [];`);
    page = await open(pathToFileURL(join(folder, LESSON)).href, folder, 'document.documentElement.dataset.nwReady', '1280,900');
  });
  after(async () => { await page?.close(); discard(folder); });

  test('one group has one colour on the map, in a lesson and in the glossary', async () => {
    const toneOf = "getComputedStyle(document.querySelector('main [data-group=\"build\"]')).getPropertyValue('--hue') + getComputedStyle(document.querySelector('main [data-group=\"build\"]')).getPropertyValue('--tone-step')";
    const seen = [];
    for (const file of [MAP, LESSON, GLOSSARY]) { await load(file); seen.push(await run(toneOf)); }
    assert.match(seen[0], /\d/);
    assert.equal(new Set(seen).size, 1, seen.join(' | '));
  });

  test('the key under a drawing names the groups that the drawing shows, in the order of the course, and no other', async () => {
    await load(MAP);
    assert.deepEqual(await run(inPage(keyUnder, 'doc-flow')), { label: 'Key', groups: ['Build', 'Run'], signs: [] });
    await load('lessons/talk.html');
    assert.deepEqual(await run(inPage(keyUnder, '#talk')), { label: 'Key', groups: ['Run', 'Ship'], signs: [] });
  });

  test('the key explains a dashed arrow, N and a trap, also in an SVG of the author, and a drawing with no group and no sign has no key', async () => {
    await load('lessons/talk.html');
    const { groups, signs } = await run(inPage(keyUnder, '#many'));
    assert.deepEqual(groups, ['Build', 'Run']);
    assert.deepEqual(signs, ['not always', 'Nany number', 'a trap']);
    assert.deepEqual((await run(inPage(keyUnder, '#fails'))).signs, ['the request fails']);
    assert.deepEqual(await run(inPage(keyUnder, '#own')), { label: 'Key', groups: [], signs: ['not always', 'Nany number'] });
    assert.equal(await run(inPage(keyUnder, '#chart')), null);
    assert.equal(await run(inPage(keyUnder, '#bare')), null);
  });

  test('the key lists amber and red only when a box is drawn with them, not when the group gives the colour', async () => {
    await load('lessons/talk.html');
    const fillOf = (selector) => getComputedStyle(document.querySelector(`${selector} > rect`)).fill;
    assert.deepEqual((await run(inPage(keyUnder, '#hidden'))).signs, []);
    assert.notEqual(await run(inPage(fillOf, '#hidden [data-node="one"]')), await run(inPage(fillOf, '#fails [data-node="bad"]')));
    assert.deepEqual((await run(inPage(keyUnder, '#marked'))).signs, ['legacy grant', 'proposed']);
    assert.equal(await run(inPage(fillOf, '#marked [data-node="two"]')), await run(inPage(fillOf, '#fails [data-node="bad"]')));
  });

  test('the key explains the main path, a hatched box and each sign of the author with a small copy of it', async () => {
    await load('lessons/signs.html');
    assert.deepEqual(await run(inPage(keyUnder, '#signs')), { label: 'Key', groups: ['Group 1', 'Group 2', 'Group 17'], signs: ['the main path', 'not always', 'is lost'] });
    assert.deepEqual(await run(inPage(keyUnder, '#author')), { label: 'Key', groups: ['Group 1'], signs: ['the main path', 'is lost', 'costs money', '★works alone', '!is new'] });
    const badge = await run("(({ width, height }, circle, text) => [width, height, getComputedStyle(circle).fill, getComputedStyle(text).fill])(...['', ' circle', ' text'].map((part) => document.querySelector('#author .nw-key span:last-child svg' + part)).map((one, at) => at ? one : one.getBoundingClientRect()))");
    assert.deepEqual(badge.slice(2), ['rgb(179, 38, 30)', 'rgb(255, 255, 255)']);
    assert.ok(badge[0] >= 14 && badge[1] >= 14, badge.join());
    const fills = await run("[document.querySelector('#author .fig-frame rect[data-sign]'), document.querySelectorAll('#author .nw-key svg')[1].querySelector('rect')].map((one) => getComputedStyle(one).fill)");
    assert.equal(fills[0], fills[1]);
  });

  test('a pattern stands only on a hatched box and on a group that repeats a colour, over the colour and not in place of it', async () => {
    await load('lessons/signs.html');
    const patterns = (selector) => run(`[...document.querySelectorAll('${selector} .nw-pattern')].map((one) => one.style.fill.match(/#nw-[^")]+/)[0])`);
    assert.deepEqual(await patterns('#signs [data-node="one"]'), []);
    assert.deepEqual((await patterns('#signs [data-node="two"]')).sort(), ['#nw-dots-group-17', '#nw-hatch-group-17']);
    assert.deepEqual(await patterns('#author .fig-frame'), ['#nw-hatch-group-1']);
    const ground = await run("[...document.querySelectorAll('#signs [data-node=\"two\"] > rect')].map((one) => getComputedStyle(one).fill)[0]");
    assert.match(ground, /^(rgb|color|oklch|oklab)/);
  });

  test('a drawing of the author gets the arrow heads, the white boxes and the frame of the page', async () => {
    await load('lessons/signs.html');
    const heads = await run("[...document.querySelectorAll('#author .fig-frame .link')].map((line) => line.getAttribute('marker-end'))");
    assert.deepEqual(heads, ['url(#nw-arr-bold)', null]);
    const style = (selector, name) => run(`getComputedStyle(document.querySelector('${selector}')).${name}`);
    assert.equal(await style('#white rect', 'fill'), await style('#signs [data-node="six"] rect', 'fill'));
    assert.equal(await style('#white rect', 'stroke'), await style('#signs [data-node="six"] rect', 'stroke'));
    assert.equal(await style('#author .frame rect', 'fill'), 'none');
  });

  test('a relation there and back is two lines with the words of each on its outer side', async () => {
    await load('lessons/signs.html');
    const [there, back] = await run("[...document.querySelectorAll('#signs .edge')].slice(0, 2).map((edge) => [edge.querySelector('path:not(.hit)'), edge.querySelector('rect.lbl')].map((one) => one.getBoundingClientRect()).map(({ top, bottom }) => ({ top, bottom })))");
    const [upper, lower] = there[0].top < back[0].top ? [there, back] : [back, there];
    assert.ok(lower[0].top - upper[0].bottom >= 8, 'the two lines have room between them');
    assert.ok(upper[1].bottom <= upper[0].bottom && lower[1].top >= lower[0].top, 'the words stand outside of the pair');
  });

  test('the author gives a dashed and a bold line a meaning, which stands in the key in place of the meaning of the page', async () => {
    await load('lessons/meanings.html');
    const signsUnder = async (selector) => (await run(inPage(keyUnder, selector))).signs;
    assert.deepEqual(await signsUnder('#flow'), ['costs money', 'over the network']);
    assert.deepEqual(await signsUnder('#seq'), ['an answer']);
    assert.deepEqual(await signsUnder('#svg'), ['a guess', 'the slow way']);
    assert.notEqual(await run("getComputedStyle(document.querySelector('#seq .msg.reply path')).strokeDasharray"), 'none');
  });

  test('the keyboard scrolls a drawing that is wider than the screen, and Tab does not stop on one that fits', async () => {
    const frame = "(({ attributes }) => ['tabindex', 'role', 'aria-label'].map((name) => attributes[name]?.value ?? null))(document.querySelector('#flow .fig-frame'))";
    await load('lessons/meanings.html');
    assert.deepEqual(await run(frame), [null, null, null]);
    await load('lessons/meanings.html', [390, 844]);
    assert.deepEqual(await run(frame), ['0', 'region', 'A long row of three boxes']);
    await run("document.querySelector('#flow .fig-frame').focus(); true");
    const arrow = (type) => page.send('Input.dispatchKeyEvent', { type, key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
    assert.ok(await holds(page, async () => { await arrow('rawKeyDown'); return run("document.querySelector('#flow .fig-frame').scrollLeft > 0"); }), 'a held arrow key scrolls the drawing');
    await arrow('keyUp');
  });

  test('an answer in a sequence has a whole line when the author gives a dash no meaning', async () => {
    await load('lessons/talk.html');
    const dashOf = (selector) => run(`getComputedStyle(document.querySelector('${selector}')).strokeDasharray`);
    assert.equal(await dashOf('#talk .msg.reply path'), 'none');
    assert.notEqual(await dashOf('#many .edge.dash path:not(.hit)'), 'none');
  });

  test('an empty heading and an empty pill take the name of the group', async () => {
    await load(GLOSSARY);
    assert.equal(await run("document.querySelector('main h2[data-group]').dataset.title"), 'Build');
    await load('lessons/samples.html');
    assert.equal(await run("document.querySelector('.pill[data-group=\"group-3\"]').textContent"), 'Group 3');
  });

  test('a press on a group of the key leaves only its boxes bright, and a second press shows all', async () => {
    await load(MAP);
    const faded = "[...document.querySelectorAll('doc-flow .node')].map((node) => [node.dataset.group, node.classList.contains('nw-faded')])";
    await clickOn(page, '.nw-key [data-group="run"]');
    assert.deepEqual(await run(faded), [['build', true], ['run', false]]);
    assert.equal(await run("document.querySelector('.nw-key [data-group=\"run\"]').getAttribute('aria-pressed')"), 'true');
    await clickOn(page, '.nw-key [data-group="build"]');
    assert.deepEqual(await run(faded), [['build', false], ['run', true]]);
    await clickOn(page, '.nw-key [data-group="build"]');
    assert.deepEqual(await run(faded), [['build', false], ['run', false]]);
  });

  test('a drawing of the block has a name, and Tab reaches each box that leads somewhere and no other box', async () => {
    await load('lessons/signs.html');
    assert.deepEqual(await run("(({ attributes }) => [attributes.role.value, attributes['aria-label'].value])(document.querySelector('#tabs svg.flow'))"), ['group', 'Two boxes']);
    assert.deepEqual(await run("[...document.querySelectorAll('#tabs .node')].map((node) => [node.getAttribute('role'), node.getAttribute('tabindex')])"), [['link', '0'], ['group', '-1']]);
  });

  test('the full-screen view of a drawing has the key, and the page gets it back', async () => {
    await load(MAP);
    await clickOn(page, 'doc-flow .nw-view-open');
    assert.ok(await untilIn(page, "!!document.querySelector('.nw-view .nw-key')"));
    await clickOn(page, '.nw-view-close');
    assert.ok(await untilIn(page, "!!document.querySelector('doc-flow > .nw-key')"));
  });

  for (const scheme of ['light', 'dark']) test(`the ${ALL} colours are different and clear of the ground in the ${scheme} theme, and each text on them is readable`, async () => {
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
    await load('lessons/samples.html');
    const colours = await run(inPage(coloursOf, ALL));
    assert.equal(new Set(colours.map(({ stroke }) => stroke.join())).size, ALL);
    for (const [at, { stroke, fill, card }] of colours.entries()) {
      assert.ok(contrast(stroke, card) >= 3 && contrast(stroke, fill) >= 3, `group ${at + 1}: ${contrast(stroke, card).toFixed(2)} on the card, ${contrast(stroke, fill).toFixed(2)} on the box`);
    }
    for (const [name, blindness] of Object.entries(RED_GREEN_BLINDNESS)) {
      const seen = colours.slice(0, 6).map(({ stroke }) => seenWith(blindness, stroke));
      seen.forEach((one, at) => seen.slice(0, at).forEach((other, before) => assert.ok(Math.hypot(...one.map((value, axis) => value - other[axis])) >= 0.03, `${name}: groups ${before + 1} and ${at + 1} look the same`)));
    }
    assert.deepEqual(await run(TEXTS_WITH_LOW_CONTRAST), []);
    for (const file of ['lessons/talk.html', 'lessons/signs.html']) { await load(file); assert.deepEqual(await run(TEXTS_WITH_LOW_CONTRAST), []); }
  });

  for (const scheme of ['light', 'dark']) test(`the label of a hatched box stands clear of the line around its letters in the ${scheme} theme`, async () => {
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
    await load('lessons/signs.html');
    const labels = await run(inPage(lettersOf, '#hatched .nw-patterned text'));
    assert.equal(labels.length, 10);
    for (const { text, box, fill, around } of labels) assert.ok(contrast(fill, around) >= 4.5, `${box} ${text}: ${contrast(fill, around).toFixed(2)}`);
  });
});
