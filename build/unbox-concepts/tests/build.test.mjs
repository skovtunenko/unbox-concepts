import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { KINDS, PART_NAME, built, partNames, partsFolder, shippedFile } from '../page/build.mjs';
import { temporary } from './workspace.mjs';

const numberOf = (name) => name.slice(0, 2);

for (const kind of KINDS) {
  test(`the shipped page.${kind} equals the build of its parts`, () => {
    assert.ok(built(kind).equals(readFileSync(shippedFile(kind))), `page.${kind} differs: move a hand change into the parts, then run node build/productivity/unbox-concepts/page/build.mjs`);
  });

  test(`every file in the ${kind} folder is a part with a two-digit number and a name`, () => {
    const strays = readdirSync(partsFolder(kind)).filter((name) => name !== '.claude').filter((name) => !PART_NAME.test(name) || !name.endsWith(`.${kind}`));
    assert.deepEqual(strays, []);
  });

  test(`the ${kind} parts have unique numbers and join in the order of those numbers`, () => {
    const numbers = partNames(kind).map(numberOf);
    assert.deepEqual(numbers, [...new Set(numbers)].sort());
  });
}

test('a round corner of a shape has a unit, because Safari and Firefox ignore a bare number', () => {
  assert.deepEqual(readFileSync(shippedFile('css'), 'utf8').match(/\br[xy]:\s*\d+\s*[;}]/g), null);
});

test('page.js opens in the head part and closes in the tail part', () => {
  const names = partNames('js');
  assert.equal(names[0], '00-head.js');
  assert.equal(names.at(-1), '99-tail.js');
  assert.match(readFileSync(join(partsFolder('js'), names[0]), 'utf8'), /\*\/\n\(function \(\) \{\n'use strict';\n$/);
  assert.equal(readFileSync(join(partsFolder('js'), names.at(-1)), 'utf8'), '})();\n');
});

for (const name of partNames('js').slice(1, -1)) {
  test(`the part js/${name} parses by itself`, () => {
    assert.doesNotThrow(() => new Function(`'use strict';\n${readFileSync(join(partsFolder('js'), name), 'utf8')}`));
  });
}

for (const name of partNames('css')) {
  test(`the part css/${name} closes every block and comment that it opens`, () => {
    const rules = readFileSync(join(partsFolder('css'), name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/"[^"\n]*"|'[^'\n]*'/g, '');
    assert.doesNotMatch(rules, /\/\*/);
    assert.equal(rules.split('{').length, rules.split('}').length);
  });
}

test('--check names a shipped file that differs and the command that repairs it, and the build repairs it', () => {
  const copy = temporary('unbox-page-');
  const page = join(copy, 'build/productivity/unbox-concepts/page');
  const assets = join(copy, 'skills/productivity/unbox-concepts/assets');
  cpSync(join(partsFolder('js'), '..'), page, { recursive: true });
  mkdirSync(assets, { recursive: true });
  for (const kind of KINDS) cpSync(shippedFile(kind), join(assets, `page.${kind}`));
  const build = (...args) => spawnSync('node', [join(page, 'build.mjs'), ...args], { encoding: 'utf8' });
  assert.equal(build('--check').status, 0);

  appendFileSync(join(page, 'css', partNames('css').at(-1)), '.new-rule { color: red; }\n');
  const shippedBefore = readFileSync(join(assets, 'page.css'));
  const check = build('--check');
  assert.equal(check.status, 1);
  assert.match(check.stderr, /skills\/productivity\/unbox-concepts\/assets\/page\.css differs/);
  assert.doesNotMatch(check.stderr, /page\.js differs/);
  assert.match(check.stderr, /node build\/productivity\/unbox-concepts\/page\/build\.mjs/);
  assert.ok(shippedBefore.equals(readFileSync(join(assets, 'page.css'))));

  assert.equal(build().status, 0);
  assert.match(readFileSync(join(assets, 'page.css'), 'utf8'), /\.new-rule \{ color: red; \}\n$/);
  assert.equal(build('--check').status, 0);
  assert.equal(build('--chekc').status, 2);
});
