import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync, unlinkSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { pageOf, skill, workspace } from './workspace.mjs';

const run = (page, ...args) => { try { return { code: 0, out: execFileSync('node', [join(skill, 'scripts/page.mjs'), page, ...args], { encoding: 'utf8' }) }; } catch (e) { return { code: e.status, out: e.stdout + e.stderr }; } };
const change = (file, from, to) => { const s = readFileSync(file, 'utf8'); assert.ok(s.includes(from), `fixture has no "${from}"`); writeFileSync(file, s.replace(from, to)); };

test('each of the four pages of the fixtures passes the check with no warning', () => {
  const d = workspace();
  for (const p of ['lessons/0001-image.html', 'lessons/0001-image-check.html', 'reference/concepts.html', 'reference/glossary.html']) { const r = run(join(d, p)); assert.equal(r.code, 0, r.out); assert.doesNotMatch(r.out, /⚠|✗/, r.out); }
});

test('a heading, a drawing, a table, an example and a code block with no id get one error that names each of them, and a paragraph, an item and a link need none', () => {
  const NO_ID = /✗ no id on (.*) — name each one by its meaning, not by a number, and keep the id when you correct the block/;
  const blocks = (id) => ['<h2>Parts</h2>', '<figure><p class="mk-label">Box</p><svg viewBox="0 0 9 9"></svg><figcaption>Look.</figcaption></figure>', '<table><tr><td>One</td></tr></table>', '<doc-example label="Two copies"><p>One service.</p></doc-example>', '<doc-code title="a.txt"><script type="text/plain">\n<table></table>\n</script></doc-code>',
    '<doc-flow label="Steps" caption="Look."><script type="text/plain">\na = A\nb = B\na -> b : asks\n</script></doc-flow>', '<doc-seq label="Calls" caption="Look."><script type="text/plain">\nparticipants: a "A", b "B"\na -> b : asks\n</script></doc-seq>',
    '<doc-machine name="one" label="States" caption="Tap."><script type="text/plain">\nmachine one initial off\nstate off\nstate on final\noff -start-> on : start\n</script></doc-machine>', '<doc-calls label="Stack"><script type="text/plain">\nmain()  # starts\n</script></doc-calls>'].map((block, index) => (id ? block.replace(/^<[\w-]+/, (tag) => tag + ' id="' + id + index + '"') : block)).join('\n');
  const rest = '<!-- <h2>Hidden</h2> --><p>Text with a <a href="#parts">link</a>.</p><ul><li>Item.</li></ul></main>', check = (id) => lessonWhere('</main>', blocks(id) + rest);
  const named = NO_ID.exec(check('').out)[1].replace(/line \d+ /g, '');
  assert.equal(named, '<h2>, <figure>, <table>, <doc-example>, <doc-code>, <doc-flow>, <doc-seq>, <doc-machine>, <doc-calls>');
  assert.doesNotMatch(check('own-').out, NO_ID);
});
test('a lesson with no id on its blocks is an error, and so is an id that is there two times', () => {
  const page = join(workspace(), 'lessons/0001-image.html'), BLOCK_ID = /(<(?:h2|figure|table|doc-(?:flow|seq|machine|calls|example|code))\b[^>]*?) id="[^"]*"/g;
  const lesson = readFileSync(page, 'utf8'); assert.match(lesson, BLOCK_ID);
  writeFileSync(page, lesson.replace(BLOCK_ID, '$1')); const bare = run(page); assert.equal(bare.code, 1); assert.match(bare.out, /✗ no id on .*name each one by its meaning/);
  writeFileSync(page, lesson.replace('</main>', '<h2 id="docker-pull">Pull</h2></main>')); const twice = run(page); assert.equal(twice.code, 1); assert.match(twice.out, /✗ duplicate id="docker-pull"/);
});
test('a drawing with no title gives a warning', () => {
  const d = workspace(); const page = join(d, 'lessons/0001-image.html'); change(page, ' label="Docker: from a text file to a process"', ''); assert.match(run(page).out, /doc-flow.*no label=""/);
  const figure = (title) => `<figure>${title}<svg viewBox="0 0 9 9"></svg><figcaption>Look.</figcaption></figure></main>`; const map = join(d, 'reference/concepts.html');
  change(map, '</main>', figure('')); assert.match(run(map).out, /<figure>: no title/); change(map, figure(''), figure('<p class="mk-label">Docker: the parts</p>')); assert.doesNotMatch(run(map).out, /no title/);
});

test('an invented example outside its block gives a warning, and so does an example with no label', () => {
  const d = workspace(); const page = join(d, 'lessons/0001-image.html'), outside = '<p>An invented service has two copies.</p></main>';
  change(page, '</main>', outside); assert.match(run(page).out, /"invented" outside an example/);
  change(page, outside, '<doc-example id="two-copies" label="Two copies" invented><p>An invented service has two copies.</p></doc-example></main>'); assert.doesNotMatch(run(page).out, /⚠|✗/);
  change(page, ' label="Two copies" invented', ''); assert.match(run(page).out, /<doc-example>: no label=""/);
});

test('a relation keeps its counts apart from its label, and a line can have no head', () => {
  const { parseFlow } = createRequire(import.meta.url)(join(skill, 'assets/page.js')); const { edges } = parseFlow('a -> b : runs [1:N]\nb -- c : share a network\nc -> a : keeps [old]');
  assert.deepEqual(edges.map((e) => [e.label, e.counts, e.plain]), [['runs', ['1', 'N'], false], ['share a network', null, true], ['keeps [old]', null, false]]);
});

test('--pack writes one file with the script and the stylesheet inside', () => {
  const d = workspace(); const r = run(join(d, 'lessons/0001-image.html'), '--pack'); assert.equal(r.code, 0, r.out);
  const out = join(d, 'lessons/0001-image.packed.html'); assert.ok(existsSync(out)); const s = readFileSync(out, 'utf8');
  assert.match(s, /<style data-htmlplan>/); assert.match(s, /<script data-htmlplan>/); assert.doesNotMatch(s, /src="\.\.\/assets\/page\.js"/);
});

test('--pack marks the html element of the packed page one time, also when the page is packed again', () => {
  const d = workspace(), out = join(d, 'lessons/0001-image.packed.html'), again = join(d, 'lessons/again.html');
  assert.equal(run(join(d, 'lessons/0001-image.html'), '--pack').code, 0);
  assert.match(readFileSync(out, 'utf8'), /<html data-htmlplan-packed lang="en">/);
  const second = run(out, '--pack', '-o', again); assert.equal(second.code, 0, second.out);
  assert.equal(readFileSync(again, 'utf8').match(/<html\b[^>]*>/)[0].split('data-htmlplan-packed').length, 2);
});

const command = (cwd, ...args) => { const { status, stdout, stderr } = spawnSync('node', [join(skill, 'scripts/page.mjs'), ...args], { cwd, encoding: 'utf8', env: { ...process.env, HOME: cwd } }); return { status, stdout, stderr }; };

test('--help prints the usage to stdout with code 0', () => {
  for (const flag of ['--help', '-h']) { const r = command(import.meta.dirname, flag); assert.equal(r.status, 0); assert.match(r.stdout, /^usage: .*\n[\s\S]*--pack/); assert.equal(r.stderr, ''); }
});

test('a wrong command line or an unreadable page has code 2, no stack trace, and writes nothing', () => {
  const d = workspace(), page = 'lessons/0001-image.html', files = () => readdirSync(d, { recursive: true }).sort(), before = files();
  for (const [args, want] of [
    [[], /name the page/], [[page, '--pakc'], /unknown flag --pakc; valid flags: .*--pack/], [[page, page, '--pack'], /extra: lessons/],
    [[page, '--pack', '--root'], /--root/], [[page, '--pack', '-o'], /--out/], [[page, '--pack', '--out='], /need a path/], [[page, '--root='], /need a path/], [['lessons/absent.html'], /cannot read lessons\/absent\.html: no such file/], [['lessons'], /no page in .*reference or .*lessons/],
  ]) {
    const r = command(d, ...args); assert.equal(r.status, 2, r.stderr); assert.match(r.stderr, want); assert.doesNotMatch(r.stderr, /\n\s+at /); assert.equal(r.stdout, '');
  }
  assert.deepEqual(files(), before);
});

test('an asset that cannot be read is an error of the page without a stack trace, and --artifact writes its page beside the packed one, not over it', { skip: process.getuid?.() === 0 && 'root reads every file' }, () => {
  const d = workspace(), page = join(d, 'lessons/0001-image.html');
  assert.equal(command(d, page, '--pack', '-o', 'x', '--artifact').status, 0);
  assert.match(readFileSync(join(d, 'x'), 'utf8'), /<body/); assert.ok(existsSync(join(d, 'x.artifact.html')));
  writeFileSync(join(d, 'lessons/one.css'), ''); chmodSync(join(d, 'lessons/one.css'), 0o000);
  change(page, '</head>', '<link rel="stylesheet" href="one.css"></head>');
  const own = command(d, page, '--pack'); assert.equal(own.status, 1, own.stderr); assert.match(own.stdout, /"one\.css" cannot be read/); assert.doesNotMatch(own.stderr, /\n\s+at /);
  chmodSync(join(d, 'assets/page.css'), 0o000);
  const shared = command(d, page); assert.equal(shared.status, 1, shared.stderr); assert.match(shared.stdout, /page\.css is missing or unsafe/); assert.doesNotMatch(shared.stderr, /\n\s+at /);
});

test('--pack reads the files of each --root, also under ~, writes to the path of -o or --out, and names a path that it cannot write without a stack trace', () => {
  const d = workspace(), page = join(d, 'lessons/0001-image.html');
  for (const name of ['one', 'two']) { mkdirSync(join(d, name)); writeFileSync(join(d, name, `${name}.txt`), `text of ${name}\n`); }
  change(page, '</main>', '<doc-code id="one" src="one.txt"></doc-code><doc-code id="two" src="two.txt"></doc-code></main>');
  const roots = ['--root', '~/one', '--root=~/two'];
  assert.equal(command(d, page, '--pack', '--root', '~/one').status, 1);
  for (const [args, name] of [[['-o', 'a.html'], 'a.html'], [['--out', 'b.html', '--artifact', '--quiet'], 'b.html']]) {
    const r = command(d, page, '--pack', ...roots, ...args); assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(readFileSync(join(d, name), 'utf8'), /text of one[\s\S]*text of two/);
  }
  assert.doesNotMatch(readFileSync(join(d, 'b.artifact.html'), 'utf8').replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ''), /<!doctype|<\/?(?:html|head|body)\b/i);
  const r = command(d, page, '--pack', ...roots, '--quiet', '-o', 'absent/out.html');
  assert.equal(r.status, 1); assert.match(r.stderr, /cannot write/); assert.doesNotMatch(r.stderr, /\n\s+at /);
});

for (const name of ['page.js', 'page.css']) {
  test(`check and pack refuse stale or missing ${name} without touching the course`, () => {
    const d = workspace();
    const page = join(d, 'lessons/0001-image.html');
    const file = join(d, 'assets', name);
    const out = join(d, 'lessons/0001-image.packed.html');
    writeFileSync(out, 'previous export');
    writeFileSync(file, 'older version');
    for (const flags of [[], ['--pack']]) {
      const result = run(page, ...flags);
      assert.equal(result.code, 1, result.out);
      assert.ok(result.out.includes(`${name} differs from the installed skill`));
      assert.equal(readFileSync(file, 'utf8'), 'older version');
    }
    unlinkSync(file);
    for (const flags of [[], ['--pack']]) {
      const result = run(page, ...flags);
      assert.equal(result.code, 1, result.out);
      assert.ok(result.out.includes(`${name} is missing`));
    }
    assert.equal(readFileSync(out, 'utf8'), 'previous export');
    cpSync(join(skill, 'assets', name), file);
    const result = run(page, '--pack');
    assert.equal(result.code, 0, result.out);
    assert.equal(run(out).code, 0);
    change(out, name === 'page.js' ? '<script data-htmlplan>' : '<style data-htmlplan>', '$&old');
    const stale = run(out);
    assert.equal(stale.code, 1, stale.out);
    assert.ok(stale.out.includes(`embedded ${name} is outdated`));
  });
}

test('the browser path wins over --root and an external symlink stays outside the fence', () => {
  const d = workspace(), other = workspace();
  const page = join(d, 'lessons/0001-image.html');
  const js = join(d, 'assets/page.js');
  const alternate = join(other, 'assets/page.js');
  writeFileSync(alternate, 'wrong script');
  const pack = () => run(page, '--pack', '--root', join(other, 'lessons'), '--root', other);
  const first = pack();
  assert.equal(first.code, 0, first.out);
  assert.doesNotMatch(readFileSync(join(d, 'lessons/0001-image.packed.html'), 'utf8'), /wrong script/);
  writeFileSync(js, 'wrong script');
  cpSync(join(skill, 'assets/page.js'), alternate);
  assert.equal(pack().code, 1);
  unlinkSync(js);
  symlinkSync(alternate, js);
  assert.equal(run(page).code, 1);
});

const bad = [
  ['a print-only stylesheet', 'lessons/0001-image.html', '<link rel="stylesheet"', '<link media="print" rel="stylesheet"', /invalid page.css tag/],
  ['a second src that hides the actual script', 'lessons/0001-image.html', 'src="../assets/page.js"', 'src="../old/page.js" SRC="../assets/page.js"', /invalid page.js tag/],
  ['a redirected runtime', 'lessons/0001-image.html', '<head>', '<head><base href="../other/">', /remove <base href>/],
  ['a disabled stylesheet', 'lessons/0001-image.html', '<link rel="stylesheet"', '<link disabled rel="stylesheet"', /invalid page.css tag/],
  ['a non-executable script', 'lessons/0001-image.html', 'src="../assets/page.js"', 'type="text/plain" src="../assets/page.js"', /invalid page.js tag/],
  ['a mention of the script in a comment', 'lessons/0001-image.html', '<script src="../assets/page.js"></script>', '<!-- $& -->', /page.js is missing/],
  ['a page script that loads with defer, so that the first paint can come before the chosen theme', 'lessons/0001-image.html', 'src="../assets/page.js"', 'src="../assets/page.js" defer', /invalid page.js tag: remove defer —/],
  ['a data shape that names no language', 'lessons/0001-image.html', '<doc-schema lang="json"', '<doc-schema', /no lang=/],
  ['a second runtime', 'lessons/0001-image.html', '</head>', '<script src="../assets/page.js"></script></head>', /duplicate page.js/],
  ['a question inside a lesson', 'lessons/0001-image.html', '<doc-ask id="next">', '<doc-ask test id="next">', /not a self-check page/],
  ['a self-check page with no question', 'lessons/0001-image-check.html', /<doc-ask test/g, '<doc-ask', /has no <doc-ask test>/],
  ['an option selected in the source', 'lessons/0001-image-check.html', 'value="a"> A new layer', 'value="a" checked> A new layer', /no hint before the answer/],
  ['no right answer marked', 'lessons/0001-image-check.html', 'value="b" data-ok> A process', 'value="b"> A process', /mark exactly one right answer/],
  ['a list that is in the right order', 'lessons/0001-image-check.html', '<li data-pos="2">docker build</li><li data-pos="1">Write the Dockerfile</li>', '<li data-pos="1">Write the Dockerfile</li><li data-pos="2">docker build</li>', /mix the lines/],
  ['a match answer that is not an option', 'lessons/0001-image-check.html', 'data-ok="A server"', 'data-ok="A cloud"', /must be one of the data-options/],
  ['a link to a page that does not exist', 'lessons/0001-image.html', '0001-image-check.html', 'nothing.html', /no such page/],
  ['a link to an id that the other page does not have', 'lessons/0001-image-check.html', '0001-image.html#container', '0001-image.html#nothing', /has no id="nothing"/],
  ['a page of the course that does not exist', 'assets/course.js', 'lessons/0001-image-check.html', 'lessons/0009-none.html', /"lessons\/0009-none\.html" — no such page/, 1, 'lessons/0001-image.html'],
  ['a list of the course that does not parse', 'assets/course.js', '"Self-check 01"]', '"Self-check 01"],', /write window\.COURSE/, 1, 'lessons/0001-image.html'],
  ['a course with no topic', 'assets/course.js', 'window.TOPIC = "Docker";', '', /no topic — add window\.TOPIC/, 1, 'lessons/0001-image.html'],
  ['a page that the course does not list', 'assets/course.js', /\s*\["reference\/glossary\.html", "Glossary"\],/, '', /does not list this page — add \["reference\/glossary\.html"/, 0, 'reference/glossary.html'],
  ['a page that does not load the list of the course', 'reference/glossary.html', '<script src="../assets/course.js"></script>', '', /does not load the course links/, 0],
  ['a map node that links to no claim', 'lessons/0001-image.html', '[@build #image]', '[@build #nothing]', /links to #nothing/],
  ['a map node that links to no page', 'reference/concepts.html', '../lessons/0001-image.html#image', '../lessons/0009-none.html#image', /no such page/],
  ['a diagram with a line that does not parse', 'lessons/0001-image.html', 'df -> img : docker build', 'df builds img', /couldn't parse/],
  ['a state that cannot be reached', 'lessons/0001-image.html', 'created -start-> running : start', 'created -start-> created : start', /unreachable/],
  ['a top claim that does not start with the name of the concept', 'lessons/0001-image.html', '<p><b>Registry</b> is a server', '<p>Registry is a server', /name of the concept in <b>/, 0],
  ['a lesson that links to the whole map and not to its box', 'lessons/0001-image.html', 'concepts.html#image"', 'concepts.html"', /no link to its box on the map/, 0],
  ['a lesson with no link to the map before its outline', 'lessons/0001-image.html', /<p><a href="\.\.\/reference\/concepts\.html#image">.*<\/p>/, '', /no link to its box on the map/, 0],
  ['a lesson with no visual above the outline', 'lessons/0001-image.html', /<doc-flow [^>]*label="Docker: from[\s\S]*?<\/doc-flow>/, '', /no visual above the outline/, 0],
  ['a lesson where no concept links to another', 'lessons/0001-image.html', /<a href="#(container|image)">([^<]*)<\/a>/g, '$2', /no concept links to another concept/, 0],
  ['a lesson with no link to its self-check page', 'lessons/0001-image.html', '<a href="0001-image-check.html">Self-check</a>', '', /has no link to it/, 0],
];
test('a box of the map is an address, and the row of the glossary leads back to it', () => {
  const d = workspace(), glossary = join(d, 'reference/glossary.html'), lesson = join(d, 'lessons/0001-image.html');
  change(glossary, '</main>', '<h2 id="build" data-group="build"></h2><table id="build-table"><thead><tr><th>Name</th><th>What it is</th></tr></thead><tbody><tr id="image"><td><b>Image</b></td><td>A template.</td></tr><tr id="tag"><td><b>Tag</b></td><td>A name.</td></tr></tbody></table></main>');
  assert.match(run(glossary).out, /the row "image" is a box on the map and has no way back/); assert.doesNotMatch(run(glossary).out, /the row "tag"/);
  change(glossary, '<b>Image</b>', '<b>Image</b> <a href="concepts.html#image">on the map</a>'); const clean = run(glossary); assert.equal(clean.code, 0, clean.out); assert.doesNotMatch(clean.out, /⚠|✗/);
  change(lesson, '0001-image-check.html', '../reference/concepts.html#nothing'); assert.match(run(lesson).out, /has no id="nothing"/);
});
const GROUP_HEADING = '<h2 id="build" data-group="build"></h2>';
const GROUP_HEAD = '<thead><tr><th>Name</th><th>What it is</th><th>What it is physically</th><th data-own>What survives a restart</th></tr></thead>';
const GROUP_ROWS = '<tr id="image"><td><b>Image</b> <a href="concepts.html#image">on the map</a></td><td>A template.<dl class="kv"><dt>Where it is kept</dt><dd>In a registry.</dd></dl></td><td>Files on the disk.</td><td>All of it.</td></tr>'
  + '<tr id="tag"><td><b>Tag</b></td><td>A name.</td><td>A record in the registry.</td><td>— a tag is not in a container.</td></tr>';
const GROUP = `${GROUP_HEADING}<table id="build-table">${GROUP_HEAD}<tbody>${GROUP_ROWS}</tbody></table>`;
const glossaryWith = (group) => { const page = join(workspace(), 'reference/glossary.html'); change(page, '</main>', `${group}</main>`); return run(page); };
const badGroups = [
  ['a heading of a group with a text of its own', GROUP_HEADING, '<h2 id="build" data-group="build">Building</h2>', /"Building" has a text of its own — leave the heading empty/],
  ['a table under a heading that names no group', GROUP_HEADING, '<h2 id="build">Build</h2>', /a table with no group above it/],
  ['a second table under one heading', '</table>', '</table><table><thead><tr><th>Name</th><th>What it is</th></tr></thead><tbody><tr id="layer"><td><b>Layer</b></td><td>A change.</td></tr></tbody></table>', /a table with no group above it/],
  ['a table with no header row', GROUP_HEAD, '', /a table with no header row — start it with <thead>/],
  ['a column of the group before the physical form', '<th>What it is physically</th><th data-own>What survives a restart</th>', '<th data-own>What survives a restart</th><th>What it is physically</th>', /the first columns are the name, what it is and what it is physically, in that order/],
  ['a fourth column that is not marked as the column of the group', '<th data-own>', '<th>', /mark each column that only this group has with <th data-own>/],
  ['a header of the physical form that is one word', '<th>What it is physically</th>', '<th>Physically</th>', /the header "Physically" is one word — .* two words or more/],
  ['three columns of one group', '<th data-own>What survives a restart</th>', '<th data-own>What survives a restart</th><th data-own>Who makes it</th><th data-own>Who reads it</th>', /3 columns with data-own — a group adds 2 columns at most/],
  ['a row with no id', '<tr id="tag">', '<tr>', /the row "Tag" has no id/],
  ['an empty cell', '<td>A record in the registry.</td>', '<td></td>', /the row "Tag" has an empty cell under "What it is physically"/],
  ['a dash with no reason', '<td>— a tag is not in a container.</td>', '<td>—</td>', /an empty cell under "What survives a restart" — write a dash and the reason/],
  ['a dash with no reason that is written as a named character', '<td>— a tag is not in a container.</td>', '<td>&mdash;</td>', /an empty cell under "What survives a restart" — write a dash and the reason/],
  ['a dash with no reason that is written as the number of a character', '<td>— a tag is not in a container.</td>', '<td>&#8212;&nbsp;</td>', /an empty cell under "What survives a restart" — write a dash and the reason/],
  ['a dash with no reason that is written as the hexadecimal number of a character', '<td>— a tag is not in a container.</td>', '<td>&#x2013; &hellip;</td>', /an empty cell under "What survives a restart" — write a dash and the reason/],
  ['a row with a cell too few', '<td>All of it.</td>', '', /the row "Image" has 3 cells and its table has 4 columns/],
];
test('a group of the glossary with its tone, a column of its own and a fact in a row passes the check with no warning', () => {
  const clean = glossaryWith(GROUP); assert.equal(clean.code, 0, clean.out); assert.doesNotMatch(clean.out, /⚠|✗/, clean.out);
});
test('a group of the glossary whose concepts have no physical form leaves that column out', () => {
  const clean = glossaryWith('<h2 id="words" data-group="run"></h2><table id="words-table"><thead><tr><th>Name</th><th>What it is</th><th data-own>Who says it</th></tr></thead><tbody><tr id="tag"><td><b>Tag</b></td><td>A name.</td><td>The developer.</td></tr></tbody></table>');
  assert.equal(clean.code, 0, clean.out); assert.doesNotMatch(clean.out, /⚠|✗/, clean.out);
});
test('a dash that is written as a character reference passes with its reason beside it', () => {
  const clean = glossaryWith(GROUP.replace('<td>— a tag', '<td>&mdash;&nbsp;a tag')); assert.equal(clean.code, 0, clean.out); assert.doesNotMatch(clean.out, /⚠|✗/, clean.out);
});
for (const [name, from, to, want] of badGroups) test(`refuses a glossary with ${name}`, () => {
  assert.ok(GROUP.includes(from), `the group has no "${from}"`);
  const r = glossaryWith(GROUP.replace(from, to)); assert.equal(r.code, 1, r.out); assert.match(r.out, want);
});
for (const [name, file, from, to, want, code = 1, page = file] of bad) test(`${code ? 'refuses' : 'warns about'} ${name}`, () => {
  const d = workspace(); const f = join(d, file);
  if (from instanceof RegExp) writeFileSync(f, readFileSync(f, 'utf8').replace(from, to)); else change(f, from, to);
  const r = run(join(d, page)); assert.equal(r.code, code, r.out); assert.match(r.out, want);
});

const SEQUENCE_OF_THE_REGISTRY = /<doc-seq [^>]*label="docker pull[\s\S]*?<\/doc-seq>/;
const lessonWhere = (from, to) => { const page = join(workspace(), 'lessons/0001-image.html'); writeFileSync(page, readFileSync(page, 'utf8').replace(from, to)); return run(page); };
test('an example that holds a drawing is the visual of its claim, and an example of text only is not', () => {
  const tree = '<doc-tree label="The store of a registry" caption="One folder for each image."><script type="text/plain">\n/var/lib/registry/\n  api/   # one image\n</script></doc-tree>';
  assert.match(lessonWhere(SEQUENCE_OF_THE_REGISTRY, '').out, /claim 4: no block under it — add a visual when a picture shows this concept better than text/);
  assert.match(lessonWhere(SEQUENCE_OF_THE_REGISTRY, '<doc-example id="one-registry" label="One registry"><p>It holds one image.</p></doc-example>').out, /claim 4: no block under it/);
  const shown = lessonWhere(SEQUENCE_OF_THE_REGISTRY, `<doc-example id="one-registry" label="One registry">${tree}</doc-example>`); assert.equal(shown.code, 0, shown.out); assert.doesNotMatch(shown.out, /⚠|✗/, shown.out);
  assert.doesNotMatch(lessonWhere(SEQUENCE_OF_THE_REGISTRY, (sequence) => `${sequence}<doc-example id="one-registry" label="One registry">${tree}</doc-example>`).out, /exhibits/);
});

test('a concept inside another one can hold text only', () => {
  const inside = '<p>An image is a stack of layers on the disk.</p>';
  assert.doesNotMatch(lessonWhere(inside, `${inside}<doc-claim id="deep"><p><b>Digest</b> names one image.</p></doc-claim>`).out, /no block under it/);
});

test('doc-aside, doc-note rule and doc-contrast pass the check, doc-contrast counts as a visual and refuses a wrong number of sides', () => {
  const pair = '<doc-contrast><div>A registry runs containers.</div><div>A registry stores images.</div></doc-contrast>';
  const valid = lessonWhere(SEQUENCE_OF_THE_REGISTRY, `${pair}<doc-aside label="Footnote">One registry serves many hosts.</doc-aside><doc-note tone="rule"><strong>Rule</strong> Pulls read only missing layers.</doc-note>`);
  assert.equal(valid.code, 0, valid.out);
  assert.doesNotMatch(valid.out, /⚠|✗/, valid.out);
  const broken = lessonWhere(SEQUENCE_OF_THE_REGISTRY, '<doc-contrast><div>Only one side.</div></doc-contrast>');
  assert.equal(broken.code, 1, broken.out);
  assert.match(broken.out, /<doc-contrast> needs two/);
});

const withStyle = (css) => lessonWhere('</head>', `<style>${css}</style></head>`).out;
test('the size of a font shorthand is the value before the slash, and the line height after it is no font size', () => {
  assert.doesNotMatch(withStyle('.own { font: var(--fw-title) var(--fs-small)/11px var(--sans); }'), /⚠|✗/);
  assert.doesNotMatch(withStyle('.own { font: var(--fw-title) var(--fs-small) / 11px var(--sans); }'), /⚠|✗/);
  assert.doesNotMatch(withStyle('.own { font-size: calc(var(--fs-draw) + 1px); }'), /⚠|✗/);
  assert.match(withStyle('.own { font: var(--fw-title) 11px/20px var(--sans); }'), /✗ a font size of 11 px in the styles/);
  assert.match(withStyle('.own { font: italic var(--fw-title) 10px var(--sans); }'), /✗ a font size of 10 px in the styles/);
});
test('a font size in rem or in points under 12 px is refused with its size in px', () => {
  assert.match(withStyle('.own { font-size: .6rem; }'), /✗ a font size of 9\.6 px \(\.6rem\) in the styles .* is under 12 px/);
  assert.match(withStyle('.own { font: var(--fw-text) 0.7rem/1.4 var(--sans); }'), /✗ a font size of 11\.2 px \(0\.7rem\)/);
  assert.match(withStyle('.own { font-size: 8pt; }'), /✗ a font size of 10\.67 px \(8pt\)/);
  assert.doesNotMatch(withStyle('.own { font-size: .75rem; }'), /✗/);
});
test('a font size that is a small part of the text around it gives a warning', () => {
  assert.match(withStyle('.own { font-size: .6em; }'), /⚠ a font size of \.6em .* is under 0\.75 of the text around it/);
  assert.match(withStyle('.own { font-size: 70%; } .other { font: var(--fw-text) .7em/1.2 var(--sans); }'), /⚠ a font size of 70% and \.7em /);
  assert.match(lessonWhere('</main>', '<p style="font-size: 60%">Small.</p></main>').out, /⚠ a font size of 60% /);
  assert.doesNotMatch(withStyle('.own { font-size: .75em; } .other { font-size: 75%; } .third { font-size: 1.2em; }'), /⚠|✗/);
});
test('a colour of your own in a style or in a drawing gives a warning, because the dark theme cannot change it', () => {
  assert.match(withStyle(':root { --paper: #f7f8f5; } .own { color: rgb(1 2 3); }'), /⚠ #f7f8f5, rgb\(1 2 3\): colours of your own .* the dark theme cannot change them/);
  assert.match(lessonWhere('</main>', '<figure><p class="mk-label">Two boxes</p><svg viewBox="0 0 300 80"><rect width="90" height="30" fill="#fff"/></svg></figure></main>').out, /⚠ #fff: a colour of your own /);
  assert.doesNotMatch(withStyle('.own { color: var(--ink); background: light-dark(#fff, rgb(1 2 3)); mask: url(#abc); } #fade { border: 1px solid currentColor; }'), /⚠|✗/);
});
test('an arrow that ends in empty space gives a warning, and one that reaches a box, a line or words does not', () => {
  const drawn = (shapes) => lessonWhere('</main>', `<figure><p class="mk-label">An arrow</p><svg viewBox="0 0 400 200"><rect x="10" y="10" width="90" height="40"/>${shapes}</svg></figure></main>`).out;
  const arrow = (x2, y2) => `<line x1="100" y1="30" x2="${x2}" y2="${y2}" marker-end="url(#head)"/>`, box = '<rect x="250" y="10" width="90" height="40"/>';
  assert.match(drawn(arrow(200, 150) + box), /⚠ line \d+: an arrow ends in empty space at 200,150 — /);
  assert.match(drawn('<path d="M100 30 H180 V150" marker-end="url(#head)"/>' + box), /an arrow ends in empty space at 180,150/);
  for (const reached of [arrow(248, 30) + box, arrow(200, 150) + '<path d="M150 150 H300" fill="none"/>', arrow(200, 150) + '<text x="206" y="154">the disk</text>', `<g transform="scale(2)">${arrow(200, 150)}</g>`]) assert.doesNotMatch(drawn(reached), /empty space/, reached);
});
test('a map with no box that is a link gives a warning, and one with a link does not', () => {
  const d = workspace(), map = join(d, 'reference/concepts.html'), drawing = (box) => `<figure><p class="mk-label">Docker</p><svg viewBox="0 0 300 80">${box}</svg></figure>`;
  const page = readFileSync(map, 'utf8'), withBox = (box) => { writeFileSync(map, page.replace(/<main>[\s\S]*<\/main>/, () => `<main>${drawing(box)}</main>`)); return run(map).out; };
  assert.match(withBox('<g id="image"><rect width="90" height="30"/></g>'), /⚠ no box of the map is a link/);
  assert.doesNotMatch(withBox('<a id="image" href="glossary.html#term-image"><rect width="90" height="30"/></a>'), /no box of the map is a link/);
});
test('a size or a weight of your own in the styles of the course gives a warning that names the tokens of the page', () => {
  const TOKENS = /use the sizes and the weights of the page: var\(--fs-draw\) inside a drawing, var\(--fs-small\).* var\(--fw-text\), var\(--fw-strong\) or var\(--fw-title\)/;
  const both = withStyle('.own { font-size: 15px; font-weight: 650; }');
  assert.match(both, /⚠ font-size: 15px and font-weight: 650 in the stylesheet of the course or in a <style> of the page are numbers of your own/); assert.match(both, TOKENS);
  assert.match(withStyle('.own { font: 600 var(--fs-small)/1.4 var(--sans); }'), /⚠ font-weight: 600 in .* is a number of your own/);
  assert.match(withStyle('.own { font: var(--fw-title) 1rem/1.4 var(--sans); }'), /⚠ font-size: 1rem in /);
  const d = workspace(), page = join(d, 'lessons/0001-image.html'); writeFileSync(join(d, 'assets/course.css'), '.draw text { font-weight: 700; }'); change(page, '</head>', '<link rel="stylesheet" href="../assets/course.css"></head>');
  assert.match(run(page).out, /⚠ font-weight: 700 in /);
  assert.doesNotMatch(withStyle('.own { font: var(--fw-title) var(--fs-small)/1.4 var(--sans); font-weight: var(--fw-text); font-size: 1.1em; line-height: 1.4; }'), /⚠|✗/);
});

test('a style of a lesson or of the course that sets a variable of the page again is refused by name', () => {
  const sent = withStyle(':root { --ink: navy; } .own { --r:3px }');
  assert.match(sent, /✗ a <style> of the page sets --ink, --r again — the look of each page comes from page\.css\. Take these lines out and use var\(--ink\) as it is, or give a value of your own a name of its own/);
  assert.match(withStyle('[data-group] { --tone: var(--accent); }'), /✗ a <style> of the page sets --tone again/);
  assert.match(lessonWhere('</main>', '<p style=" --fs-body: 2rem">Large.</p></main>').out, /✗ a style="…" of the page sets --fs-body again/);
  const d = workspace(), page = join(d, 'lessons/0001-image.html'); writeFileSync(join(d, 'assets/course.css'), '@media (min-width: 600px) { body { --paper: var(--card); } }'); change(page, '</head>', '<link rel="stylesheet" href="../assets/course.css"></head>');
  const course = run(page); assert.equal(course.code, 1); assert.match(course.out, /✗ \.\.\/assets\/course\.css sets --paper again/);
});
test('a variable of your own, a variable that a style reads and a style inside a mock are allowed', () => {
  assert.doesNotMatch(withStyle('/* --ink: red; */ .own { --my-size: var(--fs-body); color: var(--ink); }'), / again — the look/);
  assert.doesNotMatch(lessonWhere('</main>', '<doc-mock frame="none" w="300" caption="A tool."><template><style>:host { --ink: navy; }</style><p>Text.</p></template></doc-mock></main>').out, / again — the look/);
});

const inText = '<div class="own card">Text.</div><doc-note>A note.</doc-note></main>', inDrawing = '<figure id="two-parts" class="own"><p class="mk-label">Two parts</p><svg viewBox="0 0 90 40"><rect width="90" height="40"/></svg></figure></main>';
const styled = (css, body) => { const page = join(workspace(), 'lessons/0001-image.html'); change(page, '</head>', `<style>${css}</style></head>`); change(page, '</main>', body); return run(page); };
test('a style that changes the look of a ready block gives a warning that names its rule, and one that sets only its place does not', () => {
  const LOOK = /⚠ a <style> of the page changes the look of a ready block: /;
  for (const rule of ['@media (max-width: 700px) { #order doc-seq { display: none !important; } }', '.own.card { padding: 0; }', '.own .nw-key { display: none; }', 'doc-note strong { color: var(--red); }', 'doc-flow svg text { fill: var(--red); }']) assert.match(styled(rule, inText).out, LOOK, rule);
  assert.match(styled('p, .own doc-seq { opacity: .5; }', inText).out, /ready block: \.own doc-seq — take this out: /);
  assert.match(lessonWhere('</main>', '<div class="card" style="padding: 0">Text.</div></main>').out, /⚠ a style="…" of the page changes the look of a ready block: div\.card — /);
  for (const rule of ['.own doc-seq { margin: 0; grid-area: a; }', 'doc-example .own { padding: 0; }', 'doc-seq + p { color: var(--ink-2); }', 'doc-example svg text { fill: var(--ink-2); }', '.own .frame rect { fill: none; }', '/* .card { padding: 0; } */', '.own > doc-flow { min-width: 0; width: 50%; position: sticky; top: 0; break-inside: avoid; }', '.own:has(.card, .kv:not(.x)) { display: grid; }', 'svg .card rect { fill: none; }', 'figure .why { opacity: .5; }']) assert.doesNotMatch(styled(rule, inText).out, /⚠|✗/, rule);
  assert.doesNotMatch(styled('.match { stroke-width: 3; }', inDrawing.replace('<rect ', '<rect class="match" ')).out, /⚠|✗/);
});
test('a style for a class name that the page gives to its own signs gives a warning, and a name of your own or a place inside your own block does not', () => {
  const CLASH = /⚠ a <style> of the page has a rule for \.go: the page gives this name to its own buttons and signs, .* such as \.my-go/;
  assert.match(styled('.go { margin: 14px 0 0; }', inText).out, CLASH);
  assert.match(styled('@media (max-width: 700px) { .turn:hover, .go > b { margin: 0; } }', inText).out, /has a rule for \.turn:hover and \.go > b: the page gives these names to its own buttons and signs/);
  for (const rule of ['.my-go { margin: 0; }', '.own .go { margin: 0; }', '#order .go { margin: 0; }', 'svg .go { opacity: .5; }', '.own.go { margin: 0; }']) assert.doesNotMatch(styled(rule, inText).out, /⚠|✗/, rule);
});
test('a corner or a shadow of your own in the text gives a warning that names the variables of the page, and in a drawing it does not', () => {
  const corner = styled('.own { border-radius: 37px; }', inText); assert.equal(corner.code, 0, corner.out);
  assert.match(corner.out, /⚠ a <style> of the page has border-radius: 37px: a corner or a shadow of your own in the text — use var\(--r\), /);
  assert.match(styled('.own { box-shadow: 0 3px 9px var(--line); border-top-left-radius: .5rem; }', inText).out, /has box-shadow: 0 3px 9px var\(--line\) and border-top-left-radius: \.5rem: /);
  assert.match(lessonWhere('</main>', '<p style="border-radius: 37px">Text.</p></main>').out, /⚠ a style="…" of the page has border-radius: 37px: /);
  assert.doesNotMatch(styled('.own { border-radius: 37px; box-shadow: 0 3px 9px var(--line); }', inDrawing).out, /⚠|✗/);
  assert.doesNotMatch(styled('.own { border-radius: var(--r) 0 0px 50%; box-shadow: none; }', inText).out, /⚠|✗/);
  assert.doesNotMatch(styled('@keyframes grow { 0%, 50% { border-radius: 9px; } to { border-radius: 37px; } }', inDrawing).out, /⚠|✗/);
});
test('a highlighted line that the block does not have is an error, and one that the gutter shows is not', () => {
  const code = (attributes) => lessonWhere('</main>', `<doc-code id="three-lines" title="a.txt" ${attributes}><script type="text/plain">\none\ntwo\nthree\n</script></doc-code></main>`);
  const wrong = code('hl="4"'); assert.equal(wrong.code, 1, wrong.out); assert.match(wrong.out, /✗ .*hl="4" — no line 4 in this block \(gutter shows 1–3\)/);
  assert.match(code('hl="1,2-4"').out, /no line 2-4 in this block/);
  assert.match(code('hl="1" start="40"').out, /no line 1 in this block \(gutter shows 40–42\)/);
  assert.match(code('hl="2-1"').out, /no line 2-1 in this block/);
  assert.match(code('diff start="1" hl="2"').out, /✗ .*hl="2" on a diff marks nothing/);
  const d = workspace(), page = join(d, 'lessons/0001-image.html'); writeFileSync(join(d, 'lessons/own.txt'), 'one\ntwo\nthree\nfour\n');
  change(page, '</main>', '<doc-code id="own" src="own.txt" lines="2-3" hl="4"><doc-pin line="1">Here.</doc-pin></doc-code></main>');
  const cut = run(page).out; assert.match(cut, /hl="4" — no line 4 in this block \(gutter shows 2–3\)/); assert.match(cut, /<doc-pin line="1"> — no such line in this block/);
  change(page, 'hl="4"><doc-pin line="1"', 'hl="3"><doc-pin line="2"'); assert.doesNotMatch(run(page).out, /✗/);
  change(page, 'lines="2-3" hl="3"><doc-pin line="2"', 'lines="3" hl="4"><doc-pin line="3"'); assert.match(run(page).out, /no line 4 in this block \(gutter shows 3–3\)/);
  for (const right of ['hl="1,2-3"', 'hl="42" start="40"']) assert.doesNotMatch(code(right).out, /⚠|✗/, right);
});
test('code from a git ref starts no program that the repository names', () => {
  const d = workspace(), lessons = join(d, 'lessons'), page = join(lessons, '0001-image.html'), started = join(d, 'started');
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-C', lessons, ...args], { stdio: 'pipe' });
  writeFileSync(join(d, 'program.sh'), `#!/bin/sh\ntouch '${started}'\necho changed\n`); chmodSync(join(d, 'program.sh'), 0o755);
  writeFileSync(join(lessons, 'own.txt'), 'text of the commit\n'); writeFileSync(join(lessons, '.gitattributes'), '*.txt diff=own filter=own\n');
  git('init', '-q'); git('add', '.'); git('commit', '-q', '-m', 'one'); writeFileSync(join(lessons, 'own.txt'), 'text of the folder\n');
  for (const name of ['diff.own.textconv', 'diff.external', 'filter.own.clean', 'core.fsmonitor']) git('config', name, join(d, 'program.sh'));
  change(page, '</main>', '<doc-code id="committed" src="own.txt" ref="HEAD"></doc-code><doc-code id="changed" src="own.txt"></doc-code></main>');
  const packed = run(page, '--pack'); assert.equal(packed.code, 0, packed.out);
  assert.match(readFileSync(join(lessons, '0001-image.packed.html'), 'utf8'), /text of the commit[\s\S]*sha="[\da-f]+\+wt"[\s\S]*text of the folder/);
  assert.ok(!existsSync(started));
});

test('--pack reads no code through a link that leaves the folders of the page, and none from a file of secrets', () => {
  const d = workspace(), lessons = join(d, 'lessons'), page = join(lessons, '0001-image.html'), other = join(workspace(), 'own.txt');
  writeFileSync(other, 'text of another folder\n'); symlinkSync(other, join(lessons, 'own.txt')); writeFileSync(join(lessons, '.env'), 'NAME=value\n');
  change(page, '</main>', '<doc-code src="own.txt"></doc-code><doc-code src=".env"></doc-code></main>');
  const { code, out } = run(page, '--pack'); assert.equal(code, 1, out);
  assert.match(out, /"own\.txt" is outside --root/); assert.match(out, /"\.env" looks like a secrets file/); assert.ok(!existsSync(join(lessons, '0001-image.packed.html')));
});

test('the words of ASD-STE100 are a rule for a page in English only', () => {
  const saysIn = (lang) => { const page = join(workspace(), 'lessons/0001-image.html'); change(page, '<html lang="en"', `<html lang="${lang}"`); change(page, '</main>', '<p>Der Server ist robust.</p></main>'); return run(page).out; };
  assert.match(saysIn('en'), /ASD-STE100: .*"robust"/); assert.doesNotMatch(saysIn('de'), /ASD-STE100: use/);
});

test('--pack names each picture, script, style and font from the network and writes nothing, and a link to a website stays', () => {
  const d = workspace(), page = join(d, 'lessons/0001-image.html'), packed = join(d, 'lessons/0001-image.packed.html');
  writeFileSync(join(d, 'assets/course.css'), '@import "https://a.example/more.css"; @font-face { font-family: Own; src: url(https://a.example/own.woff2); } .own { background: url("//a.example/ground.png"); }');
  writeFileSync(join(d, 'assets/own.js'), 'import part from "https://a.example/part.js";\nfetch("https://a.example/data.json"); picture.src = "https://a.example/late.png"; new Worker("https://a.example/worker.js");');
  change(page, '</head>', '<link rel="stylesheet" href="../assets/course.css"><script src="../assets/own.js"></script><script src="https://a.example/chart.js"></script><script type="importmap">{ "imports": { "own": "https://a.example/map.js" } }</script></head>');
  change(page, '</main>', '<img alt="A" src="https://a.example/a.png"><svg viewBox="0 0 9 9"><image href="https://a.example/b.png"/></svg></main>');
  const r = run(page, '--pack'); assert.equal(r.code, 1, r.out); assert.ok(!existsSync(packed));
  const line = r.out.split('\n').find((one) => one.includes('must work with no network'));
  for (const part of ['picture https://a.example/a.png', 'picture https://a.example/b.png', 'picture //a.example/ground.png', 'script https://a.example/chart.js', 'script https://a.example/part.js', 'style https://a.example/more.css', 'font https://a.example/own.woff2']) assert.ok(line.includes(part), part);
  assert.match(r.out, /⚠ a script can load https:\/\/a\.example\/data\.json, https:\/\/a\.example\/late\.png, https:\/\/a\.example\/worker\.js, https:\/\/a\.example\/map\.js — /);
  const plain = join(workspace(), 'lessons/0001-image.html');
  change(plain, '</main>', '<script>const said = \'Text from "https://docs.example/a"\', shown = \'<img src="https://a.example/a.png">\';</script><p data-comment="url(https://a.example/d.png)">A remark.</p><p><a href="https://a.example/a.png">A website</a> and <code>url(https://a.example/c.png)</code>.</p><doc-code id="an-image" title="a.html"><script type="text/plain">\n<img src="https://a.example/a.png">\n</script></doc-code></main>');
  const kept = run(plain, '--pack'); assert.equal(kept.code, 0, kept.out);
});
test('--pack puts the local fonts and pictures of the styles and the drawings inside, and refuses a file that stays outside', () => {
  const d = workspace(), page = join(d, 'lessons/0001-image.html');
  for (const name of ['own.woff2', 'ground.png', 'a.png', 'first.png']) writeFileSync(join(d, 'assets', name), name);
  writeFileSync(join(d, 'assets/course.css'), '@font-face { font-family: Own; src: url("own.woff2?v=1") format("woff2"); } .own { background: url(ground.png); }');
  change(page, '</head>', '<link href="../assets/course.css" rel="stylesheet"></head>');
  change(page, '</main>', '<div style="background: url(../assets/a.png)">Text.</div><video poster="../assets/first.png"></video><figure id="a-photo"><p class="mk-label">A photo</p><svg viewBox="0 0 9 9"><image href="../assets/a.png"/></svg></figure></main>');
  const r = run(page, '--pack'); assert.equal(r.code, 0, r.out);
  const packed = readFileSync(join(d, 'lessons/0001-image.packed.html'), 'utf8'), data = (name) => Buffer.from(name).toString('base64');
  for (const part of [`url(data:font/woff2;base64,${data('own.woff2')})`, `url(data:image/png;base64,${data('ground.png')})`, `<div style="background: url(data:image/png;base64,${data('a.png')})"`, `poster="data:image/png;base64,${data('first.png')}"`, `<image href="data:image/png;base64,${data('a.png')}"`]) assert.ok(packed.includes(part), part);
  const left = (html) => { const file = join(workspace(), 'lessons/0001-image.html'); change(file, '</main>', `${html}</main>`); const out = run(file, '--pack'); assert.equal(out.code, 1, out.out); return out.out; };
  assert.match(left('<img alt="A" src="data:image/png;base64,AA" srcset="data:image/png;base64,AA 1x, ../assets/page.js 2x">'), /one file, and it still needs picture \.\.\/assets\/page\.js — /);
  assert.match(left('<style>@import "more.css";</style><img alt="A" src="absent.png">'), /it still needs picture absent\.png, style more\.css — /);
});

test('the check without --pack refuses each file of the page from the network, also one that a style, a script or a frame loads, and a link to a source stays', () => {
  const d = workspace(), page = join(d, 'lessons/0001-image.html');
  writeFileSync(join(d, 'assets/course.css'), '@import "part.css";');
  writeFileSync(join(d, 'assets/part.css'), '@font-face { font-family: Own; src: url(https://a.example/own.woff2); }');
  writeFileSync(join(d, 'assets/own.js'), 'picture.src = "https://a.example/late.png";');
  writeFileSync(join(d, 'assets/demo.html'), '<script src="https://a.example/chart.js"></script>');
  change(page, '</head>', '<link rel="stylesheet" href="../assets/course.css"><script src="../assets/own.js"></script></head>');
  change(page, '</main>', '<img alt="A" src="https://a.example/a.png"><doc-shot src="//a.example/shot.png"></doc-shot><iframe title="A demo" src="../assets/demo.html"></iframe><img alt="B" src="https://приклад.укр/b.png"><p><a href="https://a.example/article.html">An article</a></p></main>');
  const r = run(page), line = r.out.split('\n').find((one) => one.includes('from the network')); assert.equal(r.code, 1, r.out);
  for (const part of ['picture https://a.example/a.png', 'picture //a.example/shot.png', 'font https://a.example/own.woff2', 'https://a.example/late.png', 'script https://a.example/chart.js', 'picture https://приклад.укр/b.png', './assets/']) assert.ok(line.includes(part), part);
  assert.ok(!line.includes('article.html')); assert.equal(r.out.match(/✗ (?!\d)/g).length, 1, r.out);
  assert.equal(run(d).code, 1);
  const linked = join(workspace(), 'lessons/0001-image.html'); change(linked, '</main>', '<p><a href="https://a.example/a.png">A source</a></p></main>');
  const kept = run(linked); assert.equal(kept.code, 0, kept.out); assert.doesNotMatch(kept.out, /⚠|✗/);
});
test('the check without --pack names each file that is absent where the browser looks for it, and accepts each one that is there', () => {
  const d = workspace(), page = join(d, 'lessons/0001-image.html'), other = join(d, 'other'); mkdirSync(other);
  writeFileSync(join(other, 'a b.png'), ''); writeFileSync(join(d, 'assets/course.css'), '.own { background: url("ground.png?v=1"); } @font-face { font-family: Own; src: url(own.woff2); }');
  change(page, '</head>', '<link rel="stylesheet" href="../assets/course.css"><script type="module">import three from "three";</script></head>');
  change(page, '</main>', '<img alt="A" src="../assets/a%20b.png"><doc-shot src="shot.png"></doc-shot><img alt="B" src="file:///absent/b.png"></main>');
  const r = run(page, '--root', other); assert.equal(r.code, 1, r.out);
  assert.match(r.out, /✗ the page needs picture ground\.png\?v=1 in course\.css, font own\.woff2 in course\.css, picture \.\.\/assets\/a%20b\.png, picture shot\.png, picture file:\/\/\/absent\/b\.png, and the course has no such file — save it in \.\/assets\//);
  for (const name of ['assets/a b.png', 'assets/ground.png', 'assets/own.woff2', 'lessons/shot.png']) writeFileSync(join(d, name), '');
  change(page, '<img alt="B" src="file:///absent/b.png">', '');
  const whole = run(page); assert.equal(whole.code, 0, whole.out);
  symlinkSync(join(skill, 'SKILL.md'), join(d, 'assets/far.png')); change(page, '</main>', '<img alt="C" src="../assets/far.png"></main>');
  assert.match(run(page).out, /✗ the page needs picture \.\.\/assets\/far\.png, and the course has no such file/);
});
test('the check without --pack accepts a file with a space, a bracket or the word secret in its name, and an address that no code loads', () => {
  const d = workspace(), page = join(d, 'lessons/0001-image.html');
  for (const name of ['my pic.png', 'a(1).png', "it's.png", 'secret.png', 'my part.css']) writeFileSync(join(d, 'assets', name), '');
  writeFileSync(join(d, 'assets/course.css'), `@import "my part.css"; .a { background: url("my pic.png"), url('a(1).png'), url("it's.png"); }`);
  writeFileSync(join(d, 'assets/own.js'), '// picture.src = "https://a.example/a.png";\n/* fetch("https://a.example/b.json") */\nexport const HOME = "https://a.example/", API = "/api/v1"; // import("https://a.example/c.js")\nexport default "/api/v2";');
  change(page, '</head>', '<link rel="stylesheet" href="../assets/course.css"><script type="module" src="../assets/own.js"></script><script type="application/json">{ "code": "fetch(\'https://a.example/d.json\')" }</script></head>');
  change(page, '</main>', '<img alt="A" src="../assets/secret.png"></main>');
  const r = run(page); assert.equal(r.code, 0, r.out); assert.doesNotMatch(r.out, /⚠|✗/);
});

const inScript = (code, type = '') => `<script${type}>${code}</script>`, MODULE = ' type="module"';
for (const [what, html, files = {}] of [
  ['a call in a comment after a semicolon', inScript('let n = 0;//fetch("https://a.example/a")')],
  ['a call in a string', inScript('const sample = \'fetch("https://a.example/a")\';')],
  ['an import in the text of a template', inScript('const sample = `\nimport x from "./absent.js"\n`;')],
  ['a call in a string after an expression with a quote', inScript('const q = /["\']/g, w = 4 / 2 / 1, s = "fetch(\'https://a.example/a\')";')],
  ['an address that a script joins from parts, and one that is no file', inScript('const n = "a"; photo.src = "../assets/" + n; photo.src = `../assets/${n}.png`; photo.src = "../assets/slide.png".replace("slide", n); one.src = "src"; fetch("data");')],
  ['a call in a string after an arrow and an expression with a quote', inScript('const quoted = (s) => /["\']/.test(s), sample = "photo.src = \'a.png\'";')],
  ['a sample of HTML that a script reads as text', inScript('fetch("../assets/sample.html").then((r) => r.text());'), { 'assets/sample.html': '<img alt="A" src="https://a.example/a.png">' }],
  ['a script that a worker loads from its own folder', inScript('new Worker("../assets/worker.js");'), { 'assets/worker.js': 'importScripts("./helper.js");', 'assets/helper.js': '' }],
  ['a name with a quote in a script', inScript('new Image().src = \'../assets/it\\\'s.png\';'), { "assets/it's.png": '' }],
  ['an address of a script in ./assets/ that starts at the page', '<script src="../assets/deep/own.js"></script>', { 'assets/deep/own.js': 'new Image().src = "../assets/a.png"; import("./part.js");', 'assets/a.png': '', 'assets/deep/part.js': '' }],
  ['words in a string of a style', '<style>.a::after { content: "@important"; } .b::after { content: \'url(example.png)\'; }</style>'],
  ['a comma in a name of srcset', '<img alt="A" src="../assets/a,b.png" srcset="../assets/a,b.png 1x, ../assets/a,b.png 2x">', { 'assets/a,b.png': '' }],
]) test(`the check without --pack accepts ${what}`, () => {
  const d = workspace(), page = join(d, 'lessons/0001-image.html'); mkdirSync(join(d, 'assets/deep'));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(d, name), text);
  change(page, '</main>', `${html}</main>`); const r = run(page); assert.equal(r.code, 0, r.out); assert.doesNotMatch(r.out, /⚠|✗/);
});
for (const [what, html, address] of [
  ['a call after a string with two slashes', inScript('const s = " // "; fetch("https://a.example/foo");'), 'https://a.example/foo'],
  ['a call after an expression with a quote', inScript('const q = /["\']/g; fetch("https://a.example/foo");'), 'https://a.example/foo'],
  ['an import after a semicolon', inScript('const n = 1; import "https://a.example/x.js";', MODULE), 'script https://a.example/x.js'],
  ['an import with a comment before its address', inScript('import /* helper */ "https://a.example/x.js";', MODULE), 'script https://a.example/x.js'],
  ['an import() with a comment before its address', inScript('import(/* @vite-ignore */ "https://a.example/x.js");'), 'https://a.example/x.js'],
  ['an absent import after a semicolon', inScript('const n = 1; import { a } from "./absent.js";', MODULE), 'script ./absent.js'],
  ['an absent picture of a script', inScript('new Image().src = "../assets/absent.png"'), 'file ../assets/absent.png'],
  ['an absent import() of a script', inScript('import("../assets/absent.js");'), 'script ../assets/absent.js'],
  ['a remote part of srcset after a data address', '<img alt="A" src="data:image/png;base64,AA" srcset="data:image/svg+xml,%3Csvg/%3E, https://a.example/b.png 2x">', 'picture https://a.example/b.png'],
]) test(`the check without --pack refuses ${what}`, () => {
  const page = join(workspace(), 'lessons/0001-image.html'); change(page, '</main>', `${html}</main>`);
  const r = run(page); assert.equal(r.code, 1, r.out); assert.ok(r.out.includes(address), r.out);
});
test('--pack warns about a call after a string with two slashes, and refuses an import after a semicolon', () => {
  const called = join(workspace(), 'lessons/0001-image.html'); change(called, '</main>', inScript('const s = " // "; fetch("https://a.example/foo");') + '</main>');
  assert.match(run(called, '--pack').out, /⚠ a script can load https:\/\/a\.example\/foo — /);
  const imported = join(workspace(), 'lessons/0001-image.html'); change(imported, '</main>', inScript('const n = 1; import "https://a.example/x.js";', MODULE) + '</main>');
  const r = run(imported, '--pack'); assert.equal(r.code, 1, r.out); assert.match(r.out, /must work with no network, and it loads script https:\/\/a\.example\/x\.js/);
});
test('the check without --pack refuses a picture outside the course also with --root, and reads a linked style from the place of its link', () => {
  const d = workspace(), page = join(d, 'lessons/0001-image.html'), other = workspace(); writeFileSync(join(other, 'there.png'), '');
  mkdirSync(join(d, 'lib')); writeFileSync(join(d, 'lib/colors.css'), '.a { background: url(a.png); }'); writeFileSync(join(d, 'assets/a.png'), ''); symlinkSync('../lib/colors.css', join(d, 'assets/linked.css'));
  change(page, '</head>', '<link rel="stylesheet" href="../assets/linked.css"></head>'); assert.equal(run(page).code, 0, run(page).out);
  change(page, '</main>', `<img alt="A" src="${pathToFileURL(join(other, 'there.png'))}"></main>`);
  assert.match(run(page, '--root', other).out, /✗ the page needs picture file:.*there\.png, and the course has no such file/);
});
test('the check without --pack reads a script with 150000 addresses, many empty lines and many signs of a comment in a string', () => {
  const d = workspace(), page = join(d, 'lessons/0001-image.html');
  writeFileSync(join(d, 'assets/own.js'), Array.from({ length: 150000 }, (_, i) => `i.src="//a.example/${i}";`).join('') + '\n'.repeat(400_000) + `const text = "${'/* '.repeat(400_000)}";`); change(page, '</main>', '<script src="../assets/own.js"></script></main>');
  const r = spawnSync('node', [join(skill, 'scripts/page.mjs'), page, '--quiet'], { encoding: 'utf8', timeout: 60_000 }); assert.equal(r.status, 1); assert.equal(r.stderr, ''); assert.match(r.stdout, /✗ 1 error/);
});

test('counts the words of a table that the first tap opens, and not those of the list of the next topics', () => {
  const table = (mark) => `<table${mark}><thead><tr><th>Part</th></tr></thead><tbody><tr><td>${'word '.repeat(700)}</td></tr></tbody></table><ul><li>One image starts many`;
  const open = join(workspace(), 'lessons/0001-image.html'); change(open, '<ul><li>One image starts many', table('')); assert.match(run(open).out, /words of prose/);
  const next = join(workspace(), 'lessons/0001-image.html'); change(next, '<ul><li>One image starts many', table(' data-not-covered')); assert.doesNotMatch(run(next).out, /words of prose/);
});

test('counts the words of the first tap only: a claim inside a claim is depth on request', () => {
  const many = 'word '.repeat(700);
  const deep = workspace(); const f = join(deep, 'lessons/0001-image.html'); change(f, '<p>An image is a stack of layers on the disk.</p>', `<p>An image is a stack of layers on the disk.</p><ul><li>${many}</li></ul>`);
  assert.doesNotMatch(run(f).out, /words of prose/);
  const top = workspace(); const g = join(top, 'lessons/0001-image.html'); change(g, '<ul><li>One image starts many', `<ul><li>${many}</li><li>One image starts many`);
  assert.match(run(g).out, /words of prose/);
});

test('a table, a figure and a pair of cards are blocks for the limit of words', () => {
  const saysWith = (block) => { const page = join(workspace(), 'lessons/own.html'); writeFileSync(page, pageOf('Own', `<doc-flow></doc-flow>${block}${'<p>One fact about the image.</p>'.repeat(24)}`)); return run(page).out; };
  assert.match(saysWith(''), /120 words of prose for 1 block/);
  for (const block of ['<table></table>', '<figure></figure>', '<div class="cols"></div>']) assert.doesNotMatch(saysWith(block), /words of prose/, block);
});

test('the first explanation counts open details and skips closed layers, including their visuals', () => {
  const page = join(workspace(), 'lessons/0001-image.html');
  const extra = '<p>One fact about the image.</p>'.repeat(140);
  const marker = '<ul><li>One image starts many';
  change(page, marker, '<details data-open="no"><summary>How?</summary><details open><summary>Why?</summary><table></table>' + extra + '</details></details>' + marker);
  assert.doesNotMatch(run(page).out, /words of prose|exhibits/);
  change(page, '<details data-open="no">', '<details open>');
  assert.match(run(page).out, /words of prose/);
});

test('a closed layer does not hide the rest of the first explanation from the word count', () => {
  const page = join(workspace(), 'lessons/0001-image.html');
  const marker = '<ul><li>One image starts many';
  change(page, marker, '<details><summary>How?</summary></details>' + '<p>One fact about the image.</p>'.repeat(140) + marker);
  assert.match(run(page).out, /words of prose/);
});

test('a relation of a concept to itself is drawn as a loop, with its label', () => {
  createRequire(import.meta.url)(join(skill, 'assets/page.js')); const NW = globalThis.HtmlPlan;
  const lay = NW.layoutFlow(NW.parseFlow('cm = Commit\ntr = Tree\ncm -> tr : holds\ncm -> cm : has a parent'));
  const loop = lay.routes.find((r) => r.e.from === 'cm' && r.e.to === 'cm'); assert.ok(loop, 'no route for cm -> cm');
  assert.ok(loop.pts.length >= 4 && loop.lx > 0 && loop.ly > 0, 'the loop has a path and a place for its label');
  assert.ok(lay.W >= Math.max(...loop.pts.map((p) => p[0])) && Math.min(...loop.pts.map((p) => p[1])) > 0, 'the loop is inside the drawing');
});

test('two diagrams share one set of arrow heads, which stands in the body with no size and outside both: a repeated id would point the arrows of the second at the first', () => {
  const js = readFileSync(join(skill, 'assets/page.js'), 'utf8'); const ids = [], inTheBody = [];
  const svg = (tag, attrs) => { if (attrs?.id) ids.push(attrs.id); return { tag, ...attrs }; };
  const document = { getElementById: (id) => (ids.includes(id) ? {} : null), body: { append: (...nodes) => inTheBody.push(...nodes) } };
  const arrowDefs = new Function('svg', 'document', `${js.match(/^function arrowDefs\(\) \{[\s\S]*?^\}/m)[0]}; return arrowDefs;`)(svg, document);
  const addedToTheDiagrams = [arrowDefs(), arrowDefs()];
  assert.deepEqual(ids, ['nw-arr', 'nw-arr-new', 'nw-arr-gone', 'nw-arr-bold', 'nw-arr-took', 'nw-arr-can']); assert.deepEqual(addedToTheDiagrams, ['', '']);
  assert.deepEqual(inTheBody.map(({ tag, class: kind, width, height }) => [tag, kind, width, height]), [['svg', 'nw', 0, 0]]);
});

const pageScript = () => readFileSync(join(skill, 'assets/page.js'), 'utf8');
const labelTables = () => { const tables = pageScript().split('\n').filter((l) => /^  (en|ru): \{/.test(l)); assert.equal(tables.length, 2); return tables; };
const constant = (name) => new Function(`return ${pageScript().match(new RegExp(`^const ${name} = (.*);$`, 'm'))[1]}`)();

test('each action has a label in both languages and a name in the response that RESPONSE-FORMAT.md explains to the agent that reads it', () => {
  const fmt = readFileSync(join(skill, 'RESPONSE-FORMAT.md'), 'utf8'); const actions = [...constant('REQS'), ['gone', 'Remove']];
  assert.equal(actions.length, 8);
  for (const [kind, head] of actions) { assert.ok(fmt.includes('`' + head + '`'), `RESPONSE-FORMAT.md does not explain "${head}"`); for (const t of labelTables()) for (const k of [kind, kind + 'Title']) assert.match(t, new RegExp(`\\b${k}: '`)); }
});

test('each reason has a label in both languages and a text that RESPONSE-FORMAT.md explains', () => {
  const fmt = readFileSync(join(skill, 'RESPONSE-FORMAT.md'), 'utf8');
  for (const [kind, text] of Object.values(constant('REASONS')).flat()) { assert.ok(fmt.includes('`' + text + '`'), `RESPONSE-FORMAT.md does not explain "${text}"`); for (const t of labelTables()) for (const k of [kind, kind + 'Title']) assert.match(t, new RegExp(`\\b${k}: '`)); }
});

test('a state that is linked to an absent box or message is an error, and so is a second linked machine or sequence a warning', () => {
  const text = (source) => `<script type="text/plain">\n${source}\n</script>`;
  const machine = (name, links) => `<doc-machine name="${name}" label="One container" caption="Tap a state.">${text(`machine ${name} initial off\nstate off ${links}\nstate on final\noff -start-> on : start`)}</doc-machine>`;
  const calls = `<doc-seq label="The commands" caption="One command starts it.">${text('participants: cli "docker", eng "Engine"\ncli -> eng : create\nnote over cli: waits\ncli -> eng : start')}</doc-seq>`;
  const parts = `<doc-flow label="The host" caption="What exists.">${text('proc = Process\ndisk = Files\nproc -> disk : writes')}</doc-flow>`;
  const checked = (body) => { const page = join(workspace(), 'reference/concepts.html'); change(page, '</main>', `${body}</main>`); return run(page).out; };
  assert.doesNotMatch(checked(machine('one', 'seq 2 node disk') + calls + parts), /binds|<doc-machine> of this page link/);
  assert.match(checked(machine('one', 'seq 3') + calls), /✗.*binds seq 3, but the <doc-seq> has 2 messages/);
  assert.match(checked(machine('one', 'node memory') + parts), /✗.*binds node "memory".*use one of: .*proc, disk/);
  assert.match(checked(machine('one', 'seq 1') + machine('two', 'seq 2') + calls), /⚠.*2 <doc-machine> of this page link/);
  assert.match(checked(machine('one', 'seq 1') + calls + calls), /⚠.*the page has 2 <doc-seq>/);
});
