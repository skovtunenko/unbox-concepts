// glossary.mjs: the format rules of a glossary page (reference/glossary.html). page.mjs runs them; MAP-FORMAT.md states the format.
//   glossaryProblems(html) returns [{ index, text }]: the place in html and what to correct. Each one is an error.
import { RUNS_TOGETHER } from './claims.mjs';

const MOST_OWN_COLUMNS = 2;
const HEAD = '<thead><tr><th>Name</th><th>What it is</th><th>What it is physically</th></tr></thead>';

const NAMED_MARKS = { nbsp: ' ', ensp: ' ', emsp: ' ', thinsp: ' ', shy: '', mdash: '—', ndash: '–', minus: '−', hyphen: '‐', dash: '‐', horbar: '―', middot: '·', bull: '•', hellip: '…', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const characterOf = (reference, decimal, hex, name) => {
  if (name) return NAMED_MARKS[name.toLowerCase()] ?? reference;
  const code = decimal ? parseInt(decimal, 10) : parseInt(hex, 16);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : reference;
};
const decoded = (text) => text.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z][a-z0-9]*));/gi, characterOf);
const textOf = (html) => decoded(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const saysNothing = (text) => !/[\p{L}\p{N}]/u.test(text);
const wordsIn = (text) => text.split(' ').filter((word) => !saysNothing(word)).length;
const partsOf = (html, tag) => [...html.matchAll(new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}>`, 'gi'))].map((m) => ({ index: m.index, innerAt: m.index + m[0].length - m[2].length - tag.length - 3, attrs: m[1], inner: m[2], text: textOf(m[2]) }));

function headingProblems(html) {
  const problems = [];
  for (const heading of partsOf(html, 'h2')) {
    if (/\sdata-group=/.test(heading.attrs) && heading.text) problems.push({ index: heading.index, text: `<h2 data-group> "${heading.text}" has a text of its own — leave the heading empty: the page writes the name of the group from assets/course.js` });
  }
  return problems;
}

function columnProblems(heads) {
  const titles = heads.map((head) => head.text).join(' · ');
  const own = heads.map((head) => /\sdata-own\b/.test(head.attrs));
  const common = own.indexOf(true) < 0 ? heads.length : own.indexOf(true);
  const problems = [];
  if (heads.some((head) => saysNothing(head.text))) problems.push('a column with no header — write the name of the column in its <th>');
  if (common < 2 || common > 3 || own.slice(common).includes(false)) problems.push(`the columns "${titles}" — the first columns are the name, what it is and what it is physically, in that order. Leave the last one out when no concept of the group has a physical form. After them, mark each column that only this group has with <th data-own>`);
  else if (common === 3 && wordsIn(heads[2].text) < 2 && !RUNS_TOGETHER.test(heads[2].text)) problems.push(`the header "${heads[2].text}" is one word — write a phrase of two words or more that the reader understands alone, such as "What it is physically"`);
  if (own.filter(Boolean).length > MOST_OWN_COLUMNS) problems.push(`${own.filter(Boolean).length} columns with data-own — a group adds ${MOST_OWN_COLUMNS} columns at most. Put a fact that one concept has into its row, under the definition: <dl class="kv"><dt>label</dt><dd>fact</dd></dl>`);
  return problems;
}

function rowProblems(row, heads) {
  const cells = [...partsOf(row.inner, 'td'), ...partsOf(row.inner, 'th')].sort((a, b) => a.index - b.index);
  const name = `the row "${partsOf(cells[0]?.inner || '', 'b')[0]?.text || cells[0]?.text || ''}"`;
  const problems = [];
  if (!/\sid=["']?[^"'\s>]/.test(row.attrs)) problems.push(`${name} has no id — give each row the id of its concept: a lesson and the map link to it`);
  if (cells.length !== heads.length) problems.push(`${name} has ${cells.length} cells and its table has ${heads.length} columns — write one cell for each column`);
  cells.forEach((cell, at) => {
    if (saysNothing(cell.text)) problems.push(`${name} has an empty cell under "${heads[at]?.text || ''}" — write a dash and the reason, or leave the column out when no concept of the group has this fact`);
  });
  return problems;
}

export function glossaryProblems(html) {
  const problems = headingProblems(html);
  let endOfLastTable = 0;
  for (const table of partsOf(html, 'table')) {
    const add = (text, index = table.index) => problems.push({ index, text });
    if (!/<h2\b[^>]*\sdata-group=/i.test(html.slice(endOfLastTable, table.index))) add('a table with no group above it — write <h2 data-group="…"></h2> with the id of the group directly above its table');
    endOfLastTable = table.innerAt + table.inner.length;
    const head = partsOf(table.inner, 'thead')[0];
    const heads = head ? partsOf(head.inner, 'th') : [];
    if (!heads.length) { add(`a table with no header row — start it with ${HEAD}, in the language of the page`); continue; }
    columnProblems(heads).forEach((text) => add(text));
    const bodyAt = head.innerAt + head.inner.length;
    for (const row of partsOf(table.inner.slice(bodyAt), 'tr')) rowProblems(row, heads).forEach((text) => add(text, table.innerAt + bodyAt + row.index));
  }
  return problems.sort((a, b) => a.index - b.index);
}
