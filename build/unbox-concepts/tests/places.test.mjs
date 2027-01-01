import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { open } from './browser.mjs';
import { PEEK, clickOn, inFrame, until as untilIn, visit } from './browser.mjs';
import { skip } from './chrome-starts.mjs';
import { discard, pageOf, skill, workspace } from './workspace.mjs';

const pages = {
  'reference/concepts.html': pageOf('Map', `<figure><p class="mk-label">Cluster: what stands where</p><svg viewBox="0 0 600 300" width="600" height="300"><g id="cluster" data-comment="Cluster"><rect x="5" y="5" width="590" height="290" fill="none" stroke="currentColor"/></g><a href="glossary.html#config" data-comment="Config" data-group="basics"><rect x="20" y="200" width="120" height="50"/><text x="80" y="230">Config</text></a><a id="pod" href="../lessons/pod.html" data-comment="Pod" data-group="basics"><rect x="300" y="60" width="120" height="50"/></a><a href="glossary.html#ccm" data-comment="cloud-controller- manager" data-group="basics"><rect x="440" y="200" width="140" height="50"/><text x="510" y="220">cloud-controller-</text><text x="510" y="236">manager</text></a></svg><figcaption>A frame is a border.</figcaption></figure>`),
  'reference/glossary.html': pageOf('Glossary', `<h2 id="basics" data-group="basics"></h2><table><thead><tr><th>Name</th><th>What it is</th></tr></thead><tbody><tr id="config"><td><b>Config</b> <a href="concepts.html#config">on the map</a></td><td>Settings for a <a href="#pod">Pod</a>.</td></tr><tr id="pod"><td><b>Pod</b></td><td>A group.</td></tr><tr id="ccm"><td><b>cloud-controller-manager</b> <a href="concepts.html#ccm">on the map</a></td><td>Joins the cluster to a cloud.</td></tr></tbody></table>`),
  'lessons/pod.html': pageOf('Pod', `<p><a id="to-map" href="../reference/concepts.html#pod">the map</a>, <a id="to-term" href="../reference/glossary.html#config">Config</a>, <a id="to-heading" href="../reference/glossary.html#basics">basics</a></p>
<figure id="scale"><p class="mk-label">Memory of a container</p><svg viewBox="0 0 400 100" width="400" height="100"><text x="60" y="40">requests: <tspan class="eg">64Mi</tspan></text><text class="eg" x="240" y="40">128Mi</text></svg><figcaption>It grows to the right.</figcaption></figure>
<div id="fold" hidden><figure id="folded"><p class="mk-label">Folded</p><svg viewBox="0 0 400 100" width="400" height="100"><text class="eg" x="40" y="40">9Mi</text></svg></figure></div>
<doc-example id="made" label="Two copies" invented><p>One service.</p></doc-example>
<doc-example id="real" label="Two addresses"><p>See <a href="https://www.kubernetes.io/docs/">the docs</a>.</p></doc-example>
<doc-example id="unknown" label="No source"><p>One service.</p></doc-example>`),
  'assets/course.js': 'window.TOPIC = "Kubernetes"; window.GROUPS = [["basics", "Basics"]]; window.COURSE = [["reference/concepts.html", "Map"], ["reference/glossary.html", "Glossary"], ["lessons/pod.html", "01 · Pod"]];',
};

describe('the two places of a concept and the card of a drawing', { skip }, () => {
  let folder, page;
  const run = (code) => page.run(code);
  const until = (code) => untilIn(page, code);
  const load = (file, size = [1200, 900]) => visit(page, pathToFileURL(folder).href + '/' + file, size);
  const click = (selector) => clickOn(page, selector);
  const peeked = () => until("parseFloat(document.querySelector('.nw-peek')?.style.height) > 0");
  const lookInside = (code) => inFrame(page, PEEK, code);
  const file = async () => (await run('location.href')).split('/').slice(-2).join('/');
  const cardOfTheRow = () => lookInside("[...document.querySelector('.nw-cards tbody tr').cells].map((cell) => (cell.dataset.label ? cell.dataset.label + ': ' : '') + cell.textContent).join(' | ')");

  before(async () => {
    folder = workspace('places-');
    for (const [name, text] of Object.entries(pages)) writeFileSync(join(folder, name), text);
    page = await open(pathToFileURL(join(folder, 'lessons/pod.html')).href, folder, 'document.documentElement.dataset.nwReady', '1200,900');
  });
  after(async () => { await page?.close(); discard(folder); });

  test('a row of the glossary shows its box on the map over the page, and the reader stays on the page', async () => {
    await load('reference/glossary.html'); await click('#config a'); assert.ok(await peeked()); assert.equal(await file(), 'reference/glossary.html'); assert.equal(await run("document.querySelector('.nw-sheet h3').textContent"), 'Config · Map');
    const [spot, box, rest] = await lookInside(`(() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }; return [r('.nw-spot'), r('#config'), document.querySelectorAll('.nw-bar, .nw-toc, .nw-layer').length]; })()`);
    assert.ok(spot[0] < box[0] && spot[1] < box[1] && spot[2] > box[2] && spot[3] > box[3], JSON.stringify([spot, box])); assert.equal(rest, 0);
  });

  test('a box of the map shows its row of the glossary as a card with no link back to the map', async () => {
    await load('reference/concepts.html'); await click('#config'); assert.ok(await peeked()); assert.equal(await file(), 'reference/concepts.html');
    const text = await cardOfTheRow(); assert.match(text, /^Config/); assert.doesNotMatch(text, /on the map/);
  });

  test('a lesson shows both places, Escape closes the window, and the button opens the page at the place', async () => {
    await load('lessons/pod.html'); await click('#to-term'); assert.ok(await peeked()); assert.match(await cardOfTheRow(), /on the map/);
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', windowsVirtualKeyCode: 27 }); assert.ok(await until("!document.querySelector('.nw-peek')"));
    await click('#to-map'); assert.ok(await peeked()); await run("document.querySelector('.nw-sheet footer .nw-btn').click()"); assert.ok(await until("/concepts\\.html#pod$/.test(location.href) && !!document.querySelector('.nw-spot')"));
    await run("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }))"); assert.equal(await run("document.querySelectorAll('.nw-spot').length"), 0);
  });

  test('the title of the window joins a name that the map writes on two lines after a hyphen', async () => {
    await load('reference/concepts.html'); await click('#ccm'); assert.ok(await peeked());
    assert.equal(await run("document.querySelector('.nw-sheet h3').textContent"), 'cloud-controller-manager · Glossary'); assert.equal(await run("document.querySelector('.nw-peek').title"), 'cloud-controller-manager · Glossary');
  });

  test('each link from a row to the map has a name of its own: the concept and the words that the reader sees', async () => {
    await load('reference/glossary.html');
    assert.deepEqual(await run("[...document.querySelectorAll('a.nw-onmap')].map((chip) => [chip.getAttribute('aria-label'), chip.textContent.trim()])"), [['Config on the map', 'on the map'], ['cloud-controller-manager on the map', 'on the map']]);
  });

  test('the link to the map and the window over the page carry Editorial Specimen keycap controls', async () => {
    await load('reference/glossary.html');
    const chip = await run(`(() => {
      const a = document.querySelector('a.nw-onmap');
      const css = getComputedStyle(a);
      const go = a.querySelector('.nw-view-i.go');
      return {
        radius: parseFloat(css.borderTopLeftRadius),
        height: Math.round(a.getBoundingClientRect().height),
        pin: !!a.querySelector('svg.nw-i[aria-hidden="true"]'),
        go: go?.getAttribute('aria-hidden') === 'true' && getComputedStyle(go).maskImage !== 'none',
      };
    })()`);
    assert.ok(chip.radius > 0 && chip.radius <= 8, JSON.stringify(chip));
    assert.ok(chip.height >= 24, JSON.stringify(chip));
    assert.deepEqual([chip.pin, chip.go], [true, true]);
    await click('#config a');
    assert.ok(await peeked());
    const sheet = await run(`(() => {
      const close = document.querySelector('.nw-sheet header .nw-btn');
      const open = document.querySelector('.nw-sheet footer .nw-btn.primary');
      return {
        closeText: close?.textContent.trim(),
        closeIcon: close?.querySelector('.nw-view-i.close')?.getAttribute('aria-hidden'),
        openText: open?.textContent.trim(),
        openIcon: open?.querySelector('.nw-view-i.go')?.getAttribute('aria-hidden'),
        topStyle: getComputedStyle(document.querySelector('.nw-sheet')).borderTopStyle,
      };
    })()`);
    assert.deepEqual(sheet, { closeText: 'Close', closeIcon: 'true', openText: 'Open the page', openIcon: 'true', topStyle: 'double' });
  });

  test('a message that the window over the page did not send, or that is no height, changes nothing', async () => {
    await load('lessons/pod.html'); await click('#to-term'); assert.ok(await peeked());
    const height = await run("document.querySelector('.nw-peek').style.height");
    await run("new Promise((heard) => { addEventListener('message', (e) => { if (e.data === 'the last one') heard(true); }); for (const message of [{ peek: 'close' }, { peek: 'open' }, { peek: 5 }, 'the last one']) window.postMessage(message, '*'); })");
    await lookInside("window.parent.postMessage({ peek: '5' }, '*'); window.parent.postMessage({ peek: [7] }, '*'); window.parent.postMessage({ peek: Infinity }, '*'); true");
    await page.passes(100);
    assert.equal(await run("document.querySelector('.nw-peek').style.height"), height); assert.equal(await file(), 'lessons/pod.html');
    await lookInside("window.parent.postMessage({ peek: 77 }, '*'); true"); assert.ok(await until("document.querySelector('.nw-peek').style.height === '77px'"));
  });

  test('a lesson that is packed into one file has its mark, no small map, and a link to a concept leaves the page with no window over it', async () => {
    const packed = join(folder, 'lessons/pod.packed.html');
    execFileSync('node', [join(skill, 'scripts/page.mjs'), join(folder, 'lessons/pod.html'), '--pack', '--quiet', '-o', packed]);
    assert.match(readFileSync(packed, 'utf8'), /^<!doctype html><html data-htmlplan-packed lang="en">/);
    await load('lessons/pod.packed.html', [1440, 900]);
    await run('new Promise((idle) => requestIdleCallback(() => idle(true), { timeout: 2000 }))');
    assert.equal(await run("document.querySelectorAll('.nw-mini, iframe').length"), 0);
    await run("document.addEventListener('click', (e) => sessionStorage.setItem('the page kept the click', String(e.defaultPrevented || !!document.querySelector('.nw-peek'))))");
    await run('window.stale = true'); await click('#to-term');
    assert.ok(await until("!window.stale && /reference\\/glossary\\.html#config$/.test(location.href)"));
    assert.equal(await run("sessionStorage.getItem('the page kept the click')"), 'false');
  });

  test('a heading of the glossary is no concept, so its link opens the page', async () => {
    await load('lessons/pod.html'); await click('#to-heading'); assert.ok(await until("/glossary\\.html#basics$/.test(location.href)"));
  });

  test('a click with a key stays with the browser and opens no window over the page', async () => {
    await load('lessons/pod.html'); await run("document.addEventListener('click', (e) => { window.stopped = e.defaultPrevented; e.preventDefault(); })"); await run("document.querySelector('#to-term').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }))");
    assert.equal(await run("document.querySelectorAll('.nw-peek').length"), 0); assert.equal(await run('window.stopped'), false);
  });

  test('the title, the drawing and the caption stand in one border, and the frame has none of its own', async () => {
    await load('lessons/pod.html'); const [card, title, frame, caption, inner, outer] = await run(`(() => { const f = document.querySelector('#scale'), r = (e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }; const [t, d, c] = f.children; return [r(f), r(t), r(d), r(c), getComputedStyle(d).borderTopWidth, getComputedStyle(f).borderTopWidth]; })()`);
    for (const part of [title, frame, caption]) assert.ok(part[0] >= card[0] && part[2] <= card[2] && part[1] >= card[1] && part[3] <= card[3]); assert.equal(title[3], frame[1]); assert.equal(frame[3], caption[1]); assert.deepEqual([inner, outer], ['0px', '1px']);
  });

  test('nothing is wider than the smallest screen, with the window open too', async () => {
    for (const [name, link] of [['reference/glossary.html', '#config a'], ['lessons/pod.html', '#to-term']]) { await load(name, [320, 640]); assert.ok(await run('document.documentElement.scrollWidth <= innerWidth'), name); await click(link); assert.ok(await peeked()); assert.ok(await run('document.documentElement.scrollWidth <= innerWidth'), name + ' with the window'); }
  });
});
