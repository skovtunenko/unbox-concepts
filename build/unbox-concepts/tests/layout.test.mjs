import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { WIDE_FONT, inPage, open, setFont, visit } from './browser.mjs';
import { skip } from './chrome-starts.mjs';
import { discard, pageOf, workspace } from './workspace.mjs';

const WIDTHS = [320, 360, 390, 640, 641, 768, 860, 900, 1024, 1179, 1180, 1280, 1440, 2000];
const ROUNDING_PX = 2;
const raw = (text) => `<script type="text/plain">\n${text}\n</script>`;
const row = (n, link) => Array.from({ length: n }, (_, i) => `n${i} = A box with a long name ${i} / and a small line`).join('\n') + `\n| ${Array.from({ length: n }, (_, i) => `n${i}`).join(' | ')} |\n` + Array.from({ length: n - 1 }, (_, i) => `n${i} -> n${i + 1} : ${link}`).join('\n');

const BLOCKS = {
  flow: `<doc-flow label="A wide map" caption="A caption.">${raw(row(5, 'sends requests'))}</doc-flow>`,
  figureWithFlow: `<figure><p class="mk-label">A map in a figure</p><doc-flow>${raw(row(5, 'sends requests'))}</doc-flow></figure>`,
  sequence: `<doc-seq label="Calls">${raw('participants: a "The first long name", b "The second long name", c "The third long name", d "The fourth long name", e "The fifth long name"\na -> b : a call with a long text\nd -> e : a call with a long text')}</doc-seq>`,
  machine: `<doc-machine label="States">${raw('machine m initial one\nstate one\nstate two\nstate three\nstate four final\n| one | two | three | four |\none -a-> two : a long name of an event\ntwo -b-> three : a long name of an event\nthree -c-> four : a long name of an event')}</doc-machine>`,
  calls: `<doc-calls title="Calls" files>${raw('+ handleTheRequestThatHasALongName(request, response)  internal/server/handler.go:12  # a note that is long enough to make the block wide\n  ~ store()  internal/store/store.go:40')}</doc-calls>`,
  tree: `<doc-tree label="Files">${raw('/var/lib/docker/overlay2/\n  4c1f/diff/a-folder-with-a-very-long-name-that-does-not-end/     # layer: the base system')}</doc-tree>`,
  code: `<doc-code title="Dockerfile" lang="dockerfile">${raw('RUN go build -trimpath -ldflags "-s -w" -o /out/a-program-with-a-long-name ./cmd/a-program-with-a-long-name-too && true')}</doc-code>`,
  schema: `<doc-schema lang="json" title="Config">${raw('{ "Cmd": ["/app"], "Env": ["PORT=8080"], "WorkingDir": "/src" }')}</doc-schema>`,
  mock: `<doc-mock frame="terminal" title="images" w="640"><template>$ docker image ls --format a-long-format-that-does-not-end</template></doc-mock>`,
  drawing: '<figure><svg viewBox="0 0 1200 200" width="1200" height="200"><rect x="2" y="2" width="1196" height="196"/><text x="40" y="80">A drawing</text></svg><figcaption>A caption.</figcaption></figure>',
  table: `<table><thead><tr>${'<th>A long title</th>'.repeat(6)}</tr></thead><tbody><tr>${'<td><code>kube-controller-manager</code> and text</td>'.repeat(6)}</tr></tbody></table>`,
  facts: '<dl class="kv"><dt>physically</dt><dd>A record in the store of the cluster, with a <a href="https://kubernetes.io/docs/">Considerations for large clusters</a>.</dd></dl>',
  aside: '<doc-aside label="Footnote"><p>A short note with <code>kube-controller-manager</code> inside.</p></doc-aside>',
  rule: '<doc-note tone="rule"><strong>Rule</strong> Every project shares the resource quota.</doc-note>',
  contrast: '<doc-contrast><div>One project owns a model instance.</div><div>A project only holds permission to call a deployment.</div></doc-contrast>',
};
const CONTAINERS = {
  column: (block) => block,
  claim: (block, id) => `<doc-plan><doc-claim id="${id}-top"><p><b>Top ${id}</b> holds a block.</p>${block}<doc-claim id="${id}-kid"><p><b>Kid ${id}</b> holds a block.</p>${block}</doc-claim></doc-claim></doc-plan>`,
  note: (block) => `<doc-note tone="info"><strong>Note</strong> ${block}</doc-note>`,
  example: (block) => `<doc-example label="One case" invented>${block}</doc-example>`,
  fold: (block) => `<details open><summary>More</summary>${block}</details>`,
  card: (block) => `<div class="card">${block}</div>`,
  item: (block) => `<ul><li>${block}</li></ul>`,
  cell: (block) => `<table><tbody><tr><td>${block}</td><td>Text beside it.</td></tr></tbody></table>`,
  columns: (block) => `<div class="cols"><div>${block}</div><div>Text beside it.</div></div>`,
  section: (block) => `<section class="card"><h3>Part</h3>${block}</section>`,
};
const CARDS = 'doc-claim, .pl-body, doc-note, doc-aside, doc-contrast, doc-example, details, .card, main > ul > li, td, .cols > div, figure';

const NAMES = ['Kubernetes Glossary', 'Cluster Architecture', 'Pod Lifecycle', 'Volumes', 'Resource Management', 'Deployments', 'Jobs', 'Service', 'Considerations for large clusters', 'Namespaces'];
const link = (name, host = 'kubernetes.io') => `<a href="https://${host}/${encodeURIComponent(name)}">${name}</a>`;
const paragraph = [
  `<p id="sources">The definitions come from: ${NAMES.map((name) => link(name)).join(', ')}. The rest («${link('Secrets')}») is in (${link('Persistent Volumes')}), and ${link('Overlay driver', 'docs.docker.com')}.</p>`,
  `<div id="terminals" class="card"><doc-mock frame="terminal" w="470"><template>$ kubectl get pods --namespace kube-system --output wide</template></doc-mock></div>`,
  `<p id="second">Read ${link('Ingress')} too.</p>`,
  `<p id="code">The new cluster has ${['default', 'kube-node-lease', 'kube-public', 'kube-system', 'kube-controller-manager'].map((name) => `<b><code>${name}</code></b>`).join(', ')}; run <code>kubectl get pods --namespace kube-system --output wide --field-selector status.phase=Running</code>.</p>`,
  `<doc-code id="request" title="The answer of the server, a redirect that the browser follows" lang="http">${raw('Location: https://client.example.com/cb?code=1 // a comment')}</doc-code>`,
].join('');

const rightToLeft = `<h2 id="one">إشارة</h2><p id="sentence">يرسل المفتاح إشارة إلى المصباح.</p>${BLOCKS.flow}<doc-mock frame="desktop" title="مصباح" w="900"><template><p style="font-size:16px">يضيء <b data-ref="lamp">المصباح</b> بعد الإشارة.</p></template><doc-pin ref="lamp" title="المصباح"></doc-pin></doc-mock>`;

const toEdit = `<doc-schema lang="json" title="Настройки образа image">${raw('{ "Cmd": ["/app"], "Env": ["PORT=8080"] }')}</doc-schema><doc-draft label="Черновик a text to change">${raw('The first words of a draft.')}</doc-draft>`;
const editEach = () => { for (const block of document.querySelectorAll('doc-schema, doc-draft')) { const press = () => block.querySelector('.c-head button').click(); press(); const field = block.querySelector('textarea'); field.value = 'new'; field.dispatchEvent(new Event('input')); press(); } };
const wordsOnTwoLines = () => [...document.querySelectorAll('.c-head .c-file')].flatMap((title) => {
  const text = document.createTreeWalker(title, NodeFilter.SHOW_TEXT).nextNode(), range = document.createRange();
  return [...text.data.matchAll(/\S+/g)].filter(({ 0: word, index }) => { range.setStart(text, index); range.setEnd(text, index + word.length); return range.getClientRects().length > 1; }).map(([word]) => word);
});
const buttonsOutside = () => [...document.querySelectorAll('.c-head button')].filter((one) => one.checkVisibility() && one.getBoundingClientRect().right > one.parentElement.getBoundingClientRect().right).map((one) => one.textContent);

const pages = Object.fromEntries(Object.entries(CONTAINERS).map(([name, hold]) => [name, pageOf(name, '<h2 id="start">Start</h2>' + Object.entries(BLOCKS).map(([block, html]) => hold(html, `${name}-${block}`)).join(''))]));

function outOfPlace(cards, rounding) {
  const nameOf = (node) => node.tagName.toLowerCase() + (node.id ? `#${node.id}` : '') + [...node.classList].slice(0, 2).map((one) => `.${one}`).join('');
  const isCut = (node) => { for (let up = node.parentElement; up && up !== document.body; up = up.parentElement) if (getComputedStyle(up).overflowX !== 'visible') return true; return false; };
  const found = [];
  for (const node of document.querySelectorAll('main *')) {
    if (node.closest('svg') || !node.checkVisibility() || isCut(node)) continue;
    const box = node.getBoundingClientRect(), page = document.documentElement.clientWidth;
    if (box.width < 2) continue;
    if (box.right > page + rounding || box.left < -rounding) found.push(`${nameOf(node)} leaves the window by ${Math.round(Math.max(box.right - page, -box.left))}`);
    const card = node.parentElement.closest(cards)?.getBoundingClientRect();
    if (card && getComputedStyle(node).position !== 'absolute' && (box.right > card.right + rounding || box.left < card.left - rounding)) found.push(`${nameOf(node)} leaves ${nameOf(node.parentElement.closest(cards))} by ${Math.round(Math.max(box.right - card.right, card.left - box.left))}`);
  }
  return found;
}

function boxesInText() {
  const rect = (range) => [...range.getClientRects()].at(-1);
  const found = [];
  const boxes = [...document.querySelectorAll('main a.nw-ext, main p code')];
  for (const box of boxes) {
    if (box.getClientRects().length > 1) found.push(`"${box.textContent}" breaks over lines`);
    const walk = document.createTreeWalker(box.closest('p'), NodeFilter.SHOW_TEXT);
    walk.currentNode = box;
    let next = walk.nextNode();
    while (next && box.contains(next)) next = walk.nextNode();
    if (!next || !/^[.,;)»]/.test(next.data)) continue;
    const mark = document.createRange();
    mark.setStart(next, 0);
    mark.setEnd(next, 1);
    const at = rect(mark), its = box.getBoundingClientRect();
    if (at.top > its.bottom || at.left < its.left) found.push(`"${next.data[0]}" left the line of "${box.textContent}"`);
  }
  const rows = boxes.filter((box) => box.closest('#sources')).map((box) => box.getBoundingClientRect());
  if (rows.some((a) => rows.some((b) => b.top > a.top + 4 && b.top < a.bottom + 2))) found.push('boxes of two lines touch');
  return found;
}

describe('the layout of a page', { skip }, () => {
  let folder, page;
  const run = (code) => page.run(code);
  const at = (file, width) => visit(page, pathToFileURL(join(folder, `lessons/${file}.html`)).href, [width, 900]);

  before(async () => {
    folder = workspace('layout-');
    for (const [name, html] of Object.entries({ ...pages, 'toEdit-en': pageOf('Text', toEdit), 'toEdit-ru': pageOf('Text', toEdit, { lang: 'ru' }), text: pageOf('Text', `<h2 id="one">One</h2>${paragraph}<h2 id="two">Two</h2>`), rightToLeft: pageOf('Text', rightToLeft, { lang: 'ar' }).replace('<html ', '<html dir="rtl" ') })) writeFileSync(join(folder, `lessons/${name}.html`), html);
    page = await open('about:blank', join(folder, 'profile'), 'true');
  });
  after(async () => { await page?.close(); discard(folder); });

  for (const name of Object.keys(CONTAINERS)) test(`each block stays inside its card and the window at each width: ${name}`, async () => {
    const found = [];
    for (const width of WIDTHS) {
      await at(name, width);
      await run("document.querySelectorAll('.pl-depth button:last-child').forEach((button) => button.click())"); await page.passes(60);
      found.push(...(await run(inPage(outOfPlace, CARDS, ROUNDING_PX))).map((one) => `${width} px: ${one}`));
    }
    assert.deepEqual(found, []);
  });

  test('a wide map in the column of the page is wider than the text, and in a card it is as wide as the card', async () => {
    const width = () => run("(() => { const flow = document.querySelector('doc-flow.wide'); return [flow.offsetWidth, flow.parentElement.clientWidth]; })()");
    await at('column', 1440);
    const [free, column] = await width();
    assert.ok(free > column, `${free} and ${column}`);
    await at('card', 1440);
    const [held, card] = await width();
    assert.ok(held <= card, `${held} and ${card}`);
  });

  test('a link to another site and a piece of code go to the next line whole, with the mark that follows them, and boxes of two lines do not touch', async () => {
    const found = [];
    for (const width of WIDTHS) {
      await at('text', width);
      found.push(...(await run(inPage(boxesInText))).map((one) => `${width} px: ${one}`));
    }
    assert.deepEqual(found, []);
  });

  test('the name of a site stands once in a paragraph, and each link says its site in the tooltip', async () => {
    await at('text', 1280);
    const hosts = (id) => run(`[...document.querySelectorAll('#${id} a.nw-ext')].map((a) => a.dataset.host || '').filter(Boolean)`);
    assert.deepEqual(await hosts('sources'), ['kubernetes.io', 'docs.docker.com']);
    assert.deepEqual(await hosts('second'), ['kubernetes.io']);
    assert.deepEqual(await run("[...document.querySelectorAll('a.nw-ext')].filter((a) => !a.title.includes(a.hostname)).length"), 0);
  });

  test('on a phone the title of a code is whole, its language stays on one line, and an address is no comment', async () => {
    await at('text', 390);
    const { cut, order, lang, comment } = await run(`(() => {
      const [title, lang] = [...document.querySelectorAll('#request .c-file, #request .c-lang')], lines = (node) => { const range = document.createRange(); range.selectNodeContents(node); return range.getClientRects().length; };
      return { cut: title.scrollWidth > title.clientWidth, order: getComputedStyle(title).direction, lang: lines(lang), comment: [...document.querySelectorAll('#request .tk-c')].map((one) => one.textContent) };
    })()`);
    assert.deepEqual({ cut, order, lang, comment }, { cut: false, order: 'ltr', lang: 1, comment: ['// a comment'] });
  });

  for (const lang of ['en', 'ru']) test(`on a phone no word breaks in the title of a schema or a draft that the reader changed, also in a wide font: ${lang}`, async () => {
    await at(`toEdit-${lang}`, 390);
    await run(inPage(editEach));
    assert.equal(await run("[...document.querySelectorAll('.c-head .danger')].filter((one) => one.checkVisibility()).length"), 2);
    const broken = async () => [...await run(inPage(wordsOnTwoLines)), ...await run(inPage(buttonsOutside))];
    assert.deepEqual(await broken(), []);
    await setFont(page, WIDE_FONT);
    assert.deepEqual(await broken(), []);
  });

  test('a page in Arabic is as wide as the window, also while a block offers its remark, and a pin stands at its place in a mockup', async () => {
    for (const width of WIDTHS) {
      await at('rightToLeft', width); await page.passes(60);
      const wide = () => run('document.documentElement.scrollWidth - innerWidth');
      assert.equal(await wide(), 0, `${width} px`);
      await run("document.querySelector('#sentence').focus(); true"); await page.passes(60);
      assert.equal(await wide(), 0, `${width} px, with a block in focus`);
      const { apart, frame, port } = await run(`(() => {
        const box = (one) => one.getBoundingClientRect(), pin = box(document.querySelector('.nw-pin-dot')), host = document.querySelector('.mk-host'), lamp = box(host.shadowRoot.querySelector('[data-ref]'));
        return { apart: Math.abs((pin.left + pin.right) / 2 - lamp.right), frame: box(document.querySelector('.mk-frame')).right, port: box(document.querySelector('.mk-port')).right };
      })()`);
      assert.ok(apart < 24, `${width} px: the pin is ${apart} px from its place`);
      assert.ok(Math.abs(frame - port) <= 2, `${width} px: the mockup starts ${port - frame} px from its side`);
    }
  });

  test('the name of an open concept stays at the top of the window while its text scrolls', async () => {
    await at('claim', 1280);
    await run("document.querySelector('.pl-depth button:last-child').click()"); await page.passes(60);
    const { concept, name } = await run(`(() => {
      const concept = document.querySelector('doc-claim.open[data-l="1"]');
      scrollTo({ top: concept.getBoundingClientRect().top + scrollY + 200, behavior: 'instant' });
      return { concept: concept.getBoundingClientRect().top, name: concept.querySelector('.pl-row').getBoundingClientRect().top };
    })()`);
    assert.ok(concept < -100 && name >= 0, `${concept} and ${name}`);
  });

  test('the text of a paragraph stays as it was written', async () => {
    await at('text', 1280);
    assert.equal(await run("document.querySelector('#second').textContent"), 'Read Ingress too.');
    assert.match(await run("document.querySelector('#sources').textContent"), /Volumes, Resource Management, .*Namespaces\. The rest \(?«Secrets»\)? is in \(Persistent Volumes\), and Overlay driver\.$/);
  });

  test('a terminal is as wide as its card, so a command that fits stays on one line, and a longer one continues with an indent', async () => {
    const terminal = () => run(`(() => {
      const mock = document.querySelector('#terminals doc-mock'), root = mock.querySelector('.mk-host').shadowRoot.querySelector('.nw-root'), range = document.createRange();
      range.selectNodeContents(root);
      return { card: mock.clientWidth, frame: Math.round(mock.querySelector('.mk-frame').getBoundingClientRect().width), lefts: [...range.getClientRects()].map((line) => Math.round(line.left)) };
    })()`);
    await at('text', 1440);
    const wide = await terminal();
    assert.equal(wide.frame, wide.card);
    assert.equal(wide.lefts.length, 1);
    await at('text', 390);
    const narrow = await terminal();
    assert.ok(narrow.lefts.length > 1 && narrow.lefts.slice(1).every((left) => left > narrow.lefts[0]), JSON.stringify(narrow));
  });

  test('a page shows no count and no number that only repeats what the reader sees', async () => {
    for (const name of ['claim', 'column']) {
      await at(name, 1280);
      assert.deepEqual(await run("[...document.querySelectorAll('main h2, .pl-tools, .cl-head, .cl-files-h')].map((n) => n.textContent.replace(n.querySelector('.sec-n')?.textContent ?? '', '').replace(/#$/, '')).filter((text) => /\\d/.test(text))"), [], name);
    }
  });
});
