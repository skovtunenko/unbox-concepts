import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { pageOf, skill, temporary } from './workspace.mjs';

const { claimsOf, meaningsIn, namelessArrowsIn, nestingsIn, unexplainedIn } = await import(pathToFileURL(join(skill, 'scripts/claims.mjs')).href);

const MAP = 'reference/concepts.html', GLOSSARY = 'reference/glossary.html', COURSE = 'assets/course.js';
const FIRST = 'lessons/0001-pod.html', SECOND = 'lessons/0002-service.html';

const box = (href, name, at, id = '') => `<a href="${href}" data-comment="${name}" data-group="parts"${id && ` id="${id}"`}><rect x="${at * 200 + 10}" y="10" width="140" height="50"/><text x="${at * 200 + 20}" y="40">${name}</text></a>`;
const row = (id, name, ...links) => `<tr id="${id}"><td><b>${name}</b> ${links.map((link) => `<a href="${link}">where it is</a>`).join(' ')}</td><td>A thing.</td><td>A record.</td></tr>`;
const claim = (id, name) => `<doc-claim id="${id}" data-group="parts"><p><b>${name}</b> is new.</p><dl class="kv"><dt>What it is physically</dt><dd>A record.</dd></dl><table id="${id}-facts"><tr><td>One</td></tr></table></doc-claim>`;
const notCovered = (...ids) => `<h2 id="not-covered">Not covered yet</h2><table id="parts-not-covered" data-not-covered><thead><tr><th>Part</th><th>Question</th></tr></thead><tbody>${ids.map((id) => `<tr><td><a href="../reference/glossary.html#${id}">${id}</a></td><td>How does it work with a <a href="../reference/glossary.html#pod">Pod</a>?</td></tr>`).join('')}</tbody></table>`;
const choice = '<doc-ask id="next"><p>What next?</p><label><input type="radio" name="next" value="volume" checked>Volume</label><label><input type="radio" name="next" value="own">Another topic</label><textarea name="next.own"></textarea></doc-ask>';
const flowTo = (id) => `<doc-flow id="parts-at-work" label="The parts at work" caption="One part."><script type="text/plain">\none = One [@parts #${id}]\n</script></doc-flow>`;
const lesson = (title, id, claims, end) => pageOf(title, `<p><a href="../reference/concepts.html#${id}">On the map</a></p>${flowTo(/id="([^"]+)/.exec(claims)[1])}<doc-plan>${claims}</doc-plan>${end}`);

const pages = {
  [COURSE]: 'window.TOPIC = "Kubernetes"; window.GROUPS = [["parts", "Parts"]]; window.COURSE = [["reference/concepts.html", "Map"], ["reference/glossary.html", "Glossary"], ["lessons/0001-pod.html", "01 · Pod"], ["lessons/0002-service.html", "02 · Service"]];',
  [MAP]: pageOf('Map', `<figure id="cluster"><p class="mk-label">The cluster: its parts</p><svg viewBox="0 0 870 100">${box('../lessons/0001-pod.html', 'Pod', 0, 'pod')}${box('../lessons/0002-service.html', 'Service', 1, 'service')}${box('glossary.html#volume', 'Volume', 2)}</svg><figcaption>Three parts.</figcaption></figure>`),
  [GLOSSARY]: pageOf('Glossary', `<h2 id="parts" data-group="parts"></h2><table id="parts-table"><thead><tr><th>Name</th><th>What it is</th><th>What it is physically</th></tr></thead><tbody>${row('pod', 'Pod', 'concepts.html#pod', '../lessons/0001-pod.html')}${row('service', 'Service', 'concepts.html#service', '../lessons/0002-service.html')}${row('volume', 'Volume', 'concepts.html#volume')}${row('probe', 'Probe', '../lessons/0001-pod.html#probe')}${row('selector', 'Selector', '../lessons/0002-service.html#selector')}</tbody></table>`),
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

  test('warns about a top claim with no group and no row in the glossary, and not about one inside another claim', () => {
    const bare = (id) => `<doc-claim id="${id}"><p><b>Selector</b> matches.</p><table id="${id}-facts"><tr><td>One</td></tr></table></doc-claim>`;
    const { code, out } = check([[SECOND, '<doc-plan>', `<doc-plan>${bare('endpoint')}`]]);
    assert.equal(code, 0, out);
    assert.match(out, /⚠ lessons\/0002-service\.html: "?endpoint"? opens in this lesson with no group and no row in the glossary/);
    assert.doesNotMatch(check([[SECOND, '</table></doc-claim>', `</table>${bare('endpoint')}</doc-claim>`]]).out, /no group and no row/);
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
    assert.deepEqual(statements, ['a → b: sends requests to [1:N]', 'It has one network address.', 'It has an address.', 'Не больше чем один адрес.', 'Він має лише свою адресу.', 'Each part runs alone.', 'Runs: It must run again here.', 'The answer is in RFC , section .']);
  });

  test('takes each whole sentence that stands open before the first tap, and from the closed parts only those with a number or an absolute word', () => {
    const statements = claimsOf(`<p class="dek">Volume is the box that a container writes to.</p><div class="tldr"><p>A path with a mount leads to a folder that stays.</p></div><details><summary>Why?</summary><p>The driver keeps the folder.</p></details>
      <doc-plan><doc-claim id="rights"><p><b>Rights</b> are the facts that the server connects.</p><ul><li>The client can read the facts.</li></ul></doc-claim></doc-plan>`);
    assert.deepEqual(statements, ['Volume is the box that a container writes to.', 'A path with a mount leads to a folder that stays.', 'Rights are the facts that the server connects.']);
  });

  test('a concept that the user knows stays on the map and in the glossary, and leaves the list of the next topics', () => {
    const known = [GLOSSARY, '<tr id="volume">', '<tr id="volume" data-known>'];
    const listed = check([known]);
    assert.equal(listed.code, 1, listed.out);
    assert.match(listed.out, /0002-service\.html: the table data-not-covered lists "volume", which the user already knows/);
    const { code, out } = check([known, [SECOND, notCovered('volume') + choice, '']]);
    assert.equal(code, 0, out);
    assert.equal(out, '✓ course check clean: 4 pages\n');
  });

  test('refuses two pages that draw one nesting in opposite directions', () => {
    const nested = (outer, inner) => `<figure id="one-nesting"><p class="mk-label">One nesting</p><svg viewBox="0 0 300 200"><g class="frame"><rect x="5" y="5" width="280" height="180"/><text class="name" x="9" y="20">${outer}: a frame</text></g><g class="box"><rect x="20" y="60" width="90" height="50"/><text class="name" x="25" y="80">${inner}</text></g></svg><figcaption>A box.</figcaption></figure>`;
    const pagesWith = (outer, inner) => check([[FIRST, '<p>Next', `${nested('Node', 'Pod')}<p>Next`], [SECOND, '<h2 id="not-covered">Not covered yet', `${nested(outer, inner)}<h2 id="not-covered">Not covered yet`]]);
    assert.match(pagesWith('Pod', 'Node').out, /✗ lessons\/0002-service\.html: "node" stands inside "pod" here, and lessons\/0001-pod\.html draws "pod" inside "node"/);
    assert.equal(pagesWith('Node', 'Pod').code, 0);
  });

  test('lists each relation of a drawing with the names of both its ends, also one with no number and no absolute word', () => {
    const drawn = (block, text) => `<${block} label="The parts">\n<script type="text/plain">\n${text}\n</script></${block}>`;
    const arrow = (more, inside = '') => `<svg viewBox="0 0 9 9">${more}<path class="link dash"${inside} d="M0 0H9"/></svg>`;
    assert.deepEqual(claimsOf(drawn('doc-flow', 'img = Image / layers [@build #image]\nctr = Container [@run]\n| img | ctr |\nimg => ctr : docker run [1:N]\nctr --> img : comes from')), ['Image → Container: docker run [1:N]', 'Container ⇢ Image: comes from']);
    assert.deepEqual(claimsOf(drawn('doc-seq', 'participants: cli "docker" @run, reg "Registry" @ship\ncli -> reg : asks for layers')), ['docker → Registry: asks for layers']);
    assert.deepEqual(claimsOf(drawn('doc-machine', 'machine m initial wait\nstate wait\nstate run\nwait -start-> run : policy: yes\nrun -stop-> wait')), ['wait → run: policy: yes', 'run → wait: stop']);
    assert.deepEqual(claimsOf(arrow('', ' data-comment="Role gives rights"') + arrow('<g data-on="1" data-comment="App calls API">') + arrow('')), ['Role gives rights', 'App calls API']);
  });

  test('takes a line with a marker at its end for an arrow, also with no class of the page', () => {
    const drawn = (line) => `<svg viewBox="0 0 9 9"><defs><marker id="head"><path d="M0 0 8 4 0 8z"/></marker></defs><path class="grid" d="M0 5H9"/>${line}</svg>`;
    for (const head of ['marker-end="url(#head)"', 'marker-start="url(#head)"', 'style="stroke: red; marker-end: url(#head)"', "class='own link'"]) {
      assert.deepEqual(claimsOf(drawn(`<path class="ln" d="M0 0H9" ${head} data-comment="Service routes traffic to Pod"/>`)), ['Service routes traffic to Pod'], head);
      assert.equal(namelessArrowsIn(drawn(`<line x2="9" ${head}/>`)), 1, head);
    }
    assert.deepEqual(claimsOf(drawn('<g marker-end="url(#head)"><path d="M0 0H9" data-comment="App asks Model"/><g><path d="M9 3H0" data-comment="Model answers App"/></g></g>')), ['App asks Model', 'Model answers App']);
    assert.equal(namelessArrowsIn(drawn('<g marker-end="url(#head)"><path d="M0 0H9"/><path d="M9 3H0"/></g><path d="M0 7H9"/>')), 2);
    assert.equal(namelessArrowsIn(drawn('')), 0);
  });

  test('lists the relations of the state machine that CONCEPT-FORMAT.md shows, whatever spaces stand in a line', () => {
    const doc = readFileSync(join(skill, 'CONCEPT-FORMAT.md'), 'utf8');
    const machine = /^<doc-machine[\s\S]*?<\/doc-machine>/m.exec(doc)[0];
    assert.deepEqual(claimsOf(machine).filter((one) => one.includes('→')), ['created → running: start', 'running → exited: stop', 'exited → removed: rm']);
    for (const line of ['a -> b: runs', 'a ->b : runs', 'a  ->  b  :  runs', 'a ==> b : runs']) assert.deepEqual(claimsOf(`<doc-flow><script type="text/plain">\n${line}\n</script></doc-flow>`), ['a → b: runs'], line);
  });

  test('lists the right answer of each question of a self-check page and the caption of each block', () => {
    const ask = (inner) => `<doc-ask test id="q"><p>Which one?</p>${inner}</doc-ask>`;
    assert.deepEqual(claimsOf(ask('<label><input type="radio" name="q" value="a"> Pod</label><label><input type="radio" name="q" value="b" data-ok> Node</label>')), ['Which one? ✓ Node']);
    assert.deepEqual(claimsOf(ask('<ol class="rank"><li data-pos="2">Run</li><li data-pos="1">Build</li></ol>')), ['Which one? ✓ Build · Run']);
    assert.deepEqual(claimsOf(ask('<ul class="match" data-options="A file|A process"><li data-ok="A process">Container</li></ul>')), ['Which one? ✓ Container = A process']);
    assert.deepEqual(claimsOf(ask('<textarea name="q"></textarea>')), []);
    assert.deepEqual(claimsOf('<doc-schema lang="json" title="Data" caption="A Pod has 2 addresses."><script type="text/plain">{}</script></doc-schema>'), ['A Pod has 2 addresses.']);
  });

  test('lists each open sentence as the reader sees it', () => {
    assert.deepEqual(claimsOf('<doc-machine label="One Pod"><script type="text/plain">\nmachine m initial wait\nstate wait  # The node pulls the image.\nstate run final  # The process works.\nwait -start-> run\n</script></doc-machine>'), ['wait → run: start', 'wait: The node pulls the image.', 'run: The process works.']);
    assert.deepEqual(claimsOf('<b>Dashed paths are not in use.</b><div>A group holds the services.</div><p>The left side shows <span class="pill" data-group="node"></span> and its parts.</p>'), ['Dashed paths are not in use.', 'A group holds the services.', 'The left side shows node and its parts.']);
    assert.deepEqual(claimsOf('<doc-flow><script type="text/plain">\na = Image\nb = Volume\n| a | b | .\n</script></doc-flow>'), []);
  });

  test('finds a number in the digits and the sentences of other scripts', () => {
    const text = '<p>الزر يرسل ٩ نبضات الآن.</p><p>押すと9回点灯する。灯りが消える。灯りは?</p>';
    assert.deepEqual(claimsOf(`<details>${text}</details>`), ['الزر يرسل ٩ نبضات الآن.', '押すと9回点灯する。']);
    assert.deepEqual(claimsOf(text), ['الزر يرسل ٩ نبضات الآن.', '押すと9回点灯する。', '灯りが消える。']);
  });

  test('compares the name of a glossary row that has no bold text, and takes a row whose name is the link to the map', () => {
    const plain = (cell) => check([[GLOSSARY, '<td><b>Volume</b> <a href="concepts.html#volume">where it is</a>', `<td>${cell}`]]);
    const wrong = plain('Disk <a href="concepts.html#volume">on the map</a> <a href="../lessons/0002-service.html">lesson</a>');
    assert.equal(wrong.code, 1, wrong.out);
    assert.match(wrong.out, /concepts\.html: "volume" is "Volume" on the map and "Disk" in the glossary/);
    for (const cell of ['<a href="concepts.html#volume">Volume</a> (short: vol.) keeps files', 'Volume <a href="concepts.html#volume">on the map</a>', '<a href="concepts.html#volume">Volume</a>']) assert.equal(plain(cell).out, '✓ course check clean: 4 pages\n');
  });

  test('--compared prints the statements that it records for the first time', () => {
    const { folder } = check([[FIRST, '<p>Next', '<p>A Pod gets only 2 addresses.</p><p>Next']]);
    const first = checkAgain(folder, '--compared');
    assert.equal(first.code, 0, first.out);
    assert.match(first.out, /recorded for the first time .*\n  lessons\/0001-pod\.html\n {6}· A Pod gets only 2 addresses\.\n/);
    assert.doesNotMatch(checkAgain(folder, '--compared').out, /recorded for the first time/);
  });

  test('warns about a lesson with no self-check page only when the mission says yes', () => {
    const { folder } = check(), says = (answer) => { writeFileSync(join(folder, 'MISSION.md'), `# Mission: Kubernetes\n\n## Self-check\n${answer}: 2026-12-31, "the words"\n`); return checkAgain(folder); };
    const wanted = says('yes');
    assert.equal(wanted.code, 0, wanted.out);
    for (const name of ['0001-pod', '0002-service']) assert.match(wanted.out, new RegExp(`⚠ lessons/${name}\\.html: MISSION\\.md says yes to self-check, and this lesson has no page — write lessons/${name}-check\\.html`));
    assert.equal(says('no').out, '✓ course check clean: 4 pages\n');
  });

  test('a dashed answer of a doc-seq is no second meaning of the dashed line', () => {
    assert.deepEqual(meaningsIn('<doc-seq dash="an answer"></doc-seq><doc-flow dash="optional"></doc-flow>', 'dash'), ['optional']);
  });

  test('reads no nesting from a box that a transform moves', () => {
    const drawn = (more) => `<svg viewBox="0 0 600 200"><g class="frame"><rect x="5" y="5" width="280" height="180"/><text class="name" x="9" y="20">Node</text></g><g${more}><g class="mark"><circle r="4"/></g><g class="box"><rect x="20" y="60" width="90" height="50"/><text class="name" x="25" y="80">Pod</text></g></g><g class="box"><rect x="120" y="60" width="90" height="50"/><text class="name" x="125" y="80">Agent</text></g></svg>`;
    assert.deepEqual(nestingsIn(drawn('')), [['pod', 'node'], ['agent', 'node']]);
    assert.deepEqual(nestingsIn(drawn(' transform="translate(300,0)"')), [['agent', 'node']]);
    assert.deepEqual(nestingsIn(drawn('').replace('</svg>', () => `${'<path transform="scale(2)" d="M0 0"/>'.repeat(20_000)}</svg>`)), [['pod', 'node'], ['agent', 'node']]);
  });

  test('a new wording of a Primary line opens nothing, and a changed address or revision is named', () => {
    const { folder } = check([[FIRST, '<p>Next', '<p>A Pod gets only 2 addresses.</p><p>Next']]);
    const source = (...lines) => writeFileSync(join(folder, 'RESOURCES.md'), `# Resources\n\n${lines.map((line) => `- **Primary** — ${line}\n`).join('')}`);
    const shop = (revision, use) => `\`/work/shop\` (working tree at \`${revision}\`, local edits). ${use}`, docs = '[Docs](https://example.com/docs). All parts.';
    source(shop('a43d92e', 'Order code.'), docs);
    assert.equal(checkAgain(folder, '--compared').code, 0);
    source('[The documentation](https://example.com/docs). Each part, with examples.', shop('a43d92e', 'Order code for tracing purchases.'));
    assert.equal(checkAgain(folder).code, 0);
    source(shop('b51c003', 'Order code.'), docs);
    const { code, out } = checkAgain(folder);
    assert.equal(code, 1, out);
    assert.match(out, /0001-pod\.html: a Primary line of RESOURCES\.md changed \(\*\*Primary\*\* — `\/work\/shop` \(working tree at `b51c003`, local edits\)\. Order code\.\): 1 statement\(s\) not compared/);
    source(docs);
    assert.match(checkAgain(folder).out, /a Primary line of RESOURCES\.md changed \(one is gone\): 1 statement/);
  });

  test('a new version in the words after a Primary address opens the statements', () => {
    const { folder } = check([[FIRST, '<p>Next', '<p>A Pod gets only 2 addresses.</p><p>Next']]);
    const source = (words) => { writeFileSync(join(folder, 'RESOURCES.md'), `- **Primary** — [Docs](https://example.com/docs). ${words}\n`); return folder; };
    checkAgain(source('Version 1.31. All parts.'), '--compared');
    assert.equal(checkAgain(source('Each part of the version 1.31, and when to use it.')).code, 0);
    const { code, out } = checkAgain(source('Version 1.36. All parts.'));
    assert.equal(code, 1, out);
    assert.match(out, /a Primary line of RESOURCES\.md changed \(.*Version 1\.36\./);
  });

  test('a damaged record of the comparison gives a message, and --compared writes it again', () => {
    const { folder } = check([[FIRST, '<p>Next', '<p>A Pod gets only 2 addresses.</p><p>Next']]);
    for (const text of ['', '{}', '[1]', '["a"']) {
      writeFileSync(join(folder, 'assets/compared.json'), text);
      const { code, out } = checkAgain(folder);
      assert.equal(code, 1, out);
      assert.match(out, /assets\/compared\.json is empty or damaged: --compared writes it again: 1 statement\(s\)/);
      assert.doesNotMatch(out, /Error|\n\s+at /);
      assert.equal(checkAgain(folder, '--compared').code, 0);
      assert.equal(checkAgain(folder).code, 0);
    }
  });

  test('opens each statement again when the first Primary line comes after the comparison', () => {
    const { folder } = check([[FIRST, '<p>Next', '<p>A Pod gets only 2 addresses.</p><p>Next']]);
    writeFileSync(join(folder, 'RESOURCES.md'), '- Another source.\n');
    checkAgain(folder, '--compared');
    assert.equal(checkAgain(folder).code, 0);
    writeFileSync(join(folder, 'RESOURCES.md'), '- **Primary** — [Docs](https://example.com/docs). All parts.\n');
    const { code, out } = checkAgain(folder);
    assert.equal(code, 1, out);
    assert.match(out, /a Primary line of RESOURCES\.md changed \(.*example\.com\/docs.*\): 1 statement/);
  });

  test('opens each statement again when a Primary line of RESOURCES.md changed', () => {
    const { folder } = check([[FIRST, '<p>Next', '<p>A Pod gets only 2 addresses.</p><p>Next']]), resources = join(folder, 'RESOURCES.md');
    const source = (revision, more = '') => writeFileSync(resources, `# Kubernetes Resources\n\n## Knowledge\n\n- **Primary** — /work/shop at ${revision}.\n${more}`);
    source('a43d92e');
    assert.equal(checkAgain(folder, '--compared').code, 0);
    source('a43d92e', '- Another source.\n');
    assert.equal(checkAgain(folder).code, 0);
    source('b51c003');
    const { code, out } = checkAgain(folder);
    assert.equal(code, 1, out);
    assert.match(out, /· A Pod gets only 2 addresses\./);
  });

  test('warns about an arrow with no name and about a hatch with two meanings', () => {
    const arrow = (name) => `<figure id="one-relation"><p class="mk-label">One relation</p><svg viewBox="0 0 90 20"><path class="link"${name} d="M0 9H90"/></svg><figcaption>A line.</figcaption></figure>`;
    const hatched = (meaning) => `<figure id="one-box"><p class="mk-label">One box</p><svg viewBox="0 0 90 60"><g class="box hatch" data-sign="${meaning}"><rect width="80" height="40"/></g></svg><figcaption>A box.</figcaption></figure>`;
    const warned = check([[FIRST, '<p>Next', `${arrow('')}${hatched('is lost')}<p>Next`], [SECOND, '<h2 id="not-covered">Not covered yet', `${hatched('is new')}<h2 id="not-covered">Not covered yet`]]);
    assert.equal(warned.code, 0, warned.out);
    assert.match(warned.out, /⚠ lessons\/0001-pod\.html: 1 arrow\(s\) of your drawings have no name/);
    assert.match(warned.out, /⚠ lessons\/0002-service\.html: the hatch has 2 meanings in this course: "is lost", "is new"/);
    const { out } = check([[FIRST, '<p>Next', `${arrow(' data-comment="Pod reads Volume"')}${hatched('is lost')}<p>Next`], [SECOND, '<h2 id="not-covered">Not covered yet', `${hatched('is lost')}<h2 id="not-covered">Not covered yet`]], { flags: ['--compared'] });
    assert.doesNotMatch(out, /no name|meanings/);
  });

  test('warns about a bold line with two meanings', () => {
    const bold = (meaning) => `<figure><p class="mk-label">One line</p><svg viewBox="0 0 90 20"><path class="link main" data-comment="Pod reads Volume" data-sign="${meaning}" d="M0 9H90"/></svg><figcaption>A line.</figcaption></figure>`;
    const { out } = check([[FIRST, '<p>Next', `${bold('the default')}<p>Next`], [SECOND, '<h2 id="not-covered">Not covered yet', `${bold('the change')}<h2 id="not-covered">Not covered yet`]]);
    assert.match(out, /⚠ lessons\/0002-service\.html: the bold line has 2 meanings in this course: "the default", "the change"/);
  });

  test('names a short option of a command until this lesson or an earlier one explains it', () => {
    const command = '<doc-code><script type="text/plain">\ndocker run -d -p 80:80 app\n</script></doc-code>';
    assert.deepEqual(unexplainedIn(command), ['-d', '-p']);
    const joined = '<doc-code><script type="text/plain">\ndocker run -it --name api --rm app\n</script></doc-code>';
    assert.deepEqual(unexplainedIn(`${joined}<p>The name of the container is api, and rm deletes it.</p>`), ['-it', '--name', '--rm']);
    assert.deepEqual(unexplainedIn(`${joined}<p><code>-i</code> and <code>-t</code> open a terminal, <code>--name</code> names it, <code>--rm</code> deletes it.</p>`), []);
    assert.deepEqual(unexplainedIn(`${command}<p><code>-d</code> runs it in the background.</p>`, '<p><code>-p</code> opens a port.</p>'), []);
  });

  test('names the options of a command that no text explains', () => {
    const command = (more) => `<doc-code id="create-account"><script type="text/plain">\naz create --kind AIServices --sku S0\n</script><doc-pin line="1" title="--kind">The type of the account.</doc-pin></doc-code>${more}`;
    assert.deepEqual(unexplainedIn(command('')), ['--sku']);
    assert.deepEqual(unexplainedIn(command('<p><code>--sku</code> is the price level.</p>')), []);
    const { code, out } = check([[FIRST, '<p>Next', `${command('')}<p>Next`]]);
    assert.equal(code, 0, out);
    assert.match(out, /⚠ lessons\/0001-pod\.html: the code shows "--sku", which no text of the page explains — name each one in a doc-pin/);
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
