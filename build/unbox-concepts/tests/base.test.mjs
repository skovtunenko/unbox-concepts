import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { open } from './browser.mjs';
import { partNames, partsFolder } from '../page/build.mjs';
import { WIDE_FONT, clickOn, forgetWhatThePageSaved, setFont, still, until as untilIn, visit } from './browser.mjs';
import { skip } from './chrome-starts.mjs';
import { discard, pageOf, skill, workspace } from './workspace.mjs';

const part = (kind, name) => readFileSync(join(partsFolder(kind), name), 'utf8');
const withoutCommentsAndStrings = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/"[^"\n]*"|'[^'\n]*'/g, '""');
const HOLDS_RULES = /^@(?:media|supports|container|layer)\b/;
const rulesOf = (css) => {
  const text = withoutCommentsAndStrings(css);
  const rules = [];
  const walk = (from, to, around) => {
    let at = from;
    while (at < to) {
      const opens = text.indexOf('{', at);
      if (opens < 0 || opens >= to) return;
      let depth = 1;
      let closes = opens + 1;
      while (depth) {
        depth += text[closes] === '{' ? 1 : text[closes] === '}' ? -1 : 0;
        closes++;
      }
      const prelude = text.slice(at, opens).trim();
      if (HOLDS_RULES.test(prelude)) walk(opens + 1, closes - 1, [...around, prelude]);
      else if (!prelude.startsWith('@')) rules.push({ selector: prelude, body: text.slice(opens + 1, closes - 1), around });
      at = closes;
    }
  };
  walk(0, text.length, []);
  return rules;
};
const rulesOfTheStylesheet = () => partNames('css').flatMap((name) => rulesOf(part('css', name)).map((rule) => ({ ...rule, name })));
const declarationsOf = (body) => [...body.matchAll(/([-\w]+)\s*:\s*([^;]+)/g)].map(([, property, value]) => ({ property, value: value.trim() }));

const FOR_A_POINTER_THAT_HOVERS = /\(hover:\s*hover\)/;
const FOR_FORCED_COLOURS = /forced-colors/;
const FOCUS = /:focus(?:-visible|-within)?\b/;
const NO_RING = /^(?:none|0)$/;
const THE_ONE_RING_COLOUR = 'var(--focus)';

test('every rule for a pointer over an element stands under the media query for a pointer that can hover', () => {
  const found = rulesOfTheStylesheet().filter((rule) => rule.selector.includes(':hover') && !rule.around.some((query) => FOR_A_POINTER_THAT_HOVERS.test(query)));
  assert.deepEqual(found.map((rule) => `${rule.name}: ${rule.selector}`), []);
});

test('a rule for the element in focus draws its ring in the focus colour and in no other', () => {
  const found = [];
  for (const rule of rulesOfTheStylesheet().filter((one) => FOCUS.test(one.selector) && !one.around.some((query) => FOR_FORCED_COLOURS.test(query)))) {
    for (const { property, value } of declarationsOf(rule.body)) {
      const colours = property === 'outline' || property === 'outline-color';
      if (colours && !NO_RING.test(value) && !(value.includes(THE_ONE_RING_COLOUR) && !value.replace(THE_ONE_RING_COLOUR, '').includes('var('))) found.push(`${rule.name}: ${rule.selector} { ${property}: ${value} }`);
    }
  }
  assert.deepEqual(found, []);
});

test('each custom control takes the one focus ring from one rule of the base part', () => {
  const rings = rulesOf(part('css', '05-base-text-layout.css')).filter((rule) => FOCUS.test(rule.selector) && /outline:/.test(rule.body));
  assert.equal(rings.length, 1);
  assert.match(rings[0].body, /outline: 2px solid var\(--focus\)/);
  for (const native of ['radio', 'checkbox', 'select']) assert.ok(rings[0].selector.includes(native), `${native} keeps the ring of the browser`);
});

test('no part of the script scrolls smoothly but through the one helper that asks whether the reader wants less motion', () => {
  const uses = partNames('js').flatMap((name) => part('js', name).split('\n').filter((line) => /smooth/.test(line.replace(/font-smoothing/g, ''))).map((line) => `${name}: ${line.trim().slice(0, 140)}`));
  assert.equal(uses.length, 1, uses.join('\n'));
  assert.match(uses[0], /^20-dom-state-labels\.js: const scrollPace = \(\) => \(document\.hidden \|\| matchMedia\('\(prefers-reduced-motion: reduce\)'\)\.matches \? 'auto' : 'smooth'\);$/);
  const paces = partNames('js').flatMap((name) => [...part('js', name).matchAll(/behavior:\s*([^,}]+)/g)].map(([, pace]) => `${name}: ${pace.trim()}`));
  assert.ok(paces.length >= 2, paces.join('\n'));
  assert.deepEqual(paces.filter((pace) => !pace.endsWith(': scrollPace()')), []);
});

const RUSSIAN_LABELS = /^\s*ru: \{(.*)\},?$/m, ENGLISH_LABELS = /^\s*en: \{(.*)\},?$/m;
const valuesOf = (table) => [...table.matchAll(/(\w+): '((?:[^'\\]|\\.)*)'/g)].map(([, key, value]) => ({ key, value }));
const labels = (which) => valuesOf(part('js', '20-dom-state-labels.js').match(which)[1]);
const POLITE_YOU = /[а-яё]+(?:ите|йте|ьте)(?![а-яё])|(?<![а-яё])(?:вы|вам|вас|ваш[а-яё]*)(?![а-яё])/i;
const OTHER_NAMES_OF_A_REMARK = { ru: /фидбэк|отмет(?:к|ок)|отзыв/i, en: /feedback|\bmarks\b/i };

test('the Russian labels speak to the reader as the lessons do, with the informal you', () => {
  const all = labels(RUSSIAN_LABELS);
  assert.ok(all.length > 100, `${all.length} labels`);
  assert.deepEqual(all.filter(({ value }) => POLITE_YOU.test(value)).map(({ key, value }) => `${key}: ${value}`), []);
});

test('what the reader leaves on a block has one name in each language, and the comment is only its text', () => {
  const ru = labels(RUSSIAN_LABELS), en = labels(ENGLISH_LABELS);
  assert.deepEqual(ru.filter(({ value }) => OTHER_NAMES_OF_A_REMARK.ru.test(value)).map(({ key, value }) => `${key}: ${value}`), []);
  assert.deepEqual(en.filter(({ value }) => OTHER_NAMES_OF_A_REMARK.en.test(value)).map(({ key, value }) => `${key}: ${value}`), []);
  assert.deepEqual(ru.filter(({ key }) => ['feedback', 'clearAsk', 'noMarks'].includes(key)).map(({ value }) => value), ['Замечание', 'без замечаний', 'Снять замечание?']);
  assert.deepEqual(en.filter(({ key }) => ['feedback', 'clearAsk', 'noMarks'].includes(key)).map(({ value }) => value), ['Remark', 'no remarks', 'Clear this remark?']);
});

const parsers = createRequire(import.meta.url)(join(skill, 'assets/page.js'));

test('a relation there and a relation back are two straight lines with room between them, and the words of each stand beside its line and inside the drawing', () => {
  const { routes } = parsers.layoutFlow(parsers.parseFlow('a = Image\nb = Container\n| a |\n| b |\na -> b : is saved together with its files as a new image\nb -> a : starts'));
  assert.deepEqual(routes.map(({ pts }) => pts.length), [2, 2]);
  const [there, back] = routes.map(({ pts }) => pts[0][0]);
  assert.ok(Math.abs(there - back) >= 28, `${there} and ${back}`);
  for (const { e, lx, pts } of routes) {
    assert.ok(Math.abs(lx - pts[0][0]) >= e.tw / 2, `"${e.label}" stands on its line`);
    assert.ok(lx - e.tw / 2 >= 0, `"${e.label}" starts outside the drawing`);
  }
});

test('the first column of a call tree holds only the mark, so a line with a mark and a line without one have the same depth', () => {
  const { nodes, errors } = parsers.parseCalls('main()\n~ serve()\n+   listen()\n    accept()\n-     close()');
  assert.deepEqual(errors, []);
  assert.deepEqual(nodes.map(({ mark, name, depth }) => [mark, name, depth]), [[' ', 'main()', 0], ['~', 'serve()', 0], ['+', 'listen()', 1], [' ', 'accept()', 1], ['-', 'close()', 2]]);
});

const WIDE = [1440, 900], PHONE = [390, 800], NARROWEST = [320, 700];
const CHECK = 'lessons/0001-image-check.html', LESSON = 'lessons/0001-image.html', TEXTS = 'lessons/texts.html';
const LONG = 'Контейнер получает сеть, ресурсы, проверки и правила перезапуска из манифеста, и по каждому полю манифеста действует своя программа кластера, а не одна общая служба. '.repeat(3).trim();
const MACHINE = (id, caption) => `<doc-machine id="${id}" name="${id}" label="Один контейнер: его состояния" caption="${caption}"><script type="text/plain">
machine ${id} initial created
state created  # Процесса ещё нет.
state running  # Процесс работает.
created -start-> running : start
</script></doc-machine>`;
const TEXTS_BODY = `<div class="tldr"><p id="summary">${LONG}</p></div>
<p id="sources" style="width: 300px">Источник: <a id="out" href="https://kubernetes.io/docs/concepts/workloads/pods/">примера документации</a>.</p>
<doc-flow id="flow" label="Манифест: кто действует по какому полю" caption="${LONG}"><script type="text/plain">
a = Манифест [@build]
b = kubelet [@run]
a -> b : читает
</script></doc-flow>
<h2 id="parts">Части Pod</h2>
<doc-plan open="1">
<doc-claim id="pod" data-group="build">
  <p><b>Pod</b> это контейнер с условиями работы.</p>
  <p id="para">${LONG}</p>
  <ul><li id="item">${LONG}</li></ul>
  <doc-note id="note" tone="warn"><strong>Ловушка</strong> ${LONG}</doc-note>
  <table id="flags"><thead><tr><th>docker run</th><th>Поле контейнера в манифесте</th></tr></thead><tbody><tr><td><code id="flag">-e LOG_LEVEL=info</code></td><td><code>env</code></td></tr><tr><td><code>--restart</code>, по умолчанию <code>no</code></td><td><code>restartPolicy</code> у всего Pod</td></tr></tbody></table>
  ${MACHINE('told', 'Нажми на состояние. Первый сбой: новый запуск сразу.')}
  ${MACHINE('untold', 'Первый сбой: новый запуск сразу.')}
  ${MACHINE('graph', 'Пуск меняет состояние.').replace('<doc-machine ', '<doc-machine graph ').replace('state running', 'state running final')}
  ${MACHINE('blocks', 'Пуск меняет состояние.').replace('<doc-machine ', '<doc-machine blocks ').replace('state running', 'state running final')}
  <doc-schema id="schema" lang="json" title="Манифест"><script type="text/plain">{}</script></doc-schema>
  <doc-mock frame="desktop" title="Окно" w="300"><template><p>Окно</p></template><doc-pin at="20,20" title="Окно"></doc-pin></doc-mock>
  <p>См. <a id="inside" href="#pod">Pod</a>.</p>
  <doc-claim id="inner"><p>Сеть общая для всех контейнеров одного Pod.</p></doc-claim>
</doc-claim>
</doc-plan>`;

describe('the base of a page', { skip }, () => {
  let folder, page;
  const js = (value) => JSON.stringify(value);
  const run = (code) => page.run(code);
  const until = (code) => untilIn(page, code);
  const urlOf = (file) => pathToFileURL(folder).href + '/' + file;
  const media = (features) => page.send('Emulation.setEmulatedMedia', { features: Object.entries(features).map(([name, value]) => ({ name, value })) });
  const touch = (enabled) => page.send('Emulation.setTouchEmulationEnabled', { enabled });
  const load = async (file, size = WIDE) => { await forgetWhatThePageSaved(page); await visit(page, urlOf(file), size); };
  const press = async (key, code) => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: code }); await page.passes(60); };
  const tab = () => press('Tab', 9);
  const openAll = async () => { await run("document.querySelectorAll('.pl-depth button')[1]?.click(); true"); await still(page); };
  const named = async (role) => (await page.send('Accessibility.getFullAXTree')).nodes.filter((node) => !node.ignored && node.role?.value === role).map((node) => node.name?.value ?? '');
  const ring = (selector) => run(`(() => { const s = getComputedStyle(document.querySelector(${js(selector)})); return [s.outlineStyle, s.outlineWidth, s.outlineColor]; })()`);
  const focusColour = () => run("(() => { const mark = document.body.appendChild(document.createElement('i')); mark.style.color = 'var(--focus)'; const colour = getComputedStyle(mark).color; mark.remove(); return colour; })()");
  const widthOfText = (selector) => run(`(() => { const range = document.createRange(); range.selectNodeContents(document.querySelector(${js(selector)})); const lines = [...range.getClientRects()].filter((box) => box.width > 1); return Math.max(...lines.map((box) => box.right)) - Math.min(...lines.map((box) => box.left)); })()`);
  const widthOf = (selector, measure) => run(`(() => { const probe = document.querySelector(${js(selector)}).appendChild(document.createElement('span')); probe.style.cssText = 'display: inline-block; width: ${measure}'; const width = probe.getBoundingClientRect().width; probe.remove(); return width; })()`);
  const boxWidth = (selector) => run(`document.querySelector(${js(selector)}).getBoundingClientRect().width`);

  before(async () => {
    folder = workspace('base-');
    writeFileSync(join(folder, TEXTS), pageOf('Тексты', TEXTS_BODY, { lang: 'ru' }));
    page = await open(urlOf(CHECK), folder, 'document.documentElement.dataset.nwReady', WIDE.join());
    await page.send('Page.enable');
    await page.send('Accessibility.enable');
  });
  after(async () => { await page?.close(); discard(folder); });

  test('each text field and each list of choices of a question has the question as its accessible name, and a row of a match question adds its own text', async () => {
    await load(CHECK);
    assert.deepEqual(await named('textbox'), ['You change one line of main.go. Which steps run again?', 'Say in your own words how a container differs from a virtual machine.']);
    assert.deepEqual(await named('combobox'), ['What is each concept physically? Container', 'What is each concept physically? Registry']);
    await load(LESSON);
    assert.deepEqual(await named('textbox'), ['My own subject']);
  });

  test('the result of a check is a status that is empty at first and then holds the result', async () => {
    await load(CHECK);
    assert.deepEqual(await run("[...document.querySelectorAll('.t-verdict')].map((verdict) => [verdict.getAttribute('role'), verdict.textContent])"), Array.from({ length: 6 }, () => ['status', '']));
    await run("document.querySelector('#q-run input[data-ok]').click(); document.querySelector('#q-run .t-check').click(); true");
    assert.equal(await run("document.querySelector('#q-run .t-verdict').textContent"), '✓ right');
  });

  test('the two buttons of a line of an order question say where the line goes, and are large enough for a mouse and for a finger', async () => {
    await load(CHECK);
    assert.deepEqual(await run("[...document.querySelectorAll('#q-order li:first-child button')].map((button) => [button.getAttribute('aria-label'), button.type])"), [['Move up: docker build', 'button'], ['Move down: docker build', 'button']]);
    const smallest = "Math.min(...[...document.querySelectorAll('#q-order li button')].flatMap((button) => { const box = button.getBoundingClientRect(); return [box.width, box.height]; }))";
    assert.ok(await run(smallest) >= 24);
    await touch(true);
    await load(CHECK, PHONE);
    assert.equal(await run("matchMedia('(pointer: coarse)').matches"), true);
    assert.ok(await run(smallest) >= 44);
    assert.deepEqual(await run("[...document.querySelectorAll('#q-order .grip')].map((grip) => { const range = document.createRange(); range.selectNodeContents(grip); return [grip.getAttribute('aria-hidden'), range.getClientRects().length]; })"), Array.from({ length: 3 }, () => ['true', 1]));
    assert.ok(await run('document.documentElement.scrollWidth <= innerWidth'));
    await touch(false);
  });

  test('on a phone a row of a match question puts the choice under its text, so that the text keeps the width of its longest word', async () => {
    await load(CHECK, PHONE);
    await run("document.querySelector('#q-form .m-left').textContent = 'resources.requests and readinessProbe'; true");
    const [columns, width, longestWord] = await run("(() => { const left = document.querySelector('#q-form .m-left'); const s = getComputedStyle(left); const probe = document.createElement('canvas').getContext('2d'); probe.font = s.fontWeight + ' ' + s.fontSize + ' ' + s.fontFamily; return [getComputedStyle(left.parentElement).gridTemplateColumns.split(' ').length, left.getBoundingClientRect().width, Math.max(...left.textContent.split(/\\s+/).map((word) => probe.measureText(word).width))]; })()");
    assert.equal(columns, 1);
    assert.ok(width >= longestWord, `${width} px for a word of ${longestWord} px`);
    await load(CHECK);
    assert.equal(await run("getComputedStyle(document.querySelector('#q-form li')).gridTemplateColumns.split(' ').length"), 2);
  });

  test('the response window shows every answer of a question: each choice of a match, a new order, and a text', async () => {
    await load(CHECK);
    await run("document.querySelectorAll('#q-form select').forEach((select, i) => { select.value = ['A process', 'A server'][i]; select.dispatchEvent(new Event('change', { bubbles: true })); }); const text = document.querySelector('#q-own textarea'); text.value = 'It shares the kernel'; text.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#q-order li button[aria-label^=\"Move down\"]').click(); document.querySelector('.nw-respond').click(); true");
    const answers = await run("Object.fromEntries([...document.querySelectorAll('.nw-askrow')].map((row) => [row.querySelector('.q').firstChild.textContent, row.querySelector('small').textContent]))");
    assert.equal(answers['What is each concept physically?'], 'A process, A server');
    assert.equal(answers['Put the steps in order.'], 'Write the Dockerfile → docker build → docker run');
    assert.equal(answers['Say in your own words how a container differs from a virtual machine.'], 'It shares the kernel');
    assert.equal(answers['What do you get when you run an image?'], '');
  });

  test('a jump to the next question glides, and does not glide for a reader who asks for less motion', async () => {
    for (const [motion, pace] of [['no-preference', 'smooth'], ['reduce', 'auto']]) {
      await media({ 'prefers-reduced-motion': motion });
      await load(CHECK);
      await run("window.paces = []; Element.prototype.scrollIntoView = function (how) { window.paces.push(how?.behavior ?? null); }; document.querySelector('.nw-next').click(); true");
      assert.ok(await until('window.paces.length > 0'));
      assert.deepEqual(await run('window.paces'), [pace], motion);
    }
    await media({ 'prefers-reduced-motion': 'no-preference' });
  });

  test('a pointer over an option of a checked question does not light it', async () => {
    await load(CHECK);
    const edge = () => run("getComputedStyle(document.querySelector('#q-run label:not(:has(input[data-ok]))')).borderTopColor");
    const hover = async () => { await mouseOver('#q-run label:not(:has(input[data-ok]))'); await still(page); };
    const mouseOver = async (selector) => { const [x, y] = await run(`(() => { const box = document.querySelector(${js(selector)}).getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]; })()`); await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); };
    const calm = await edge();
    await hover();
    assert.notEqual(await edge(), calm);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 });
    await run("document.querySelector('#q-run input[data-ok]').click(); document.querySelector('#q-run .t-check').click(); true");
    await still(page);
    const checked = await edge();
    await hover();
    assert.equal(await edge(), checked);
  });

  test('a control of the page in focus from the keyboard has the one ring, and a native radio button keeps the ring of the browser', async () => {
    await load(CHECK);
    const colour = await focusColour();
    await run("document.querySelector('main').focus()");
    await tab();
    for (const selector of ['.nw-respond', '.nw-next', '#q-order li button', '#q-predict textarea', '.t-check:not(:disabled)']) {
      if (selector.startsWith('.t-check')) await run("document.querySelector('#q-run input').click(); true");
      await run(`document.querySelector(${js(selector)}).focus()`);
      assert.deepEqual(await ring(selector), ['solid', '2px', colour], selector);
    }
    await run("document.querySelector('#q-layer input').focus()");
    assert.equal((await ring('#q-layer input'))[0], 'auto');
    await load(TEXTS);
    await run("document.querySelector('main').focus()");
    for (let i = 0; i < 12 && (await run('document.activeElement.id')) !== 'out'; i++) await tab();
    assert.deepEqual([await run('document.activeElement.id'), ...(await ring('#out'))], ['out', 'solid', '2px', colour]);
    assert.equal(await run("getComputedStyle(document.querySelector('h2 .anchor')).opacity"), '0');
    await run("document.querySelector('h2 .anchor').focus()");
    assert.deepEqual([...(await ring('h2 .anchor')), await run("getComputedStyle(document.querySelector('h2 .anchor')).opacity")], ['solid', '2px', colour, '1']);
  });

  test('Tab reaches each link and each row of a concept, the arrows still walk the blocks, and the main region says how', async () => {
    await load(TEXTS);
    assert.equal(await run("document.querySelector('main').getAttribute('aria-label')"), 'Материал: стрелки переходят по блокам, Enter открывает замечание');
    assert.deepEqual(await named('main'), ['Материал: стрелки переходят по блокам, Enter открывает замечание']);
    assert.deepEqual(await run("[...document.querySelectorAll('main a[href], main .pl-row')].filter((stop) => stop.tabIndex < 0).map((stop) => stop.outerHTML.slice(0, 60))"), []);
    assert.equal(await run("document.querySelector('#para').tabIndex"), -1);
    await run("document.querySelector('main').focus()");
    const stops = [];
    for (let i = 0; i < 40; i++) { await tab(); stops.push(await run("document.activeElement.id || (document.activeElement.matches('.pl-row') ? 'row' : document.activeElement.className)")); }
    assert.ok(stops.includes('out') && stops.includes('row') && stops.includes('inside'), stops.join(' '));
    await run("document.querySelector('#out').focus()");
    await press('ArrowDown', 40);
    assert.notEqual(await run('document.activeElement.id'), 'out');
    assert.ok(await run("document.activeElement.hasAttribute('data-nw-t')"));
    assert.equal(await run("document.querySelector('#out').tabIndex"), 0);
    await press('ArrowUp', 38);
    assert.equal(await run('document.activeElement.id'), 'out');
    await load(LESSON);
    assert.equal(await run("document.querySelector('main').getAttribute('aria-label')"), 'Material: the arrow keys move between blocks, Enter opens a remark');
  });

  test('on a wide screen a line of running text is at most 72 characters wide and a caption 80, and the boxes around them keep the width of the column', async () => {
    await load(TEXTS);
    await openAll();
    const column = await boxWidth('#pod .table-wrap');
    assert.ok(column > await widthOf('#para', '72ch') + 100, 'the table');
    for (const selector of ['#summary', '#para', '#item', '#note']) {
      const [text, measure] = [await widthOfText(selector), await widthOf(selector, '72ch')];
      assert.ok(text <= measure + 1 && text > measure * 0.8, `${selector}: ${text} px of text, 72ch is ${measure} px`);
    }
    const [caption, measure] = [await widthOfText('#flow > .fig-cap'), await widthOf('#flow > .fig-cap', '80ch')];
    assert.ok(caption <= measure + 1 && caption > measure * 0.8, `caption: ${caption} px of text, 80ch is ${measure} px`);
    assert.equal(await boxWidth('#note'), column);
    assert.ok(await boxWidth('.tldr') > await widthOf('#summary', '72ch') + 100, 'the summary');
    assert.ok(await boxWidth('#flow') - await boxWidth('#flow > .fig-cap') <= 2, 'the caption of a drawing');
  });

  test('the name of the site of a link stays on the line of the last word of the link, whatever the width', async () => {
    await load(TEXTS);
    let wrapped = 0;
    for (let width = 150; width <= 420; width += 15) {
      const [lines, together] = await run(`(() => {
        document.querySelector('#sources').style.width = '${width}px';
        const link = document.querySelector('#out'), name = document.createRange();
        name.selectNodeContents(link.firstChild);
        const lines = new Set([...name.getClientRects()].map((line) => Math.round(line.top))).size;
        return [lines, Math.round(link.clientHeight / parseFloat(getComputedStyle(link).lineHeight)) === lines];
      })()`);
      wrapped += lines > 1 ? 1 : 0;
      assert.ok(together, `at ${width} px the name of the site stands alone`);
    }
    assert.ok(wrapped > 3, `${wrapped} widths wrap the link`);
    assert.equal(await run("getComputedStyle(document.querySelector('#out'), '::after').content"), '"kubernetes.io"');
  });

  for (const [font, family] of [['the font of the system', ''], ['a wide font', WIDE_FONT]]) test(`on the narrowest phone each step of the outline control stands inside its track with its whole name, in ${font}`, async () => {
    await load(TEXTS, NARROWEST);
    await setFont(page, family);
    const [track, steps] = await run("(() => { const edges = (node) => { const box = node.getBoundingClientRect(); return [box.left, box.right]; }; return [edges(document.querySelector('.pl-depth')), [...document.querySelectorAll('.pl-depth button')].map((button) => [...edges(button), ...edges(button.querySelector('span')), Math.round(button.querySelector('span').offsetHeight / parseFloat(getComputedStyle(button).lineHeight)), button.textContent])]; })()");
    assert.equal(steps.length, 3);
    for (const [left, right, nameLeft, nameRight, lines, name] of steps) {
      assert.ok(left >= track[0] && right <= track[1], `a step from ${left} to ${right} in a track from ${track[0]} to ${track[1]}`);
      assert.ok(nameLeft >= left && nameRight <= right, `a name from ${nameLeft} to ${nameRight} in a step from ${left} to ${right}`);
      assert.ok(lines <= name.split(' ').length, `"${name}" breaks inside a word: ${lines} lines`);
    }
  });

  test('on the narrowest phone inline code in a table cell breaks at a space and not inside a name', async () => {
    await load(TEXTS, NARROWEST);
    await openAll();
    const pieces = await run("(() => { const text = document.querySelector('#flag').firstChild, name = document.createRange(); name.setStart(text, text.data.indexOf('LOG_LEVEL')); name.setEnd(text, text.data.length); return name.getClientRects().length; })()");
    assert.equal(pieces, 1);
    assert.equal(await run("getComputedStyle(document.querySelector('#flag')).overflowWrap"), 'break-word');
    assert.ok(await run('document.documentElement.scrollWidth <= innerWidth'));
  });

  test('a state machine shows its own hint only when its caption does not already give the instruction', async () => {
    await load(TEXTS);
    await openAll();
    assert.equal(await run("document.querySelector('#told .mc-now i')"), null);
    assert.equal(await run("document.querySelector('#untold .mc-now i').textContent"), 'Нажми на состояние');
  });

  test('a state machine starts at its first state after a reload, also when the page saved another one', async () => {
    const now = () => run("document.querySelector('#graph [data-state].cur').dataset.state");
    await load(TEXTS);
    await openAll();
    await run("document.querySelector('#graph .mc-ev:not([disabled])').click(); true");
    assert.equal(await now(), 'running');
    assert.ok(await until("Object.values(localStorage).some((value) => value.includes('\"graph\":\"running\"'))"));
    await visit(page, urlOf(TEXTS), WIDE);
    assert.equal(await now(), 'created');
  });

  test('a state machine, an editable schema and a pin speak the language of the page', async () => {
    await load(TEXTS);
    await openAll();
    const said = () => run(`(() => {
      const spoken = (one) => [...one.childNodes].map((node) => node.nodeType === 3 ? node.data : '').join('') + ' ' + ['::before', '::after'].map((side) => getComputedStyle(one, side).content.replace(/^(?:none|normal)$/, '')).join(' ') + ' ' + (one.getAttribute('aria-label') ?? '');
      return [...document.querySelectorAll('#graph, #blocks, #schema, .nw-pin-dot, #graph :not(svg *), #blocks *, #schema :not(pre *, table *)')].map(spoken).filter((text) => /[A-Za-z]{2,}/.test(text) && !/^\\s*(?:created|running|start|json)\\b/.test(text)).map((text) => text.trim());
    })()`);
    assert.deepEqual(await said(), []);
    await run("document.querySelector('#graph .mc-ev:not([disabled])').click(); document.querySelector('#schema .nw-btn').click(); true");
    assert.deepEqual(await said(), []);
  });
});
