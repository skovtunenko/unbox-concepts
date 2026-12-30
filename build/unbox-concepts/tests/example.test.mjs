import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { open } from './browser.mjs';
import { TEXTS_WITH_LOW_CONTRAST, inPage, until as untilIn, visit } from './browser.mjs';
import { skip } from './chrome-starts.mjs';
import { discard, pageOf, workspace } from './workspace.mjs';

const LESSON = 'lessons/example.html';
const body = `
<p id="sentence">A request of <span class="eg">64Mi</span> and a limit of <code class="eg">128Mi</code>.</p>
<figure id="scale">
  <p class="mk-label">Memory of a container</p>
  <svg viewBox="0 0 400 100" width="400" height="100">
    <text x="60" y="30" fill="var(--ink)">requests: <tspan class="eg">64Mi</tspan></text>
    <text class="eg" x="240" y="30">128Mi</text>
    <g class="eg" id="box"><rect x="20" y="55" width="90" height="30"/><text x="30" y="75">orders</text></g>
    <g class="eg" id="bare"><text x="240" y="75">api</text></g>
  </svg>
  <figcaption>It grows to the right.</figcaption>
</figure>
<div id="fold" hidden><figure><p class="mk-label">A drawing in a block that opens later</p><svg viewBox="0 0 400 100" width="400" height="100"><text class="eg" x="40" y="40">9Mi</text></svg></figure></div>
<figure id="plain"><p class="mk-label">A drawing with no example</p><svg viewBox="0 0 400 60" width="400" height="60"><text x="60" y="30" fill="var(--ink)">Pod</text></svg></figure>
<doc-example id="made" label="A Pod of the service orders" invented>
  <doc-code title="pod.yaml" lang="yaml"><script type="text/plain">kind: Pod</script></doc-code>
</doc-example>
<doc-example id="real" label="Two addresses of one Pod in a cluster with IPv4 and IPv6"><p>See <a href="https://www.kubernetes.io/docs/">the docs</a>.</p></doc-example>
<doc-example id="explicit" label="Server flow" source="https://developers.google.com/identity/openid-connect/openid-connect"><p>Compare <a href="https://www.rfc-editor.org/rfc/rfc6749">RFC 6749</a> and <a href="https://developers.google.com/identity/openid-connect/openid-connect">Google docs</a>.</p></doc-example>
<doc-example id="mixed" label="Two sources"><p>See <a href="https://www.rfc-editor.org/rfc/rfc6749">RFC 6749</a> and <a href="https://openid.net/specs/">OpenID</a>.</p></doc-example>
<doc-example id="unknown" label="No source"><p>One service.</p></doc-example>
<doc-example id="far" label="A site with a long name"><p>See <a href="https://a-very-long-name-of-a-site.documentation.example.org/x">the docs</a>.</p></doc-example>
<doc-aside id="aside-labeled" label="Footnote"><p>You can keep one resource for dev and another for production.</p></doc-aside>
<doc-note id="rule-note" tone="rule"><strong>Invariant</strong> Changing one agent leaves another project unchanged.</doc-note>
<doc-contrast id="contrast-pair">
  <div>One project owns its own model instance.</div>
  <div>A project holds permission to call a deployment on the resource.</div>
</doc-contrast>`;

const PARTS_OF_AN_EXAMPLE = ['doc-example', '.eg-head', '.eg-tag', '.eg-title', '.eg-chip', 'span.eg', 'code.eg', '.eg-key', '.eg-key i'];

function shapeOf(selectors) {
  const corners = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius'];
  return selectors.flatMap((selector) => [null, '::before', '::after'].map((pseudo) => {
    const style = getComputedStyle(document.querySelector(selector), pseudo);
    const drawn = !pseudo || style.content !== 'none';
    return { part: selector + (pseudo ?? ''), drawn, transform: style.transform, rotate: style.rotate, radii: [...new Set(corners.map((corner) => style[corner]))] };
  })).filter((one) => one.drawn);
}

function boxesOf(selectors) {
  return selectors.map((selector) => [...document.querySelectorAll(selector)].map((element) => {
    const box = element.getBoundingClientRect();
    return [box.left, box.top, box.right, box.bottom];
  }));
}

describe('the look of an example', { skip }, () => {
  let folder, page;
  const run = (code) => page.run(code);
  const style = (selector, property) => run(`getComputedStyle(document.querySelector(${JSON.stringify(selector)})).${property}`);
  const until = (code) => untilIn(page, code);
  const load = async ({ width = 1200, scheme = 'light' } = {}) => {
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
    await visit(page, pathToFileURL(join(folder, LESSON)).href, [width, 900]);
    assert.ok(await until("!!document.querySelector('.eg-mark')"));
  };

  before(async () => {
    folder = workspace('example-');
    writeFileSync(join(folder, LESSON), pageOf('Example', body));
    writeFileSync(join(folder, 'assets/course.js'), `window.TOPIC = "Docker"; window.COURSE = [["${LESSON}", "01 · Example"]];`);
    page = await open(pathToFileURL(join(folder, LESSON)).href, folder, 'document.documentElement.dataset.nwReady', '1200,900');
  });
  after(async () => {
    await page?.close();
    discard(folder);
  });

  test('the title band of an example holds the word Example, the label and the chip of its origin, in this order', async () => {
    await load();
    const band = await run("[...document.querySelector('#made .eg-head').children].map((part) => [part.className, part.textContent])");
    assert.deepEqual(band, [['eg-tag', 'Example'], ['eg-title', 'A Pod of the service orders'], ['eg-chip', 'invented']]);
    assert.equal(await run("document.querySelector('#made').firstElementChild.className"), 'eg-head');
  });

  test('the title band of an example has a dot-grid pattern and the title band of a drawing is flat, so the two cards differ with no colour', async () => {
    await load();
    assert.match(await style('#made .eg-head', 'backgroundImage'), /^radial-gradient\(/);
    assert.equal(await style('#scale .mk-label', 'backgroundImage'), 'none');
    for (const solid of ['#made .eg-tag', '#made .eg-chip']) {
      assert.equal(await style(solid, 'backgroundImage'), 'none', solid);
      assert.doesNotMatch(await style(solid, 'backgroundColor'), /rgba\(0, 0, 0, 0\)|transparent/, solid);
    }
  });

  test('an example is an Editorial Specimen card: same corners and ground as a drawing, double top hairline and 1px solid sides with no side stripe', async () => {
    await load();
    const card = (selector) => run(inPage((one) => {
      const css = getComputedStyle(document.querySelector(one));
      return { corners: css.borderRadius, ground: css.backgroundColor, sides: [css.borderTopWidth, css.borderRightWidth, css.borderBottomWidth, css.borderLeftWidth], styles: [css.borderTopStyle, css.borderRightStyle, css.borderBottomStyle, css.borderLeftStyle] };
    }, selector));
    const [example, drawing] = [await card('#made'), await card('#scale')];
    assert.deepEqual(example, { corners: drawing.corners, ground: drawing.ground, sides: ['3px', '1px', '1px', '1px'], styles: ['double', 'solid', 'solid', 'solid'] });
    const [[outer], [head]] = await run(inPage(boxesOf, ['#made', '#made .eg-head']));
    assert.deepEqual([head[0] - outer[0], head[1] - outer[1], outer[2] - head[2]], [1, 3, 1]);
  });

  test('an invented example has a dashed chip, a real one a solid chip with its site, and an example with no source has no chip, and a screen reader hears the same', async () => {
    await load();
    const chip = (id) => run(inPage((one) => {
      const found = document.querySelector(one + ' .eg-chip');
      return found && [found.textContent, getComputedStyle(found).borderTopStyle, getComputedStyle(found).borderTopWidth, !!found.querySelector('svg')];
    }, id));
    assert.deepEqual(await chip('#made'), ['invented', 'dashed', '1px', true]);
    assert.deepEqual(await chip('#real'), ['kubernetes.io', 'solid', '1px', true]);
    assert.equal(await chip('#unknown'), null);
    assert.deepEqual(await run("['#made', '#real', '#unknown'].map((id) => document.querySelector(id).getAttribute('aria-label'))"), ['Example · A Pod of the service orders · invented', 'Example · Two addresses of one Pod in a cluster with IPv4 and IPv6 · Source: kubernetes.io', 'Example · No source']);
    const links = await run(`(() => ['#made', '#real', '#explicit', '#mixed'].map((id) => {
      const chip = document.querySelector(id + ' .eg-chip');
      return {
        id,
        tag: chip.tagName,
        href: chip.getAttribute('href'),
        target: chip.getAttribute('target'),
        rel: chip.getAttribute('rel'),
        hidden: !!chip.closest('[aria-hidden="true"]'),
        ext: chip.classList.contains('nw-ext'),
        go: !!chip.querySelector('.nw-view-i.go[aria-hidden="true"]'),
      };
    }))()`);
    assert.deepEqual(links, [
      { id: '#made', tag: 'SMALL', href: null, target: null, rel: null, hidden: true, ext: false, go: false },
      { id: '#real', tag: 'A', href: 'https://www.kubernetes.io/docs/', target: '_blank', rel: 'noopener', hidden: false, ext: false, go: true },
      { id: '#explicit', tag: 'A', href: 'https://developers.google.com/identity/openid-connect/openid-connect', target: '_blank', rel: 'noopener', hidden: false, ext: false, go: true },
      { id: '#mixed', tag: 'SMALL', href: null, target: null, rel: null, hidden: true, ext: false, go: false },
    ]);
  });

  test('an example value in a sentence has an accent dashed outline and ink text', async () => {
    await load();
    const accent = await style('#made .eg-tag', 'color');
    const ink = await style('#made .eg-title', 'color');
    for (const value of ['#sentence span.eg', '#sentence code.eg']) {
      assert.deepEqual([await style(value, 'borderTopStyle'), await style(value, 'borderTopWidth'), await style(value, 'color'), await style(value, 'borderTopColor')], ['dashed', '1px', ink, accent], value);
    }
  });

  test('an example value in a drawing has a dashed rectangle around it, and a group that is an example has the dashes on its own shape', async () => {
    await load();
    const [values, marks] = await run(inPage(boxesOf, ['#scale tspan.eg, #scale text.eg, #scale #bare text', '#scale .eg-mark']));
    assert.equal(marks.length, 3);
    values.forEach((value, i) => assert.ok(marks[i][0] < value[0] && marks[i][1] < value[1] && marks[i][2] > value[2] && marks[i][3] > value[3], JSON.stringify([value, marks[i]])));
    assert.deepEqual(await run("[...document.querySelectorAll('#scale .eg-mark')].map((mark) => [mark.tagName, getComputedStyle(mark).fill, getComputedStyle(mark).strokeDasharray !== 'none', mark.getAttribute('rx') > 0])"), Array(3).fill(['rect', 'none', true, true]));
    assert.notEqual(await style('#box rect', 'strokeDasharray'), 'none');
    assert.equal(await style('#box rect', 'stroke'), await style('#scale .eg-mark', 'stroke'));
  });

  test('an example value in a block that opens later gets its dashed rectangle when the block opens', async () => {
    await load();
    assert.deepEqual(await run("[document.querySelectorAll('#fold svg .eg').length, document.querySelectorAll('#fold .eg-mark').length]"), [1, 0]);
    await run("document.querySelector('#fold').hidden = false");
    assert.ok(await until("document.querySelectorAll('#fold .eg-mark').length === 1"));
    const [[value], [mark]] = await run(inPage(boxesOf, ['#fold svg .eg', '#fold .eg-mark']));
    assert.ok(mark[0] < value[0] && mark[1] < value[1] && mark[2] > value[2] && mark[3] > value[3], JSON.stringify([value, mark]));
  });

  test('the title band of a drawing with example values shows the key, a sample of the outline with its meaning, before the button of the band', async () => {
    await load();
    assert.deepEqual(await run("[...document.querySelector('#scale .mk-label').children].map((part) => part.className)"), ['eg-key', 'nw-view-open']);
    assert.equal(await run("document.querySelector('#scale .eg-key').textContent"), 'example values');
    assert.deepEqual([await style('#scale .eg-key i', 'borderTopStyle'), await style('#scale .eg-key i', 'borderTopColor')], ['dashed', await style('#sentence span.eg', 'borderTopColor')]);
    assert.equal(await style('#scale .eg-key i', 'borderRadius'), await style('#sentence span.eg', 'borderRadius'));
    assert.equal(await run("document.querySelectorAll('#scale .eg-key').length + document.querySelectorAll('#plain .eg-key').length"), 1);
    const [[title], [key], [button]] = await run(inPage(boxesOf, ['#scale .mk-label', '#scale .eg-key', '#scale .mk-label button']));
    assert.ok(button[0] - key[2] <= 12 && button[0] > key[2], JSON.stringify([key, button]));
    assert.ok(key[0] - title[0] > 200, JSON.stringify([title, key]));
  });

  test('no part of an example is rotated or wobbly: no transform, and one radius for the four corners of each part', async () => {
    await load();
    const shapes = await run(inPage(shapeOf, PARTS_OF_AN_EXAMPLE));
    assert.ok(shapes.length >= PARTS_OF_AN_EXAMPLE.length);
    for (const shape of shapes) {
      assert.deepEqual([shape.transform, shape.rotate], ['none', 'none'], shape.part);
      assert.equal(shape.radii.length, 1, shape.part);
      assert.doesNotMatch(shape.radii[0], / /, shape.part);
    }
    assert.equal(await run("document.querySelectorAll('.eg-ring, .eg-lamp').length"), 0);
  });

  for (const scheme of ['light', 'dark']) {
    test(`no text of an example, of an example value, of the key or of the editorial blocks is under the contrast that its size needs in the ${scheme} theme`, async () => {
      await load({ scheme });
      assert.equal(await run("['#made .eg-tag', '#made .eg-chip', '#real .eg-chip', '#sentence span.eg', '#scale .eg-key', '#scale text.eg', '#aside-labeled .as-title', '#rule-note .note-rule-head strong', '#contrast-pair .ct-col.bad .ct-label', '#contrast-pair .ct-col.good .ct-label'].filter((part) => !document.querySelector(part)?.getClientRects().length).join()"), '');
      assert.deepEqual(await run(TEXTS_WITH_LOW_CONTRAST), []);
    });
  }

  test('the Folio aside, Folio rule note and two-column contrast block render with their structure, even borders and clean mobile stacking', async () => {
    await load();
    assert.deepEqual(await run("[document.querySelector('#aside-labeled .as-mark').textContent, document.querySelector('#aside-labeled .as-title').textContent, document.querySelector('#aside-labeled').getAttribute('role')]"), ['※', 'Footnote', 'note']);
    assert.deepEqual(await run("[document.querySelector('#rule-note .note-rule-mark').textContent, document.querySelector('#rule-note .note-rule-head strong').textContent, !!document.querySelector('#rule-note > .note-sheet')]"), ['§', 'Invariant', true]);
    assert.deepEqual(await run("[...document.querySelectorAll('#contrast-pair .ct-label')].map((n) => n.textContent)"), ['Do not confuse', 'Actually']);
    for (const selector of ['#aside-labeled', '#rule-note', '#rule-note > .note-sheet', '#contrast-pair']) {
      const sides = await run(`(() => { const s = getComputedStyle(document.querySelector(${JSON.stringify(selector)})); return [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth]; })()`);
      assert.deepEqual(sides, ['1px', '1px', '1px', '1px'], selector);
    }
    const [[bad], [good]] = await run(inPage(boxesOf, ['#contrast-pair .ct-col.bad', '#contrast-pair .ct-col.good']));
    assert.ok(good[0] > bad[0] && Math.abs(good[1] - bad[1]) <= 1, JSON.stringify([bad, good]));
    await load({ width: 390 });
    const [[badMob], [goodMob]] = await run(inPage(boxesOf, ['#contrast-pair .ct-col.bad', '#contrast-pair .ct-col.good']));
    assert.ok(goodMob[1] >= badMob[3], JSON.stringify([badMob, goodMob]));
  });

  test('an example fits a phone 390 px wide: no sideways scroll, and the site of the source stays on one line inside the card', async () => {
    await load({ width: 390 });
    assert.ok(await run('document.documentElement.scrollWidth <= innerWidth'));
    for (const id of ['#made', '#real', '#far']) {
      const [[card], [chip], [word]] = await run(inPage(boxesOf, [id, `${id} .eg-chip`, '#made .eg-tag']));
      assert.ok(chip[0] >= card[0] && chip[2] <= card[2], `${id}: ${JSON.stringify([card, chip])}`);
      assert.equal(chip[3] - chip[1], word[3] - word[1], id);
    }
    assert.equal(await style('#far .eg-chip', 'whiteSpace'), 'nowrap');
    const [[band], [word], [chip], [title]] = await run(inPage(boxesOf, ['#made .eg-head', '#made .eg-tag', '#made .eg-chip', '#made .eg-title']));
    assert.ok(chip[0] > word[2] && chip[1] < word[3] && title[1] >= word[3], JSON.stringify([word, chip, title]));
    assert.ok(title[2] - title[0] >= band[2] - band[0] - 24, JSON.stringify([band, title]));
    assert.equal(await run("document.querySelector('#far .eg-chip').textContent"), 'a-very-long-name-of-a-site.documentation.example.org');
  });
});
