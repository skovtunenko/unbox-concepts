import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { open } from './browser.mjs';
import { forgetWhatThePageSaved, until as untilIn, visit } from './browser.mjs';
import { skip } from './chrome-starts.mjs';
import { discard, pageOf, workspace } from './workspace.mjs';

const SETTLED_MS = 60;
const RULER_STAYS_MS = 1500;
const SHIFT = 8, CMD = 4;
const WIDE = [1200, 900];
const HIT_PX = 24;
const KEYS = {
  Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' },
  Escape: { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 },
  Delete: { key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46 },
};
const HELD = {
  Cmd: { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: CMD },
  Shift: { key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, modifiers: SHIFT },
};
const lesson = (lang) => pageOf('Marks', `
<h1>Marks</h1><p id="a">Alpha is the first block.</p><p id="b">Beta is the second block.</p><p id="c">Gamma is the third block.</p>
<ul id="list"><li id="l1">One line of a list.</li><li id="l2">A line between.</li><li id="l3">The third line of the list.</li></ul>
<ul id="tight"><li id="t1">One.</li><li id="t2">Two.</li><li id="t3">Three.</li></ul>
<div class="card"><h4 id="card-title">Readiness of the service</h4><ul><li id="in-card">Question: may traffic come?</li><li>Refusal: the service gets no traffic.</li></ul></div>
<doc-plan open="9"><doc-claim id="concept"><p><b>The probe</b> gives time to a slow start.</p><ul id="items"><li>First item.</li><li>Second item.</li><li>Third item.</li></ul></doc-claim>
<doc-claim id="texts"><p><b>The texts</b> of a concept.</p><p id="p1">The first paragraph.</p><p id="p2">The second paragraph.</p></doc-claim></doc-plan>
<table id="rows"><thead><tr><th>Field</th><th>Use</th></tr></thead><tbody><tr><td>image</td><td>what runs</td></tr><tr><td>ports</td><td>what listens</td></tr></tbody></table>
<p class="far">A tall block that stands between.</p><p id="d">Delta stands far below.</p><p class="far">A tall block that stands between.</p><p id="f">Zeta is the last block.</p>
`, { lang, head: '<style>.far { height: 700px; } #tight li { margin: 0; line-height: 18px; }</style>', header: '', course: false });

describe('the marks of a group and the ways to choose its blocks', { skip }, () => {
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
  const glide = async (from, to, more = {}) => {
    const steps = 10;
    for (let step = 1; step <= steps; step++) await mouse('mouseMoved', [from[0] + ((to[0] - from[0]) * step) / steps, from[1] + ((to[1] - from[1]) * step) / steps], more);
  };
  const press = async (name) => {
    const { text, ...key } = KEYS[name];
    await page.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', ...(text && { text }), ...key });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key });
    await page.passes(SETTLED_MS);
  };
  const hold = async (name, act) => {
    const { modifiers, ...key } = HELD[name];
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...key, modifiers });
    await act();
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key, modifiers: 0 });
    await page.passes(SETTLED_MS);
  };
  const spot = (selector) => run(`(() => { const e = document.querySelector(${js(selector)}); const r = document.createRange(); r.selectNodeContents(e); const box = e.closest('svg, button') ? e.getBoundingClientRect() : r.getClientRects()[0]; return [box.left + Math.min(12, box.width / 2), box.top + box.height / 2]; })()`);
  const endOf = (selector) => run(`(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector(${js(selector)})); const last = [...r.getClientRects()].at(-1); return [last.right - 2, last.top + last.height / 2]; })()`);
  const see = async (selector) => {
    await run(`document.querySelector(${js(selector)}).scrollIntoView({ block: 'center' })`);
    await page.passes(SETTLED_MS);
  };
  const clickOn = async (selector, modifiers) => {
    await see(selector);
    await click(await spot(selector), modifiers);
  };
  const box = (selector) => run(`(() => { const r = document.querySelector(${js(selector)}).getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; })()`);
  const middle = async (selector) => {
    const { left, top, width, height } = await box(selector);
    return [left + width / 2, top + height / 2];
  };
  const type = (text) => page.send('Input.insertText', { text });
  const path = () => run("document.querySelector('.nw-pop.feedback .nw-path')?.textContent ?? null");
  const count = () => run("document.querySelector('.nw-tray-count').textContent");
  const hint = () => run("document.querySelector('.nw-tray-hint').textContent");
  const trayIsUp = () => run("document.querySelector('.nw-tray')?.hidden === false");
  const rulerIsUp = () => run("!!document.querySelector('.nw-ruler') && getComputedStyle(document.querySelector('.nw-ruler')).display !== 'none'");
  const tick = (n) => `.nw-ruler button:nth-of-type(${n})`;
  const capsules = () => run("JSON.stringify([...document.querySelectorAll('.nw-tag.bead')].map((b) => { const r = b.getBoundingClientRect(), head = b.querySelector('.nw-sign-of').getBoundingClientRect(); return { letter: b.querySelector('.nw-letter')?.textContent ?? '', place: [...b.querySelector('.nw-place').children].map((word) => word.textContent).join(' '), name: b.getAttribute('aria-label'), title: b.title, left: r.left, right: r.right, top: r.top, bottom: r.bottom, height: r.height, head: head.top + head.height / 2 }; }).sort((a, b) => a.top - b.top))").then(JSON.parse);
  const lineOf = async (selector) => {
    const { top, bottom } = await box(selector);
    return (top + bottom) / 2;
  };
  const response = async () => {
    await run("document.querySelector('.nw-respond').click()");
    const text = await run("document.querySelector('.nw-sheet pre').textContent");
    await press('Escape');
    return text;
  };
  const load = async (file = 'marks.html', size = WIDE) => {
    await forgetWhatThePageSaved(page);
    await visit(page, pathToFileURL(join(folder, 'lessons', file)).href, size);
    await mouse('mouseMoved', [1, 1]);
    await page.passes(SETTLED_MS);
  };
  const remark = async (text, ...selectors) => {
    await hold('Cmd', async () => {
      for (const selector of selectors) await clickOn(selector, CMD);
    });
    await type(text);
    await press('Enter');
    await mouse('mouseMoved', [600, 2]);
    await page.passes(SETTLED_MS);
  };
  const dragOverText = async (from, to) => {
    await see(from);
    const start = await spot(from), end = await endOf(to);
    await mouse('mouseMoved', start);
    await mouse('mousePressed', start, { button: 'left', buttons: 1, clickCount: 1 });
    await glide(start, end, { button: 'left', buttons: 1 });
    await mouse('mouseReleased', end, { button: 'left', clickCount: 1 });
    await page.passes(SETTLED_MS);
    assert.ok(await until("document.querySelector('.nw-tray')?.hidden === false"), `the drag from ${from} to ${to} puts no tray up`);
  };
  const selectAllOf = async (from, to) => {
    await run(`(() => { const range = document.createRange(); range.setStartBefore(document.querySelector(${js(from)})); range.setEndAfter(document.querySelector(${js(to)})); getSelection().removeAllRanges(); getSelection().addRange(range); })()`);
    assert.ok(await until("document.querySelector('.nw-tray')?.hidden === false"), `the selection from ${from} to ${to} puts no tray up`);
  };
  const frames = () => run("JSON.stringify([...document.querySelectorAll('.nw-tint.chosen')].map((frame) => { const r = frame.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; }))").then(JSON.parse);
  const holds = (frame, inner) => frame.left <= inner.left && frame.top <= inner.top && frame.right >= inner.right && frame.bottom >= inner.bottom;
  const done = () => run("document.querySelector('.nw-tray .primary').click()");
  const dropSelection = async () => {
    await press('Escape');
    await run('getSelection().removeAllRanges()');
    assert.ok(await until("document.querySelector('.nw-tray').hidden"));
  };

  before(async () => {
    folder = workspace('group-marks-');
    writeFileSync(join(folder, 'lessons/marks.html'), lesson('en'));
    writeFileSync(join(folder, 'lessons/marks-ru.html'), lesson('ru'));
    page = await open(pathToFileURL(join(folder, 'lessons/marks.html')).href, folder, 'document.documentElement.dataset.nwReady', WIDE.join(','));
  });
  after(async () => {
    await page?.close();
    discard(folder);
  });

  describe('the ruler under the pointer', () => {
    test('the ruler stays while the pointer crosses the page from a capsule to it, a tick under the pointer goes to its place, and the ruler leaves a moment after the pointer left both', async () => {
      await load();
      await remark('Say it once', '#a', '#d', '#f');
      await see('#a');
      const capsule = await middle('.nw-tag.bead');
      await mouse('mouseMoved', capsule);
      assert.ok(await until("document.querySelector('.nw-ruler')?.hidden === false"));
      const second = await middle(tick(2));
      const seen = [];
      for (let step = 1; step <= 10; step++) {
        await mouse('mouseMoved', [capsule[0] + ((second[0] - capsule[0]) * step) / 10, capsule[1] + ((second[1] - capsule[1]) * step) / 10]);
        seen.push(await rulerIsUp());
      }
      assert.deepEqual(seen, Array(10).fill(true));
      assert.equal(await run("document.querySelectorAll('.nw-tag.bead.lit').length > 0"), true);
      await page.passes(RULER_STAYS_MS + 300);
      assert.equal(await rulerIsUp(), true);
      await click(second);
      const place = await box('#d');
      assert.ok(place.bottom > 0 && place.top < WIDE[1], js(place));
      await run('document.activeElement.blur()');

      const away = [600, 300];
      await mouse('mouseMoved', away);
      await page.passes(RULER_STAYS_MS / 2);
      assert.equal(await rulerIsUp(), true);
      await mouse('mouseMoved', await middle(tick(2)));
      await page.passes(RULER_STAYS_MS);
      assert.equal(await rulerIsUp(), true);
      await mouse('mouseMoved', away);
      await page.passes(RULER_STAYS_MS + 300);
      assert.equal(await rulerIsUp(), false);
    });

    test('a tick of the ruler takes the pointer on 24 px by 24 px, and two near ticks share the space between them', async () => {
      await load();
      await remark('Far places', '#a', '#d', '#f');
      await see('#a');
      await mouse('mouseMoved', await middle('.nw-tag.bead'));
      assert.ok(await until("document.querySelector('.nw-ruler')?.hidden === false"));
      const tickAt = (x, y) => run(`[...document.querySelectorAll('.nw-ruler button')].indexOf(document.elementFromPoint(${x}, ${y})) + 1`);
      const reach = HIT_PX / 2 - 1;
      const edge = (await box('.nw-ruler')).right;
      const [nearEdge, farFromEdge] = [edge - 1, edge - HIT_PX + 1];
      for (const n of [1, 2, 3]) {
        const y = (await middle(tick(n)))[1];
        assert.deepEqual([await tickAt(farFromEdge, y - reach), await tickAt(nearEdge, y - reach), await tickAt(farFromEdge, y + reach), await tickAt(nearEdge, y + reach)], [n, n, n, n], `tick ${n}`);
      }

      await load();
      await run("document.querySelector('.far').style.height = '8000px'");
      await remark('Near places', '#a', '#l1');
      await see('#a');
      await mouse('mouseMoved', await middle('.nw-tag.bead'));
      assert.ok(await until("document.querySelector('.nw-ruler')?.hidden === false"));
      const first = await box(tick(1)), next = await box(tick(2));
      const x = first.left + first.width / 2, between = (first.bottom + next.top) / 2;
      assert.ok(next.top - first.bottom < HIT_PX && next.top >= first.bottom, js({ first, next }));
      assert.deepEqual([await tickAt(x, between - 1), await tickAt(x, between + 1)], [1, 2]);
      assert.deepEqual([await tickAt(x, first.top - reach), await tickAt(x, next.bottom + reach)], [1, 2]);
    });
  });

  describe('what a selection of text takes', () => {
    test('a drag of the mouse over all items of a list in a concept takes the list, with the frame around the list and not on the heading of the concept', async () => {
      await load();
      await dragOverText('#items li:first-child', '#items li:last-child');
      assert.equal(await count(), '1 block');
      const [frame, ...more] = await frames();
      const list = await box('#items'), heading = await box('#concept > .pl-row');
      assert.equal(more.length, 0);
      assert.ok(holds(frame, list) && frame.top > heading.bottom - 8, js({ frame, list, heading }));
      await done();
      assert.match(await path(), /›List$/);
      await type('Only the list');
      await press('Enter');
      const text = await response();
      assert.match(text, /› list “First item\.[^\n]*\n.*\nComment:\n```text\nOnly the list\n```\n/);
      assert.doesNotMatch(text, /Place: 1 The probe gives time to a slow start\.(?! ›)/);
    });

    test('a selection of all rows of a table takes the table, of some rows these rows, and of all paragraphs of a concept the paragraphs and not the concept', async () => {
      await load();
      await selectAllOf('#rows thead tr', '#rows tbody tr:last-child');
      assert.equal(await count(), '1 block');
      await done();
      assert.match(await path(), /›Table$/);
      await press('Escape');

      await selectAllOf('#rows tbody tr:first-child', '#rows tbody tr:last-child');
      assert.equal(await count(), '2 blocks');
      await dropSelection();

      await selectAllOf('#p1', '#p2');
      assert.equal(await count(), '2 blocks');
      const heading = await box('#texts > .pl-row');
      assert.ok((await frames()).every((frame) => frame.top > heading.bottom - 8));
      await dropSelection();

      await selectAllOf('#texts > .pl-row', '#p2');
      assert.equal(await count(), '1 block');
      await done();
      assert.match(await path(), /›The texts$/);
    });
  });

  describe('the letter of a group', () => {
    test('two groups of a page get the letters A and B in the order of the page, at the head of each capsule, at the start of its name, in the window and in the tray, and the response has no letter', async () => {
      await load();
      await remark('Lower on the page', '#d', '#f');
      assert.deepEqual((await capsules()).map((one) => [one.letter, one.place]), [['', '1 of 2'], ['', '2 of 2']]);
      await remark('Higher on the page', '#a', '#c');
      const marks = await capsules();
      assert.deepEqual(marks.map((one) => [one.letter, one.place]), [['A', '1 of 2'], ['A', '2 of 2'], ['B', '1 of 2'], ['B', '2 of 2']]);
      assert.equal(marks[2].name, 'Group B. One remark for 2 blocks. This is place 1 of 2. Comment');
      assert.equal(marks[2].title, marks[2].name);

      await see('#d');
      await click(await middle(".nw-tag.bead[aria-label^='Group B']"));
      assert.match(await path(), /Group B · 2 blocks$/);
      assert.match(await run("document.querySelector('.nw-pop.feedback').getAttribute('aria-label')"), /Group B · 2 blocks$/);
      await run("document.querySelector('.nw-gather').click()");
      assert.equal(await run("document.querySelector('.nw-tray-head b').textContent"), 'Group B');
      assert.equal(await run("document.querySelector('.nw-tray').getAttribute('aria-label')"), 'Group B');
      await press('Escape');
      await press('Escape');
      assert.doesNotMatch(await response(), /Group [AB]/);
    });

    test('one group on a page has no letter, also after the other group was cleared, and a new group has none in its tray', async () => {
      await load();
      await remark('Lower on the page', '#d', '#f');
      await remark('Higher on the page', '#a', '#c');
      await see('#a');
      await run("document.querySelector(\".nw-tag.bead[aria-label^='Group A']\").focus()");
      await press('Delete');
      await press('Enter');
      assert.ok(await until("document.querySelectorAll('.nw-tag.bead').length === 2"));
      const marks = await capsules();
      assert.deepEqual(marks.map((one) => one.letter), ['', '']);
      assert.match(marks[0].name, /: One remark for 2 blocks\. This is place 1 of 2\. Comment$/);
      await hold('Cmd', async () => {
        await clickOn('#a', CMD);
        assert.equal(await run("document.querySelector('.nw-tray-head b').textContent"), 'Group');
      });
    });

    test('the letters of a Russian page are Russian, and the name of a capsule starts with its group', async () => {
      await load('marks-ru.html');
      await remark('Ниже', '#d', '#f');
      await remark('Выше', '#a', '#c');
      const marks = await capsules();
      assert.deepEqual(marks.map((one) => one.letter), ['А', 'А', 'Б', 'Б']);
      assert.equal(marks[3].name, 'Группа Б. Одно замечание на 2 блока. Это место 2 из 2. Комментарий');
    });
  });

  describe('the capsule in the margin', () => {
    test('a capsule is at most 44 px tall, and the capsules of two one-line blocks that stand two apart stand each beside its own block', async () => {
      await load();
      await remark('Two lines of a list', '#l1', '#l3');
      await see('#list');
      const [first, second] = await capsules();
      assert.ok(first.height <= 44 && second.height <= 44, js([first.height, second.height]));
      assert.ok(Math.abs(first.head - await lineOf('#l1')) <= 2 && Math.abs(second.head - await lineOf('#l3')) <= 2, js({ first, second }));
      assert.ok(second.top >= first.bottom, js({ first, second }));
      assert.ok(first.right <= (await box('#l1')).left, js(first));
    });

    test('two capsules that have no room one under the other stand side by side, each at the line of its own block', async () => {
      await load();
      await remark('Two tight lines', '#t1', '#t3');
      await see('#tight');
      const [first, second] = await capsules();
      assert.ok((await lineOf('#t3')) - (await lineOf('#t1')) < first.height, 'the lines of the page stand too far apart to test this');
      assert.ok(Math.abs(first.head - await lineOf('#t1')) <= 2 && Math.abs(second.head - await lineOf('#t3')) <= 2, js({ first, second }));
      assert.ok(second.right <= first.left || first.right <= second.left, js({ first, second }));
    });

    test('the arrows of a capsule in a free margin stand at its left, so they cover no other capsule', async () => {
      await load();
      await remark('Two lines of a list', '#l1', '#l3');
      await see('#list');
      await mouse('mouseMoved', await middle('.nw-tag.bead'));
      assert.ok(await until("getComputedStyle(document.querySelector('.nw-ways')).opacity === '1'"));
      const [first, second] = await capsules();
      for (const way of ['.nw-way.up', '.nw-way.down']) {
        const arrow = await box(way);
        assert.ok(arrow.right <= first.left && arrow.bottom <= second.top + 6, js({ way, arrow, first, second }));
        assert.ok(arrow.width >= HIT_PX && arrow.height >= HIT_PX, js(arrow));
      }
    });
  });

  describe('the choice with a key', () => {
    test('the number on the frame of a chosen item of a list in a card covers no text of the page', async () => {
      await load();
      await hold('Cmd', async () => {
        await clickOn('#in-card', CMD);
        const covered = await run(`(() => {
          const bead = document.querySelector('.nw-tint.chosen .nw-no').getBoundingClientRect();
          const walk = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
          const hit = [];
          for (let text = walk.nextNode(); text; text = walk.nextNode()) {
            const range = document.createRange();
            range.selectNodeContents(text);
            if ([...range.getClientRects()].some((r) => r.width > 0 && r.left < bead.right && bead.left < r.right && r.top < bead.bottom && bead.top < r.bottom)) hit.push(text.data.trim());
          }
          return hit;
        })()`);
        assert.deepEqual(covered, []);
        const bead = await box('.nw-tint.chosen .nw-no'), title = await box('#card-title'), frame = (await frames())[0];
        assert.ok(bead.top >= frame.top && bead.top > title.bottom, js({ bead, title, frame }));
      });
    });

    test('the tray names the key of one block and the key of a range, with Ctrl on Windows and ⌘ on a Mac', async () => {
      const own = await run('JSON.stringify([navigator.userAgent, navigator.platform])').then(JSON.parse);
      const hintOn = async (platform, system) => {
        await page.send('Emulation.setUserAgentOverride', { userAgent: own[0], platform, userAgentMetadata: { platform: system, platformVersion: '14', architecture: 'x86', model: '', mobile: false } });
        await load();
        let seen;
        await hold('Cmd', async () => {
          await clickOn('#a', CMD);
          seen = await hint();
        });
        return seen;
      };
      try {
        assert.equal(await hintOn('Win32', 'Windows'), 'Ctrl + click: one block. Shift + click: all blocks up to it. Release the key to write.');
        assert.equal(await hintOn('MacIntel', 'macOS'), '⌘ + click: one block. Shift + click: all blocks up to it. Release the key to write.');
      } finally {
        await page.send('Emulation.setUserAgentOverride', { userAgent: own[0], platform: own[1] });
      }
    });

    test('the frame of the first rows of a table starts under the header row, which would cover its edge', async () => {
      await load();
      await hold('Cmd', async () => {
        for (const row of ['#rows tbody tr:first-child td', '#rows tbody tr:last-child td']) await clickOn(row, CMD);
        const [frame] = await frames(), header = await box('#rows thead');
        assert.ok(frame.top >= header.bottom, js({ frame, header }));
      });
    });

    test('a click with Shift takes all the blocks up to it as whole blocks with frames and numbers, and no selection of text stays', async () => {
      await load();
      await clickOn('#a');
      await hold('Shift', async () => {
        await click(await spot('#c'), SHIFT);
        assert.equal(await trayIsUp(), true);
        assert.equal(await count(), '3 blocks');
        assert.match(await hint(), /Shift \+ click: all blocks up to it\. Release the key to write\.$/);
        assert.equal(await run('getSelection().toString()'), '');
        const [frame, ...more] = await frames();
        assert.equal(more.length, 0);
        assert.ok(holds(frame, await box('#a')) && holds(frame, await box('#c')), js(frame));
        assert.deepEqual(await run("[...document.querySelectorAll('.nw-tint.chosen .nw-no')].map((no) => no.textContent)"), ['1']);
        await click(await spot('#l2'), SHIFT);
        assert.equal(await count(), '5 blocks');
        assert.equal(await run('getSelection().toString()'), '');
        assert.equal(await path(), null);
      });
      assert.match(await path(), /Group · 5 blocks$/);
    });

    test('a click with Shift after a click with Cmd takes the blocks between the two, and a click with Shift alone takes one block', async () => {
      await load();
      await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...HELD.Cmd });
      await clickOn('#f', CMD);
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91, modifiers: SHIFT });
      await clickOn('#d', SHIFT);
      assert.equal(await count(), '3 blocks');
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, modifiers: 0 });
      await page.passes(SETTLED_MS);
      assert.match(await path(), /Group · 3 blocks$/);
      await press('Escape');

      await load();
      await hold('Shift', async () => {
        await clickOn('#b', SHIFT);
        assert.equal(await count(), '1 block');
      });
      assert.match(await path(), /›Paragraph$/);
    });

    test('a click with Shift on the heading of a concept folds the concept as before and chooses no block', async () => {
      await load();
      assert.equal(await run("document.querySelector('#concept').classList.contains('open')"), true);
      await hold('Shift', async () => {
        await clickOn('#concept > .pl-row .pl-claim', SHIFT);
        assert.equal(await trayIsUp(), false);
      });
      assert.equal(await run("document.querySelector('#concept').classList.contains('open')"), false);
      assert.equal(await path(), null);
    });
  });
});
