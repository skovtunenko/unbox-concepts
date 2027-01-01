// claims.mjs: what an agent compares with the source before a page is shown. course.mjs runs it.
//   claimsOf(html) returns the statements of a page: each relation of its drawings, the right answer of each question, each whole sentence that stands open before the first tap, and each sentence with a number or an absolute word, such as only, each, must or without: in English, Russian and Ukrainian. In another language it finds the open sentences and the numbers.
//   namelessArrowsIn(html) counts the arrows of the SVG drawings that data-comment does not name. An arrow is a line with class="link" or with a marker at one end, its own or the one of its group.
//   meaningsIn(html, sign) returns the meanings that the drawings of a page give to a hatch, a dash or a bold line.
//   nestingsIn(html) returns [inner, outer] for each box that stands in a named frame of a drawing. It leaves out what a transform moves.
//   elementAt(html, start) returns the element that starts there, with all that it holds.
//   unexplainedIn(html, earlier) returns the options in the code of a page that neither its text nor the text of the earlier lessons explains.
//   RUNS_TOGETHER finds a letter of a script that puts no space between words, such as Japanese or Thai.
//   openClaims(workspace, pages) returns [{ file, claims }]: the claims that ./assets/compared.json does not hold, or all of them when a Primary line of RESOURCES.md changed after the comparison. pages is [{ file, html }].
//   whyOpen(workspace) says why all claims are open again: a Primary line has another path, URL or number, such as a version, or compared.json is damaged. Else it returns "".
//   recordClaims(workspace, pages) writes the claims of all pages there, as fingerprints: a changed sentence is open again.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const RECORD = 'assets/compared.json';
const WORDS = [
  'one|two|three|four|five|only|each|every|all|any|no|none|never|always|must|needs?|cannot|without|usually|same|nothing',
  'только|лишь|од(?:ин|на|но|ного|ной|ному|ним|них)|дв[ае]|три|кажд\\p{L}+|вс[её]|всех|всем|люб\\p{L}+|никогда|всегда|никак\\p{L}+|нельзя|долж\\p{L}+|нуж\\p{L}+|обязательн\\p{L}+|без|обычно|нет',
  'тільки|лише|кожн\\p{L}+|[ув]сі|усіх|будь-як\\p{L}+|ніколи|завжди|жодн\\p{L}+|не можна|мус\\p{L}+|потрібн\\p{L}+|обов\'язков\\p{L}+|зазвичай|немає',
].join('|');
const NO_SPACES = '[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Thai}\\p{Script=Lao}\\p{Script=Khmer}\\p{Script=Myanmar}]';
const RISKY = new RegExp(`(?<=${NO_SPACES})\\p{Nd}|(?<![\\p{L}\\p{N}#._-])(?:\\p{Nd}|(?:${WORDS})(?!\\p{L}))`, 'iu');
export const RUNS_TOGETHER = new RegExp(NO_SPACES, 'u');
const CODE = /<(doc-code|doc-mock)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi;
const DRAWING = /<doc-(?:flow|seq|machine)\b[^>]*>\s*<script\b[^>]*text\/plain[^>]*>([\s\S]*?)<\/script\s*>/gi;
const EDGE_OF_TEXT = /<\/?(?:p|li|t[dhr]|h\d|div|text|figcaption|summary|d[dt]|option|label|figure|doc-[\w-]+|br)\b[^>]*>/gi;
const PILL = /<span\b(?=[^>]*\sclass="[^"]*\bpill\b)[^>]*\sdata-group="([^"]+)"[^>]*>\s*<\/span>/gi;
const SPECIAL = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&amp;': '&', '&nbsp;': ' ' };

const textOf = (html) => html.replace(/<[^>]*>/g, '').replace(/&(?:lt|gt|quot|amp|nbsp);/g, (name) => SPECIAL[name]);
const pinsOf = (html) => [...html.matchAll(/<doc-pin\b([^>]*)>([\s\S]*?)<\/doc-pin>/gi)].map(([, tag, note]) => `${/\stitle="([^"]*)"/i.exec(tag)?.[1] ?? ''}: ${note}\n`).join('');
const RELATION = /^\s*(\S+)\s+(?:(-->|\.\.>)|->|=>|==>|--(?=\s)|-(\S+)->)\s*(\S+?)(?:\s*:\s*(.+))?$/;
const LINE = /(<g\b[^>]*>)?\s*(<(?:path|line|polyline)\b[^>]*>)/gi;
const LINK = /\sclass=["'](?:[^"']*\s)?link[\s"']/i;
const MARKER = /\s(?:marker-(?:start|end)=|style=["'][^"']*\bmarker-(?:start|end):)/i;
const nameIn = (tag) => /\sdata-comment="([^"]*)"/i.exec(tag ?? '')?.[1];
const namesIn = (drawing) => new Map([
  ...[...drawing.matchAll(/^\s*([\w-]+)\s+= ([^/[\n]+)/gm)].map(([, id, label]) => [id, label.trim()]),
  ...[...drawing.matchAll(/([\w-]+) "([^"]+)"/g)].map(([, id, label]) => [id, label]),
]);
function relationsOf(drawing) {
  const names = namesIn(drawing), nameOf = (id) => names.get(id) ?? id;
  return drawing.split('\n').map((line) => RELATION.exec(line)).filter(Boolean).map(([, from, notAlways, event, to, label]) => `${nameOf(from)} ${notAlways ? '⇢' : '→'} ${nameOf(to)}: ${label ?? event ?? ''}`.trim());
}
const answersOf = (html) => [...html.matchAll(/<doc-ask\b[^>]*\stest\b[^>]*>([\s\S]*?)<\/doc-ask\s*>/gi)].flatMap(([, ask]) => {
  const places = [...ask.matchAll(/<li\b[^>]*\sdata-pos="(\d+)"[^>]*>([\s\S]*?)<\/li>/gi)].sort(([, one], [, other]) => one - other).map(([, , step]) => step);
  const pairs = [...ask.matchAll(/<li\b[^>]*\sdata-ok="([^"]*)"[^>]*>([\s\S]*?)<\/li>/gi)].map(([, right, name]) => `${name} = ${right}`);
  const options = [...ask.matchAll(/<input\b[^>]*\sdata-ok\b[^>]*>([\s\S]*?)<\/label>/gi)].map(([, option]) => option);
  const right = [...places, ...pairs, ...options].map((one) => one.trim());
  return right.length ? [textOf(`${/<p\b[^>]*>([\s\S]*?)<\/p>/i.exec(ask)?.[1] ?? ''} ✓ ${right.join(' · ')}`).replace(/\s+/g, ' ').trim()] : [];
});
function arrowsOf(html) {
  const marked = [...html.matchAll(/<g\b[^>]*>/gi)].filter(([group]) => MARKER.test(group)).map(({ index }) => [index, index + elementAt(html, index).length]);
  const isArrow = ({ 2: line, index }) => LINK.test(line) || MARKER.test(line) || marked.some(([start, end]) => index >= start && index < end);
  return [...html.matchAll(LINE)].filter(isArrow).map(([, frame, arrow]) => nameIn(arrow) ?? nameIn(frame));
}
const labelsOf = (drawing) => drawing.split('\n').filter((line) => !RELATION.test(line) && !/^\s*\|/.test(line)).join('\n').replace(/^\s*state\s+(\S+)(?:\s+final)?\s*#\s*/gm, '$1: ').replace(/^\s*[\w-]+ = /gm, '').replace(/\[[^\]\n]*[@#][^\]\n]*\]/g, '');
const proseOf = (html) => html
  .replace(/<!--[\s\S]*?-->|<style\b[\s\S]*?<\/style\s*>/gi, ' ')
  .replace(/<table\b[^>]*\sdata-not-covered\b[\s\S]*?<\/table>|<doc-ask\b[^>]*\sid=["']next["'][\s\S]*?<\/doc-ask>/gi, ' ')
  .replace(CODE, (block, name, inner) => `${/^<[^>]*>/.exec(block)[0]}${pinsOf(inner)}`)
  .replace(/<(doc-[\w-]+)\b[^>]*>/gi, (tag, name) => `${[...tag.matchAll(/\s(label|caption)="([^"]*)"/gi)].filter(([, kind]) => kind === 'caption' || /flow|seq/.test(name)).map((found) => found[2]).join('\n')}\n`)
  .replace(/<script\b[^>]*text\/plain[^>]*>([\s\S]*?)<\/script\s*>/gi, (script, drawing) => labelsOf(drawing))
  .replace(/<script\b[\s\S]*?<\/script\s*>|<template\b[\s\S]*?<\/template\s*>/gi, ' ')
  .replace(/<a\b[^>]*\shref=["']https?:[^>]*>([\s\S]*?)<\/a>/gi, (link, name) => name.replace(/\d/g, ''))
  .replace(PILL, '$1')
  .replace(EDGE_OF_TEXT, '\n');

const CLASS_OF = { hatch: 'hatch', dash: 'dash', bold: 'main' };
export const meaningsIn = (html, sign) => [...html.matchAll(new RegExp(`<doc-flow\\b[^>]*\\s${sign}="([^"]+)"|<(?=[^>]*\\sclass="[^"]*\\b${CLASS_OF[sign]}\\b)[^>]*\\sdata-sign="([^"]+)"`, 'gi'))].map(([, block, own]) => block ?? own);
const nameOfBox = (text) => textOf(text).split(/[:,]/)[0].replace(/\s+/g, ' ').trim().toLowerCase();
export function elementAt(html, start) {
  const rest = html.slice(start), name = /^<([\w-]+)/.exec(rest)[1];
  let depth = 0;
  for (const { 0: tag, 1: end, 2: isEmpty, index } of rest.matchAll(new RegExp(`<(/?)${name}\\b[^>]*?(/?)>`, 'gi'))) {
    depth += end ? -1 : isEmpty ? 0 : 1;
    if (depth <= 0) return rest.slice(0, index + tag.length);
  }
  return rest;
}
function withoutMoved(svg) {
  let still = '', rest = svg;
  for (let start; (start = rest.search(/<(?!svg\b)\w+\b[^>]*\stransform=/i)) >= 0;) {
    still += rest.slice(0, start);
    rest = rest.slice(start + elementAt(rest, start).length);
  }
  return still + rest;
}
function boxesOf(svg) {
  return [...withoutMoved(svg).matchAll(/<(?:a|g)\b([^>]*)>\s*<rect\b([^>]*)>[\s\S]*?<text class="name"[^>]*>([\s\S]*?)<\/text>/g)].map(([, tag, rect, name]) => {
    const [x, y, width, height] = ['x', 'y', 'width', 'height'].map((side) => Number(new RegExp(`\\s${side}="([^"]+)"`).exec(rect)?.[1] ?? 0));
    return { isFrame: /\sclass="[^"]*\bframe\b/.test(tag), name: nameOfBox(name), x, y, right: x + width, bottom: y + height };
  });
}
const holds = (outer, inner) => outer !== inner && outer.x <= inner.x && outer.y <= inner.y && outer.right >= inner.right && outer.bottom >= inner.bottom;
function nestingsOfFlow(drawing) {
  const names = namesIn(drawing);
  return [...drawing.matchAll(/^\s*group "([^"]+)"[^:]*: (.+)$/gm)].flatMap(([, frame, ids]) => ids.trim().split(/\s+/).map((id) => [nameOfBox(names.get(id) ?? id), nameOfBox(frame)]));
}
export function nestingsIn(html) {
  const drawn = [...html.matchAll(/<svg\b[\s\S]*?<\/svg>/gi)].flatMap(([svg]) => {
    const boxes = boxesOf(svg);
    return boxes.filter(({ isFrame }) => isFrame).flatMap((frame) => boxes.filter((box) => holds(frame, box)).map((box) => [box.name, frame.name]));
  });
  return [...drawn, ...[...html.matchAll(DRAWING)].flatMap(([, drawing]) => nestingsOfFlow(textOf(drawing)))];
}
export const namelessArrowsIn = (html) => arrowsOf(html).filter((name) => !name).length;

const CLOSED = /<(details|table|doc-ask)\b[\s\S]*?<\/\1\s*>/gi;
const openTextOf = (html) => [html.split(/<doc-plan\b/i)[0].replace(CLOSED, ' '), ...[...html.matchAll(/<doc-claim\b[^>]*>\s*<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map(([, first]) => first)].join('\n');
const sentencesOf = (html) => textOf(proseOf(html)).split(/\n|(?<=\p{Sentence_Terminal})\s+|(?<=[。！？])/u).map((one) => one.replace(/\s+/g, ' ').trim()).filter((one) => one.split(' ').length > 3 || RUNS_TOGETHER.test(one));
const STATEMENT = /(?![?？؟])\p{Sentence_Terminal}$/u;

export function claimsOf(html) {
  const relations = [...[...html.matchAll(DRAWING)].flatMap(([, drawing]) => relationsOf(textOf(drawing))), ...arrowsOf(html).filter(Boolean).map(textOf), ...answersOf(html)];
  return [...new Set([...relations, ...sentencesOf(openTextOf(html)).filter((one) => STATEMENT.test(one)), ...sentencesOf(html).filter((one) => RISKY.test(one))])];
}

export function unexplainedIn(html, earlier = '') {
  const prose = textOf(proseOf(`${earlier}\n${html}`));
  const isWritten = (name) => new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(prose);
  const isSaid = (name) => isWritten(name) || (!name.startsWith('--') && [...name.slice(1)].every((letter) => isWritten(`-${letter}`)));
  const code = [...html.matchAll(CODE)].map(([, , inner]) => textOf(inner.replace(/<doc-pin\b[\s\S]*?<\/doc-pin>/gi, ' '))).join('\n');
  const names = [...code.matchAll(/(?<![\w-])(?:--[a-z][\w-]+|-[a-z]{1,3}(?![\w-]))/gi)].map(([name]) => name);
  return [...new Set(names)].filter((name) => !isSaid(name));
}

const fingerprint = (claim) => createHash('sha256').update(claim).digest('hex').slice(0, 12);

function savedIn(workspace) {
  if (!existsSync(join(workspace, RECORD))) return [];
  try {
    const saved = JSON.parse(readFileSync(join(workspace, RECORD), 'utf8'));
    return Array.isArray(saved) && saved.every((one) => typeof one === 'string') ? saved : null;
  } catch {
    return null;
  }
}
function primaryLines(workspace) {
  const list = join(workspace, 'RESOURCES.md');
  return (existsSync(list) && readFileSync(list, 'utf8').match(/^.*\*\*Primary\*\*.*$/gm)) || [];
}
function addressOf(line) {
  const [address] = line.replace(/\[[^\]]*\]\(/g, ' ').split(/\.(?:\s|$)/);
  const parts = [...address.matchAll(/`[^`]+`|[^\s(),`]*\/[^\s(),`]*/g), ...line.matchAll(/[^\s(),;`[\]]*\d[^\s(),;`[\]]*/g)].map(([part]) => part.replace(/^`|[`.:]+$/g, ''));
  return [...new Set(parts)].sort().join(' ') || line;
}
const sourceOf = (text) => `source:${fingerprint(text)}`;

export function whyOpen(workspace) {
  const saved = savedIn(workspace);
  if (!saved) return `${RECORD} is empty or damaged: --compared writes it again`;
  const before = saved.filter((one) => one.startsWith('source:')), lines = primaryLines(workspace), now = lines.map((line) => sourceOf(addressOf(line)));
  if (!before.length || before.join() === sourceOf(lines.join('\n'))) return '';
  const changed = lines.filter((line, at) => !before.includes(now[at])).map((line) => line.replace(/^\s*[-*] /, ''));
  if (!changed.length && before.every((one) => now.includes(one))) return '';
  return `a Primary line of RESOURCES.md changed (${changed.join(' · ') || 'one is gone'})`;
}

export function openClaims(workspace, pages) {
  const compared = new Set(whyOpen(workspace) ? [] : savedIn(workspace));
  return pages.map(({ file, html }) => ({ file, claims: claimsOf(html).filter((claim) => !compared.has(fingerprint(claim))) })).filter(({ claims }) => claims.length);
}

export function recordClaims(workspace, pages) {
  const all = new Set(pages.flatMap(({ html }) => claimsOf(html).map(fingerprint)));
  writeFileSync(join(workspace, RECORD), `${JSON.stringify([...all, ...primaryLines(workspace).map((line) => sourceOf(addressOf(line)))].sort(), null, 1)}\n`);
}
