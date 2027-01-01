import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { centreOf, clickOn, mouseAt, open, still, until, visit } from './browser.mjs';
import { skip } from './chrome-starts.mjs';
import { skill, workspace } from './workspace.mjs';

const LESSON = 'lessons/0001-image.html', REPOSITORY = 'https://github.com/skovtunenko/unbox-concepts';
const NOW = /^ {2}version: "([^"]+)"/m.exec(readFileSync(join(skill, 'SKILL.md'), 'utf8'))[1], BEFORE = '2026.1231.1';
const LINE = /<meta name="generator" content="Unbox Concepts ([\d.]+)" data-print="\w{12}">/g;
const check = (...args) => { const { status, stdout, stderr } = spawnSync(process.execPath, [join(skill, 'scripts/page.mjs'), ...args], { encoding: 'utf8' }); return { code: status, out: stdout + stderr }; };
const read = (file) => readFileSync(file, 'utf8');
const change = (file, from, to) => { const text = read(file); assert.ok(text.includes(from), from); writeFileSync(file, text.replace(from, () => to)); };
const versionsIn = (text) => [...text.matchAll(LINE)].map(([, version]) => version);
const checkedByAnOlderSkill = () => {
  const page = join(workspace(), LESSON);
  assert.equal(check(page).code, 0);
  change(page, `Unbox Concepts ${NOW}"`, `Unbox Concepts ${BEFORE}"`);
  return page;
};

describe('the version of the skill in a page', () => {
  test('a page that passes the check gets one line with the version in its head, and keeps its other text, its lines and its time', () => {
    const page = join(workspace(), LESSON), text = read(page), longAgo = new Date('2026-01-02T03:04:05Z');
    utimesSync(page, longAgo, longAgo);
    assert.equal(check(page).code, 0);
    const made = read(page);
    assert.deepEqual(versionsIn(made), [NOW]);
    assert.ok(made.indexOf('name="generator"') < made.indexOf('</head>'));
    assert.equal(made.replace(LINE, ''), text);
    assert.equal(made.split('\n').length, text.split('\n').length);
    assert.equal(statSync(page).mtimeMs, longAgo.getTime());
    assert.equal(check(page).code, 0);
    assert.equal(read(page), made);
  });

  test('a page that did not change keeps the version that made it, and a changed page gets the present one', () => {
    const page = checkedByAnOlderSkill(), untouched = read(page);
    assert.equal(check(page).code, 0);
    assert.equal(read(page), untouched);
    change(page, '</main>', '<p>One more sentence.</p></main>');
    assert.equal(check(page).code, 0);
    assert.deepEqual(versionsIn(read(page)), [NOW]);
  });

  test('a page with an error keeps its text, and the check names the version that made it', () => {
    const page = checkedByAnOlderSkill();
    change(page, '</main>', '<h2>No id</h2></main>');
    const broken = read(page), { code, out } = check(page);
    assert.equal(code, 1);
    assert.match(out, new RegExp(`⚠ version ${BEFORE} of the skill made this page, and the skill is ${NOW} now`));
    assert.equal(read(page), broken);
  });

  test('a page of the present version and a page with no version get no remark on the version when they have an error', () => {
    const page = join(workspace(), LESSON);
    change(page, '</main>', '<h2>No id</h2></main>');
    assert.doesNotMatch(check(page).out, /of the skill made this page/);
  });

  test('the check of a course writes the version into each page, and a packed page has it too', () => {
    const folder = workspace();
    assert.equal(check(join(folder, LESSON), '--pack').code, 0);
    assert.deepEqual(versionsIn(read(join(folder, LESSON.replace('.html', '.packed.html')))), [NOW]);
    check(folder);
    for (const page of ['reference/concepts.html', 'reference/glossary.html']) assert.deepEqual(versionsIn(read(join(folder, page))), [NOW], page);
  });
});

test('each part of the icon in the tab has a contrast of 3 to 1 with its ground', () => {
  const icon = /const TAB_ICON = '(.*)';/.exec(read(join(skill, 'assets/page.js')))[1];
  const light = (colour) => { const [r, g, b] = [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const [ground, ...parts] = [...icon.matchAll(/fill="(#\w{6})"/g)].map(([, colour]) => light(colour));
  assert.equal(parts.length, 3);
  for (const part of parts) assert.ok((part + 0.05) / (ground + 0.05) >= 3);
});

describe('the logo of the skill on a page', { skip }, () => {
  const WIDE = [1400, 900], PHONE = [390, 800], LOGO = '.nw-theme.rail .nw-made', CARD = `${LOGO} .nw-made-with`;
  let folder, page;
  const run = (code) => page.run(code), js = JSON.stringify;
  const urlOf = (file) => `${pathToFileURL(folder).href}/${file}`;
  const cardIs = (visibility) => until(page, `getComputedStyle(document.querySelector(${js(CARD)})).visibility === ${js(visibility)}`);
  const press = async (key, code) => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: code }); };

  before(async () => {
    folder = workspace('logo-');
    assert.equal(check(join(folder, LESSON)).code, 0);
    page = await open(urlOf(LESSON), folder, 'document.documentElement.dataset.nwReady', WIDE.join());
  });
  after(() => page?.close());

  test('the logo at the foot of the menu is a link to the repository that says its version, and the row is as high as the switch of the theme', async () => {
    await visit(page, urlOf(LESSON), WIDE);
    assert.deepEqual(await run(`(({ href, target, rel, ariaLabel, title }) => [href, target, rel, ariaLabel, title])(document.querySelector(${js(LOGO)}))`), [REPOSITORY, '_blank', 'noopener', `Unbox Concepts, ${NOW}, GitHub`, '']);
    assert.ok(await run("document.querySelector('.nw-theme.rail').offsetHeight === document.querySelector('.nw-theme.rail .nw-theme-set').offsetHeight"));
    assert.equal(await run("document.querySelector('.nw-theme.rail .nw-theme-name')"), null);
  });

  test('the mouse opens the card with the version, the card stays while the mouse is on it, and Escape closes it', async () => {
    await visit(page, urlOf(LESSON), WIDE);
    assert.ok(await cardIs('hidden'));
    await mouseAt(page, await centreOf(page, LOGO), false);
    assert.ok(await cardIs('visible'));
    await still(page);
    assert.deepEqual(await run(`[...document.querySelector(${js(CARD)}).children].map((one) => one.textContent)`), ['Unbox Concepts', NOW]);
    await mouseAt(page, await centreOf(page, CARD), false);
    assert.ok(await cardIs('visible'));
    await press('Escape', 27);
    assert.ok(await cardIs('hidden'));
    await mouseAt(page, [700, 20], false);
    await mouseAt(page, await centreOf(page, LOGO), false);
    assert.ok(await cardIs('visible'));
    await mouseAt(page, [700, 20], false);
    assert.ok(await cardIs('hidden'));
  });

  test('the keyboard opens the card of the logo and leaves it', async () => {
    await visit(page, urlOf(LESSON), WIDE);
    await run("document.querySelector('.nw-theme.rail [role=radio][tabindex=\"0\"]').focus()");
    for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 });
    assert.ok(await run(`document.activeElement === document.querySelector(${js(LOGO)})`));
    assert.ok(await cardIs('visible'));
    await press('Tab', 9);
    assert.ok(await cardIs('hidden'));
  });

  test('on a phone the logo stands in the header of the menu with the version beside it, and no other window has it', async () => {
    await visit(page, urlOf(LESSON), PHONE);
    await clickOn(page, '.nw-toc-btn');
    assert.ok(await until(page, "!!document.querySelector('.nw-sheet header .nw-made')"));
    await still(page);
    assert.deepEqual(await run(`(() => { const link = document.querySelector('.nw-sheet header .nw-made'), box = link.getBoundingClientRect(), title = document.querySelector('#nw-sheet-title').getBoundingClientRect(), close = document.querySelector('.nw-sheet header .nw-btn').getBoundingClientRect(); return [link.textContent, link.href, box.left >= title.right, box.right <= close.left, title.height < 30]; })()`), [`Unbox Concepts${NOW}`, REPOSITORY, true, true, true]);
    await press('Escape', 27);
    await clickOn(page, '.nw-respond');
    assert.ok(await until(page, "!!document.querySelector('.nw-sheet pre')"));
    assert.equal(await run("document.querySelector('.nw-sheet .nw-made')"), null);
  });

  test('the page has the icon of the skill in the tab, and an icon of its own stays alone', async () => {
    await visit(page, urlOf(LESSON), WIDE);
    assert.ok(await run("new Promise((done) => { const picture = new Image(); picture.onload = () => done(true); picture.onerror = () => done(false); picture.src = document.querySelector('link[rel=icon]').href; })"));
    writeFileSync(join(folder, 'lessons/own-icon.html'), read(join(folder, LESSON)).replace('</title>', '</title><link rel="icon" href="data:,">'));
    await visit(page, urlOf('lessons/own-icon.html'), WIDE);
    assert.deepEqual(await run("[...document.querySelectorAll('link[rel~=icon]')].map((one) => one.getAttribute('href'))"), ['data:,']);
  });
});
