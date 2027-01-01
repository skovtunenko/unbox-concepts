import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { open } from './browser.mjs';
import { landed, smallMapSettled, until as untilIn } from './browser.mjs';
import { partNames, partsFolder } from '../page/build.mjs';
import { skip } from './chrome-starts.mjs';
import { discard, skill, workspace } from './workspace.mjs';

const SETTLED_MS = 120;
const LANDED_MS = 300;
const WIDE = [1440, 900], NARROW = [360, 740], SMALLEST = [320, 640];
const LESSON = 'lessons/0001-image.html', MAP = 'reference/concepts.html', GLOSSARY = 'reference/glossary.html', CHECK = 'lessons/0001-image-check.html';
const COURSE = ['Concept map', 'Glossary', '01 Image', 'Self-check 01'];
const js = (value) => JSON.stringify(value);
const LINKED_BLOCKS = `<p>${'Text before the machine. '.repeat(60)}</p>
<doc-machine id="life" name="ctr" label="One container" caption="Tap a state: its command and its part light up."><script type="text/plain">
machine ctr initial created
state created seq 1 code run.sh:1 node disk  # No process yet.
state running seq 2 code run.sh:2 node proc final  # The process runs.
created -start-> running : start
</script></doc-machine>
<doc-seq label="The commands" caption="One command changes one state."><script type="text/plain">
participants: cli "docker", eng "Engine"
cli -> eng : create
cli -> eng : start
</script></doc-seq>
<p>${'Text between the blocks. '.repeat(200)}</p>
<doc-code title="run.sh" lang="sh"><script type="text/plain">
docker create --name api api:1.4.0
docker start api
</script></doc-code>
<doc-flow label="The host" caption="What exists."><script type="text/plain">
disk = Files
proc = Process
proc -> disk : writes
</script></doc-flow>`;
const LIVE_BLOCKS = `<doc-machine name="job"><script type="text/plain">
machine job initial waiting
state waiting code steps.go:2
state working final
waiting -start-> working
trace all: start
</script></doc-machine>
<doc-code file="steps.go"><script type="text/plain">
/* The first line of a comment
   and the return on its second line. */
return run()
</script></doc-code>
<doc-code id="request" lang="http"><script type="text/plain">
GET / HTTP/1.1
Host: example.com
Accept: */*
</script></doc-code>
<doc-ask id="replay"><p>Which way?</p><label><input type="radio" name="replay" value="all" data-play="job.all" checked> All steps</label><label><input type="radio" name="replay" value="none"> No step</label></doc-ask>
<doc-plan><doc-claim id="calls-of-run"><p><b>Calls</b> of the program.</p><doc-calls><script type="text/plain">
run()  steps.go:3
</script><script type="text/plain" data-excerpt="steps.go:3" data-start="3">run()</script></doc-calls><doc-claim id="code-of-run" at="steps.go:3"><p><b>Code</b> of the call.</p></doc-claim></doc-claim></doc-plan>
<doc-calls id="touching" files><script type="text/plain">
~ serve()  @ serve.go:1
+   **fresh()**  @ fresh.go:1
+   log()  @ log.go:3
</script><script type="text/plain" data-excerpt="log.go:3" data-start="1">
 * and the return of the caller
 */
return log()</script></doc-calls>`;

const MENU_AT_THE_LEFT = /\.nw-toc\.rail|\.nw-theme\.rail|\.nw-toc-btn|\.has-toc|\.nw-mini\b/;
const mediaRules = (css) => [...css.matchAll(/@media([^{]+)\{((?:[^{}]|\{[^{}]*\})*)\}/g)].map(([, query, rules]) => ({ query, rules }));
const widthsIn = (query, edge) => [...query.matchAll(new RegExp(`\\(${edge}-width: (\\d+)px\\)`, 'g'))].map(([, px]) => +px);

test('the width at which the menu stands at the left is one value in each rule of the stylesheet and in the script', () => {
  const ofTheMenu = mediaRules(readFileSync(join(skill, 'assets/page.css'), 'utf8')).filter(({ rules }) => MENU_AT_THE_LEFT.test(rules));
  const from = ofTheMenu.flatMap(({ query }) => widthsIn(query, 'min')), upTo = ofTheMenu.flatMap(({ query }) => widthsIn(query, 'max'));
  const inTheScript = widthsIn(readFileSync(join(skill, 'assets/page.js'), 'utf8').match(/^const MINI_FITS = '([^']+)';$/m)[1], 'min');
  assert.ok(from.length >= 6 && upTo.length >= 1 && inTheScript.length === 1, JSON.stringify({ from, upTo, inTheScript }));
  assert.deepEqual([...new Set([...from, ...inTheScript])], [inTheScript[0]]);
  assert.deepEqual([...new Set(upTo)], [inTheScript[0] - 1]);
});

test('no part of the stylesheet has a breakpoint of a width beside the menu that the test of its one value does not see', () => {
  const near = partNames('css').flatMap((name) => mediaRules(readFileSync(join(partsFolder('css'), name), 'utf8')).filter(({ query }) => [...widthsIn(query, 'min'), ...widthsIn(query, 'max')].some((px) => px >= 1100 && px <= 1500)).map(({ rules }) => [name, MENU_AT_THE_LEFT.test(rules)]));
  assert.deepEqual(near.filter(([, seen]) => !seen), []);
});

describe('navigation of a course', { skip }, () => {
  let folder, page;
  const run = (code) => page.run(code);
  const urlOf = (file) => pathToFileURL(folder).href + '/' + file;
  const ready = async () => { await landed(page, 'the next page'); await smallMapSettled(page); await page.passes(LANDED_MS); };
  const load = async (file, [width, height] = WIDE) => {
    await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await run('try { localStorage.clear(); Storage.prototype.setItem = () => {}; } catch {} window.stale = true'); await page.send('Page.navigate', { url: urlOf(file) }); await ready(); await page.send('Page.resetNavigationHistory');
  };
  const click = async (selector) => {
    const [x, y] = await run(`(() => { const e = document.querySelector(${js(selector)}); const r = e.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) e.scrollIntoView({ block: 'center' }); const q = e.getClientRects()[0]; return [q.left + Math.min(12, q.width / 2), q.top + q.height / 2]; })()`);
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, ...(type !== 'mouseMoved' && { button: 'left', clickCount: 1 }) });
    await page.passes(SETTLED_MS);
  };
  const unlessThePageLeft = (error) => { if (error.message !== 'Inspected target navigated or closed') throw error; };
  const leave = async (act) => { await run('window.stale = true'); await act().catch(unlessThePageLeft); await ready(); };
  const afterTheAnswer = (move) => run(`setTimeout(() => ${move}, 0)`);
  const back = () => afterTheAnswer('history.back()'), forward = () => afterTheAnswer('history.forward()');
  const step = async (act) => { await act(); await page.passes(LANDED_MS); };
  const entries = async () => { const { currentIndex, entries: list } = await page.send('Page.getNavigationHistory'); return { at: currentIndex, count: list.length }; };
  const here = async () => (await run('location.href')).replace(pathToFileURL(folder).href + '/', '').replace(/^.*\/(?=(lessons|reference)\/)/, '');
  const inView = (id) => run(`(() => { const r = (document.querySelector('#' + ${js(id)} + ' > .pl-row') || document.getElementById(${js(id)})).getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight; })()`);
  const isOpen = (id) => run(`(() => { for (let c = document.getElementById(${js(id)}); c; c = c.parentElement.closest('doc-claim')) if (!c.classList.contains('open')) return false; return true; })()`);
  const focusedIn = () => run("document.activeElement.id || document.activeElement.closest('doc-claim')?.id || document.activeElement.tagName");
  const links = (selector) => run(`[...document.querySelectorAll(${js(selector)})].filter((a) => a.getClientRects().length).map((a) => a.textContent.trim())`);
  const contentsLink = (id) => `.nw-toc.rail a[href="#${id}"]`;
  const courseLink = (text) => run(`(() => { const a = [...document.querySelectorAll('.nw-course a')].find((x) => x.getClientRects().length && x.textContent.trim() === ${js(text)}); a.id = 'picked'; return '#picked'; })()`);

  before(async () => {
    folder = workspace('navigation-');
    const lesson = readFileSync(join(folder, LESSON), 'utf8');
    const many = Array.from({ length: 20 }, (_, i) => String(i + 1).padStart(2, '0')).flatMap((n) => [[`lessons/00${n}-x.html`, n + ' · Lesson'], [`lessons/00${n}-x-check.html`, 'Self-check ' + n]]);
    mkdirSync(join(folder, 'big'));
    writeFileSync(join(folder, 'big/course.js'), 'window.TOPIC = "Docker"; window.COURSE = ' + js([[MAP, 'Concept map'], [GLOSSARY, 'Glossary'], ...many]) + ';');
    writeFileSync(join(folder, 'lessons/0015-x.html'), lesson.replace('assets/course.js', 'big/course.js')); writeFileSync(join(folder, 'lessons/headings.html'), lesson.replace('assets/course.js', 'big/course.js').replace('</main>', Array.from({ length: 40 }, (_, i) => `<h2 id="part-${i}">Part ${i}</h2><p style="height:300px">Text.</p><p id="end-${i}">The end of part ${i}.</p>`).join('') + '</main>'));
    for (const n of [16, 17]) writeFileSync(join(folder, `lessons/00${n}-x.html`), lesson.replace('assets/course.js', 'big/course.js').replace('</main>', '<h2>One</h2><p>Text.</p><h2>Two</h2><p>Text.</p></main>'));
    writeFileSync(join(folder, 'lessons/folds.html'), lesson.replace(/<doc-plan>[\s\S]*<\/doc-plan>/, '<doc-plan><doc-claim id="one"><p><b>One</b> is first.</p><details id="fold"><summary>More</summary><p>Detail.</p></details></doc-claim></doc-plan>'));
    writeFileSync(join(folder, 'lessons/linked.html'), lesson.replace(/<doc-plan>[\s\S]*<\/doc-plan>/, () => LINKED_BLOCKS));
    writeFileSync(join(folder, 'lessons/live.html'), lesson.replace(/<doc-plan>[\s\S]*<\/doc-plan>/, () => LIVE_BLOCKS));
    writeFileSync(join(folder, 'lessons/cyrillic.html'), lesson.replaceAll('"image-layers"', '"слои"'));
    page = await open(urlOf(LESSON), folder, 'document.documentElement.dataset.nwReady', WIDE.join());
  });
  after(async () => { await page?.close(); discard(folder); });

  describe('the course links', () => {
    for (const [file, current] of [[LESSON, '01 Image'], [MAP, 'Concept map'], [GLOSSARY, 'Glossary'], [CHECK, 'Self-check 01']]) {
      test(`${file} has them in the rail on a wide screen, in the order of the manifest, with itself marked`, async () => {
        await load(file); assert.deepEqual(await links('.nw-toc.rail .nw-course a'), COURSE); assert.deepEqual(await links('.nw-toc.rail [aria-current="page"]'), [current]); assert.equal(await run("getComputedStyle(document.querySelector('.nw-toc-btn')).display"), 'none');
      });
      test(`${file} has them in the menu on a narrow screen, and no rail`, async () => {
        await load(file, NARROW); assert.deepEqual(await links('.nw-toc.rail a'), []); await click('.nw-toc-btn');
        assert.deepEqual(await links('.nw-sheet .nw-course a'), COURSE); assert.deepEqual(await links('.nw-sheet [aria-current="page"]'), [current]);
      });
    }

    test('the mark of the current page is a shape, not only a color', async () => {
      await load(GLOSSARY); const look = (selector) => run(`(() => { const a = document.querySelector(${js(selector)}); const s = getComputedStyle(a, '::after'); return s.content === 'none' ? 0 : parseFloat(s.width) * parseFloat(s.height); })()`);
      assert.ok(await look('.nw-course a[aria-current]') > 0); assert.equal(await look('.nw-course a:not([aria-current])'), 0);
    });

    test('they are larger and heavier than the contents, and stand above them', async () => {
      await load(GLOSSARY); assert.deepEqual(await links('.nw-toc.rail a[href^="#"]'), ['B.1 Image', 'B.2 Container']);
      const look = (selector) => run(`(() => { const a = document.querySelector(${js(selector)}); const s = getComputedStyle(a); return { size: parseFloat(s.fontSize), weight: +s.fontWeight, top: a.getBoundingClientRect().top }; })()`);
      const [course, contents] = [await look('.nw-course a:not([aria-current])'), await look('.nw-toc.rail a[href="#term-container"]')]; assert.ok(course.size > contents.size && course.weight > contents.weight && course.top < contents.top, js({ course, contents }));
    });

    test('the title over them is the topic of the course', async () => {
      await load(LESSON); assert.equal(await run("document.querySelector('.nw-toc.rail .nw-course > .ttl').textContent"), 'Docker'); assert.equal(await run("document.querySelector('.nw-toc.rail .nw-course').getAttribute('aria-label')"), 'Docker');
    });

    test('each lesson is a stop with its number, and one line joins the first stop with the last one', async () => {
      const line = (box) => run(`(() => { const links = [...document.querySelectorAll('${box} .nw-course .nw-list a')], middle = (r) => r.top + r.height / 2; const parts = links.map((a) => { const s = getComputedStyle(a, '::before'), r = a.getBoundingClientRect(); return s.content === 'none' || s.display === 'none' ? null : { from: r.top + parseFloat(s.top), to: r.bottom - parseFloat(s.bottom) }; }).filter(Boolean); const stops = links.flatMap((a) => [...a.querySelectorAll('.nw-stop')]).map((stop) => middle(stop.getBoundingClientRect())); return { numbers: links.flatMap((a) => [...a.querySelectorAll('.nw-stop')].map((stop) => stop.textContent)), starts: Math.abs(parts[0]?.from - stops[0]), ends: Math.abs(parts.at(-1)?.to - stops.at(-1)), gaps: parts.slice(1).filter((part, i) => part.from > parts[i].to + .5).length, parts: parts.length }; })()`);
      for (const [size, box] of [[WIDE, '.nw-toc.rail'], [NARROW, '.nw-sheet']]) {
        await load('lessons/0015-x.html', size); if (size === NARROW) { await click('.nw-toc-btn'); await page.passes(SETTLED_MS); }
        const { numbers, starts, ends, gaps, parts } = await line(box);
        assert.deepEqual(numbers, Array.from({ length: 20 }, (_, i) => String(i + 1).padStart(2, '0'))); assert.ok(starts <= 1 && ends <= 1, js({ starts, ends })); assert.equal(gaps, 0); assert.equal(parts, 39);
      }
      await load(LESSON); assert.equal((await line('.nw-toc.rail')).parts, 0, 'one lesson has no line');
    });

    test('the contents under them name each concept of a lesson with its number', async () => {
      await load(LESSON); assert.deepEqual(await links('.nw-toc.rail .nw-contents a.concept'), ['1 Dockerfile', '2 Image', '3 Container', '4 Registry']);
    });

    test('they stand at the same place on each page', async () => {
      const place = () => run("[...document.querySelectorAll('.nw-toc.rail .nw-course a')].map((a) => { const r = a.getBoundingClientRect(); return [r.left, r.top, r.height]; }).join()");
      await load(LESSON); const first = await place(); assert.ok(first); for (const file of [MAP, GLOSSARY]) { await load(file); assert.equal(await place(), first, file); }
    });
  });

  describe('the two lists of the menu', () => {
    const panes = (box = '.nw-toc.rail') => run(`(() => { const of = (name) => { const p = document.querySelector('${box} .' + name), list = p.querySelector('.nw-list'), r = p.getBoundingClientRect(), a = p.querySelector('[aria-current], .on'), q = a?.getBoundingClientRect(), l = list.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, height: r.height, scrolls: list.scrollHeight > list.clientHeight + 1, current: !a || !list.contains(a) || (q.top >= l.top && q.bottom <= l.bottom) }; }; return { course: of('nw-course'), contents: of('nw-contents'), pinned: [...document.querySelectorAll('${box} .nw-course > a')].map((a) => a.textContent), foot: document.querySelector('${box} .nw-mini:not(.nw-mini-away, [hidden])')?.getBoundingClientRect().top ?? document.querySelector('${box}').getBoundingClientRect().bottom }; })()`);

    test('a short list takes what it needs and the long one takes the rest, inside the screen', async () => {
      await load('lessons/0015-x.html'); const { course, contents, pinned, foot } = await panes(); assert.equal(course.scrolls, true); assert.equal(contents.scrolls, false); assert.ok(course.height > contents.height && foot <= WIDE[1] && Math.abs(contents.bottom - foot) <= 1 && contents.top >= course.bottom, js({ course, contents, foot }));
      assert.equal(course.current, true, 'the current lesson is not in view'); assert.deepEqual(pinned, ['Concept map', 'Glossary']);
    });

    test('two long lists take a half each, and the contents follow the reading', async () => {
      await load('lessons/headings.html'); const { course, contents } = await panes(); assert.ok(course.scrolls && contents.scrolls); assert.ok(Math.abs(course.height - contents.height) < 20, js({ course, contents }));
      await run("document.querySelector('#part-30').scrollIntoView()"); await page.passes(LANDED_MS); assert.equal(await run("document.querySelector('.nw-contents .on').lastChild.data"), 'Part 30'); assert.equal((await panes()).contents.current, true);
    });

    test('two short lists leave the rest of the screen empty and scroll nothing', async () => {
      await load(LESSON); const { course, contents } = await panes(); assert.ok(!course.scrolls && !contents.scrolls && contents.bottom < 700, js({ course, contents }));
    });

    test('a list fades only at the edge that hides more', async () => {
      await load('lessons/headings.html'); const edges = () => run("[...document.querySelector('.nw-toc.rail .nw-contents .nw-list').classList].filter((c) => c.startsWith('more')).sort().join()"); assert.equal(await edges(), 'more-down');
      await run("document.querySelector('.nw-toc.rail .nw-contents .nw-list').scrollTop = 200"); await page.passes(SETTLED_MS); assert.equal(await edges(), 'more-down,more-up'); await run("document.querySelector('.nw-toc.rail .nw-contents .nw-list').scrollTop = 1e6"); await page.passes(SETTLED_MS); assert.equal(await edges(), 'more-up');
    });

    test('the menu of a narrow screen has the same two lists, inside the screen', async () => {
      await load('lessons/headings.html', NARROW); await click('.nw-toc-btn'); await page.passes(SETTLED_MS); const { course, contents } = await panes('.nw-sheet'); assert.ok(course.scrolls && contents.scrolls && course.height > 150 && contents.height > 150 && contents.bottom <= NARROW[1], js({ course, contents }));
      await load(LESSON, NARROW); await click('.nw-toc-btn'); await page.passes(SETTLED_MS); const short = await panes('.nw-sheet'); assert.ok(short.course.height > 150 && short.contents.height > 100 && short.contents.bottom <= NARROW[1], js(short));
    });

    const marked = () => run("document.querySelector('.nw-toc.rail .nw-contents a.on')?.lastChild.data ?? null");
    const lastHeadingOverTheReadingLine = () => run("[...document.querySelectorAll('main h2')].filter((heading) => heading.getBoundingClientRect().top <= innerHeight * 0.3).pop().dataset.title");

    test('the contents mark the section of the place that a jump lands in, also when the heading of the section is above the screen', async () => {
      await load('lessons/headings.html'); await step(() => run("location.hash = '#end-20'"));
      assert.ok(await run("document.querySelector('#part-20').getBoundingClientRect().bottom < 0")); assert.equal(await marked(), 'Part 20'); assert.equal((await panes()).contents.current, true);
      await step(() => run("location.hash = '#end-7'")); assert.equal(await marked(), 'Part 7');
      await step(back); assert.equal(await marked(), 'Part 20');
      await step(() => run('scrollBy(0, 400)')); assert.equal(await run("document.querySelector('#end-20').getBoundingClientRect().bottom < 0"), true); assert.equal(await marked(), await lastHeadingOverTheReadingLine()); assert.notEqual(await marked(), 'Part 20');
    });

    test('at the end of the page the contents mark the last section on the screen, or the section of the place that the reader jumped to', async () => {
      const atTheEnd = () => run('scrollY + innerHeight >= document.documentElement.scrollHeight - 2');
      await load('lessons/headings.html'); await step(() => run('scrollTo(0, document.documentElement.scrollHeight)'));
      assert.equal(await atTheEnd(), true); assert.equal(await marked(), 'Part 39');
      await step(() => run("location.hash = '#end-38'")); assert.equal(await atTheEnd(), true); assert.equal(await marked(), 'Part 38');
      await step(() => run('scrollBy(0, -1500)')); assert.equal(await atTheEnd(), false); assert.equal(await marked(), await lastHeadingOverTheReadingLine());
    });

    test('before the first section reaches the reading line the contents mark it while it is on the screen, and nothing before that', async () => {
      await load('lessons/headings.html'); const top = () => run("document.querySelector('#dockerfile').getBoundingClientRect().top / innerHeight");
      assert.ok(await top() > 0.3 && await top() < 1, String(await top())); assert.equal(await marked(), 'Dockerfile');
      await run("document.querySelector('main').style.paddingTop = '2000px'"); await page.passes(SETTLED_MS); assert.ok(await top() > 1); assert.equal(await marked(), null);
    });

    test('each section has an address that no other section of the course has: the lesson or the letter of the page, then the section', async () => {
      const addresses = [];
      for (const file of [MAP, GLOSSARY, LESSON, 'lessons/0016-x.html', 'lessons/0017-x.html', CHECK]) { await load(file); addresses.push(...await run("[...document.querySelectorAll('main h2 > .sec-n')].map((n) => n.textContent)")); }
      assert.ok(addresses.includes('§B.1') && addresses.includes('§16.2') && addresses.includes('§17.2'), js(addresses)); assert.equal(new Set(addresses).size, addresses.length, js(addresses));
    });

    test('a self-check stands under its lesson', async () => { await load(LESSON); assert.deepEqual(await links('.nw-toc.rail .nw-course a.sub'), ['Self-check 01']); });
  });

  describe('a window over the page', () => {
    const behind = () => run("[...document.body.children].filter((part) => !part.classList.contains('nw-sheet-bg')).map((part) => part.inert)");
    test('the menu of a narrow screen is a modal dialog with the name of its title, the page behind it takes no pointer and no focus, and both come back when it closes', async () => {
      await load(LESSON, NARROW); await click('.nw-toc-btn');
      assert.deepEqual(await run("(() => { const sheet = document.querySelector('.nw-sheet'); return [sheet.getAttribute('role'), sheet.getAttribute('aria-modal'), document.getElementById(sheet.getAttribute('aria-labelledby')).textContent, getComputedStyle(sheet.querySelector('.body')).overscrollBehaviorY]; })()"), ['dialog', 'true', 'Menu', 'contain']);
      const parts = await behind(); assert.ok(parts.length > 3 && parts.every(Boolean), js(parts));
      await page.keys('<Esc>'); await page.passes(SETTLED_MS);
      assert.equal(await run("document.querySelector('.nw-sheet')"), null); assert.ok((await behind()).every((inert) => !inert)); assert.equal(await run("document.activeElement.className"), 'nw-toc-btn');
    });
    test('the response is a modal dialog too, and a jump from it gives the page back', async () => {
      await load(LESSON); await click('.nw-respond');
      assert.deepEqual(await run("(() => { const sheet = document.querySelector('.nw-sheet'); return [sheet.getAttribute('aria-modal'), document.getElementById(sheet.getAttribute('aria-labelledby')).textContent]; })()"), ['true', 'Your response']);
      assert.ok((await behind()).every(Boolean)); await click('.nw-askrow'); await page.passes(SETTLED_MS);
      assert.equal(await run("document.querySelector('.nw-sheet')"), null); assert.ok((await behind()).every((inert) => !inert));
    });
    test('the link beside a heading of a section says in its name where it leads', async () => {
      await load(GLOSSARY); assert.deepEqual(await run("[...document.querySelectorAll('main h2 .anchor')].map((a) => [a.textContent, a.getAttribute('aria-label'), a.getAttribute('href')])"), [['#', 'Link to the section Image', '#term-image'], ['#', 'Link to the section Container', '#term-container']]);
    });
  });

  describe('the left margin of the page beside the menu', () => {
    const shown = "document.querySelector('.nw-plus.show')?.getBoundingClientRect().left ?? null";
    const plusOf = async (selector) => {
      const [x, y] = await run(`(() => { const e = document.querySelector(${js(selector)}); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.left + Math.min(60, r.width / 2), r.top + Math.min(12, r.height / 2)]; })()`);
      for (const at of [[x + 3, y + 3], [x, y]]) await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] });
      assert.ok(await untilIn(page, `(${shown}) !== null`), selector); await page.passes(SETTLED_MS);
      return run(shown);
    };
    for (const width of [1180, 1200, 1230, 1280, 1290, 1440]) test(`at ${width} px the menu stands at the left, and the + of a heading and of a paragraph stand clear of it, with no scroll sideways`, async () => {
      await load('lessons/headings.html', [width, 900]);
      const menuEnds = await run("(() => { const rail = document.querySelector('.nw-toc.rail'); return getComputedStyle(rail).display === 'none' ? null : rail.getBoundingClientRect().right; })()");
      assert.ok(menuEnds > 0, 'no menu at the left');
      const marks = { heading: await plusOf('#part-3'), paragraph: await plusOf('#end-3') };
      for (const [what, left] of Object.entries(marks)) assert.ok(left >= menuEnds, `${what} at ${left}, the menu ends at ${menuEnds}`);
      assert.equal(await run('document.documentElement.scrollWidth <= innerWidth'), true);
    });
    test('a system that always shows a wide scroll bar takes nothing from that margin', async () => {
      await load('lessons/headings.html', [1180, 900]); await page.send('Emulation.setScrollbarsHidden', { hidden: false });
      await run("document.head.insertAdjacentHTML('beforeend', '<style>html::-webkit-scrollbar { width: 15px; } html::-webkit-scrollbar-thumb { background: gray; }</style>')"); await page.passes(SETTLED_MS);
      assert.equal(await run('innerWidth - document.documentElement.clientWidth'), 15);
      const left = await plusOf('#part-3'), menuEnds = await run("document.querySelector('.nw-toc.rail').getBoundingClientRect().right"); assert.ok(left >= menuEnds, js({ left, menuEnds }));
    });
  });

  describe('how much the outline shows', () => {
    const state = () => run("({ pressed: [...document.querySelectorAll('.pl-depth [aria-pressed=true]')].map((b) => b.textContent).join(), open: [...document.querySelectorAll('doc-claim.open')].map((c) => c.id).join() })");
    const choose = (n) => click(`.pl-depth button:nth-child(${n})`);

    test('the steps go from the names to the explanations and to all details, and the pressed one is the present state', async () => {
      await load(LESSON); assert.deepEqual(await links('.pl-depth button'), ['Names', 'Explanations', 'All details']); assert.deepEqual(await state(), { pressed: 'Names', open: '' });
      await choose(2); assert.deepEqual(await state(), { pressed: 'Explanations', open: 'dockerfile,image,container,registry' }); await choose(3); assert.equal((await state()).pressed, 'All details');
      await click('#image > .pl-row .pl-num'); assert.equal((await state()).pressed, '', 'one concept is folded, so no step is the present state'); await choose(1); assert.equal((await state()).pressed, 'Names');
    });

    test('a click on a concept opens one level, and with Alt or Shift every concept under it too', async () => {
      const clickWith = async (modifiers) => {
        await load(LESSON); const [x, y] = await run("(() => { const e = document.querySelector('#image > .pl-row .pl-num'); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()");
        for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, modifiers, ...(type !== 'mouseMoved' && { button: 'left', clickCount: 1 }) });
        return (await state()).open;
      };
      const NONE = 0, ALT = 1, SHIFT = 8;
      assert.deepEqual([await clickWith(NONE), await clickWith(ALT), await clickWith(SHIFT)], ['image', 'image,image-layers,image-config', 'image,image-layers,image-config']);
    });

    test('the open concepts are open again after a reload', async () => {
      await load(LESSON); await click('#image > .pl-row .pl-num'); await page.passes(LANDED_MS); await leave(() => page.send('Page.reload'));
      assert.deepEqual(await state(), { pressed: '', open: 'image' });
    });

    test('a click on a call opens the concept with its code, also when the click draws the row again, and the row keeps its buttons with no pointer over it', async () => {
      await load('lessons/live.html'); await click('#calls-of-run > .pl-row .pl-num'); await run("window.drawnFirst = document.querySelector('.cl-row')"); await click('.cl-row');
      assert.equal(await run('window.drawnFirst.isConnected'), false); assert.equal((await state()).open, 'calls-of-run,code-of-run');
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 }); assert.equal(await run("getComputedStyle(document.querySelector('.cl-row .cl-acts')).display"), 'flex');
    });

    test('a click on the line at the left of an open concept folds it, from any height, and its name stays on the screen', async () => {
      await load(LESSON, [1440, 400]); await click('#image > .pl-row .pl-num'); assert.equal(await isOpen('image'), true);
      await run("document.querySelector('#image > .pl-body > .pl-rail').scrollIntoView({ block: 'end' })"); await page.passes(LANDED_MS);
      const [x, y] = await run("(() => { const r = document.querySelector('#image > .pl-body > .pl-rail').getBoundingClientRect(); return [r.left + r.width / 2, r.bottom - 12]; })()");
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, ...(type !== 'mouseMoved' && { button: 'left', clickCount: 1 }) });
      await page.passes(LANDED_MS); assert.equal(await isOpen('image'), false); const top = await run("document.querySelector('#image > .pl-row').getBoundingClientRect().top"); assert.ok(top >= -1 && top < 300, String(top));
    });

    test('all details open the folded blocks of a concept too', async () => {
      await load('lessons/folds.html');
      await choose(2); assert.equal(await run("document.querySelector('#fold').open"), false); await choose(3); assert.equal(await run("document.querySelector('#fold').open"), true); assert.equal((await state()).pressed, 'All details'); await choose(2); assert.equal(await run("document.querySelector('#fold').open"), false);
    });
  });

  describe('the state of a page that opens', () => {
    const response = async () => { await click('.nw-respond'); const text = await run("document.querySelector('.nw-sheet pre').textContent"); await page.keys('<Esc>'); return text; };

    test('a machine marks its line of a code block that stands after it, and an option that is chosen in the file plays nothing', async () => {
      await load('lessons/live.html'); await page.passes(1000);
      assert.equal(await run("document.querySelector('doc-machine').dataset.state"), 'waiting'); assert.deepEqual(await run("[...document.querySelectorAll('tr.mc-cur .ln')].map((line) => line.textContent)"), ['2']);
    });

    test('a state lights its message, its line and its box, and the page stays where the reader is, when it opens and after a tap', async () => {
      const lit = () => run("[['.msg.mc-cur text', 'tr.mc-cur .src', '.node.mc-lit text'].map((place) => [...document.querySelectorAll(place)].map((one) => one.textContent).join()), scrollY]");
      await load('lessons/linked.html', NARROW); await page.passes(1000); assert.deepEqual(await lit(), [['create', 'docker create --name api api:1.4.0', 'Files'], 0]);
      await run("document.querySelector('#life').scrollIntoView({ block: 'center' })"); const before = await run('scrollY');
      await click('#life .st[data-state=running] rect'); assert.deepEqual(await lit(), [['start', 'docker start api', 'Process'], before]);
    });

    test('a keyword on the second line of a comment has no colour of a keyword', async () => {
      await load('lessons/live.html'); assert.deepEqual(await run("[...document.querySelectorAll('doc-code[file] .src')].map((line) => line.querySelector('.tk-k')?.textContent ?? null)"), [null, null, 'return']);
    });

    test('each line of a comment has the colour of a comment, and an address with stars gives none', async () => {
      await load('lessons/live.html'); const comments = (block) => run(`[...document.querySelectorAll('${block} .src')].map((line) => line.querySelector('.tk-c')?.textContent === line.textContent)`);
      assert.deepEqual(await comments('doc-code[file]'), [true, true, false]); assert.deepEqual(await comments('#request'), [false, false, false]);
    });

    test('a new call to a symbol that exists does not touch its file, and code that starts inside a comment has no colour of a keyword there', async () => {
      await load('lessons/live.html'); assert.deepEqual(await run("[...document.querySelectorAll('#touching .cl-file .nm')].map((file) => file.textContent)"), ['fresh.go', 'serve.go']);
      await click('#touching .cl-row.has-detail'); assert.deepEqual(await run("[...document.querySelectorAll('#touching .cl-ex .src')].map((line) => line.querySelector('.tk-k')?.textContent ?? null)"), [null, null, 'return']);
    });

    test('a click into the field of an option chooses it, and its text counts only while the option is chosen', async () => {
      await load(LESSON); await click('#next textarea'); assert.equal(await run("document.querySelector('#next input[value=own]').checked"), true);
      await page.send('Input.insertText', { text: 'the logs' }); assert.match(await response(), /the logs/);
      await click('#next input[value=networks]'); assert.doesNotMatch(await response(), /the logs/);
    });

    test('an answer that the reader changed comes back after a reload and still counts as a change', async () => {
      await load(LESSON); await click('#next input[value=networks]'); await page.passes(LANDED_MS); await leave(() => page.send('Page.reload'));
      assert.deepEqual(await run("[document.querySelector('#next input:checked').value, document.querySelector('#next').classList.contains('changed')]"), ['networks', true]);
    });
  });

  describe('a link to another site', () => {
    const look = (selector) => run(`(() => { const a = document.querySelector(${js(selector)}), s = getComputedStyle(a); return { line: s.textDecorationLine, border: s.borderTopWidth, host: getComputedStyle(a, '::after').content + a.textContent, target: a.target, rel: a.rel }; })()`);

    test('has another shape than a course link, shows its host, and opens a new tab', async () => {
      await load(GLOSSARY); const [other, course] = [await look('#source'), await look('#to-layers')];
      assert.notEqual(other.line + other.border, course.line + course.border); assert.match(other.host, /learn\.microsoft\.com/); assert.equal(course.host, 'noneits layers');
      assert.equal(other.target, '_blank'); assert.match(other.rel, /\bnoopener\b/); assert.equal(course.target, '');
    });

    test('is readable in both themes and stays inside the smallest screen', async () => {
      for (const theme of ['light', 'dark']) {
        await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] }); await load(GLOSSARY, SMALLEST);
        const contrast = await run(`(() => { const a = document.querySelector('#source'); const light = (c) => { const [r, g, b] = c.match(/[\\d.]+/g).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
          return [null, '::after'].map((part) => { const s = getComputedStyle(a, part); const [x, y] = [light(s.color), light(s.backgroundColor)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }); })()`);
        assert.ok(Math.min(...contrast) >= 4.5, `${theme}: ${contrast}`);
        assert.equal(await run("document.documentElement.scrollWidth <= innerWidth && [...document.querySelector('#source').getClientRects()].every((r) => r.left >= 0 && r.right <= innerWidth)"), true, theme);
      }
      await page.send('Emulation.setEmulatedMedia', { features: [] });
    });
  });

  describe('Back and Forward', () => {
    test('go through the lesson, the map and the glossary, and each step lands on its address and its target', async () => {
      await load(LESSON); await click('doc-flow g.node[data-node="ctr"]'); assert.equal(await here(), LESSON + '#container');
      await leave(async () => click(await courseLink('Concept map'))); assert.equal(await here(), MAP);
      await leave(async () => click(await courseLink('Glossary'))); assert.equal(await here(), GLOSSARY);
      await leave(back); assert.equal(await here(), MAP);
      await leave(back); assert.equal(await here(), LESSON + '#container'); assert.equal(await isOpen('container'), true); assert.equal(await inView('container'), true);
      await leave(forward); assert.equal(await here(), MAP);
    });

    test('a link from another page opens a claim inside a folded claim, and Forward opens it again', async () => {
      await load(GLOSSARY); const { count } = await entries(); await leave(() => click('#to-layers')); assert.equal(await here(), LESSON + '#image-layers'); assert.equal((await entries()).count - count, 1);
      assert.equal(await isOpen('image-layers'), true); assert.equal(await inView('image-layers'), true);
      await leave(back); assert.equal(await here(), GLOSSARY); await leave(forward); assert.equal(await isOpen('image-layers'), true); assert.equal(await inView('image-layers'), true);
    });

    test('an address with letters that a browser encodes opens its claim too', async () => { await load('lessons/cyrillic.html#слои'); assert.equal(await isOpen('слои'), true); assert.equal(await inView('слои'), true); });

    for (const [name, selector, id, opened] of [['a line of the contents', contentsLink('registry'), 'registry'], ['a node of a diagram', 'doc-flow g.node[data-node="reg"]', 'registry'], ['a link in the text', '#container > .pl-row a[href="#image"]', 'image'], ['a link back', '#image > .pl-body > .pl-back a', 'container', 'image']]) {
      test(`${name} adds one entry, shows its target and gives it the focus`, async () => {
        await load(LESSON); if (opened) await click(`#${opened} > .pl-row .pl-num`); const was = await entries();
        await step(() => click(selector)); const now = await entries(); assert.equal(now.at - was.at, 1); assert.equal(await run('location.hash'), '#' + id);
        assert.equal(await isOpen(id), true); assert.equal(await inView(id), true); assert.equal(await focusedIn(), id);
      });
    }

    test('Tab after a jump continues from the target, also when the target takes no feedback', async () => {
      await load(GLOSSARY); await run("document.querySelector('main').insertAdjacentHTML('beforeend', '<div id=\"plain\" style=\"margin-top:1500px\">Plain <button id=\"next-stop\">b</button></div><p><a id=\"jump\" href=\"#plain\">jump</a></p>')");
      await step(() => click('#jump')); assert.equal(await focusedIn(), 'plain'); await page.keys('<Tab>'); assert.equal(await focusedIn(), 'next-stop');
    });

    test('Back returns to the earlier scroll position', async () => {
      await load(LESSON); await run('scrollTo(0, 260)'); await page.passes(SETTLED_MS); await step(() => click(contentsLink('registry'))); assert.notEqual(await run('scrollY'), 260);
      await step(back); assert.equal(await run('location.hash'), ''); assert.ok(Math.abs(await run('scrollY') - 260) <= 1, String(await run('scrollY')));
    });

    test('Back returns to the same words when the jump opened a claim above them', async () => {
      await load(LESSON); const link = '#container > .pl-row a[href="#image"]'; const top = () => run(`document.querySelector(${js(link)}).getBoundingClientRect().top`);
      await run(`document.querySelector(${js(link)}).scrollIntoView({ block: 'center' })`); await page.passes(SETTLED_MS); const was = await top(); await step(() => click(link)); assert.equal(await isOpen('image'), true); await step(back); assert.ok(Math.abs(await top() - was) <= 2, `${was} → ${await top()}`);
    });

    test('Back opens a target that the reader folded meanwhile, shows it and gives it the focus', async () => {
      await load(LESSON); await step(() => click(contentsLink('image'))); await click('#image > .pl-row .pl-num'); assert.equal(await isOpen('image'), false);
      await step(() => click(contentsLink('registry'))); await step(back); assert.equal(await run('location.hash'), '#image'); assert.equal(await isOpen('image'), true); assert.equal(await inView('image'), true); assert.equal(await focusedIn(), 'image');
      await step(forward); assert.equal(await run('location.hash'), '#registry'); assert.equal(await inView('registry'), true);
    });

    test('Back from another page returns to the place where the reader was, not to the target of the address', async () => {
      await load(LESSON, [WIDE[0], 480]); await step(() => click(contentsLink('image'))); await run('scrollTo(0, document.documentElement.scrollHeight)'); await page.passes(LANDED_MS); const was = await run('scrollY'); assert.equal(await inView('image'), false);
      await leave(async () => click(await courseLink('Glossary'))); await leave(back); assert.equal(await isOpen('image'), true); assert.ok(Math.abs(await run('scrollY') - was) <= 2, `${was} → ${await run('scrollY')}`);
    });

    test('the menu of a narrow screen jumps to a folded claim and leaves the focus there', async () => {
      await load(LESSON, NARROW); const { at } = await entries(); await click('.nw-toc-btn'); await step(() => click('.nw-sheet a[href="#registry"]')); assert.equal((await entries()).at - at, 1);
      assert.equal(await run("document.querySelector('.nw-sheet')"), null); assert.equal(await isOpen('registry'), true); assert.equal(await inView('registry'), true); assert.equal(await focusedIn(), 'registry');
    });
  });

  describe('a comment', () => {
    const path = () => run("[...document.querySelectorAll('.nw-pop.feedback > .nw-path:first-child')].map((e) => e.textContent).join()");
    const target = '#term-image + p';
    const marked = async () => {
      const { element, tints, tag } = await run(`(() => { const of = (e) => { const { left, top, right, bottom } = e.getBoundingClientRect(); return { left, top, right, bottom }; }; return { element: of(document.querySelector(${js(target)})), tints: [...document.querySelectorAll('.nw-tint')].map(of), tag: of(document.querySelector('.nw-tag.on')) }; })()`);
      assert.ok(tints.length); for (const t of tints) assert.ok(t.left >= element.left - 5 && t.right <= element.right + 5 && t.top >= element.top - 5 && t.bottom <= element.bottom + 5, js({ element, t }));
      const middle = (tag.top + tag.bottom) / 2; assert.ok(middle > element.top && middle < element.bottom && (tag.right <= element.left || tag.left >= element.right), js({ element, tag }));
    };
    const inResponse = async (text) => { await click('.nw-respond'); assert.match(await run("document.querySelector('.nw-sheet pre').textContent"), new RegExp(`Place: §B\\.1 Image › “A read-only template\\. See its layers\\.?”\\n.*\\nComment:\\n\`{3}text\\n${text}\\n\`{3}\\n`)); await page.keys('<Esc>'); };
    const walkTo = async () => { await run("document.querySelector('main').focus()"); await page.keys('<S-Tab>'); await run("document.querySelector('main').focus()"); for (let i = 0; i < 9 && !(await run(`document.activeElement === document.querySelector(${js(target)})`)); i++) await page.keys('<Down>'); await page.passes(SETTLED_MS); };
    const tabTo = async (selector) => { for (let i = 0; i < 20 && !(await run(`document.activeElement.matches(${js(selector)})`)); i++) await page.keys('<Tab>'); };
    beforeEach(() => page.send('Emulation.setEmulatedMedia', { features: [] }));

    for (const size of [WIDE, NARROW]) test(`from the keyboard names its element, marks it and comes in the response, ${size[0]} px wide`, async () => {
      await load(GLOSSARY, size); await walkTo(); await page.keys('<CR>'); await page.passes(SETTLED_MS); assert.equal(await path(), 'Whole page›Image›Paragraph');
      await tabTo('.nw-pop textarea'); await page.send('Input.insertText', { text: 'from the keys' }); await tabTo('.nw-pop .primary'); await page.keys('<CR>'); await page.passes(SETTLED_MS);
      assert.equal(await path(), ''); assert.equal(await run(`document.activeElement === document.querySelector(${js(target)})`), true); await marked(); await inResponse('from the keys');
    });

    test('from two taps names its element, marks it and comes in the response, 360 px wide', async () => {
      await load(GLOSSARY, NARROW); await click(target); assert.equal(await path(), ''); await click(target); assert.equal(await path(), 'Whole page›Image›Paragraph');
      await click('.nw-pop textarea'); await page.send('Input.insertText', { text: 'from a finger' }); await click('.nw-pop .primary'); assert.equal(await path(), ''); await marked(); await inResponse('from a finger');
    });

    test('stays on its element after a visit to another page and Back', async () => {
      await load(GLOSSARY); await walkTo(); await page.keys('<CR>'); await tabTo('.nw-pop textarea'); await page.send('Input.insertText', { text: 'still here' }); await page.keys('<CR>'); await page.passes(LANDED_MS);
      await leave(() => click('#to-layers')); await leave(back); assert.equal(await here(), GLOSSARY); await marked(); await inResponse('still here');
    });
  });
});
