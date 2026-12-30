// type-report.mjs: prints every text role of the pages of a course with its computed font size, weight, line height and family.
// Use it before you change the type scale (css/02-type-scale.css), to see what the reader gets and not what the stylesheet says.
// It copies the course to a temporary folder, puts the shipped page.js and page.css into it, and opens each page in headless Chrome
// with everything open: all concepts, all details, the response window, the course menu, the feedback window, the window over the page.
//   node build/productivity/unbox-concepts/page/type-report.mjs <course folder> [widths in px, as 1440 390 or as 1440,390; default 1200]
// Chrome does not start inside a command sandbox: run it outside.
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { open } from '../../d2-workbench/tests/chrome-page.mjs';
import { shippedFile } from './build.mjs';

const READY = 'document.documentElement.dataset.nwReady';
const HEIGHT = 900;
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

const ROLES_IN_THIS_DOCUMENT = `(() => {
  const STATE = /^(open|on|show|todo|flash|checked|right|wrong|changed|kept|lit|cur|been|next|sel)$/;
  const CONTEXT = 'doc-claim, doc-ask, doc-example, doc-note, doc-aside, doc-contrast, doc-quote, doc-code, doc-schema, doc-calls, doc-tree, doc-machine, doc-flow, doc-seq, doc-mock, dialog, .nw-sheet, .nw-pop, .nw-toc, .nw-bar, .nw-hint, table, dl, details, figure, header';
  const name = (e) => e.tagName.toLowerCase() + [...e.classList].filter((c) => !STATE.test(c)).map((c) => '.' + c).join('') + (e.dataset.l ? '[data-l=' + e.dataset.l + ']' : '');
  const path = (e) => {
    const context = e.parentElement?.closest(CONTEXT);
    const parent = e.parentElement && e.parentElement !== context && e.parentElement !== document.body ? name(e.parentElement) + ' > ' : '';
    return (context ? name(context) + ' ' : '') + parent + name(e);
  };
  const shown = (e) => e.checkVisibility({ checkOpacity: false, checkVisibilityCSS: true }) && e.getClientRects().length > 0;
  const styleOf = (e, pseudo) => {
    const s = getComputedStyle(e, pseudo);
    const family = ['mono', 'serif', 'sans'].find((f) => s.fontFamily.includes(getComputedStyle(document.documentElement).getPropertyValue('--' + f).split(',')[0].trim())) ?? s.fontFamily.split(',')[0];
    const size = parseFloat(s.fontSize);
    const height = s.lineHeight === 'normal' ? 'normal' : String(Math.round(parseFloat(s.lineHeight) / size * 100) / 100);
    return { size, weight: s.fontWeight, height, family, content: s.content };
  };
  const rows = [];
  for (const e of document.querySelectorAll('body *')) {
    if (e.closest('script, style, template, .nw-said') || !shown(e)) continue;
    const own = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim();
    const field = e.matches('textarea, input[type=text], select') ? '(field)' : '';
    if (own || field) rows.push({ role: path(e), text: own || field, ...styleOf(e) });
    for (const pseudo of ['::before', '::after']) {
      const s = styleOf(e, pseudo);
      if (/^"(?!")/.test(s.content) && s.content.replace(/"/g, '').trim()) rows.push({ role: path(e) + pseudo, text: s.content, ...s });
    }
  }
  return rows.map(({ content, ...row }) => ({ ...row, text: row.text.replace(/\\s+/g, ' ').slice(0, 28) }));
})()`;

const EVERYTHING_OPEN = `(() => {
  document.querySelector('.pl-depth button:last-child')?.click();
  for (const d of document.querySelectorAll('details')) d.open = true;
  for (const b of document.querySelectorAll('doc-code[collapsed] .c-head')) b.click();
})()`;

const WINDOWS = [
  ['the response window', "document.querySelector('.nw-respond')?.click()"],
  ['the course menu', "document.querySelector('.nw-toc-btn')?.click()"],
  ['the self-check after Check', "(() => { document.querySelectorAll('doc-ask[test] label input').forEach((i, n) => { if (n % 3 === 0) i.click(); }); document.querySelector('.t-check')?.click(); })()"],
  ['the window over the page', "document.querySelector('main a[href*=\"concepts.html#\"], main a[href*=\"glossary.html#\"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))"],
];

export async function inEachFrame(page, expression) {
  const { frameTree } = await page.send('Page.getFrameTree');
  const results = [await page.run(expression)];
  for (const { frame } of frameTree.childFrames ?? []) {
    const { executionContextId: contextId } = await page.send('Page.createIsolatedWorld', { frameId: frame.id });
    results.push((await page.send('Runtime.evaluate', { expression, contextId, returnByValue: true })).result.value);
  }
  return results;
}

async function rolesInEachFrame(page) {
  const [rows, ...inner] = await inEachFrame(page, ROLES_IN_THIS_DOCUMENT);
  return [...rows, ...inner.flatMap((frame) => frame ?? []).map((row) => ({ ...row, role: `(window over the page) ${row.role}` }))];
}

export async function openFeedbackWindow(page) {
  const spot = await page.run("(() => { const p = document.querySelector('main p, main td'); if (!p) return null; p.scrollIntoView({ block: 'center' }); const r = p.getBoundingClientRect(); return [r.left + 20, r.top + r.height / 2]; })()");
  if (!spot) return;
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: spot[0], y: spot[1] });
  await pause(150);
  if (await page.run("Boolean(document.querySelector('.nw-plus.show'))")) {
    await page.run("document.querySelector('.nw-plus.show').click()");
    return;
  }
  for (const type of ['mousePressed', 'mouseReleased', 'mousePressed', 'mouseReleased']) {
    await page.send('Input.dispatchMouseEvent', { type, x: spot[0], y: spot[1], button: 'left', clickCount: 1 });
    await pause(60);
  }
}

export async function rolesOf(folder, files, width) {
  const page = await open('about:blank', folder, 'true', `${width},${HEIGHT}`);
  const seen = new Map();
  const note = (rows, file, state) => {
    for (const row of rows) {
      const key = [row.size, row.weight, row.height, row.family, row.role].join('|');
      const entry = seen.get(key) ?? { ...row, count: 0, where: new Set() };
      entry.count += 1;
      entry.where.add(state ? `${file} (${state})` : file);
      seen.set(key, entry);
    }
  };
  const load = async (file) => {
    await page.send('Emulation.setDeviceMetricsOverride', { width, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
    await page.send('Page.navigate', { url: 'about:blank' });
    await page.send('Page.navigate', { url: `${pathToFileURL(folder).href}/${file}` });
    for (let i = 0; i < 200 && !(await page.run(`Boolean(${READY})`).catch(() => false)); i++) await pause(25);
    await page.run(EVERYTHING_OPEN);
    await pause(300);
  };
  try {
    for (const file of files) {
      await load(file);
      note(await rolesInEachFrame(page), file, '');
      await openFeedbackWindow(page);
      await pause(300);
      note(await rolesInEachFrame(page), file, 'the feedback window');
      for (const [state, act] of WINDOWS) {
        await load(file);
        await page.run(act);
        await pause(700);
        note(await rolesInEachFrame(page), file, state);
      }
    }
  } finally {
    await page.close();
  }
  return [...seen.values()].sort((a, b) => b.size - a.size || a.role.localeCompare(b.role));
}

const htmlFilesOf = (folder, at = folder) => readdirSync(at, { withFileTypes: true }).flatMap((entry) => {
  if (entry.isDirectory()) return htmlFilesOf(folder, join(at, entry.name));
  return entry.name.endsWith('.html') ? [relative(folder, join(at, entry.name))] : [];
}).sort();

const USAGE = 'usage: node build/productivity/unbox-concepts/page/type-report.mjs <course folder> [widths in px, as 1440 390 or as 1440,390; default 1200]';
const DEFAULT_WIDTH = 1200;

export function widthsOf(words) {
  const asked = words.flatMap((word) => word.split(',')).map((word) => word.trim()).filter(Boolean);
  const wrong = asked.filter((word) => !/^[1-9]\d*$/.test(word));
  if (wrong.length) throw new RangeError(`a width is a whole number of px, such as 1440 or 390, and not: ${wrong.join(', ')}`);
  return asked.length ? asked.map(Number) : [DEFAULT_WIDTH];
}

async function main([course, ...words]) {
  if (!course) {
    console.error(USAGE);
    return 2;
  }
  if (!existsSync(resolve(course))) {
    console.error(`no course folder at ${resolve(course)}\n${USAGE}`);
    return 2;
  }
  let widths;
  try {
    widths = widthsOf(words);
  } catch (refused) {
    console.error(`${refused.message}\n${USAGE}`);
    return 2;
  }
  const folder = mkdtempSync(join(tmpdir(), 'ubc-type-'));
  try {
    cpSync(resolve(course), folder, { recursive: true });
    for (const kind of ['js', 'css']) cpSync(shippedFile(kind), join(folder, 'assets', `page.${kind}`));
    for (const width of widths) {
      console.log(`\n## ${width} px wide\n\npx\tweight\tline\tfamily\tcount\trole\ttext`);
      for (const row of await rolesOf(folder, htmlFilesOf(folder), width)) {
        console.log([row.size, row.weight, row.height, row.family, row.count, row.role, JSON.stringify(row.text)].join('\t'));
      }
    }
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
  return 0;
}

if (import.meta.main) process.exitCode = await main(process.argv.slice(2));
