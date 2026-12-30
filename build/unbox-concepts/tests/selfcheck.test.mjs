import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { open } from './browser.mjs';
import { forgetWhatThePageSaved, still, until, visit } from './browser.mjs';
import { skip } from './chrome-starts.mjs';
import { discard, workspace } from './workspace.mjs';

const CHECK = 'lessons/0001-image-check.html';
const RIGHT = 'b', WRONG = 'a';

describe('the self-check of a lesson', { skip }, () => {
  let folder, page;
  const groundOfOption = (value) => page.run(`getComputedStyle(document.querySelector('#q-run input[value=${value}]').closest('label')).backgroundColor`);
  const groundOfToken = (name) => page.run(`(() => { const probe = document.body.appendChild(document.createElement('i')); probe.style.backgroundColor = 'var(--${name})'; const colour = getComputedStyle(probe).backgroundColor; probe.remove(); return colour; })()`);
  const choose = async (value) => {
    await forgetWhatThePageSaved(page);
    await visit(page, `${pathToFileURL(folder).href}/${CHECK}`, [1200, 900]);
    await page.run(`document.querySelector('#q-run input[value=${value}]').click(); true`);
    await still(page);
  };
  const check = async () => {
    await page.run("document.querySelector('#q-run .t-check').click(); true");
    assert.ok(await until(page, "document.querySelector('#q-run').classList.contains('checked')"));
    await still(page);
  };

  before(async () => {
    folder = workspace('selfcheck-');
    page = await open('about:blank', folder, 'true', '1200,900');
  });
  after(async () => { await page?.close(); discard(folder); });

  test('before Check a chosen option has the ground of a card, and after Check the right one is green and the wrong one is red', async () => {
    const grounds = {};
    for (const value of [RIGHT, WRONG]) {
      await choose(value);
      assert.equal(await groundOfOption(value), await groundOfToken('card'), `${value} before Check`);
      await check();
      grounds[value] = await groundOfOption(value);
    }
    assert.deepEqual(grounds, { [RIGHT]: await groundOfToken('green-soft'), [WRONG]: await groundOfToken('red-soft') });
    assert.equal(new Set([grounds[RIGHT], grounds[WRONG], await groundOfToken('card')]).size, 3);
  });
});
