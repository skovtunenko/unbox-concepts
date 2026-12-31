import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { pageOf, skill, workspace } from './workspace.mjs';

const script = readFileSync(join(skill, 'assets/page.js'), 'utf8');
const between = (from, to) => { const at = script.indexOf(from), end = script.indexOf(to, at); assert.ok(at >= 0 && end > at, from); return script.slice(at, end); };
const english = [...between('  en: {', '\n').matchAll(/(\w+): '((?:\\.|[^'\\])*)'/g)].map(([, name, text]) => [name, text]);
const PAGE = 'reference/glossary.html', LOADS_LABELS = '<script src="../assets/labels.js"></script>';
const table = (physical) => `<h2 data-group="build"></h2><table><thead><tr><th>名前</th><th>それは何か</th><th>${physical}</th></tr></thead><tbody><tr id="a"><td><b>ポッド</b></td><td>部品。</td><td>記録。</td></tr></tbody></table>`;
function check({ lang, dir = '', labels, load = true }) {
  const folder = workspace('language-');
  writeFileSync(join(folder, 'assets/course.js'), `window.TOPIC = "Pods"; window.GROUPS = [["build", "Build"]]; window.COURSE = [["${PAGE}", "Glossary"]];`);
  if (labels) writeFileSync(join(folder, 'assets/labels.js'), `window.PAGE_LABELS = ${JSON.stringify(Object.fromEntries(labels))};`);
  const html = pageOf('Glossary', table('物理的な形'), { lang }).replace('<html ', `<html ${dir}`);
  writeFileSync(join(folder, PAGE), load && labels ? html.replace('<script src="../assets/page.js">', `${LOADS_LABELS}$&`) : html);
  const { stdout, stderr } = spawnSync(process.execPath, [join(skill, 'scripts/page.mjs'), join(folder, PAGE)], { encoding: 'utf8' });
  return stdout + stderr;
}

describe('a course in any language', () => {
  test('a header with no spaces between its words is a phrase in Japanese', () => assert.doesNotMatch(check({ lang: 'ja' }), /is one word/));
  test('a page in Arabic needs dir="rtl"', () => {
    assert.match(check({ lang: 'ar' }), /✗ .*has no dir="rtl"/);
    assert.doesNotMatch(check({ lang: 'ar', dir: 'dir="rtl" ' }), /dir="rtl"/);
  });
  test('a full table of labels passes, and the check names a label that is absent, unknown or without its {…}', () => {
    assert.doesNotMatch(check({ lang: 'ja', labels: english }), /labels\.js/);
    assert.match(check({ lang: 'ja', labels: english.filter(([name]) => name !== 'respond') }), /⚠ .*labels\.js: 1 of \d+ labels stay English: respond/);
    assert.match(check({ lang: 'ja', labels: [...english, ['answer', '答え']] }), /⚠ .*page\.js has no label answer/);
    assert.match(check({ lang: 'ja', labels: english.map(([name, text]) => [name, name === 'toAnswer' ? '残り' : text]) }), /✗ .*toAnswer needs \{n\}/);
  });
  test('a page that does not load the labels before page.js fails', () => assert.match(check({ lang: 'ja', labels: english, load: false }), /✗ .*does not load labels\.js before page\.js/));
  test('English buttons count in English in a course in another language', () => {
    const counts = (lang, PAGE_LABELS) => runInNewContext(`${between('const LABELS =', 'document.documentElement.style')}${between('function pluralOf(', 'function groupName(')}; [1, 21].map((length) => countOf({ length })).join()`, { document: { documentElement: { lang } }, window: { PAGE_LABELS }, inRow: () => false });
    assert.equal(counts('uk'), '1 block,21 blocks');
    assert.equal(counts('ja'), '1 block,21 blocks');
    assert.equal(counts('ru'), '1 блок,21 блок');
    assert.equal(counts('uk', { blocks: '{n} блок|{n} блоки|{n} блоків' }), '1 блок,21 блок');
  });
  test('a frame that starts at the right fades at the side where its drawing goes on', () => {
    const sides = (direction, scrollLeft) => { const on = []; runInNewContext(`${between('function scrollCue(frame)', '  const repaint =')} mark(); } scrollCue(frame)`, { getComputedStyle: () => ({ direction }), frame: { scrollLeft, clientWidth: 320, scrollWidth: 720, classList: { toggle: (name, yes) => yes && on.push(name) } } }); return on.join(); };
    assert.equal(sides('ltr', 0), 'more-after');
    assert.equal(sides('rtl', 0), 'more-before');
    assert.equal(sides('rtl', -400), 'more-after');
  });
  test('a box of a drawing has room for letters that are as wide as they are high', () => {
    const { layoutFlow, parseFlow } = createRequire(import.meta.url)(join(skill, 'assets/page.js')), LETTER_PX = 12;
    const name = 'オブジェクトストレージ';
    assert.ok(layoutFlow(parseFlow(`a = ${name}`)).boxes.a.w >= name.length * LETTER_PX);
  });
});
