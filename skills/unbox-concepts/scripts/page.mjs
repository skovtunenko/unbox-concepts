#!/usr/bin/env node
// page.mjs: check a course or one page of it, and on request pack a page into one portable .html
//   bun page.mjs workspace [--compared] [--root dir]... [--quiet]
//   bun page.mjs page.html [--pack] [-o out.html] [--root dir]... [--artifact] [--quiet]
// Node runs it too, with the same output.
// The check runs the same parsers that the browser uses (from assets/page.js) and the rules of unbox-concepts.
// A page with no error gets one line in its <head>: the version of the skill, and a print of the page. The line changes only when the page does.
// With --pack it also fills <doc-code src> from disk, inlines page.css, page.js and local images, and writes page.packed.html.
// A changed version of pack.mjs of html-plan by Thariq Shihipar, under the MIT license.
import { createHash } from 'node:crypto';
import { accessSync, constants, readFileSync, writeFileSync, existsSync, statSync, realpathSync, utimesSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname, extname, basename, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { parseArgs } from 'node:util';
import { arrowsToNowhere } from './arrows.mjs';
import { checkCourse } from './course.mjs';
import { glossaryProblems } from './glossary.mjs';
import { groupOfEachConcept, groupProblems, listOf, manifestProblems } from './groups.mjs';
import { homesOnMaps, mapProblems } from './maps.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const assets = resolve(here, '..', 'assets');
require(resolve(assets, 'page.js'));
const NW = globalThis.HtmlPlan;

const USAGE = `usage: bun page.mjs workspace [--compared] [--root dir]... [--quiet]
       bun page.mjs page.html [--pack] [-o out.html] [--root dir]... [--artifact] [--quiet]
  bun             node runs it too
  workspace       the folder of a course: check each page, then the pages against each other
  --compared      with a workspace: record that you compared each listed statement with its source
  --pack          write the one-file page too; without it the page is only checked
  -o, --out FILE  the page to write with --pack; default: page.packed.html, or page.html for page.src.html
  --root DIR      a folder to read code from, and images with --pack; repeat it for more folders; default: the folder of the page
  --artifact      with --pack, also write page.artifact.html, without its own <html> and <body>
  --quiet         print only the result
  -h, --help      this text
A page with no error gets the version of the skill in its <head>, one time for each change of the page.
exit: 0 ok · 1 the page has errors, or the output cannot be written · 2 the command line is wrong or the page cannot be read`;
const stop = (code, message) => { console.error(`error: ${message}`); process.exit(code); };
const options = { out: { type: 'string', short: 'o' }, root: { type: 'string', multiple: true }, pack: { type: 'boolean' }, artifact: { type: 'boolean' }, quiet: { type: 'boolean' }, compared: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } };
const parse = () => { try { return parseArgs({ allowPositionals: true, options }); } catch (e) {
  const unknown = e.code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION' && /'([^']+)'/.exec(e.message)[1];
  return stop(2, `${unknown ? `unknown flag ${unknown}; valid flags: -o, ${Object.keys(options).map((k) => `--${k}`).join(', ')}` : e.message.split('\n')[0]}\n${USAGE}`); } };
const { values: flags, positionals: [input, ...extra] } = parse();
if (flags.help) { console.log(USAGE); process.exit(0); }
if (!input || extra.length) stop(2, `${input ? `one page at a time; extra: ${extra.join(' ')}` : 'name the page to check'}\n${USAGE}`);
const lintOnly = !flags.pack; const { quiet, artifact } = flags; if ([flags.out, ...(flags.root ?? [])].includes('')) stop(2, `--out and --root need a path\n${USAGE}`);
const inPath = resolve(input); const baseDir = dirname(inPath);
const roots = (flags.root ?? [baseDir]).map((r) => resolve(r.replace(/^~(?=\/|$)/, homedir()))); const root = roots[0];
const outPath = resolve(flags.out ?? inPath.replace(/(\.src)?\.html?$/, '') + (inPath.includes('.src.') ? '.html' : '.packed.html'));
const read = (f) => { try { return readFileSync(f, 'utf8'); } catch (e) { return stop(2, `cannot read ${input}: ${e.code === 'ENOENT' ? 'no such file' : e.message}; check the path of the page`); } };
const write = (f, text) => { try { writeFileSync(f, text); } catch (e) { stop(1, `cannot write ${f}: ${e.message}; name another file with -o`); } };

const isCourse = statSync(inPath, { throwIfNoEntry: false })?.isDirectory();
if (isCourse && (flags.pack || flags.out || artifact)) stop(2, `--pack, --out and --artifact take one page, not a folder\n${USAGE}`);
const SKILL_VERSION = /^  version: "([^"]+)"/m.exec(readFileSync(resolve(here, '..', 'SKILL.md'), 'utf8'))[1];
const VERSION_LINE = /<meta name="generator" content="Unbox Concepts ([\d.]+)"(?: data-print="(\w+)")?>/;
function withVersion(page) {
  const print = createHash('sha256').update(page.replace(VERSION_LINE, '')).digest('hex').slice(0, 12), line = `<meta name="generator" content="Unbox Concepts ${SKILL_VERSION}" data-print="${print}">`;
  const written = VERSION_LINE.exec(page);
  return written?.[2] === print ? page : written ? page.replace(VERSION_LINE, line) : page.replace(/<\/title>/i, `$&${line}`);
}
const asWritten = isCourse ? '' : read(inPath), source = withVersion(asWritten);
if (flags.compared && !isCourse) stop(2, `--compared takes the folder of a course, not a page\n${USAGE}`);
const errors = [], warns = [], info = [];
const err = (m) => errors.push(m), warn = (m) => warns.push(m);
const lineOf = (idx, text = html) => text.slice(0, idx).split('\n').length;
const attrs = (s, duplicates) => { const o = {}; s.replace(/([\w:.-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g, (m, k, a, b, c) => { const key = k.toLowerCase(); if (Object.hasOwn(o, key)) duplicates?.push(key); else o[key] = a ?? b ?? c ?? ''; return ''; }); return o; };
const unent = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const blockSrc = (inner) => { const m = inner.match(/<script\s+type=["']?text\/plain["']?\s*>([\s\S]*?)<\/script>/i); return NW.util.dedent(m ? m[1] : unent(inner.replace(/<doc-pin[\s\S]*?<\/doc-pin>|<template[\s\S]*?<\/template>|<[^>]+>/g, ''))); };
const flowOf = (inner) => { const flow = NW.parseFlow(blockSrc(inner)), { W, H } = NW.layoutFlow(flow); return { nodes: Object.values(flow.nodes).map((node) => ({ id: node.id, name: node.label.replace(/\n/g, ' '), href: node.href, group: node.group })), width: W, height: H }; };
if (isCourse) process.exit(checkCourse(inPath, { page: fileURLToPath(import.meta.url), flags: (flags.root ?? []).flatMap((dir) => ['--root', dir]), quiet, compared: flags.compared, flowOf }));
const real = (p) => { try { return realpathSync(p); } catch { return null; } };
const FENCE = [...new Set([...roots, baseDir, resolve(baseDir, '..'), assets])].map(real).filter(Boolean);
const inside = (f) => FENCE.some((d) => f === d || f.startsWith(d.endsWith(sep) ? d : d + sep));
const SECRET_NAME = new RegExp([
  String.raw`(^|[\\/])\.(git|ssh|aws|azure|gnupg|kube|docker|password-store)([\\/]|$)`,
  String.raw`(^|[\\/])(\.env(\.[^\\/]*)?|\.netrc|\.npmrc|\.yarnrc(\.yml)?|\.pypirc|\.pgpass|\.my\.cnf|\.git-credentials|\.htpasswd)$`,
  String.raw`(^|[\\/])(id_(rsa|dsa|ecdsa|ed25519)[^\\/]*|credentials[^\\/]*|secrets?(\.[^\\/]*)?|[^\\/]*_history|[^\\/]*\.local\.json)$`,
  String.raw`\.(pem|key|p12|pfx|keystore|jks|tfvars|tfstate(\.backup)?|sqlite3?|db|kdbx|ovpn)$`,
].join('|'), 'i');
const SECRET_TEXT = /sk-ant-|sk-[A-Za-z0-9]{32,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|xox[abeprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{30,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.|(?:password|passwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token)["']?\s*[:=]\s*["'][^"'\s$<{]{12,}["']/i;
const reads = new Set();
const refused = new Set();
const readable = (f) => { try { accessSync(f, constants.R_OK); return true; } catch { return false; } };
const findFile = (p) => { for (const cand of [...roots.map((r) => resolve(r, p)), resolve(baseDir, p)]) { if (!existsSync(cand) || !statSync(cand).isFile()) continue; const f = real(cand);
    if (!f || !inside(f)) { if (!refused.has(p)) { refused.add(p); err(`"${p}" is outside --root and the page's folder — not reading it. Pass --root <dir> for the checkout it lives in`); } continue; }
    if (SECRET_NAME.test(f)) { if (!refused.has(p)) { refused.add(p); err(`"${p}" looks like a secrets file — not reading it. Take it out of the page, or cite another file`); } continue; }
    if (!readable(f)) { if (!refused.has(p)) { refused.add(p); err(`"${p}" cannot be read — check the permissions of the file`); } continue; }
    return f; } return null; };
const git = (r, cmd, ...args) => { if (cmd !== 'rev-parse' && cmd !== 'cat-file') throw new Error('git ' + cmd + ' is not allowed'); return execFileSync('git', ['-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', '-C', r, cmd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64e6, env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0', GIT_PAGER: 'cat' } }); };
const stamp = (f, wt) => { for (const r of roots) { const rr = real(r); if (!rr || !(f === rr || f.startsWith(rr + sep))) continue; try { const top = git(rr, 'rev-parse', '--short', 'HEAD').trim(); let same = true; if (wt) { try { same = git(rr, 'cat-file', 'blob', `HEAD:${relative(rr, f).split(sep).join('/')}`) === readFileSync(f, 'utf8'); } catch { same = false; } } return top + (same ? '' : '+wt'); } catch {} } return ''; };
const REF_OK = /^[A-Za-z0-9][\w.\/^~@{}-]*$/;
const gitShow = (ref, p) => { if (!REF_OK.test(ref) || /(^|\/)\.\.(\/|$)/.test(p) || p.startsWith('/') || p.startsWith('-') || SECRET_NAME.test(p)) { if (!refused.has(ref + ':' + p)) { refused.add(ref + ':' + p); err(`ref="${ref}" with "${p}" — not a plain git ref and a path inside the repo; not running git. Write a branch, a tag or a hash in ref, and a path from the root of the repo`); } return null; }
  for (const r of roots) { try { return { text: git(r, 'cat-file', 'blob', `${ref}:${p}`), where: `${r}@${ref}` }; } catch {} } return null; };
const wc = (t) => String(t || '').trim().split(/\s+/).filter(Boolean).length;
const stripTags = (t) => t.replace(/<[^>]+>/g, ' ');

if (!/<title>[^<]+<\/title>/i.test(source)) err('missing <title> — add it: it names the artifact in tabs and share sheets');
if (!/<h1[\s>]/i.test(source)) warn('no <h1> — add it: the response header uses it');
if (!/<meta[^>]+charset/i.test(source)) warn('missing <meta charset="utf-8"> — add it to the <head>');
function checkRuntimeFile(path, name, expected) {
  let file;
  try {
    const local = fileURLToPath(new URL(path, pathToFileURL(inPath)));
    if (basename(local) === name) file = real(local);
  } catch {
    return err(`invalid ${name} path — use the local link in PAGE-BLOCKS.md`);
  }
  const stat = file && inside(file) && !SECRET_NAME.test(file) && statSync(file, { throwIfNoEntry: false });
  if (!stat || !stat.isFile() || !readable(file)) {
    err(`${path} is missing or unsafe — copy assets/${name} from the installed skill to the course assets folder`);
  } else if (stat.size !== expected.length || !readFileSync(file).equals(expected)) {
    err(`${path} differs from the installed skill — restore assets/${name} from the skill and check again`);
  }
}

const runtimeTags = new Map();
const runtimeTag = /<!--[\s\S]*?-->|<(?:template|textarea|noscript)\b[^>]*>[\s\S]*?<\/(?:template|textarea|noscript)\s*>|<base\b[^>]*>|<link\b([^>]*)>|<(script|style)\b([^>]*)>([\s\S]*?)<\/\2\s*>/gi;
const html = source.replace(runtimeTag, (tag, link, element, raw, body) => {
  if (/^<base\s/i.test(tag) && Object.hasOwn(attrs(tag), 'href')) err('remove <base href> — the page assets must resolve relative to the page');
  if (link === undefined && !element) return tag;
  const duplicates = [];
  const a = attrs(link ?? raw, duplicates);
  const script = element?.toLowerCase() === 'script';
  if (link !== undefined && !a.rel?.toLowerCase().split(/\s+/).includes('stylesheet')) return tag;
  const name = script ? 'page.js' : 'page.css';
  const path = script ? a.src : link !== undefined ? a.href : undefined;
  const inline = element && Object.hasOwn(a, 'data-htmlplan') && path === undefined;
  if (!inline && !/(?:^|\/)page\.(?:js|css)(?:[?#]|$)/i.test(path || '')) return tag;
  if (runtimeTags.has(name)) err(`duplicate ${name} — include it only once`);
  const expected = readFileSync(resolve(assets, name));
  const content = expected.toString('utf8');
  const code = script ? content.replace(/<\/script/gi, '<\\/script') : content;
  const packedTag = script ? `<script data-htmlplan>\n${code}\n</script>` : `<style data-htmlplan>\n${code}\n</style>`;
  const wrongType = script ? a.type && !/^(?:text|application)\/javascript$/i.test(a.type) : a.type && a.type.toLowerCase() !== 'text/css';
  const inactive = script ? 'nomodule' in a || 'defer' in a || 'async' in a : 'disabled' in a || !['', 'all', 'screen'].includes((a.media || '').trim().toLowerCase());
  if (duplicates.length || wrongType || inactive) {
    const odd = Object.keys(a).filter((key) => !['src', 'href', 'rel', 'data-htmlplan'].includes(key)).map((key) => (a[key] ? `${key}="${a[key]}"` : key));
    err(`invalid ${name} tag: remove ${[...odd, ...duplicates.map((key) => `the second ${key}`)].join(' and ')} — use the skeleton in PAGE-BLOCKS.md`);
  } else if (inline) {
    if (body !== `\n${code}\n`) err(`embedded ${name} is outdated — update the source page and run --pack again`);
  } else {
    checkRuntimeFile(path, name, expected);
  }
  const marker = `\0${name}\0`;
  runtimeTags.set(name, { marker, packedTag });
  return marker;
});
for (const name of ['page.css', 'page.js']) {
  if (!runtimeTags.has(name)) err(`${name} is missing — use the skeleton in PAGE-BLOCKS.md`);
}
const isCheckPage = /-check\.html?$/.test(inPath); const lang = ((html.match(/<html[^>]*\slang=["']?([\w-]+)/i) || [])[1] || '').toLowerCase();
if (!lang) warn('no <html lang="…"> — add lang: a screen reader reads the page in this language');
if (/^(?:ar|he|fa|ur|ps|sd|ug|yi|dv|ckb)\b/.test(lang) && !/<html[^>]*\sdir=["']?rtl/i.test(html)) err(`<html lang="${lang}"> has no dir="rtl" — add it: the text of this language starts at the right`);
const labelsIn = (table) => new Map([...table.matchAll(/(?:^|[{,])\s*["']?(\w+)["']?\s*:\s*(["'`])((?:\\.|(?!\2)[^\\])*)\2/gm)].map(([, name, , text]) => [name, text]));
const slotsOf = (text = '') => [...new Set(text.match(/\{\w+\}/g))].sort().join(' ');
function checkLabels(file) {
  if (!/\blabels\.js["'][\s\S]*page\.js/.test(html)) err('this page does not load labels.js before page.js, so its buttons stay English — add <script src="../assets/labels.js"></script> before page.js');
  const english = labelsIn(readFileSync(resolve(assets, 'page.js'), 'utf8').match(/^ {2}en: \{.*\}/m)[0].slice(6)), own = labelsIn(readFileSync(file, 'utf8'));
  const absent = [...english.keys()].filter((name) => !own.has(name)), unknown = [...own.keys()].filter((name) => !english.has(name)), broken = [...own.keys()].filter((name) => english.has(name) && slotsOf(own.get(name)) !== slotsOf(english.get(name)) && name !== 'blocks');
  if (absent.length) warn(`assets/labels.js: ${absent.length} of ${english.size} labels stay English: ${absent.join(', ')} — add their translation`);
  if (unknown.length) warn(`assets/labels.js: page.js has no label ${unknown.join(', ')} — correct the name`);
  if (broken.length) err(`assets/labels.js: ${broken.map((name) => `${name} needs ${slotsOf(english.get(name)) || 'no {…}'}`).join(', ')} — keep each {…} of the English text`);
}
const LEAST_FONT_PX = 12;
const folderOfPageCss = real(resolve(baseDir, (html.match(/<link\b[^>]*\shref=["']([^"':?#]*)page\.css["']/i) || [])[1] || '.'));
const sheetsOfTheCourse = [...html.matchAll(/<link\b[^>]*\shref=["']([^"':?#]+\.css)["']/gi)].map(([, href]) => real(resolve(baseDir, href)))
  .filter((file) => file && basename(file) !== 'page.css' && (inside(file) || dirname(file) === folderOfPageCss) && !SECRET_NAME.test(file) && statSync(file).isFile() && readable(file));
const ROOT_FONT_PX = 16, LEAST_FACTOR = LEAST_FONT_PX / ROOT_FONT_PX, PX_IN = { px: 1, pt: 4 / 3, rem: ROOT_FONT_PX };
const RAW_SIZE = /^(\d*\.?\d+)(px|pt|rem|em|%)$/i, RAW_WEIGHT = /^\d+$/;
const wordsOutsideBrackets = (value) => value.replace(/\s*\/\s*/g, '/').match(/(?:[^\s()]|\((?:[^()]|\([^()]*\))*\))+/g) || [];
function beforeTheLineHeight(word) {
  let depth = 0;
  for (let at = 0; at < word.length; at++) {
    if (word[at] === '(') depth++;
    else if (word[at] === ')') depth--;
    else if (word[at] === '/' && !depth) return word.slice(0, at);
  }
  return word;
}
function sizeAndWeightOf(property, value) {
  if (property === 'font-size') return { size: value.trim() };
  if (property === 'font-weight') return { weight: value.trim() };
  const words = wordsOutsideBrackets(value);
  const withLineHeight = words.findIndex((word) => beforeTheLineHeight(word) !== word);
  const at = withLineHeight < 0 ? words.findIndex((word) => RAW_SIZE.test(word)) : withLineHeight;
  return { size: at < 0 ? undefined : beforeTheLineHeight(words[at]), weight: words.slice(0, at < 0 ? words.length : at).find((word) => RAW_WEIGHT.test(word)) };
}
function fontsIn(css) {
  return [...css.matchAll(/(?<![-\w])(font(?:-size|-weight)?)\s*:\s*([^;{}"'<>]+)/gi)].map(([, property, value]) => sizeAndWeightOf(property.toLowerCase(), value));
}
const stylesOfThePageAndOfTheCourse = [html.replace(/<(script|template)\b[\s\S]*?<\/\1>/gi, ''), ...sheetsOfTheCourse.map((file) => readFileSync(file, 'utf8'))].join('\n');
const sizesWritten = [...fontsIn(stylesOfThePageAndOfTheCourse).map((font) => font.size), ...[...stylesOfThePageAndOfTheCourse.matchAll(/\sfont-size=["']\s*([^"']+?)\s*["']/gi)].map(([, size]) => (RAW_WEIGHT.test(size) || /^\d*\.\d+$/.test(size) ? size + 'px' : size))]
  .map((size) => RAW_SIZE.exec(size || '')).filter(Boolean).map(([written, number, unit]) => ({ written, number: +number, unit: unit.toLowerCase() }));
const said = (list) => [...new Set(list)].join(' and ');
const fontsUnderTheLeast = sizesWritten.filter(({ unit }) => unit in PX_IN).map(({ written, number, unit }) => ({ written, unit, px: +(number * PX_IN[unit]).toFixed(2) })).filter(({ px }) => px < LEAST_FONT_PX);
if (fontsUnderTheLeast.length) err(`a font size of ${said(fontsUnderTheLeast.map(({ written, unit, px }) => (unit === 'px' ? `${px} px` : `${px} px (${written})`)))} in the styles of the page or of the course is under ${LEAST_FONT_PX} px — use var(--fs-draw) for text inside a drawing, and var(--fs-micro), var(--fs-small) or var(--fs-body) for other text (PAGE-BLOCKS.md, "Your own drawing")`);
const fontsOfASmallPart = sizesWritten.filter(({ number, unit }) => (unit === 'em' && number < LEAST_FACTOR) || (unit === '%' && number < LEAST_FACTOR * 100));
if (fontsOfASmallPart.length) warn(`a font size of ${said(fontsOfASmallPart.map(({ written }) => written))} in the styles of the page or of the course is under ${LEAST_FACTOR} of the text around it — text of ${ROOT_FONT_PX} px gets under ${LEAST_FONT_PX} px there. Use var(--fs-draw) for text inside a drawing and var(--fs-small) for a caption or a hint`);
const ownStyles = [...[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)].map(([, css]) => css), ...sheetsOfTheCourse.map((file) => readFileSync(file, 'utf8'))].join('\n');
const withoutCssComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const variablesSetIn = (css) => [...withoutCssComments(css).matchAll(/(?<=(?:^|[;{])\s*)(--[\w-]+)\s*:/g)].map(([, name]) => name);
const ofThePage = new Set([...withoutCssComments(readFileSync(resolve(assets, 'page.css'), 'utf8')).matchAll(/(?<![^\s};])(?::root|\[data-group\])\s*\{([^{}]*)\}/g)].flatMap(([, rules]) => variablesSetIn(rules)));
const pageWithoutMocks = html.replace(/<!--[\s\S]*?-->|<(script|template)\b[\s\S]*?<\/\1\s*>/gi, '');
const stylesByPlace = [['a <style> of the page', [...pageWithoutMocks.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)].map(([, css]) => css).join('\n')], ['a style="…" of the page', [...pageWithoutMocks.matchAll(/\sstyle=(["'])([\s\S]*?)\1/gi)].map(([, , css]) => css + ';').join('')], ...sheetsOfTheCourse.map((file) => [relative(real(baseDir), file).split(sep).join('/'), readFileSync(file, 'utf8')])];
for (const [place, css] of stylesByPlace) { const again = [...new Set(variablesSetIn(css))].filter((name) => ofThePage.has(name)); if (again.length) err(`${place} sets ${again.join(', ')} again — the look of each page comes from page.css. Take ${again.length > 1 ? 'these lines' : 'this line'} out and use var(${again[0]}) as it is, or give a value of your own a name of its own, such as --my-size`); }
const rawFonts = fontsIn(ownStyles).flatMap(({ size, weight }) => [(RAW_SIZE.exec(size || '')?.[2].toLowerCase() ?? '') in PX_IN && `font-size: ${size}`, RAW_WEIGHT.test(weight || '') && `font-weight: ${weight}`]).filter(Boolean);
if (rawFonts.length) warn(`${said(rawFonts)} in the stylesheet of the course or in a <style> of the page ${new Set(rawFonts).size > 1 ? 'are numbers' : 'is a number'} of your own — use the sizes and the weights of the page: var(--fs-draw) inside a drawing, var(--fs-small), var(--fs-body) or var(--fs-title) for other text, and var(--fw-text), var(--fw-strong) or var(--fw-title) (PAGE-BLOCKS.md, "Your own drawing")`);
const RAW_COLOUR = /#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})\b|\b(?:rgb|hsl|hwb|lab|lch|oklab|oklch)a?\([^)]*\)|\b(?:white|black)\b/gi;
const drawingsAndText = html.replace(/<!--[\s\S]*?-->|<(script|template|mask|style)\b[\s\S]*?<\/\1\s*>/gi, '');
const placesOfColours = [...[...ownStyles.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/:([^;{}]+)(?=[;}])/g)], ...drawingsAndText.matchAll(/\s(?:style|fill|stroke|color|stop-color|flood-color)=["']([^"']+)["']/gi)].map(([, value]) => value.replace(/url\([^)]*\)|light-dark\((?:[^()]|\([^()]*\))*\)/gi, ''));
const rawColours = [...new Set(placesOfColours.flatMap((value) => value.match(RAW_COLOUR) || []))];
if (rawColours.length) warn(`${rawColours.slice(0, 4).join(', ')}${rawColours.length > 4 ? ` and ${rawColours.length - 4} more` : ''}: ${rawColours.length > 1 ? 'colours' : 'a colour'} of your own in a drawing, in a style of the page or in the stylesheet of the course — the dark theme cannot change ${rawColours.length > 1 ? 'them' : 'it'}. Use the variables of the page, such as var(--ink), var(--card) and var(--line), or give a colour of your own for both themes: light-dark(<colour>, <colour>) (PAGE-BLOCKS.md, "Your own drawing")`);
const READY_BLOCK = /^doc-[a-z]+|\.(?:tldr|dek|card|cols|kv|mk-label|pill|why|reveal|rank|match|opts-row|(?:nw|pl|mc)-[\w-]+)(?![\w-])/i;
const DRAWS_ITSELF = /^doc-(?:flow|seq|machine|tree|calls|code|schema|mock|shot)$/i;
const MADE_BY_THE_PAGE = /^\.(?:nw|pl|mc)-/i;
const PLACE_IN_A_LAYOUT = /^(?:--.*|margin.*|(?:(?:min|max)-)?(?:width|height|inline-size|block-size)|position|top|right|bottom|left|inset.*|(?:page-)?break-.*|grid-(?:area|column|row).*|order|flex(?:-grow|-shrink|-basis)?|(?:align|justify|place)-self)$/i;
const LENGTH_OF_YOUR_OWN = /(?<![\w.-])-?(?!0*\.?0*[a-z])\d*\.?\d+[a-z]+/i;
const textOutsideDrawings = pageWithoutMocks.replace(/<(style|svg|figure)\b[\s\S]*?<\/\1\s*>/gi, '');
const declarationsIn = (rules) => [...rules.matchAll(/(?:^|;)\s*([\w-]+)\s*:\s*([^;]+)/g)].map(([, property, value]) => ({ property, value: value.trim() }));
const KEYFRAMES = /@(?:-\w+-)?keyframes[^{}]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/gi, CONDITION = /:(?:not|has)\((?:[^()]|\([^()]*\))*\)/gi;
const rulesIn = (css) => [...withoutCssComments(css).replace(KEYFRAMES, '').matchAll(/([^{};]+)\{([^{}]*)\}/g)].flatMap(([, selectors, rules]) => selectors.replace(CONDITION, '').split(',').map((selector) => ({ selector: selector.trim(), declarations: declarationsIn(rules) })));
function readyBlockThatChanges(selector) {
  const inDrawing = /(?:^|[\s>+~])(?:svg|figure)(?![\w-])/i.test(selector);
  for (const part of selector.replace(/\[[^\]]*\]/g, '[').trim().split(/\s*([>+~])\s*|\s+/).filter(Boolean).reverse()) {
    const ready = READY_BLOCK.exec(part)?.[0];
    if (ready && (inDrawing ? DRAWS_ITSELF.test(ready) : MADE_BY_THE_PAGE.test(ready) || standsOutsideDrawings(ready))) return ready;
    if (/[.#[+~]/.test(part)) return undefined;
  }
}
function standsOutsideDrawings(selector) {
  const plain = selector.replace(/\[[^\]]*\]|::?[\w-]+/g, '');
  return [...plain.matchAll(/([.#]?)([a-z_-][\w-]*)/gi)].every(([, sign, name]) => new RegExp({ '.': `\\sclass=["'][^"']*(?<![\\w-])${name}(?![\\w-])`, '#': `\\sid=["']${name}["']`, '': `<${name}(?![\\w-])` }[sign], 'i').test(textOutsideDrawings));
}
const classesIn = (selector) => [...selector.matchAll(/\.([a-z][\w-]*)/gi)].map(([, name]) => name);
const besideANameOfThePage = [...withoutCssComments(readFileSync(resolve(assets, 'page.css'), 'utf8')).matchAll(/(?:\.[a-z][\w-]*){2,}/gi)].map(([compound]) => classesIn(compound)).filter((names) => names.some((name) => MADE_BY_THE_PAGE.test('.' + name)));
const signsOfThePage = new Set(besideANameOfThePage.flat().filter((name) => !MADE_BY_THE_PAGE.test('.' + name)));
const reachesSignsOfThePage = (selector) => /^\.[^#[]*$/.test(selector) && classesIn(selector).every((name) => signsOfThePage.has(name));
const stylesInTags = [...textOutsideDrawings.matchAll(/<([a-z][\w-]*)\b([^>]*\sstyle=[^>]*)>/gi)].map(([, tag, raw]) => ({ a: attrs(raw), tag })).map(({ a, tag }) => ({ selector: [tag, ...(a.class || '').split(/\s+/).filter(Boolean)].join('.'), declarations: declarationsIn(a.style || '') }));
for (const [place, rules] of stylesByPlace.map(([place, css]) => [place, place.startsWith('a style=') ? stylesInTags : rulesIn(css)])) {
  const onReadyBlocks = rules.filter(({ selector, declarations }) => readyBlockThatChanges(selector) && declarations.some(({ property }) => !PLACE_IN_A_LAYOUT.test(property)));
  if (onReadyBlocks.length) warn(`${place} changes the look of a ready block: ${[...new Set(onReadyBlocks.map(({ selector }) => selector))].join(', ')} — take this out: a ready block looks the same on each page. You can set its place in your layout, with margin, width, position or grid-area, or make a drawing of your own in a <figure>`);
  const onSigns = place.startsWith('a style=') ? [] : [...new Set(rules.map(({ selector }) => selector).filter(reachesSignsOfThePage))];
  if (onSigns.length) warn(`${place} has a rule for ${said(onSigns)}: the page gives ${onSigns.length > 1 ? 'these names' : 'this name'} to its own buttons and signs, so your rule moves or colours them too — take a name of your own, such as .my-${classesIn(onSigns[0])[0]}`);
  const cornersAndShadows = rules.filter((rule) => !onReadyBlocks.includes(rule) && standsOutsideDrawings(rule.selector)).flatMap(({ declarations }) => declarations).filter(({ property, value }) => /^(?:border-(?:[a-z]+-){0,2}radius|(?:box|text)-shadow)$/i.test(property) && LENGTH_OF_YOUR_OWN.test(value.replace(/[\w-]+\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, '')));
  if (cornersAndShadows.length) warn(`${place} has ${said(cornersAndShadows.map(({ property, value }) => `${property}: ${value}`))}: a corner or a shadow of your own in the text — use ${[...ofThePage].filter((name) => /^--(?:r|shadow)(?:-|$)/.test(name)).map((name) => `var(${name})`).join(', ')}, or 50% for a circle. A drawing of your own in a <figure> can have any`);
}
for (const drawing of html.matchAll(/<svg\b[\s\S]*?<\/svg\s*>/gi)) for (const { index, end } of arrowsToNowhere(drawing[0])) warn(`line ${lineOf(drawing.index + index)}: an arrow ends in empty space at ${end.join(',')} — end it at the edge of the box, at the line or at the words that it points to`);
if (!isCheckPage && /<doc-ask\b[^>]*\stest\b/.test(html)) err('a question (<doc-ask test>) is in a page that is not a self-check page — put the questions in a page of their own, named like the lesson with the ending -check.html');
if (isCheckPage && !/<doc-ask\b[^>]*\stest\b/.test(html)) err('a self-check page has no <doc-ask test>');
if (isCheckPage) { const lesson = basename(inPath).replace(/-check(\.html?)$/, '$1'); if (!html.includes(lesson)) warn(`no link to the lesson ${lesson} — add <a href="${lesson}">: the self-check page and its lesson link to each other`); }
else { const chk = inPath.replace(/(\.html?)$/, '-check$1'); if (existsSync(chk) && !html.includes(basename(chk))) warn(`${basename(chk)} exists, but this page has no link to it — add <a href="${basename(chk)}">`); }
if (/[\\/]lessons[\\/]/.test(inPath) && !isCheckPage && !/<a\b[^>]*\shref=["'][^"']*concepts\.html#[^"']/i.test(html.split(/<doc-plan\b/)[0])) warn('the start of the lesson has no link to its box on the map — link the name of the concept in the first sentence that explains it, before the outline: <a href="../reference/concepts.html#id">. Write no separate line about the place on the map');
for (const { index } of html.matchAll(/<(?:path|line|polyline)\b(?=[^>]*\smarker-start=)(?=[^>]*\smarker-end=)[^>]*>/gi)) warn(`line ${lineOf(index)}: a line with an arrow head at each end — draw two lines, one for each direction, each with its own verb`);
const MAP_PAGE = /[\\/]reference[\\/]concepts\.html$/, boxesOf = (text) => new Set([...[...text.matchAll(/<svg\b[\s\S]*?<\/svg>/gi)].flatMap(([s]) => [...s.matchAll(/<a\b[^>]*\shref=["'][^"'#]*#([^"']+)["']/gi), ...s.matchAll(/\sid=["']([^"']+)["']/gi)]), ...[...text.matchAll(/<doc-flow\b[\s\S]*?<\/doc-flow>/gi)].flatMap(([s]) => [...s.matchAll(/\[[^\]\n]*#([^\s\]]+)[^\]\n]*\]\s*$/gm)])].map((m) => m[1]));
if (MAP_PAGE.test(inPath) && /<svg\b/i.test(html) && !/<svg\b(?:(?!<\/svg>)[\s\S])*<a\b[^>]*\shref=/i.test(html) && !/<doc-flow\b/.test(html)) warn('no box of the map is a link — wrap each box in <a href="glossary.html#id" id="id">, or link it to its lesson when the lesson exists: the reader opens a concept from the map');
if (MAP_PAGE.test(inPath)) for (const { index, text, isError } of mapProblems(html, flowOf)) (isError ? err : warn)(`line ${lineOf(index)}: ${text}`);
if (/[\\/]reference[\\/]glossary\.html$/.test(inPath)) for (const problem of glossaryProblems(html)) err(`line ${lineOf(problem.index)}: ${problem.text}`);
if (/[\\/]reference[\\/]glossary\.html$/.test(inPath) && existsSync(resolve(baseDir, 'concepts.html'))) { const boxes = boxesOf(read(resolve(baseDir, 'concepts.html'))); for (const m of html.matchAll(/<tr\b[^>]*\sid=["']([^"']+)["'][^>]*>([\s\S]*?)<\/tr>/gi)) if (boxes.has(m[1]) && !m[2].includes(`concepts.html#${m[1]}"`)) warn(`line ${lineOf(m.index)}: the row "${m[1]}" is a box on the map and has no way back — add <a href="concepts.html#${m[1]}">on the map</a> after the name`); }
for (const m of html.replace(/<(script|template)\b[\s\S]*?<\/\1>/gi, (x) => ' '.repeat(x.length)).matchAll(/<a\b[^>]*\shref=["']([^"'#:?]+\.html?)(#[^"']*)?["']/gi)) { const f = resolve(baseDir, decodeURI(m[1])); if (!existsSync(f)) err(`line ${lineOf(m.index)}: href="${m[1]}" — no such page beside this one. Correct the address, or point the link to the page that took its place`); else if (m[2] && m[2].length > 1 && !/^#claim\d*-/.test(m[2]) && !(MAP_PAGE.test(f) && boxesOf(readFileSync(f, 'utf8')).has(m[2].slice(1))) && !new RegExp(`\\sid=["']${m[2].slice(1).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`).test(readFileSync(f, 'utf8'))) err(`line ${lineOf(m.index)}: href="${m[1]}${m[2]}" — that page has no id="${m[2].slice(1)}". Correct the id in the link, or add it to its element on that page`); }
const ws = ['.', '..', '../..'].map((up) => resolve(baseDir, up)).find((d) => existsSync(resolve(d, 'assets/course.js')));
if (ws) {
  const manifest = readFileSync(resolve(ws, 'assets/course.js'), 'utf8'); const course = listOf(manifest, 'COURSE'), groups = listOf(manifest, 'GROUPS');
  if (!course) err('assets/course.js: write window.COURSE = [["path from the workspace", "title"], …]; with double quotes and no comma after the last entry');
  else {
    const files = course.map(([path]) => resolve(ws, path)); files.forEach((f, i) => { if (!existsSync(f)) err(`assets/course.js: "${course[i][0]}" — no such page in the workspace. Correct the path, or take the entry out`); });
    if (!files.includes(inPath)) warn(`assets/course.js does not list this page — add ["${relative(ws, inPath).split(sep).join('/')}", "title"]`);
  }
  if (!/window\.TOPIC\s*=\s*"[^"]+"/.test(manifest)) err('assets/course.js: no topic — add window.TOPIC = "Docker"; with the name of your topic: it is the title of the menu');
  for (const { text, isError } of manifestProblems(manifest)) (isError ? err : warn)(`assets/course.js: ${text}`);
  const glossaryPath = resolve(ws, 'reference/glossary.html');
  const concepts = existsSync(glossaryPath) ? groupOfEachConcept(readFileSync(glossaryPath, 'utf8')) : new Map();
  if (groups) for (const { index, text, isError } of groupProblems(html, { groups, concepts, flowOf })) (isError ? err : warn)(`line ${lineOf(index)}: ${text}`);
  const labelsFile = resolve(ws, 'assets/labels.js'); if (existsSync(labelsFile)) checkLabels(labelsFile);
  if (!/<script\b[^>]*\ssrc=["'][^"']*\bcourse\.js["'][\s\S]*page\.js/.test(html)) warn(`this page does not load the course links before page.js — add <script src="${relative(baseDir, resolve(ws, 'assets/course.js')).split(sep).join('/')}"></script>`);
}
const KNOWN = new Set(['doc-code', 'doc-pin', 'doc-flow', 'doc-seq', 'doc-schema', 'doc-tree', 'doc-calls', 'doc-machine', 'doc-mock', 'doc-shot', 'doc-quote', 'doc-ask', 'doc-note', 'doc-aside', 'doc-contrast', 'doc-example', 'doc-draft', 'doc-plan', 'doc-claim']);
for (const m of html.matchAll(/<(doc-[a-z]+)\b/g)) if (!KNOWN.has(m[1])) err(`line ${lineOf(m.index)}: unknown element <${m[1]}> — use one of the known: ${[...KNOWN].join(' ')}`);
const ids = {}; for (const m of html.matchAll(/\sid=["']([^"']+)["']/g)) { if (ids[m[1]]) err(`duplicate id="${m[1]}" (lines ${ids[m[1]]} and ${lineOf(m.index)}) — give one of the two another id, and correct the links to it`); ids[m[1]] = lineOf(m.index); }
{ const visible = html.replace(/<!--[\s\S]*?-->|<(script|template)\b[\s\S]*?<\/\1>/gi, (s) => ' '.repeat(s.length));
  const bare = [...visible.matchAll(/<(h2|figure|table|doc-(?:flow|seq|machine|calls|example|code))\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi)].filter((m) => !attrs(m[2]).id);
  if (bare.length) err(`no id on ${bare.map((m) => `line ${lineOf(m.index)} <${m[1].toLowerCase()}>`).join(', ')} — name each one by its meaning, not by a number, and keep the id when you correct the block: a remark of the reader finds its place by it`); }
if (MAP_PAGE.test(inPath)) for (const { id, index } of homesOnMaps(html, flowOf)) ids[id] ??= lineOf(index);
for (const m of html.matchAll(/<doc-example\b([^>]*)>/g)) if (!/\blabel=["'][^"']+["']/.test(m[1])) warn(`line ${lineOf(m.index)} <doc-example>: no label="" — say what the example shows`);
{ const blank = (s) => s.replace(/[^\n]/g, ' '), rest = html.replace(/<doc-example\b[\s\S]*?<\/doc-example>/g, blank).replace(/<figure\b[\s\S]*?<\/figure>/g, (s) => (/class=["'][^"']*\beg\b/.test(s) ? blank(s) : s));
  for (const m of rest.matchAll(/\binvented\b|\bmade[- ]up\b|(?:придуман|выдуман|вымышлен|вигадан)\p{L}*/giu)) warn(`line ${lineOf(m.index)}: "${m[0]}" outside an example — put the example in <doc-example label="…" invented>, or mark its values in the drawing with class="eg"`); }
for (const m of html.matchAll(/href=["']#([^"']+)["']/g)) if (!ids[m[1]] && !/^s\d+/.test(m[1]) && !/^claim\d*-/.test(m[1])) warn(`line ${lineOf(m.index)}: href="#${m[1]}" points at no id — correct it, or add the id to the element that it means`);

{ const t = html.match(/<div class="tldr">([\s\S]*?)<\/div>/i); if (t && wc(stripTags(t[1])) > 50) warn(`.tldr is ${wc(stripTags(t[1]))} words — cut it to 40: what changes, and what you need from the reader`); }
{ const ti = (html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '', h1 = stripTags((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || ''); const nums = (x) => (x.match(/\d[\d,.]*/g) || []).join(' '); if (ti && h1 && nums(ti) && nums(h1) && nums(ti) !== nums(h1)) warn(`<title> "${ti.trim()}" and <h1> "${h1.trim()}" disagree on a number — write the same number in both: the title is what the response is filed under`); }

const names = new Set(); const quoteSeen = new Map(); for (const m of html.matchAll(/<figure\b[^>]*>([\s\S]*?)<\/figure>/gi)) if (/<svg\b/i.test(m[1]) && !/class=["'][^"']*\bmk-label\b/.test(m[1])) warn(`line ${lineOf(m.index)} <figure>: no title — add <p class="mk-label">what the drawing shows and from which point of view</p> above it`);
const okPos = [];
const sourcesOf = (tag) => [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'g'))].map(([, inner]) => blockSrc(inner));
const boxesOfFlows = () => new Set(sourcesOf('doc-flow').flatMap((text) => NW.parseFlow(text).order));
const messagesOfSeqs = () => sourcesOf('doc-seq').map((text) => NW.parseSeq(text).steps.filter((step) => step.kind === 'msg').length);
const linksOf = (machine) => Object.values(machine.states).some(({ bind }) => bind.code || bind.seq != null || bind.node != null);
const linkedMachines = () => sourcesOf('doc-machine').filter((text) => linksOf(NW.parseMachine(text))).length;
const filled = html.replace(/<(doc-(?!plan\b|claim\b)[a-z]+)\b([^>]*)>([\s\S]*?)<\/\1>/g, (whole, tag, rawAttrs, inner, idx) => {
  const a = attrs(rawAttrs); const at = `line ${lineOf(idx)} <${tag}${a.id ? '#' + a.id : ''}>`;
  try {
    for (const k of ['caption', 'label', 'title']) if (/[<>]/.test(a[k] || '')) err(`${at}: ${k}="…" contains < or > — use &lt; / &gt; (or ‹ ›) inside attributes`);
    if (/^doc-(flow|seq|schema|tree|calls|machine)$/.test(tag) && !/<script\s+type=["']?text\/plain/i.test(inner)) { const bare = inner.replace(/<template[\s\S]*?<\/template>|<doc-pin[\s\S]*?<\/doc-pin>/g, ''); const mm = bare.match(/<(?!!--)[^\s>]*/); if (mm) err(`${at}: source contains "${mm[0]}" — the browser will eat it as a tag. Wrap the block's text in <script type="text/plain">…</script> (then < and > are safe)`); }
    if (/^doc-(flow|seq|tree|machine)$/.test(tag) && !a.label) warn(`${at}: no label="" — the title of the drawing: what it shows and from which point of view`);
    if (tag === 'doc-flow') { const m = NW.parseFlow(blockSrc(inner)); m.errors.forEach((e) => err(`${at}: ${e}`)); const n = m.order.length; if (!n) err(`${at}: no nodes — add one line for each box: id = Label`); if (n > 16) warn(`${at}: ${n} nodes — diagrams past ~12 stop being readable; split it or cut nodes`); Object.values(m.nodes).forEach((nd) => nd.label.split(/\s+/).forEach((w) => { if (w.length > 24) warn(`${at}: node "${nd.id}" has a ${w.length}-char word ("${w.slice(0, 20)}…") — it will force wide boxes; shorten or add a space`); })); if (!a.caption) warn(`${at}: no caption="" — say what the reader should notice`);
      Object.values(m.nodes).forEach((nd) => { if (!nd.href) return; if (nd.href.startsWith('#')) { if (!ids[nd.href.slice(1)]) err(`${at}: node "${nd.id}" links to ${nd.href}, but the page has no such id — correct the link, or add the id to the element that it means`); } else if (!existsSync(resolve(baseDir, nd.href.split('#')[0]))) err(`${at}: node "${nd.id}" links to ${nd.href} — no such page. Correct the address of the link`); });
      Object.values(m.nodes).forEach((nd) => { if ((nd.sub || '').length > 48) warn(`${at}: node "${nd.id}" sublabel is ${nd.sub.length} chars — it wraps to two lines max (~24 each); move the rest to indented detail`); });
      m.edges.forEach((e) => { if ((e.label || '').length > 44) warn(`${at}: edge ${e.from}->${e.to} label is ${e.label.length} chars (two lines of ~22 max) — shorten or explain in the caption`); });
      m.edges.filter((e) => !e.label).forEach((e) => warn(`${at}: the line ${e.from}->${e.to} has no verb — say what ${e.from} does to ${e.to}: ${e.from} -> ${e.to} : reads`));
      const hatched = Object.values(m.nodes).filter((nd) => nd.hatch); if (hatched.length && !a.hatch) err(`${at}: node "${hatched[0].id}" has hatch with no meaning — write hatch="what it means" on the <doc-flow>: the key shows it`); if (a.hatch && !hatched.length) warn(`${at}: hatch="${a.hatch}" and no node with hatch — write hatch in the brackets of the node that it is about, or remove the attribute`);
      Object.values(m.nodes).filter((nd) => nd.tone && !NW.shownTone(nd)).forEach((nd) => warn(`${at}: node "${nd.id}" has ${nd.tone} and the group "${nd.group}", and the colour of the group hides ${nd.tone} — write hatch in place of ${nd.tone}, with hatch="what it means" on the <doc-flow>; or, when the box is no concept of the glossary, take @${nd.group} out`));
      const cols = Math.max(0, ...m.grid.map((r) => r.length)); if (cols >= 4) warn(`${at}: ${cols}-column grid — 3 columns at most: make the map tall, not wide`); }
    else if (tag === 'doc-seq') { const m = NW.parseSeq(blockSrc(inner)); m.errors.forEach((e) => err(`${at}: ${e}`)); if (!a.caption) warn(`${at}: no caption="" — say what the reader should notice`); if (m.actors.length >= 5) warn(`${at}: ${m.actors.length} participants — 4 at most; split at a --- divider or fold a minor participant into a note`); if (!m.steps.length) err(`${at}: no messages — add one line for each: a -> b : message`);
      m.steps.forEach((st) => { if (st.kind === 'msg' && (st.text || '').length > 60) warn(`${at}: message "${st.text.slice(0, 30)}…" is ${st.text.length} chars — arrows carry a call, not a sentence; move detail to a note or prose`); });
      m.actors.forEach((ac) => { if (ac.label.length > 28) warn(`${at}: participant "${ac.label}" is long — shorten it to 18 chars: it keeps lanes narrow`); });
      { const longestA = Math.max(...m.actors.map((ac) => Math.min(ac.label.length, ac.label.length > 18 ? Math.ceil(ac.label.length / 2) + 2 : 99))); const COL = Math.min(240, Math.max(112, Math.ceil(longestA * 7.4 + 44))); 
        const once = m.actors.filter((ac) => m.steps.filter((st) => st.kind === 'msg' && (st.from === ac.id || st.to === ac.id)).length === 1); if (m.actors.length >= 4 && once.length) warn(`${at}: ${once.map((x) => x.label).join(', ')} appear${once.length === 1 ? 's' : ''} in exactly one message — fold into a "note over" and drop the lane`); } }
    else if (tag === 'doc-schema' && !(a.lang || a.src || a.file)) err(`${at}: no lang= — write the schema as text in the language that states it best: lang="ts", "sql", "proto"…`);
    else if (tag === 'doc-calls') { const m = NW.parseCalls(blockSrc(inner)); m.errors.forEach((e) => err(`${at}: ${e}`)); const n = m.nodes.length; if (n > 60) warn(`${at}: ${n} rows — past ~40 the tree stops being scannable; split by entrypoint or use compact`); if (!m.nodes.some((x) => x.mark !== ' ')) warn(`${at}: no + − ~ rows — a call tree with no diff is a doc-tree of functions; mark what changes`); if (!a.caption) warn(`${at}: no caption="" — say what the reader should notice`);
      const noLoc = m.nodes.filter((x) => x.mark !== ' ' && !x.gap && !x.loc).length; if (noLoc > 2) warn(`${at}: ${noLoc} changed calls have no file — end the line with  @ path/file.ts:line  so the files list can be derived and the row can open its code`);
      for (const t of inner.matchAll(/<template\s+for=["']([^"']+)["']/g)) { if (!m.find(t[1])) err(`${at}: <template for="${t[1]}"> matches no call — use the call's symbol (the **bold** name, the <Component>, or the function before the parenthesis) or n<index>`); }
      const CTX = +(a.context || 6); const have = new Set([...inner.matchAll(/data-excerpt=["']([^"']+)["']/g)].map((x) => x[1]));
      let added = 0, missing = 0, extra = '';
      const seen = new Set();
      for (const nd of m.nodes) { if (!nd.file || !nd.line || nd.gap) continue; const key = `${nd.file}:${nd.line}`; if (have.has(key) || seen.has(key)) continue; seen.add(key);
        let text = null, sha = ''; const g = a.ref ? gitShow(a.ref, nd.file) : null; if (g) { text = g.text; sha = a.ref; } else { const f = findFile(nd.file); if (f) { text = readFileSync(f, 'utf8'); sha = stamp(f, false); } }
        if (text == null) { missing++; continue; }
        if (SECRET_TEXT.test(text)) { warn(`${at}: ${nd.file} looks like it holds a secret somewhere — no excerpt from it. Cite another file, or accept the row without its code`); continue; }
        const L = text.split('\n'); const ln = +String(nd.line).split('-')[0]; if (ln < 1 || ln > L.length) { warn(`${at}: ${key} — file has ${L.length} lines. Correct the number of the line`); continue; }
        
        const s0 = Math.max(1, ln - CTX), s1 = Math.min(L.length, ln + CTX); const slice = L.slice(s0 - 1, s1).join('\n').replace(/<\/script/gi, '<\\/script');
        if (SECRET_TEXT.test(slice)) { warn(`${at}: ${key} looks like it holds a secret — no excerpt. Cite another line, or accept the row without its code`); continue; } reads.add(nd.file);
        extra += `\n<script type="text/plain" data-excerpt="${key}" data-start="${s0}"${sha ? ` data-sha="${sha}"` : ''}>\n${slice}\n</script>`; added++; }
      if (added) info.push(`doc-calls${a.id ? '#' + a.id : ''}: embedded ${added} code excerpt${added > 1 ? 's' : ''} (click a row → its code)`);
      if (missing && !added) warn(`${at}: ${missing} rows point at files not found under ${roots.map((r) => relative(process.cwd(), r) || '.').join(', ')} — pass --root <checkout> (and ref="<sha>" for a merged PR) so rows can open their code`);
      else if (missing) warn(`${at}: ${missing} rows point at files not found — those rows will not open code. Correct each path after the @`);
      if (extra) return `<${tag}${rawAttrs}>${inner}${extra}</${tag}>`; }
    else if (tag === 'doc-machine') { const m = NW.parseMachine(blockSrc(inner)); m.errors.forEach((e) => err(`${at}: ${e}`)); if (!m.order.length) err(`${at}: no states — add one line for each: state id`);
      if (m.order.length > 10) warn(`${at}: ${m.order.length} states — past ~8 the diagram needs panning; split by concern`);
      if (!m.grid.length && !('blocks' in a) && m.events.some((e) => m.events.some((o) => o !== e && o.to === e.to && o.from !== e.from)) && m.order.length > 4) warn(`${at}: ${m.order.length} states with arrows that meet — add a grid (| a | b | rows) so labels do not overlap`);
      Object.values(m.states).forEach((st) => { const b = st.bind; (b.shows || []).forEach((sel) => { const id = sel.replace(/^#/, ''); if (!ids[id] && !new RegExp(`id=["']${id}["']`).test(html)) err(`${at}: state ${st.id} shows "${sel}" — no element with that id. Correct it, or give the id to the element that it means`); });
        [].concat(b.code || []).forEach((spec) => { const [f, l] = spec.split(':'); if (!l || !/^\d+$/.test(l)) err(`${at}: state ${st.id} code "${spec}" should be file:line`); else if (!new RegExp(`<doc-code[^>]*(file|title|id)=["'][^"']*${f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`).test(html)) warn(`${at}: state ${st.id} code "${spec}" — no <doc-code file=…${f}> on the page. Add the block, or take code out of the state`); });
        (b.set || []).forEach((kv) => { const k = kv.split('=')[0]; if (!new RegExp(`data-field=["']${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`).test(html)) warn(`${at}: state ${st.id} set "${k}" — nothing on the page has data-field="${k}". Add it to the element that shows the value, or take set out of the state`); });
        if (b.node != null && !/<doc-flow/.test(html)) warn(`${at}: state ${st.id} binds node "${b.node}" but there is no <doc-flow> — add the drawing, or take node out of the state`);
        else [].concat(b.node ?? []).forEach((id) => { if (!boxesOfFlows().has(id)) err(`${at}: state ${st.id} binds node "${id}", but no <doc-flow> has a box with this id — use one of: ${[...boxesOfFlows()].join(', ')}`); });
        if (b.seq != null && !/<doc-seq/.test(html)) warn(`${at}: state ${st.id} binds seq ${b.seq} but there is no <doc-seq> — add the drawing, or take seq out of the state`);
        else if (b.seq != null && !(+[].concat(b.seq)[0] >= 1 && +[].concat(b.seq)[0] <= Math.max(...messagesOfSeqs()))) err(`${at}: state ${st.id} binds seq ${b.seq}, but the <doc-seq> has ${Math.max(...messagesOfSeqs())} messages — write the number of one of them: count only the lines with an arrow, from 1`); });
      if (Object.values(m.states).some((st) => st.bind.seq != null) && messagesOfSeqs().length > 1) warn(`${at}: its states bind seq, and the page has ${messagesOfSeqs().length} <doc-seq> — each one lights the message with this number. Keep one <doc-seq> on the page, or take seq out of the states`);
      if (linksOf(m) && linkedMachines() > 1) warn(`${at}: ${linkedMachines()} <doc-machine> of this page link their states to other blocks — each one puts out the light of the other. Keep the links in one of them`);
      const stateEls = [...html.matchAll(/data-state=["']([^"']+)["']/g)].map((x) => x[1]).filter((v) => !/^[\w-]+$/.test(v) || true); stateEls.forEach((v) => v.split(/[\s,]+/).forEach((id) => { if (id && !m.states[id]) warn(`${at}: something has data-state="${id}" but the machine has no state "${id}" — use the id of one of its states: ${m.order.join(', ')}`); }));
      const mname = a.name || m.name; if (mname) names.add(mname); [...html.matchAll(/data-play=["']([^"']+)["']/g)].forEach((x) => { const [mn, tn] = x[1].split(/[.:\/]/); if ((mn === mname || !tn) && !m.traces[tn || mn]) err(`${at}: data-play="${x[1]}" — machine has no trace "${tn || mn}" (traces: ${Object.keys(m.traces).join(', ') || 'none'}). Use one of them, or add the line: trace ${tn || mn}: event event`); });
      if (!a.caption) warn(`${at}: no caption="" — say what the reader should try`); }
    else if (tag === 'doc-contrast') {
      let depth = 0, children = 0;
      for (const t of inner.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(\/?)([a-z][\w-]*)\b[^>]*?(\/?)>/gi)) {
        if (t[1]) { depth = Math.max(0, depth - 1); continue; }
        if (depth === 0) children++;
        if (!t[3] && !/^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i.test(t[2])) depth++;
      }
      if (children !== 2) err(`${at}: found ${children} direct child block${children === 1 ? '' : 's'} — <doc-contrast> needs two: first what not to confuse, second what is true`);
    }
    else if (tag === 'doc-tree') { const m = NW.parseTree(blockSrc(inner)); if (!m.rows.length) err(`${at}: empty tree — write one path for each line`); const longN = m.rows.filter((r) => r.note.length > 60); if (longN.length) warn(`${at}: ${longN.length} comment(s) over 60 chars (${longN.slice(0, 3).map((r) => r.name).join(', ')}…) — tree comments are one short clause. Explain below the tree`); m.rows.forEach((r) => { if (/\s[+~-]\s/.test(r.name)) warn(`${at}: row "${r.name.slice(0, 30)}" seems to hold several entries — write one path per line`); }); }
    else if (tag === 'doc-code' || tag === 'doc-schema') {
      const hasScript = /<script\s+type=["']?text\/plain/i.test(inner);
      const checkLineNumbers = (body) => {
        const isDiff = 'diff' in a || /^(diff|patch)$/.test(a.lang || ''); const st = +(a.start || (a.lines || '').match(/^\d+/)?.[0] || 1);
        const valid = new Set(), validOld = new Set(); let A = st, B = +(a['old-start'] || st);
        body.split('\n').forEach((l, i) => { if (!isDiff) { valid.add(st + i); return; } if (l.startsWith('@@')) { const ma = l.match(/\+(\d+)/), mb = l.match(/-(\d+)/); if (ma) A = +ma[1]; if (mb) B = +mb[1]; } else if (l[0] === '+') valid.add(A++); else if (l[0] === '-') validOld.add(B++); else { valid.add(A++); B++; } });
        const absent = (a.hl || '').split(',').map((part) => part.trim()).filter((part) => { const [, from, to = from] = /^(\d+)(?:-(\d+))?$/.exec(part) || []; return part && (!valid.has(+from) || !valid.has(+to) || +to < +from); });
        if (a.hl && isDiff) err(`${at}: hl="${a.hl}" on a diff marks nothing — take it out: the signs + and - mark the lines`);
        else if (body && absent.length) err(`${at}: hl="${a.hl}" — no line ${absent.join(', ')} in this block (gutter shows ${[...valid][0]}–${[...valid].pop()}). Use numbers that the gutter shows, such as hl="2,4-5"`);
        for (const p of inner.matchAll(/<doc-pin\b([^>]*)>([\s\S]*?)<\/doc-pin>/g)) { const pa = attrs(p[1]); if (wc(stripTags(p[2])) > 20) warn(`${at}: pin at line ${pa.line || pa.old} is ${wc(stripTags(p[2]))} words — cut it to a clause or two, and move the argument to the prose`);
          if (!pa.line && !pa.old) err(`${at}: <doc-pin> inside doc-code needs line="" (file line number as shown in the gutter${isDiff ? '; old="N" for a removed line' : ''})`);
          else if (pa.line && body && !valid.has(+pa.line)) err(`${at}: <doc-pin line="${pa.line}"> — no such line in this block (gutter shows ${[...valid][0]}–${[...valid].pop()}${isDiff ? ', new-side numbers; use old="N" to pin a removed line' : ''}). Use a number that the gutter shows`);
          else if (pa.old && !validOld.has(+pa.old)) err(`${at}: <doc-pin old="${pa.old}"> — no removed line with that old-side number in this block. Use the old number of a removed line, or line="" for a line that stays`); } };
      if (a.src && !hasScript) {
        let text, where;
        let sha = '';
        const g = a.ref ? gitShow(a.ref, a.src) : null;
        if (g) { text = g.text; where = g.where; sha = a.ref; }
        else { if (a.ref) { const f0 = findFile(a.src); if (!f0) { err(`${at}: src="${a.src}" ref="${a.ref}" — git show failed in ${roots.map((r) => relative(process.cwd(), r) || '.').join(', ')} and no plain file by that path either. Correct the path or the ref, or pass --root <dir> for a checkout with that ref`); return whole; } info.push(`${a.src}: no git ref ${a.ref} under the roots — using the plain file (assuming it is a snapshot at that ref)`); sha = a.ref; }
          const all = roots.map((r) => resolve(r, a.src)).filter((c) => existsSync(c)); if (all.length > 1) warn(`${at}: src="${a.src}" exists under ${all.length} roots (${all.map((x) => relative(process.cwd(), x)).join(', ')}) — using the first; reorder --root or make the path more specific`);
          const f = findFile(a.src); if (!f) { err(`${at}: src="${a.src}" not found (looked under ${roots.concat([baseDir]).map((r) => relative(process.cwd(), r) || '.').join(', ')}) — correct the path, or pass --root <dir> for the folder that holds it`); return whole; } text = readFileSync(f, 'utf8'); where = relative(process.cwd(), f); if (!roots.some((r) => f.startsWith(r))) warn(`${at}: src="${a.src}" resolved OUTSIDE --root, at ${where} — check it's the file you mean`);
          if (!sha) sha = stamp(f, true); }
        if (SECRET_TEXT.test(text)) { err(`${at}: ${a.src} looks like it holds a secret somewhere in the file — not packaging any of it. Cite another file, or write the lines that matter into the block, without the secret`); return whole; }
        const total = text.split('\n').length; let start = 1;
        if (a.lines) { const mm = a.lines.match(/^(\d+)(?:-(\d+))?$/); if (!mm) err(`${at}: lines="${a.lines}" should look like 40-72`); else { start = +mm[1]; const end = +(mm[2] || mm[1]); if (end > total || start < 1 || start > end) err(`${at}: lines="${a.lines}" but ${a.src} has ${total} lines at ${where} — correct the numbers, or pass --root (or ref="…") for the commit that you cite`); text = text.split('\n').slice(start - 1, end).join('\n'); } }
        if (SECRET_TEXT.test(text)) { err(`${at}: ${a.src} looks like it holds a secret — not packaging it. Choose other lines, or write the lines that matter into the block, without the secret`); return whole; } reads.add(a.src);
        const nl = text.split('\n').length; if (nl > 120) warn(`${at}: ${nl} lines of code — readers skim past long listings; slice with lines="a-b"`); else if (nl > 40 && !('collapsed' in a)) warn(`${at}: ${nl}-line slice — over ~40 lines either trim to the part that carries the point or add collapsed`);
        const extra = (a.file ? '' : ` file="${a.src}"`) + (a.start || !a.lines ? '' : ` start="${start}"`) + (sha && !a.sha ? ` sha="${String(sha).slice(0, 12)}"` : '');
        checkLineNumbers(NW.util.dedent(text));
        info.push(`filled <${tag} src="${a.src}"${a.lines ? ` lines=${a.lines}` : ''}> from ${where}`);
        return `<${tag}${rawAttrs}${extra}><script type="text/plain">${text.replace(/<\/script/gi, '<\\/script')}</script>${inner}</${tag}>`;
      }
      if (!hasScript && /<(?!\/?doc-pin\b)[a-z]/i.test(inner)) err(`${at}: code contains "<" but isn't wrapped — put the source inside <script type="text/plain">…</script>`);
      if (!hasScript && !inner.trim() && !a.src) err(`${at}: empty — put the code inside <script type="text/plain">…</script>, or name a file with src="…"`);
      const n = blockSrc(inner).split('\n').length; if (n > 120) warn(`${at}: ${n} lines — slice to the part that carries the point`); else if (n > 40 && !('collapsed' in a) && hasScript) warn(`${at}: ${n}-line block — over ~40 lines trim or add collapsed`);
      if ('collapsed' in a && !/<doc-pin/.test(inner) && !a.caption) warn(`${at}: collapsed, no pins, no caption — if nothing in it is worth pointing at, cite file:lines inline instead`);
      if (a.file && / · |, /.test(a.file)) warn(`${at}: file="${a.file}" names two files — write one block per file`);
      if (a.file && !a.lines && !a.start && !a.src && !('diff' in a) && n > 6) warn(`${at}: file= without lines=/start= — cite the range, or start="1" if this really is the whole file, or drop file= for a sketch`);
      if (('diff' in a || /^(diff|patch)$/.test(a.lang || '')) && hasScript) { const body = blockSrc(inner);
        if (tag === 'doc-code' && !/^@@ .*[-+]\d/m.test(body) && !a.start && !a.lines) warn(`${at}: diff without a real "@@ -a,b +c,d @@" header (or start=) — gutter will be unnumbered; paste the hunk header from gh pr diff`);
        let hdr = null, cntNew = 0, cntOld = 0, hl = 0; const check = () => { if (hdr && ((hdr.d != null && cntNew !== hdr.d) || (hdr.b != null && cntOld !== hdr.b))) (cntNew > hdr.d || cntOld > hdr.b ? err : warn)(`${at}: hunk "@@ -${hdr.a},${hdr.b ?? '?'} +${hdr.c},${hdr.d ?? '?'} @@" (block line ${hl}) is followed by ${cntOld}/${cntNew} old/new lines, header says ${hdr.b}/${hdr.d} — fine if you only cut the tail; if you removed LEADING or middle lines every gutter number after the cut is wrong (bump +${hdr.c} by the lines you dropped, or split into two @@ hunks)`); };
        body.split('\n').forEach((l, i) => { const mm = l.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/); if (l.startsWith('@@')) { check(); hdr = mm ? { a: +mm[1], b: mm[2] != null ? +mm[2] : null, c: +mm[3], d: mm[4] != null ? +mm[4] : null } : null; cntNew = cntOld = 0; hl = i + 1; if (mm && mm[5] && !/^\s/.test(mm[5])) warn(`${at}: hunk header at block line ${i + 1} has text jammed after "@@" ("${mm[5].slice(0, 20)}") — delete what an edit left there, or start a new line after "@@"`); return; }
          if (/^\s*(…|\.\.\.)\s*$/.test(l)) { err(`${at}: "…" elision at block line ${i + 1} inside a diff hunk — the gutter can't know how many lines you cut; split into two hunks`); return; }
          if (l[0] === '+') cntNew++; else if (l[0] === '-') cntOld++; else { cntNew++; cntOld++; } }); check(); }
      if (!a.src && hasScript && !('wrap' in a)) { const longL = blockSrc(inner).split('\n').filter((l) => l.length > 90).length; if (longL >= 3) warn(`${at}: ${longL} lines over 90 chars in code you pasted/wrote — the reader must scroll sideways; reflow the sketch (or add wrap for prose-like text)`); }
      checkLineNumbers(blockSrc(inner));
    }
    else if (tag === 'doc-mock') { if (!/<template[\s>]/i.test(inner)) err(`${at}: needs a <template>…</template> child holding the mock's HTML`); for (const p of inner.matchAll(/<doc-pin\b([^>]*)>/g)) { const pa = attrs(p[1]); if (pa.ref) { if (!new RegExp(`data-ref=["']${pa.ref.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`).test(inner)) err(`${at}: <doc-pin ref="${pa.ref}"> — no element with data-ref="${pa.ref}" inside this mock's <template>. Add data-ref to the element that the pin means, or correct ref`); } else if (!/^\d+(\.\d+)?%?\s*,\s*\d+(\.\d+)?%?$/.test(pa.at || '')) err(`${at}: <doc-pin> inside doc-mock needs ref="data-ref-name" (preferred) or at="x%,y%"`); }
      const w = +(a.w || { phone: 390, browser: 1024, terminal: 640, desktop: 900, none: 600 }[a.frame || 'browser'] || 800);
      const ctx2k = html.slice(Math.max(0, idx - 400), idx); const inCols = /<div class="[^"]*\bcols\b[^"]*">(?:(?!<\/div>)[\s\S])*$/.test(ctx2k);
      if (inCols && w > 600) warn(`${at}: w=${w} mock inside .cols — .cols is for mocks ≤600 wide; stack them or use .storyboard`); }
    else if (tag === 'doc-shot') { if (!a.src) err(`${at}: needs src="" — write the path of the image`); }
    else if (tag === 'doc-draft') { if (!blockSrc(inner).trim()) err(`${at}: empty — put the editable text inside <script type="text/plain">`); if (!a.id) warn(`${at}: give it an id so edits survive a reload`); }
    else if (tag === 'doc-quote') { if (!a.via) warn(`${at}: add via="prompt|slack|github|transcript|doc|tools|…"`); if (!inner.trim()) err(`${at}: empty quote — write the words of the source between the tags`); if (/[{}]/.test(a.from || '')) warn(`${at}: from="${a.from}" contains braces — from= is the literal name/handle the source shows; put role/agent context in where=`);
      if (a.via === 'slack' && a.href && /\/archives\/[A-Z0-9]+\/?$/.test(a.href)) warn(`${at}: href links the channel, not the message — use the permalink (…/p<ts>)`);
      if (/\(|:\d+\b/.test(a.from || '')) warn(`${at}: from="${a.from}" — from is the bare name/handle; role, file:line or context go in where=`);
      const body = stripTags(inner).replace(/\s+/g, ' ').trim(); if (body.length > 40) { if (quoteSeen.has(body)) warn(`${at}: same quote text already appears at line ${quoteSeen.get(body)} — quote it once, reference it after`); else quoteSeen.set(body, lineOf(idx)); } }
    else if (tag === 'doc-ask') {
      if (!a.id) warn(`${at}: add an id — it anchors the TOC entry and the response`);
      if (!/<(p|h3|h4)[\s>]/i.test(inner) && !a.q) err(`${at}: needs a question — first <p> child (or q="")`);
      const ctrls = [...inner.matchAll(/<(input|textarea|select|ol)\b([^>]*)>/gi)].map((m) => ({ tag: m[1].toLowerCase(), ...attrs(m[2]) }));
      const named = ctrls.filter((c) => c.name || (c.tag === 'ol' && c['data-name']));
      const radios = named.filter((c) => c.type === 'radio'); const groups = [...new Set(radios.map((r) => r.name))];
      const test = 'test' in a;
      if (test) {
        if (!a.id) err(`${at}: a question needs an id — its result is kept under it`);
        if (ctrls.some((c) => 'checked' in c || 'selected' in c)) err(`${at}: an option is selected in the source — take checked or selected out: a question gives no hint before the answer`);
        groups.forEach((g) => { const ok = radios.filter((r) => r.name === g && 'data-ok' in r).length; if (ok !== 1) err(`${at}: radio group "${g}" has ${ok} options with data-ok — mark exactly one right answer`); else okPos.push(radios.filter((r) => r.name === g).findIndex((r) => 'data-ok' in r)); });
        const boxes = named.filter((c) => c.type === 'checkbox'); if (boxes.length && !boxes.some((c) => 'data-ok' in c)) err(`${at}: no checkbox has data-ok — mark each right answer`);
        const lisOf = (re) => [...((inner.match(re) || [''])[0]).matchAll(/<li\b([^>]*)>/gi)].map((m) => attrs(m[1]));
        let lis = lisOf(/<ol\b[^>]*class=["'][^"']*\brank\b[\s\S]*?<\/ol>/i);
        if (/<ol\b[^>]*class=["'][^"']*\brank\b/i.test(inner)) { const pos = lis.map((l) => +l['data-pos']); if (pos.some((p) => !p) || [...pos].sort((x, y) => x - y).some((p, i) => p !== i + 1)) err(`${at}: each <li> of the list needs data-pos="1…${lis.length}", the place in the right order`); else if (pos.every((p, i) => p === i + 1)) err(`${at}: the list is in the right order in the source — mix the lines`); }
        const mt = inner.match(/<ul\b([^>]*class=["'][^"']*\bmatch\b[^>]*)>/i); if (mt) { lis = lisOf(/<ul\b[^>]*class=["'][^"']*\bmatch\b[\s\S]*?<\/ul>/i); const opts = (attrs(mt[1])['data-options'] || '').split('|').map((x) => x.trim()).filter(Boolean); if (opts.length < 2) err(`${at}: <ul class="match"> needs data-options="a|b|c"`); lis.forEach((l) => { if (!opts.includes(l['data-ok'])) err(`${at}: <li data-ok="${l['data-ok'] ?? ''}"> — data-ok must be one of the data-options: correct it, or add the option`); }); if (!a.id && !attrs(mt[1])['data-name']) err(`${at}: the match list needs a name: an id on the question or data-name`); }
        if (!named.length && !mt) err(`${at}: no controls — radios, checkboxes, <ol class="rank" data-name>, <ul class="match" data-options>, or <textarea name>`);
        if ((named.some((c) => 'data-ok' in c) || /data-(pos|ok)=/.test(inner)) && !/class=["'][^"']*\b(why|reveal)\b/.test(inner)) warn(`${at}: no explanation — add <div class="why">…</div> (or class="reveal" for the answer of a text question) with a link to the concept in the lesson`);
      }
      if (!test && !named.length) err(`${at}: no named controls — use <label><input type=radio name=… value=…> …</label>, checkboxes, <textarea name>, <input type=range name>, or <ol class=rank data-name>`);
      groups.forEach((g) => { const rs = radios.filter((r) => r.name === g); if (!test && !rs.some((r) => 'checked' in r)) warn(`${at}: radio group "${g}" has no checked option — pre-select your recommendation so "no change" is an answer`); if (rs.some((r) => !r.value)) err(`${at}: every radio in "${g}" needs a value`); if (names.has(g)) err(`${at}: control name "${g}" is used by an earlier doc-ask — give this one another name`); });
      if (!test && groups.length) named.filter((c) => c.tag === 'textarea' && !radios.some((r) => `${r.name}.${r.value}` === c.name)).forEach((c) => warn(`${at}: <textarea name="${c.name}"> belongs to no option — give the text its own option: <input type=radio name="${groups[0]}" value="own"> and name="${groups[0]}.own"`));
      named.forEach((c) => names.add(c.name || c['data-name']));
      if (ctrls.some((c) => c.tag === 'input' && !c.type)) warn(`${at}: <input> without type — add type="radio", "checkbox", "range" or "text"`);
      for (const sm of inner.matchAll(/<small>([\s\S]*?)<\/small>/g)) if (wc(stripTags(sm[1])) > 16) { warn(`${at}: an option's <small> is ${wc(stripTags(sm[1]))} words — cut it to about 12; the trade-off is argued once in the section, the option just names it`); break; }
      const q = inner.match(/<(p|h3|h4)[^>]*>([\s\S]*?)<\/\1>/i); if (q && wc(stripTags(q[2])) > 25) warn(`${at}: the question is ${wc(stripTags(q[2]))} words — keep the first <p> to the question (25 words at most) and put context in a second <p>`);
      if (!test && /<\/doc-ask>(?:\s|<[^>]+>)*$/.test(html.slice(0, idx))) warn(`${at}: directly follows another doc-ask with nothing between — asks belong where their consequence is discussed, not stacked`);
    }
  } catch (e) { err(`${at}: ${e.message}`); }
  return whole;
});
if (okPos.length >= 3 && okPos.every((p) => p === okPos[0])) warn(`the right answer is option ${okPos[0] + 1} in all ${okPos.length} choose-one questions — vary its place`);
for (const m of filled.matchAll(/data-if=["']([^"']+)["']/g)) m[1].split(/\s*&&\s*/).forEach((c) => { const n = c.replace(/^!/, '').split(/[=!~]/)[0].trim(); if (!names.has(n)) err(`line ${lineOf(m.index, filled)}: data-if="${m[1]}" — no control named "${n}". Use the name of a control of a doc-ask on this page`); });
if (/<doc-pin\b/.test(filled.replace(/<doc-(code|mock|shot|schema)\b[\s\S]*?<\/doc-\1>/g, ''))) err('a <doc-pin> sits outside any doc-code / doc-mock / doc-shot — move it into the block that it points at');

function withoutClosedDetails(source) {
  let visible = '', start = 0, hiddenDepth = 0;
  for (const tag of source.matchAll(/<(\/?)details\b([^>]*)>/gi)) {
    if (tag[1]) {
      if (hiddenDepth && --hiddenDepth === 0) start = tag.index + tag[0].length;
    } else if (hiddenDepth || !Object.hasOwn(attrs(tag[2]), 'open')) {
      if (!hiddenDepth) visible += source.slice(start, tag.index);
      hiddenDepth++;
    }
  }
  return visible + source.slice(start);
}

const VISUAL_BLOCK = /<(?:doc-(?:mock|shot|machine|calls|schema|code|flow|seq|tree|quote|contrast)\b|table\b|figure\b|div class="cols\b)/i;
if (/<doc-plan\b/.test(filled)) {
  const flat = filled.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|template|style)\b[\s\S]*?<\/\1>/gi, '').replace(/<doc-example\b[^>]*>([\s\S]*?)<\/doc-example>/gi, (example, inner) => (VISUAL_BLOCK.test(inner) ? '<doc-example></doc-example>' : '')).replace(/(<doc-(machine|ask|calls|mock|note|aside|contrast)\b[^>]*>)[\s\S]*?(<\/doc-\2>)/gi, '$1$3');
  const root = { no: '', kids: [], ex: [], l: 0 }; const stack = [root]; let inPlan = 0;
  for (const t of withoutClosedDetails(flat).matchAll(/<(\/?)(doc-plan|doc-claim)\b([^>]*)>|<(doc-(?:mock|shot|machine|calls|schema|code|flow|seq|tree|quote|contrast)\b|table\b|figure\b|div class="cols\b)|<(doc-ask)\b|<p\b[^>]*>([\s\S]*?)<\/p>|<(doc-example)\b/g)) {
    const top = stack[stack.length - 1];
    if (t[2] === 'doc-plan') { inPlan += t[1] ? -1 : 1; continue; }
    if (t[2] === 'doc-claim') { if (t[1]) { if (stack.length > 1) stack.pop(); else err('a </doc-claim> closes nothing — delete it, or add the <doc-claim> that it closes'); continue; }
      if (!inPlan) err('a <doc-claim> sits outside any <doc-plan> — move it into the outline');
      const a = attrs(t[3]); const n = { a, kids: [], ex: [], asks: 0, claim: null, l: top.l + 1 }; n.no = a.aux ? a.aux : (top.no && !top.a?.aux ? top.no + '.' : '') + (top.kids.filter((k) => !k.a.aux).length + 1); top.kids.push(n); stack.push(n); continue; }
    if (stack.length === 1) continue;
    if (t[7]) top.shownByAnExample = true; else if (t[4]) top.ex.push(t[4]); else if (t[5]) top.asks++; else if (t[6] != null && top.claim == null && !top.ex.length && !top.kids.length) top.named = /^\s*<b[\s>]/.test(t[6]), top.claim = stripTags(t[6]).replace(/\s+/g, ' ').trim();
  }
  if (stack.length > 1) err(`${stack.length - 1} <doc-claim> left open — every claim needs its </doc-claim>`);
  const walk = (n) => { const at = `claim ${n.no}`;
    if (n.claim == null && !n.a.at) err(`${at}: no claim — the first child must be a <p> with one sentence (or give it at="path:line")`);
    if (n.claim && wc(n.claim) > 16) warn(`${at}: the claim is ${wc(n.claim)} words — write one short sentence (≤ ~12) that can be true or false`);
    if (n.claim && n.l <= 2 && !n.a.aux && !/\p{Sentence_Terminal}$/u.test(n.claim)) warn(`${at}: "${n.claim.slice(0, 40)}" — write a full sentence with a verb, not a heading`);
    if (n.ex.length > 1) warn(`${at}: ${n.ex.length} exhibits (${n.ex.join(', ')}) — one per claim; give the others their own child claims`);
    if (!n.ex.length && !n.shownByAnExample && !n.kids.length && n.a.aux !== 'scope' && n.l === 1) warn(`${at}: no block under it — add a visual when a picture shows this concept better than text`);
    if (n.claim && n.l === 1 && !n.named && !n.a.aux) warn(`${at}: start the sentence with the name of the concept in <b> — the contents list and the links back show that name`);
    if (n.kids.length > 5) warn(`${at}: ${n.kids.length} child claims — 5 at most; group them`);
    if (n.l > 3) warn(`${at}: level ${n.l} — three levels at most (what › how › where): move it one level up, or make it a list item`);
    n.kids.forEach(walk); };
  const tops = root.kids.filter((k) => !k.a.aux); if (tops.length > 5) warn(`doc-plan: ${tops.length} top-level claims — group them into 5 at most, plus aux="shared" and aux="scope"`);
  const i = root.kids.findIndex((k) => k.a.aux); if (i >= 0 && root.kids.slice(i).some((k) => !k.a.aux)) warn('doc-plan: aux claims go last — move them to the end');
  root.kids.forEach(walk);
  if (/[\\/]lessons[\\/]/.test(inPath) && !isCheckPage) {
    if (!/<(doc-(flow|machine|seq|tree|mock|schema|code)\b|figure\b|table\b)/.test(flat.slice(0, flat.search(/<doc-plan\b/)))) warn('no visual above the outline — the first screen of a lesson shows the whole lesson: put one map of its concepts (a <doc-flow>) before <doc-plan>');
    const cids = [...flat.matchAll(/<doc-claim\b[^>]*\sid=["']([^"']+)/g)].map((x) => x[1]); if (tops.length > 1 && !cids.some((id) => flat.includes(`href="#${id}"`))) warn('no concept links to another concept of this page — make each mention of another concept a link (<a href="#id">); the page then adds the link back');
  }
  const nAsk = (flat.match(/<doc-ask\b(?![^>]*\stest\b)/g) || []).length; if (nAsk > 6) warn(`doc-plan: ${nAsk} decisions — 2 to 5; ask only about forks that change what you build, and default the rest`);
}


if (/<doc-plan\b/.test(filled)) {
  const m = filled.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i); const t = m ? stripTags(m[1]).replace(/\s+/g, ' ').trim() : '';
  if (t && (wc(t) > 8 || /[.!?](\s|$)/.test(t))) warn(`line ${lineOf(m.index, filled)}: the <h1> is a title, not a sentence — name the concept in 3 to 7 words; the level-1 claims say what it is`);
}

{ const main = (filled.match(/<main[\s\S]*<\/main>/i) || [filled])[0];
  const firstTap = (source) => { const s = withoutClosedDetails(source); let out = '', depth = 0, last = 0; for (const m of s.matchAll(/<(\/?)doc-claim\b[^>]*>/g)) { if (depth <= 1) out += s.slice(last, m.index); last = m.index + m[0].length; depth += m[1] ? -1 : 1; } return out + s.slice(last); };
  const blocks = (firstTap(main).match(/<doc-(code|flow|seq|schema|tree|calls|machine|mock|shot|ask|draft|contrast)\b|<table\b|<figure\b|<div class="cols\b/g) || []).length;
  const bare = main.replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<(doc-(?:code|flow|seq|schema|tree|calls|machine|mock|shot|ask|draft|quote))\b[\s\S]*?<\/\1>/gi, ' ');
  let total = 0, long = 0, longest = 0, slow = 0;
  for (const m of bare.matchAll(/<(p|li|dd|doc-note|doc-aside)\b[^>]*>([\s\S]*?)<\/\1>/gi)) { const t = stripTags(m[2]).replace(/\s+/g, ' ').trim(); const n = wc(t); if (n > 40) { long++; longest = Math.max(longest, n); } t.split(/(?<=[.!?])\s+/).forEach((sn) => { if (wc(sn) > 25) slow++; }); }
  if (long) warn(`${long} paragraph${long > 1 ? 's' : ''} over 40 words (longest ${longest}) — two short sentences, then a block; move the rest into a caption, a pin or a table`);
  if (slow) warn(`${slow} sentence${slow > 1 ? 's' : ''} over 25 words — split them; one idea per sentence`);
  const texts = /<doc-claim\b/.test(main) ? 'p|li|dd|doc-note|doc-aside|td|th' : 'p|li|dd|doc-note|doc-aside';
  for (const m of firstTap(bare).replace(/<table\b[^>]*\sdata-not-covered\b[\s\S]*?<\/table>/gi, ' ').matchAll(new RegExp(`<(${texts})\\b[^>]*>([\\s\\S]*?)<\\/\\1>`, 'gi'))) total += wc(stripTags(m[2]));
  if (total > 600 || (blocks && total / blocks > 90 && !MAP_PAGE.test(inPath))) warn(`${total} words of prose for ${blocks} block${blocks === 1 ? '' : 's'}, before the reader opens a deeper claim — a lesson stays under 600 words and about 60 for each block; cut, fold it into a deeper claim, or show it as a block`);
  const STE = { utilize: 'use', utilizes: 'uses', leverage: 'use', leverages: 'uses', facilitate: 'help', facilitates: 'helps', 'in order to': 'to', subsequently: 'then', aforementioned: 'this', 'prior to': 'before', additionally: 'also', furthermore: 'also', however: 'but', comprehensive: 'full', robust: 'strong', seamless: 'smooth', seamlessly: 'smoothly', numerous: 'many', commence: 'start', commences: 'starts', begin: 'start', begins: 'starts', terminate: 'stop', terminates: 'stops', demonstrate: 'show', demonstrates: 'shows', indicate: 'show', indicates: 'shows', ensure: 'make sure', ensures: 'makes sure', verify: 'make sure', verifies: 'makes sure', perform: 'do', performs: 'does', 'carry out': 'do', 'carries out': 'does', obtain: 'get', obtains: 'gets', provide: 'give', provides: 'gives', should: 'must', shall: 'must', might: 'can', 'with respect to': 'about', 'due to the fact that': 'because' };
  const prose = stripTags(bare.replace(/<(code|kbd|pre)\b[\s\S]*?<\/\1>/gi, ' ')); const text = prose.toLowerCase();
  if (lang.startsWith('en')) {
  const hits = Object.keys(STE).filter((w) => new RegExp(`\\b${w}\\b`).test(text)); if (/[a-z,] may\b/.test(prose)) { hits.push('may'); STE.may = 'can'; }
  if (hits.length) warn(`ASD-STE100: use the approved words — ${hits.slice(0, 8).map((w) => `"${w}" → "${STE[w]}"`).join(', ')}${hits.length > 8 ? ` … ${hits.length - 8} more` : ''}`);
  const contr = [...new Set(text.match(/\b(?:\w+n['’]t|(?:it|that|there|here|what|let|who)['’]s|\w+['’](?:re|ve|ll))\b/g) || [])];
  if (contr.length) warn(`ASD-STE100: write contractions in full — ${contr.slice(0, 6).join(', ')}`);
  const perfect = [...new Set(text.match(/\b(?:has|have|had) (?:been|already|not|never|just) \w+|\b(?:has|have|had) \w+ed\b/g) || [])];
  if (perfect.length) warn(`ASD-STE100: use simple tenses, not "has/have + verb" — ${perfect.slice(0, 4).map((x) => `"${x}"`).join(', ')}`);
  const passive = [...new Set(text.match(/\b(?:is|are|was|were|be|been|being) (?:\w+ed|written|sent|made|done|shown|taken|given|kept|held|read|run|set|put|built|chosen) by\b/g) || [])];
  if (passive.length) warn(`ASD-STE100: use the active voice — ${passive.slice(0, 4).map((x) => `"${x}"`).join(', ')} (say who does it first)`); }
  let six = 0; for (const m of bare.matchAll(/<(p|li|dd|doc-note)\b[^>]*>([\s\S]*?)<\/\1>/gi)) if (stripTags(m[2]).split(/(?<=[.!?])\s+/).filter((x) => x.trim()).length > 6) six++;
  if (six) warn(`ASD-STE100: ${six} paragraph${six > 1 ? 's' : ''} with more than 6 sentences — split`); }

const besideThePage = new Set();
const HAS_AN_ADDRESS_OF_ITS_OWN = /^(?:(?!file:)[a-z][a-z\d+.-]*:|\/\/|#|$)/i;
const JS_TOKENS = /\/\*[\s\S]*?\*\/|\/\/.*|\/(?<=(?:^|[=>(,:;!&|?{[]|\breturn)\s*\/)(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/|(?:(\b(?:(?:import|fetch|importScripts|Worker)\s*\(|import|from)|\.src\s*=)(?:\s|\/\*[\s\S]*?\*\/)*)?(?:"([^"\\\n]*(?:\\.[^"\\\n]*)*)"|'([^'\\\n]*(?:\\.[^'\\\n]*)*)'|`([^`\\]*(?:\\[\s\S][^`\\]*)*)`)(?=(\s*(?:[;,)}\n]|$))|)/g;
const CSS_TOKENS = /@import\s*(?:url\(\s*)?(?:"([^"]+)"|'([^']+)'|([^"')\s;]+))|url\(\s*(?:"([^"]+)"|'([^']+)'|([^"')\s]+))|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/gi;
const callsIn = (code) => [...code.matchAll(JS_TOKENS)].filter(([, call]) => call).map(([, call, a, b, c, end]) => ({ call: call.replace(/\s/g, ''), url: a ?? b ?? c, isWhole: end !== undefined && !/\\|\$\{/.test(a ?? b ?? c) }));
function whatThePageLoads(source) {
  const live = source.replace(/<!--[\s\S]*?-->|<textarea\b[\s\S]*?<\/textarea\s*>/gi, '');
  const scripts = [...live.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)].map(([, raw, code]) => ({ type: attrs(raw).type || '', code })).filter(({ type }) => /^(?:|module|importmap|(?:text|application)\/(?:javascript|ecmascript))$/i.test(type));
  const page = live.replace(/(<script\b[^>]*>)[\s\S]*?(?=<\/script\s*>)/gi, '$1');
  const tags = [...page.replace(/(<style\b[^>]*>)[\s\S]*?(?=<\/style\s*>)/gi, '$1').matchAll(/<([a-z][\w-]*)\b((?:"[^"]*"|'[^']*'|[^"'>])*)>/gi)].map(([, tag, raw]) => ({ tag: tag.toLowerCase(), a: attrs(raw) }));
  const KIND = { script: 'script', link: 'style', iframe: 'page', video: 'video', audio: 'sound' };
  const inTags = tags.flatMap(({ tag, a }) => [/^(?:img|source|video|audio|track|embed|iframe|script|input|doc-shot)$/.test(tag) && a.src, a.poster, tag === 'object' && a.data, /^(?:image|use|feimage)$/.test(tag) && (a.href ?? a['xlink:href']), tag === 'link' && /stylesheet|icon|preload|prefetch|manifest/i.test(a.rel) && a.href, ...[...(a.srcset || '').matchAll(/(?:^|,)\s*([^\s,](?:\S*[^\s,])?)/g)].map(([, url]) => url)].filter(Boolean).map((url) => [KIND[tag] ?? 'picture', unent(url).trim()]));
  const css = [...[...page.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)].map(([, body]) => body), ...tags.flatMap(({ a }) => ['style', 'fill', 'stroke', 'filter', 'mask', 'clip-path', 'marker-start', 'marker-mid', 'marker-end'].map((name) => a[name] || ''))].map((text) => withoutCssComments(unent(text)).replace(/@namespace[^;]*;/gi, '')).join('\n');
  const inStyles = [...css.matchAll(CSS_TOKENS)].map(([, a, b, c, d, e, f]) => (a ?? b ?? c ? ['style', a ?? b ?? c] : ['picture', d ?? e ?? f])).filter(([, url]) => url);
  const calls = scripts.filter(({ type }) => type !== 'importmap').flatMap(({ code }) => callsIn(code)), isDeclaration = ({ call }) => /^(?:import|from)$/.test(call);
  const inImports = calls.filter(isDeclaration).map(({ url }) => ['script', url]), inCalls = calls.filter((one) => !isDeclaration(one));
  const isRemote = (url) => /^(?:https?:)?\/\/[^\s/]/i.test(url), named = (list) => [...new Set(list.map(([kind, url]) => `${/\.(?:woff2?|ttf|otf|eot)(?:[?#]|$)/i.test(url) ? 'font' : kind} ${url}`))];
  const loaded = [...inTags, ...inStyles, ...inImports], local = loaded.filter(([, url]) => !HAS_AN_ADDRESS_OF_ITS_OWN.test(url));
  const isPackageName = (url) => !/^(?:\.{0,2}\/|file:)/i.test(url), fileOf = (one, isFromThePage) => ({ url: one[1], name: named([one])[0], isFromThePage });
  return {
    remote: named(loaded.filter(([, url]) => isRemote(url))),
    outside: named(local.filter(([, url]) => !besideThePage.has(url))),
    files: [
      ...local.filter((one) => !inImports.includes(one) || !isPackageName(one[1])).map((one) => fileOf(one)),
      ...inCalls.filter(({ call, url, isWhole }) => isWhole && !HAS_AN_ADDRESS_OF_ITS_OWN.test(url) && (call === '.src=' ? /\.\w+(?:[?#]|$)/.test(url) : call === 'import(' && !isPackageName(url))).map(({ call, url }) => fileOf([call === 'import(' ? 'script' : 'file', url], call !== 'import(')),
    ],
    byScripts: [...new Set([...inCalls.map(({ url }) => url), ...scripts.filter(({ type }) => type === 'importmap').flatMap(({ code }) => [...code.matchAll(/:\s*"([^"]+)"/g)].map(([, url]) => url))].filter(isRemote))],
  };
}
const course = real(ws ?? resolve(baseDir, '..'));
function filesThatDoNotShow(source, folder, { page = folder, where = '', seen = new Set(), fromNetwork = new Set(), absent = new Set() } = {}) {
  const { remote, byScripts, files } = whatThePageLoads(source);
  for (const address of [...remote, ...byScripts]) fromNetwork.add(address);
  for (const { url, name, isFromThePage } of files) {
    let path; try { path = fileURLToPath(new URL(url, pathToFileURL((isFromThePage ? page : folder) + sep))); } catch {}
    const file = path && real(path), type = file && /\.(?:(css)|(m?js)|html?)$/i.exec(file);
    if (!file || relative(course, file).startsWith('..') || !statSync(file).isFile() || !readable(file)) { absent.add(name + where); continue; }
    if (!type || seen.has(file)) continue;
    seen.add(file);
    const text = readFileSync(file, 'utf8'), element = type[1] ? 'style' : type[2] && 'script', next = dirname(path);
    filesThatDoNotShow(element ? `<${element}>${text.replaceAll(`</${element}`, `<\\/${element}`)}</${element}>` : text, next, { page: element ? page : next, where: ` in ${basename(file)}`, seen, fromNetwork, absent });
  }
  return { fromNetwork: [...fromNetwork], absent: [...absent] };
}
function dataOf(path) {
  const f = !HAS_AN_ADDRESS_OF_ITS_OWN.test(path) && findFile(path.split(/[?#]/)[0]); if (!f) return undefined;
  const size = statSync(f).size; if (size > 6e6) { besideThePage.add(path); warn(`${path} is ${(size / 1e6).toFixed(1)} MB — not inlining; the packed file will need it alongside. Use a smaller image, or send the two files together`); return undefined; }
  inlined.push(f); return `data:${MIME[extname(f).toLowerCase()] || 'application/octet-stream'};base64,${readFileSync(f).toString('base64')}`;
}
const withDataIn = (css, folder) => css.replace(/@import[^;]*;|url\(\s*(["']?)([^"')]+)\1\s*\)/gi, (whole, quote, url) => { const path = url?.trim(), data = path && !HAS_AN_ADDRESS_OF_ITS_OWN.test(path) && dataOf(relative(baseDir, resolve(folder, path))); return data ? `url(${data})` : whole; });
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff2': 'font/woff2' };
const SHOWS_A_FILE = /^<(?:img|image|doc-shot|video|audio|source|link(?=[^>]*\srel=["'][^"']*icon))\b/i;
const inlined = [];
function packedPage() {
  let packed = filled;
  packed = packed.replace(/(<style\b[^>]*>)([\s\S]*?)(?=<\/style\s*>)/gi, (whole, tag, css) => tag + withDataIn(css, baseDir));
  packed = packed.replace(/<link\b(?=[^>]*\srel=["']stylesheet["'])[^>]*\shref=["']([^"':]+\.css)["'][^>]*>/gi, (m, href) => { const f = findFile(href); if (!f) return m; inlined.push(f); return `<style>/* ${basename(href)} */\n${withDataIn(readFileSync(f, 'utf8'), dirname(f))}\n</style>`; });
  packed = packed.replace(/<script\b[^>]*src=["']([^"':]+\.js)["'][^>]*>\s*<\/script>/gi, (m, src) => { const f = findFile(src); if (!f) return m; inlined.push(f); return `<script>\n${readFileSync(f, 'utf8').replace(/<\/script/gi, '<\\/script')}\n</script>`; });
  packed = packed.replace(/<script\b[^>]*text\/plain[\s\S]*?<\/script\s*>|<([a-z][\w-]*)\b(?:"[^"]*"|'[^']*'|[^"'>])*>/gi, (tag, name) => (!name ? tag : (SHOWS_A_FILE.test(tag) ? tag.replace(/(\s(?:src|poster|(?:xlink:)?href)=["'])([^"']+)/gi, (m, pre, path) => { const data = dataOf(path); return data ? pre + data : m; }) : tag).replace(/\sstyle="[^"]*"/i, (style) => withDataIn(style, baseDir))));
  const { remote, outside, byScripts } = whatThePageLoads(packed);
  if (remote.length) err(`the packed page must work with no network, and it loads ${remote.join(', ')} — save each one in ./assets/ of the course, write that path in the page and pack again`);
  if (outside.length) err(`the packed page is one file, and it still needs ${outside.join(', ')} — correct the path of each one that is absent, and load the others with <link rel="stylesheet">, <script src>, <img src>, <image href> or url() in a style`);
  if (byScripts.length) warn(`a script can load ${byScripts.join(', ')} — the packed page has no network: keep these data in the script, or take the call out`);
  for (const [name, { marker, packedTag }] of runtimeTags) {
    packed = packed.replace(marker, () => packedTag);
    inlined.push(name);
  }
  packed = packed.replace(/<html\b(?![^>]*\sdata-htmlplan-packed\b)/i, '<html data-htmlplan-packed');
  return packed;
}
if (lintOnly) {
  const { fromNetwork, absent } = filesThatDoNotShow(filled, baseDir);
  if (fromNetwork.length) err(`the page loads ${fromNetwork.join(', ')} from the network — save each one in ./assets/ of the course and write that path; only a link to a source, <a href>, leads to a website`);
  if (absent.length) err(`the page needs ${absent.join(', ')}, and the course has no such file — save it in ./assets/ of the course, or correct the path`);
}
const packed = lintOnly ? null : packedPage();
const madeWith = VERSION_LINE.exec(asWritten)?.[1];
function keepVersion() {
  try {
    const { atime, mtime } = statSync(inPath);
    writeFileSync(inPath, source);
    utimesSync(inPath, atime, mtime);
  } catch (e) {
    warn(`cannot write the version of the skill into the page: ${e.message} — make the file writable and check again`);
  }
}
if (errors.length && madeWith && madeWith !== SKILL_VERSION) warn(`version ${madeWith} of the skill made this page, and the skill is ${SKILL_VERSION} now — correct the old forms that the errors name`);
if (!errors.length && source !== asWritten && !asWritten.includes('\uFFFD')) keepVersion();

const rel = (p) => relative(process.cwd(), p) || p;
if (!quiet) {
  console.log(`\n${basename(inPath)}`);
  info.forEach((m) => console.log('  · ' + m));
  warns.forEach((m) => console.log('  ⚠ ' + m));
  errors.forEach((m) => console.log('  ✗ ' + m));
}
if (errors.length) { console.log(`\n✗ ${errors.length} error(s), ${warns.length} warning(s) — fix and re-run.`); process.exit(1); }
if (lintOnly) { console.log(`✓ page check clean${warns.length ? ` (${warns.length} warning${warns.length > 1 ? 's' : ''})` : ''}`); process.exit(0); }
write(outPath, packed);
if (reads.size && (!quiet || artifact)) console.log(`  code from ${reads.size} file${reads.size > 1 ? 's' : ''} is now inside the page: ${[...reads].sort().join(', ')}`);
if (artifact) {
  const bodyAttrs = attrs((packed.match(/<body\b([^>]*)>/i) || [])[1] || ''); const data = Object.fromEntries(Object.entries(bodyAttrs).filter(([k]) => k.startsWith('data-')).map(([k, v]) => [k.slice(5).replace(/-(\w)/g, (m, c) => c.toUpperCase()), v]));
  let art = packed.replace(/<!doctype[^>]*>\s*/i, '').replace(/<\/?html\b[^>]*>\s*/gi, '').replace(/<meta\b[^>]*charset[^>]*>\s*/i, '').replace(/<\/?head\b[^>]*>\s*/gi, '').replace(/<\/?body\b[^>]*>\s*/gi, '');
  if (Object.keys(data).length) art = art.replace(/<script data-htmlplan>/, `<script>Object.assign(document.body.dataset, ${JSON.stringify(data)});</script>\n<script data-htmlplan>`);
  const ti = (art.match(/<title>([^<]*)<\/title>/i) || [])[1] || ''; if (/[:—–]|\s-\s/.test(ti) || wc(ti) > 5) console.log(`  ⚠ <title> "${ti.trim()}" — a published artifact is named like a document: 2–4 words, no "Plan:" prefix, no explainer after a dash`);
  const artPath = outPath.replace(/((\.packed)?\.html?)?$/, '.artifact.html'); write(artPath, art);
  console.log(`✓ ${rel(artPath)}  publish this one with the Artifact tool`);
}
console.log(`✓ ${rel(outPath)}  ${(Buffer.byteLength(packed) / 1024).toFixed(0)} KB · ${inlined.length} asset(s) inlined${warns.length ? ` · ${warns.length} warning(s)` : ''}`);
