import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const recorder = `data:text/javascript,${encodeURIComponent(`
const test = (name) => { (globalThis.namesOfTests ??= []).push(name); };
const describe = (name, ...rest) => rest.at(-1)();
const hook = () => {};
export { test, test as it, describe, describe as suite, hook as before, hook as after, hook as beforeEach, hook as afterEach };
export default test;
`)}`;

const namesInTheOtherFiles = async () => {
  const urls = readdirSync(import.meta.dirname).filter((name) => name.endsWith('.test.mjs')).map((name) => pathToFileURL(join(import.meta.dirname, name)).href).filter((url) => url !== import.meta.url);
  const hooks = registerHooks({ resolve: (specifier, context, next) => (specifier === 'node:test' && context.parentURL !== import.meta.url ? { url: recorder, shortCircuit: true } : next(specifier, context)) });
  try { for (const url of urls) await import(url); } finally { hooks.deregister(); }
  return { files: urls.length, names: globalThis.namesOfTests ?? [] };
};

test('no two tests of this folder have the same name', async () => {
  const { files, names } = await namesInTheOtherFiles();
  assert.ok(files >= 4 && names.length > files, `${names.length} names in ${files} files`);
  assert.deepEqual(names.filter((name, i) => names.indexOf(name) !== i), []);
});
