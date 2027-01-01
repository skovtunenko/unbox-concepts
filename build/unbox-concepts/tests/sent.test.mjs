import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { clickOn, forgetWhatThePageSaved, landed, mouseAt, open, until as untilIn, visit } from './browser.mjs';
import { skip } from './chrome-starts.mjs';
import { readRemarks } from './remarks.mjs';
import { discard, pageOf, workspace } from './workspace.mjs';

const drawing = (title, id = '') => `<figure${id}><p class="mk-label">${title}</p><svg viewBox="0 0 400 120" width="400" height="120"><g data-comment="Registry"><rect x="200" y="10" width="120" height="50"/><text x="210" y="30">Registry</text></g></svg><figcaption>What ${title} shows.</figcaption></figure>`;
const flow = (title, id = '') => `<doc-flow${id} label="${title}"><script type="text/plain">\nimg = Image / layers\nctr = Container / process\n| img | ctr |\nimg -> ctr : docker run\n</script></doc-flow>`;
const code = (title, lines, id = '') => `<doc-code${id} title="${title}" lang="sh"><script type="text/plain">\n${lines.join('\n')}\n</script></doc-code>`;
const PAGE = pageOf('Sent remarks', `
<p id="intro">An image keeps files, and a layer keeps files too.</p>
<p>A layer is a folder.</p>
<p>A container is a process.</p>
<p>A registry stores images.</p>
${drawing('One host')}
${drawing('Two hosts', ' id="two-hosts"')}
<h2>Storage</h2>
<p>A volume stays after the container.</p>
<ul><li>First point.</li><li>Second point.</li></ul>
<h2 id="end-part">The end</h2>
<p id="end">The last words.</p>
<doc-ask test id="q-run"><p>What does a run make?</p>
  <label><input type="radio" name="q-run" value="a"> A layer</label>
  <label><input type="radio" name="q-run" value="b" data-ok> A process</label>
  <div class="why">A run makes a container.</div></doc-ask>
`, { course: false });
const INSERTED = '<p>A new paragraph of the agent.</p>';
const withNewFirst = (html) => html.replace('<p id="intro">', `${INSERTED}<p id="intro">`);
const withTop = (html) => html.replace('<main>', `<main>${INSERTED}`);
const CORRECTED = withNewFirst(PAGE);
const KEY_CODES = { Tab: 9, Enter: 13, Escape: 27, Meta: 91 };
const CMD = 4;
const withoutItsEnd = (text) => text.replace('_End of the response._', '');
const WORDS_AT_A_MARK = `var wordsAt = ({ _piece, _t }) => (_t.matches('.nw-group') ? _piece?.[0] ?? [...document.querySelectorAll('[data-nw-t]')].find((one) => one.dataset.nwT === JSON.parse(_t.dataset.nwT.slice(3))[0]) : _t).textContent`;

describe('the remarks of a reader after the agent got them', { skip }, () => {
  let folder, file, page;
  const js = JSON.stringify;
  const run = (source) => page.run(source);
  const until = (source) => untilIn(page, source);
  const press = async (key) => { for (const type of [key === 'Enter' ? 'keyDown' : 'rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key, ...(key === 'Enter' && type === 'keyDown' && { text: '\r' }), windowsVirtualKeyCode: KEY_CODES[key] ?? key.charCodeAt(0) }); await page.passes(60); };
  const type = (text) => page.send('Input.insertText', { text });
  const click = async (at) => { await mouseAt(page, at); await page.passes(60); };
  const clickCmd = async (at) => { for (const one of ['mouseMoved', 'mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type: one, x: at[0], y: at[1], modifiers: CMD, ...(one !== 'mouseMoved' && { button: 'left', clickCount: 1 }) }); await page.passes(60); };
  const spot = async (words) => {
    const at = await run(`(() => {
      const walk = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const from = n.data.indexOf(${js(words)});
        if (from < 0 || !n.parentElement.getClientRects().length) continue;
        n.parentElement.scrollIntoView({ block: 'center' });
        const r = document.createRange(); r.setStart(n, from); r.setEnd(n, from + 1);
        const box = r.getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2];
      }
      return null;
    })()`);
    assert.ok(at, `no words "${words}" on the page`);
    return at;
  };
  const openOn = async (words) => {
    await click(await spot(words));
    assert.ok(await until("document.querySelector('.nw-plus.show')"), `no "+" at "${words}"`);
    await clickOn(page, '.nw-plus');
    assert.ok(await until("!!document.querySelector('.nw-pop textarea')"), `no window at "${words}"`);
  };
  const act = (n) => clickOn(page, `.nw-sign:nth-child(${n})`);
  const done = () => clickOn(page, '.nw-pop .nw-foot .primary');
  const comment = async (words, text) => { await openOn(words); await type(text); await press('Enter'); };
  const commentAt = async (selector, text) => {
    await run(`document.querySelector(${js(selector)}).focus(); true`);
    await press('Tab');
    await press('Enter');
    assert.ok(await until("!!document.querySelector('.nw-pop textarea')"), `no window at ${selector}`);
    await type(text);
    await press('Enter');
  };
  const pick = async (...places) => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Meta', windowsVirtualKeyCode: KEY_CODES.Meta, modifiers: CMD });
    for (const words of places) await clickCmd(await spot(words));
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Meta', windowsVirtualKeyCode: KEY_CODES.Meta });
    assert.ok(await until("!!document.querySelector('.nw-pop textarea')"), 'no window of the group');
  };
  const takePhrase = async (first, last) => {
    const [from, to] = [await spot(first), await spot(last)];
    for (const [kind, [x, y], buttons] of [['mouseMoved', [from[0] - 2, from[1]], 0], ['mousePressed', [from[0] - 2, from[1]], 1], ['mouseMoved', to, 1], ['mouseReleased', to, 0]]) await page.send('Input.dispatchMouseEvent', { type: kind, x, y, ...(kind !== 'mouseMoved' && { clickCount: 1 }), button: kind === 'mouseMoved' && !buttons ? 'none' : 'left', buttons });
    assert.ok(await until("!!document.querySelector('.nw-take')"), 'no offer for the phrase');
    await clickOn(page, '.nw-take');
  };
  const openMark = async (words) => {
    await run(`${WORDS_AT_A_MARK}; (() => { const b = [...document.querySelectorAll('.nw-tag.on')].find((one) => wordsAt(one).includes(${js(words)})); b.id = 'mark-of-the-test'; b.scrollIntoView({ block: 'center' }); return true; })()`);
    await clickOn(page, '#mark-of-the-test');
    assert.ok(await until("!!document.querySelector('.nw-pop textarea')"), `no window on the mark at "${words}"`);
  };
  const openSheet = async () => { await clickOn(page, '.nw-respond'); assert.ok(await until("!!document.querySelector('.nw-sheet pre')")); };
  const response = async () => { await openSheet(); const text = await run("document.querySelector('.nw-sheet pre').textContent"); await press('Escape'); return text; };
  const said = async () => readRemarks(withoutItsEnd(await response())).map((one) => one.comment || one.lines.find((line) => line.startsWith('Action: ')));
  const remarkWith = async (text) => readRemarks(withoutItsEnd(await response())).find((one) => one.comment === text);
  const counter = () => run("document.querySelector('.nw-respond .n')?.textContent ?? '0'");
  const marked = () => run(`${WORDS_AT_A_MARK}; [...document.querySelectorAll('.nw-tag.on')].map((b) => wordsAt(b).trim().slice(0, 40)).sort()`);
  const awayLine = async () => { await openSheet(); const line = await run("document.querySelector('.nw-put-away')?.textContent ?? null"); await press('Escape'); return line; };
  const copy = async () => {
    await openSheet();
    await clickOn(page, '.nw-sheet footer .primary');
    assert.ok(await until("document.querySelector('.nw-toast')?.textContent.startsWith('Copied')"), 'no word about the copy');
    await press('Escape');
  };
  const saved = async () => page.passes(300);
  const reload = async (html) => {
    await saved();
    if (html) writeFileSync(file, html);
    await run('window.stale = true');
    await page.send('Page.reload');
    await landed(page, 'the page after a reload');
  };
  const start = async (html) => {
    writeFileSync(file, html);
    await forgetWhatThePageSaved(page);
    await visit(page, pathToFileURL(file).href, [1200, 900]);
  };

  before(async () => {
    folder = workspace('sent-');
    file = join(folder, 'lessons', 'sent.html');
    page = await open('about:blank', folder, 'true');
  });
  beforeEach(() => start(PAGE));
  after(async () => { await page?.close(); discard(folder); });

  describe('a remark on the title of a drawing', () => {
    test('is about the whole drawing, with an id and without one', async () => {
      await comment('One host', 'first drawing');
      await comment('Two hosts', 'second drawing');
      const [one, two] = readRemarks(withoutItsEnd(await response()));
      assert.deepEqual(one.lines.slice(0, 2), ['Place: figure “One host” (with everything inside it)', 'Source: `<figure><p class="mk-label">One`']);
      assert.deepEqual(two.lines.slice(0, 2), ['Place: figure “Two hosts” (with everything inside it)', 'Source: `id="two-hosts"`']);
    });

    test('takes no number away from the paragraphs under the drawing', async () => {
      assert.equal(await run("[...document.querySelectorAll('main p')].find((p) => p.textContent.startsWith('A volume')).dataset.nwT"), 'at:p:7');
    });
  });

  test('a copy changes nothing while the page stays the same', async () => {
    await comment('A container is', 'sent');
    await copy();
    await reload();
    assert.deepEqual([await said(), await counter(), await marked(), await awayLine()], [['sent'], '1', ['A container is a process.'], null]);
  });

  const wrote = {
    'a comment': { make: () => comment('A container is', 'sent'), change: async () => { await openMark('A container is'); await type(' and more'); await press('Enter'); } },
    'an action': { make: async () => { await openOn('A container is'); await act(2); await done(); }, change: async () => { await openMark('A container is'); await act(3); await done(); } },
    'two actions, and one goes': { make: async () => { await openOn('A container is'); await act(2); await act(3); await done(); }, change: async () => { await openMark('A container is'); await act(3); await done(); } },
    'a reason': { make: async () => { await openOn('A container is'); await act(1); await done(); }, change: async () => { await openMark('A container is'); await clickOn(page, '.nw-chips button'); await done(); } },
    'an element to compare with': { make: async () => { await openOn('A container is'); await act(6); await done(); }, change: async () => { await openMark('A container is'); await clickOn(page, '.nw-pair'); await click(await spot('The last words')); await done(); } },
    'Remove': { make: async () => { await openOn('A container is'); await clickOn(page, '.nw-drop'); await done(); }, change: async () => { await openMark('A container is'); await clickOn(page, '.nw-chips button'); await done(); } },
    'a phrase': {
      make: async () => {
        await takePhrase('container is', 'process.');
        await type('sent');
        await press('Enter');
      },
      change: async () => { await openMark('container is'); await type(' and more'); await press('Enter'); },
    },
    'a group': {
      make: async () => {
        await pick('A container is', 'A registry stores');
        await type('sent');
        await press('Enter');
      },
      change: async () => { await openMark('A container is'); await type(' and more'); await press('Enter'); },
    },
  };
  for (const [what, { make, change }] of Object.entries(wrote)) {
    test(`${what}: what was sent goes when the page changed, a new remark stays, and the sent one comes back`, async () => {
      await make();
      const [before] = readRemarks(withoutItsEnd(await response())), at = await marked();
      await copy();
      await comment('The last words', 'new');
      await reload(CORRECTED);
      assert.deepEqual([await said(), await counter(), await marked()], [['new'], '1', ['The last words.']]);
      assert.equal(await awayLine(), 'Sent remarks put away: 1 Bring back');
      await openSheet();
      await clickOn(page, '.nw-put-away button');
      assert.equal(await run("!!document.querySelector('.nw-put-away')"), false);
      await press('Escape');
      for (const html of [null, CORRECTED.replace('The end', 'The very end')]) {
        const back = readRemarks(withoutItsEnd(await response()));
        assert.deepEqual(back.map((one) => one.comment), [before.comment, 'new']);
        assert.deepEqual(back[0].lines.filter((line) => !line.startsWith('Status')), before.lines);
        assert.deepEqual([await counter(), await marked()], ['2', [...at, 'The last words.'].sort()]);
        await reload(html);
      }
    });

    test(`${what}: what the reader changed after the copy stays`, async () => {
      await make();
      await copy();
      await change();
      const changed = readRemarks(withoutItsEnd(await response()))[0];
      await reload(CORRECTED);
      const [now, ...others] = readRemarks(withoutItsEnd(await response()));
      assert.deepEqual([now.comment, now.lines.filter((line) => !line.startsWith('Status')), others.length, await counter(), await awayLine()], [changed.comment, changed.lines, 0, '1', null]);
    });
  }

  test('a group that lost a place after the copy stays', async () => {
    await pick('A layer is', 'A container is', 'A registry stores');
    await type('sent');
    await press('Enter');
    await copy();
    await openMark('A layer is');
    await run("document.querySelector('.nw-pop .nw-out').id = 'out-of-the-test'; true");
    await clickOn(page, '#out-of-the-test');
    await done();
    await reload(CORRECTED);
    assert.deepEqual([await said(), (await remarkWith('sent')).lines[0], await awayLine()], [['sent'], 'Place: 2 blocks, one remark for all of them', null]);
  });

  test('a correction in the header of the page puts the sent remarks away, and another title of the document does not', async () => {
    await comment('A container is', 'sent');
    await copy();
    const renamed = PAGE.replace('<title>Sent remarks', '<title>Other remarks');
    await reload(renamed);
    assert.deepEqual([await said(), await marked(), await awayLine()], [['sent'], ['A container is a process.'], null]);
    await reload(renamed.replace('<h1>Sent', '<h1>The sent'));
    assert.deepEqual([await said(), await awayLine()], [[], 'Sent remarks put away: 1 Bring back']);
  });

  describe('on one local address', () => {
    let html, server;
    const show = async (topic, title, source = PAGE, { lessons = [['lessons/0001.html', 'Pod']], groups = [] } = {}) => {
      html = source.replace('<title>Sent remarks</title>', `<title>${title}</title>${topic && `<script>window.TOPIC = "${topic}"; window.GROUPS = ${js(groups)}; window.COURSE = ${js([['reference/glossary.html', 'Glossary'], ...lessons])};</script>`}`);
      await saved();
      await visit(page, `http://127.0.0.1:${server.address().port}/reference/glossary.html`, [1200, 900]);
    };
    beforeEach(async () => {
      server = createServer((request, response) => {
        const asset = /assets\/(page\.(?:js|css))$/.exec(request.url);
        response.setHeader('content-type', asset ? { js: 'text/javascript', css: 'text/css' }[asset[1].slice(5)] : 'text/html');
        response.end(asset ? readFileSync(join(folder, 'assets', asset[1])) : html);
      });
      await new Promise((done) => server.listen(0, '127.0.0.1', done));
    });
    afterEach(async () => {
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
    });

    const KUBERNETES = PAGE.replace('A registry stores', 'A cluster stores');
    for (const [what, docker, kubernetes] of [
      ['with other lessons', ['Docker', 'Words'], ['Kubernetes', 'Words', KUBERNETES, { lessons: [['lessons/0001.html', 'Node']] }]],
      ['with other groups', ['Docker', 'Words'], ['Kubernetes', 'Words', KUBERNETES, { groups: [['net', 'Network']] }]],
      ['with no lessons yet', ['Docker', 'Words', PAGE, { lessons: [] }], ['Kubernetes', 'Words', KUBERNETES, { lessons: [] }]],
      ['with no topic', ['', 'Words of Docker'], ['', 'Words of Kubernetes', KUBERNETES]],
    ]) test(`a course ${what} has its own remarks`, async () => {
      await show(...docker);
      await comment('A container is', 'of Docker');
      await show(...kubernetes);
      assert.deepEqual(await said(), []);
      await show(...docker);
      assert.deepEqual(await said(), ['of Docker']);
    });

    test('a Reset in one course leaves the remarks of another one, and a new title of a page loses none', async () => {
      await show('Docker', 'Words');
      await comment('A container is', 'of Docker');
      await show('Kubernetes', 'Words', KUBERNETES, { lessons: [['lessons/0001.html', 'Node']] });
      await openSheet();
      await clickOn(page, '.nw-sheet footer .danger');
      await clickOn(page, '.nw-sheet footer .danger');
      await show('Docker', 'All words');
      assert.deepEqual([await said(), await marked()], [['of Docker'], ['A container is a process.']]);
    });

    test('a new name of the topic loses no remark and brings no older state back', async () => {
      await show('Docker', 'Words');
      await comment('A container is', 'old');
      await comment('The last words', 'new');
      await show('Containers', 'Words');
      assert.deepEqual(await said(), ['old', 'new']);
      await show('Boxes', 'Words', CORRECTED);
      assert.deepEqual([await said(), await marked()], [['old', 'new'], ['A container is a process.', 'The last words.']]);
      await openSheet();
      await clickOn(page, '.nw-sheet footer .danger');
      await clickOn(page, '.nw-sheet footer .danger');
      await show('Crates', 'Words', CORRECTED);
      assert.deepEqual(await said(), []);
    });

    test('a page with no topic keeps its remarks under a new title', async () => {
      await show('', 'Words');
      await comment('A container is', 'mine');
      await show('', 'All words');
      assert.deepEqual(await said(), ['mine']);
    });
  });

  test('a remark that comes back to an element with a new remark joins it, and no words are lost', async () => {
    await openOn('A container is');
    await act(1);
    await type('old words');
    await press('Enter');
    await copy();
    await reload(CORRECTED);
    await openOn('A container is');
    await act(2);
    await type('new words');
    await press('Enter');
    await clickOn(page, '.nw-respond');
    await clickOn(page, '.nw-put-away button');
    await press('Escape');
    const [one, ...others] = readRemarks(withoutItsEnd(await response()));
    assert.deepEqual([one.comment, one.lines.filter((line) => line.startsWith('Action')), others], ['old words\nnew words', ['Action: Explain again', 'Action: Go deeper'], []]);
  });

  test('a sent Remove comes back beside a new action on the same element, and both are in the response', async () => {
    await openOn('A container is');
    await clickOn(page, '.nw-drop');
    await done();
    await copy();
    await reload(CORRECTED);
    await openOn('A container is');
    await act(2);
    await done();
    await clickOn(page, '.nw-respond');
    await clickOn(page, '.nw-put-away button');
    await press('Escape');
    assert.deepEqual([await said(), await counter()], [['Action: Go deeper', 'Action: Remove'], '2']);
    await reload(withNewFirst(CORRECTED));
    assert.deepEqual(await said(), ['Action: Go deeper', 'Action: Remove']);
  });

  test('a clock that goes back does not put a changed remark away, and does not keep a sent one', async () => {
    await comment('A container is', 'sent');
    await comment('The last words', 'changed');
    await run('Date.now = () => 1000; true');
    await copy();
    await openMark('The last words');
    await type(' later');
    await press('Enter');
    await reload(CORRECTED);
    assert.deepEqual(await said(), ['changed later']);
  });

  test('the remarks of two rounds are put away together and come back together', async () => {
    await comment('A container is', 'round one');
    await copy();
    await reload(CORRECTED);
    await comment('A container is', 'round two');
    await copy();
    await reload(CORRECTED.replace('The last words.', 'The last words of all.'));
    assert.equal(await awayLine(), 'Sent remarks put away: 2 Bring back');
    await openSheet();
    await clickOn(page, '.nw-put-away button');
    await press('Escape');
    assert.deepEqual(await said(), ['round one\nround two']);
  });

  test('the line about the sent remarks is Russian on a Russian page', async () => {
    const russian = (html) => html.replace('lang="en"', 'lang="ru"');
    await start(russian(PAGE));
    await comment('A container is', 'sent');
    await openSheet();
    await clickOn(page, '.nw-sheet footer .primary');
    assert.ok(await until("document.querySelector('.nw-toast')?.textContent.startsWith('Скопировано')"));
    await reload(russian(CORRECTED));
    assert.equal(await awayLine(), 'Отправленные замечания убраны: 1 Вернуть');
  });

  describe('a copy that fails', () => {
    const block = (fallback) => run(`(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('no')); const real = document.execCommand.bind(document); document.execCommand = (name) => ${fallback ? 'real(name)' : 'false'}; return true; })()`);
    test('sends nothing and says so', async () => {
      await comment('A container is', 'not sent');
      await block(false);
      await openSheet();
      await clickOn(page, '.nw-sheet footer .primary');
      assert.ok(await until("document.querySelector('.nw-toast')?.textContent.startsWith('Not copied')"), 'no word about the failure');
      await reload(CORRECTED);
      assert.deepEqual([await said(), await counter(), await awayLine()], [['not sent'], '1', null]);
    });

    test('counts as sent when the second way of copying works', async () => {
      await comment('A container is', 'sent');
      await block(true);
      await copy();
      await reload(CORRECTED);
      assert.deepEqual([await said(), await awayLine()], [[], 'Sent remarks put away: 1 Bring back']);
    });
  });

  test('Reset clears the remarks that were put away too', async () => {
    await comment('A container is', 'sent');
    await copy();
    await comment('The last words', 'new');
    await reload(CORRECTED);
    await openSheet();
    await clickOn(page, '.nw-sheet footer .danger');
    await clickOn(page, '.nw-sheet footer .danger');
    await page.passes(0);
    assert.deepEqual([await said(), await counter(), await awayLine()], [[], '0', null]);
    await reload();
    assert.deepEqual([await said(), await awayLine()], [[], null]);
  });

  test('the answers of the self-check stay after a copy and a correction', async () => {
    await comment('A container is', 'sent');
    await clickOn(page, '#q-run input[value=b]');
    await clickOn(page, '#q-run .t-check');
    await copy();
    await reload(CORRECTED);
    assert.match(await response(), /## Self-check\nScore: 1 of 1 right/);
    assert.deepEqual([await said(), await counter()], [[], '1']);
  });

  test('a draft that the reader changed stays after a copy and a correction', async () => {
    const draft = '<doc-draft id="letter" label="Letter"><script type="text/plain">\nFirst words.\n</script></doc-draft></main>';
    await start(PAGE.replace('</main>', draft));
    await clickOn(page, '#letter .c-head button');
    await clickOn(page, '#letter textarea');
    await type('My line. ');
    await copy();
    await reload(CORRECTED.replace('</main>', draft));
    assert.match(await response(), /First words\.My line/);
  });

  test('the decisions stay after a copy and a correction', async () => {
    const decision = '<doc-ask id="next"><p>What next?</p><label><input type="radio" name="next" value="volumes" checked> Volumes</label><label><input type="radio" name="next" value="networks"> Networks</label></doc-ask>';
    await start(PAGE.replace('</main>', `${decision}</main>`));
    await comment('A container is', 'sent');
    await clickOn(page, '#next input[value=networks]');
    await copy();
    await reload(CORRECTED.replace('</main>', `${decision}</main>`));
    assert.match(await response(), /→ \*\*Networks\*\*/);
    assert.deepEqual(await said(), []);
  });

  describe('a remark that was not sent, after the page changed', () => {
    const status = 'Status: the page changed after this remark';
    const found = async (text) => { const one = await remarkWith(text); assert.ok(one, `the remark "${text}" is lost`); return { source: one.lines.find((line) => line.startsWith('Source: ')), changed: one.lines.includes(status) }; };

    test('stays on its words when a paragraph comes before them', async () => {
      await comment('A container is', 'mine');
      await reload(CORRECTED);
      assert.deepEqual([await marked(), await found('mine')], [['A container is a process.'], { source: 'Source: `<p>A container is a process.</p>`', changed: false }]);
      await reload(withNewFirst(CORRECTED.replace(INSERTED, '<p>Another one.</p>')));
      assert.deepEqual(await marked(), ['A container is a process.']);
    });

    test('stays in the response with a status and has no mark when its words are gone, and no paragraph takes its place', async () => {
      await comment('A container is', 'mine');
      await reload(CORRECTED.replace('A container is a process.', 'A container is a running program.'));
      assert.deepEqual([await marked(), await counter(), (await found('mine')).changed], [[], '1', true]);
      await comment('A layer is', 'on a neighbour');
      await reload(CORRECTED);
      assert.deepEqual([await marked(), (await said()).sort()], [['A container is a process.', 'A layer is a folder.'], ['mine', 'on a neighbour']]);
    });

    test('does not choose between equal words', async () => {
      const twice = PAGE.replace('A registry stores images.', 'A container is a process.');
      await start(twice);
      await comment('A container is', 'mine');
      await reload();
      assert.deepEqual(await marked(), ['A container is a process.']);
      await reload(withNewFirst(twice));
      assert.deepEqual([await marked(), await counter(), (await found('mine')).changed], [[], '1', true]);
    });

    test('stays in its section when a copy of its words comes in another one, and does not take the copy after the first place is gone', async () => {
      const words = '<p>A container is a process.</p>', copied = PAGE.replace('<p id="end">', `${words}<p id="end">`);
      await comment('A container is', 'mine');
      await reload(copied);
      assert.deepEqual([await marked(), await run("[...document.querySelectorAll('main p')].filter((p) => p.textContent === 'A container is a process.').map((p) => [...document.querySelectorAll('.nw-tag.on')].some((b) => b._t === p))")], [['A container is a process.'], [true, false]]);
      await reload(copied.replace(words, '<p>Gone.</p>'));
      assert.deepEqual([await marked(), await counter(), (await found('mine')).changed], [[], '1', true]);
    });

    describe('on one of several equal links', () => {
      const row = (id, rest) => `<tr id="${id}"><td>${id}</td><td>${rest}</td></tr>`;
      const link = (to, words = 'on the map') => `<a href="#${to}">${words}</a>`;
      const glossary = (...rows) => pageOf('Words', `<table id="terms"><tr><th>Name</th><th>What</th></tr>${rows.join('')}</table><table id="more"><tr><th>Name</th><th>What</th></tr><tr><td>A</td><td>B</td></tr></table>`, { course: false });
      const POD = row('pod', `${link('intro')} or ${link('node', 'a node')}`), NODE = row('node', `${link('end')} or ${link('node', 'a node')}`);
      const place = () => run("[...document.querySelectorAll('.nw-tag.on')].map((b) => [b._t.closest('[id]').id, b._t.getAttribute('href')].join(' '))");

      test('stays there when a paragraph comes before it, also when the address is equal too', async () => {
        await start(glossary(POD, NODE));
        await commentAt('#node a[href="#end"]', 'by address');
        await commentAt('#node a[href="#node"]', 'by block');
        await commentAt('#more tr', 'header');
        await reload(withTop(glossary(POD, NODE)));
        assert.deepEqual([(await place()).sort(), (await found('by block')).source], [['more ', 'node #end', 'node #node'], 'Source: `<a href="#node">a node</a>`, number 2 of 2, in `id="node"`']);
      });

      test('follows its address into another block', async () => {
        await start(glossary(POD, NODE));
        await commentAt('#node a[href="#end"]', 'mine');
        await reload(glossary(row('pod', `${link('intro')} and ${link('end')}`), row('node', 'A machine.')));
        assert.deepEqual(await place(), ['pod #end']);
      });

      test('has no mark when the link is gone, and none of the others gets it', async () => {
        await start(glossary(POD, NODE));
        await commentAt('#node a[href="#node"]', 'mine');
        await reload(glossary(POD, row('node', link('end'))));
        assert.deepEqual([await place(), await counter(), (await found('mine')).changed], [[], '1', true]);
        await reload(glossary(POD, row('node', `${link('end')}.`)));
        assert.deepEqual([await place(), await counter()], [[], '1']);
      });

      test('has no mark when a second one comes into its block', async () => {
        await start(glossary(POD, NODE));
        await commentAt('#node a[href="#node"]', 'mine');
        await reload(glossary(POD, row('node', `${link('node', 'a node')}, ${link('end')} or ${link('node', 'a node')}`)));
        assert.deepEqual([await place(), (await found('mine')).source], [[], 'Source: `<a href="#node">a node</a>`, number 2 of 2, in `id="node"`']);
      });

      test('a link with its own words stays when only its address changes', async () => {
        await start(glossary(POD, row('node', link('end', 'the end'))));
        await commentAt('#node a', 'mine');
        await reload(glossary(POD, row('node', link('intro', 'the end'))));
        assert.deepEqual(await place(), ['node #intro']);
      });
    });

    test('a phrase that was one of two equal ones in a block with an id does not go to the other one', async () => {
      const two = PAGE.replace('An image keeps files, and a layer keeps files too.', 'An image keeps files. Here layers keep files');
      await start(two);
      await takePhrase('files', 'es. Here');
      await type('first');
      await press('Enter');
      assert.match((await remarkWith('first')).lines[0], /phrase “files”, 1 of 2 there$/);
      await reload(two.replace('An image keeps files.', 'An image keeps data.'));
      assert.deepEqual([await marked(), await counter(), (await found('first')).changed], [[], '1', true]);
    });

    test('does not take the twin of a place that is gone', async () => {
      const twice = PAGE.replace('A registry stores images.', 'A container is a process.');
      await start(twice);
      await comment('A container is', 'mine');
      await reload(twice.replace('<p>A container is a process.</p>', ''));
      assert.deepEqual([await marked(), await counter(), (await found('mine')).changed], [[], '1', true]);
    });

    test('on a block with an id stays when the agent corrects the block', async () => {
      const ids = ['part', 'drawn', 'rows', 'sample', 'lines', 'boxes', 'calls', 'states', 'stack'];
      const blocks = (word) => pageOf('Blocks', `<p>Text.</p><h2 id="part">Part ${word}</h2><p>More.</p>${drawing(word, ' id="drawn"')}<table id="rows"><tr><td>${word}</td></tr><tr><td>Row</td></tr></table><doc-example id="sample" label="${word}"><p>${word}</p></doc-example>${code(word, [`echo ${word}`], ' id="lines"')}${flow(word, ' id="boxes"')}
<doc-seq id="calls" label="${word}"><script type="text/plain">\nparticipants: cli "docker", eng "Engine"\ncli -> eng : ${word}\n</script></doc-seq>
<doc-machine id="states" name="run" label="${word}"><script type="text/plain">\nmachine run initial off\nstate off\nstate on final\noff -start-> on : ${word}\n</script></doc-machine>
<doc-calls id="stack" title="${word}"><script type="text/plain">\n  main()\n+   ${word}()\n</script></doc-calls>`, { course: false });
      const WHOLE = "[...document.querySelectorAll('.nw-tag.on')].map((b) => b._t.id || b._t.querySelector(':scope > table')?.id || b._t.closest('[id]').id)";
      await start(blocks('first'));
      for (const id of ids) await commentAt(id === 'rows' ? '.table-wrap' : `#${id}`, id);
      assert.deepEqual((await run(WHOLE)).sort(), [...ids].sort());
      await reload(blocks('second').replace('<p>Text.</p>', `<p>Text.</p>${INSERTED}<table id="before"><tr><td>New</td></tr></table>`));
      assert.deepEqual([(await run(WHOLE)).sort(), (await said()).sort()], [[...ids].sort(), [...ids].sort()]);
    });

    test('on a row of a tree, a mock, a call, a concept or a question follows its words when another block comes before it', async () => {
      const made = (word) => `<doc-tree title="${word} files"><script type="text/plain">\n${word}/\n  ${word}.txt   # ${word} note\n</script></doc-tree><doc-mock w="300" label="${word} screen"><template><p data-comment="${word} text">${word} text</p></template></doc-mock><doc-calls title="${word} stack"><script type="text/plain">\n  ${word}Main()\n+   ${word}Save()\n</script></doc-calls><doc-plan open="1"><doc-claim><p><b>${word}</b> is a concept.</p><p>${word} body.</p></doc-claim></doc-plan><doc-ask><p>${word} question?</p><label><input type="radio" name="${word}" value="a" checked> ${word} answer</label></doc-ask>`;
      const blocks = (...some) => pageOf('Blocks', `<p>Text.</p>${some.map(made).join('')}`, { course: false });
      await start(blocks('old'));
      await commentAt('doc-mock [tabindex]', 'the mock');
      for (const words of ['old/', 'oldMain', ' is a concept', 'old question']) await comment(words, words);
      const MARKS = "[...document.querySelectorAll('.nw-tag.on')].map((b) => [b._t.dataset.nwT.split(':')[0], (b._t.getAttribute('label') ?? b._t.textContent).replace(/\\s+/g, ' ').trim()])", marks = await run(MARKS);
      assert.deepEqual(marks.map(([kind]) => kind).sort(), ['ask', 'calls', 'claim', 'mock', 'tree']);
      await reload(blocks('new', 'old'));
      assert.deepEqual([(await run(MARKS)).sort(), (await said()).length], [marks.sort(), 5]);
    });

    test('follows a block that got an id, and its source names the id', async () => {
      await comment('One host', 'drawing');
      await comment('Storage', 'section');
      await comment('A container is', 'paragraph');
      await reload(withNewFirst(PAGE).replace('<figure>', '<figure id="one-host">').replace('<h2>Storage', '<h2 id="storage">Storage').replace('<p>A container', '<p id="process">A container'));
      assert.deepEqual([(await found('drawing')).source, (await found('section')).source, (await found('paragraph')).source], ['Source: `id="one-host"`', 'Source: `id="storage"`', 'Source: `id="process"`']);
      assert.equal((await marked()).length, 3);
    });

    test('on a section with no id stays with its heading when a section comes before it', async () => {
      await comment('Storage', 'section');
      await reload(PAGE.replace('<h2>Storage', '<h2>Network</h2><p>Ports.</p><h2>Storage'));
      assert.match((await marked())[0], /Storage/);
      assert.match((await remarkWith('section')).lines[0], /§2 Storage/);
    });

    test('a phrase and a group follow their paragraphs, and a phrase stays when other words of its paragraph change', async () => {
      await wrote['a phrase'].make();
      await reload(CORRECTED);
      assert.deepEqual([await marked(), await run("document.querySelector('.nw-phrase').parentElement.textContent")], [['container is a'], 'A container is a process.']);
      await reload(CORRECTED.replace('A container is a process.', 'Here a container is a process of Linux.'));
      assert.equal(await run("document.querySelector('.nw-phrase')?.parentElement.textContent"), 'Here a container is a process of Linux.');
      assert.equal((await found('sent')).changed, true);
      await start(PAGE);
      await wrote['a group'].make();
      await reload(CORRECTED);
      assert.deepEqual(await run("JSON.parse(document.querySelector('.nw-group').dataset.nwT.slice(3)).map((key) => document.querySelector(`[data-nw-t=\"${key}\"]`).textContent)"), ['A container is a process.', 'A registry stores images.']);
    });

    test('a phrase that other paragraphs have too gets no mark on them when its own paragraph changes', async () => {
      const shared = PAGE.replace('A registry stores images.', 'Its record describes them.').replace('A volume stays', 'A record of a volume stays');
      await start(shared);
      await takePhrase('record describes', ' describes');
      await type('mine');
      await press('Enter');
      const before = (await remarkWith('mine')).lines;
      await reload(shared.replace('Its record describes', 'Its object describes'));
      const now = (await remarkWith('mine')).lines;
      assert.deepEqual([await marked(), now.filter((line) => !line.startsWith('Status')), now.includes(status)], [[], before, true]);
    });

    test('two remarks on the same words in two paragraphs stay two, also after a second correction', async () => {
      const shared = PAGE.replace('A layer is a folder.', 'Zebra keeps data.').replace('A registry stores images.', 'Zebra is here.');
      await start(shared);
      for (const [rest, text] of [[' keeps data', 'first'], [' is here', 'second']]) {
        await takePhrase(`Zebra${rest}`, rest);
        await type(text);
        await press('Enter');
      }
      const before = (await remarkWith('first')).lines;
      for (const html of [shared.replace('Zebra keeps', 'Horse keeps'), shared.replace('Zebra keeps', 'Horse keeps').replace('The last words.', 'The very last words.')]) {
        await reload(html);
        const now = (await remarkWith('first')).lines;
        assert.deepEqual([(await said()).sort(), await counter(), (await marked()).length, now.filter((line) => line !== status), now.includes(status)], [['first', 'second'], '2', 1, before, true]);
      }
    });

    test('a phrase whose words were gone for one correction gets its mark back when they return in a changed paragraph', async () => {
      await wrote['a phrase'].make();
      await reload(PAGE.replace('A container is a process.', 'A container was a process.'));
      assert.deepEqual([await marked(), (await found('sent')).changed], [[], true]);
      await reload(PAGE.replace('A container is a process.', 'Here a container is a process of Linux.'));
      assert.deepEqual([await marked(), (await found('sent')).changed], [['container is a'], true]);
    });

    test('a phrase that repeats in a changed paragraph gets no mark on other words', async () => {
      const twice = PAGE.replace('An image keeps files, and a layer keeps files too.', 'An image keeps files.');
      await start(twice);
      await takePhrase('files.', '.');
      await type('mine');
      await press('Enter');
      await reload(twice.replace('An image keeps files.', 'Two files. An image keeps files.'));
      assert.deepEqual([await marked(), (await found('mine')).changed], [[], true]);
    });

    test('a box of a diagram and a line of code follow their block when another block comes before it', async () => {
      const blocks = pageOf('Blocks', `<p>Text.</p>${flow('The run')}${code('start.sh', ['docker pull api', 'docker run api'])}`, { course: false });
      await start(blocks);
      await comment('Container', 'box');
      await comment('run api', 'line');
      await reload(blocks.replace('<p>Text.</p>', `<p>Text.</p>${flow('The stop')}${code('stop.sh', ['docker stop api', 'docker rm api'])}`));
      assert.deepEqual((await run("[...document.querySelectorAll('.nw-tag.on')].map((b) => [b._t.closest('doc-flow, doc-code').getAttribute('label') ?? b._t.closest('doc-code').getAttribute('title'), b._t.textContent.replace(/\\s+/g, ' ').trim()])")).map(([block]) => block), ['The run', 'start.sh']);
      assert.match((await remarkWith('line')).lines[0], /start\.sh:L2/);
    });
  });
});
