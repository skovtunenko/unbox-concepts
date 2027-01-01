import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { skill } from './workspace.mjs';

createRequire(import.meta.url)(join(skill, 'assets/page.js'));
const { highlightLines } = globalThis.HtmlPlan;

const ENTITY = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&amp;': '&' };
const textOf = (html) => html.replace(/<[^>]*>/g, '').replace(/&(?:lt|gt|quot|amp);/g, (entity) => ENTITY[entity]);
const painted = (html, kind) => [...html.matchAll(new RegExp(`<span class="tk-${kind}">((?:(?!</?span).)*)</span>`, 'g'))].map(([, text]) => textOf(text)).join('');
const wholeLines = (code, lang, kind) => highlightLines(code.join('\n'), lang).map((line, at) => code[at] !== '' && painted(line, kind) === code[at]);

for (const [lang, code, kind, expected] of [
  ['js', ['/* one', '   return two', '*/', 'run()'], 'c', [true, true, true, false]],
  ['css', ['/* a: b', '   c: d */', '.x { color: red }'], 'c', [true, true, false]],
  ['html', ['<!-- one', '     two -->', '<p>'], 'c', [true, true, false]],
  ['py', ['"""one', 'return two"""', 'run()'], 's', [true, true, false]],
  ['go', ['`one', '${ return two`', 'run()'], 's', [true, true, false]],
  ['js', ['`one ${name(`in ${"}"}`)}', 'return two`', 'run()'], 's', [true, true, false]],
]) test(`in ${lang}, each line of ${JSON.stringify(code[0])} has its colour, and the code after it has not`, () => assert.deepEqual(wholeLines(code, lang, kind), expected));

test('a quote or a backtick in a regular expression starts no string', () => {
  const [, second] = highlightLines("const quoted = /[`'\"]/g;\nreturn quoted;", 'js'); assert.equal(painted(second, 's'), ''); assert.equal(painted(second, 'k'), 'return');
});

for (const [lang, code] of [['http', ['GET / HTTP/1.1', 'Accept: */*', 'Host: example.com']], ['nginx', ['allow /api/*', 'deny all']]])
  test(`a star in an address of ${lang} colours no other line as a comment`, () => assert.ok(highlightLines(code.join('\n'), lang).every((line, at) => /\/\*$/.test(code[at]) || !painted(line, 'c'))));

test('a selector of two lines has no colour of a value on its second line, and a rule of css keeps its text', () => {
  const code = ['a:hover > b,', '.x::after { content: "one"; color: red; }']; const lines = highlightLines(code.join('\n'), 'css');
  assert.deepEqual(lines.map(textOf), code); assert.ok(!painted(lines[1], 's').includes('.x'));
});
