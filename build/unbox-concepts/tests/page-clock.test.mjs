import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { open } from './browser.mjs';
import { skip } from './chrome-starts.mjs';
import { discard, temporary } from './workspace.mjs';

const HOUR = 3_600_000;

describe('the clock of a page under test', { skip }, () => {
  let folder, page;
  const run = (code) => page.run(code);
  const seen = () => run('window.seen');

  before(async () => { folder = temporary('ubc-clock-'); page = await open('about:blank', folder, 'true'); });
  beforeEach(() => run('window.seen = []; true'));
  after(async () => { await page?.close(); discard(folder); });

  test('an hour passes at once: the timers fire in the order of their times, each at its own time, and a timer that a timer starts fires too', async () => {
    await run(`window.from = performance.now(); window.day = Date.now(); const say = (name) => seen.push([name, Math.round((performance.now() - from) / 1000)]);
      setTimeout(say, ${HOUR / 2}, 'half'); setTimeout(() => { say('first'); setTimeout(say, 60000, 'nested'); }, 60000); setTimeout(say, ${2 * HOUR}, 'late'); true`);
    await page.passes(HOUR);
    assert.deepEqual(await seen(), [['first', 60], ['nested', 120], ['half', 1800]]);
    assert.ok(await run(`Date.now() - day >= ${HOUR}`));
    await page.passes(HOUR);
    assert.deepEqual((await seen()).at(-1)[0], 'late');
  });

  test('a timer that the page stops does not fire', async () => {
    await run(`clearTimeout(setTimeout(() => seen.push('stopped'), ${HOUR / 2})); true`);
    await page.passes(HOUR);
    assert.deepEqual(await seen(), []);
  });

  test('an interval fires each time that it is due, until the page stops it', async () => {
    await run("window.every = setInterval((name) => seen.push(name), 1000, 'again'); true");
    await page.passes(3000);
    assert.deepEqual(await seen(), ['again', 'again', 'again']);
    await run('clearInterval(every); true');
    await page.passes(3000);
    assert.equal((await seen()).length, 3);
  });

  test('time stands still while a worker or a server owes an answer, and a timer that the answer starts still fires', async () => {
    await run(`window.worker = new Worker(URL.createObjectURL(new Blob(['onmessage = () => { let sum = 0; for (let i = 0; i < 1e8; i++) sum += i; postMessage(sum); }'])));
      worker.onmessage = () => { seen.push('worker'); setTimeout(() => fetch('data:,text').then((answer) => answer.text()).then((text) => { seen.push(text); setTimeout(() => seen.push('last'), 40); }), 40); };
      worker.postMessage(null); true`);
    await page.passes(100);
    assert.deepEqual(await seen(), ['worker', 'text', 'last']);
  });

  test('work that the page leaves for an idle moment is done, and the clock leaves nothing in the page', async () => {
    await run("requestIdleCallback((idle) => seen.push(idle.didTimeout)); cancelIdleCallback(requestIdleCallback(() => seen.push('stopped'))); window.before = document.documentElement.outerHTML; true");
    await page.passes(0);
    assert.deepEqual(await seen(), [false]);
    assert.ok(await run('document.documentElement.outerHTML === before'));
  });

  test('an animation moves on by the time that passed, and it ends when its time is over', async () => {
    await run(`document.body.innerHTML = '<p>text</p>'; window.moving = document.querySelector('p').animate([{ opacity: 0 }, { opacity: 1 }], ${HOUR}); moving.ready.then(() => true)`);
    await page.passes(HOUR / 2);
    assert.equal(await run('moving.playState'), 'running');
    assert.ok(Math.abs(await run("Number(getComputedStyle(document.querySelector('p')).opacity)") - 0.5) < 0.01);
    await page.passes(HOUR);
    assert.equal(await run('moving.playState'), 'finished');
  });

  test('a smooth scroll is at its end at once, and the page has heard of it', async () => {
    await run("document.body.innerHTML = '<div style=\"height: 9000px\"></div><p>end</p>'; addEventListener('scroll', () => seen.push('scroll'), { once: true }); document.querySelector('p').scrollIntoView({ behavior: 'smooth' }); true");
    await page.passes(0);
    assert.ok(await run('scrollY > 8000'));
    assert.deepEqual(await seen(), ['scroll']);
  });

  test('a page that has no element yet moves as soon as it has one', async () => {
    assert.ok(await run('(() => { const root = document.documentElement; root.remove(); const moved = passes(0); document.append(document.createComment("first")); queueMicrotask(() => document.append(root)); return moved; })()'));
  });

  test('the page of a test has a mouse, also on a server that has none', async () => {
    assert.ok(await run("matchMedia('(hover: hover) and (pointer: fine)').matches"));
  });
});
