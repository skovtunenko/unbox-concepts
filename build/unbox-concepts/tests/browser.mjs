// What a test file of unbox-concepts does with its page in Chrome: open it with no scroll bars, which some systems draw 15 px wide, and with a clock that a test moves, wait for a condition, wait for the small map in the menu, go to a page of the course at a window size, give the page another font than the one of the system, empty the saved state so that the page that it leaves cannot write it again, click an element, run code in a frame of the page, collect the errors of a page, and list the texts with too little contrast.
import assert from 'node:assert/strict';
import { open as openInChrome } from '../chrome/chrome-page.mjs';
import { PAGE_CLOCK, pagePasses } from '../chrome/page-clock.mjs';

const A_CHANGE_IS_DRAWN_AT_ONCE = '--disable-frame-rate-limit';
export const open = async (url, folder, ready, size, flags = []) => {
  const page = await openInChrome(url, folder, ready, size, [A_CHANGE_IS_DRAWN_AT_ONCE, ...flags]);
  await page.send('Emulation.setScrollbarsHidden', { hidden: true });
  await page.send('Page.enable');
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: PAGE_CLOCK });
  await page.run(PAGE_CLOCK);
  return { ...page, passes: (ms) => page.run(pagePasses(ms)) };
};

export const PEEK = /\?peek(=map)?$/, SMALL_MAP = /\?peek=mini$/;
export const inPage = (fn, ...args) => `(${fn})(${args.map((one) => JSON.stringify(one)).join(', ')})`;

const GIVE_UP_AFTER_MS = 10_000, A_LITTLE_MS = 25;
const nextTurn = () => new Promise(setImmediate);
export const holds = async (page, check) => {
  for (const end = performance.now() + GIVE_UP_AFTER_MS; performance.now() < end; await nextTurn()) {
    if (await Promise.resolve().then(check).catch(() => false)) return true;
    await page.passes(A_LITTLE_MS).catch(() => {});
  }
  return false;
};
export const until = (page, code) => holds(page, () => page.run(code));

const READY = "!window.stale && document.readyState === 'complete' && !!document.documentElement.dataset.nwReady";
const SAYS_WHEN_IT_IS_READY = `new Promise((done) => {
  const look = () => { if (${READY}) done(true); };
  new MutationObserver(look).observe(document.documentElement, { attributes: true });
  addEventListener('load', look);
  setTimeout(done, ${GIVE_UP_AFTER_MS}, false);
  look();
})`;
export const landed = async (page, where) => {
  assert.ok(await until(page, SAYS_WHEN_IT_IS_READY), `${where} is not ready`);
  await page.passes(0);
};
export const visit = async (page, url, [width, height]) => {
  await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await page.run('window.stale = true');
  await page.send('Page.navigate', { url });
  await landed(page, url);
};
export const WIDE_FONT = "Verdana, 'DejaVu Sans', sans-serif", NARROW_FONT = "Arial, 'Liberation Sans', sans-serif";
export const setFont = (page, family) => page.run(`document.documentElement.style.setProperty('--sans', ${JSON.stringify(family)}); true`);
export const forgetWhatThePageSaved = (page) => page.run('try { Storage.prototype.setItem = () => {}; localStorage.clear(); } catch {} true');
export const still = (page) => page.run("(async () => { await new Promise(requestAnimationFrame); await Promise.allSettled(document.getAnimations().filter((one) => one.effect?.getComputedTiming().endTime !== Infinity).map((one) => one.finished)); await new Promise(requestAnimationFrame); return true; })()");
export const smallMapSettled = async (page) => { await idleOnce(page); assert.ok(await until(page, "!document.querySelector('.nw-mini.nw-mini-away')"), 'the small map is not in its place'); };
export const idleOnce = (page) => page.run('new Promise((done) => requestIdleCallback(() => done(true), { timeout: 2000 }))');

export const centreOf = (page, selector) => page.run(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
export const mouseAt = async (page, [x, y], press = true) => {
  for (const type of press ? ['mouseMoved', 'mousePressed', 'mouseReleased'] : ['mouseMoved']) await page.send('Input.dispatchMouseEvent', { type, x, y, ...(type !== 'mouseMoved' && { button: 'left', clickCount: 1 }) });
};
export const clickOn = async (page, selector) => mouseAt(page, await centreOf(page, selector));

export const inFrame = async (page, ofFrame, code) => {
  const { frameTree } = await page.send('Page.getFrameTree');
  const found = (frameTree.childFrames ?? []).find((child) => ofFrame.test(child.frame.url));
  if (!found) return undefined;
  const { executionContextId: contextId } = await page.send('Page.createIsolatedWorld', { frameId: found.frame.id });
  return (await page.send('Runtime.evaluate', { expression: code, contextId, returnByValue: true })).result.value;
};

const THE_BROWSER_SAYS_THAT_A_LAYOUT_PASS_TOOK_TWO_FRAMES = /^ResizeObserver loop/;
export const watchErrors = async (page) => {
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: "window.seenErrors = []; addEventListener('error', (e) => window.seenErrors.push(e.message));" });
};
export const errorsOf = async (page) => (await page.run('window.seenErrors')).filter((message) => !THE_BROWSER_SAYS_THAT_A_LAYOUT_PASS_TOOK_TWO_FRAMES.test(message));

export const TEXTS_WITH_LOW_CONTRAST = `(() => {
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (text) => { probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = text; probe.fillRect(0, 0, 1, 1); const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255]; };
  const over = (top, under) => { const a = top[3] + under[3] * (1 - top[3]); return a ? [0, 1, 2].map((i) => (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / a).concat(a) : [0, 0, 0, 0]; };
  const lum = (c) => { const [r, g, b] = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const up = (node) => node.parentElement || node.getRootNode().host || null;
  const SHAPES = 'rect, path, circle, ellipse, polygon';
  const DECORATION = 'script, style, template, noscript, title, [hidden], defs, :disabled, .tr-guide, .cl-tg';
  const groundOf = (el, at) => {
    let ground = [0, 0, 0, 0];
    const lay = (color, opacity = 1) => { const c = rgba(color); c[3] *= opacity; ground = over(ground, c); };
    if (el instanceof SVGElement && el.ownerSVGElement) {
      const holds = (shape) => { const r = shape.getBoundingClientRect(); return r.left <= at.x && at.x <= r.right && r.top <= at.y && at.y <= r.bottom; };
      const under = [...el.ownerSVGElement.querySelectorAll(SHAPES)].filter((shape) => shape.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING && !shape.closest('defs, marker') && holds(shape)).reverse();
      for (const shape of under) { if (ground[3] > 0.995) break; const s = getComputedStyle(shape); if (!/^(none|url)/.test(s.fill)) lay(s.fill, parseFloat(s.fillOpacity) * parseFloat(s.opacity)); }
      el = el.ownerSVGElement;
    }
    for (let node = el; node && ground[3] < 0.995; node = up(node)) lay(getComputedStyle(node).backgroundColor);
    return over(ground, rgba(getComputedStyle(document.body).backgroundColor));
  };
  const found = new Map();
  const roots = [document, ...[...document.querySelectorAll('*')].filter((host) => host.shadowRoot).map((host) => host.shadowRoot)];
  for (const root of roots) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      const el = node.parentElement, text = node.nodeValue.trim();
      if (!el || !text || el.closest(DECORATION)) continue;
      const range = document.createRange(); range.selectNodeContents(node); const box = range.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (!box.width || !box.height || s.visibility !== 'visible') continue;
      let opacity = 1; for (let n = el; n; n = up(n)) opacity *= parseFloat(getComputedStyle(n).opacity);
      if (opacity < 0.05) continue;
      const drawn = el instanceof SVGElement;
      const ground = groundOf(el, { x: box.left + box.width / 2, y: box.top + box.height / 2 });
      const ink = rgba(drawn ? s.fill : s.color); ink[3] *= opacity * (drawn ? parseFloat(s.fillOpacity) : 1);
      const got = ratio(over(ink, ground), ground);
      const size = parseFloat(s.fontSize), large = size >= 24 || (size >= 18.66 && parseInt(s.fontWeight, 10) >= 700);
      if (got >= (large ? 3 : 4.5)) continue;
      const name = (n) => n.tagName.toLowerCase() + [...n.classList].map((c) => '.' + c).join('');
      const path = []; for (let n = el; n && path.length < 3; n = up(n)) path.unshift(name(n));
      found.set(path.join(' > '), got.toFixed(2) + ' ' + path.join(' > ') + ' "' + text.slice(0, 24) + '"');
    }
  }
  return [...found.values()];
})()`;
