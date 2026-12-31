import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { open } from './browser.mjs';
import { PEEK, SMALL_MAP, centreOf as centreIn, errorsOf, holds, idleOnce, inFrame as inFrameOf, mouseAt, until as untilIn, visit, watchErrors } from './browser.mjs';
import { skip } from './chrome-starts.mjs';
import { discard, pageOf, workspace } from './workspace.mjs';

const WIDE_AND_TALL = [1440, 800], TALLER = [1440, 900], TALLEST = [1440, 1100], SHORT = [1440, 690];
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css' };
const served = (folder) => new Promise((ready) => {
  const server = createServer((request, response) => {
    try {
      const path = decodeURIComponent(new URL(request.url, 'http://course').pathname);
      const body = readFileSync(join(folder, path));
      response.writeHead(200, { 'content-type': TYPES[path.split('.').pop()] });
      response.end(body);
    } catch {
      response.writeHead(404);
      response.end();
    }
  });
  server.listen(0, '127.0.0.1', () => ready(server));
});
const siteOf = (server) => `http://127.0.0.1:${server.address().port}`;
const tenSections = Array.from({ length: 10 }, (_, i) => `<h2>Section ${i + 1}</h2><p>Text.</p>`).join('');
const drawingOf = (boxes) => `<p>Text over the drawing.</p><figure><p class="mk-label">Cluster: what stands where</p><svg viewBox="0 0 600 300" width="600" height="300">${boxes}</svg><figcaption>A frame is a border.</figcaption></figure><h2 id="read">How to read the map</h2><p>Text under the drawing.</p>`;
const BOXES = `<g id="cluster" data-comment="Cluster"><rect x="150" y="5" width="445" height="290" fill="none" stroke="currentColor"/><text x="160" y="24">Cluster</text></g>
<a href="glossary.html#config" data-comment="Config"><rect x="170" y="200" width="120" height="50"/><text x="230" y="230">Config</text></a>
<a id="pod" href="../lessons/pod.html" data-comment="Pod"><rect x="300" y="60" width="120" height="50"/></a>
<a href="glossary.html#service" data-comment="Service"><rect x="450" y="60" width="120" height="50"/></a>`;
const COURSE = 'window.TOPIC = "Kubernetes"; window.COURSE = [["reference/concepts.html", "Map"], ["reference/glossary.html", "Glossary"], ["lessons/pod.html", "01 · Pod"], ["lessons/pod-check.html", "Self-check 01"]];';
const pages = {
  'reference/concepts.html': pageOf('Map', drawingOf(BOXES)),
  'reference/glossary.html': pageOf('Glossary', `<h2 id="basics">Basics</h2><table><thead><tr><th>Name</th><th>What it is</th></tr></thead><tbody><tr id="cluster"><td><b>The cluster</b></td><td>All the machines.</td></tr><tr id="config"><td><b>Config</b> <a href="concepts.html#config">on the map</a></td><td>Settings for a <a id="to-pod" href="#pod">Pod</a>.</td></tr></tbody></table>
<h2 id="run">Run</h2><table><thead><tr><th>Name</th><th>What it is</th></tr></thead><tbody><tr id="pod"><td><b>Pod</b></td><td>A group.</td></tr><tr id="service"><td><b>Service</b> <a href="concepts.html#service">on the map</a></td><td>One address.</td></tr><tr id="probe"><td><b>Probe</b></td><td>A check that the map does not show.</td></tr></tbody></table><p style="height:1600px">The end.</p>`),
  'lessons/pod.html': pageOf('Pod', `<p id="plain">A Pod reads its <a id="to-term" href="../reference/glossary.html#config">Config</a> and stands on <a id="to-map" href="../reference/concepts.html#service">the map</a>. A <a id="to-probe" href="../reference/glossary.html#probe">probe</a> checks it.</p><h2>One</h2><p>Text.</p><h2>Two</h2><p>Text.</p><h2>Three</h2><p>Text.</p>`),
  'lessons/pod-check.html': pageOf('Self-check 01', '<h2>One</h2><p>Text.</p><h2>Two</h2><p>Text.</p><h2>Three</h2><p>Text.</p>'),
  'lessons/sections.html': pageOf('Sections', tenSections),
  'assets/course.js': COURSE,
};

describe('the small map of the course in the menu', { skip }, () => {
  let folder, page;
  const run = (code) => page.run(code);
  const until = (code) => untilIn(page, code);
  const write = (name, text) => writeFileSync(join(folder, name), text);
  const mapShown = "!!document.querySelector('.nw-mini:not(.nw-mini-away, [hidden])')";
  const load = (file, size = WIDE_AND_TALL) => visit(page, pathToFileURL(folder).href + '/' + file, size);
  const loadToTheEndOfItsStart = async (file, size) => {
    await load(file, size);
    await idleOnce(page);
  };
  const noSmallMap = () => run("document.querySelectorAll('.nw-mini, .nw-mini-frame').length === 0");
  const loadWithMap = async (file, size) => {
    await load(file, size);
    assert.ok(await until(mapShown), `${file} has no small map`);
  };
  const inMap = (code) => inFrameOf(page, SMALL_MAP, code);
  const lit = () => inMap("[...document.querySelectorAll('.nw-on')].map((box) => box.id).sort()");
  const untilLit = async (ids) => {
    await holds(page, async () => JSON.stringify(await lit()) === JSON.stringify(ids));
    assert.deepEqual(await lit(), ids);
  };
  const named = () => run("document.querySelector('.nw-mini-name').textContent");
  const mouse = (at, press) => mouseAt(page, at, press);
  const pointAt = async (selector) => mouse(await centreIn(page, selector), false);
  const inMapAt = async (code) => {
    const [left, top] = await run("(() => { const r = document.querySelector('.nw-mini-frame').getBoundingClientRect(); return [r.left, r.top]; })()");
    const [x, y] = await inMap(code);
    return [left + x, top + y];
  };
  const boxOfMap = (id) => inMapAt(`(() => { const r = document.getElementById('${id}').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  const besideTheBoxes = () => inMapAt("(() => { const r = document.querySelector('svg.nw-mini-map').getBoundingClientRect(); return [r.left + r.width * 0.1, r.top + r.height / 2]; })()");
  const windowOverThePage = () => run("document.querySelector('.nw-peek')?.src.split('/').pop() ?? null");
  const closeTheWindow = async () => {
    await run("document.querySelector('.nw-sheet header .nw-btn').click()");
    assert.ok(await until("!document.querySelector('.nw-peek')"));
  };

  before(async () => {
    folder = workspace('minimap-');
    for (const [name, text] of Object.entries(pages)) write(name, text);
    page = await open(pathToFileURL(join(folder, 'lessons/pod.html')).href, folder, 'document.documentElement.dataset.nwReady', WIDE_AND_TALL.join(','));
    await watchErrors(page);
  });
  after(async () => { await page?.close(); discard(folder); });

  test('a lesson and the glossary have the small map at the bottom of the menu, and the map page has none', async () => {
    for (const file of ['lessons/pod.html', 'reference/glossary.html']) {
      await loadWithMap(file);
      const [rail, map, lists] = await run(`(() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }; return [r('.nw-toc.rail'), r('.nw-mini'), r('.nw-contents')]; })()`);
      assert.ok(map[0] >= rail[0] && map[2] <= rail[2] && map[3] <= rail[3] + 1 && map[1] >= lists[3], `${file}: ${JSON.stringify([rail, map, lists])}`);
      assert.ok(await run("document.querySelector('.nw-mini-frame').getBoundingClientRect().height > 60"), file);
    }
    await loadToTheEndOfItsStart('reference/concepts.html');
    assert.ok(await noSmallMap());
  });

  test('a phone and a short window have no small map', async () => {
    for (const size of [[390, 800], SHORT]) {
      await loadToTheEndOfItsStart('lessons/pod.html', size);
      assert.ok(await noSmallMap(), size.join('×'));
    }
  });

  test('the frame of the small map shows only the drawing, and nothing scrolls in it', async () => {
    await loadWithMap('lessons/pod.html');
    const [seen, fits, drawing, view] = await inMap(`(() => {
      const seen = [...document.querySelectorAll('body *')].filter((node) => node.getClientRects().length && !node.closest('svg') && !node.contains(document.querySelector('svg.nw-mini-map'))).map((node) => node.className || node.tagName);
      const r = document.querySelector('svg.nw-mini-map').getBoundingClientRect();
      return [seen, document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight, [r.left, r.top, r.right, r.bottom], [innerWidth, innerHeight]];
    })()`);
    assert.deepEqual(seen.filter((name) => name !== 'nw-mini-ring'), []);
    assert.ok(fits);
    assert.ok(drawing[0] >= 0 && drawing[1] >= 0 && drawing[2] <= view[0] && drawing[3] <= view[1], JSON.stringify([drawing, view]));
    assert.equal(await inMap("[...document.querySelectorAll('svg.nw-mini-map text')].filter((text) => text.getClientRects().length).length"), 0);
  });

  test('the pointer on a row of the glossary lights its box in the small map and the line names it', async () => {
    await loadWithMap('reference/glossary.html');
    await pointAt('#config td:nth-child(2)');
    await untilLit(['config']);
    assert.equal(await named(), 'Config');
    const [ring, box] = await inMap(`(() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }; return [r('.nw-mini-ring'), r('#config')]; })()`);
    assert.ok(ring[0] < box[0] && ring[1] < box[1] && ring[2] > box[2] && ring[3] > box[3], JSON.stringify([ring, box]));
    assert.equal(await run("document.querySelector('.nw-mini-said').textContent"), '');
    await pointAt('#to-pod');
    await untilLit(['pod']);
    await pointAt('#probe td:nth-child(2)');
    await untilLit(['pod', 'service']);
  });

  test('the focus in a row of the glossary lights its box and a screen reader hears its name', async () => {
    await loadWithMap('reference/glossary.html');
    await pointAt('#config td:nth-child(2)');
    await untilLit(['config']);
    await page.keys('<Tab>');
    await run("document.querySelector('#service a').focus()");
    await untilLit(['service']);
    assert.equal(await named(), 'Service');
    assert.equal(await run("document.querySelector('.nw-mini-said').textContent"), 'Service');
    assert.equal(await run("document.querySelector('.nw-mini-said').getAttribute('role')"), 'status');
    await pointAt('#cluster td:nth-child(2)');
    await untilLit(['cluster']);
  });

  test('a heading of the glossary lights each concept of its group, and so does the section in view', async () => {
    await loadWithMap('reference/glossary.html');
    await untilLit(['cluster', 'config']);
    assert.equal(await named(), 'Basics');
    await pointAt('#run');
    await untilLit(['pod', 'service']);
    assert.equal(await named(), 'Run');
  });

  test('a lesson lights its own box, a link to a concept lights that concept, and a self-check lights the box of its lesson', async () => {
    await loadWithMap('lessons/pod.html');
    await untilLit(['pod']);
    assert.equal(await named(), 'Pod');
    assert.equal(await run("document.querySelector('.nw-mini-open').getAttribute('aria-label')"), 'Map of the course: show Pod');
    await pointAt('#to-term');
    await untilLit(['config']);
    await pointAt('#to-map');
    await untilLit(['service']);
    await pointAt('#to-probe');
    await untilLit(['pod']);
    await loadWithMap('lessons/pod-check.html');
    await untilLit(['pod']);
  });

  test('the small map names the box under the pointer, and a click on it goes to its row of the glossary as a step in the history', async () => {
    await loadWithMap('reference/glossary.html');
    const before = await run('history.length');
    await mouse(await boxOfMap('service'), false);
    await untilLit(['service']);
    assert.equal(await named(), 'Service');
    await mouse(await boxOfMap('service'), true);
    assert.ok(await until("location.hash === '#service' && document.querySelector('#service').classList.contains('nw-found')"));
    assert.equal(await run('history.length'), before + 1);
    assert.ok(await run("(() => { const r = document.querySelector('#service').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()"));
    assert.equal(await windowOverThePage(), null);
  });

  test('on a lesson a click on a box of the small map opens its row of the glossary over the page, and a click beside the boxes opens the whole map', async () => {
    await loadWithMap('lessons/pod.html');
    await mouse(await boxOfMap('config'), true);
    assert.ok(await until("!!document.querySelector('.nw-peek')"));
    assert.equal(await windowOverThePage(), 'glossary.html?peek#config');
    assert.match(await run('location.href'), /lessons\/pod\.html$/);
    await closeTheWindow();
    await pointAt('#plain ~ p');
    await untilLit(['pod']);
    await mouse(await besideTheBoxes(), true);
    assert.ok(await until("!!document.querySelector('.nw-peek.map')"));
    assert.equal(await windowOverThePage(), 'concepts.html?peek#pod');
    assert.ok(await until("parseFloat(document.querySelector('.nw-peek').style.height) > 0"));
    assert.equal(await inFrameOf(page, PEEK, "document.querySelectorAll('.nw-spot').length"), 1);
  });

  test('the button beside the title of the small map opens the whole map from the keyboard', async () => {
    await loadWithMap('lessons/pod.html');
    await untilLit(['pod']);
    await run("document.querySelector('.nw-mini-open').focus()");
    await page.keys('<CR>');
    assert.ok(await until("!!document.querySelector('.nw-peek.map')"));
    assert.equal(await windowOverThePage(), 'concepts.html?peek#pod');
    await closeTheWindow();
    assert.ok(await run("document.activeElement === document.querySelector('.nw-mini-open')"));
  });

  test('the keyboard meets two buttons with names at the small map and no box of the frame', async () => {
    await loadWithMap('lessons/pod.html');
    assert.deepEqual(await run("[...document.querySelectorAll('.nw-mini button')].map((button) => [button.textContent, button.getAttribute('aria-expanded'), button.getAttribute('aria-label')])"), [['Map', 'true', null], ['', null, 'Map of the course: show Pod']]);
    assert.deepEqual(await run("(() => { const icon = document.querySelector('.nw-mini-open > .nw-view-i.open'), drawn = getComputedStyle(icon); return [icon.getBoundingClientRect().width, drawn.maskImage !== 'none', icon.getAttribute('aria-hidden')]; })()"), [16, true, 'true']);
    assert.deepEqual(await run("(() => { const frame = document.querySelector('.nw-mini-frame'); return [frame.tabIndex, frame.getAttribute('aria-hidden')]; })()"), [-1, 'true']);
    assert.equal(await inMap("[...document.querySelectorAll('a, button, [tabindex]')].filter((node) => node.tabIndex >= 0 && node.getClientRects().length).length"), 0);
    assert.ok(await run("[...document.querySelectorAll('.nw-mini button')].every((button) => { const r = button.getBoundingClientRect(); return r.width >= 24 && r.height >= 24; })"));
  });

  test('the small map folds away, and it stays folded on the next page and after a reload', async () => {
    await loadWithMap('lessons/pod.html');
    const tall = await run("document.querySelector('.nw-mini').getBoundingClientRect().height");
    await run("document.querySelector('.nw-mini-fold').click()");
    const folded = "(() => { const map = document.querySelector('.nw-mini'), frame = document.querySelector('.nw-mini-frame'); return [document.querySelector('.nw-mini-fold').getAttribute('aria-expanded'), getComputedStyle(frame).visibility, map.getBoundingClientRect().height < 80, document.querySelector('.nw-mini-open').getClientRects().length]; })()";
    assert.deepEqual(await run(folded), ['false', 'hidden', true, 0]);
    await loadWithMap('reference/glossary.html');
    assert.deepEqual(await run(folded), ['false', 'hidden', true, 0]);
    await page.send('Page.reload');
    assert.ok(await until(mapShown));
    assert.deepEqual(await run(folded), ['false', 'hidden', true, 0]);
    await run("document.querySelector('.nw-mini-fold').click()");
    assert.equal(await run("getComputedStyle(document.querySelector('.nw-mini-frame')).visibility"), 'visible');
    await loadWithMap('lessons/pod.html');
    assert.equal(await run("document.querySelector('.nw-mini').getBoundingClientRect().height"), tall);
    await untilLit(['pod']);
  });

  test('the current page stays in view in a long list of the menu when the small map takes its place', async () => {
    const many = Array.from({ length: 30 }, (_, i) => `["lessons/other-${i}.html", "Lesson ${i}"], `).join('');
    const currentInView = "(() => { const list = document.querySelector('.nw-toc.rail .nw-course .nw-list').getBoundingClientRect(), link = document.querySelector('.nw-toc.rail .nw-course [aria-current]').getBoundingClientRect(); return link.top >= list.top && link.bottom <= list.bottom; })()";
    try {
      write('assets/course.js', COURSE.replace('["lessons/pod.html"', `${many}["lessons/pod.html"`));
      await loadWithMap('lessons/pod.html', TALLER);
      assert.ok(await run("(() => { const list = document.querySelector('.nw-toc.rail .nw-course .nw-list'); return list.scrollHeight > list.clientHeight + 1; })()"));
      assert.ok(await run(currentInView));
      await run("document.querySelector('.nw-mini-fold').click()");
      await run("document.querySelector('.nw-mini-fold').click()");
      assert.ok(await run(currentInView));
    } finally {
      write('assets/course.js', COURSE);
      await run("localStorage.removeItem('nw:map-folded')");
    }
  });

  test('a message that the frame of the small map did not send changes nothing', async () => {
    await loadWithMap('lessons/pod.html');
    await untilLit(['pod']);
    await run("new Promise((heard) => { addEventListener('message', (e) => { if (e.data === 'the last one') heard(true); }); for (const message of [{ minimap: 'go', id: 'config' }, { minimap: 'ready', size: [1, 1], boxes: [['x', 'X', '']] }, { minimap: 'point', id: 'config' }, 'the last one']) window.postMessage(message, '*'); })");
    assert.equal(await windowOverThePage(), null);
    assert.equal(await named(), 'Pod');
    assert.deepEqual(await lit(), ['pod']);
  });

  test('the pointer off the text of the page gives the small map back to the section in view, and the line for a screen reader follows', async () => {
    await loadWithMap('reference/glossary.html');
    await pointAt('#config td:nth-child(2)');
    await untilLit(['config']);
    await pointAt('.nw-toc.rail .nw-course a');
    await untilLit(['cluster', 'config']);
    assert.equal(await named(), 'Basics');
    await pointAt('#config td:nth-child(2)');
    await untilLit(['config']);
    await mouse([WIDE_AND_TALL[0] - 4, 300], false);
    await untilLit(['cluster', 'config']);
    await page.keys('<Tab>');
    await run("document.querySelector('#service a').focus()");
    await untilLit(['service']);
    assert.equal(await run("document.querySelector('.nw-mini-said').textContent"), 'Service');
    await pointAt('.nw-toc.rail .nw-course a');
    await untilLit(['cluster', 'config']);
    assert.equal(await run("document.querySelector('.nw-mini-said').textContent"), '');
  });

  test('after a jump to a row whose heading is above the screen the small map lights the group of that row, and after Back the group before it', async () => {
    await loadWithMap('reference/glossary.html');
    await pointAt('.nw-toc.rail .nw-course a');
    await untilLit(['cluster', 'config']);
    await run("location.hash = '#probe'");
    await untilLit(['pod', 'service']);
    assert.ok(await run("document.querySelector('#run').getBoundingClientRect().bottom < 0"));
    assert.equal(await named(), 'Run');
    assert.equal(await run("document.querySelector('.nw-toc.rail .nw-contents a.on').textContent"), 'B.2 Run');
    await run('history.back()');
    await untilLit(['cluster', 'config']);
    assert.equal(await named(), 'Basics');
  });

  const menu = () => run(`(() => {
    const rail = document.querySelector('.nw-toc.rail'), map = document.querySelector('.nw-mini'), frame = document.querySelector('.nw-mini-frame'), theme = document.querySelector('.nw-theme.rail');
    const inItsList = (link) => { const list = link.closest('.nw-list'); if (!list) return true; const a = link.getBoundingClientRect(), b = list.getBoundingClientRect(); return a.top >= b.top - 1 && a.bottom <= b.bottom + 1; };
    return {
      map: map.getClientRects().length > 0,
      frame: frame.getBoundingClientRect().height,
      mapInTheMenu: map.getBoundingClientRect().bottom <= rail.getBoundingClientRect().bottom + 1 && map.getBoundingClientRect().top >= rail.querySelector('.nw-contents').getBoundingClientRect().bottom - 1,
      menuOverTheTheme: rail.getBoundingClientRect().bottom > theme.getBoundingClientRect().top,
      cut: [...rail.querySelectorAll('.nw-list')].filter((list) => list.scrollHeight > list.clientHeight + 1).length,
      currentInView: [...rail.querySelectorAll('[aria-current], a.on')].every(inItsList),
    };
  })()`);
  const TALL_MAP = '<a id="pod" href="../lessons/pod.html" data-comment="Pod"><rect x="20" y="20" width="120" height="50"/></a><a href="glossary.html#config" data-comment="Config"><rect x="20" y="500" width="120" height="50"/></a>';
  const tallDrawing = `<figure><p class="mk-label">Cluster</p><svg viewBox="0 0 300 600" width="300" height="600">${TALL_MAP}</svg><figcaption>A tall map.</figcaption></figure>`;
  const LEAST = 120, LOWEST = [1440, 700];

  test('from a window 700 px high the small map has its least height: the two lists share the rest of the menu and scroll, and the map grows only with room that they do not need', async () => {
    try {
      write('reference/concepts.html', pageOf('Map', tallDrawing));
      await loadWithMap('lessons/sections.html', LOWEST);
      await run("location.hash = '#s9'");
      assert.ok(await until("document.querySelector('.nw-toc.rail .nw-contents a.on')?.textContent.endsWith(' Section 9')"));
      const lowest = await menu();
      assert.deepEqual(lowest, { map: true, frame: LEAST, mapInTheMenu: true, menuOverTheTheme: false, cut: 1, currentInView: true });
      await loadWithMap('lessons/sections.html', TALLER);
      const taller = await menu();
      assert.deepEqual([taller.map, taller.cut, taller.mapInTheMenu, taller.menuOverTheTheme], [true, 0, true, false]);
      await loadWithMap('lessons/sections.html', TALLEST);
      const tallest = await menu();
      assert.deepEqual([tallest.map, tallest.cut, tallest.mapInTheMenu], [true, 0, true]);
      assert.ok(taller.frame > LEAST && taller.frame < tallest.frame, JSON.stringify({ taller, tallest }));
    } finally {
      write('reference/concepts.html', pages['reference/concepts.html']);
    }
  });

  test('a long course keeps the small map at its least height from a window 700 px high, with the current page in view in its list', async () => {
    const many = Array.from({ length: 30 }, (_, i) => `["lessons/other-${i}.html", "Lesson ${i}"], `).join('');
    try {
      write('reference/concepts.html', pageOf('Map', tallDrawing));
      write('assets/course.js', COURSE.replace('["lessons/pod.html"', `${many}["lessons/pod.html"`));
      for (const size of [LOWEST, TALLER]) {
        await loadWithMap('lessons/pod.html', size);
        assert.deepEqual(await menu(), { map: true, frame: LEAST, mapInTheMenu: true, menuOverTheTheme: false, cut: 1, currentInView: true }, size.join('×'));
      }
    } finally {
      write('assets/course.js', COURSE);
      write('reference/concepts.html', pages['reference/concepts.html']);
    }
  });

  test('a window 1180 px wide has the menu at the left with the small map in it', async () => {
    await loadWithMap('lessons/pod.html', [1180, 700]);
    await untilLit(['pod']);
    assert.equal((await menu()).mapInTheMenu, true);
  });

  test('a map page outside the folder of the course is not the map of the course: the page makes no frame for it', async () => {
    const other = workspace('minimap-other-');
    try {
      writeFileSync(join(other, 'reference/concepts.html'), pages['reference/concepts.html']);
      write('assets/course.js', COURSE.replace('"reference/concepts.html"', JSON.stringify(pathToFileURL(join(other, 'reference/concepts.html')).href)));
      await loadToTheEndOfItsStart('lessons/pod.html');
      assert.ok(await noSmallMap());
      assert.equal(await run("document.querySelectorAll('iframe').length"), 0);
      assert.deepEqual(await errorsOf(page), []);
    } finally {
      write('assets/course.js', COURSE);
      discard(other);
    }
  });

  test('on a site the small map works with the origin of the site, and a map page of another site is not the map of the course', async () => {
    const [site, otherSite] = [await served(folder), await served(folder)];
    const heardFromTheFrame = "new Promise((heard) => { addEventListener('message', (e) => { if (e.source === document.querySelector('.nw-mini-frame').contentWindow && e.data?.minimap === 'point') heard(e.origin); }); })";
    try {
      await visit(page, siteOf(site) + '/lessons/pod.html', WIDE_AND_TALL);
      assert.ok(await until(mapShown));
      await untilLit(['pod']);
      const origin = run(heardFromTheFrame);
      await mouse(await boxOfMap('config'), false);
      assert.equal(await origin, siteOf(site));
      await untilLit(['config']);
      write('assets/course.js', COURSE.replace('"reference/concepts.html"', JSON.stringify(siteOf(otherSite) + '/reference/concepts.html')));
      await visit(page, siteOf(site) + '/lessons/pod.html', WIDE_AND_TALL);
      await idleOnce(page);
      assert.ok(await noSmallMap());
      assert.equal(await run("document.querySelectorAll('iframe').length"), 0);
    } finally {
      write('assets/course.js', COURSE);
      site.close();
      otherSite.close();
      site.closeAllConnections();
      otherSite.closeAllConnections();
    }
  });

  const leavesNoSmallMapAndNoError = async () => {
    await loadToTheEndOfItsStart('lessons/pod.html');
    assert.ok(await until("document.querySelectorAll('.nw-mini, .nw-mini-frame').length === 0"));
    assert.deepEqual(await errorsOf(page), []);
    assert.ok(await run("document.querySelector('.nw-toc.rail .nw-contents').getClientRects().length > 0"));
  };

  test('a course with no map leaves no small map and no error', async () => {
    try {
      write('assets/course.js', COURSE.replace('["reference/concepts.html", "Map"], ', ''));
      await leavesNoSmallMapAndNoError();
    } finally {
      write('assets/course.js', COURSE);
    }
  });

  test('a map with no box that has an id leaves no small map and no error', async () => {
    try {
      write('reference/concepts.html', pageOf('Map', drawingOf('<rect x="20" y="20" width="120" height="50"/>')));
      await leavesNoSmallMapAndNoError();
    } finally {
      write('reference/concepts.html', pages['reference/concepts.html']);
    }
  });

  test('a map page that is not there leaves no small map and no error', async () => {
    try {
      rmSync(join(folder, 'reference/concepts.html'));
      await leavesNoSmallMapAndNoError();
    } finally {
      write('reference/concepts.html', pages['reference/concepts.html']);
    }
  });
});
