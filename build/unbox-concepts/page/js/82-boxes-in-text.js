/* the boxes that stand inside a line of text: a link to another site and a piece of code. A box goes to the next line whole. The first link to a site in a paragraph, an item or a cell writes the name of the site. A comma, a full stop or a bracket stays on the line of its box. */
const BOX = 'a.nw-ext, :not(pre) > code', LOOSE = 'a, b, strong, em, i, mark';
const CLOSES = /^[.,;:!?…)\]}»”’"%]+/, OPENS = /[([{«“„‘"]+$/;
function outsideLinks() {
  const named = new Map();
  $$('a[href]').filter((a) => !a.closest('svg, .nw-toc, .nw-made, .eg-head') && otherSite(a)).forEach((a) => {
    const host = a.hostname.replace(/^www\./, ''), text = a.closest('p, li, td, dd') || a.parentElement;
    const hosts = named.get(text) || named.set(text, new Set()).get(text);
    a.classList.add('nw-ext');
    if (!hosts.has(host) && !a.textContent.includes(host)) a.dataset.host = host;
    hosts.add(host);
    a.target = '_blank';
    a.relList.add('noopener');
    a.title ||= `${T.outside}: ${host}`;
  });
}
function holdPunctuation() {
  $$('main :is(' + BOX + ')').filter((box) => !box.closest('svg, pre, .nw-held') && !box.parentElement.closest('a.nw-ext')).forEach((box) => {
    let node = box;
    while (node.parentElement.matches(LOOSE) && node.parentElement.childNodes.length === 1) node = node.parentElement;
    const { previousSibling: before, nextSibling: after } = node;
    const opens = before?.nodeType === Node.TEXT_NODE && before.data.match(OPENS)?.[0];
    const closes = after?.nodeType === Node.TEXT_NODE && after.data.match(CLOSES)?.[0];
    if (!opens && !closes) return;
    const held = h('span', { class: 'nw-held' });
    node.replaceWith(held);
    if (opens) { before.data = before.data.slice(0, -opens.length); held.append(opens); }
    held.append(node);
    if (closes) { after.data = after.data.slice(closes.length); held.append(closes); }
  });
}
