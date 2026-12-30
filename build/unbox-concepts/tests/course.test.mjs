import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { pageOf, skill, temporary } from './workspace.mjs';

const { claimsOf, unexplainedIn } = await import(pathToFileURL(join(skill, 'scripts/claims.mjs')).href);

const MAP = 'reference/concepts.html', GLOSSARY = 'reference/glossary.html', COURSE = 'assets/course.js';
const FIRST = 'lessons/0001-pod.html', SECOND = 'lessons/0002-service.html';

const box = (href, name, at, id = '') => `<a href="${href}" data-comment="${name}" data-group="parts"${id && ` id="${id}"`}><rect x="${at * 200 + 10}" y="10" width="140" height="50"/><text x="${at * 200 + 20}" y="40">${name}</text></a>`;
const row = (id, name, ...links) => `<tr id="${id}"><td><b>${name}</b> ${links.map((link) => `<a href="${link}">where it is</a>`).join(' ')}</td><td>A thing.</td><td>A record.</td></tr>`;
const claim = (id, name) => `<doc-claim id="${id}" data-group="parts"><p><b>${name}</b> is a part of the topic.</p><dl class="kv"><dt>What it is physically</dt><dd>A record.</dd></dl><table><tr><td>One</td></tr></table></doc-claim>`;
const notCovered = (...ids) => `<h2>Not covered yet</h2><table data-not-covered><thead><tr><th>Part</th><th>Question</th></tr></thead><tbody>${ids.map((id) => `<tr><td><a href="../reference/glossary.html#${id}">${id}</a></td><td>How does it work with a <a href="../reference/glossary.html#pod">Pod</a>?</td></tr>`).join('')}</tbody></table>`;
const choice = '<doc-ask id="next"><p>What next?</p><label><input type="radio" name="next" value="volume" checked>Volume</label><label><input type="radio" name="next" value="own">Another topic</label><textarea name="next.own"></textarea></doc-ask>';
const flowTo = (id) => `<doc-flow label="The parts at work" caption="One part."><script type="text/plain">\none = One [@parts #${id}]\n</script></doc-flow>`;
const lesson = (title, id, claims, end) => pageOf(title, `<p><a href="../reference/concepts.html#${id}">On the map</a></p>${flowTo(/id="([^"]+)/.exec(claims)[1])}<doc-plan>${claims}</doc-plan>${end}`);

const pages = {
  [COURSE]: 'window.TOPIC = "Kubernetes"; window.GROUPS = [["parts", "Parts"]]; window.COURSE = [["reference/concepts.html", "Map"], ["reference/glossary.html", "Glossary"], ["lessons/0001-pod.html", "01 · Pod"], ["lessons/0002-service.html", "02 · Service"]];',
  [MAP]: pageOf('Map', `<figure><p class="mk-label">The cluster: its parts</p><svg viewBox="0 0 870 100">${box('../lessons/0001-pod.html', 'Pod', 0, 'pod')}${box('../lessons/0002-service.html', 'Service', 1, 'service')}${box('glossary.html#volume', 'Volume', 2)}</svg><figcaption>Three parts.</figcaption></figure>`),
  [GLOSSARY]: pageOf('Glossary', `<h2 data-group="parts"></h2><table><thead><tr><th>Name</th><th>What it is</th><th>What it is physically</th></tr></thead><tbody>${row('pod', 'Pod', 'concepts.html#pod', '../lessons/0001-pod.html')}${row('service', 'Service', 'concepts.html#service', '../lessons/0002-service.html')}${row('volume', 'Volume', 'concepts.html#volume')}${row('probe', 'Probe', '../lessons/0001-pod.html#probe')}${row('selector', 'Selector', '../lessons/0002-service.html#selector')}</tbody></table>`),
  [FIRST]: lesson('Pod', 'pod', claim('probe', 'Probe'), '<p>Next: <a href="0002-service.html">Service</a>.</p>'),
  [SECOND]: lesson('Service', 'service', claim('selector', 'Selector'), notCovered('volume') + choice),
};
const check = (changes = [], { flags = [], without } = {}) => {
  const folder = temporary('ubc-course-');
  for (const name of ['reference', 'lessons']) mkdirSync(join(folder, name));
  cpSync(join(skill, 'assets'), join(folder, 'assets'), { recursive: true });
  for (const [file, text] of Object.entries(pages)) {
    const changed = changes.filter(([name]) => name === file).reduce((before, [, from, to]) => {
      assert.ok(before.includes(from), `${file} has no ${from}`);
      return before.replace(from, () => to);
    }, text);
    writeFileSync(join(folder, file), changed);
  }
  if (without) rmSync(join(folder, without), { recursive: true });
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(skill, 'scripts/page.mjs'), folder, ...flags], { encoding: 'utf8' });
  return { code: status, out: stdout + stderr, folder };
};
const checkAgain = (folder, ...flags) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(skill, 'scripts/page.mjs'), folder, ...flags], { encoding: 'utf8' });
  return { code: status, out: stdout + stderr };
};

describe('the check of a whole course', () => {
  test('a course of two lessons that agrees with its map and its glossary passes with no warning', () => {
    const { code, out } = check();
    assert.equal(code, 0, out);
    assert.equal(out, '✓ course check clean: 4 pages\n');
  });

  const refused = [
    ['a lesson that links to another box than its own', [[SECOND, 'concepts.html#service', 'concepts.html#pod']], /0002-service\.html: no link to the box of this lesson on the map — link to \.\.\/reference\/concepts\.html#service/],
    ['a topic with only the free choice', [[SECOND, 'value="volume"', 'value="unrelated"']], /one radio named "next" with value="volume"/],
    ['a disabled choice', [[SECOND, 'value="volume"', 'value="volume" disabled']], /one radio named "next" with value="volume"/],
    ['a free choice with a detached text field', [[SECOND, 'name="next.own"', 'name="other"']], /textarea named "next.own"/],
    ['a concept of the map that the newest lesson leaves out of its table', [[SECOND, notCovered('volume'), notCovered()]], /0002-service\.html: the table data-not-covered omits "volume"/],
    ['a newest lesson with no table of the concepts that are left', [[SECOND, notCovered('volume'), '']], /0002-service\.html: no <table data-not-covered> .*"volume"/],
    ['a concept in the table that an older lesson opened', [[SECOND, notCovered('volume'), notCovered('volume', 'pod')]], /lists "pod", which lessons\/0001-pod\.html opened — take it out/],
    ['a table that stayed in an older lesson', [[FIRST, '<p>Next', `${notCovered('volume')}<p>Next`]], /0001-pod\.html: the table data-not-covered stands in an older lesson .* move it .* to lessons\/0002-service\.html/],
    ['a concept of a lesson with no row in the glossary', [[FIRST, 'id="probe"', 'id="startup"'], [GLOSSARY, '0001-pod.html#probe', '0001-pod.html#startup']], /0001-pod\.html: "startup" has no row in the glossary/],
    ['another name in a lesson than in the glossary', [[FIRST, '<b>Probe</b>', '<b>Health check</b>']], /"probe" is "Health check" here and "Probe" in the glossary/],
    ['another name on the map than in the glossary', [[GLOSSARY, '<b>Volume</b>', '<b>Disk</b>']], /concepts\.html: "volume" is "Volume" on the map and "Disk" in the glossary/],
    ['a box of the map with no row in the glossary', [[MAP, 'id="pod"', 'id="pods"'], [FIRST, 'concepts.html#pod', 'concepts.html#pods'], [GLOSSARY, 'concepts.html#pod', 'concepts.html#pods']], /concepts\.html: the box "Pod" has no row in the glossary/],
    ['a concept that a lesson opened and whose box still links to the glossary', [[SECOND, claim('selector', 'Selector'), claim('selector', 'Selector') + claim('volume', 'Volume')]], /this lesson opens "volume", and its box on the map still links to the glossary — link the box to \.\.\/lessons\/0002-service\.html#volume/],
    ['a row of the glossary with no link to the lesson of its concept', [[GLOSSARY, '../lessons/0001-pod.html#probe', '../lessons/0001-pod.html']], /glossary\.html: the row "probe" has no link to the lesson that opened it — add <a href="\.\.\/lessons\/0001-pod\.html#probe">/],
    ['a row with no link to the lesson of its box', [[GLOSSARY, ' <a href="../lessons/0002-service.html">where it is</a>', '']], /glossary\.html: the row "service" has no link to the lesson that opened it — add <a href="\.\.\/lessons\/0002-service\.html">/],
    ['a lesson with no link to the next one', [[FIRST, '<p>Next: <a href="0002-service.html">Service</a>.</p>', '']], /0001-pod\.html: no link to the next lesson — add one to lessons\/0002-service\.html/],
    ['a box of the map with no id', [[MAP, ' id="service"', '']], /concepts\.html\n.*the box "Service" has no id/],
  ];
  for (const [name, changes, want] of refused) test(`refuses ${name}`, () => {
    const { code, out } = check(changes);
    assert.equal(code, 1, out);
    assert.match(out, want);
  });

  test('finds the old page that a change of another page broke', () => {
    const { code, out } = check([[SECOND, 'id="selector"', 'id="selector-of-pods"']]);
    assert.equal(code, 1, out);
    assert.match(out, /glossary\.html\n.*0002-service\.html#selector" — that page has no id="selector"/);
  });

  test('finds a group that differs on a page nobody named', () => {
    const { code, out } = check([[COURSE, '["parts", "Parts"]', '["parts", "Parts"], ["other", "Other"]'], [FIRST, 'data-group="parts"', 'data-group="other"']]);
    assert.equal(code, 1, out);
    assert.match(out, /0001-pod\.html\n.*"probe" is in the group "other" here and in the group "parts" in the glossary/);
  });

  test('warns about a lesson that no box of the map opens', () => {
    const { code, out } = check([[MAP, '../lessons/0002-service.html', '../lessons/0001-pod.html'], [GLOSSARY, '../lessons/0002-service.html"', '../lessons/0001-pod.html"']]);
    assert.equal(code, 0, out);
    assert.match(out, /⚠ lessons\/0002-service\.html: no box of the map links to this lesson/);
    assert.match(out, /✓ course check clean: 4 pages, 1 warning/);
  });

  test('says one time what is wrong in a file that all pages share, and with --quiet only the result', () => {
    const noTopic = [[COURSE, 'window.TOPIC = "Kubernetes"; ', '']];
    assert.match(check(noTopic).out, /^\nthe files that all pages share\n  ✗ assets\/course\.js: no topic [^\n]*\n\n✗ 1 error\(s\), 0 warning\(s\)[^\n]*\n$/);
    assert.match(check(noTopic, { flags: ['--quiet'] }).out, /^\n✗ 1 error\(s\)[^\n]*\n$/);
  });

  test('warns about a concept that the first screen of its lesson neither names nor links', () => {
    const opens = (id, name) => [[SECOND, claim('selector', 'Selector'), claim('selector', 'Selector') + claim(id, name)], [GLOSSARY, row('volume', 'Volume', 'concepts.html#volume'), row('volume', 'Volume', 'concepts.html#volume') + row(id, name, `../lessons/0002-service.html#${id}`)]];
    const { code, out } = check(opens('endpoint', 'Endpoint'));
    assert.equal(code, 0, out);
    assert.match(out, /⚠ lessons\/0002-service\.html: the first screen does not name "Endpoint", which this lesson opens/);
    const linked = check([...opens('endpoint', 'Endpoint'), [SECOND, '<doc-plan>', '<p><a href="#endpoint">Its addresses</a></p><doc-plan>']]);
    assert.equal(linked.code, 0, linked.out);
    assert.doesNotMatch(linked.out, /first screen/);
  });

  test('when each concept is open, no table is necessary', () => {
    const { code, out } = check([[MAP, box('glossary.html#volume', 'Volume', 2), ''], [GLOSSARY, row('volume', 'Volume', 'concepts.html#volume'), ''], [SECOND, notCovered('volume'), '']]);
    assert.equal(code, 0, out);
  });

  test('a new course with no lesson passes', () => {
    const { code, out } = check([[COURSE, ', ["lessons/0001-pod.html", "01 · Pod"], ["lessons/0002-service.html", "02 · Service"]', ''], [MAP, '../lessons/0001-pod.html', 'glossary.html#pod'], [MAP, '../lessons/0002-service.html', 'glossary.html#service'], [GLOSSARY, ' <a href="../lessons/0001-pod.html">where it is</a>', ''], [GLOSSARY, ' <a href="../lessons/0002-service.html">where it is</a>', ''], [GLOSSARY, row('probe', 'Probe', '../lessons/0001-pod.html#probe'), ''], [GLOSSARY, row('selector', 'Selector', '../lessons/0002-service.html#selector'), '']], { without: 'lessons' });
    assert.equal(code, 0, out);
  });

  test('refuses a number or an absolute word that nobody compared with the source, until --compared records it, and again after a change', () => {
    const said = 'A Pod gets only 2 addresses.';
    const { code, out, folder } = check([[FIRST, '<p>Next', `<p>${said}</p><p>Next`]]);
    assert.equal(code, 1, out);
    assert.match(out, /✗ lessons\/0001-pod\.html: 1 statement\(s\) not compared with the source .*--compared:\n {6}· A Pod gets only 2 addresses\.\n/);
    assert.equal(checkAgain(folder, '--compared').code, 0);
    assert.equal(checkAgain(folder).code, 0);
    writeFileSync(join(folder, FIRST), readFileSync(join(folder, FIRST), 'utf8').replace(said, 'A Pod gets only 3 addresses.'));
    const changed = checkAgain(folder);
    assert.equal(changed.code, 1, changed.out);
    assert.match(changed.out, /· A Pod gets only 3 addresses\./);
    assert.equal(checkAgain(join(folder, FIRST), '--compared').code, 2);
  });

  test('takes the statements from the text, the captions, the drawings and the pins, in three languages, and not from the code or the list of the next topics', () => {
    const statements = claimsOf(`<p>It has <b>one</b> network address. It has an address.</p><p>Не больше чем один адрес.</p><p>Він має лише свою адресу.</p>
      <doc-flow label="The parts" caption="Each part runs alone."><script type="text/plain">\na -> b : sends requests to [1:N]\n</script></doc-flow>
      <doc-code><script type="text/plain">\nrun it 5 times now\n</script><doc-pin line="1" title="Runs">It must run again here.</doc-pin></doc-code>
      <p>The answer is in <a href="https://example.com/9068">RFC 9068, section 6</a>.</p>${notCovered('volume')}${choice}`);
    assert.deepEqual(statements, ['a → b: sends requests to [1:N]', 'It has one network address.', 'Не больше чем один адрес.', 'Він має лише свою адресу.', 'Each part runs alone.', 'Runs: It must run again here.']);
  });

  test('lists each relation of a drawing with the names of both its ends, also one with no number and no absolute word', () => {
    const drawn = (block, text) => `<${block} label="The parts">\n<script type="text/plain">\n${text}\n</script></${block}>`;
    const arrow = (more, inside = '') => `<svg viewBox="0 0 9 9">${more}<path class="link dash"${inside} d="M0 0H9"/></svg>`;
    assert.deepEqual(claimsOf(drawn('doc-flow', 'img = Image / layers [@build #image]\nctr = Container [@run]\n| img | ctr |\nimg => ctr : docker run [1:N]\nctr --> img : comes from')), ['Image → Container: docker run [1:N]', 'Container → Image: comes from']);
    assert.deepEqual(claimsOf(drawn('doc-seq', 'participants: cli "docker" @run, reg "Registry" @ship\ncli -> reg : asks for layers')), ['docker → Registry: asks for layers']);
    assert.deepEqual(claimsOf(drawn('doc-machine', 'machine m initial wait\nstate wait\nstate run\nwait -start-> run : policy: yes\nrun -stop-> wait')), ['wait → run: policy: yes', 'run → wait: stop']);
    assert.deepEqual(claimsOf(arrow('', ' data-comment="Role gives rights"') + arrow('<g data-on="1" data-comment="App calls API">') + arrow('')), ['Role gives rights', 'App calls API']);
  });

  test('warns about an arrow with no name and about a hatch with two meanings', () => {
    const arrow = (name) => `<figure><p class="mk-label">One relation</p><svg viewBox="0 0 90 20"><path class="link"${name} d="M0 9H90"/></svg><figcaption>A line.</figcaption></figure>`;
    const hatched = (meaning) => `<figure><p class="mk-label">One box</p><svg viewBox="0 0 90 60"><g class="box hatch" data-sign="${meaning}"><rect width="80" height="40"/></g></svg><figcaption>A box.</figcaption></figure>`;
    const warned = check([[FIRST, '<p>Next', `${arrow('')}${hatched('is lost')}<p>Next`], [SECOND, '<h2>Not covered yet', `${hatched('is new')}<h2>Not covered yet`]]);
    assert.equal(warned.code, 0, warned.out);
    assert.match(warned.out, /⚠ lessons\/0001-pod\.html: 1 arrow\(s\) of your drawings have no name/);
    assert.match(warned.out, /⚠ lessons\/0002-service\.html: the hatch has 2 meanings in this course: "is lost", "is new"/);
    const { out } = check([[FIRST, '<p>Next', `${arrow(' data-comment="Pod reads Volume"')}${hatched('is lost')}<p>Next`], [SECOND, '<h2>Not covered yet', `${hatched('is lost')}<h2>Not covered yet`]], { flags: ['--compared'] });
    assert.doesNotMatch(out, /no name|meanings/);
  });

  test('names the options of a command that no text explains', () => {
    const command = (more) => `<doc-code><script type="text/plain">\naz create --kind AIServices --sku S0\n</script><doc-pin line="1" title="Kind">The type of the account.</doc-pin></doc-code>${more}`;
    assert.deepEqual(unexplainedIn(command('')), ['--sku']);
    assert.deepEqual(unexplainedIn(command('<p>The SKU is the price level.</p>')), []);
    const { code, out } = check([[FIRST, '<p>Next', `${command('')}<p>Next`]]);
    assert.equal(code, 0, out);
    assert.match(out, /⚠ lessons\/0001-pod\.html: the code shows "--sku", which no text of the page explains/);
  });

  test('a folder with no pages and a flag for one page exit 2', () => {
    const empty = spawnSync(process.execPath, [join(skill, 'scripts/page.mjs'), temporary('ubc-empty-')], { encoding: 'utf8' });
    assert.equal(empty.status, 2);
    assert.match(empty.stderr, /no page in .*reference or .*lessons/);
    const packed = check([], { flags: ['--pack'] });
    assert.equal(packed.code, 2);
    assert.match(packed.out, /take one page, not a folder/);
  });
});
