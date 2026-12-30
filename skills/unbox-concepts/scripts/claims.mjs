// claims.mjs: what an agent compares with the source before a page is shown. course.mjs runs it.
//   claimsOf(html) returns the statements of a page: each relation of its drawings, and each sentence with a number or an absolute word, such as only, each, must or without: in English, Russian and Ukrainian. In another language it finds the numbers only.
//   namelessArrowsIn(html) counts the arrows of the SVG drawings that data-comment does not name.
//   hatchesIn(html) returns the meanings that the drawings of a page give to a hatch.
//   unexplainedIn(html) returns the options and the column names in the code of a page that no text of the page explains.
//   openClaims(workspace, pages) returns [{ file, claims }]: the claims that ./assets/compared.json does not hold. pages is [{ file, html }].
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
const RISKY = new RegExp(`(?<![\\p{L}\\p{N}#._-])(?:\\d|(?:${WORDS})(?!\\p{L}))`, 'iu');
const CODE = /<(doc-code|doc-mock)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi;
const DRAWING = /<doc-(?:flow|seq|machine)\b[^>]*>\s*<script\b[^>]*text\/plain[^>]*>([\s\S]*?)<\/script\s*>/gi;
const END_OF_TEXT = /<\/(?:p|li|t[dhr]|h\d|div|text|figcaption|summary|d[dt]|option|label|figure|doc-[\w-]+)>|<br\b[^>]*>/gi;
const SPECIAL = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&amp;': '&', '&nbsp;': ' ' };

const textOf = (html) => html.replace(/<[^>]*>/g, '').replace(/&(?:lt|gt|quot|amp|nbsp);/g, (name) => SPECIAL[name]);
const pinsOf = (html) => [...html.matchAll(/<doc-pin\b([^>]*)>([\s\S]*?)<\/doc-pin>/gi)].map(([, tag, note]) => `${/\stitle="([^"]*)"/i.exec(tag)?.[1] ?? ''}: ${note}\n`).join('');
const RELATION = /^\s*(\S+) (?:(?:-->|->|=>|--)|-(\S+)->) +(\S+)(?: : (.+))?$/;
const ARROW = /(<g\b[^>]*>)?\s*(<(?:path|line|polyline)\b[^>]*\sclass="link\b[^>]*>)/gi;
const nameIn = (tag) => /\sdata-comment="([^"]*)"/i.exec(tag ?? '')?.[1];
const namesIn = (drawing) => new Map([
  ...[...drawing.matchAll(/^\s*([\w-]+)\s+= ([^/[\n]+)/gm)].map(([, id, label]) => [id, label.trim()]),
  ...[...drawing.matchAll(/([\w-]+) "([^"]+)"/g)].map(([, id, label]) => [id, label]),
]);
function relationsOf(drawing) {
  const names = namesIn(drawing), nameOf = (id) => names.get(id) ?? id;
  return drawing.split('\n').map((line) => RELATION.exec(line)).filter(Boolean).map(([, from, event, to, label]) => `${nameOf(from)} → ${nameOf(to)}: ${label ?? event ?? ''}`.trim());
}
const arrowsOf = (html) => [...html.matchAll(ARROW)].map(([, frame, arrow]) => nameIn(arrow) ?? nameIn(frame));
const labelsOf = (drawing) => drawing.split('\n').filter((line) => !RELATION.test(line)).join('\n').replace(/^\s*[\w-]+ = /gm, '').replace(/\[[^\]\n]*[@#][^\]\n]*\]/g, '');
const proseOf = (html) => html
  .replace(/<!--[\s\S]*?-->|<style\b[\s\S]*?<\/style\s*>/gi, ' ')
  .replace(/<table\b[^>]*\sdata-not-covered\b[\s\S]*?<\/table>|<doc-ask\b[^>]*\sid=["']next["'][\s\S]*?<\/doc-ask>/gi, ' ')
  .replace(CODE, (block, name, inner) => pinsOf(inner))
  .replace(/<(doc-flow|doc-seq)\b[^>]*>/gi, (tag) => `${[...tag.matchAll(/\s(?:label|caption)="([^"]*)"/gi)].map((found) => found[1]).join('\n')}\n`)
  .replace(/<script\b[^>]*text\/plain[^>]*>([\s\S]*?)<\/script\s*>/gi, (script, drawing) => labelsOf(drawing))
  .replace(/<script\b[\s\S]*?<\/script\s*>|<template\b[\s\S]*?<\/template\s*>/gi, ' ')
  .replace(/<a\b[^>]*\shref=["']https?:[^>]*>([\s\S]*?)<\/a>/gi, (link, name) => name.replace(/\d/g, ''))
  .replace(END_OF_TEXT, '\n');

export const hatchesIn = (html) => [...html.matchAll(/<doc-flow\b[^>]*\shatch="([^"]+)"|<(?=[^>]*\sclass="[^"]*\bhatch\b)[^>]*\sdata-sign="([^"]+)"/gi)].map(([, flow, own]) => flow ?? own);
export const namelessArrowsIn = (html) => arrowsOf(html).filter((name) => !name).length;

export function claimsOf(html) {
  const relations = [...[...html.matchAll(DRAWING)].flatMap(([, drawing]) => relationsOf(textOf(drawing))), ...arrowsOf(html).filter(Boolean).map(textOf)];
  const sentences = textOf(proseOf(html)).split(/\n|(?<=[.!?])\s+/).map((one) => one.replace(/\s+/g, ' ').trim());
  return [...new Set([...relations, ...sentences.filter((one) => one.split(' ').length > 3 && RISKY.test(one))])];
}

export function unexplainedIn(html) {
  const plain = (text) => text.toLowerCase().replace(/[-_]/g, ' ');
  const explained = plain(textOf(proseOf(html)));
  const code = [...html.matchAll(CODE)].map(([, , inner]) => textOf(inner.replace(/<doc-pin\b[\s\S]*?<\/doc-pin>/gi, ' '))).join('\n');
  const names = [...code.matchAll(/(?<![\w-])--[a-z][\w-]+/g)].map(([name]) => name);
  return [...new Set(names)].filter((name) => !explained.includes(plain(name).trim()));
}

const fingerprint = (claim) => createHash('sha256').update(claim).digest('hex').slice(0, 12);

export function openClaims(workspace, pages) {
  const record = join(workspace, RECORD);
  const compared = new Set(existsSync(record) ? JSON.parse(readFileSync(record, 'utf8')) : []);
  return pages.map(({ file, html }) => ({ file, claims: claimsOf(html).filter((claim) => !compared.has(fingerprint(claim))) })).filter(({ claims }) => claims.length);
}

export function recordClaims(workspace, pages) {
  const all = new Set(pages.flatMap(({ html }) => claimsOf(html).map(fingerprint)));
  writeFileSync(join(workspace, RECORD), `${JSON.stringify([...all].sort(), null, 1)}\n`);
}
