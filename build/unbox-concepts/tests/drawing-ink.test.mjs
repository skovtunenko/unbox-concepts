import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { open } from './browser.mjs';
import { visit } from './browser.mjs';
import { skip } from './chrome-starts.mjs';
import { discard, pageOf, workspace } from './workspace.mjs';

const DRAWING = `<figure><p class="mk-label">Two boxes</p><svg viewBox="0 0 300 80" width="300" height="80">
<text id="plain" x="10" y="30">no colour given</text>
<text id="own" x="10" y="50" fill="#ff0000">its own colour</text>
<g fill="#00ff00"><text id="inherited" x="10" y="70">the colour of its group</text></g>
</svg></figure>`;

describe('the text of a hand-made drawing', { skip }, () => {
  let folder, page;
  const fillOf = (id) => page.run(`getComputedStyle(document.getElementById('${id}')).fill`);
  const inkOf = () => page.run("(() => { const probe = document.body.appendChild(document.createElement('i')); probe.style.color = 'var(--ink)'; const colour = getComputedStyle(probe).color; probe.remove(); return colour; })()");

  before(async () => {
    folder = workspace('ink-');
    writeFileSync(join(folder, 'lessons', 'drawing.html'), pageOf('Drawing', DRAWING));
    page = await open('about:blank', folder, 'true', '1200,900');
  });
  after(async () => { await page?.close(); discard(folder); });

  for (const scheme of ['light', 'dark']) {
    test(`text with no colour of its own takes the ink of the ${scheme} theme, and a colour that the author gave stays`, async () => {
      await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
      await visit(page, `${pathToFileURL(folder).href}/lessons/drawing.html`, [1200, 900]);
      assert.equal(await fillOf('plain'), await inkOf());
      assert.equal(await fillOf('own'), 'rgb(255, 0, 0)');
      assert.equal(await fillOf('inherited'), 'rgb(0, 255, 0)');
    });
  }
});
