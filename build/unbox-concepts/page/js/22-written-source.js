const written = { body: null, code: '', sign: '', copyOf: new WeakMap(), sourceOf: new WeakMap() };
const SNIPPET_AT_LEAST = 30, SNIPPET_AT_MOST = 240;
const onOneLine = (text) => text.trim().replace(/\s+/g, ' ');
const codeOf = (copy) => onOneLine(copy.outerHTML.replace(/="data:[^"]*"/g, '="data:…"')).replace(/><\/(?:path|polyline|polygon|line|rect|circle|ellipse|use|image)>/g, '/>');
function rememberSource() {
  written.body = document.implementation.createHTMLDocument('').importNode(document.body, true);
  written.code = codeOf(written.body);
  const copies = $$('*', written.body);
  $$('*', document.body).forEach((el, i) => written.copyOf.set(el, copies[i]));
  written.sign = signOfWritten($('main') ? $$('main, body > header') : [document.body]);
}
const STANDS_APART = 'text, tspan[x], tspan[dy], p, li, tr, td, th, dt, dd, h1, h2, h3, h4, div, figcaption, summary, br';
const attributeAsWritten = (el, name) => (written.copyOf.get(el) || el).getAttribute(name);
function textAsWritten(el) {
  const from = written.copyOf.get(el) || el, walk = document.createTreeWalker(from, NodeFilter.SHOW_TEXT); let out = '', before = null, n;
  while ((n = walk.nextNode())) { const block = n.parentElement.closest(STANDS_APART); if (block !== before) out += ' '; before = block; out += n.data; }
  return onOneLine(out);
}
const copiesIn = (el) => (written.copyOf.has(el) ? [written.copyOf.get(el)] : [...el.children].flatMap(copiesIn));
const signOfWritten = (elements) => { const copies = elements.flatMap(copiesIn); return copies.length ? sigOf(copies.map((copy) => onOneLine(copy.outerHTML)).join('\n')) : undefined; };
const REWRITTEN_BY_THE_BROWSER = /=""|="data:|&/;
const timesIn = (text, part) => text.split(part).length - 1;
function snippetOf(copy) {
  if (copy.id) return `id="${copy.id}"`;
  const code = codeOf(copy), rewritten = code.search(REWRITTEN_BY_THE_BROWSER), asWritten = rewritten < 0 ? code.length : rewritten, longest = Math.min(asWritten, copy.matches('table') ? code.indexOf('>') + 1 : SNIPPET_AT_MOST);
  const insideAValue = (at) => timesIn(code.slice(0, at), '"') % 2;
  const wordEnd = (at) => { let space = code.indexOf(' ', at); while (space > 0 && insideAValue(space)) space = code.indexOf(' ', space + 1); return space < 0 ? code.length : space; };
  const shortest = Math.min(wordEnd(SNIPPET_AT_LEAST), longest), repeats = (end) => timesIn(written.code, code.slice(0, end)) > 1;
  let end = shortest; while (end < longest && repeats(end)) end = Math.min(wordEnd(end + 1), longest);
  return code.slice(0, repeats(end) ? shortest : end).trimEnd();
}
function writtenAround(el) { let host = el; while (host && !written.copyOf.has(host)) host = host.parentElement || host.getRootNode().host; return host; }
const idAround = (el) => written.copyOf.get(writtenAround(el))?.closest('[id]')?.id || '';
function sourceOf(el) {
  const host = writtenAround(el.matches('.table-wrap') ? el.querySelector('table') : el);
  if (!host) return null;
  if (!written.sourceOf.has(host)) written.sourceOf.set(host, findSource(host));
  return written.sourceOf.get(host);
}
function findSource(host) {
  const copy = written.copyOf.get(host), block = !copy.id && idAround(host), start = { code: snippetOf(copy), ...(block && { block }) };
  if (timesIn(written.code, start.code) < 2) return start;
  const twins = $$('*', written.body).filter((one) => codeOf(one).startsWith(start.code));
  return twins.length < 2 ? start : { ...start, nth: twins.indexOf(copy) + 1, of: twins.length };
}
