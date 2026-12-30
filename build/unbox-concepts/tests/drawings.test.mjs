import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { open } from './browser.mjs';
import { clickOn, errorsOf, visit, watchErrors } from './browser.mjs';
import { skip } from './chrome-starts.mjs';
import { discard, pageOf, workspace } from './workspace.mjs';

const FLOW = `<doc-flow id="flow" label="From a file to a process">
<script type="text/plain">
df  = Dockerfile / text file [note @build]
img = Image / layers and settings [@build]
ctr = Container / process [@run]
reg = Registry / image server [db @ship]
| df | img | ctr | reg |
df -> img : docker build
img -> ctr : docker run
img -> reg : push
</script>
</doc-flow>`;
const SEQ = `<doc-seq id="seq" label="docker pull: the calls in order">
<script type="text/plain">
participants: cli "docker", daemon "dockerd", reg "Registry", disk "Disk"
cli -> daemon : pull
daemon -> reg : manifest?
reg --> daemon : list of layers
daemon -> disk : write the layers
</script>
</doc-seq>`;
const MACHINE = `<doc-machine id="machine" name="ctr" label="One container: its life in time">
<script type="text/plain">
machine ctr initial created
state created  # No process yet.
state running  # The process runs.
state exited   # The process ended.
state removed final  # The data are gone.
| created | running | exited |
| .       | removed | .      |
created -start-> running : start
running -stop->  exited  : stop
exited  -rm->    removed : rm
</script>
</doc-machine>`;
const DRAWN = `<figure id="drawn"><p class="mk-label">Memory of a container</p><svg viewBox="0 0 640 200"><rect x="10" y="10" width="620" height="180" fill="none" stroke="currentColor"/><text x="40" y="60" font-size="12">requests</text><text x="540" y="60" font-size="12">limits</text></svg></figure>`;
const SMALL = `<figure id="small"><p class="mk-label">A small drawing</p><svg viewBox="0 0 240 80"><text x="20" y="40" font-size="12">Pod</text></svg></figure>`;
const TERMINAL = `<doc-mock id="term" frame="terminal" title="addresses of the Pod" w="560"><template><span class="dim">$</span> kubectl get pods <b>pod01</b>
10.244.1.4</template></doc-mock>`;
const BROWSER = `<doc-mock id="site" label="The page of the registry" w="700"><template><div style="padding:24px"><h1>Registry</h1><p>Text of the page.</p></div></template></doc-mock>`;
const PAGE = pageOf('Drawings', `<p>Before the drawings.</p>${FLOW}${SEQ}${MACHINE}${DRAWN}${SMALL}${TERMINAL}${BROWSER}<p>After the drawings.</p>`);
const DESK = [1440, 900], PHONE = [390, 844];
const READABLE_PX = 10;
const FRAMES = '.fig-frame, .mc-fig, .mk-port';

const TEXT_SIZES_ON_SCREEN = `(() => {
  const ofDrawing = (svg) => Math.min(...[...svg.querySelectorAll('text')].map((text) => { const m = text.getScreenCTM(); return parseFloat(getComputedStyle(text).fontSize) * Math.hypot(m.a, m.b); }));
  const ofMock = (frame) => { const screen = frame.querySelector('.mk-host').shadowRoot.querySelector('.nw-root'); return parseFloat(getComputedStyle(screen).fontSize) * frame.getBoundingClientRect().width / frame.offsetWidth; };
  const drawings = [...document.querySelectorAll('main :is(.fig-frame, .mc-fig) > svg')].map((svg) => [svg.closest('[id]').id, ofDrawing(svg)]);
  const mocks = [...document.querySelectorAll('main .mk-frame')].map((frame) => [frame.closest('[id]').id, ofMock(frame)]);
  return [...drawings, ...mocks];
})()`;
const FRAMES_AND_THEIR_CUES = `[...document.querySelectorAll(${JSON.stringify(FRAMES)})].map((frame) => [frame.closest('[id]').id, frame.scrollWidth > frame.clientWidth + 1, frame.classList.contains('more-before'), frame.classList.contains('more-after'), getComputedStyle(frame).maskImage !== 'none'])`;

describe('the drawings and the mocks on the page', { skip }, () => {
  let folder, page;
  const run = (code) => page.run(code);
  const load = async (window) => {
    await visit(page, pathToFileURL(join(folder, 'lessons/drawings.html')).href, window);
    await page.passes(250);
  };

  const scrollFrames = async (to, isWrong) => {
    await run(`document.querySelectorAll(${JSON.stringify(FRAMES)}).forEach((frame) => { frame.scrollLeft = ${to}; })`);
    await page.passes(0);
    assert.deepEqual((await run(FRAMES_AND_THEIR_CUES)).filter(isWrong), []);
  };

  before(async () => {
    folder = workspace('drawings-');
    writeFileSync(join(folder, 'lessons/drawings.html'), PAGE);
    page = await open(pathToFileURL(join(folder, 'lessons/drawings.html')).href, folder, 'document.documentElement.dataset.nwReady', DESK.join(','));
    await watchErrors(page);
  });
  after(async () => { await page?.close(); discard(folder); });

  test('on a phone the text of each drawing and of each mock is 10 px or more on the screen, and the page does not scroll sideways', async () => {
    await load(PHONE);
    const sizes = await run(TEXT_SIZES_ON_SCREEN);
    assert.deepEqual(sizes.map(([id]) => id), ['flow', 'seq', 'machine', 'drawn', 'small', 'term', 'site']);
    assert.deepEqual(sizes.filter(([, px]) => px < READABLE_PX - 0.01), []);
    assert.ok(sizes.some(([, px]) => px < READABLE_PX + 0.01), JSON.stringify(sizes));
    assert.ok(await run('document.documentElement.scrollWidth <= innerWidth'), String(await run('document.documentElement.scrollWidth')));
    assert.deepEqual(await errorsOf(page), []);
  });

  test('on a phone a drawing that is wider than its frame scrolls inside the frame, and the frame fades at each side where the drawing goes on', async () => {
    await load(PHONE);
    const atStart = await run(FRAMES_AND_THEIR_CUES);
    const wide = atStart.filter(([, scrolls]) => scrolls).map(([id]) => id);
    assert.deepEqual(wide, ['flow', 'seq', 'machine', 'drawn', 'term', 'site']);
    assert.deepEqual(atStart.filter(([, scrolls, before, after, faded]) => before || after !== scrolls || faded !== scrolls), []);
    await scrollFrames('40', ([, scrolls, before, after]) => before !== scrolls || after !== scrolls);
    await scrollFrames('frame.scrollWidth', ([, scrolls, before, after]) => before !== scrolls || after);
    const buttons = await run("[...document.querySelectorAll('.nw-view-open')].map((button) => { const r = button.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })");
    assert.equal(buttons.length, 7); assert.ok(buttons.every(Boolean), JSON.stringify(buttons));
  });

  test('in a wide window each drawing and each mock has its full size, and no frame scrolls or fades', async () => {
    await load(DESK);
    assert.deepEqual((await run(FRAMES_AND_THEIR_CUES)).filter(([, scrolls, before, after, faded]) => scrolls || before || after || faded), []);
    const sizes = await run(TEXT_SIZES_ON_SCREEN);
    assert.deepEqual(sizes.filter(([, px]) => px < 12 - 0.01), []);
  });

  test('the head of an arrow of a state machine has the colour of its line, for a transition that the reader can take and for the one taken', async () => {
    await load(DESK);
    const coloursOf = (edges) => run(`[...document.querySelectorAll(${JSON.stringify(edges)})].map((edge) => { const line = edge.querySelector('path'); const head = document.querySelector(/#[\\w-]+/.exec(line.getAttribute('marker-end'))[0] + ' path'); return [getComputedStyle(line).stroke, getComputedStyle(head).fill]; })`);
    const accent = await run("(() => { const probe = document.body.appendChild(document.createElement('i')); probe.style.color = 'var(--accent)'; const colour = getComputedStyle(probe).color; probe.remove(); return colour; })()");
    assert.deepEqual(await coloursOf('#machine .tr.can'), [[accent, accent]]);
    await clickOn(page, '#machine [data-state=running]'); await page.passes(150);
    const [taken] = await coloursOf('#machine .tr.took');
    assert.equal(taken[0], taken[1]); assert.notEqual(taken[0], accent);
    assert.deepEqual(await coloursOf('#machine .tr.can'), [[accent, accent]]);
  });
});
