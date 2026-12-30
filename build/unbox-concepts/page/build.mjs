// build.mjs: writes assets/page.js and assets/page.css of the unbox-concepts skill from the parts in js/ and css/.
// A shipped file is its parts joined in the order of their file names, byte for byte. Change a part, then build.
//   node build/productivity/unbox-concepts/page/build.mjs           write the two shipped files
//   node build/productivity/unbox-concepts/page/build.mjs --check   write nothing; exit 1 when a shipped file differs from the build
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

const here = import.meta.dirname;
const build = dirname(here), top = build.lastIndexOf(`${sep}build${sep}`);
const root = build.slice(0, top), selector = build.slice(top + `${sep}build${sep}`.length);
const fromRoot = (path) => relative(root, path);
const BUILD_COMMAND = `node ${fromRoot(join(here, 'build.mjs'))}`;

export const KINDS = ['js', 'css'];
export const PART_NAME = /^\d\d-[a-z0-9]+(?:-[a-z0-9]+)*\.(?:js|css)$/;
export const partsFolder = (kind) => join(here, kind);
export const shippedFile = (kind) => join(root, 'skills', selector, 'assets', `page.${kind}`);
export const partNames = (kind) => readdirSync(partsFolder(kind)).filter((name) => name.endsWith(`.${kind}`)).sort();
export const built = (kind) => Buffer.concat(partNames(kind).map((name) => readFileSync(join(partsFolder(kind), name))));
export const stale = () => KINDS.filter((kind) => !built(kind).equals(readFileSync(shippedFile(kind))));

function main(args) {
  if (args.length > 1 || (args.length === 1 && args[0] !== '--check')) {
    console.error(`usage: ${BUILD_COMMAND} [--check]`);
    return 2;
  }
  if (!args.length) {
    for (const kind of KINDS) {
      writeFileSync(shippedFile(kind), built(kind));
      console.log(`${fromRoot(shippedFile(kind))}: ${partNames(kind).length} parts, ${built(kind).length} bytes`);
    }
    return 0;
  }
  const differing = stale();
  for (const kind of differing) {
    console.error(`${fromRoot(shippedFile(kind))} differs from the build of ${fromRoot(partsFolder(kind))}/.`);
  }
  if (differing.length) {
    console.error(`If someone changed a shipped file by hand, first move that change into the parts. Then repair: ${BUILD_COMMAND}`);
    return 1;
  }
  console.log(`The shipped page.js and page.css equal the build of ${fromRoot(here)}/.`);
  return 0;
}

if (import.meta.main) process.exitCode = main(process.argv.slice(2));
