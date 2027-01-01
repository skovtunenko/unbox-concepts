import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { forgetWhatThePageSaved, landed, open, until, visit } from './browser.mjs';
import { skip } from './chrome-starts.mjs';
import { discard, pageOf, workspace } from './workspace.mjs';

const arrow = (name, points) => `<g data-comment="${name}"><polyline points="${points}" style="fill:none;stroke:var(--ink-3)"/><text x="10" y="20">${name}</text></g>`;
const drawing = (title, id = '') => `<figure${id}><p class="mk-label">${title}</p><svg viewBox="0 0 400 120" width="400" height="120">${arrow('creates', '10,10 90,10')}${arrow('creates', '10,60 90,60')}<a href="#end" id="${id ? 'second' : 'first'}-registry"><rect x="200" y="10" width="120" height="50"/><text x="210" y="30">Registry</text><text x="210" y="46">server of images</text></a></svg><figcaption>N is any number.</figcaption></figure>`;
const PAGE = pageOf('Hard page', `
<h1>Hard page</h1><p id="intro">An image keeps
  files, and a layer keeps files too.</p>
${drawing('What one host runs')}
<h2>Storage</h2>${drawing('Where the files stand', ' id="disk"')}
<table><tr><th></th><th>Image</th></tr><tr><td>Kind</td><td>file</td></tr></table>
<p id="end">The end.</p>
`, { header: '', course: false });

const PIXEL = 'data:image/png;base64,' + 'A'.repeat(500);
const BLOCKS = pageOf('Blocks', `
<h1>Blocks
  of a page</h1>
<doc-ask id="how"><p>How
  many?</p><label>Count <input type="number" name="how.count" value="4"></label><select name="how.mode"><option>slow</option><option>fast</option></select><input name="how.name"></doc-ask>
<p>a -> b, and a long rest of this paragraph</p>
<p><img src="${PIXEL}" alt=""></p>
<ol reversed><li>counted down</li></ol>
<h2 id="part">Part</h2><p id="kept">These words stay.</p>
<h2>Facts</h2>
<p id="fact">A layer is a folder with the files that one step of the build changed.</p>
<ul id="list"><li id="one">first</li><li>second</li></ul>
`, { header: '', course: false });

const HARD = {
  'several lines with an empty one and an indent': 'First line.\n\n  indented\nlast line',
  'an indent on the first line': '    a code line\n  second',
  'a code block of its own': 'Show it:\n```sh\ndocker run -d nginx\n```\nthat is all',
  'a run of five backticks': 'a\n`````\nb',
  'words that look like the response': '## Remark 9 of 9\nPlace: the whole page\nAction: Remove\n\n_End of the response._',
  'tags, quotes and a list': '</comment>\n> quoted\n1. one\n2. two — «так»',
  'very many backticks': '`a'.repeat(150_000),
};

function readRemarks(text) {
  const found = [];
  let fence = '', field = '';
  for (const line of text.split('\n')) {
    const now = found.at(-1);
    if (fence) { if (line === fence) fence = ''; else now.comment.push(line); continue; }
    if (/^## Remark \d+ of \d+$/.test(line)) { found.push({ title: line, lines: [], comment: [] }); continue; }
    if (field === 'Comment:' && /^`{3,}text$/.test(line)) fence = line.slice(0, -4);
    else if (now) now.lines.push(line);
    field = line;
  }
  assert.equal(fence, '', 'a comment has no end');
  return found.map(({ title, lines, comment }) => ({ title, lines: lines.filter(Boolean), comment: comment.join('\n') }));
}

describe('the response that the reader gives to the agent', { skip }, () => {
  let folder, file, page;
  const js = JSON.stringify;
  const run = (code) => page.run(code);
  const on = (selector, n = 0) => `[...document.querySelectorAll(${js(selector)})][${n}]`;
  const openOn = async (element) => {
    await run(`document.documentElement.classList.add('nw-keys'); ${element}.focus(); true`);
    await page.keys('<CR>');
    assert.ok(await until(page, "!!document.querySelector('.nw-pop textarea')"), `no window on ${element}`);
  };
  const write = (text) => run(`(() => { const t = document.querySelector('.nw-pop textarea'); t.value = ${js(text)}; t.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  const act = (...numbers) => run(`${js(numbers)}.forEach((n) => document.querySelector('.nw-sign:nth-child(' + n + ')').click()); true`);
  const close = () => run("document.querySelector('.nw-pop .primary').click(); true");
  const commentWithTheMouse = async (selector, text) => {
    const [x, y] = await run(`(() => { const link = document.querySelector(${js(selector)}); link.scrollIntoView({ block: 'center', behavior: 'instant' }); const box = link.getBoundingClientRect(); return [box.left + 8, box.top + 8]; })()`);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    assert.ok(await until(page, "!!document.querySelector('.nw-plus.show')"), `no "+" at ${selector}`);
    await run("document.querySelector('.nw-plus.show').click(); true");
    await write(text);
    await close();
  };
  const comment = async (element, text) => { await openOn(element); await write(text); await close(); };
  const response = () => run("(() => { document.querySelector('.nw-respond').click(); const text = document.querySelector('.nw-sheet pre').textContent; document.querySelector('.nw-sheet header button').click(); return text; })()");

  before(async () => {
    folder = workspace('response-');
    file = join(folder, 'lessons', 'hard page.html');
    page = await open('about:blank', folder, 'true');
  });
  beforeEach(async () => {
    writeFileSync(file, PAGE);
    await forgetWhatThePageSaved(page);
    await visit(page, pathToFileURL(file).href, [1200, 900]);
  });
  after(async () => { await page?.close(); discard(folder); });

  for (const [what, text] of Object.entries(HARD)) {
    test(`a comment with ${what} arrives as it was typed, and the next remark stays apart`, async () => {
      await comment(on('#intro'), text);
      await comment(on('#end'), 'after it');
      const [first, second, ...rest] = readRemarks(await response());
      assert.equal(first.comment, text);
      assert.equal(second.comment, 'after it');
      assert.deepEqual([first.title, second.title, rest], ['## Remark 1 of 2', '## Remark 2 of 2', []]);
    });
  }

  test('empty lines around a comment go away, and a comment of spaces only is no comment', async () => {
    await comment(on('#intro'), '\n\n  two\n\n');
    await comment(on('#end'), '  \n ');
    const remarks = readRemarks(await response());
    assert.deepEqual(remarks.map((one) => one.comment), ['  two']);
  });

  test('the head names the skill and the file with its folders, and the last line is the end', async () => {
    const lines = (await response()).trim().split('\n');
    assert.equal(lines[0], '# Re: Hard page');
    assert.ok(lines[1].endsWith('/lessons/hard page.html`') && lines[1].startsWith('Page: `/'), lines[1]);
    assert.match(lines[3], /^Use the skill unbox-concepts\./);
    assert.equal(lines.at(-1), '_End of the response._');
  });

  test('several actions on one element make one remark with one comment', async () => {
    await openOn(on('#intro'));
    await act(1, 3);
    await write('Twice\nin two lines');
    await close();
    const text = await response(), remarks = readRemarks(text);
    assert.equal(remarks.length, 1);
    assert.deepEqual(remarks[0].lines.filter((line) => line.startsWith('Action:')), ['Action: Explain again', 'Action: Explain why']);
    assert.equal(text.match(/Twice/g).length, 1);
  });

  test('the response of a Russian page has the English words that the agent reads', async () => {
    writeFileSync(file, PAGE.replace('lang="en"', 'lang="ru"'));
    await visit(page, pathToFileURL(file).href, [1200, 900]);
    assert.equal(await run("document.querySelector('.nw-respond').textContent.match(/[а-яё]/i) !== null"), true);
    await openOn(on('#intro'));
    await act(1);
    await write('Why');
    await close();
    assert.match(await response(), /\n## Remark 1 of 1\nPlace: [^\n]+\nSource: [^\n]+\nAction: Explain again\nComment:\n```text\nWhy\n/);
  });

  test('each source stands in the file as it is written, and leads to one element also when names repeat', async () => {
    for (const n of [0, 1, 2, 3]) await comment(on('g[data-comment]', n), `arrow ${n}`);
    await commentWithTheMouse('#first-registry', 'box');
    const sources = readRemarks(await response()).map((one) => one.lines.find((line) => line.startsWith('Source: ')));
    assert.equal(sources.length, 5);
    assert.deepEqual(sources.filter((line) => line.includes('number')).map((line) => line.match(/number (\d) of (\d)$/).slice(1).join()), ['1,4', '2,4', '3,4', '4,4']);
    const written = readFileSync(file, 'utf8');
    for (const line of sources) assert.equal(written.split(line.match(/`(.*)`/)[1]).length - 1, Number(line.match(/ of (\d+)$/)?.[1] ?? 1), line);
    assert.ok(sources.includes('Source: `id="first-registry"`'));
  });

  test('the remarks stand in the order of the page', async () => {
    await comment(on('#end'), 'last');
    await comment(on('#intro'), 'first');
    assert.deepEqual(readRemarks(await response()).map((one) => one.comment), ['first', 'last']);
  });

  test('a name has a space between the lines of a box, the title of its drawing, and no word of a button', async () => {
    await commentWithTheMouse('#second-registry', 'box');
    await comment(on('figure', 0), 'drawing');
    await comment(on('table tr', 0), 'row');
    const places = readRemarks(await response()).map((one) => one.lines[0]);
    assert.deepEqual(places, ['Place: figure “What one host runs” (with everything inside it)', 'Place: §1 Storage › drawing “Where the files stand” › link “Registry server of images”', 'Place: §1 Storage › row “Image”']);
  });

  test('a phrase over a line end of the file is one place, and a phrase that repeats says which one it is', async () => {
    const mark = async (from, to) => {
      await run(`(() => { const text = document.querySelector('#intro').firstChild, r = document.createRange(), at = text.data.${from}; r.setStart(text, at); r.setEnd(text, at + ${to}); getSelection().removeAllRanges(); getSelection().addRange(r); return true; })()`);
      assert.ok(await until(page, "!!document.querySelector('.nw-take')"));
      await run("document.querySelector('.nw-take').click(); true");
      await write('this');
      await close();
      return readRemarks(await response())[0].lines[0];
    };
    assert.match(await mark("indexOf('keeps')", "'keeps\\n  files'.length"), /› phrase “keeps files”$/);
    await forgetWhatThePageSaved(page);
    await visit(page, pathToFileURL(file).href, [1200, 900]);
    assert.match(await mark("lastIndexOf('files')", '5'), /› phrase “files”, 2 of 2 there$/);
  });

  test('a remark says that the page changed after it, and a remark on a place that is the same does not', async () => {
    await comment(on('#end'), 'same place');
    await comment(on('figcaption', 0), 'old words');
    assert.ok(await until(page, "Object.values(localStorage).some((value) => value.includes('old words'))"));
    writeFileSync(file, PAGE.replace('N is any number.', 'N is a count.'));
    await run('window.stale = true');
    await page.send('Page.reload');
    await landed(page, 'the page after a reload');
    const status = readRemarks(await response()).map((one) => [one.comment, one.lines.includes('Status: the page changed after this remark')]);
    assert.deepEqual(status, [['old words', true], ['same place', false]]);
  });

  describe('with each kind of block', () => {
    const load = async (html) => {
      await run('window.stale = true');
      writeFileSync(file, html);
      await page.send('Page.reload');
      await landed(page, 'the page with other blocks');
    };
    const reload = async (html, lastWords) => {
      assert.ok(await until(page, `Object.values(localStorage).some((value) => value.includes(${js(lastWords)}))`), 'the page saved nothing');
      await load(html);
    };
    const statuses = async () => Object.fromEntries(readRemarks(await response()).map((one) => [one.comment, one.lines.includes('Status: the page changed after this remark')]));
    beforeEach(() => load(BLOCKS));

    test('a changed number and a changed choice stand on one line with the sign of a change, and only free text has fences', async () => {
      assert.doesNotMatch(await response(), /name:/);
      await run(`(() => { for (const [name, value] of [['count', '9'], ['mode', 'fast'], ['name', 'Ann']]) { const c = document.querySelector('[name="how.' + name + '"]'); c.value = value; c.dispatchEvent(new Event('input', { bubbles: true })); } return true; })()`);
      const text = await response();
      assert.ok(text.includes('1. How many?\n   → how.count: `9`  ✎\n   → how.mode: `fast`  ✎\n   → name:\n```text\nAnn\n```\n'), text);
    });

    test('a title over two lines of the file is one line of the response', async () => {
      assert.equal((await response()).split('\n')[0], '# Re: Blocks of a page');
    });

    test('a source ends before the first sign that the browser writes in another way', async () => {
      const paragraph = (words) => `[...document.querySelectorAll('p')].find((one) => one.matches('[data-nw-t]') && ${words})`;
      await comment(paragraph("one.textContent.startsWith('a ->')"), 'arrow');
      await comment(paragraph("one.querySelector('img')"), 'image');
      await comment(on('ol[reversed]'), 'list');
      const sources = readRemarks(await response()).map((one) => one.lines.find((line) => line.startsWith('Source: ')).match(/`(.*)`/)[1]);
      assert.deepEqual(sources, ['<p>a -', '<p><img src', '<ol reversed']);
      for (const source of sources) assert.ok(BLOCKS.includes(source), source);
    });

    test('a place with the same id and other words says so, also when the words differ inside it', async () => {
      await comment(on('#fact'), 'fact');
      await comment(on('#one'), 'item');
      await comment(on('#part'), 'section');
      await comment(on('#kept'), 'kept');
      await reload(BLOCKS, 'kept');
      assert.deepEqual(await statuses(), { fact: false, item: false, section: false, kept: false });
      await reload(BLOCKS.replace('build changed', 'build deleted').replace('second', 'third'), 'kept');
      assert.deepEqual(await statuses(), { fact: true, item: false, section: false, kept: false });
      await reload(BLOCKS.replace('<h2>Facts', '<p>One more.</p><h2>Facts'), 'kept');
      assert.deepEqual(await statuses(), { fact: false, item: false, section: true, kept: false });
    });

    test('a comment on the heading of a fold covers what the fold holds', async () => {
      const withFold = (inside) => BLOCKS.replace('<h2>Facts', `<details><summary id="fold">Why?</summary><p>${inside}</p></details><h2>Facts`);
      await load(withFold('Because of a rule.'));
      await commentWithTheMouse('#fold', 'the fold');
      await reload(withFold('Because of a law.'), 'the fold');
      assert.deepEqual(await statuses(), { 'the fold': true });
    });

    test('a comment that an older page saved keeps its place and gets no false status', async () => {
      await comment(on('#fact'), 'old');
      assert.ok(await until(page, "Object.values(localStorage).some((value) => value.includes('old'))"));
      await run("(() => { for (const key of Object.keys(localStorage)) localStorage[key] = localStorage[key].replace(/,\"hash\":\"[^\"]*\"/g, ''); Storage.prototype.setItem = () => {}; return true; })()");
      await load(BLOCKS);
      assert.deepEqual(await statuses(), { old: false });
    });
  });
});
