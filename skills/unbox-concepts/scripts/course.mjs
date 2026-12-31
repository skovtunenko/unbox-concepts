// course.mjs: the check of a whole course. `page.mjs <workspace>` runs it; PAGE-BLOCKS.md, MAP-FORMAT.md and CONCEPT-FORMAT.md state its rules.
//   checkCourse(workspace, { page, flags, quiet, compared, flowOf }) checks each page with the script `page` and its flags, then the pages against each other, then lists the statements that nobody compared with the source. With `compared` it records them as compared and prints the ones that the record did not hold. It prints what to correct, with `quiet` only the result, and returns the exit code.
//   courseProblems({ map, glossary, lessons, flowOf }) returns [{ file, text, isError }]. map and glossary are the HTML of reference/concepts.html and reference/glossary.html; lessons is [{ file, html }], the oldest first.
//   The pages are the data: a row of the glossary is a concept with its one name, and a box of the map that links to a lesson is a concept that this lesson opened.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { meaningsIn, namelessArrowsIn, nestingsIn, openClaims, recordClaims, unexplainedIn, whyOpen } from './claims.mjs';
import { homesOnMaps } from './maps.mjs';

const MAP = 'reference/concepts.html', GLOSSARY = 'reference/glossary.html';
const PAGE = /(?<!\.packed|\.artifact|\.src)\.html$/;
const ABOUT_ALL_PAGES = /^ {2}[⚠✗] (?:\.\.\/)?assets\//;
const LESSON = /^lessons\/(?!.*-check\.html$)/;

const blank = (text) => text.replace(/[^\n]/g, ' ');
const seenBy = (html) => html.replace(/<!--[\s\S]*?-->|<(script|template|style)\b[\s\S]*?<\/\1\s*>/gi, blank);
const attribute = (tag, name) => new RegExp(`\\s${name}=["']([^"']*)["']`, 'i').exec(tag)?.[1];
const textOf = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const topOf = (html) => html.split(/<doc-claim\b/i)[0].replace(/^[\s\S]*?<\/h1>/i, '');
const firstBold = (html) => textOf(/<b\b[^>]*>([\s\S]*?)<\/b>/i.exec(html)?.[1] || '');
const lettersOf = (name) => name.replace(/&[a-z]+;|&#\w+;/gi, ' ').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const sameName = (one, other) => [[one, other], [other, one]].some(([long, short]) => lettersOf(long).includes(lettersOf(short)));
const listed = (names) => names.map((name) => `"${name}"`).join(', ');

function nameOfRow(row) {
  const cell = /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/i.exec(row)?.[1] ?? '';
  return firstBold(cell) || textOf(cell.split(/<a\b/i)[0]) || textOf(cell);
}
function rowsOf(glossary) {
  return new Map([...seenBy(glossary).matchAll(/(<tr\b[^>]*>)([\s\S]*?)<\/tr>/gi)].filter(([, tag]) => attribute(tag, 'id')).map(([, tag, inner]) => [attribute(tag, 'id'), { name: nameOfRow(inner), inner, isKnown: /\sdata-known\b/i.test(tag) }]));
}
function conceptsOpenedIn(html) {
  return [...seenBy(html).matchAll(/(<doc-claim\b[^>]*>)\s*<p\b[^>]*>([\s\S]*?)<\/p>/gi)].filter(([, tag]) => attribute(tag, 'data-group') && attribute(tag, 'id')).map(([, tag, first]) => ({ id: attribute(tag, 'id'), name: firstBold(first) }));
}
function topClaimsWithNoGroup(html) {
  let depth = 0;
  return [...seenBy(html).matchAll(/<(\/?)doc-claim\b[^>]*>/gi)].filter(([tag, end]) => (end ? (depth -= 1, false) : (depth += 1) === 1 && attribute(tag, 'id') && !attribute(tag, 'data-group'))).map(([tag]) => attribute(tag, 'id'));
}
function conceptsNotCoveredIn(html) {
  const table = /<table\b[^>]*\sdata-not-covered\b[^>]*>([\s\S]*?)<\/table>/i.exec(seenBy(html));
  if (!table) return null;
  const firstCells = [...table[1].matchAll(/<tr\b[^>]*>\s*<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => m[1]);
  return firstCells.map((cell) => [...cell.matchAll(/\shref=["'][^"'#]*#([^"']+)["']/gi)].map((m) => m[1]));
}
function checkTopicChoices(html, rows, add) {
  if (!rows.length) return;
  const ask = /<doc-ask\b[^>]*\sid=["']next["'][^>]*>([\s\S]*?)<\/doc-ask>/i.exec(seenBy(html))?.[1] || '';
  const radios = [...ask.matchAll(/<input\b[^>]*>/gi)].map(([tag]) => tag).filter(tag => attribute(tag, 'type') === 'radio' && attribute(tag, 'name') === 'next' && !/\sdisabled\b/i.test(tag));
  const values = radios.map(tag => attribute(tag, 'value'));
  const topics = rows.map(([first]) => first);
  if (topics.some(id => !id) || new Set(topics).size !== rows.length) add('two rows of data-not-covered start with the same concept, or a row has no link — link a different concept first in each row');
  for (const id of topics) {
    if (id && values.filter(value => value === id).length !== 1) add(`the row "${id}" of data-not-covered has no single choice — add exactly one radio named "next" with value="${id}" to the doc-ask`);
  }
  if (values.at(-1) !== 'own' || !/<textarea\b[^>]*\sname=["']next\.own["']/i.test(ask)) add('the choice of the next topic does not end with a free topic — add a last radio with value="own" and a textarea named "next.own"');
}
const lessonOf = (home, lessons) => lessons.find(({ file }) => basename(file) === basename(home.href.split('#')[0]));

const linksToBox = ({ html }, { id }) => html.includes(`concepts.html#${id}"`) || html.includes(`concepts.html#${id}'`);

const noWayToLesson = (id, href) => ({ file: GLOSSARY, text: `the row "${id}" has no link to the lesson that opened it — add <a href="${href}"> after the name`, isError: true });

function lessonProblems(lesson, { homes, rows, lessons }) {
  const problems = [];
  const add = (text, isError = true) => problems.push({ file: lesson.file, text, isError });
  const own = homes.filter((home) => lessonOf(home, lessons) === lesson);
  if (own.length && !own.some((home) => linksToBox(lesson, home))) add(`no link to the box of this lesson on the map — link to ../${MAP}#${own[0].id}`);
  if (homes.length && !own.length) add('no box of the map links to this lesson — link the box that it opens. A lesson with only the steps of a task can stay without a box', false);
  const opened = conceptsOpenedIn(lesson.html), top = topOf(lesson.html), named = lettersOf(textOf(top));
  const absent = opened.filter(({ id, name }) => !named.includes(lettersOf(name)) && !top.includes(`#${id}`));
  if (absent.length) add(`the first screen does not name ${listed(absent.map(({ name }) => name))}, which this lesson opens — add each to the visual at the top, or link its box there to the concept`, false);
  const unknown = topClaimsWithNoGroup(lesson.html).filter((id) => !rows.has(id));
  if (unknown.length) add(`${listed(unknown)} opens in this lesson with no group and no row in the glossary — add data-group and <tr id> for each one that is a concept, and leave a claim that is not a concept as it is`, false);
  for (const { id, name } of opened) {
    const row = rows.get(id), home = homes.find((one) => one.id === id);
    if (!row) { add(`"${id}" has no row in the glossary — add <tr id="${id}">, or take data-group away when it is not a concept`); continue; }
    if (!sameName(row.name, name)) add(`"${id}" is "${name}" here and "${row.name}" in the glossary — use one name on all pages`);
    if (home && !lessonOf(home, lessons)) add(`this lesson opens "${id}", and its box on the map still links to the glossary — link the box to ../${lesson.file}#${id}`);
    if (!home && !lessons.some(({ file }) => row.inner.includes(`${basename(file)}#${id}`))) problems.push(noWayToLesson(id, `../${lesson.file}#${id}`));
  }
  return problems;
}
function exampleProblems({ lessons }) {
  return lessons.map(({ file, html }, at) => ({ file, names: unexplainedIn(html, lessons.slice(0, at).map((one) => one.html).join('\n')) })).filter(({ names }) => names.length).map(({ file, names }) => ({ file, text: `the code shows ${listed(names)}, which no text of the page explains — name each one in a doc-pin and say what it does, or take it out of the example`, isError: false }));
}
function drawingProblems(pages) {
  const nameless = pages.map(({ file, html }) => ({ file, count: namelessArrowsIn(html) })).filter(({ count }) => count).map(({ file, count }) => ({ file, text: `${count} arrow(s) of your drawings have no name — add data-comment with both ends and the verb, such as "Compose creates a container": the reader can comment on it, and this check lists it for the comparison with the source`, isError: false }));
  const twice = Object.entries({ hatch: 'the hatch', dash: 'the dashed line', bold: 'the bold line' }).flatMap(([sign, name]) => {
    const meanings = new Map(pages.flatMap(({ file, html }) => meaningsIn(html, sign).map((meaning) => [meaning.trim(), file])));
    return meanings.size > 1 ? [{ file: [...meanings.values()].at(-1), text: `${name} has ${meanings.size} meanings in this course: ${listed([...meanings.keys()])} — keep one, and use another sign for the rest`, isError: false }] : [];
  });
  return [...nameless, ...twice];
}
function nestingProblems(pages) {
  const first = new Map(), problems = [];
  for (const { file, html } of pages) for (const [inner, outer] of nestingsIn(html)) {
    const other = first.get(`${outer} in ${inner}`);
    if (other) problems.push({ file, text: `"${inner}" stands inside "${outer}" here, and ${other} draws "${outer}" inside "${inner}" — keep one of the two, and say the other relation in words or on a line`, isError: true });
    first.set(`${inner} in ${outer}`, file);
  }
  return problems;
}
const linesOfClaims = (claims) => claims.map((claim) => `\n      · ${claim}`).join('');
function claimProblems(workspace, pages) {
  const why = whyOpen(workspace);
  return openClaims(workspace, pages).map(({ file, claims }) => ({ file, text: `${why && `${why}: `}${claims.length} statement(s) not compared with the source as it is now — open the cited section for each one and find the sentence that says it, else correct the statement. Then run the check again with --compared:${linesOfClaims(claims)}`, isError: true }));
}
function selfCheckProblems(mission, files) {
  if (!/^## Self-check\s+\{?yes\b/im.test(mission)) return [];
  const pageOf = (file) => file.replace(/\.html$/, '-check.html');
  return files.filter((file) => LESSON.test(file) && !files.includes(pageOf(file))).map((file) => ({ file, text: `MISSION.md says yes to self-check, and this lesson has no page — write ${pageOf(file)}`, isError: false }));
}
function boxProblems({ homes, rows, lessons }) {
  return homes.flatMap((home) => {
    const { id, names } = home, row = rows.get(id), lesson = lessonOf(home, lessons);
    if (!row) return [{ file: MAP, text: `the box "${names[0]}" has no row in the glossary — add <tr id="${id}">, or give the box the id of its row`, isError: true }];
    const problems = [];
    if (!names.some((name) => sameName(name, row.name))) problems.push({ file: MAP, text: `"${id}" is "${names[0]}" on the map and "${row.name}" in the glossary — use one name on all pages`, isError: true });
    if (lesson && !row.inner.includes(basename(lesson.file))) problems.push(noWayToLesson(id, `../${lesson.file}`));
    return problems;
  });
}
function notCoveredProblems({ homes, rows, lessons }) {
  if (!lessons.length) return [];
  const newest = lessons.at(-1), older = lessons.slice(0, -1);
  const problems = older.filter(({ html }) => conceptsNotCoveredIn(html)).map(({ file }) => ({ file, text: `the table data-not-covered stands in an older lesson — the course has one: move it and the choice under it to ${newest.file}, and put a link to the next lesson in their place`, isError: true }));
  older.forEach(({ file, html }, at) => { if (!html.includes(basename(lessons[at + 1].file))) problems.push({ file, text: `no link to the next lesson — add one to ${lessons[at + 1].file} at the end`, isError: true }); });
  const add = (text) => problems.push({ file: newest.file, text, isError: true });
  const known = new Set([...rows].filter(([, { isKnown }]) => isKnown).map(([id]) => id));
  const closed = homes.filter((home) => !known.has(home.id) && !lessonOf(home, lessons)), table = conceptsNotCoveredIn(newest.html);
  if (!table) return closed.length ? [...problems, { file: newest.file, text: `no <table data-not-covered> — add it: the newest lesson lists each concept of the maps that no lesson has opened and the user does not know yet: ${listed(closed.map(({ id }) => id))}`, isError: true }] : problems;
  checkTopicChoices(newest.html, table, add);
  const ids = new Set(table.flat());
  const omitted = closed.filter(({ id }) => !ids.has(id)), stale = homes.filter((home) => ids.has(home.id) && lessonOf(home, lessons));
  if (omitted.length) add(`the table data-not-covered omits ${listed(omitted.map(({ id }) => id))} — link each one in the first column. When a lesson opened it, link its box on the map to that lesson instead`);
  for (const home of stale) add(`the table data-not-covered lists "${home.id}", which ${lessonOf(home, lessons).file} opened — take it out`);
  for (const id of known) if (ids.has(id)) add(`the table data-not-covered lists "${id}", which the user already knows (data-known in the glossary) — take it out`);
  return problems;
}

const linesOf = ({ stdout, stderr }) => [...stdout.split('\n').filter((line) => /^ {2}[⚠✗]/.test(line)), ...stderr.trim().split('\n').filter(Boolean).map((line) => `  ✗ ${line}`)];
function reportsOf(files, check) {
  const pages = files.map((file) => ({ title: file, lines: linesOf(check(file)) }));
  const shared = [...new Set(pages.flatMap(({ lines }) => lines.filter((line) => ABOUT_ALL_PAGES.test(line))))];
  return [{ title: 'the files that all pages share', lines: shared }, ...pages.map(({ title, lines }) => ({ title, lines: lines.filter((line) => !ABOUT_ALL_PAGES.test(line)) }))];
}

export function courseProblems({ map, glossary, lessons, flowOf }) {
  const course = { homes: homesOnMaps(map, flowOf), rows: rowsOf(glossary), lessons };
  return [...boxProblems(course), ...lessons.flatMap((lesson) => lessonProblems(lesson, course)), ...notCoveredProblems(course), ...exampleProblems(course)];
}

export function checkCourse(workspace, { page, flags, quiet, compared, flowOf }) {
  const read = (file) => (existsSync(join(workspace, file)) ? readFileSync(join(workspace, file), 'utf8') : '');
  const files = ['reference', 'lessons'].filter((folder) => existsSync(join(workspace, folder))).flatMap((folder) => readdirSync(join(workspace, folder)).filter((name) => PAGE.test(name)).sort().map((name) => `${folder}/${name}`));
  if (!files.length) { console.error(`error: no page in ${join(workspace, 'reference')} or ${join(workspace, 'lessons')} — name the folder that holds them`); return 2; }
  const all = files.map((file) => ({ file, html: read(file) }));
  const recorded = compared ? openClaims(workspace, all) : [];
  if (compared) recordClaims(workspace, all);
  const problems = [...courseProblems({ map: read(MAP), glossary: read(GLOSSARY), lessons: all.filter(({ file }) => LESSON.test(file)), flowOf }), ...drawingProblems(all), ...nestingProblems(all), ...claimProblems(workspace, all), ...selfCheckProblems(read('MISSION.md'), files)];
  const reports = [
    ...reportsOf(files, (file) => spawnSync(process.execPath, [page, join(workspace, file), ...flags], { encoding: 'utf8' })),
    { title: 'the pages against each other', lines: problems.map(({ file, text, isError }) => `  ${isError ? '✗' : '⚠'} ${file}: ${text}`) },
  ].filter(({ lines }) => lines.length);
  if (recorded.length && !quiet) console.log(`\nrecorded for the first time as compared with the source — compare each one that you have not compared yet:${recorded.map(({ file, claims }) => `\n  ${file}${linesOfClaims(claims)}`).join('')}`);
  if (!quiet) for (const { title, lines } of reports) console.log(['', title, ...lines].join('\n'));
  const count = (sign) => reports.flatMap(({ lines }) => lines).filter((line) => line.startsWith(`  ${sign}`)).length;
  const errors = count('✗'), warnings = count('⚠');
  console.log(errors ? `\n✗ ${errors} error(s), ${warnings} warning(s) — fix and re-run.` : `✓ course check clean: ${files.length} pages${warnings ? `, ${warnings} warning(s)` : ''}`);
  return errors ? 1 : 0;
}
