// What each test file of unbox-concepts starts from: the skill, a temporary course made of the fixture pages with the shipped page script and stylesheet, the skeleton of a page as PAGE-BLOCKS.md gives it, and the pages of a sample course that hold each common block one time. Each course is removed when the test process ends.
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';

const build = dirname(import.meta.dirname), top = build.lastIndexOf(`${sep}build${sep}`);
export const skill = join(build.slice(0, top), 'skills', build.slice(top + `${sep}build${sep}`.length));
export const discard = (folder) => rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

const made = [];
process.on('exit', () => made.forEach(discard));
export const temporary = (prefix) => {
  const folder = mkdtempSync(join(tmpdir(), prefix));
  made.push(folder);
  return folder;
};
export const workspace = (name = '') => {
  const folder = temporary(`ubc-${name}`);
  cpSync(join(import.meta.dirname, 'fixtures'), folder, { recursive: true });
  cpSync(join(skill, 'assets'), join(folder, 'assets'), { recursive: true });
  return folder;
};

export const pageOf = (title, body, { lang = 'en', head = '', header = `<header><h1>${title}</h1></header>`, course = true } = {}) => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><link rel="stylesheet" href="../assets/page.css">${course ? '<script src="../assets/course.js"></script>' : ''}<script src="../assets/page.js"></script>${head}</head><body>${header}<main>${body}</main></body></html>`;

export const pageWithDek = (title, body) => pageOf(title, body, { header: `<header><h1>${title}</h1><p class="dek">What stands on this page.</p></header>` });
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
export const SAMPLE_COURSE = {
  'lessons/pod.html': lesson,
  'lessons/pod-check.html': check,
  'reference/glossary.html': glossary,
  'reference/concepts.html': map,
  'assets/course.js': 'window.TOPIC = "Kubernetes"; window.COURSE = [["reference/concepts.html", "Map"], ["reference/glossary.html", "Glossary"], ["lessons/pod.html", "01 · Pod"], ["lessons/pod-check.html", "Self-check 01"]];',
};
