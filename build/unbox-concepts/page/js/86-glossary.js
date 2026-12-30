/* ubc: the glossary page. The heading of a group says that its colour is the colour on the map. Each cell gets the title of its column, and each cell of a column that only this group has gets the mark of that column. When the columns do not fit, each row is a card, and the window over the page shows the same card. */
const GLOSSARY = /\/glossary(?:\.packed)?\.html$/, COLUMN_NEEDS_PX = 180;
function titleCells(table) {
  const heads = $$('thead th', table);
  heads.forEach((head) => head.setAttribute('scope', 'col'));
  for (const row of $$('tbody tr', table)) {
    [...row.cells].forEach((cell, at) => {
      const head = heads[at];
      if (!head) return;
      if (at) cell.dataset.label = head.textContent.trim();
      cell.toggleAttribute('data-own', head.hasAttribute('data-own'));
    });
  }
  return heads.length;
}
function glossaryOn() {
  if (!GLOSSARY.test(location.pathname)) return;
  const page = document.documentElement, main = $('main');
  let heading = null, columns = 0;
  for (const node of $$('h2, .table-wrap > table', main)) {
    if (node.matches('h2')) {
      heading = node;
      if (node.dataset.group) node.append(h('span', { class: 'gl-key' }, T.toneOnMap));
      continue;
    }
    columns = Math.max(columns, titleCells(node));
    if (heading?.dataset.group) node.parentElement.dataset.group = heading.dataset.group;
  }
  page.classList.add('nw-glossary');
  const lay = () => page.classList.toggle('nw-cards', PEEK || main.clientWidth < columns * COLUMN_NEEDS_PX);
  lay();
  if (!PEEK) new ResizeObserver(lay).observe(main);
}
