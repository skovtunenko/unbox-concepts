import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { open } from './browser.mjs';
import { PEEK, errorsOf, holds, inFrame, until as untilIn, visit, watchErrors } from './browser.mjs';
import { skip } from './chrome-starts.mjs';
import { discard, pageOf, workspace } from './workspace.mjs';

const FLOW = `<doc-flow id="parts" label="Docker: what you build and where it is kept" caption="Tap a box to go to the concept.">
<script type="text/plain">
df  = Dockerfile / text file [note @build]
img = Image / layers and settings [@build #there]
ctr = Container / process [@run]
reg = Registry / image server [db @ship]
| df | img | ctr |
| .  | reg | .   |
df -> img : docker build
img -> ctr : docker run
img -> reg : docker push
reg -> img : docker pull
</script>
</doc-flow>`;
const SEQ = `<doc-seq id="calls" label="docker pull: the calls in order">
<script type="text/plain">
participants: cli "docker", reg "Registry"
cli -> reg : manifest?
reg --> cli : list of layers
</script>
</doc-seq>`;
const MACHINE = `<doc-machine id="life" name="ctr" label="One container: its life in time" caption="Tap a state.">
<script type="text/plain">
machine ctr initial created
state created  # No process yet.
state running  # The process runs.
state exited   # The process ended.
state removed final  # The data are gone.
| created | running |
| removed | exited  |
created -start-> running : start
running -stop->  exited  : stop
exited  -rm->    removed : rm
</script>
</doc-machine>`;
const CHAIN = `<doc-machine id="chain" name="job">
<script type="text/plain">
machine job initial waiting
state waiting  # Not started.
state working  # It runs.
state checked  # The result is checked.
state finished final  # Done.
waiting -start-> working : start
working -check-> checked : check
checked -end-> finished : end
</script>
</doc-machine>`;
const DRAWN = `<figure id="drawn"><p class="mk-label">Memory of a container</p><svg viewBox="0 0 640 200"><rect x="10" y="10" width="620" height="180" fill="none" stroke="currentColor"/><a id="link" href="#there"><rect x="40" y="60" width="160" height="60" fill="none" stroke="currentColor"/><text x="60" y="95">requests</text></a></svg><figcaption>It grows to the <b>right</b>.</figcaption></figure>`;
const BARE = `<figure id="bare"><svg viewBox="0 0 300 600"><rect x="10" y="10" width="280" height="580" fill="none" stroke="currentColor"/></svg></figure>`;
const LONG = `<figure id="long"><p class="mk-label">A long line</p><svg viewBox="0 0 1600 200"><rect x="10" y="10" width="1580" height="180" fill="none" stroke="currentColor"/><text id="start" x="30" y="60">start</text><text x="1500" y="60">end</text></svg></figure>`;
const TERMINAL = `<doc-mock id="term" frame="terminal" title="addresses of the Pod" w="560"><template><span class="dim">$</span> kubectl get pods <b>pod01</b>
10.244.1.4</template></doc-mock>`;
const SCREEN = `<doc-mock id="screen" frame="desktop" label="The window of the tool" title="Tool" w="900" caption="What the tool shows."><template><div style="padding:24px"><button data-ref="run">Run</button><p>Text of the screen.</p></div></template><doc-pin ref="run" title="Run">Starts the job.</doc-pin></doc-mock>`;
const CARDS = ['#parts', '#calls', '#life', '#chain', '#drawn', '#bare', '#long', '#term', '#screen'];
const PAGE = pageOf('View', `
<p id="first">Before the drawings.</p>${FLOW}<p>Between.</p>${SEQ}${MACHINE}${CHAIN}${DRAWN}${BARE}${LONG}${TERMINAL}${SCREEN}<h2 id="there">There</h2>${'<p>Text after the drawings.</p>'.repeat(30)}`);
const DESK = [1440, 900], PHONE = [390, 844];

describe('the view of a drawing on the full screen', { skip }, () => {
  let folder, page;
  const run = (code) => page.run(code);
  const until = (code) => untilIn(page, code);
  const size = ([width, height]) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const load = async (window = DESK) => {
    await visit(page, pathToFileURL(join(folder, 'lessons/view.html')).href, window);
    await run("window.one = (s) => document.querySelector(s); window.box = (s) => { const r = (typeof s === 'string' ? one(s) : s).getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }; window.art = () => one('.nw-view-pan > svg'); window.long = () => Math.max(...box(art()).slice(2)); window.face = (card) => one(card + ' .mk-frame') || one(card + ' :is(.fig-frame, .mc-fig) > svg'); window.inView = () => one('.nw-view-pan .mk-frame') || art(); window.longest = (node) => Math.max(...box(node).slice(2)); window.within = (inner, outer) => { const [x, y, w, h] = box(inner), [X, Y, W, H] = box(outer); return x >= X - 1 && y >= Y - 1 && x + w <= X + W + 1 && y + h <= Y + H + 1; }"); await page.passes(200);
  };
  const mouse = (type, [x, y], more = {}) => page.send('Input.dispatchMouseEvent', { type, x, y, ...(type !== 'mouseMoved' && type !== 'mouseWheel' && { button: 'left', clickCount: 1 }), ...more });
  const middle = async (selector) => { const [x, y, w, h] = await run(`(() => { one(${JSON.stringify(selector)}).scrollIntoView({ block: 'center' }); return box(${JSON.stringify(selector)}); })()`); return [x + w / 2, y + h / 2]; };
  const clickAt = async (point) => { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await mouse(type, point); };
  const click = async (selector) => { assert.ok(await until(`!!one(${JSON.stringify(selector)})`), selector); await clickAt(await middle(selector)); };
  const key = async (name, code) => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: name, windowsVirtualKeyCode: code }); };
  const view = async (card) => { await click(`${card} .nw-view-open`); assert.ok(await until("one('dialog.nw-view')?.open")); await page.passes(120); };
  const settled = () => page.passes(280);
  const shown = "one('dialog.nw-view')?.open === true";
  const percent = async () => parseInt(await run("one('.nw-view-pct').textContent"), 10);
  const noErrors = async () => assert.deepEqual(await errorsOf(page), []);
  const closed = async () => { assert.ok(await until("!one('dialog.nw-view')")); await page.passes(0); };

  before(async () => {
    folder = workspace('viewer-');
    writeFileSync(join(folder, 'lessons/view.html'), PAGE);
    page = await open(pathToFileURL(join(folder, 'lessons/view.html')).href, folder, 'document.documentElement.dataset.nwReady', DESK.join(','));
    await watchErrors(page);
  });
  after(async () => { await page?.close(); discard(folder); });

  test('each kind of drawing has an Expand button that names the drawing, last in the title band', async () => {
    await load();
    const buttons = await run(`${JSON.stringify(CARDS)}.map((card) => { const b = one(card + ' .nw-view-open'); const r = b.getBoundingClientRect(); return [b.getAttribute('aria-label'), b.textContent, b.parentElement.lastElementChild === b, r.width >= 24 && r.height >= 24]; })`);
    assert.deepEqual(buttons, [
      ['Expand: Docker: what you build and where it is kept', 'Expand', true, true],
      ['Expand: docker pull: the calls in order', 'Expand', true, true],
      ['Expand: One container: its life in time', 'Expand', true, true],
      ['Expand: Figure', 'Expand', true, true],
      ['Expand: Memory of a container', 'Expand', true, true],
      ['Expand: Figure', 'Expand', true, true],
      ['Expand: A long line', 'Expand', true, true],
      ['Expand: addresses of the Pod', 'Expand', true, true],
      ['Expand: The window of the tool', 'Expand', true, true],
    ]);
    assert.equal(await run("document.querySelectorAll('.nw-view-open').length"), CARDS.length);
    assert.equal(await run("document.querySelectorAll('.fig-zoom').length"), 0);
  });

  test('a drawing with no title band has the Expand button in its top right corner', async () => {
    await load();
    const [card, button] = await run("[box('#bare'), box('#bare .nw-view-open')]");
    assert.ok(button[1] - card[1] < 16 && card[0] + card[2] - button[0] - button[2] < 16, JSON.stringify([card, button]));
    assert.equal(await run("one('#bare .nw-view-open').parentElement.id"), 'bare');
  });

  test('the view holds the same node of the drawing, larger than on the page, in a modal dialog with the title of the drawing', async () => {
    await load();
    const before = await run("(() => { window.kept = one('#parts svg.flow'); return [box(kept)[2], box('#parts')[3]]; })()");
    await view('#parts');
    const [same, width, name, modal, cardHeight, window] = await run("[art() === kept, box(art())[2], document.getElementById(one('dialog.nw-view').getAttribute('aria-labelledby')).textContent, one('dialog.nw-view').matches(':modal'), box('#parts')[3], [innerWidth, innerHeight]]");
    assert.ok(same); assert.ok(width > before[0] * 1.3, `${width} against ${before[0]}`); assert.equal(name, 'Docker: what you build and where it is kept'); assert.ok(modal);
    assert.ok(Math.abs(cardHeight - before[1]) < 1, `the card keeps its height: ${cardHeight} against ${before[1]}`);
    const [x, y, w, h] = await run("box('dialog.nw-view')"); assert.deepEqual([x, y, w, h], [0, 0, ...window]);
    const [stage, drawing] = await run("[box('.nw-view-stage'), box(art())]");
    assert.ok(drawing[0] >= stage[0] && drawing[1] >= stage[1] && drawing[0] + drawing[2] <= stage[0] + stage[2] + 1 && drawing[1] + drawing[3] <= stage[1] + stage[3] + 1, JSON.stringify([stage, drawing]));
    assert.match(await run("one('.nw-view-cap').textContent"), /Tap a box to go to the concept\./);
    await noErrors();
  });

  test('zoom in, zoom out below fit, 1:1 and fit keep the scale between a quarter of the smaller bound and eight times fit', async () => {
    await load(); await view('#parts');
    const fit = await run('long()'), shownAtFit = await percent();
    assert.equal(await run("one('[data-view=out]').getAttribute('aria-disabled')"), 'false');
    assert.equal(await run("one('[data-view=fit]').getAttribute('aria-disabled')"), 'true');
    assert.equal(await run("one('[data-view=real]').hidden"), false);
    await click('[data-view=out]'); await settled();
    const smaller = await run('long()'); assert.ok(Math.abs(smaller / fit - 1 / 1.4) < 0.01, String(smaller / fit)); assert.ok(await percent() < shownAtFit);
    assert.equal(await run("one('[data-view=fit]').getAttribute('aria-disabled')"), 'false');
    for (let i = 0; i < 12; i++) await click('[data-view=out]');
    await settled(); assert.equal(await percent(), 25); assert.equal(await run("one('[data-view=out]').getAttribute('aria-disabled')"), 'true');
    await click('[data-view=real]'); await settled(); assert.equal(await percent(), 100); assert.equal(await run("one('[data-view=real]').getAttribute('aria-disabled')"), 'true');
    await click('[data-view=fit]'); await settled(); assert.ok(Math.abs(await run('long()') - fit) < 0.5); assert.equal(await percent(), shownAtFit);
    await click('[data-view=in]'); await settled();
    const once = await run('long()'); assert.ok(Math.abs(once / fit - 1.4) < 0.01, String(once / fit)); assert.ok(await percent() > shownAtFit);
    for (let i = 0; i < 12; i++) await click('[data-view=in]');
    await settled(); assert.ok(Math.abs(await run('long()') / fit - 8) < 0.01); assert.equal(await run("one('[data-view=in]').getAttribute('aria-disabled')"), 'true');
    await click('[data-view=out]'); await settled(); assert.ok(await run('long()') < fit * 8);
    await click('[data-view=fit]'); await settled(); assert.ok(Math.abs(await run('long()') - fit) < 0.5); assert.equal(await percent(), shownAtFit);
    assert.ok(await until(`one('.nw-view-tools [role=status]').textContent === 'Scale ${shownAtFit}%'`));
  });

  test('smaller-than-stage mockups shrink below fit, keep the stage free of overlays, pan freely with arrows and toolbar D-pad, and keep working after a click on the stage', async () => {
    await load(); await view('#term');
    const shownAtFit = await percent(); assert.ok(shownAtFit > 100, String(shownAtFit));
    assert.equal(await run("one('.nw-view-hud')"), null);
    assert.deepEqual(await run("[one('.nw-view-pop').hidden, one('.nw-view-stage').contains(one('.nw-view-pop'))]"), [true, false]);
    assert.equal(await run("one('[data-view=out]').getAttribute('aria-disabled')"), 'false');
    assert.equal(await run("one('[data-view=real]').hidden"), false);
    const empty = await run("(() => { const s = box('.nw-view-stage'); return [s[0] + 40, s[1] + 40]; })()");
    await clickAt(empty); await page.passes(80);
    assert.equal(await run("one('dialog.nw-view').contains(document.activeElement)"), true);
    await page.keys('-'); await settled(); assert.ok(await percent() < shownAtFit);
    await page.keys('1'); await settled(); assert.equal(await percent(), 100);
    const before = await run('box(inView())');
    await key('ArrowRight', 39); await settled();
    const afterRight = await run('box(inView())');
    assert.equal(Math.round(before[0] - afterRight[0]), 64);
    await key('ArrowDown', 40); await settled();
    const afterDown = await run('box(inView())');
    assert.equal(Math.round(afterRight[1] - afterDown[1]), 64);
    await click('[data-view=pan]'); await page.passes(80);
    assert.deepEqual(await run("[one('.nw-view-pop').hidden, one('[data-view=pan]').getAttribute('aria-expanded'), one('[data-pad=center]').getAttribute('aria-disabled')]"), [false, 'true', 'false']);
    await click('[data-pad=left]'); await settled();
    assert.equal(Math.round(await run('box(inView())[0]') - afterDown[0]), 64);
    assert.equal(await run("one('.nw-view-pop').hidden"), false);
    await click('[data-pad=up]'); await settled();
    assert.equal(Math.round(await run('box(inView())[1]') - afterDown[1]), 64);
    await run("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', shiftKey: true, bubbles: true, cancelable: true }))");
    await settled();
    const stage = await run("box('.nw-view-stage')"), moved = await run('box(inView())');
    assert.ok(moved[0] >= stage[0] + 19 && moved[0] + moved[2] <= stage[0] + stage[2] - 19, JSON.stringify([stage, moved]));
    await key('Home', 36); await settled();
    assert.equal(await run("one('[data-pad=center]').getAttribute('aria-disabled')"), 'true');
    await page.keys('<Esc>'); await page.passes(80);
    assert.deepEqual(await run("[one('.nw-view-pop').hidden, one('[data-view=pan]').getAttribute('aria-expanded'), one('dialog.nw-view')?.open, document.activeElement === one('[data-view=pan]')]"), [true, 'false', true, true]);
    await run("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ы', code: 'Minus', bubbles: true, cancelable: true }))");
    await settled(); assert.ok(await percent() < 100);
    await run("document.dispatchEvent(new KeyboardEvent('keydown', { key: '=', ctrlKey: true, code: 'Equal', bubbles: true, cancelable: true }))");
    await settled(); assert.equal(await percent(), 100);
    await page.keys('0'); await settled(); assert.equal(await percent(), shownAtFit);
  });

  test('the scale menu picks exact presets and Escape closes only the menu before the view', async () => {
    await load(); await view('#term');
    const shownAtFit = await percent();
    await click('.nw-view-pct'); await page.passes(80);
    assert.deepEqual(await run("[one('.nw-view-menu').hidden, one('.nw-view-pct').getAttribute('aria-expanded')]"), [false, 'true']);
    await page.keys('<Esc>'); await page.passes(80);
    assert.deepEqual(await run("[one('.nw-view-menu').hidden, one('.nw-view-pct').getAttribute('aria-expanded'), one('dialog.nw-view')?.open, document.activeElement === one('.nw-view-pct')]"), [true, 'false', true, true]);
    await click('.nw-view-pct'); await page.passes(80);
    await run("[...document.querySelectorAll('.nw-view-item')].find((b) => b.textContent.startsWith('50%')).click()");
    await settled();
    assert.deepEqual(await run("[one('.nw-view-menu').hidden, parseInt(one('.nw-view-pct').textContent, 10)]"), [true, 50]);
    await click('.nw-view-pct'); await page.passes(80);
    await run("[...document.querySelectorAll('.nw-view-item')].at(-1).click()");
    await settled();
    assert.equal(await percent(), shownAtFit);
  });

  test('the Save menu exports standalone SVG, 2x PNG and JPEG and copies PNG for SVG drawings, and exports PNG and JPEG without SVG for mockups', async () => {
    await load();
    await run(`(() => {
      window.__saved = [];
      const origCreate = URL.createObjectURL.bind(URL);
      URL.createObjectURL = (blob) => { window.__saved.push({ blob }); return origCreate(blob); };
      const origClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        if (this.hasAttribute('download')) {
          const last = window.__saved.at(-1);
          if (last) last.name = this.download;
          return;
        }
        return origClick.call(this);
      };
      window.__copied = [];
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { write: async (items) => { for (const item of items) window.__copied.push(await item.getType('image/png')); } },
      });
    })()`);
    await view('#calls');
    await click('[data-view=save]'); await page.passes(80);
    const svgItems = await run("[...document.querySelectorAll('.nw-view-menu-end [role=menuitem]')].map((b) => b.firstElementChild.textContent)");
    assert.deepEqual(svgItems, ['Copy image', 'Download SVG', 'Download PNG', 'Download JPEG']);
    await page.keys('<Esc>'); await page.passes(80);
    assert.deepEqual(await run("[one('.nw-view-menu-end').hidden, one('dialog.nw-view')?.open, document.activeElement === one('[data-view=save]')]"), [true, true, true]);
    const pickSave = async (label) => {
      await click('[data-view=save]'); await page.passes(60);
      await run(`[...document.querySelectorAll('.nw-view-menu-end [role=menuitem]')].find((b) => b.firstElementChild.textContent === ${JSON.stringify(label)}).click()`);
    };
    await pickSave('Download SVG');
    assert.ok(await until('window.__saved.length === 1'));
    const svgInfo = await run(`(async () => { const s = window.__saved[0]; const txt = await s.blob.text(); return [s.name, s.blob.type, txt.includes('xmlns="http://www.w3.org/2000/svg"'), txt.includes('id="nw-arr"'), !txt.includes('var(--'), txt.includes('<rect')]; })()`);
    assert.deepEqual(svgInfo, ['docker-pull-the-calls-in-order.svg', 'image/svg+xml;charset=utf-8', true, true, true, true]);
    await pickSave('Download PNG');
    assert.ok(await until('window.__saved.length === 2'));
    const pngInfo = await run(`(async () => { const s = window.__saved[1]; const buf = new Uint8Array(await s.blob.arrayBuffer()); return [s.name, s.blob.type, buf.length > 500, [...buf.slice(0, 4)]]; })()`);
    assert.deepEqual(pngInfo, ['docker-pull-the-calls-in-order.png', 'image/png', true, [137, 80, 78, 71]]);
    await pickSave('Download JPEG');
    assert.ok(await until('window.__saved.length === 3'));
    const jpgInfo = await run(`(async () => { const s = window.__saved[2]; const buf = new Uint8Array(await s.blob.arrayBuffer()); return [s.name, s.blob.type, buf.length > 500, [...buf.slice(0, 3)]]; })()`);
    assert.deepEqual(jpgInfo, ['docker-pull-the-calls-in-order.jpg', 'image/jpeg', true, [255, 216, 255]]);
    await pickSave('Copy image');
    assert.ok(await until('window.__copied.length === 1'));
    const copyInfo = await run(`(async () => { const b = window.__copied[0]; const buf = new Uint8Array(await b.arrayBuffer()); return [b.type, buf.length > 500, [...buf.slice(0, 4)], one('.nw-view-note').hidden, one('.nw-view-note').textContent]; })()`);
    assert.deepEqual(copyInfo, ['image/png', true, [137, 80, 78, 71], false, 'Image copied']);
    await page.keys('<Esc>'); await closed();
    await view('#term');
    await click('[data-view=save]'); await page.passes(80);
    const mockItems = await run("[...document.querySelectorAll('.nw-view-menu-end [role=menuitem]')].map((b) => b.firstElementChild.textContent)");
    assert.deepEqual(mockItems, ['Copy image', 'Download PNG', 'Download JPEG']);
    await run("[...document.querySelectorAll('.nw-view-menu-end [role=menuitem]')].find((b) => b.firstElementChild.textContent === 'Download PNG').click()");
    assert.ok(await until('window.__saved.length === 4'));
    const mockPng = await run(`(async () => { const s = window.__saved[3]; const buf = new Uint8Array(await s.blob.arrayBuffer()); return [s.name, s.blob.type, buf.length > 500, [...buf.slice(0, 4)]]; })()`);
    assert.deepEqual(mockPng, ['addresses-of-the-pod.png', 'image/png', true, [137, 80, 78, 71]]);
    await noErrors();
  });

  test('the plus, minus and zero keys zoom, the arrows pan, and the drawing cannot leave the stage', async () => {
    await load(); await view('#parts');
    const fit = await run('long()');
    await page.keys('++'); await settled(); assert.ok(Math.abs(await run('long()') / fit - 1.96) < 0.02);
    await page.keys('-'); await settled(); assert.ok(Math.abs(await run('long()') / fit - 1.4) < 0.02);
    await page.keys('+++'); await settled();
    const start = await run('box(art())[0]');
    await key('ArrowRight', 39); await settled(); assert.equal(Math.round(start - await run('box(art())[0]')), 64);
    for (let i = 0; i < 60; i++) await key('ArrowRight', 39);
    await settled();
    const [stage, drawing] = await run("[box('.nw-view-stage'), box(art())]");
    assert.ok(Math.abs(drawing[0] + drawing[2] - (stage[0] + stage[2] - 20)) < 1, JSON.stringify([stage, drawing]));
    await page.keys('0'); await settled(); assert.ok(Math.abs(await run('long()') - fit) < 0.5);
  });

  test('Escape closes the view: the node is back in its frame, the focus is on the Expand button and the page did not scroll', async () => {
    await load(); await run("window.kept = one('#drawn svg'); window.home = kept.parentElement"); await view('#drawn');
    const scrolled = await run('scrollY'); assert.ok(scrolled > 0);
    await page.keys('<Esc>'); assert.ok(await until("!one('dialog.nw-view')"));
    assert.deepEqual(await run("[kept.parentElement === home, home.matches('#drawn > .fig-frame'), home.children.length, document.activeElement === one('#drawn .nw-view-open'), scrollY, document.querySelectorAll('.nw-view-hold').length]"), [true, true, 1, true, scrolled, 0]);
    await noErrors();
  });

  test('the Close button closes the view, and a second view opens after it', async () => {
    await load(); await view('#calls'); await click('.nw-view-close'); assert.ok(await until("!one('dialog.nw-view')"));
    assert.ok(await run("!!one('#calls > .fig-frame > svg.seq')"));
    await view('#bare'); assert.equal(await run("one('.nw-view-title').textContent"), 'Figure'); assert.equal(await run("one('.nw-view-foot')"), null);
  });

  test('a state of a machine changes inside the view, and the line of the state shows it there', async () => {
    await load(); await view('#life');
    assert.match(await run("one('.nw-view-foot .mc-now').textContent"), /created/);
    await click('.nw-view-pan [data-state=running]'); await page.passes(150);
    assert.equal(await run("one('.nw-view-pan .st.cur').dataset.state"), 'running'); assert.match(await run("one('.nw-view-foot .mc-now').textContent"), /The process runs\./); assert.ok(await run(shown));
    await page.keys('<Esc>'); assert.ok(await until("!one('dialog.nw-view')"));
    assert.deepEqual(await run("[one('#life > .mc-fig > svg .st.cur').dataset.state, !!one('#life > .mc-now'), document.querySelectorAll('#life svg.machine').length]"), ['running', true, 1]);
    await noErrors();
  });

  test('Tab reaches a state inside the view and Enter moves the machine there', async () => {
    await load(); await view('#life');
    assert.equal(await run("one('.nw-view-pan [data-state=running]').getAttribute('tabindex')"), '0');
    await run("one('.nw-view-pan [data-state=running]').focus()"); await page.keys('<CR>'); await page.passes(150);
    assert.equal(await run("one('.nw-view-pan .st.cur').dataset.state"), 'running');
    await page.keys('<Esc>'); assert.ok(await until("!one('dialog.nw-view')"));
    assert.equal(await run("one('#life [data-state=running]').getAttribute('tabindex')"), '-1');
  });

  test('a state that gets the focus outside the stage comes into sight', async () => {
    await load(); await view('#life'); await page.keys('+++'); await settled();
    await run("one('.nw-view-pan [data-state=removed]').focus()"); await page.passes(100);
    const [stage, node] = await run("[box('.nw-view-stage'), box('.nw-view-pan [data-state=removed]')]");
    assert.ok(node[0] >= stage[0] && node[1] + node[3] <= stage[1] + stage[3] && node[1] >= stage[1], JSON.stringify([stage, node]));
  });

  test('a link inside the drawing closes the view first and then goes to its place', async () => {
    await load(); await view('#drawn'); await click('.nw-view-pan #link text');
    assert.ok(await until("!one('dialog.nw-view') && location.hash === '#there'"));
    assert.ok(await run("one('#drawn > .fig-frame > svg') !== null && Math.abs(box('#there')[1]) < innerHeight"));
    await load(); await run("history.replaceState(null, '', location.pathname)"); await view('#parts'); await click('.nw-view-pan [data-node=img] rect');
    assert.ok(await until("!one('dialog.nw-view') && location.hash === '#there'"));
    await noErrors();
  });

  test('a drag pans the zoomed drawing and does not press the node under the pointer', async () => {
    await load(); await view('#life'); await page.keys('++'); await settled();
    const from = await run("(() => { const s = box('.nw-view-stage'), n = box('.nw-view-pan [data-state=running] rect'); return [Math.min(n[0] + n[2] / 2, s[0] + s[2] - 120), Math.max(n[1] + n[3] / 2, s[1] + 120)]; })()"), start = await run('box(art())');
    assert.equal(await run(`document.elementFromPoint(${from[0]}, ${from[1]}).closest('[data-state]')?.dataset.state`), 'running');
    await mouse('mouseMoved', from); await mouse('mousePressed', from);
    for (const step of [20, 40, 60]) await mouse('mouseMoved', [from[0] - step, from[1] - step / 2], { buttons: 1 });
    await mouse('mouseReleased', [from[0] - 60, from[1] - 30]); await page.passes(120);
    const end = await run('box(art())');
    assert.ok(Math.abs(start[0] - end[0] - 60) < 8 && Math.abs(start[1] - end[1] - 30) < 8, JSON.stringify([start, end]));
    assert.equal(await run("one('.nw-view-pan .st.cur').dataset.state"), 'created');
  });

  test('the wheel with Ctrl zooms at the pointer, the plain wheel pans, and two clicks toggle fit and twice fit', async () => {
    await load(); await view('#parts');
    const fit = await run('long()'), at = await middle('.nw-view-pan [data-node=ctr]');
    const under = () => run(`(() => { const r = one('.nw-view-pan [data-node=ctr]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    await mouse('mouseMoved', at); await mouse('mouseWheel', at, { deltaX: 0, deltaY: -20, modifiers: 2 }); await page.passes(120);
    assert.ok(await run('long()') > fit * 1.2); const kept = await under(); assert.ok(Math.abs(kept[0] - at[0]) < 2, JSON.stringify([at, kept]));
    for (let i = 0; i < 4; i++) await mouse('mouseWheel', at, { deltaX: 0, deltaY: -24, modifiers: 2 });
    await page.passes(120); const top = await run('box(art())[1]');
    await mouse('mouseWheel', at, { deltaX: 0, deltaY: 30 }); await page.passes(120); assert.equal(Math.round(top - await run('box(art())[1]')), 30);
    await page.keys('0'); await settled();
    const empty = await run("(() => { const s = box('.nw-view-stage'); return [s[0] + 30, s[1] + s[3] - 30]; })()");
    await clickAt(empty); await clickAt(empty); await settled(); assert.ok(Math.abs(await run('long()') / fit - 2) < 0.01);
    await clickAt(empty); await clickAt(empty); await settled(); assert.ok(Math.abs(await run('long()') - fit) < 0.5);
    assert.equal(await run('scrollY'), await run("(() => { one('dialog.nw-view').close(); return scrollY; })()"));
  });

  test('two fingers pinch the drawing larger around their centre, and one finger pans it', async () => {
    await load(PHONE); await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
    try {
      await run("one('#parts .nw-view-open').click()"); assert.ok(await until(shown)); await page.passes(150);
      const fit = await run('long()'), [x, y, w, h] = await run("box('.nw-view-stage')"), centre = [Math.round(x + w / 2), Math.round(y + h / 2)];
      const fingers = (gap) => [{ x: centre[0] - gap, y: centre[1], id: 1 }, { x: centre[0] + gap, y: centre[1], id: 2 }];
      await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(30) });
      for (const gap of [45, 60, 75, 90]) await page.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(gap) });
      await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.passes(150);
      const pinched = await run('long()'); assert.ok(Math.abs(pinched / fit - 3) < 0.25, String(pinched / fit));
      const left = await run('box(art())[0]');
      await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: centre[0], y: centre[1], id: 1 }] });
      for (const step of [20, 40, 60]) await page.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: centre[0] - step, y: centre[1], id: 1 }] });
      await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.passes(150);
      assert.ok(Math.abs(left - await run('box(art())[0]') - 60) < 10); assert.equal(await run("getComputedStyle(one('.nw-view-stage')).touchAction"), 'none');
      await noErrors();
    } finally { await page.send('Emulation.setTouchEmulationEnabled', { enabled: false }); }
  });

  test('on a phone a wide drawing opens turned on its side with one hint, Rotate turns it back to fit, and a turn of the phone starts the view again', async () => {
    await load(PHONE); await run("localStorage.removeItem('nw:view-turned')"); await view('#parts');
    assert.deepEqual(await run("[one('[data-view=turn]').hidden, one('[data-view=turn]').getAttribute('aria-pressed'), one('.nw-view-hint').hidden, one('.nw-view-hint').textContent, one('.nw-view-cap').hidden]"), [false, 'true', false, 'The drawing is turned on its side. Rotate turns it back.', true]);
    const turned = await run('long()'); assert.ok(await run('box(art())[3] > box(art())[2]'));
    await click('[data-view=turn]'); await settled();
    const back = await run("[long(), box(art())[2] > box(art())[3], one('[data-view=turn]').getAttribute('aria-pressed'), one('.nw-view-hint').hidden, one('[data-view=fit]').getAttribute('aria-disabled'), within(art(), one('.nw-view-stage'))]");
    assert.ok(turned >= back[0] * 1.3, `${turned} against ${back[0]}`); assert.deepEqual(back.slice(1), [true, 'false', true, 'true', true]);
    await size([PHONE[1], PHONE[0]]); await settled();
    assert.deepEqual(await run("[one('[data-view=turn]').getAttribute('aria-pressed'), box(art())[2] > box(art())[3], one('.nw-view-cap').hidden]"), ['false', true, true]);
    await size(PHONE); assert.ok(await until("one('[data-view=turn]').getAttribute('aria-pressed') === 'true'"));
    await page.keys('<Esc>'); await closed(); await view('#parts'); assert.equal(await run("one('.nw-view-hint').hidden"), true);
  });

  test('on a phone no drawing and no mock opens smaller in the view than it was on the page, the scale line says the true scale, and Fit still goes to fit', async () => {
    await load(PHONE);
    for (const card of CARDS) {
      const onPage = await run(`(() => { face(${JSON.stringify(card)}).scrollIntoView({ block: 'center' }); return longest(face(${JSON.stringify(card)})); })()`);
      await view(card); await settled();
      const opened = await run('longest(inView())');
      assert.ok(opened >= onPage - 0.5, `${card}: ${opened} in the view against ${onPage} on the page`);
      await page.keys('<Esc>'); await closed();
    }
    await view('#long'); await settled();
    const [long, drawn, room, startInSight, fitIsOff] = await run("[longest(art()), art().viewBox.baseVal.width, longest(one('.nw-view-stage')), within(one('.nw-view-pan #start'), one('.nw-view-stage')), one('[data-view=fit]').getAttribute('aria-disabled')]");
    assert.ok(long > room, `${long} in a stage of ${room}`); assert.ok(Math.abs(await percent() - long / drawn * 100) <= 1); assert.ok(startInSight); assert.equal(fitIsOff, 'false');
    await click('[data-view=fit]'); await settled();
    assert.ok(await run("within(art(), one('.nw-view-stage'))")); assert.ok(Math.abs(await percent() - await run('longest(art())') / drawn * 100) <= 1);
    assert.equal(await run("one('[data-view=fit]').getAttribute('aria-disabled')"), 'true');
  });

  test('a mock opens in the same view: the same node with its pins under the title of the mock, a note of a pin over the view, and no old zoom button', async () => {
    await load(); await run("window.kept = one('#screen .mk-port')"); await view('#screen');
    assert.deepEqual(await run("[one('.nw-view-pan > .mk-port') === kept, one('.nw-view-title').textContent, one('.nw-view-pan .nw-pin-dot') !== null, one('dialog.nw-view').matches(':modal')]"), [true, 'The window of the tool', true, true]);
    assert.match(await run("one('.nw-view-cap').textContent"), /What the tool shows\..*Run/s);
    assert.ok(await run("within(one('.nw-view-pan .mk-frame'), one('.nw-view-stage'))"));
    await click('.nw-view-pan .nw-pin-dot'); assert.ok(await until("!!one('dialog.nw-view .nw-pop.note')"));
    assert.ok(await run("within(one('.nw-pop.note'), one('dialog.nw-view'))")); assert.match(await run("one('.nw-pop.note').textContent"), /Starts the job\./);
    await page.keys('<Esc>'); await closed();
    assert.deepEqual(await run("[kept.parentElement === one('#screen > .mk-stage'), one('.nw-pop'), document.activeElement === one('#screen .nw-view-open'), document.querySelectorAll('.nw-view-hold').length]"), [true, null, true, 0]);
    await view('#term'); assert.deepEqual(await run("[one('.nw-view-title').textContent, one('.nw-view-foot')]"), ['addresses of the Pod', null]);
    await noErrors();
  });

  test('while the view is open the keys are its own: no key marks or picks a block of the page, and a key that comes after the view closed raises no error', async () => {
    await load(); await view('#parts');
    await page.keys('<Down>2<Del>'); await page.passes(150);
    await run("one('#first').dispatchEvent(new KeyboardEvent('keydown', { key: ' ', shiftKey: true, bubbles: true, cancelable: true }))");
    await run("one('#first').dispatchEvent(new KeyboardEvent('keydown', { key: '2', bubbles: true, cancelable: true }))"); await page.passes(150);
    assert.deepEqual(await run("[document.documentElement.classList.contains('nw-choosing'), document.querySelectorAll('.nw-tag.on').length, one('.nw-pop'), one('dialog.nw-view').contains(document.activeElement)]"), [false, 0, null, true]);
    assert.ok(await run(shown));
    await run("addEventListener('keydown', () => dispatchEvent(new Event('beforeprint')), { capture: true, once: true })");
    await page.keys('+'); await closed(); await noErrors();
  });

  test('while the reader chooses a group, each Expand button is disabled, says why and opens nothing, and after the choice it opens again', async () => {
    await load();
    await run("one('#first').dispatchEvent(new KeyboardEvent('keydown', { key: ' ', shiftKey: true, bubbles: true, cancelable: true }))");
    assert.ok(await until("document.documentElement.classList.contains('nw-choosing')"));
    const said = await run("[...document.querySelectorAll('.nw-view-open')].map((b) => [b.getAttribute('aria-disabled'), document.getElementById(b.getAttribute('aria-describedby'))?.textContent, getComputedStyle(b).cursor])");
    assert.equal(said.length, CARDS.length); assert.deepEqual(said.filter(([off, why, cursor]) => off !== 'true' || why !== 'Finish choosing the group first.' || cursor !== 'default'), []);
    await click('#life .nw-view-open'); await page.passes(150); assert.equal(await run("one('dialog.nw-view')"), null);
    await run("one('#life .nw-view-open').focus()"); await page.keys('<CR>'); await page.passes(150);
    assert.deepEqual(await run("[one('dialog.nw-view'), document.documentElement.classList.contains('nw-choosing')]"), [null, true]);
    await page.keys('<Esc>'); assert.ok(await until("!document.documentElement.classList.contains('nw-choosing')"));
    assert.equal(await run("[...document.querySelectorAll('.nw-view-open')].filter((b) => b.hasAttribute('aria-disabled') || b.hasAttribute('aria-describedby')).length"), 0);
    await view('#life'); await noErrors();
  });

  test('with the caption folded, a tap on a state shows the line of the state over the stage, and the next press on the stage takes it away', async () => {
    await load(); await view('#life'); await click('.nw-view-fold'); await settled();
    assert.deepEqual(await run("[one('.nw-view-state').hidden, one('.nw-view-foot .mc-now')]"), [true, null]);
    await click('.nw-view-pan [data-state=running]'); await page.passes(150);
    assert.deepEqual(await run("[one('.nw-view-state').hidden, within(one('.nw-view-state'), one('.nw-view-stage')), one('.nw-view-state').getAttribute('role')]"), [false, true, 'status']);
    assert.match(await run("one('.nw-view-state').textContent"), /running.*The process runs\./s);
    const empty = await run("(() => { const s = box('.nw-view-stage'); return [s[0] + 30, s[1] + 30]; })()");
    await clickAt(empty); await page.passes(100); assert.equal(await run("one('.nw-view-state').hidden"), true);
    await click('.nw-view-pan [data-state=exited]'); await page.passes(150); assert.match(await run("one('.nw-view-state:not([hidden])').textContent"), /The process ended\./);
    await click('.nw-view-fold'); await settled();
    assert.deepEqual(await run("[one('.nw-view-state').hidden, one('.nw-view-foot .mc-now') !== null]"), [true, true]);
    await page.keys('<Esc>'); await closed(); assert.ok(await run("!!one('#life > .mc-now')"));
    await load(PHONE); await view('#life'); assert.deepEqual(await run("[one('[data-view=turn]').getAttribute('aria-pressed'), one('.nw-view-cap').hidden]"), ['true', true]);
    await click('.nw-view-pan [data-state=running]'); await page.passes(150);
    assert.deepEqual(await run("[one('.nw-view-state').hidden, within(one('.nw-view-state'), one('.nw-view-stage')), getComputedStyle(one('.nw-view-state')).writingMode]"), [false, true, 'vertical-rl']);
    assert.match(await run("one('.nw-view-state').textContent"), /The process runs\./);
    await noErrors();
  });

  test('the Caption button folds the caption away and the next view remembers it', async () => {
    await load(); await view('#drawn');
    const stage = await run("box('.nw-view-stage')[3]");
    assert.deepEqual(await run("[one('.nw-view-cap').hidden, one('.nw-view-fold').getAttribute('aria-expanded'), one('.nw-view-cap b').textContent]"), [false, 'true', 'right']);
    await click('.nw-view-fold'); await settled();
    assert.deepEqual(await run("[one('.nw-view-cap').hidden, one('.nw-view-fold').getAttribute('aria-expanded')]"), [true, 'false']); assert.ok(await run("box('.nw-view-stage')[3]") >= stage);
    await page.keys('<Esc>'); await closed(); await view('#parts'); assert.equal(await run("one('.nw-view-cap').hidden"), true);
    await click('.nw-view-fold'); assert.equal(await run("one('.nw-view-cap').hidden"), false);
  });

  test('a wide window offers no rotation, and a tall drawing on a phone offers none', async () => {
    await load(); await view('#parts'); assert.equal(await run("one('[data-view=turn]').hidden"), true); await page.keys('<Esc>');
    await load(PHONE); await view('#bare'); assert.equal(await run("one('[data-view=turn]').hidden"), true);
  });

  test('nothing scrolls sideways on a phone, with the view closed and open, and each control of the view takes a finger', async () => {
    await load(PHONE); assert.ok(await run('document.documentElement.scrollWidth <= innerWidth'), String(await run('document.documentElement.scrollWidth')));
    const bands = await run("['#parts', '#life', '#drawn'].map((card) => { const band = box(card + ' > .mk-label'), b = box(card + ' .nw-view-open'); return b[0] + b[2] <= band[0] + band[2] && b[1] - band[1] < 16 && one(card + ' .nw-view-open span:last-child').getClientRects().length === 0; })");
    assert.deepEqual(bands, [true, true, true]);
    await view('#parts');
    assert.ok(await run('document.documentElement.scrollWidth <= innerWidth'));
    const controls = await run("[...document.querySelectorAll('.nw-view-btn')].filter((b) => !b.hidden).map((b) => { const r = b.getBoundingClientRect(); return [b.getAttribute('aria-label'), r.left >= 0 && r.right <= innerWidth, r.width >= 44 && r.height >= 44]; })");
    assert.ok(controls.length >= 6); assert.deepEqual(controls.filter(([, inside, large]) => !inside || !large), []);
    assert.deepEqual(await run("box('dialog.nw-view')"), [0, 0, ...PHONE]);
  });

  test('the feedback stays on the page: no plus over the view, no mark from a key, and a mark of a node returns to its place', async () => {
    await load(); await click('#parts [data-node=ctr] rect'); assert.ok(await until("!!one('.nw-plus.show')"));
    await click('.nw-plus.show'); assert.ok(await until("!!one('.nw-pop.feedback')")); await click('.nw-pop.feedback .nw-sign'); await click('.nw-pop.feedback .nw-btn.primary');
    assert.ok(await until("!one('.nw-pop') && document.querySelectorAll('.nw-tag.on').length === 1"));
    await run("one('#parts').scrollIntoView({ block: 'center' })"); await page.passes(100);
    const place = await run("box('.nw-tag.on').map(Math.round)");
    await view('#parts');
    await mouse('mouseMoved', await middle('.nw-view-pan [data-node=df]')); await page.passes(200); assert.equal(await run("one('.nw-plus.show')"), null);
    await click('.nw-view-pan [data-node=df] path'); await page.keys('2'); await page.passes(150); assert.equal(await run("one('.nw-plus.show')"), null); assert.equal(await run("one('.nw-pop')"), null);
    await page.keys('<Esc>'); assert.ok(await until("!one('dialog.nw-view')")); await page.passes(100);
    assert.deepEqual(await run("[document.querySelectorAll('.nw-tag.on').length, box('.nw-tag.on').map(Math.round)]"), [1, place]);
    await noErrors();
  });

  test('a mark on a part of a mock shows on that part, inside the tree of the mock', async () => {
    await load(); const part = "one('#screen .mk-host').shadowRoot.querySelector('[data-ref=run]')";
    assert.equal(await run(`${part}.classList.contains('nw-on')`), false); await run(`${part}.click()`); assert.ok(await until("!!one('.nw-pop.feedback')")); await click('.nw-pop.feedback .nw-sign');
    assert.ok(await until(`${part}.classList.contains('nw-on')`));
  });

  test('a drawing in the small window over a page has no Expand button', async () => {
    await load(); await run("document.body.append(Object.assign(document.createElement('iframe'), { src: 'view.html?peek#drawn' }))");
    const inside = (code) => inFrame(page, PEEK, code);
    assert.ok(await holds(page, () => inside("document.documentElement.dataset.nwReady === '1'"))); assert.deepEqual(await inside("[document.querySelectorAll('main figure svg').length, document.querySelectorAll('.nw-view-open').length]"), [1, 0]);
  });

  test('a machine that the page draws again for a new width stays one drawing, in the view and after it', async () => {
    await load([900, 844]); await run("window.first = one('#chain svg.machine')"); await view('#chain');
    await size([320, 844]); assert.ok(await until("one('.nw-view-pan > svg') !== first")); await settled();
    assert.deepEqual(await run("[document.querySelectorAll('#chain svg.machine').length, one('#chain > .mc-fig').querySelectorAll('svg').length]"), [1, 0]);
    const [stage, drawing] = await run("[box('.nw-view-stage'), box(art())]");
    assert.ok(drawing[0] >= stage[0] && drawing[0] + drawing[2] <= stage[0] + stage[2] + 1, JSON.stringify([stage, drawing]));
    await page.keys('<Esc>'); assert.ok(await until("!one('dialog.nw-view')"));
    assert.deepEqual(await run("[document.querySelectorAll('#chain svg.machine').length, one('#chain > .mc-fig').children.length]"), [1, 1]);
    await noErrors();
  });

  test('the view moves nothing under reduced motion, offers the real full screen where the browser has it, and leaves a printed page', async () => {
    await load(); await view('#parts'); await click('[data-view=in]');
    assert.notEqual(await run("getComputedStyle(one('.nw-view-pan')).transitionDuration"), '0s');
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    try { assert.equal(await run("getComputedStyle(one('.nw-view-pan')).transitionDuration"), '0s'); } finally { await page.send('Emulation.setEmulatedMedia', { features: [] }); }
    assert.equal(await run("!!one('[data-view=full]')"), await run('document.fullscreenEnabled'));
    assert.equal(await run("getComputedStyle(one('dialog.nw-view')).overscrollBehaviorY"), 'contain');
    await run("dispatchEvent(new Event('beforeprint'))"); assert.equal(await run("one('dialog.nw-view')"), null); assert.ok(await run("!!one('#parts > .fig-frame > svg')"));
    await page.send('Emulation.setEmulatedMedia', { media: 'print' });
    try { assert.equal(await run("getComputedStyle(one('#parts .nw-view-open')).display"), 'none'); } finally { await page.send('Emulation.setEmulatedMedia', { media: '' }); }
  });
});
