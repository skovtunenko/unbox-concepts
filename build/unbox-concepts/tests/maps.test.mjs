import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { open, NARROW_FONT, PEEK, SMALL_MAP, TEXTS_WITH_LOW_CONTRAST, WIDE_FONT, clickOn, errorsOf, holds, inFrame, setFont, until as untilIn, visit, watchErrors } from './browser.mjs';
import { skip } from './chrome-starts.mjs';
import { discard, pageOf, skill, workspace } from './workspace.mjs';

const groupOf = (href) => (/storage|pod/.test(href) ? 'data' : 'net');
const box = (href, name, [x, y], more = '') => `<a href="${href}" data-comment="${name}" data-group="${groupOf(href)}"${more}><rect x="${x}" y="${y}" width="140" height="50"/><text x="${x + 70}" y="${y + 30}" text-anchor="middle">${name}</text></a>`;
const CAPTION = 'A request comes in at the left.';
const figure = (title, boxes, { id = '', size = [870, 520] } = {}) => `<figure${id && ` id="${id}"`}><p class="mk-label">${title}</p><svg viewBox="0 0 ${size.join(' ')}">${boxes}</svg><figcaption>${CAPTION}</figcaption></figure>`;
const row = (id) => `<tr id="${id}"><td><b>${id}</b> <a href="concepts.html#${id}">on the map</a></td><td>A thing.</td><td>A process.</td></tr>`;
const POD = box('../lessons/pod.html', 'Pod', [600, 200], ' id="pod"');
const ARROW_HEAD = '<defs><marker id="head" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 8 4 0 8z"/></marker></defs>';
const WHOLE = ARROW_HEAD + box('#map-network', 'Network', [40, 40]) + box('#map-storage', 'Storage', [40, 400]) + POD;
const NETWORK = box('glossary.html#service', 'Service', [40, 40]) + box('glossary.html#ingress', 'Ingress', [240, 40]) + box('glossary.html#dns', 'DNS', [440, 40]) + box('#pod', 'Pod', [40, 200]) + '<path d="M110 90V200" stroke="var(--ink)" marker-end="url(#head)"/>';
const STORAGE = `<doc-flow id="map-storage" label="Storage: where the data stand" caption="A claim gets a disk."><script type="text/plain">
claim = Claim [@data glossary.html#claim]
disk = Disk [@data glossary.html#disk]
class = Class [@data glossary.html#class]
pod = Pod [@data #pod]
| pod | claim |
| class | disk |
pod -> claim : asks for
claim -> disk : gets
class -> disk : makes
</script></doc-flow>`;
const mapPage = ({ whole = figure('The cluster: its parts', WHOLE, { id: 'whole-map' }), network = figure('Network: how a request arrives', NETWORK, { id: 'map-network' }), storage = STORAGE } = {}) => pageOf('Map', `${whole}<h2 id="network">Network</h2>${network}<h2 id="storage">Storage</h2>${storage}`);
const pages = {
  'reference/concepts.html': mapPage(),
  'reference/glossary.html': pageOf('Glossary', `<h2 id="net" data-group="net"></h2><table id="net-table"><thead><tr><th>Name</th><th>What it is</th><th>What it is physically</th></tr></thead><tbody>${['service', 'ingress', 'dns'].map(row).join('')}</tbody></table><h2 id="data" data-group="data"></h2><table id="data-table"><thead><tr><th>Name</th><th>What it is</th><th>What it is physically</th></tr></thead><tbody>${['claim', 'disk', 'class', 'pod'].map(row).join('')}</tbody></table>`),
  'lessons/pod.html': pageOf('Pod', '<p>A Pod is behind a <a id="to-service" href="../reference/concepts.html#service">Service</a> on <a id="to-pod" href="../reference/concepts.html#pod">the map</a>.</p><h2 id="one">One</h2><p>Text.</p><h2 id="two">Two</h2><p>Text.</p>'),
  'assets/course.js': 'window.TOPIC = "Kubernetes"; window.GROUPS = [["net", "Network"], ["data", "Data"], ["run", "Run"]]; window.COURSE = [["reference/concepts.html", "Map"], ["reference/glossary.html", "Glossary"], ["lessons/pod.html", "01 · Pod"]];',
};
const course = (prefix) => {
  const folder = workspace(prefix);
  for (const [name, text] of Object.entries(pages)) writeFileSync(join(folder, name), text);
  return folder;
};

describe('the check of the map page', () => {
  const folder = course('maps-check-');
  const check = (text) => {
    writeFileSync(join(folder, 'reference/concepts.html'), text);
    const { stdout, stderr } = spawnSync('node', [join(skill, 'scripts/page.mjs'), join(folder, 'reference/concepts.html')], { encoding: 'utf8' });
    return stdout + stderr;
  };
  const rowOfBoxes = (n) => Array.from({ length: n }, (_, i) => box(`glossary.html#one${i}`, `One ${i}`, [i * 10, 10])).join('');
  const AT_MOST = /12 at most|870 by 520 at most|240 at most/;

  test('a whole map with a map for each large part passes', () => {
    assert.doesNotMatch(check(mapPage()), /✗|⚠/);
  });

  test('a map that is larger than the screen or has more than 12 boxes gives an error, and at the limit it gives none', () => {
    const alone = (boxes, size) => check(pageOf('Map', figure('All', boxes, { size })));
    assert.match(alone(POD, [870, 521]), /✗ line \d+: the map is 870 by 521 and does not fit on one screen — 870 by 520 at most/);
    assert.match(alone(POD, [871, 500]), /✗ line \d+: the map is 871 by 500 and does not fit/);
    assert.match(alone(rowOfBoxes(13), [870, 520]), /✗ line \d+: the map has 13 boxes — 12 at most: draw each large group as one box/);
    assert.match(alone(rowOfBoxes(11) + box('glossary.html#same', 'One', [0, 0]) + box('glossary.html#same', 'Two', [0, 0]), [870, 520]), /the map has 13 boxes/);
    assert.doesNotMatch(alone(rowOfBoxes(12), [870, 520]), AT_MOST);
    const said = (letters) => check(pageOf('Map', figure('All', POD).replace(CAPTION, 'n'.repeat(letters))));
    assert.match(said(241), /✗ line \d+: the caption of the map has 241 letters — 240 at most/);
    assert.doesNotMatch(said(240), AT_MOST);
  });

  test('a figure with a wide and a narrow drawing of one map is one map', () => {
    const narrow = `<svg viewBox="0 0 380 1100">${WHOLE.replace(' id="pod"', '').replace(ARROW_HEAD, '')}</svg>`;
    assert.doesNotMatch(check(mapPage({ whole: figure('The cluster', WHOLE, { id: 'whole-map' }).replace('</svg>', `</svg>${narrow}`) })), /✗|⚠/);
  });

  test('a doc-flow that is too tall gives an error too', () => {
    const steps = Array.from({ length: 8 }, (_, i) => `n${i} = Step ${i} [glossary.html#dns]`).join('\n');
    const grid = Array.from({ length: 8 }, (_, i) => `| n${i} |`).join('\n');
    assert.match(check(pageOf('Map', `<doc-flow label="Steps" caption="Look."><script type="text/plain">\n${steps}\n${grid}\n</script></doc-flow>`)), /does not fit on one screen/);
  });

  test('a map of a part needs an id and a box of the whole map that opens it', () => {
    assert.match(check(mapPage({ network: figure('Network', NETWORK) })), /✗ line \d+: the map of a part has no id/);
    assert.match(check(mapPage({ whole: figure('The cluster', box('#map-storage', 'Storage', [40, 400]) + POD) })), /✗ line \d+: no box of the first map opens the map "map-network"/);
  });

  test('a concept has one home', () => {
    const second = NETWORK.replace('href="#pod"', 'href="../lessons/pod.html" id="pod"');
    assert.match(check(mapPage({ network: figure('Network', second, { id: 'map-network' }) })), /✗ line \d+: "Pod" has its home on two maps — .*href="#pod"/);
    const clash = mapPage().replaceAll('map-network', 'dns');
    assert.match(check(clash), /✗ line \d+: the box "DNS" and a map have the same id "dns"/);
  });

  test('a map of a part with no concept of another map, or with too few concepts of its own, gives a warning', () => {
    assert.match(check(mapPage({ network: figure('Network', NETWORK.replace(/<a href="#pod"[\s\S]*?<\/a>/, ''), { id: 'map-network' }) })), /⚠ line \d+: the map "map-network" shows no concept of another map/);
    assert.match(check(mapPage({ network: figure('Network', box('glossary.html#dns', 'DNS', [0, 0]) + box('#pod', 'Pod', [0, 90]), { id: 'map-network' }) })), /⚠ line \d+: the map "map-network" is the home of 1 concepts/);
  });

  test('a box that links to a concept with no home on the page is reported in a figure and in a doc-flow', () => {
    assert.match(check(mapPage({ network: figure('Network', NETWORK.replace('#pod', '#nobody'), { id: 'map-network' }) })), /⚠ line \d+: href="#nobody" points at no id/);
    assert.match(check(mapPage({ storage: STORAGE.replace('#pod', '#nobody') })), /✗ .*links to #nobody, but the page has no such id/);
  });
});

describe('the maps of a topic that does not fit on one', { skip }, () => {
  const SCREEN = [1280, 720], TALL = [1440, 900], PHONE = [390, 844];
  let folder, page;
  const run = (code) => page.run(code);
  const until = (code) => untilIn(page, code);
  const load = (file, size = TALL) => visit(page, pathToFileURL(folder).href + '/' + file, size);
  const place = async () => (await run('location.href')).split('/').pop();
  const spotIsOn = (selector) => until(`(() => { const spot = document.querySelector('.nw-spot')?.getBoundingClientRect(), at = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return !!spot && spot.left < at.left && spot.right > at.right && spot.top < at.top && spot.bottom > at.bottom && at.top >= 0 && at.bottom <= innerHeight; })()`);
  const peeked = () => until("parseFloat(document.querySelector('.nw-peek')?.style.height) > 0");
  const litOnTheSmallMap = () => inFrame(page, SMALL_MAP, "[...document.querySelectorAll('.nw-on')].map((one) => one.id).join()");

  before(async () => {
    folder = course('maps-');
    page = await open(pathToFileURL(join(folder, 'reference/concepts.html')).href, folder, 'document.documentElement.dataset.nwReady', TALL.join(','));
    await watchErrors(page);
  });
  beforeEach(() => load('reference/concepts.html'));
  after(async () => { await page?.close(); discard(folder); });

  test('the card of a map at the limit of its size fits on a laptop screen, and a wide font adds one line of the caption at most', async () => {
    writeFileSync(join(folder, 'concepts.html'), mapPage({ whole: figure('The cluster at work: which programs and objects it has, where each one stands and how they act on each other', WHOLE, { size: [870, 520] }).replace(CAPTION, 'One word, '.repeat(24)) }).replaceAll('../assets', 'assets'));
    await load('concepts.html', SCREEN);
    assert.ok(await until("document.querySelector('.fig-frame').dataset.scale >= 0.98"));
    const lineOfCaption = await run("parseFloat(getComputedStyle(document.querySelector('figcaption')).lineHeight)");
    for (const [family, most] of [[NARROW_FONT, SCREEN[1]], [WIDE_FONT, SCREEN[1] + lineOfCaption]]) {
      await setFont(page, family);
      const height = await run("document.querySelector('figure').getBoundingClientRect().height");
      assert.ok(height <= most, `${height} in ${family}`);
    }
  });

  test('the key under a map says what a double frame and a box with no fill mean, and only where the map has one', async () => {
    await load('reference/concepts.html');
    const signs = await run("[...document.querySelectorAll('.nw-key')].map((key) => [...key.children].map((one) => one.textContent))");
    assert.deepEqual(signs, [['Network', 'Data', 'opens a map'], ['Network', 'Data', 'its place is on another map'], ['Data', 'its place is on another map']]);
  });

  test('a box of a part goes to its map, the band of that map goes back to the box, and Back returns', async () => {
    assert.deepEqual(await run("[...document.querySelectorAll('.nw-opens')].map((one) => [one.id, one.getAttribute('aria-label'), one.querySelectorAll('.nw-inner').length])"), [['open-map-network', 'Network: open the map of this part', 1], ['open-map-storage', 'Storage: open the map of this part', 1]]);
    await clickOn(page, '#open-map-network rect');
    assert.ok(await until("(() => { const at = document.querySelector('#map-network').getBoundingClientRect(); return at.top >= -1 && at.top < innerHeight / 2; })()"));
    assert.equal(await place(), 'concepts.html#map-network');
    await clickOn(page, '#map-network .nw-whole');
    assert.ok(await spotIsOn('#open-map-network > rect'));
    await run('history.back()');
    assert.ok(await until("location.hash === '#map-network'"));
  });

  test('the band of each map of a part shows the whole map in small with that part lit, and the whole map has none', async () => {
    assert.deepEqual(await run("[...document.querySelectorAll('.nw-whole')].map((one) => [one.closest('figure, doc-flow').id, one.querySelectorAll('rect').length, [...one.querySelectorAll('rect')].findIndex((rect) => rect.matches('.on')), one.getAttribute('aria-label')])"), [['map-network', 3, 0, 'Whole map: show Network'], ['map-storage', 3, 1, 'Whole map: show Storage']]);
  });

  test('a concept of another map has no fill and its name says where it stands, and a click goes to its home', async () => {
    const fills = await run("['#pod', '#map-network .nw-away', '#map-storage .nw-away'].map((one) => getComputedStyle(document.querySelector(one).querySelector('rect')).fill)");
    assert.notEqual(fills[0], fills[1]);
    assert.equal(fills[1], fills[2]);
    assert.equal(await run("document.querySelectorAll('[id=pod]').length"), 1);
    assert.equal(await run("document.querySelector('#map-network .nw-away').getAttribute('aria-label')"), 'Pod: its place is on the map “The cluster: its parts”');
    for (const map of ['#map-network', '#map-storage']) {
      await load('reference/concepts.html');
      await clickOn(page, `${map} .nw-away rect`);
      assert.ok(await spotIsOn('#pod > rect'), map);
    }
  });

  test('the full-screen view of a map closes when the reader follows a link to another map', async () => {
    await clickOn(page, 'figure .nw-view-open');
    assert.ok(await until("!!document.querySelector('dialog.nw-view[open]')"));
    await clickOn(page, 'dialog.nw-view .nw-opens rect');
    assert.ok(await until("!document.querySelector('dialog.nw-view[open]') && location.hash === '#map-network'"));
  });

  test('a link to a concept of a part shows the map of that part over the page, and a link inside goes to the map page', async () => {
    await load('lessons/pod.html');
    await clickOn(page, '#to-service');
    assert.ok(await peeked());
    assert.equal(await inFrame(page, PEEK, "document.querySelectorAll('main > figure').length + document.querySelector('main > figure').id"), '1map-network');
    await inFrame(page, PEEK, "document.querySelector('.nw-away').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); true");
    assert.ok(await until("location.pathname.endsWith('/reference/concepts.html') && location.hash === '#pod' && !location.search"));
  });

  test('the map of a part over the page keeps the arrow heads that another drawing defines', async () => {
    await load('lessons/pod.html');
    await clickOn(page, '#to-service');
    assert.ok(await peeked());
    assert.equal(await inFrame(page, PEEK, "document.querySelector('#head')?.closest('figure').id"), 'map-network');
  });
  test('the small map shows the whole map only, and a concept of a part lights the box of that part', async () => {
    await load('reference/glossary.html');
    assert.ok(await until("!!document.querySelector('.nw-mini:not(.nw-mini-away)')"));
    assert.equal(await inFrame(page, SMALL_MAP, "[...document.querySelectorAll('main > *')].filter((one) => one.getClientRects().length && one.matches('figure, doc-flow, h2')).length"), 1);
    await page.keys('<Tab>');
    await run("document.querySelector('#disk a').focus()");
    assert.ok(await holds(page, async () => await litOnTheSmallMap() === 'open-map-storage'), await litOnTheSmallMap());
    await run("document.querySelector('#pod a').focus()");
    assert.ok(await holds(page, async () => await litOnTheSmallMap() === 'pod'), await litOnTheSmallMap());
  });

  test('a click on a part of the small map shows the map of that part over the page, and its button opens the map page there', async () => {
    await load('lessons/pod.html');
    assert.ok(await until("!!document.querySelector('.nw-mini:not(.nw-mini-away)')"));
    const [left, top] = await run("(() => { const r = document.querySelector('.nw-mini-frame').getBoundingClientRect(); return [r.left, r.top]; })()");
    const [x, y] = await inFrame(page, SMALL_MAP, "(() => { const r = document.querySelector('#open-map-network').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()");
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x: left + x, y: top + y, ...(type !== 'mouseMoved' && { button: 'left', clickCount: 1 }) });
    assert.ok(await peeked());
    assert.equal(await inFrame(page, PEEK, "document.querySelector('main > figure').id"), 'map-network');
    await run("document.querySelector('.nw-sheet footer .nw-btn').click()");
    assert.ok(await until("location.href.endsWith('/reference/concepts.html#map-network')"));
  });

  test('on a phone the way back stands under the title and nothing is wider than the page', async () => {
    await load('reference/concepts.html', PHONE);
    const [title, back, wide] = await run("(() => { const band = document.querySelector('#map-network > .mk-label'), range = document.createRange(); range.selectNodeContents(band.firstChild); return [range.getBoundingClientRect().bottom, band.querySelector('.nw-whole').getBoundingClientRect().top, document.documentElement.scrollWidth - innerWidth]; })()");
    assert.ok(back >= title - 1, `${back} ${title}`);
    assert.ok(wide <= 0, `${wide}`);
  });

  test('the texts of the bands have contrast in both themes, and the page has no error', async () => {
    for (const scheme of ['light', 'dark']) {
      await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
      await load('reference/concepts.html');
      assert.deepEqual((await run(TEXTS_WITH_LOW_CONTRAST)).filter((one) => /nw-whole/.test(one)), [], scheme);
    }
    await page.send('Emulation.setEmulatedMedia', { features: [] });
    assert.deepEqual(await errorsOf(page), []);
  });
});
