import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { open } from './browser.mjs';
import { PEEK, clickOn, inFrame, inPage, until as untilIn, visit } from './browser.mjs';
import { skip } from './chrome-starts.mjs';
import { discard, pageOf, skill, workspace } from './workspace.mjs';

const GLOSSARY = 'reference/glossary.html', MAP = 'reference/concepts.html', SENT = 'sent/glossary.packed.html';
const WIDE = [1280, 900], PHONE = [390, 800], LOW = [1280, 420];
const OWN_HEADER = 'What survives a restart of the Pod';
const PAGE_SCROLLS_TO_ITS_ADDRESS_AFTER_MS = 60;

const rowOf = (id, cells) => `<tr id="${id}">${cells.map((cell) => `<td>${cell}</td>`).join('')}</tr>`;
const tableOf = (id, heads, rows) => `<table id="${id}"><thead><tr>${heads.map((head) => (head === OWN_HEADER ? `<th data-own>${head}</th>` : `<th>${head}</th>`)).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
const manyRows = Array.from({ length: 12 }, (_, i) => rowOf(`part-${i + 1}`, [`<b>Part ${i + 1}</b>`, 'A program of the cluster that does one job.', 'A process on a machine.']));
const glossary = [
  '<h2 id="parts" data-group="parts"></h2>',
  tableOf('part-terms', ['Name', 'What it is', 'What it is physically'], manyRows),
  '<h2 id="settings" data-group="settings"></h2>',
  tableOf('setting-terms', ['Name', 'What it is', 'What it is physically', OWN_HEADER], [
    rowOf('config', ['<b>Config</b> <a href="concepts.html#config">on the map</a>', 'Settings for a Pod.<dl class="kv"><dt>How much data it holds</dt><dd>1 MiB at most.</dd></dl>', 'A record in the database.', 'All of it: the record is not in the Pod.']),
    rowOf('scratch', ['<b>Scratch folder</b> <a href="concepts.html#scratch">on the map</a>', 'A folder that the containers of one Pod share.', 'A folder on the disk of the machine.', 'Nothing: the folder goes with the Pod.']),
    rowOf('long', ['<b>PersistentVolumeClaimWithAVeryLongName</b>', 'A request for a disk.', 'A record in the database.', 'All of it.']),
  ]),
].join('');
const map = `<figure><p class="mk-label">Cluster: what stands where</p><svg viewBox="0 0 600 200" width="600" height="200"><a href="glossary.html#config" data-comment="Config" data-group="settings"><rect x="20" y="60" width="120" height="50"/><text x="80" y="90">Config</text></a><a href="glossary.html#scratch" data-comment="Scratch folder" data-group="settings"><rect x="220" y="60" width="120" height="50"/><text x="280" y="90">Scratch</text></a></svg><figcaption>Two boxes.</figcaption></figure>`;
const pages = {
  [GLOSSARY]: pageOf('Glossary', glossary),
  [MAP]: pageOf('Map', map),
  'assets/course.js': 'window.TOPIC = "Kubernetes"; window.GROUPS = [["parts", "Parts"], ["settings", "Settings and disk"]]; window.COURSE = [["reference/concepts.html", "Map"], ["reference/glossary.html", "Glossary"]];',
};

function headings() {
  return [...document.querySelectorAll('main h2')].map((heading) => {
    const text = getComputedStyle(heading), key = heading.querySelector('.gl-key'), box = key && getComputedStyle(key, '::before');
    return {
      id: heading.id,
      font: [text.fontFamily, text.fontSize, text.fontWeight, text.lineHeight, text.color].join(' | '),
      line: [text.borderBottomWidth, text.borderBottomStyle].join(' '),
      key: key && [key.textContent, box.width, box.height, box.borderTopWidth, box.borderTopStyle].join(' '),
      pills: heading.querySelectorAll('.pill').length,
    };
  });
}

function columnsOf(id) {
  const table = document.getElementById(id).closest('table');
  const ground = (cell) => getComputedStyle(cell).backgroundColor;
  return {
    group: table.parentElement.dataset.group,
    heads: [...table.querySelectorAll('thead th')].map((head) => ({
      text: head.textContent,
      scope: head.getAttribute('scope'),
      own: head.hasAttribute('data-own'),
      ground: ground(head),
      weight: +getComputedStyle(head).fontWeight,
    })),
    rows: [...table.querySelectorAll('tbody tr')].map((row) => [...row.cells].map((cell) => ({
      own: cell.hasAttribute('data-own'),
      label: cell.dataset.label ?? null,
      ground: ground(cell),
      weight: +getComputedStyle(cell).fontWeight,
    }))),
  };
}

function headerOver(rowId) {
  const row = document.getElementById(rowId), head = row.closest('table').querySelector('thead th');
  const at = (element) => { const box = element.getBoundingClientRect(); return [Math.round(box.top), Math.round(box.bottom)]; };
  return { head: at(head), row: at(row), position: getComputedStyle(head).position };
}

function cardOf(rowId) {
  const row = document.getElementById(rowId);
  const box = (element) => { const b = element.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right) }; };
  const cells = [...row.cells].map((cell) => {
    const label = getComputedStyle(cell, '::before'), value = getComputedStyle(cell);
    return {
      display: value.display,
      text: cell.textContent.replace(/\s+/g, ' ').trim(),
      label: label.content === 'none' ? null : JSON.parse(label.content),
      labelSize: parseFloat(label.fontSize),
      labelWeight: +label.fontWeight,
      labelOnItsOwnLine: label.display === 'block',
      valueSize: parseFloat(value.fontSize),
      valueWeight: +value.fontWeight,
      own: cell.hasAttribute('data-own'),
      box: box(cell),
    };
  });
  const facts = [...row.querySelectorAll('dl.kv dt')].map((label) => {
    const value = label.nextElementSibling;
    return {
      label: label.textContent,
      value: value.textContent,
      labelSize: parseFloat(getComputedStyle(label).fontSize),
      labelWeight: +getComputedStyle(label).fontWeight,
      valueSize: parseFloat(getComputedStyle(value).fontSize),
      valueWeight: +getComputedStyle(value).fontWeight,
      labelOverValue: label.getBoundingClientRect().bottom <= value.getBoundingClientRect().top + 1,
      framed: parseFloat(getComputedStyle(label.parentElement).borderTopWidth) > 0 && getComputedStyle(label.parentElement).display !== 'block',
    };
  });
  return {
    cards: document.documentElement.classList.contains('nw-cards'),
    headerRow: getComputedStyle(row.closest('table').querySelector('thead')).display,
    rows: row.closest('tbody').rows.length,
    border: parseFloat(getComputedStyle(row).borderTopWidth),
    cells,
    facts,
    sideways: document.documentElement.scrollWidth - innerWidth,
    widestCell: Math.max(...cells.map((cell) => cell.box.right)) - innerWidth,
  };
}

function linkToTheMap(rowId) {
  const cell = document.getElementById(rowId).cells[0], name = cell.querySelector('b').getBoundingClientRect(), link = cell.querySelector('a.nw-onmap').getBoundingClientRect();
  return { under: link.top >= name.bottom - 1, sameLine: Math.abs((link.top + link.bottom) / 2 - (name.top + name.bottom) / 2) < 6, afterName: link.left >= name.right, height: link.height };
}

describe('the glossary: headings of groups, columns, rows as cards', { skip }, () => {
  let folder, page;
  const run = (code) => page.run(code);
  const until = (code) => untilIn(page, code);
  const load = (file, size = WIDE) => visit(page, pathToFileURL(folder).href + '/' + file, size);
  const click = (selector) => clickOn(page, selector);
  const insideTheWindow = async (code) => {
    assert.ok(await until("parseFloat(document.querySelector('.nw-peek')?.style.height) > 0"));
    return inFrame(page, PEEK, code);
  };
  const labelsAreTitles = (card) => {
    for (const cell of card.cells.filter((one) => one.label !== null)) {
      assert.ok(cell.labelSize >= cell.valueSize, `the label "${cell.label}" is ${cell.labelSize}px over a text of ${cell.valueSize}px`);
      assert.ok(cell.labelWeight > cell.valueWeight, `the label "${cell.label}" is not heavier than its text`);
      assert.ok(cell.labelOnItsOwnLine, `the label "${cell.label}" shares a line with its text`);
    }
    for (const fact of card.facts) {
      assert.ok(fact.labelSize >= fact.valueSize, `the label "${fact.label}" is ${fact.labelSize}px over a text of ${fact.valueSize}px`);
      assert.ok(fact.labelWeight > fact.valueWeight, `the label "${fact.label}" is not heavier than its text`);
      assert.ok(fact.labelOverValue && !fact.framed, `the fact "${fact.label}" is not a compact part of its row`);
    }
  };

  before(async () => {
    folder = workspace('glossary-');
    for (const [name, text] of Object.entries(pages)) writeFileSync(join(folder, name), text);
    page = await open(pathToFileURL(join(folder, GLOSSARY)).href, folder, 'document.documentElement.dataset.nwReady', WIDE.join(','));
  });
  after(async () => { await page?.close(); discard(folder); });

  test('the heading of each group of the glossary has the same font and the same line, and each shows its colour with the words that say what it is', async () => {
    await load(GLOSSARY);
    const [first, second] = await run(inPage(headings));
    assert.equal(first.font, second.font);
    assert.equal(first.line, second.line);
    assert.match(first.line, /^[1-9][\d.]*px solid$/);
    for (const { key } of [first, second]) assert.match(key, /^colour on the map 20px 14px [1-9][\d.]*px solid$/);
    assert.deepEqual([first.pills, second.pills], [0, 0]);
  });

  test('the heading of a group is its name, with no count of the rows that the reader sees below it', async () => {
    await load(GLOSSARY);
    assert.deepEqual(await run("[...document.querySelectorAll('main h2')].map((heading) => heading.textContent)"), ['§B.1 Parts#colour on the map', '§B.2 Settings and disk#colour on the map']);
    assert.equal(await run("document.querySelector('#settings').dataset.title"), 'Settings and disk');
  });

  test('a column that only one group has has the ground of the colour of the group in its header and in each cell', async () => {
    await load(GLOSSARY);
    const own = await run(inPage(columnsOf, 'config')), common = await run(inPage(columnsOf, 'part-1'));
    assert.equal(own.group, 'settings');
    assert.deepEqual(own.heads.map((head) => head.own), [false, false, false, true]);
    assert.deepEqual(common.heads.map((head) => head.own), [false, false, false]);
    for (const row of own.rows) {
      assert.deepEqual(row.map((cell) => cell.own), [false, false, false, true]);
      assert.notEqual(row[3].ground, row[2].ground);
      assert.equal(row[3].ground, own.heads[3].ground);
    }
  });

  test('a header of a column is a column header for a screen reader, heavier than the cells under it, and each cell under it carries its text as a label', async () => {
    await load(GLOSSARY);
    for (const id of ['config', 'part-1']) {
      const { heads, rows } = await run(inPage(columnsOf, id));
      for (const [at, head] of heads.entries()) {
        assert.equal(head.scope, 'col');
        assert.ok(head.weight > rows[0][at].weight, `"${head.text}" is not heavier than a cell`);
      }
      assert.deepEqual(rows[0].map((cell) => cell.label), [null, ...heads.slice(1).map((head) => head.text)]);
    }
  });

  test('the header row of a long table stays at the top of the screen while its rows scroll under it, and leaves with its table', async () => {
    await load(GLOSSARY, LOW);
    await run("document.querySelector('#part-9').scrollIntoView({ block: 'center' })");
    const middle = await run(inPage(headerOver, 'part-9'));
    assert.equal(middle.position, 'sticky');
    assert.equal(middle.head[0], 0);
    await run("document.querySelector('#long').scrollIntoView({ block: 'center' })");
    const [top, bottom] = (await run(inPage(headerOver, 'part-9'))).head;
    assert.ok(bottom <= 0, `the header row of the first table is still on the screen at ${top}..${bottom}`);
  });

  test('a row that a link opens stands under the header row, not behind it', async () => {
    await load(MAP, LOW);
    await load(`${GLOSSARY}#part-11`, LOW);
    await page.passes(PAGE_SCROLLS_TO_ITS_ADDRESS_AFTER_MS);
    assert.ok(await run(inPage(() => document.getElementById('part-11').getBoundingClientRect().top < innerHeight)));
    const { head, row } = await run(inPage(headerOver, 'part-11'));
    assert.equal(head[0], 0);
    assert.ok(row[0] >= head[1], `the row starts at ${row[0]} and the header row ends at ${head[1]}`);
  });

  test('on a wide screen a row of the glossary is a row of a table, and the link to the map stands under each name', async () => {
    await load(GLOSSARY);
    const card = await run(inPage(cardOf, 'config'));
    assert.equal(card.cards, false);
    assert.equal(card.headerRow, 'table-header-group');
    assert.deepEqual(card.cells.map((cell) => [cell.display, cell.label]), Array(4).fill(['table-cell', null]));
    assert.ok(card.cells.every((cell, at) => !at || cell.box.left >= card.cells[at - 1].box.right - 1));
    for (const id of ['config', 'scratch']) assert.equal((await run(inPage(linkToTheMap, id))).under, true, id);
    labelsAreTitles(card);
  });

  test('on a phone a row of the glossary is a card: the name is its title, each other cell stands under the title of its column, and nothing scrolls sideways', async () => {
    await load(GLOSSARY, PHONE);
    for (const id of ['config', 'long', 'part-1']) {
      const card = await run(inPage(cardOf, id));
      assert.equal(card.cards, true);
      assert.equal(card.headerRow, 'none');
      assert.ok(card.border > 0);
      assert.equal(card.cells[0].label, null);
      assert.ok(card.cells[0].valueSize > card.cells[1].valueSize && card.cells[0].text.length > 0);
      const heads = id === 'part-1' ? ['What it is', 'What it is physically'] : ['What it is', 'What it is physically', OWN_HEADER];
      assert.deepEqual(card.cells.slice(1).map((cell) => cell.label), heads);
      assert.ok(card.cells.every((cell, at) => !at || cell.box.top >= card.cells[at - 1].box.bottom - 1), 'the cells of a card stand one under another');
      assert.ok(card.sideways <= 0 && card.widestCell <= 0, `${id}: ${card.sideways}px of the page and ${card.widestCell}px of a cell are off the screen`);
      labelsAreTitles(card);
    }
    const link = await run(inPage(linkToTheMap, 'config'));
    assert.deepEqual([link.sameLine, link.afterName], [true, true]);
  });

  test('on a phone the column of the group keeps its ground in each card', async () => {
    await load(GLOSSARY, PHONE);
    const card = await run(inPage(cardOf, 'scratch')), { rows } = await run(inPage(columnsOf, 'scratch'));
    assert.deepEqual(card.cells.map((cell) => cell.own), [false, false, false, true]);
    assert.notEqual(rows[1][3].ground, rows[1][2].ground);
  });

  test('a table goes back from cards to rows when the screen gets wide', async () => {
    await load(GLOSSARY, PHONE);
    assert.equal((await run(inPage(cardOf, 'config'))).cards, true);
    await page.send('Emulation.setDeviceMetricsOverride', { width: WIDE[0], height: WIDE[1], deviceScaleFactor: 1, mobile: false });
    assert.ok(await until("!document.documentElement.classList.contains('nw-cards')"));
  });

  test('the window over the map shows the row as the same card: the name, each title of a column with its cell, the column of the group and the fact of the row', async () => {
    await load(MAP);
    await click('a[href="glossary.html#config"]');
    const card = await insideTheWindow(inPage(cardOf, 'config'));
    assert.equal(card.cards, true);
    assert.equal(card.rows, 1);
    assert.equal(card.headerRow, 'none');
    assert.equal(card.border, 0);
    assert.equal(card.cells[0].text, 'Config');
    assert.deepEqual(card.cells.slice(1).map((cell) => [cell.label, cell.text]), [
      ['What it is', 'Settings for a Pod.How much data it holds1 MiB at most.'],
      ['What it is physically', 'A record in the database.'],
      [OWN_HEADER, 'All of it: the record is not in the Pod.'],
    ]);
    assert.deepEqual(card.cells.map((cell) => cell.own), [false, false, false, true]);
    assert.deepEqual(card.facts.map((fact) => [fact.label, fact.value]), [['How much data it holds', '1 MiB at most.']]);
    assert.ok(card.sideways <= 0);
    labelsAreTitles(card);
  });

  test('the response names a row of the glossary by its name, without the link to the map and without the other cells', async () => {
    await load(GLOSSARY);
    await run('localStorage.clear()');
    for (const [id, remark] of [['config', 'the first remark'], ['part-2', 'the second remark']]) {
      await run(`document.getElementById('${id}').focus()`);
      await page.keys('<CR>');
      assert.ok(await until("!!document.querySelector('.nw-pop textarea')"));
      await click('.nw-pop textarea');
      await page.send('Input.insertText', { text: remark });
      await click('.nw-pop .primary');
      assert.ok(await until("!document.querySelector('.nw-pop textarea')"));
    }
    await run("document.querySelector('.nw-respond').click()");
    const response = await run("document.querySelector('.nw-sheet pre').textContent");
    assert.match(response, /› row “Config” \(with everything inside it\)\nSource: `id="config"`\nComment:\n```text\nthe first remark\n```\n/);
    assert.match(response, /› row “Part 2”\nSource: `id="part-2"`\nComment:\n```text\nthe second remark\n```\n/);
    assert.doesNotMatch(response, /on the map|Settings for a Pod|A program of the cluster/);
    await run('localStorage.clear()');
  });

  test('a glossary that is packed into one file and sent to a phone keeps its headings and its cards', async () => {
    mkdirSync(join(folder, 'sent'));
    execFileSync('node', [join(skill, 'scripts/page.mjs'), join(folder, GLOSSARY), '--pack', '--quiet', '-o', join(folder, SENT)]);
    await load(SENT, PHONE);
    const card = await run(inPage(cardOf, 'config'));
    assert.equal(card.cards, true);
    assert.deepEqual(card.cells.slice(1).map((cell) => cell.label), ['What it is', 'What it is physically', OWN_HEADER]);
    assert.ok(card.sideways <= 0);
  });

  test('the link to the map in a card of a phone opens the window over the page, and the cards behind it do not scroll sideways', async () => {
    await load(GLOSSARY, PHONE);
    assert.equal((await run(inPage(cardOf, 'scratch'))).cards, true);
    await click('#scratch a.nw-onmap');
    assert.ok(await until("parseFloat(document.querySelector('.nw-peek')?.style.height) > 0"));
    assert.ok(await run('document.documentElement.scrollWidth <= innerWidth'));
  });
});
