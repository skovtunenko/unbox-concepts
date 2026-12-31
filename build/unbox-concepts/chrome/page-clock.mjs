// The clock of a page under test. It replaces setTimeout, clearTimeout, setInterval, clearInterval, requestIdleCallback, cancelIdleCallback, performance.now and Date.now of the page, and it makes a smooth scroll instant. `pagePasses(ms)` gives the code that moves the page `ms` ahead at once: the timers that fall due fire in their order, the animations move on by the same time, and the page draws its frames, each at once, because a speck of one pixel comes, changes and goes. Time stands still while a worker or a server owes the page an answer, or a view transition is about to start: a worker gives one answer to each message. A page that has no element yet moves as soon as it has one. Without such a move the clock runs at its usual pace, so that a page can load.
const FIRST_ID = 1_000_000_000;

const install = (firstId) => {
  if (window.passes) return;
  const start = window.setTimeout.bind(window), stop = window.clearTimeout.bind(window);
  const sinceLoad = performance.now.bind(performance), today = Date.now;
  const drawn = async (change) => {
    change();
    await new Promise((done) => requestAnimationFrame(done));
    await turn();
  };
  const turn = () => new Promise((done) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = () => { port1.close(); done(); }; port2.postMessage(null); });
  const listeners = new Set(), workers = new WeakSet();
  let owed = 0;
  const answered = () => { owed -= 1; for (const tell of listeners) tell(); listeners.clear(); };
  const post = Worker.prototype.postMessage, ask = window.fetch.bind(window);
  Worker.prototype.postMessage = function (...message) {
    if (!workers.has(this)) { workers.add(this); this.addEventListener('message', answered); }
    owed += 1;
    return post.apply(this, message);
  };
  window.fetch = async (...request) => { owed += 1; try { const answer = await ask(...request); await answer.clone().arrayBuffer().catch(() => {}); return answer; } finally { answered(); } };
  const everyAnswer = async () => { for (await turn(); owed; await turn()) await new Promise((tell) => listeners.add(tell)); };
  const rest = async () => { await everyAnswer(); await document.activeViewTransition?.ready.catch(() => {}); await everyAnswer(); };
  const IDLE_MS = 50, SHORTEST_INTERVAL_MS = 4;
  const waiting = new Map();
  let ahead = 0, last = firstId;
  const now = () => sinceLoad() + ahead;
  const fire = (id) => { const timer = waiting.get(id); if (!timer) return; waiting.delete(id); stop(timer.native); timer.act(); };
  const arm = (id, timer) => { stop(timer.native); timer.native = start(() => fire(id), Math.max(0, timer.at - now())); };
  const jump = (ms) => {
    ahead += ms;
    for (const animation of document.getAnimations()) if (animation.playState === 'running') animation.currentTime += ms;
  };
  const nextBy = (end) => [...waiting].filter(([, timer]) => timer.at <= end).sort(([a, one], [b, two]) => one.at - two.at || a - b)[0];

  const add = (id, ms, act) => { const timer = { at: now() + Math.max(0, Number(ms) || 0), act }; waiting.set(id, timer); arm(id, timer); return id; };
  window.setTimeout = (act, ms, ...given) => add(++last, ms, () => act(...given));
  window.setInterval = (act, ms, ...given) => {
    const id = ++last, period = Math.max(SHORTEST_INTERVAL_MS, Number(ms) || 0), again = () => { add(id, period, again); act(...given); };
    return add(id, period, again);
  };
  window.clearInterval = window.clearTimeout = (id) => { stop(waiting.get(id)?.native ?? id); waiting.delete(id); };
  window.requestIdleCallback = (act) => window.setTimeout(act, 0, { didTimeout: false, timeRemaining: () => IDLE_MS });
  window.cancelIdleCallback = window.clearTimeout;
  performance.now = now;
  Date.now = () => today() + Math.round(ahead);
  for (const [owner, name] of [[Element.prototype, 'scrollIntoView'], [Element.prototype, 'scrollTo'], [Element.prototype, 'scrollBy'], [window, 'scrollTo'], [window, 'scrollBy']]) {
    const scroll = owner[name];
    owner[name] = function (...args) { return scroll.apply(this, args.map((one) => (one?.behavior === 'smooth' ? { ...one, behavior: 'instant' } : one))); };
  }
  const rootOfPage = async () => { if (!document.documentElement) await new Promise((done) => new MutationObserver((_, watch) => { if (!document.documentElement) return; watch.disconnect(); done(); }).observe(document, { childList: true })); };
  window.passes = async (ms) => {
    await rootOfPage();
    const speck = document.createElement('i');
    speck.style.cssText = 'position: fixed; left: 0; top: 0; width: 1px; height: 1px; background: red; pointer-events: none';
    await drawn(() => document.documentElement.append(speck));
    let end = now() + ms;
    const nextAfterRest = async () => { const from = now(); await rest(); end += now() - from; return nextBy(end); };
    for (let next = await nextAfterRest(); next; next = await nextAfterRest()) {
      const [id, timer] = next;
      jump(Math.max(0, timer.at - now()));
      fire(id);
    }
    jump(Math.max(0, end - now()));
    waiting.forEach((timer, id) => arm(id, timer));
    await drawn(() => { speck.style.background = 'blue'; });
    await drawn(() => speck.remove());
    return true;
  };
};

export const PAGE_CLOCK = `(${install})(${FIRST_ID})`;
export const pagePasses = (ms) => `window.passes(${ms})`;
