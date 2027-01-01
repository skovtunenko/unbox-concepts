import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { open } from './browser.mjs';
import { WIDE_FONT, forgetWhatThePageSaved, landed, setFont, until as untilIn, visit } from './browser.mjs';
import { skip } from './chrome-starts.mjs';
import { discard, pageOf, workspace } from './workspace.mjs';

const PLUS_WAITS_FOR_THE_MOUSE_TO_REST_MS = 160;
const SETTLED_MS = 60;
const KEY_CODES = { Tab: 9, Enter: 13, Escape: 27, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Delete: 46 };
const SHIFT = 8, CMD = 4;
const design = pageOf('Free design', `
<h1>Free design</h1><p id="intro">An image keeps <b>files and settings</b> for the start of a container.</p>
<h2>Storage</h2><div class="grid"><div class="box" data-comment="Volume"><p>A folder on the host.</p></div><div class="box" data-comment="Bind mount"><p>A path that you choose.</p></div></div>
<h2>Notes</h2><ul id="notes"><li>First item. See <a href="#intro">the start</a>.</li><li>Second item.</li></ul>
<table><tr><th>Tag</th><td>moves</td></tr><tr><th>Digest</th><td>stays</td></tr></table>
`, { head: '<style>.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; } .box { border: 1px solid var(--line); border-radius: 10px; padding: 14px; }</style>', header: '', course: false });
const narrowDrawings = pageOf('Narrow drawings', `
<figure id="narrow"><p class="mk-label">A drawing in the middle of a wide card</p><svg viewBox="0 0 300 200"><g data-comment="First"><rect x="10" y="10" width="280" height="60"/></g><g data-comment="Second"><rect x="10" y="120" width="280" height="60"/></g></svg></figure>
<doc-machine name="narrow" label="A machine in the middle of a wide card"><script type="text/plain">
machine narrow initial on
state on
state off
| on | off |
on -stop-> off : stop
</script></doc-machine>`, { course: false });

describe('feedback on any element of a page', { skip }, () => {
  let folder, page;
  const js = (value) => JSON.stringify(value);
  const run = (code) => page.run(code);
  const mouse = (type, [x, y], more = {}) => page.send('Input.dispatchMouseEvent', { type, x, y, ...more });
  const click = async (at) => { await mouse('mouseMoved', at); for (const type of ['mousePressed', 'mouseReleased']) await mouse(type, at, { button: 'left', clickCount: 1 }); await page.passes(SETTLED_MS); };
  const drag = async (from, to) => { await mouse('mouseMoved', from); await mouse('mousePressed', from, { button: 'left', buttons: 1, clickCount: 1 }); for (const part of [0.3, 0.7, 1]) await mouse('mouseMoved', from.map((v, i) => v + (to[i] - v) * part), { button: 'left', buttons: 1 }); await mouse('mouseReleased', to, { button: 'left', clickCount: 1 }); await page.passes(120); };
  const clickWith = async (modifiers, at) => { for (const type of ['mousePressed', 'mouseReleased']) await mouse(type, at, { button: 'left', clickCount: 1, modifiers }); await page.passes(SETTLED_MS); };
  const press = async (key, modifiers = 0) => { for (const type of [key === 'Enter' ? 'keyDown' : 'rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key, ...(key === 'Enter' && type === 'keyDown' && { text: '\r' }), windowsVirtualKeyCode: KEY_CODES[key] ?? key.charCodeAt(0), modifiers }); await page.passes(SETTLED_MS); };
  const hold = async (key, act) => { const code = { Meta: 91, Shift: 16 }[key], send = (type, modifiers) => page.send('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: code, modifiers }); await send('rawKeyDown', key === 'Meta' ? CMD : SHIFT); await act(); await send('keyUp', 0); await page.passes(SETTLED_MS); };
  const pick = (...selectors) => hold('Meta', async () => { for (const s of selectors) await clickWith(CMD, await spot(s)); });
  const type = (text) => page.send('Input.insertText', { text });
  const spot = (selector) => run(`(() => { const e = document.querySelector(${js(selector)}); const r = document.createRange(); r.selectNodeContents(e); const box = e.closest('svg, button, [data-comment]') === e || e.closest('svg') ? e.getBoundingClientRect() : r.getClientRects()[0]; return [box.left + Math.min(12, box.width / 2), box.top + box.height / 2]; })()`);
  const see = async (selector) => { await run(`document.querySelector(${js(selector)}).scrollIntoView({ block: 'center' })`); await page.passes(SETTLED_MS); };
  const hover = async (selector) => { await see(selector); await mouse('mouseMoved', await spot(selector)); await page.passes(PLUS_WAITS_FOR_THE_MOUSE_TO_REST_MS); };
  const until = (code) => untilIn(page, code);
  const plusShown = () => run("document.querySelector('.nw-plus').classList.contains('show')");
  const mouseLeavesTheWindow = () => run("document.documentElement.dispatchEvent(new PointerEvent('pointerleave')); true");
  const plusComesTo = async (selector) => { await see(selector); await mouseLeavesTheWindow(); await mouse('mouseMoved', await spot(selector)); assert.ok(await until("document.querySelector('.nw-plus').classList.contains('show')"), `no "+" at ${selector}`); };
  const openOn = async (selector) => { await plusComesTo(selector); await click(await spot('.nw-plus')); };
  const trayIsUp = () => until("document.querySelector('.nw-tray')?.hidden === false");
  const savedWith = async (text) => assert.ok(await until(`Object.values(localStorage).some((value) => value.includes(${js(text)}))`), `"${text}" is not saved`);
  const reload = async () => { await run('window.stale = true'); await page.send('Page.reload'); await landed(page, 'the page after a reload'); };
  const path = () => run("document.querySelector('.nw-pop.feedback .nw-path')?.textContent ?? null");
  const act = async (n) => click(await spot(`.nw-sign:nth-child(${n})`));
  const button = (text) => run(`(() => { const b = [...document.querySelectorAll('.nw-pop button, .nw-hint button')].find((x) => x.textContent === ${js(text)}); b.click(); return true; })()`);
  const done = () => run("document.querySelector('.nw-tray .primary').click()");
  const places = () => run("[...document.querySelectorAll('.nw-tag.bead .nw-place')].map((words) => [...words.children].map((word) => word.textContent).join(' '))");
  const response = async () => { await run("document.querySelector('.nw-respond').click()"); const text = await run("document.querySelector('.nw-sheet pre').textContent"); await press('Escape'); return text; };
  const focused = () => run("(() => { const e = document.activeElement; return e.closest('.nw-tag, .nw-sign') ? 'button ' + e.getAttribute('aria-label') : e.closest('[data-nw-t]')?.dataset.nwT ?? e.tagName; })()");
  const box = (selector) => run(`(() => { const r = document.querySelector(${js(selector)}).getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, height: r.height }; })()`);
  const load = async (file, [width, height] = [1200, 900]) => {
    await forgetWhatThePageSaved(page);
    await visit(page, pathToFileURL(join(folder, 'lessons', file)).href, [width, height]);
    await mouse('mouseMoved', [1, 1]); await page.passes(SETTLED_MS);
  };

  before(async () => {
    folder = workspace('feedback-');
    writeFileSync(join(folder, 'lessons/design.html'), design);
    writeFileSync(join(folder, 'lessons/narrow.html'), narrowDrawings);
    writeFileSync(join(folder, 'lessons/russian.html'), design.replace('lang="en"', 'lang="ru"'));
    page = await open(pathToFileURL(join(folder, 'lessons/design.html')).href, folder, 'document.documentElement.dataset.nwReady', '1200,900');
  });
  after(async () => { await page?.close(); discard(folder); });

  describe('with a mouse', () => {
    beforeEach(() => load('design.html'));

    test('the mouse moves over the page and redraws nothing', async () => {
      await run("window.redrawn = 0; new MutationObserver((all) => { window.redrawn += all.reduce((n, m) => n + m.addedNodes.length + m.removedNodes.length, 0); }).observe(document.body, { childList: true, subtree: true })");
      for (let y = 40; y < 700; y += 12) { await mouse('mouseMoved', [500, y]); if (y % 60 < 12) await page.passes(PLUS_WAITS_FOR_THE_MOUSE_TO_REST_MS); }
      assert.equal(await run('window.redrawn'), 0);
    });

    test('a paragraph, an item, a row, a heading and a named part each open a window that names them', async () => {
      for (const [selector, want] of [['#intro', 'Whole page›Paragraph'], ['#notes li:nth-child(2)', 'Whole page›Notes›List›List item'], ['table tr:nth-child(2)', 'Whole page›Notes›Table›Row'], ['h1', 'Whole page›Heading']]) { await openOn(selector); assert.equal(await path(), want); await press('Escape'); }
      await openOn('[data-comment="Bind mount"] p'); await button('Bind mount'); assert.equal(await path(), 'Whole page›Storage›Bind mount');
    });

    test('the "+" stands left of the text and never on it', async () => {
      await plusComesTo('h2'); const plus = await box('.nw-plus'), heading = await box('h2'); assert.ok(plus.right <= heading.left, JSON.stringify({ plus, heading }));
      await plusComesTo('#intro'); assert.ok((await box('.nw-plus')).right <= (await box('#intro')).left);
      await plusComesTo('[data-comment="Bind mount"] p'); assert.ok((await box('.nw-plus')).left > (await box('[data-comment="Volume"] p')).right - 30);
    });

    test('no choice changes the height or the place of the window, and the window does not cover its element', async () => {
      await openOn('#intro'); const first = await box('.nw-pop'); assert.ok(first.top >= (await box('#intro')).bottom || first.bottom <= (await box('#intro')).top);
      for (let n = 1; n <= 7; n++) { await act(n); assert.deepEqual(await box('.nw-pop'), first, `action ${n}`); }
      await click(await spot('.nw-drop')); assert.deepEqual(await box('.nw-pop'), first, 'Remove');
      assert.equal(await run("[...document.querySelectorAll('.nw-pop button, .nw-pop .nw-say')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent).join()"), '');
    });

    test('the seven silhouettes move only on selection and keep their selection ring after focus leaves', async () => {
      await openOn('#intro');
      const buttons = "document.querySelectorAll('.nw-sign')";
      const moving = "document.querySelector('.nw-signs').getAnimations({ subtree: true }).length";
      const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
      try {
        await motion('no-preference');
        assert.equal(await run("document.querySelectorAll('.nw-sign svg.nw-silhouette[aria-hidden=true]').length"), 7);
        assert.equal(await run(moving), 0);
        for (let i = 0; i < 7; i++) {
          const b = buttons + '[' + i + ']';
          assert.ok(await run(`${b}.click(); ${moving}`) > 0);
          assert.equal(await run(`document.querySelector('.nw-pop textarea').focus(); getComputedStyle(${b}).outlineStyle`), 'solid');
          assert.equal(await run(`${b}.click(); ${moving}`), 0);
        }
        await act(2); await press('Escape');
        assert.equal(await run("document.querySelectorAll('.nw-tag.on .nw-silhouette').length"), 1);
        await click(await spot('.nw-tag.on'));
        assert.equal(await run(moving), 0);
        assert.equal(await run(`${buttons}[1].ariaPressed`), 'true');
        await motion('reduce');
        assert.equal(await run(`${buttons}[5].click(); ${buttons}[6].click(); ${moving}`), 0);
      } finally { await page.send('Emulation.setEmulatedMedia', { features: [] }); }
    });

    test('reasons, a comment and Remove: Remove takes the other actions away and keeps the comment', async () => {
      await openOn('#intro'); await act(1); await button('Simplify it'); await button('Draw it'); await run("document.querySelector('.nw-pop textarea').focus()"); await type('too dense'); await press('Enter'); assert.equal(await path(), null);
      assert.match(await response(), /Place: “An image keeps.*\n.*\nAction: Explain again: use simpler words; show it as a picture\nComment:\n```text\ntoo dense\n```\n/);
      await click(await spot('.nw-tag.on')); await click(await spot('.nw-drop')); await button('I know this'); await press('Escape');
      const text = await response(); assert.match(text, /Action: Remove: I know this\nComment:\n```text\ntoo dense\n```\n/); assert.doesNotMatch(text, /Explain again/);
    });

    for (const [file, generic, specific] of [['design.html', 'Too generic', 'Too specific'], ['russian.html', 'Слишком общо', 'Слишком узко']]) for (const width of [1200, 320]) for (const [font, family] of [['the font of the system', ''], ['a wide font', WIDE_FONT]]) test(`each reason has a hint and fits its button, and "${generic}" and "${specific}" reach the agent, at ${width} px in ${font}`, async () => {
      await load(file, [width, 900]); await setFont(page, family); if (width < 640) { await click(await spot('#intro')); await click(await spot('#intro')); } else await openOn('#intro'); await act(1);
      const reasons = await run("[...document.querySelectorAll('.nw-chips button')].map((b) => [b.textContent, !!b.title && b.title !== 'undefined', b.scrollWidth <= b.clientWidth && b.scrollHeight <= b.clientHeight])");
      assert.equal(reasons.length, 6); assert.deepEqual(reasons.filter(([, hint, fits]) => !hint || !fits), []);
      assert.ok(await run("document.querySelector('.nw-chips').offsetHeight <= document.querySelector('.nw-slot').clientHeight"));
      await button(generic); await button(specific); await press('Escape');
      assert.match(await response(), /\nAction: Explain again: too generic; too specific\n/);
    });

    test('a mark on a heading covers its section, on the page and in the response, and stops at the next heading', async () => {
      const removed = () => run("[...document.querySelectorAll('main > *')].filter((e) => e.closest('.nw-gone')).map((e) => e.id || e.textContent.trim().slice(0, 7)).join()");
      await openOn('h2'); assert.match(await path(), /Storage \(whole section\)$/); await click(await spot('.nw-drop')); await press('Escape'); await hover('h1');
      assert.equal(await removed(), 's1,A folde'); const [frame, grid, next] = [await box('.nw-layer .nw-tint'), await box('.grid'), await box('#s2')];
      assert.ok(frame.top <= (await box('#s1')).top && frame.bottom >= grid.bottom && frame.bottom < next.top && frame.left <= grid.left && frame.right >= grid.right, js({ frame, grid, next }));
      assert.match(await response(), /Place: §1 Storage \(the whole section: this heading and everything under it\)\nSource: `<h2>Storage<\/h2>`\nAction: Remove\n/);
      await click(await spot('.nw-tag.on')); await click(await spot('.nw-drop')); await run("document.querySelector('.nw-pop textarea').focus()"); await type('too long'); await press('Enter'); assert.equal(await removed(), '');
      assert.match(await response(), /Place: §1 Storage \(the whole section: this heading and everything under it\)\nSource: `<h2>Storage<\/h2>`\nComment:\n```text\ntoo long\n```\n/);
    });

    test('a mark on a block that holds others says that it covers them, and a mark on a plain paragraph does not', async () => {
      await openOn('#notes li'); await button('List'); await click(await spot('.nw-drop')); await press('Escape'); await openOn('#intro'); await click(await spot('.nw-drop')); await press('Escape');
      const text = await response(); assert.match(text, /list “.*” \(with everything inside it\)\n/); assert.match(text, /“An image[^\n]*”\n/);
    });

    test('the text field starts with two lines, grows with the text up to a limit, then scrolls, and the window keeps its place', async () => {
      await run("document.querySelector('#intro').style.marginBottom = '700px'"); await openOn('#intro'); const field = () => run("(() => { const t = document.querySelector('.nw-pop textarea'); return { height: t.offsetHeight, scrolls: t.scrollHeight > t.clientHeight + 1 }; })()");
      const first = await field(), place = await box('.nw-pop'); assert.ok(first.height >= 50 && first.height <= 64, js(first)); const line = 'one more line of the comment that wraps ';
      await type(line.repeat(4)); const grown = await field(); assert.ok(grown.height > first.height && !grown.scrolls, js(grown)); await type(line.repeat(20)); const full = await field(); assert.ok(full.height > grown.height && full.height <= 180 && full.scrolls, js(full));
      const after = await box('.nw-pop'); assert.equal(after.top, place.top); assert.ok(after.bottom <= 900); await run("(() => { const t = document.querySelector('.nw-pop textarea'); t.value = ''; t.dispatchEvent(new Event('input')); })()"); assert.deepEqual(await field(), first);
    });

    test('a window that would leave the screen with a full text field opens at a place where the full field fits', async () => {
      await openOn('#intro'); const { height } = await box('.nw-pop'); await press('Escape'); const ROOM_FOR_TWO_LINES = height + 40;
      await run("for (let after = document.querySelector('#intro').nextElementSibling; after; after = after.nextElementSibling) after.hidden = true; true");
      await run(`document.body.style.paddingTop = ${900 - ROOM_FOR_TWO_LINES} - document.querySelector('#intro').getBoundingClientRect().bottom + 'px'`); await openOn('#intro'); await type('one more line of the comment that wraps '.repeat(20));
      const full = await box('.nw-pop'); assert.ok(full.top >= 0 && full.bottom <= 900, js(full));
    });

    test('the window of a heading stands above it, grows upwards and never covers the section', async () => {
      await run("document.body.style.paddingTop = '640px'"); await openOn('h2'); const place = await box('.nw-pop'), top = (await box('h2')).top; assert.ok(place.bottom <= top); await type('one more line of the comment that wraps '.repeat(20));
      const after = await box('.nw-pop'); assert.equal(after.bottom, place.bottom); assert.ok(after.top < place.top && after.top >= 0, js(after));
    });

    test('Remove is red in both themes, readable, and looks different when it is chosen', async () => {
      for (const value of ['light', 'dark']) {
        await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value }, { name: 'prefers-reduced-motion', value: 'reduce' }] }); await load('design.html'); await openOn('#intro');
        const look = () => run("(() => { const s = getComputedStyle(document.querySelector('.nw-drop')); const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); const rgb = (v) => { c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); }; const light = (v) => rgb(v).map((x) => x / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((n, x, i) => n + x * [0.2126, 0.7152, 0.0722][i], 0); const [a, b] = [light(s.color), light(s.backgroundColor)].sort((p, q) => q - p); return { contrast: (a + 0.05) / (b + 0.05), text: rgb(s.color), ground: rgb(s.backgroundColor), lid: getComputedStyle(document.querySelector('.nw-drop .nw-lid')).transform }; })()");
        const red = ([r, g, b]) => r > g + 60 && r > b + 60; const rest = await look(); assert.ok(red(rest.text) && rest.contrast >= 4.5, value + js(rest));
        await click(await spot('.nw-drop')); await hover('h1'); const chosen = await look(); assert.ok(red(chosen.ground) && chosen.contrast >= 4.5 && chosen.lid !== rest.lid, value + js(chosen)); await press('Escape');
      }
      await page.send('Emulation.setEmulatedMedia', { features: [] });
    });

    test('an analogy takes a second element', async () => {
      await openOn('#notes li:nth-child(2)'); await act(6); await button('Choose what to compare it with'); assert.equal(await path(), null);
      await hover('#intro'); assert.ok(await until("document.querySelectorAll('.nw-tint').length === 2"), 'the mark, and the element under the mouse'); await click(await spot('#intro')); assert.match(await run("document.querySelector('.nw-pair').textContent"), /Compared with: Paragraph/); await press('Escape');
      assert.match(await response(), /Place: §2 Notes › item “Second item\.”\n.*\nAction: Show similar\nWith: “An image keeps.*\nSource: `id="intro"`\n/);
    });

    test('a link is reached from the window of its paragraph, and a click on it still follows it', async () => {
      await openOn('#notes li'); assert.match(await run("document.querySelectorAll('.nw-pop .nw-path')[1].textContent"), /^More exact:Link «the start»$/); await button('Link «the start»'); assert.match(await path(), /List item›Link «the start»$/); await press('Escape');
      await click(await spot('#notes a')); assert.equal(await run('location.hash'), '#intro'); assert.equal(await path(), null);
    });

    test('a selected phrase takes whole words across bold text, keeps its mark after a reload, and goes away without one', async () => {
      const select = "(() => { const p = document.querySelector('#intro'); const r = document.createRange(); r.setStart(p.firstChild, 4); r.setEnd(p.querySelector('b').firstChild, 3); getSelection().removeAllRanges(); getSelection().addRange(r); })()";
      const before = await run("document.querySelector('#intro').textContent");
      const offered = () => until("!!document.querySelector('.nw-take')");
      await run(select); assert.ok(await offered()); assert.equal(await run('getSelection().toString()'), 'mage keeps fil'); await click(await spot('.nw-take')); assert.match(await path(), /Paragraph›«image keeps files»$/); await press('Escape');
      assert.equal(await run("document.querySelectorAll('.nw-phrase').length"), 0); assert.equal(await run("document.querySelector('#intro').textContent"), before);
      await run(select); assert.ok(await offered()); await click(await spot('.nw-take')); await act(4); await press('Escape'); await savedWith('image keeps files');
      await reload(); assert.equal(await run("document.querySelector('.nw-phrase')?.textContent"), 'image keeps files'); assert.equal(await run("document.querySelector('#intro').textContent"), before);
      assert.match(await response(), /Place: “An image.*” › phrase “image keeps files”\n.*\nAction: Give an example\n/);
    });

    test('the cross on a mark shows on hover, asks in a dialog, Esc keeps the mark and Enter clears all of it', async () => {
      const cross = () => run("getComputedStyle(document.querySelector('.nw-x')).opacity"), kept = () => run("document.querySelectorAll('.nw-tag.on').length"), dialog = () => run("document.querySelector('dialog.nw-ask')?.innerText ?? null");
      await openOn('#intro'); await act(2); await run("document.querySelector('.nw-pop textarea').focus()"); await type('Too long'); await press('Enter'); await mouse('mouseMoved', [600, 700]); await page.passes(SETTLED_MS); assert.equal(await cross(), '0');
      await mouse('mouseMoved', await spot('.nw-tag.on')); assert.ok(await until("getComputedStyle(document.querySelector('.nw-x')).opacity === '1'"));
      await click(await spot('.nw-x')); assert.match(await dialog(), /Clear this remark\?[\s\S]*Deeper[\s\S]*Too long/); await press('Escape'); assert.equal(await dialog(), null); assert.equal(await kept(), 1);
      await mouse('mouseMoved', await spot('.nw-tag.on')); await click(await spot('.nw-x')); await press('Enter'); assert.ok(await until("!document.querySelector('dialog.nw-ask') && document.querySelectorAll('.nw-tag.on').length === 0")); assert.doesNotMatch(await response(), /Too long|Go deeper/);
    });

    test('a selection over blocks that stand together gives the group one frame and one circle, a reload keeps them and the cross clears them', async () => {
      await run("(() => { const r = document.createRange(); r.setStart(document.querySelector('#notes li').firstChild, 3); r.setEnd(document.querySelector('table td').firstChild, 2); getSelection().removeAllRanges(); getSelection().addRange(r); })()"); assert.ok(await trayIsUp());
      const frame = await box('.nw-tint.whole'), text = await box('#notes'); assert.ok(frame.left < text.left && frame.top < text.top);
      await done(); assert.match(await path(), /Group · 2 blocks$/); await type('Join these'); await press('Enter');
      assert.equal(await run("document.querySelectorAll('.nw-tag.on').length"), 1);
      await savedWith('Join these'); await reload();
      assert.equal(await run("document.querySelectorAll('.nw-tag.on').length"), 1); await mouse('mouseMoved', await spot('.nw-tag.on')); assert.ok(await until("getComputedStyle(document.querySelector('.nw-x')).opacity === '1'")); await click(await spot('.nw-x')); await press('Enter'); assert.ok(await until("document.querySelectorAll('.nw-tag.on, .nw-group').length === 0"));
    });

    test('the blocks of a group with another block between them get a frame and a capsule with the words of its place each', async () => {
      await pick('#intro', '#notes li:nth-child(2)'); await act(2); await press('Escape');
      assert.ok(await until("document.querySelectorAll('.nw-tint.whole').length === 2")); assert.deepEqual(await places(), ['1 of 2', '2 of 2']);
    });

    test('a hand on the capsule of one place lights every place of the group, and each capsule opens the same window', async () => {
      await pick('#intro', 'table tr:nth-child(2)'); await type('Say it once'); await press('Enter'); await mouse('mouseMoved', [1, 1]);
      const first = await box('.nw-tag.bead');
      assert.equal(await run("document.querySelectorAll('.nw-tint.lit').length"), 0); await mouse('mouseMoved', [first.left + 12, first.top + 20]); await page.passes(SETTLED_MS); assert.equal(await run("document.querySelectorAll('.nw-tint.lit').length"), 2);
      await run("[...document.querySelectorAll('.nw-tag.bead')].at(-1).click()"); assert.equal(await run("document.querySelector('.nw-pop textarea').value"), 'Say it once');
    });

    test('the window of a group lists its places, goes to one, and leaves one out with the comment kept', async () => {
      await pick('#intro', '#notes li:nth-child(2)'); await type('Say it once'); await run("document.querySelector('#notes').style.marginTop = '1600px'"); await page.passes(SETTLED_MS);
      const names = () => run("[...document.querySelectorAll('.nw-parts li')].map((n) => n.textContent)"); assert.equal((await names()).length, 2);
      await run("document.querySelector('.nw-parts button').click()"); await page.passes(SETTLED_MS); assert.ok((await box('#intro')).top >= 0); await run("document.querySelectorAll('.nw-parts li')[1].querySelector('button').click()"); await page.passes(SETTLED_MS); assert.ok((await box('#notes li:nth-child(2)')).bottom <= 900);
      await run("document.querySelectorAll('.nw-out')[1].click()"); assert.equal(await path(), 'Whole page›Paragraph'); assert.equal(await run("document.querySelector('.nw-pop textarea').value"), 'Say it once');
    });

    test('the row of a place says its title and its kind, and a heading in a block does not run into the text after it', async () => {
      await run("document.querySelector('#notes li').innerHTML = '<h4>Readiness</h4><p>Ready for traffic?</p>'"); await pick('#intro', '#notes li');
      const rows = await run("[...document.querySelectorAll('.nw-member')].map((row) => [row.querySelector('.nw-member-name').textContent, row.querySelector('small').textContent])");
      assert.equal(rows.length, 2); assert.equal(rows[1][0], 'Readiness'); assert.ok(rows.every(([title, kind]) => title && kind), js(rows));
    });

    test('a hand on the row of a place lights that place on the page, and on its cross shows the place that leaves', async () => {
      await pick('#intro', '#notes li'); const lit = () => run("['here', 'out'].map((look) => document.querySelectorAll('.nw-tint.' + look).length)");
      await mouse('mouseMoved', await spot('.nw-member')); await page.passes(SETTLED_MS); assert.deepEqual(await lit(), [1, 0]);
      await mouse('mouseMoved', await spot('.nw-out')); await page.passes(SETTLED_MS); assert.deepEqual(await lit(), [0, 1]);
      await mouse('mouseMoved', [1, 1]); await page.passes(SETTLED_MS); assert.deepEqual(await lit(), [0, 0]);
    });

    test('Delete on the row of a place takes it out of the group, and the comment stays', async () => {
      await pick('#intro', '#notes li'); await type('Say it once'); await run("document.querySelectorAll('.nw-member')[1].focus()"); await press('Delete');
      assert.equal(await path(), 'Whole page›Paragraph'); assert.equal(await run("document.querySelector('.nw-pop textarea').value"), 'Say it once');
    });

    test('with three places, Delete on a row leaves the focus on the row that takes its place, and each row says its number', async () => {
      await pick('#intro', '#notes li', 'table tr:nth-child(2) td'); await run("document.querySelectorAll('.nw-member')[1].focus()"); await press('Delete');
      assert.equal(await run("document.querySelectorAll('.nw-member').length"), 2); assert.equal(await run("document.activeElement === document.querySelectorAll('.nw-member')[1]"), true); assert.match(await run("document.activeElement.getAttribute('aria-label')"), /^2\. /);
    });

    test('the empty place "Add blocks" stands in the window of one block and of a group, and not in the window of the whole page', async () => {
      const free = () => run("[...document.querySelectorAll('.nw-pop .nw-gather .nw-member-name')].map((n) => n.textContent)");
      await openOn('#intro'); assert.deepEqual(await free(), ['Add blocks']); assert.equal(await run("document.querySelectorAll('.nw-member').length"), 0);
      await load('design.html'); await pick('#intro', '#notes li'); assert.deepEqual(await free(), ['Add blocks']);
      await run("[...document.querySelectorAll('.nw-pop .nw-path button')][0].click()"); await page.passes(SETTLED_MS); assert.equal(await path(), 'Whole page'); assert.deepEqual(await free(), []);
    });

    test('the beads fly between the tray and the window and leave nothing behind, and with less motion they do not fly', async () => {
      const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
      const flying = () => run("(() => { document.querySelector('.nw-gather').click(); return document.querySelectorAll('.nw-flying').length; })()"); const left = () => run("document.querySelectorAll('.nw-flying').length");
      await motion('no-preference'); await pick('#intro', '#notes li'); await page.passes(700); assert.equal(await flying(), 2); await page.passes(700); assert.equal(await left(), 0);
      await load('design.html'); await motion('reduce'); await pick('#intro', '#notes li'); assert.equal(await flying(), 0); await motion('');
    });

    test('one more click with the key adds a block to the open window of a group, and the comment stays', async () => {
      await pick('#intro', '#notes li'); assert.match(await path(), /Group · 2 blocks$/); await type('Say it once');
      await run("document.querySelector('table').scrollIntoView({ block: 'end' })"); const cell = await box('table tr:nth-child(2) td'); await hold('Meta', () => clickWith(CMD, [cell.right - 20, cell.top + 20])); assert.match(await path(), /Group · 3 blocks$/); assert.equal(await run("document.querySelector('.nw-pop textarea').value"), 'Say it once');
    });

    test('Shift and a click that end a selection over several blocks open the window when the key goes up', async () => {
      await click(await spot('#intro')); await hold('Shift', async () => { await clickWith(SHIFT, await spot('#notes li')); assert.equal(await path(), null); }); assert.match(await path(), /Group · \d blocks$/); assert.equal(await run('getSelection().isCollapsed'), true);
    });

    test('the button of the window adds a block to a mark that stands, and the comment moves to the group', async () => {
      await openOn('#intro'); await type('Say it once'); await run("document.querySelector('.nw-gather').click()"); await click(await spot('#notes li')); await done(); assert.equal(await run("document.querySelector('.nw-pop textarea').value"), 'Say it once'); await press('Enter');
      const text = await response(); assert.match(text, /2 blocks, one remark for all of them\n(?:.*\n){4}Comment:\n```text\nSay it once\n```\n/); assert.equal(text.match(/Say it once/g).length, 1);
    });

    test('a selection of every item is the list itself, and one that ends at the edge of the next block leaves that block out', async () => {
      await run("(() => { const li = document.querySelectorAll('#notes li'); const r = document.createRange(); r.setStart(li[0].firstChild, 0); r.setEnd(document.querySelector('table th').firstChild, 0); getSelection().removeAllRanges(); getSelection().addRange(r); })()"); assert.ok(await trayIsUp());
      await done(); assert.match(await path(), /List$/);
    });

    test('the frame of a block with no ground of its own keeps clear of its text', async () => {
      await load('0001-image.html'); await run("document.querySelector('#image').open?.(); document.querySelectorAll('.pl-depth button')[1].click()"); await page.passes(SETTLED_MS); await run("(() => { const d = [...document.querySelectorAll('doc-claim ul')].find((x) => x.offsetHeight); d.id = 'facts'; d.focus(); })()"); await press('2'); const frame = await box('.nw-tint.whole'), text = await box('#facts'); assert.ok(frame.left <= text.left - 8 && frame.top <= text.top - 4, JSON.stringify([frame, text]));
    });

    test('marks never overlap, also on a block and on what it holds, a mark has no colored bar at a side, and Reset clears each request and each mark to remove', async () => {
      for (const selector of ['#intro', 'h2', '#notes li', '#notes li:nth-child(2)', 'table tr', '[data-comment="Volume"] p', '[data-comment="Bind mount"] p']) { await openOn(selector); await act(2); await press('Escape'); }
      for (const [marked, holder] of [['Row', 'Table'], ['List item', 'List']]) { await click(await spot(`.nw-tag.on[aria-label^="Remark: ${marked}"]`)); await button(holder); await act(4); await press('Escape'); }
      const marks = await run("[...document.querySelectorAll('.nw-tag.on')].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width]; })"); assert.equal(marks.length, 9);
      for (const [i, a] of marks.entries()) for (const b of marks.slice(i + 1)) assert.ok(Math.abs(a[0] - b[0]) >= a[2] || Math.abs(a[1] - b[1]) >= a[2], `${a} overlaps ${b}`);
      assert.deepEqual(await run("[...document.querySelectorAll('.nw-tint')].map((e) => { const s = getComputedStyle(e); return [s.borderLeftWidth === s.borderRightWidth && s.borderLeftWidth === s.borderTopWidth, s.boxShadow]; }).filter(([even, shadow]) => !even || shadow !== 'none')"), []);
      await click(await spot('.nw-tag.on')); await click(await spot('.nw-drop')); await press('Escape'); assert.equal(await run("document.querySelectorAll('.nw-gone').length"), 1);
      await run("document.querySelector('.nw-respond').click()"); await run("(() => { const b = document.querySelector('.nw-sheet .danger'); b.click(); b.click(); })()"); assert.equal(await run("document.querySelectorAll('.nw-tag.on, .nw-tint, .nw-gone').length"), 0);
      assert.doesNotMatch(await response(), /Action:/);
    });
  });

  describe('without a mouse', () => {
    beforeEach(() => load('design.html'));
    const start = async () => { await run("document.querySelector('main').focus()"); await press('Tab', SHIFT); await run("document.querySelector('main').focus()"); };

    test('the arrows walk the elements, a digit marks one, Delete removes it, and Tab goes to its button and on', async () => {
      await start(); await press('ArrowDown'); await press('ArrowDown'); assert.equal(await focused(), 'el:intro');
      await press('3'); assert.equal(await focused(), 'el:intro'); assert.match(await response(), /Place: “An image.*\n.*\nAction: Explain why\n/);
      await run("document.querySelector('#intro').focus()"); await press('Tab'); assert.match(await focused(), /^button Remark: Paragraph: What for$/);
      await press('Tab', SHIFT); assert.equal(await focused(), 'el:intro'); await press('Delete'); const text = await response(); assert.match(text, /Action: Remove\n/); assert.doesNotMatch(text, /Explain why/);
    });

    test('Delete on the circle of a mark asks before it clears, and the focus returns to the element', async () => {
      await run("document.querySelector('#intro').focus()"); await press('Tab'); await press('Tab', SHIFT); await run("document.querySelector('#intro').focus()"); await press('2'); await press('Tab'); await press('Delete');
      assert.equal(await run("document.activeElement.textContent"), 'ClearEnter'); await press('Enter'); assert.ok(await until("document.querySelectorAll('.nw-tag.on').length === 0 && document.activeElement.id === 'intro'"));
    });

    test('Shift with the arrows takes the next blocks into a group and lets them go again', async () => {
      await start(); await run("document.querySelector('#intro').focus()"); await press('ArrowDown', SHIFT); assert.match(await run("document.activeElement.getAttribute('aria-label')"), /Group · 2/);
      await press('ArrowUp', SHIFT); assert.equal(await run("document.activeElement.id"), 'intro'); await press('ArrowDown', SHIFT); await press('3'); assert.match(await response(), /Place: 2 blocks, one remark for all of them\n(?:.*\n){4}Action: Explain why\n/);
    });

    test('left goes to the wider element, right into it, and Enter opens the window on the comment and saves it', async () => {
      await start(); await run("document.querySelector('#notes li').focus()"); await press('ArrowLeft'); assert.equal(await focused(), 'el:notes'); await press('ArrowRight'); assert.match(await focused(), /^at:li/);
      await press('Enter'); assert.equal(await run('document.activeElement.tagName'), 'TEXTAREA'); await type('quick'); await press('Enter'); assert.equal(await path(), null); assert.match(await focused(), /^at:li/);
      assert.match(await response(), /Place: §2 Notes › item “First item\. See the start\.”\n.*\nComment:\n```text\nquick\n```\n/);
    });

    test('Tab stays inside the window, and the arrows move between the actions', async () => {
      await start(); await press('Enter'); await run("document.querySelector('.nw-sign').focus()"); await press('ArrowLeft'); assert.equal(await focused(), 'button Differences'); await press('ArrowRight'); assert.equal(await focused(), 'button Not clear');
      await run("document.querySelector('.nw-pop .primary').focus()"); await press('Tab'); assert.equal(await run("!!document.activeElement.closest('.nw-pop')"), true); await press('Escape'); assert.equal(await focused(), 'lesson');
    });

    test('an arrow stays with the browser, which scrolls the page, and moves no focus for a reader who only clicked', async () => {
      await run("window.addEventListener('keydown', (e) => { window.arrowTaken = e.defaultPrevented; })");
      await click(await spot('#intro')); await press('ArrowDown'); assert.equal(await focused(), 'el:intro'); assert.equal(await run('window.arrowTaken'), false);
    });
  });

  describe('in the outline and the blocks of a lesson', () => {
    beforeEach(async () => { await load('0001-image.html'); await run("document.querySelector('.pl-depth button:last-child').click()"); await page.passes(100); });

    test('a concept, a line of code, a line of a tree, a message and a node each take a mark', async () => {
      for (const [selector, want] of [['#image > .pl-row .pl-claim', /Whole page›Image$/], ['doc-code tr:nth-child(2) .src', /Dockerfile›Code›2$/], ['.tr-row .tr-name', /Tree›/], ['g.msg text', /Diagram›manifest of/], ['doc-flow g.node[data-node="df"] path', /Diagram›Dockerfile$/]]) { await openOn(selector); assert.match(await path(), want, selector); await act(2); await press('Escape'); }
      assert.equal(await run("(() => { const row = document.querySelector('#image > .pl-row'); const { top, bottom } = row.getBoundingClientRect(); const mark = [...document.querySelectorAll('.nw-tint')].find((e) => { const r = e.getBoundingClientRect(); return r.top >= top && r.bottom <= bottom; }); return +getComputedStyle(mark).zIndex > +getComputedStyle(row).zIndex; })()"), true, 'the ground of the row hides its tint');
      const text = await response(); for (const line of ['2 Image is a read-only template', 'Dockerfile:L2', 'tree › /var/lib', 'sequence › cli → reg', 'node “Dockerfile”']) assert.ok(text.includes(line), `${line} is not in ${text}`);
    });

    test('a drag over the line numbers and Shift with a line number each give one mark for the lines, and the response names the range', async () => {
      await see('doc-code'); await drag(await spot('doc-code tr:nth-child(1) .ln'), await spot('doc-code tr:nth-child(3) .ln')); assert.match(await path(), /Lines 1–3$/); await type('Too long'); await press('Enter');
      assert.equal(await run("document.querySelectorAll('.nw-tint.band').length"), 1); assert.match(await response(), /Place: [^\n]*Dockerfile:L1-L3 “[^\n]+ … [^\n]+”\nSource: `id="dockerfile-steps"`\nComment:\n```text\nToo long\n```\n/);
      await see('doc-code'); await click(await spot('doc-code tr:nth-child(2) .src')); await clickWith(SHIFT, await spot('doc-code tr:nth-child(3) .ln')); assert.match(await path(), /Lines 2–3$/);
    });

    test('Shift or Cmd with a click adds and removes parts of a drawing, a link in it stays closed, and Enter opens one window', async () => {
      await see('doc-flow'); await clickWith(SHIFT, await spot('doc-flow g.node[data-node="df"]')); await clickWith(CMD, await spot('doc-flow g.node[data-node="reg"]')); await clickWith(SHIFT, await spot('doc-flow rect.lbl')); assert.equal(await run('location.hash'), ''); assert.equal(await run("document.querySelector('.nw-tray-count').textContent"), '3 blocks');
      await clickWith(SHIFT, await spot('doc-flow rect.lbl')); await press('Enter'); assert.match(await path(), /Group · 2 blocks$/); await type('Swap them'); await press('Enter'); assert.deepEqual(await places(), ['1 of 2', '2 of 2']); assert.equal(await run("document.querySelectorAll('.nw-thread').length"), 0);
      assert.match(await response(), /2 blocks, one remark for all of them\n1\. .*node “Dockerfile”\n.*\n2\. .*node “.+”\n.*\nComment:\n```text\nSwap them\n```\n/);
      await clickWith(SHIFT, await spot('doc-flow g.node[data-node="df"]')); await press('Escape'); assert.equal(await run("document.querySelector('.nw-tray').hidden"), true);
    });

    test('a box drawn over a drawing takes what it holds, and a click on a node still goes to its concept and opens no window', async () => {
      await see('doc-flow'); const b = await box('doc-flow .fig-frame svg'); await drag([b.left + 2, b.top + 2], [b.right - 2, b.bottom - 2]); assert.match(await path(), /Group · \d+ blocks$/); assert.equal(await run('location.hash'), ''); await press('Escape');
      await see('doc-flow'); await click(await spot('doc-flow g.node[data-node="reg"]')); assert.equal(await run('location.hash'), '#registry'); assert.equal(await path(), null);
    });

    for (const [what, card, frame] of [['a drawing', '#narrow', '.fig-frame'], ['a machine', 'doc-machine', '.mc-fig']]) test(`a box that starts on the empty ground beside ${what} takes the parts that it holds and selects no text`, async () => {
      await load('narrow.html'); await see(card); const ground = await box(`${card} ${frame}`), art = await box(`${card} svg`);
      assert.ok(art.left - ground.left > 40, 'the drawing leaves no empty ground at its side');
      await drag([ground.left + 6, ground.top + 4], [ground.right - 6, ground.bottom - 4]);
      assert.match(await path(), /Group · [23] blocks$/); assert.equal(await run('getSelection().toString()'), '');
    });

    test('a named relation of a drawing takes a mark of its own', async () => {
      await openOn('doc-flow rect.lbl'); await act(1); await press('Escape'); assert.match(await response(), /Place: diagram “Docker: from a text file to a process” › arrow “.+ —.+→ .+”\n.*\nAction: Explain again\n/);
    });

    test('the frame of a group of concepts shows its lower line over the next concept', async () => {
      await run("document.querySelector('.pl-depth button').click()"); await page.passes(400); await see('#image'); await run("document.querySelector('doc-claim > .pl-row').focus()"); await press('Tab'); await press('Tab', SHIFT); await press('ArrowDown', SHIFT); await press('3'); await page.passes(300);
      assert.ok(await run("+getComputedStyle(document.querySelector('.nw-tint.whole')).zIndex > Math.max(...[...document.querySelectorAll('.pl-row')].map((n) => +getComputedStyle(n).zIndex || 0))"));
    });

    test('Enter folds a concept, and Tab on it reaches the feedback', async () => {
      const isOpen = () => run("document.querySelector('#image').classList.contains('open')"); await run("document.querySelector('#image > .pl-row').focus()"); const was = await isOpen(); await press('Tab'); assert.equal(await focused(), 'button Remark: Image'); await press('Tab', SHIFT); await press('Enter'); assert.equal(await isOpen(), !was);
    });

    test('a click outside an open window only closes it', async () => {
      await openOn('#image li'); const was = await run("document.querySelector('#image').classList.contains('open')"); const at = await spot('#image > .pl-row .pl-claim'); await click(at); assert.equal(await path(), null); assert.equal(await run("document.querySelector('#image').classList.contains('open')"), was);
    });
  });

  describe('on a phone', () => {
    const phone = [375, 760];

    test('one tap marks the place, a second tap opens a sheet under the element', async () => {
      await load('design.html', phone); assert.match(await run("document.querySelector('.nw-hint').textContent"), /second tap/);
      await click(await spot('#intro')); assert.equal(await path(), null); assert.equal(await plusShown(), true); assert.equal(await run("document.querySelector('.nw-hint')"), null);
      await click(await spot('#intro')); assert.equal(await path(), 'Whole page›Paragraph'); assert.ok((await box('#intro')).bottom <= (await box('.nw-pop')).top);
      const first = await box('.nw-pop'); for (const n of [1, 6]) { await act(n); assert.deepEqual(await box('.nw-pop'), first); }
      assert.equal(await run("[...document.querySelectorAll('.nw-pop :is(.nw-sign, .nw-chips button, .nw-drop, .primary)')].filter((b) => b.offsetHeight < 44).length"), 0);
    });

    test('a tap on a folded concept opens it and offers the circle in the right column, clear of the text', async () => {
      await load('0001-image.html', phone); await see('#image > .pl-row'); await click(await spot('#image > .pl-row .pl-claim')); assert.equal(await run("document.querySelector('#image').classList.contains('open')"), true); assert.equal(await plusShown(), true);
      assert.ok((await box('.nw-plus')).left >= (await box('main')).right); await click(await spot('.nw-plus')); assert.equal(await path(), 'Whole page›Image'); assert.equal(await run('document.documentElement.scrollWidth <= innerWidth'), true);
    });
  });
});
