import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { open } from './browser.mjs';
import { forgetWhatThePageSaved, until as untilIn, visit } from './browser.mjs';
import { skip } from './chrome-starts.mjs';
import { discard, pageOf, pageWithDek, workspace } from './workspace.mjs';

const PAGE_READS_A_SELECTION_AFTER_MS = 120;
const SETTLED_MS = 60;
const SHIFT = 8, CMD = 4;
const WIDE = [1200, 900], PHONE = [390, 800];
const KEYS = {
  Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' },
  Escape: { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 },
  Delete: { key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46 },
  Tab: { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 },
  Space: { key: ' ', code: 'Space', windowsVirtualKeyCode: 32 },
  ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 },
  NextPlace: { key: ']', code: 'BracketRight', windowsVirtualKeyCode: 221 },
  PlaceBefore: { key: '[', code: 'BracketLeft', windowsVirtualKeyCode: 219 },
  NextPlaceOnARussianKeyboard: { key: 'ъ', code: 'BracketRight', windowsVirtualKeyCode: 221 },
};
const lesson = (lang, [first, second, third, far, folded, last, question, filler]) => pageOf('Groups', `
<h1>Groups</h1><p id="a">${first}</p><p id="b">${second}</p><p id="c">${third}</p>
<p class="far">${filler}</p><p id="d">${far}</p><details id="fold" open><summary>${question}</summary><p id="e">${folded}</p></details>
<p class="far">${filler}</p><p id="f">${last}</p>
`, { lang, head: '<style>.far { height: 700px; } #c { margin-top: 80px; }</style>', header: '', course: false });
const english = lesson('en', ['Alpha is the first block.', 'Beta is the second block.', 'Gamma is the third block.', 'Delta stands far below.', 'Epsilon stands in a block that folds.', 'Zeta is the last block.', 'Why does it fold?', 'A tall block that stands between.']);
const russian = lesson('ru', ['Альфа — первый блок.', 'Бета — второй блок.', 'Гамма — третий блок.', 'Дельта стоит далеко внизу.', 'Эпсилон стоит в блоке, который сворачивается.', 'Дзета — последний блок.', 'Почему он сворачивается?', 'Высокий блок, который стоит между ними.']);

describe('one remark for several blocks of a page', { skip }, () => {
  let folder, page;
  const js = (value) => JSON.stringify(value);
  const run = (code) => page.run(code);
  const until = (code) => untilIn(page, code);
  const mouse = (type, [x, y], more = {}) => page.send('Input.dispatchMouseEvent', { type, x, y, ...more });
  const click = async (at, modifiers = 0) => {
    await mouse('mouseMoved', at, { modifiers });
    for (const type of ['mousePressed', 'mouseReleased']) await mouse(type, at, { button: 'left', clickCount: 1, modifiers });
    await page.passes(SETTLED_MS);
  };
  const press = async (name, modifiers = 0) => {
    const { text, ...key } = KEYS[name];
    await page.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', ...(text && { text }), ...key, modifiers });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key, modifiers });
    await page.passes(SETTLED_MS);
  };
  const keyOfCmd = (type, modifiers) => page.send('Input.dispatchKeyEvent', { type, key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers });
  const holdCmd = async (act) => {
    await keyOfCmd('rawKeyDown', CMD);
    await act();
    await keyOfCmd('keyUp', 0);
    await page.passes(SETTLED_MS);
  };
  const spot = (selector) => run(`(() => { const e = document.querySelector(${js(selector)}); const r = document.createRange(); r.selectNodeContents(e); const box = e.closest('svg, button') ? e.getBoundingClientRect() : r.getClientRects()[0]; return [box.left + Math.min(12, box.width / 2), box.top + box.height / 2]; })()`);
  const see = async (selector) => {
    await run(`document.querySelector(${js(selector)}).scrollIntoView({ block: 'center' })`);
    await page.passes(SETTLED_MS);
  };
  const clickOn = async (selector, modifiers) => {
    await see(selector);
    await click(await spot(selector), modifiers);
  };
  const box = (selector) => run(`(() => { const r = document.querySelector(${js(selector)}).getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; })()`);
  const inView = async (selector) => {
    const { top, bottom } = await box(selector);
    return bottom > 0 && top < await run('innerHeight');
  };
  const type = (text) => page.send('Input.insertText', { text });
  const path = () => run("document.querySelector('.nw-pop.feedback .nw-path')?.textContent ?? null");
  const trayIsUp = () => run("!!document.querySelector('.nw-tray') && !document.querySelector('.nw-tray').hidden");
  const count = () => run("document.querySelector('.nw-tray-count').textContent");
  const hint = () => run("document.querySelector('.nw-tray-hint').textContent");
  const beads = () => run("[...document.querySelectorAll('.nw-tray .nw-tray-bead')].map((bead) => bead.textContent)");
  const trayButton = (label) => run(`[...document.querySelectorAll('.nw-tray-acts button')].find((button) => button.firstChild.textContent === ${js(label)}).click()`);
  const places = () => run("[...document.querySelectorAll('.nw-tag.bead .nw-place')].map((words) => [...words.children].map((word) => word.textContent).join(' '))");
  const placeInFocus = () => run("[...(document.activeElement.querySelector('.nw-place')?.children ?? [])].map((word) => word.textContent).join(' ')");
  const capsule = (n) => `.nw-tag.bead:nth-child(${n} of .nw-tag.bead)`;
  const rulerIsUp = () => run("!!document.querySelector('.nw-ruler') && getComputedStyle(document.querySelector('.nw-ruler')).display !== 'none'");
  const select = async (from, to) => {
    await run(`(() => { const range = document.createRange(); range.setStart(document.querySelector(${js(from)}).firstChild, 2); range.setEnd(document.querySelector(${js(to)}).firstChild, 5); getSelection().removeAllRanges(); getSelection().addRange(range); })()`);
    assert.ok(await until("document.querySelector('.nw-tray')?.hidden === false"), `the selection from ${from} to ${to} puts no tray up`);
  };
  const response = async () => {
    await run("document.querySelector('.nw-respond').click()");
    const text = await run("document.querySelector('.nw-sheet pre').textContent");
    await press('Escape');
    return text;
  };
  const load = async (file, [width, height] = WIDE) => {
    await page.send('Emulation.setEmulatedMedia', { media: '' });
    await forgetWhatThePageSaved(page);
    await visit(page, pathToFileURL(join(folder, 'lessons', file)).href, [width, height]);
    await mouse('mouseMoved', [1, 1]);
    await page.passes(SETTLED_MS);
  };
  const group = async (...selectors) => {
    await holdCmd(async () => {
      for (const selector of selectors) await clickOn(selector, CMD);
    });
  };
  const remark = async (text, ...selectors) => {
    await group(...selectors);
    await type(text);
    await press('Enter');
    await mouse('mouseMoved', [600, 2]);
    await page.passes(SETTLED_MS);
  };
  const plusComesTo = async (selector) => {
    await see(selector);
    await run("document.documentElement.dispatchEvent(new PointerEvent('pointerleave')); true");
    await mouse('mouseMoved', await spot(selector));
    assert.ok(await until("document.querySelector('.nw-plus').classList.contains('show')"), `no "+" at ${selector}`);
  };
  const openWindowOn = async (selector) => {
    await plusComesTo(selector);
    await click(await spot('.nw-plus'));
  };

  before(async () => {
    folder = workspace('groups-');
    writeFileSync(join(folder, 'lessons/groups.html'), english);
    writeFileSync(join(folder, 'lessons/groups-ru.html'), russian);
    writeFileSync(join(folder, 'lessons/header.html'), pageWithDek('Header', '<p id="a">Alpha is the first block.</p>'));
    page = await open(pathToFileURL(join(folder, 'lessons/groups.html')).href, folder, 'document.documentElement.dataset.nwReady', WIDE.join(','));
  });
  after(async () => {
    await page?.close();
    discard(folder);
  });

  describe('the tray while the reader chooses', () => {
    test('a click with a key puts the tray up, and no button follows the last block', async () => {
      await load('groups.html');
      assert.equal(await trayIsUp(), false);
      await keyOfCmd('rawKeyDown', CMD);
      await clickOn('#a', CMD);
      assert.equal(await trayIsUp(), true);
      assert.equal(await count(), '1 block');
      assert.match(await hint(), /Release the key to write\.$/);
      assert.equal(await run("document.querySelectorAll('.nw-take').length"), 0);
      await keyOfCmd('keyUp', 0);
    });

    test('the tray goes away and the window of the group opens when the key goes up', async () => {
      await load('groups.html');
      await holdCmd(async () => {
        await clickOn('#a', CMD);
        await clickOn('#d', CMD);
        assert.equal(await path(), null);
        assert.equal(await trayIsUp(), true);
      });
      assert.match(await path(), /Group · 2 blocks$/);
      assert.equal(await trayIsUp(), false);
    });

    test('the button of the window puts the tray up, and plain clicks add and remove blocks under it', async () => {
      await load('groups.html');
      await openWindowOn('#a');
      await run("document.querySelector('.nw-gather').click()");
      assert.equal(await trayIsUp(), true);
      assert.equal(await count(), '1 block');
      assert.equal(await hint(), 'Click a block to add it. Click it again to remove it.');
      await clickOn('#d');
      assert.equal(await count(), '2 blocks');
      await clickOn('#d');
      assert.equal(await count(), '1 block');
      assert.equal(await run("document.querySelectorAll('.nw-hint').length"), 0);
    });

    test('Shift and Space put the tray up from the keyboard', async () => {
      await load('groups.html');
      await press('Tab');
      await press('ArrowDown');
      await press('ArrowDown');
      await press('Space', SHIFT);
      assert.equal(await trayIsUp(), true);
      assert.equal(await count(), '1 block');
      assert.equal(await hint(), 'Shift + Space adds or removes the block in focus.');
      await press('ArrowDown');
      await press('ArrowDown');
      await press('Space', SHIFT);
      assert.deepEqual(await beads(), ['1', '2']);
      await press('Enter');
      assert.match(await path(), /Group · 2 blocks$/);
    });

    test('a selection of text over several blocks puts the tray up and stays selected', async () => {
      await load('groups.html');
      await select('#a', '#c');
      assert.equal(await trayIsUp(), true);
      assert.equal(await count(), '3 blocks');
      assert.equal(await hint(), 'The selected blocks take one remark.');
      assert.equal(await run('getSelection().toString().length > 20'), true);
      assert.equal(await run("document.querySelectorAll('.nw-take').length"), 0);
    });

    test('a selection of text over the blocks above the main part of the page puts the tray up too', async () => {
      await load('header.html');
      await select('body > header h1', 'body > header .dek');
      assert.equal(await count(), '2 blocks');
      await run('getSelection().removeAllRanges()');
      assert.ok(await until("document.querySelector('.nw-tray').hidden"));
      await select('body > header .dek', '#a');
      assert.equal(await count(), '2 blocks');
    });

    test('a drag of the "+" and a box over a drawing put the tray up while the mouse button is down', async () => {
      await load('groups.html');
      await plusComesTo('#a');
      const plus = await spot('.nw-plus'), below = [plus[0], (await spot('#b'))[1]];
      await mouse('mousePressed', plus, { button: 'left', buttons: 1, clickCount: 1 });
      await mouse('mouseMoved', [plus[0], plus[1] + 8], { button: 'left', buttons: 1 });
      await mouse('mouseMoved', below, { button: 'left', buttons: 1 });
      assert.equal(await trayIsUp(), true);
      assert.equal(await count(), '2 blocks');
      assert.equal(await hint(), 'Release the mouse button to write.');
      await mouse('mouseReleased', below, { button: 'left', clickCount: 1 });
      await page.passes(120);
      assert.equal(await trayIsUp(), false);
      assert.match(await path(), /Group · 2 blocks$/);

      await load('0001-image.html');
      await see('doc-flow');
      const drawing = await box('doc-flow .fig-frame svg'), from = [drawing.left + 2, drawing.top + 2], to = [drawing.right - 2, drawing.bottom - 2];
      await mouse('mouseMoved', from);
      await mouse('mousePressed', from, { button: 'left', buttons: 1, clickCount: 1 });
      await mouse('mouseMoved', [from[0] + 40, from[1] + 40], { button: 'left', buttons: 1 });
      await mouse('mouseMoved', to, { button: 'left', buttons: 1 });
      assert.equal(await trayIsUp(), true);
      assert.match(await count(), /^\d+ blocks$/);
      await mouse('mouseReleased', to, { button: 'left', clickCount: 1 });
      await page.passes(120);
      assert.equal(await trayIsUp(), false);
    });

    test('the tray keeps its place and the places of its buttons while blocks come and go, and stays clear of the response button', async () => {
      await load('groups.html');
      await keyOfCmd('rawKeyDown', CMD);
      await clickOn('#a', CMD);
      const parts = ['.nw-tray', '.nw-tray-count', '.nw-tray-beads', '.nw-tray-acts button:first-child', '.nw-tray-acts .primary'];
      const seats = async () => Promise.all(parts.map(box));
      const first = await seats();
      for (const selector of ['#d', '#f', '#c', '#a', '#d']) {
        await clickOn(selector, CMD);
        assert.deepEqual(await seats(), first, `the tray moved after ${selector}`);
      }
      const tray = first[0], respond = await box('.nw-respond');
      assert.ok(tray.right < respond.left || tray.bottom < respond.top, js({ tray, respond }));
      assert.ok(Math.abs((tray.left + tray.right) / 2 - WIDE[0] / 2) <= 1 && tray.bottom > WIDE[1] - 40, js(tray));
      await keyOfCmd('keyUp', 0);
    });

    test('the last block of a page can stand over the tray in a narrow window, where the tray stands over the response button', async () => {
      await load('groups.html', [760, 900]);
      await keyOfCmd('rawKeyDown', CMD);
      await clickOn('#a', CMD);
      await run('scrollTo(0, document.documentElement.scrollHeight)');
      await page.passes(SETTLED_MS);
      const tray = await box('.nw-tray'), respond = await box('.nw-respond'), last = await box('#f');
      assert.ok(tray.bottom < respond.top, js({ tray, respond }));
      assert.ok(last.bottom < tray.top, js({ last, tray }));
      await keyOfCmd('keyUp', 0);
    });

    test('the tray says the count of blocks in words, with the plural forms of English and of Russian, and tells a screen reader', async () => {
      const counts = async (file) => {
        await load(file);
        const seen = [];
        await keyOfCmd('rawKeyDown', CMD);
        for (const selector of ['#a', '#c', '#d', '#e', '#f']) {
          await clickOn(selector, CMD);
          seen.push(await count());
        }
        const said = await run("document.querySelector('.nw-said').textContent");
        await keyOfCmd('keyUp', 0);
        return { seen, said };
      };
      const en = await counts('groups.html');
      assert.deepEqual(en.seen, ['1 block', '2 blocks', '3 blocks', '4 blocks', '5 blocks']);
      assert.match(en.said, /^Group: 5 blocks\. /);
      const ru = await counts('groups-ru.html');
      assert.deepEqual(ru.seen, ['1 блок', '2 блока', '3 блока', '4 блока', '5 блоков']);
      assert.match(ru.said, /^Группа: 5 блоков\. /);
    });

    test('a bead of the tray goes to its place, and its cross or Delete takes the place out of the group', async () => {
      await load('groups.html');
      await openWindowOn('#a');
      await run("document.querySelector('.nw-gather').click()");
      await clickOn('#d');
      await clickOn('#f');
      assert.deepEqual(await beads(), ['1', '2', '3']);
      assert.deepEqual(await run("[...document.querySelectorAll('.nw-tint .nw-no')].map((no) => no.textContent)"), ['1', '2', '3']);
      assert.match(await run("document.querySelector('.nw-tray-bead').getAttribute('aria-label')"), /^Place 1 of 3: Paragraph: Alpha/);
      await run("document.querySelector('.nw-tray-bead').click()");
      await page.passes(SETTLED_MS);
      assert.equal(await inView('#a'), true);
      assert.equal(await run("document.querySelectorAll('.nw-tint.nw-flash').length"), 1);
      await run("document.querySelectorAll('.nw-tray-out')[1].click()");
      assert.equal(await count(), '2 blocks');
      assert.deepEqual(await beads(), ['1', '2']);
      await run("document.querySelectorAll('.nw-tray-bead')[1].focus()");
      await press('Delete');
      assert.equal(await count(), '1 block');
      assert.equal(await run("document.activeElement.className"), 'nw-tray-bead');
    });

    test('Done and Enter open the window of the group, and Cancel and Esc drop the choice and keep the selected text', async () => {
      await load('groups.html');
      await select('#a', '#c');
      await trayButton('Done');
      assert.match(await path(), /Group · 3 blocks$/);
      await press('Escape');
      await select('#a', '#b');
      await press('Enter');
      assert.match(await path(), /Group · 2 blocks$/);
      await press('Escape');
      for (const drop of [() => trayButton('Cancel'), () => press('Escape')]) {
        await select('#b', '#c');
        assert.equal(await trayIsUp(), true);
        await drop();
        assert.equal(await trayIsUp(), false);
        assert.equal(await path(), null);
        assert.equal(await run('getSelection().isCollapsed'), false);
        assert.equal(await run("document.querySelectorAll('.nw-tint').length"), 0);
        await run('getSelection().removeAllRanges()');
        await page.passes(PAGE_READS_A_SELECTION_AFTER_MS);
      }
    });

    test('Cancel after the button of the window returns to the window that it came from', async () => {
      await load('groups.html');
      await openWindowOn('#a');
      await type('Keep me');
      await run("document.querySelector('.nw-gather').click()");
      await clickOn('#d');
      await trayButton('Cancel');
      assert.equal(await path(), 'Whole page›Paragraph');
      assert.equal(await run("document.querySelector('.nw-pop textarea').value"), 'Keep me');
    });

    test('a click with Cmd after a selection of text adds a block to the selected ones', async () => {
      await load('groups.html');
      await select('#a', '#b');
      assert.equal(await count(), '2 blocks');
      await keyOfCmd('rawKeyDown', CMD);
      await click(await spot('#c'), CMD);
      assert.equal(await count(), '3 blocks');
      await keyOfCmd('keyUp', 0);
      await page.passes(SETTLED_MS);
      assert.match(await path(), /Group · 3 blocks$/);
    });
  });

  describe('the places of a group', () => {
    test('the capsule of a place says in words which place it is, in its text, its name and its tooltip, and shows no bare count', async () => {
      await load('groups.html');
      await group('#a', '#d', '#f');
      await type('Say it once');
      await run("document.querySelectorAll('.nw-sign')[1].click()");
      await press('Enter');
      assert.deepEqual(await places(), ['1 of 3', '2 of 3', '3 of 3']);
      const said = 'One remark for 3 blocks. This is place 3 of 3. Deeper, Comment';
      assert.equal(await run(`document.querySelector(${js(capsule(3))}).getAttribute('aria-label')`), `Remark: ${said}`);
      assert.equal(await run(`document.querySelector(${js(capsule(3))}).title`), said);
      assert.equal(await run(`document.querySelector(${js(capsule(3))}).textContent`), '3of3');
      assert.equal(await run(`document.querySelectorAll(${js(`${capsule(3)} .nw-sign-of svg`)}).length`), 1);
    });

    test('the capsule of a place reads in Russian with the right plural form', async () => {
      await load('groups-ru.html');
      await remark('Одно на все', '#a', '#c', '#d', '#e', '#f');
      assert.deepEqual(await places(), ['1 из 5', '2 из 5', '3 из 5', '4 из 5', '5 из 5']);
      assert.equal(await run(`document.querySelector(${js(capsule(5))}).title`), 'Одно замечание на 5 блоков. Это место 5 из 5. Комментарий');
    });

    test('the hand on a capsule shows two arrows and moves nothing, and an arrow goes to the next place and opens the block that folds it', async () => {
      await load('groups.html');
      await remark('Say it once', '#a', '#e', '#f');
      await run("document.querySelector('#fold').open = false");
      await page.passes(SETTLED_MS);
      assert.deepEqual(await places(), ['1 of 3', '3 of 3']);
      await see('#a');
      const seats = () => run("JSON.stringify([...document.querySelectorAll('main > *, .nw-tag.bead, .nw-tint')].map((n) => { const r = n.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }))");
      const shown = () => run(`getComputedStyle(document.querySelector('.nw-ways')).opacity`);
      const calm = await seats();
      assert.equal(await shown(), '0');
      const first = await box(capsule(1));
      await mouse('mouseMoved', [first.left + first.width / 2, first.top + first.height / 2]);
      assert.ok(await until("getComputedStyle(document.querySelector('.nw-ways')).opacity === '1'"));
      assert.equal(await seats(), calm);
      assert.deepEqual(await run("[...document.querySelectorAll('.nw-ways')[0].children].map((way) => way.getAttribute('aria-label'))"), ['Previous place', 'Next place']);
      await click(await spot('.nw-way.down'));
      assert.equal(await run("document.querySelector('#fold').open"), true);
      assert.equal(await placeInFocus(), '2 of 3');
      const place = await box('#e');
      assert.ok(place.top > 200 && place.bottom < WIDE[1] - 200, js(place));
      assert.equal(await run("document.querySelectorAll('.nw-tint.nw-flash').length"), 1);
    });

    test('the keys [ and ] on a capsule go to the place before and after and around the ends, on a Russian keyboard too', async () => {
      await load('groups.html');
      await remark('Say it once', '#a', '#d', '#f');
      await see('#a');
      await run(`document.querySelector(${js(capsule(1))}).focus()`);
      assert.match(await run("document.activeElement.getAttribute('aria-keyshortcuts')"), /\[ \]/);
      await press('NextPlace');
      assert.equal(await placeInFocus(), '2 of 3');
      assert.equal(await inView('#d'), true);
      await press('NextPlaceOnARussianKeyboard');
      assert.equal(await placeInFocus(), '3 of 3');
      await press('NextPlace');
      assert.equal(await placeInFocus(), '1 of 3');
      assert.equal(await inView('#a'), true);
      await press('PlaceBefore');
      assert.equal(await placeInFocus(), '3 of 3');
      assert.equal(await inView('#f'), true);
    });

    test('a thread joins two places that stand near, far places get fading dots and no line, and the height of the window changes nothing', async () => {
      const drawn = async (size) => {
        await load('groups.html', size);
        await remark('Say it once', '#a', '#c', '#d');
        await see('#a');
        return {
          lines: await run("document.querySelectorAll('.nw-thread path').length"),
          dots: await run("document.querySelectorAll('.nw-thread circle').length"),
          line: await box('.nw-thread path'),
          first: await box(capsule(1)),
          second: await box(capsule(2)),
          third: await box(capsule(3)),
        };
      };
      const { lines, dots, line, first, second, third } = await drawn(WIDE);
      assert.equal(lines, 1);
      assert.ok(line.top >= first.bottom && line.bottom <= second.top && line.left > first.left && line.right < first.right, js({ line, first, second }));
      assert.equal(dots, 6);
      const fading = await run("JSON.stringify([...document.querySelectorAll('.nw-thread circle')].map((dot) => { const r = dot.getBoundingClientRect(); return [Math.round(r.top + r.height / 2), +dot.getAttribute('opacity')]; }))");
      const [below, above] = [JSON.parse(fading).slice(0, 3), JSON.parse(fading).slice(3)];
      assert.ok(below.every(([y], i) => y > second.bottom && y < second.bottom + 30 && (!i || below[i - 1][1] > below[i][1])), js({ below, second }));
      assert.ok(above.every(([y], i) => y < third.top && y > third.top - 30 && (!i || above[i - 1][1] > above[i][1])), js({ above, third }));
      const tall = await drawn([1200, 2400]);
      assert.deepEqual([tall.lines, tall.dots], [1, 6]);
    });

    test('the ruler has one tick for each place while the group is in use, the tick of a place in view is stronger, and a tick goes to its place', async () => {
      await load('groups.html');
      await remark('Say it once', '#a', '#d', '#f');
      await see('#a');
      assert.equal(await rulerIsUp(), false);
      const wide = await run('document.documentElement.scrollWidth');
      const first = await box(capsule(1));
      await mouse('mouseMoved', [first.left + first.width / 2, first.top + first.height / 2]);
      await page.passes(SETTLED_MS);
      assert.equal(await rulerIsUp(), true);
      assert.equal(await run('document.documentElement.scrollWidth'), wide);
      assert.deepEqual(await run("[...document.querySelectorAll('.nw-ruler button')].map((tick) => tick.getAttribute('aria-label'))"), ['Place 1 of 3: Paragraph: Alpha is the first block.', 'Place 2 of 3: Paragraph: Delta stands far below.', 'Place 3 of 3: Paragraph: Zeta is the last block.']);
      assert.deepEqual(await run("[...document.querySelectorAll('.nw-ruler button')].map((tick) => tick.classList.contains('in'))"), [true, false, false]);
      const ticks = await run("JSON.stringify([...document.querySelectorAll('.nw-ruler button')].map((tick) => tick.getBoundingClientRect().top))");
      assert.deepEqual(JSON.parse(ticks), [...JSON.parse(ticks)].sort((a, b) => a - b));
      await mouse('mouseMoved', [600, 2]);
      assert.ok(await until("document.querySelector('.nw-ruler').hidden"), 'the ruler stays after the pointer left the capsule');

      await click([first.left + first.width / 2, first.top + first.height / 2]);
      assert.match(await path(), /Group · 3 blocks$/);
      assert.equal(await rulerIsUp(), true);
      await click(await spot('.nw-ruler button:last-child'));
      assert.equal(await inView('#f'), true);
      assert.deepEqual(await run("[...document.querySelectorAll('.nw-ruler button')].map((tick) => tick.classList.contains('in'))"), [false, false, true]);
      assert.match(await path(), /Group · 3 blocks$/);
      await press('Escape');
      await mouse('mouseMoved', [600, 2]);
      assert.ok(await until("document.querySelector('.nw-ruler').hidden"), 'the ruler stays after the window closed and the pointer left it');

      await page.send('Emulation.setEmulatedMedia', { media: 'print' });
      await run(`document.querySelector(${js(capsule(3))}).focus()`);
      assert.equal(await rulerIsUp(), false);
    });

    test('the ruler stays away from a window that has no free margin at the right, so it covers no text', async () => {
      const narrow = [760, 900];
      await load('groups.html', narrow);
      await remark('Say it once', '#a', '#d', '#f');
      await see('#a');
      assert.ok((await box('main')).right > narrow[0] - 28);
      const first = await box(capsule(1));
      await mouse('mouseMoved', [first.left + first.width / 2, first.top + first.height / 2]);
      await page.passes(SETTLED_MS);
      assert.deepEqual(await places(), ['1 of 3', '2 of 3', '3 of 3']);
      assert.equal(await run("document.querySelectorAll('.nw-tag.bead.lit').length"), 3);
      assert.equal(await rulerIsUp(), false);
    });

    test('the ruler shows the chosen places while the reader still chooses', async () => {
      await load('groups.html');
      await keyOfCmd('rawKeyDown', CMD);
      await clickOn('#a', CMD);
      await clickOn('#f', CMD);
      assert.equal(await rulerIsUp(), true);
      assert.equal(await run("document.querySelectorAll('.nw-ruler button').length"), 2);
      await keyOfCmd('keyUp', 0);
    });

    test('the response for the agent lists the blocks of a group under one remark', async () => {
      await load('groups.html');
      await remark('Say it once', '#a', '#d', '#f');
      assert.match(await response(), /Place: 3 blocks, one remark for all of them\n1\. “Alpha is the first block\.”\n {3}Source: `id="a"`\n2\. “Delta stands far below\.”\n {3}Source: `id="d"`\n3\. “Zeta is the last block\.”\n {3}Source: `id="f"`\nComment:\n```text\nSay it once\n```\n/);
    });
  });

  describe('a group on a phone', () => {
    test('the tray takes the place of the bottom bar on a phone, with Done and Cancel of 44 px', async () => {
      await load('groups.html', PHONE);
      await clickOn('#a');
      await clickOn('#a');
      await run("document.querySelector('.nw-gather').click()");
      await clickOn('#c');
      assert.equal(await count(), '2 blocks');
      assert.equal(await hint(), 'Tap a block to add it. Tap it again to remove it.');
      const tray = await box('.nw-tray');
      assert.deepEqual([tray.left, tray.width, tray.bottom], [0, PHONE[0], PHONE[1]]);
      assert.equal(await run("getComputedStyle(document.querySelector('.nw-bar')).visibility"), 'hidden');
      assert.equal(await run("[...document.querySelectorAll('.nw-tray-acts button')].filter((button) => button.offsetHeight < 44).length"), 0);
      assert.equal(await run("[...document.querySelectorAll('.nw-tray-out')].filter((cross) => getComputedStyle(cross).opacity !== '1' || cross.offsetWidth < 24).length"), 0);
      assert.deepEqual(await run("[...document.querySelectorAll('body *')].filter((n) => n.getBoundingClientRect().right > innerWidth + 1 && !n.closest('svg, .table-wrap')).map((n) => n.className || n.tagName)"), [], 'wider than the phone');
      await trayButton('Done');
      assert.match(await path(), /Group · 2 blocks$/);
      assert.equal(await run("getComputedStyle(document.querySelector('.nw-bar')).visibility"), 'visible');
    });

    test('a tap on a capsule shows its arrows on a phone, an arrow goes to the next place, and there is no ruler', async () => {
      await load('groups.html', PHONE);
      await clickOn('#a');
      await clickOn('#a');
      await run("document.querySelector('.nw-gather').click()");
      await clickOn('#d');
      await trayButton('Done');
      await run("document.querySelector('.nw-sign').click()");
      await run("document.querySelector('.nw-foot .primary').click()");
      await page.passes(SETTLED_MS);
      assert.deepEqual(await places(), ['1 of 2', '2 of 2']);
      assert.ok((await box(capsule(1))).left >= (await box('main')).right);
      await see('#a');
      assert.equal(await run("getComputedStyle(document.querySelector('.nw-ways')).opacity"), '0');
      await click(await spot(capsule(1)));
      assert.match(await path(), /Group · 2 blocks$/);
      assert.ok(await until("getComputedStyle(document.querySelector('.nw-ways')).opacity === '1'"));
      assert.equal(await run("[...document.querySelectorAll('.nw-way')].filter((way) => way.offsetWidth < 30).length"), 0);
      await click(await spot('.nw-way.down'));
      assert.equal(await inView('#d'), true);
      assert.match(await path(), /Group · 2 blocks$/);
      assert.equal(await rulerIsUp(), false);
    });
  });
});
