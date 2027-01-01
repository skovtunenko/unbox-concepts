import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { skill, temporary } from './workspace.mjs';

const PARSERS = ['04-utils-parsers.js', '08-machine-layout.js'].map((name) => join(import.meta.dirname, '../page/js', name));
const SCRIPTS = readdirSync(join(skill, 'scripts')).filter((name) => name.endsWith('.mjs')).map((name) => join(skill, 'scripts', name));
const STARTS = /(?:\berr|\bwarn|errors\.push|problems\.push|\badd)\((?=[`'])|\btext: (?=[`'])/g;
const FIXES = 'accept|add|ask|choose|cite|copy|correct|cut|default|draw|drop|end|expected|explain|fold|give|group|include|indent|join|keep|leave|link|make|mark|mix|move|name|needs|paste|pass|point|pre-select|put|quote|reflow|remove|restore|say|set|show|should be|should look like|shorten|slice|split|stack|start|take|trim|update|use|vary|wrap|write|check';
const SAYS_HOW = new RegExp(`\\b(?:${FIXES})\\b`, 'i');
const HAS_ONLY_THE_PARSER_TEXT = /^\$\{at\}: \$\{(?:e|e\.message)\}$|^line \$\{lineOf\(problem\.index\)\}: \$\{problem\.text\}$/;

function endOfText(source, from) {
  const quote = source[from];
  for (let at = from + 1; at < source.length; at += 1) {
    if (source[at] === '\\') at += 1;
    else if (source[at] === quote) return at;
    else if (quote === '`' && source.startsWith('${', at)) at = endOfHole(source, at + 2);
  }
  return source.length;
}
function endOfHole(source, from) {
  for (let at = from, open = 1; at < source.length; at += 1) {
    if ('`\'"'.includes(source[at])) at = endOfText(source, at);
    else if (source[at] === '{') open += 1;
    else if (source[at] === '}' && --open === 0) return at;
  }
  return source.length;
}
const withNoHoles = (message) => {
  let text = '';
  for (let at = 0; at < message.length; at += 1) {
    if (message.startsWith('${', at)) at = endOfHole(message, at + 2);
    else text += message[at];
  }
  return text;
};
const messagesOf = (file) => {
  const source = readFileSync(file, 'utf8');
  return [...source.matchAll(STARTS)].map((m) => source.slice(m.index + m[0].length + 1, endOfText(source, m.index + m[0].length)));
};

describe('the messages of the check', () => {
  test('each error and each warning says how to correct it', () => {
    const messages = [...SCRIPTS, ...PARSERS].flatMap(messagesOf).filter((message) => !HAS_ONLY_THE_PARSER_TEXT.test(message));
    assert.ok(messages.length > 150, `${messages.length} messages found`);
    assert.deepEqual(messages.filter((message) => !message.endsWith('${how}') && !SAYS_HOW.test(withNoHoles(message))), []);
  });
});

test('the page opens no dialog of the browser, because the viewer of artifacts blocks each one', () => {
  assert.deepEqual(readFileSync(join(skill, 'assets/page.js'), 'utf8').match(/\b(?:alert|confirm|prompt)\(/g), null);
});

const hasBun = spawnSync('bun', ['-v']).status === 0;

describe('the two runtimes', { skip: !hasBun && 'Bun is not installed' }, () => {
  const course = temporary('ubc-runtimes-');
  cpSync(join(import.meta.dirname, '../evals/fixtures/docker'), course, { recursive: true });
  cpSync(join(skill, 'assets'), join(course, 'assets'), { recursive: true });
  const lesson = join(course, 'lessons', readdirSync(join(course, 'lessons')).find((name) => !name.includes('-check')));
  const broken = join(course, 'broken.html');
  writeFileSync(broken, readFileSync(lesson, 'utf8').replace('</main>', '<a href="gone.html">Gone</a><doc-flow label="A"><script type="text/plain">\n!!\n</script></doc-flow></main>'));
  const runBy = (runtime, ...args) => {
    const { status, stdout, stderr } = spawnSync(runtime, [join(skill, 'scripts/page.mjs'), ...args], { encoding: 'utf8' });
    return { status, stdout, stderr };
  };

  for (const [what, args, code] of [['a course', [course], 0], ['a page with errors', [broken], 1], ['a flag that does not exist', ['--zzz'], 2]]) {
    test(`${what} gets the same answer from Bun and from Node`, () => {
      const answer = runBy('bun', ...args);
      assert.equal(answer.status, code, answer.stdout + answer.stderr);
      assert.deepEqual(answer, runBy('node', ...args));
    });
  }

  test('a packed page is the same file from Bun and from Node', () => {
    const [byBun, byNode] = ['bun', 'node'].map((runtime) => {
      const out = join(course, 'packed.html');
      assert.equal(runBy(runtime, lesson, '--pack', '-o', out).status, 0);
      return readFileSync(out, 'utf8');
    });
    assert.equal(byBun, byNode);
  });
});
