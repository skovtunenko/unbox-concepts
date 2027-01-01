import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { open } from './browser.mjs';
import { partNames, partsFolder } from '../page/build.mjs';
import { openFeedbackWindow } from '../page/type-report.mjs';
import { PEEK, SMALL_MAP, TEXTS_WITH_LOW_CONTRAST, clickOn, holds, inFrame as inFrameOf, still, until as untilIn, visit } from './browser.mjs';
import { skip } from './chrome-starts.mjs';
import { discard, pageOf, workspace } from './workspace.mjs';

const TOKEN_PART = '00-tokens-themes.css';
const THEMES = ['light', 'dark'];
const WIDE = [1400, 900], PHONE = [390, 800];
const LESSON = 'lessons/0001-image.html', CHECK = 'lessons/0001-image-check.html', MAP = 'reference/concepts.html', GLOSSARY = 'reference/glossary.html';
const KEY_CODES = { Tab: 9, ArrowLeft: 37, ArrowRight: 39, Home: 36, End: 35 };

const GROUNDS = ['paper', 'card', 'panel', 'sunk'];
const TONES = ['accent', 'blue', 'purple', 'green', 'amber', 'red'];
const SOFTS = TONES.map((tone) => `${tone}-soft`);
const INKS = ['ink', 'ink-2', 'ink-3'];
const SYNTAX = ['code-ink', 'syn-comment', 'syn-string', 'syn-number', 'syn-keyword', 'syn-function', 'syn-type', 'syn-punct'];
const CODE_GROUNDS = ['code-bg', 'amber-soft', 'green-soft', 'red-soft'];
const TERMINAL_INKS = ['term-ink', 'term-strong', 'term-dim', 'term-green', 'term-red', 'term-yellow', 'term-blue', 'term-magenta', 'term-orange'];
const TEXT = 4.5, GRAPHIC = 3;
const each = (inks, grounds, least) => inks.flatMap((ink) => grounds.map((ground) => [ink, ground, least]));
const PAIRS = [
  ...each(INKS, [...GROUNDS, ...SOFTS], TEXT),
  ...each(TONES, [...GROUNDS, ...SOFTS], TEXT),
  ...each(['on-fill'], TONES, TEXT),
  ...each(['paper'], ['ink'], TEXT),
  ...each(SYNTAX, CODE_GROUNDS, TEXT),
  ...each(TERMINAL_INKS, ['term'], TEXT),
  ...each(['term-bar-ink'], ['term-bar'], TEXT),
  ...each(['field-line', 'focus'], GROUNDS, GRAPHIC),
  ...each(['nw-tint'], ['card'], GRAPHIC),
  ...each(['nw-on-ink'], ['ink'], GRAPHIC),
];
const PLACEHOLDERS = `(() => {
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (text) => { probe.clearRect(0, 0, 1, 1); probe.fillStyle = text; probe.fillRect(0, 0, 1, 1); const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255]; };
  const groundOf = (field) => { for (let node = field; node; node = node.parentElement) { const ground = rgba(getComputedStyle(node).backgroundColor); if (ground[3] === 1) return ground; } return rgba(getComputedStyle(document.documentElement).backgroundColor); };
  return [...document.querySelectorAll('[placeholder]')].filter((field) => field.getClientRects().length).map((field) => { const shown = getComputedStyle(field, '::placeholder'); const ink = rgba(shown.color); ink[3] *= parseFloat(shown.opacity); return [field.placeholder, ink, groundOf(field)]; });
})()`;
const DARK_GROUNDS = [...GROUNDS, 'code-bg', 'term', 'term-bar'];
const DARKEST_GROUND_OF_DARCULA = 0.02;

const COLOUR_VALUE = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i;
const COLOUR_NAME = /(?<![-\w])(?:white|black|red|green|blue|yellow|orange|purple|pink|brown|gr[ae]y|silver|gold|navy|teal|cyan|magenta|maroon|olive|lime|aqua|fuchsia|beige|ivory|tan|coral|salmon|crimson|indigo|violet|khaki|orchid|plum|tomato|turquoise|lavender|wheat|linen|snow)(?![-\w(])/i;
const NOT_A_COLOUR_OF_THE_PAGE = [
  { why: 'a mask takes only the alpha of its colour', part: /\.css$/, declaration: /^(?:-webkit-)?mask(?:-image)?$/ },
  { why: 'the script reads this value from the browser to learn that a block has no ground', part: /^24-feedback-targets-marks\.js$/, text: "s.backgroundColor === 'rgba(0, 0, 0, 0)'" },
  { why: 'the browser draws the icon of the tab outside the page, where no token holds', part: /^53-logo\.js$/, text: 'const TAB_ICON =' },
];

const withoutComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const declarationsOf = (css) => [...withoutComments(css).replace(/"[^"\n]*"|'[^'\n]*'/g, '""').matchAll(/([-\w]+)\s*:\s*([^;{}]+)(?=[;}])/g)].map(([, property, value]) => ({ property, value }));
const mediaBlocks = (css, query) => {
  const blocks = [];
  for (const start of withoutComments(css).matchAll(new RegExp(`@media[^{]*${query}[^{]*\\{`, 'g'))) {
    let depth = 1, at = start.index + start[0].length;
    const text = withoutComments(css);
    while (depth && at < text.length) { depth += text[at] === '{' ? 1 : text[at] === '}' ? -1 : 0; at++; }
    blocks.push(text.slice(start.index, at));
  }
  return blocks;
};
const outsidePrintAndForcedColours = (css) => [...mediaBlocks(css, 'print'), ...mediaBlocks(css, 'forced-colors')].reduce((rest, block) => rest.replace(block, ''), withoutComments(css));
const part = (kind, name) => readFileSync(join(partsFolder(kind), name), 'utf8');
const allowed = (name, found) => NOT_A_COLOUR_OF_THE_PAGE.some((rule) => rule.part.test(name) && (rule.declaration ? rule.declaration.test(found.property ?? '') : found.text.includes(rule.text)));

test('every colour of the stylesheet comes from a token: no part past the token part writes a colour value', () => {
  const found = [];
  for (const name of partNames('css').filter((one) => one !== TOKEN_PART)) {
    for (const { property, value } of declarationsOf(outsidePrintAndForcedColours(part('css', name)))) {
      if (property.startsWith('--') && !COLOUR_VALUE.test(value)) continue;
      if ((COLOUR_VALUE.test(value) || COLOUR_NAME.test(value.replace(/var\([^)]*\)/g, ''))) && !allowed(name, { property, text: value })) found.push(`${name}: ${property}: ${value.trim()}`);
    }
  }
  assert.deepEqual(found, []);
});

test('every colour that the script draws comes from a token: no part of the script writes a colour value', () => {
  const found = [];
  for (const name of partNames('js')) {
    for (const line of part('js', name).split('\n')) {
      const text = line.replace(/&#\w+;/g, '');
      const hex = /(?:color|fill|stroke|background|border|outline|shadow)[-\w]*\s*[:=]\s*['"`]?[^;'"`]*#[0-9a-f]{3,8}\b/i.test(text);
      const call = /\b(?:rgba?|hsla?|oklch|oklab)\(/.test(text);
      const named = /(?:color|fill|stroke|background)\s*[:=]\s*['"`]?(?:white|black|red|green|blue|gr[ae]y)\b/i.test(text);
      if ((hex || call || named) && !allowed(name, { text })) found.push(`${name}: ${text.trim().slice(0, 120)}`);
    }
  }
  assert.deepEqual(found, []);
});

test('each colour token is written one time, with its light and its dark value side by side, and no rule asks the system for the theme', () => {
  const tokens = withoutComments(part('css', TOKEN_PART));
  const names = [...tokens.matchAll(/^\s*(--[-\w]+)\s*:/gm)].map(([, name]) => name);
  assert.deepEqual(names.filter((name, i) => names.indexOf(name) !== i), []);
  for (const name of [...GROUNDS, ...INKS, ...TONES].map((one) => `--${one}`)) assert.match(tokens, new RegExp(`${name}: light-dark\\(`), name);
  for (const name of partNames('css')) assert.doesNotMatch(part('css', name), /prefers-color-scheme/, name);
  assert.match(tokens, /:root\[data-theme="light"\] \{ color-scheme: light; \}/);
  assert.match(tokens, /:root\[data-theme="dark"\] \{ color-scheme: dark; \}/);
});

describe('the theme of a page', { skip }, () => {
  let folder, page;
  const js = (value) => JSON.stringify(value);
  const run = (code) => page.run(code);
  const until = (code) => untilIn(page, code);
  const urlOf = (file) => pathToFileURL(folder).href + '/' + file;
  const system = (value, media = '') => page.send('Emulation.setEmulatedMedia', { media, features: [{ name: 'prefers-color-scheme', value }] });
  const go = (file, size = WIDE) => visit(page, urlOf(file), size);
  const load = async (file, size) => { await run('try { localStorage.clear(); } catch {}'); await go(file, size); };
  const press = async (key) => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: KEY_CODES[key] }); await page.passes(60); };
  const click = (selector) => clickOn(page, selector);
  const shown = () => run("document.documentElement.getAttribute('data-theme')");
  const saved = () => run("localStorage.getItem('nw:theme')");
  const checked = (box) => run(`[...document.querySelectorAll(${js(box + ' [role="radio"]')})].filter((step) => step.getAttribute('aria-checked') === 'true').map((step) => step.getAttribute('aria-label'))`);
  const focused = () => run("document.activeElement.getAttribute('aria-label')");
  const paperIsDark = (inPage = run) => inPage("(() => { const probe = document.body.appendChild(document.createElement('i')); probe.style.color = 'var(--paper)'; const [r, g, b] = getComputedStyle(probe).color.match(/[\\d.]+/g).map(Number); probe.remove(); return r + g + b < 384; })()");
  const peek = (code) => inFrameOf(page, PEEK, code), smallMap = (code) => inFrameOf(page, SMALL_MAP, code);
  const becomesDark = (frame, dark) => holds(page, async () => (await paperIsDark(frame)) === dark);
  const peekShown = () => until("parseFloat(document.querySelector('.nw-peek')?.style.height) > 0");
  const tokens = (names) => run(`(() => {
    const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const mark = document.body.appendChild(document.createElement('i'));
    const read = (name) => { mark.style.color = 'var(--' + name + ')'; probe.clearRect(0, 0, 1, 1); probe.fillStyle = getComputedStyle(mark).color; probe.fillRect(0, 0, 1, 1); const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255]; };
    const all = Object.fromEntries(${js(names)}.map((name) => [name, read(name)])); mark.remove(); return all;
  })()`);
  const luminance = (colour) => { const [r, g, b] = colour.slice(0, 3).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
  const contrast = (ink, ground) => { const [light, dark] = [luminance(over(ink, ground)), luminance(ground)].sort((a, b) => b - a); return (light + 0.05) / (dark + 0.05); };
  const openAll = () => run("document.querySelectorAll('.pl-depth button')[2]?.click(); document.querySelectorAll('details').forEach((fold) => { fold.open = true; }); true");

  before(async () => {
    folder = workspace('theme-');
    const lesson = readFileSync(join(folder, LESSON), 'utf8');
    writeFileSync(join(folder, 'lessons/alone.html'), pageOf('Одна', '<h1>Одна</h1><p>Страница без курса.</p>', { lang: 'ru', header: '', course: false }));
    writeFileSync(join(folder, 'lessons/to-term.html'), lesson.replace('<main>', '<main><p><a id="to-term" href="../reference/glossary.html#layer">Layer</a></p>'));
    writeFileSync(join(folder, GLOSSARY), readFileSync(join(folder, GLOSSARY), 'utf8').replace('</main>', '<h2 id="parts">Parts</h2><table><thead><tr><th>Name</th><th>What it is</th></tr></thead><tbody><tr id="layer"><td><b>Layer</b></td><td>A set of files.</td></tr></tbody></table></main>'));
    page = await open(urlOf(LESSON), folder, 'document.documentElement.dataset.nwReady', WIDE.join());
    await page.send('Page.enable');
  });
  after(async () => { await page?.close(); discard(folder); });

  for (const theme of THEMES) {
    test(`the ${theme} theme has the contrast that each pair of tokens needs`, async () => {
      await system('light'); await load(LESSON); await run(`document.documentElement.dataset.theme = ${js(theme)}`);
      const colour = await tokens([...new Set(PAIRS.flatMap(([ink, ground]) => [ink, ground]))]);
      const low = PAIRS.map(([ink, ground, least]) => [ink, ground, least, contrast(colour[ink], colour[ground])]).filter(([, , least, got]) => got < least).map(([ink, ground, least, got]) => `--${ink} on --${ground}: ${got.toFixed(2)}, needs ${least}`);
      assert.deepEqual(low, []);
    });

    test(`no text of the fixture pages is under the contrast that its size needs in the ${theme} theme`, async () => {
      await system(theme);
      for (const file of [LESSON, MAP, GLOSSARY, CHECK]) { await load(file); await openAll(); await still(page); assert.deepEqual(await run(TEXTS_WITH_LOW_CONTRAST), [], file); }
      await run("document.querySelectorAll('doc-ask[test]').forEach((ask, i) => { const pick = [...ask.querySelectorAll('input')].find((input) => input.hasAttribute('data-ok') === (i % 2 === 0)); if (pick) { pick.checked = true; pick.dispatchEvent(new Event('change', { bubbles: true })); } }); document.querySelectorAll('.t-check').forEach((button) => button.click()); true");
      await still(page); assert.deepEqual(await run(TEXTS_WITH_LOW_CONTRAST), [], 'the answered self-check');
      await system('light');
    });

    test(`a placeholder has the contrast of text on its field in the ${theme} theme`, async () => {
      await system(theme); await load(LESSON); await openAll(); await openFeedbackWindow(page);
      assert.ok(await until("!!document.querySelector('.nw-pop.feedback textarea')"));
      const fields = await run(PLACEHOLDERS);
      assert.deepEqual(fields.map(([name]) => name), ['For example: how to read the logs of a container', 'Comment for the agent…']);
      assert.deepEqual(fields.map(([name, ink, ground]) => [name, contrast(ink, ground)]).filter(([, got]) => got < TEXT).map(([name, got]) => `${name}: ${got.toFixed(2)}`), []);
      await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', windowsVirtualKeyCode: 27 });
      await system('light');
    });
  }

  test('the dark theme has three grounds at most and none of them is darker than the editor ground of Darcula', async () => {
    await system('dark'); await load(LESSON);
    const colour = await tokens(DARK_GROUNDS);
    const grounds = new Set(DARK_GROUNDS.map((name) => colour[name].slice(0, 3).join()));
    assert.ok(grounds.size <= 3, [...grounds].join(' | '));
    for (const name of DARK_GROUNDS) assert.ok(luminance(colour[name]) >= DARKEST_GROUND_OF_DARCULA, name);
    await system('light');
  });

  test('with no choice the page follows the system, and the switch says so', async () => {
    await system('dark'); await load(LESSON);
    assert.equal(await shown(), null); assert.equal(await paperIsDark(), true); assert.deepEqual(await checked('.nw-theme.rail'), ['System']);
    await system('light'); assert.equal(await paperIsDark(), false);
    assert.equal(await run("document.querySelector('.nw-theme.rail [role=radiogroup]').getAttribute('aria-label')"), 'Theme');
    assert.deepEqual(await run("[...document.querySelectorAll('.nw-theme.rail [role=radio]')].map((step) => [step.getAttribute('aria-label'), step.tabIndex, step.querySelector('svg') !== null])"), [['System', 0, true], ['Light', -1, true], ['Dark', -1, true]]);
    assert.ok(await run("[...document.querySelectorAll('.nw-theme.rail [role=radio]')].every((step) => { const box = step.getBoundingClientRect(); return box.width >= 24 && box.height >= 24; })"));
  });

  test('the arrow keys move the choice of the theme, set and clear data-theme, and save it', async () => {
    await system('light'); await load(LESSON); await run("document.querySelector('.nw-theme.rail [aria-checked=true]').focus()");
    await press('ArrowRight'); assert.deepEqual([await shown(), await saved(), await focused(), await paperIsDark()], ['light', 'light', 'Light', false]);
    await press('ArrowRight'); assert.deepEqual([await shown(), await saved(), await focused(), await paperIsDark()], ['dark', 'dark', 'Dark', true]);
    assert.deepEqual(await run("[...document.querySelectorAll('.nw-theme.rail [role=radio]')].map((step) => step.tabIndex)"), [-1, -1, 0]);
    await press('ArrowRight'); assert.deepEqual([await shown(), await saved(), await focused(), await paperIsDark()], [null, null, 'System', false]);
    await press('ArrowLeft'); assert.deepEqual([await shown(), await focused()], ['dark', 'Dark']);
    await press('Home'); assert.deepEqual([await shown(), await focused()], [null, 'System']);
    await press('End'); assert.deepEqual([await shown(), await focused()], ['dark', 'Dark']);
  });

  test('the chosen theme is there after a reload and on the next page of the course', async () => {
    await system('light'); await load(LESSON); await click('.nw-theme.rail [aria-label="Dark"]'); assert.equal(await shown(), 'dark');
    await go(LESSON); assert.deepEqual([await shown(), await paperIsDark(), await checked('.nw-theme.rail')], ['dark', true, ['Dark']]);
    await go(GLOSSARY); assert.deepEqual([await shown(), await paperIsDark(), await checked('.nw-theme.rail')], ['dark', true, ['Dark']]);
    await click('.nw-theme.rail [aria-label="System"]'); await go(MAP); assert.deepEqual([await shown(), await paperIsDark()], [null, false]);
  });

  test('a page in the window over the page and the small map show the theme of the page around them, on the next page and with the system too, also when nothing can be saved', async () => {
    await system('light'); await load('lessons/to-term.html'); await click('.nw-theme.rail [aria-label="Dark"]');
    assert.ok(await becomesDark(smallMap, true));
    await go(GLOSSARY); assert.ok(await becomesDark(smallMap, true));
    await click('.nw-theme.rail [aria-label="System"]'); assert.ok(await becomesDark(smallMap, false)); assert.equal(await smallMap('document.documentElement.dataset.theme ?? null'), null);
    await go('lessons/to-term.html'); await click('.nw-theme.rail [aria-label="Dark"]'); assert.ok(await becomesDark(smallMap, true));
    await click('#to-term'); assert.ok(await peekShown()); assert.equal(await paperIsDark(peek), true);
    await run("Storage.prototype.setItem = () => { throw new Error('full'); }; Storage.prototype.removeItem = () => { throw new Error('full'); }; true");
    await run("document.querySelector('.nw-theme.rail [aria-label=\"Light\"]').click()");
    assert.ok(await becomesDark(peek, false)); assert.ok(await becomesDark(smallMap, false)); assert.equal(await shown(), 'light');
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', windowsVirtualKeyCode: 27 }); assert.ok(await until("!document.querySelector('.nw-peek')"));
    await click('#to-term'); assert.ok(await peekShown()); assert.equal(await paperIsDark(peek), false);
  });

  test('a frame that the page did not make gets no theme: no answer to its question and no word of a new choice', async () => {
    await system('light'); await load('lessons/to-term.html'); await click('.nw-theme.rail [aria-label="Dark"]'); assert.ok(await becomesDark(smallMap, true));
    await run(`new Promise((asked) => {
      window.saidToTheStranger = [];
      addEventListener('message', (e) => { if (e.data?.stranger === 'asked') asked(true); else if (e.data?.stranger) window.saidToTheStranger.push(e.data.stranger); });
      const stranger = document.body.appendChild(document.createElement('iframe'));
      stranger.srcdoc = '<script>addEventListener("message", (e) => parent.postMessage({ stranger: e.data }, "*")); parent.postMessage({ theme: "ask" }, "*"); parent.postMessage({ stranger: "asked" }, "*");</' + 'script>';
    })`);
    await run("document.querySelector('.nw-theme.rail [aria-label=\"Light\"]').click()"); assert.ok(await becomesDark(smallMap, false));
    await run("new Promise((heard) => { addEventListener('message', (e) => { if (e.data === 'the last one') heard(true); }); window.postMessage({ theme: 'ask' }, '*'); window.postMessage('the last one', '*'); })");
    assert.deepEqual(await run('window.saidToTheStranger'), []);
  });

  test('on a narrow screen the switch of the theme is in the menu with the names of its steps, and Tab stays in the menu', async () => {
    await system('light'); await load(LESSON, PHONE);
    assert.equal(await run("getComputedStyle(document.querySelector('.nw-theme.rail')).display"), 'none'); await click('.nw-toc-btn');
    assert.deepEqual(await run("[...document.querySelectorAll('.nw-sheet .nw-theme [role=radio]')].map((step) => [step.textContent, step.getBoundingClientRect().height >= 44, step.scrollWidth <= step.clientWidth])"), [['System', true, true], ['Light', true, true], ['Dark', true, true]]);
    await click('.nw-sheet [aria-label="Light"]'); assert.deepEqual([await shown(), await checked('.nw-sheet .nw-theme'), await checked('.nw-theme.rail')], ['light', ['Light'], ['Light']]);
    await run("document.querySelector('.nw-sheet [aria-checked=true]').focus()");
    for (let i = 0; i < 12; i++) { await press('Tab'); assert.ok(await run("!!document.activeElement.closest('.nw-sheet')"), `Tab ${i + 1} left the menu`); }
    assert.ok(await run("document.documentElement.scrollWidth <= innerWidth"));
  });

  test('a page with no course and no contents has the switch of the theme: at the left on a wide screen, in the menu on a narrow one', async () => {
    await system('light'); await load('lessons/alone.html');
    assert.equal(await run("document.querySelector('.nw-toc.rail')"), null); assert.deepEqual(await checked('.nw-theme.rail'), ['Как в системе']);
    assert.deepEqual(await run("[...document.querySelectorAll('.nw-theme.rail [role=radio]')].map((step) => step.getAttribute('aria-label'))"), ['Как в системе', 'Светлая', 'Тёмная']);
    assert.ok(await run("document.querySelector('.nw-theme.rail').getBoundingClientRect().width > 0"));
    await load('lessons/alone.html', PHONE); assert.equal(await run("document.querySelector('.nw-toc-btn').getAttribute('aria-label')"), 'Меню'); await click('.nw-toc-btn');
    await click('.nw-sheet [aria-label="Тёмная"]'); assert.deepEqual([await shown(), await paperIsDark()], ['dark', true]);
  });

  test('a printed page is light whatever theme the reader chose', async () => {
    await system('dark'); await load(LESSON); await click('.nw-theme.rail [aria-label="Dark"]'); assert.equal(await paperIsDark(), true);
    await system('dark', 'print'); assert.equal(await paperIsDark(), false); assert.equal(await run("getComputedStyle(document.querySelector('.nw-theme.rail')).display"), 'none');
    await system('light');
  });

  test('the content of a mock, which stands in a tree of its own, takes the colours of the theme that the reader chose', async () => {
    for (const theme of THEMES) {
      await system(theme === 'dark' ? 'light' : 'dark'); await load(LESSON); await run(`document.documentElement.dataset.theme = ${js(theme)}`); await openAll();
      const inMock = await run("(() => { const mock = [...document.querySelectorAll('doc-mock')].find((one) => one.getAttribute('frame') === 'terminal'); const root = [mock, ...mock.querySelectorAll('*')].find((one) => one.shadowRoot).shadowRoot.querySelector('.nw-root'); const probe = document.createElement('canvas').getContext('2d'); probe.fillStyle = getComputedStyle(root).backgroundColor; probe.fillRect(0, 0, 1, 1); return [...probe.getImageData(0, 0, 1, 1).data].slice(0, 3); })()");
      assert.deepEqual(inMock, (await tokens(['term'])).term.slice(0, 3), theme);
    }
    await system('light');
  });

  test('a page that loads the script in the head shows the chosen theme before its first paint', async () => {
    await system('light'); await load(LESSON); await click('.nw-theme.rail [aria-label="Dark"]');
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: "window.themeAt = null; new MutationObserver(() => { window.themeAt ??= performance.now(); window.themeCameBeforeTheBody ??= document.body === null; }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-theme'] });" });
    await go(LESSON); assert.ok(await until("performance.getEntriesByType('paint').length > 0"));
    const [themeAt, beforeTheBody, paintAt] = await run("[window.themeAt, window.themeCameBeforeTheBody, performance.getEntriesByType('paint')[0].startTime]");
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    assert.equal(await shown(), 'dark'); assert.equal(beforeTheBody, true); assert.ok(themeAt <= paintAt, `theme at ${themeAt} ms, first paint at ${paintAt} ms`);
  });
});
