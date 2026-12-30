// Chrome for the tests, the parts of the skill's page, and one page in headless Chrome that real keys drive over the DevTools protocol.
// The page has a clock that a test moves: `passes(ms)` takes the page `ms` ahead at once, `until(condition)` moves it until the condition holds, and `comes(condition)` leaves the clock alone.
// D2_WORKBENCH_BROWSER=required (the default when CI is set) runs the tests in Chrome also where Chrome cannot start, and they fail there;
// D2_WORKBENCH_BROWSER=optional (the default elsewhere) skips them and says why.
import {spawn, spawnSync} from "node:child_process";
import {mkdtempSync, readFileSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {PAGE_CLOCK, pagePasses} from "../../unbox-concepts/tests/page-clock.mjs";
import {skillUrl} from "./skill-path.mjs";
const {findChrome} = await import(skillUrl("scripts/lib/chrome.mjs"));

export const chrome = findChrome();
function starts() {
  const folder = mkdtempSync(join(tmpdir(), "d2-chrome-test-"));
  try { return spawnSync(chrome, ["--headless=new", "--disable-gpu", "--no-first-run", `--user-data-dir=${folder}`, "--dump-dom", "data:text/html,<p>up"], {encoding: "utf8", timeout: 30_000, killSignal: "SIGKILL"}).stdout?.includes("<p>up"); } finally { rmSync(folder, {recursive: true, force: true, maxRetries: 5, retryDelay: 100}); }
}
const REQUIRED = (process.env.D2_WORKBENCH_BROWSER ?? (process.env.CI ? "required" : "optional")) === "required";
export const missing = !chrome ? "no Chrome found; set CHROME_BIN to its path" : starts() ? false : "Chrome does not start here, as in a sandbox";
export const skip = REQUIRED ? false : missing;
export const fileOf = (file) => new URL(skillUrl(`${file.startsWith("vendor/") ? "scripts/_" : "assets/"}${file}`));
export const own = (file) => readFileSync(fileOf(file), "utf8");
const NAMED = {Esc: ["Escape", 27], CR: ["Enter", 13, "\r"], Tab: ["Tab", 9], BS: ["Backspace", 8], Del: ["Delete", 46], Left: ["ArrowLeft", 37], Down: ["ArrowDown", 40]};
const MOTION_ON_WHATEVER_THE_SYSTEM_ASKS_FOR = "--force-prefers-no-reduced-motion", CONTROL = 2, COMMAND = 4, SHIFT = 8;
const PAGE_TAKES_NO_PRESS_UNTIL_VIEW_TRANSITION_ENDS = "(async () => { while (document.activeViewTransition) await new Promise(requestAnimationFrame); })()";
const heldAtSomeFrame = (condition) => `new Promise((done) => { const look = () => { let held = false; try { held = ${condition}; } catch {} if (held) done(true); else requestAnimationFrame(look); }; look(); })`;
const GIVE_UP_AFTER_MS_OF_THE_PAGE = 10_000, A_LITTLE_MS = 30;
export async function open(url, folderOfProfile, readyExpression, size = "1000,500", flags = []) {
  const browser = spawn(chrome, ["--headless=new", "--disable-gpu", "--disable-extensions", "--no-first-run", ...flags, MOTION_ON_WHATEVER_THE_SYSTEM_ASKS_FOR, `--user-data-dir=${join(folderOfProfile, "profile")}`, `--window-size=${size}`, "--remote-debugging-pipe", "about:blank"], {stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"]});
  const waiting = new Map();
  let text = "", last = 0, session;
  browser.stdio[4].setEncoding("utf8").on("data", (chunk) => {
    const whole = (text + chunk).split("\0");
    text = whole.pop();
    for (const {id, result, error} of whole.map((one) => JSON.parse(one))) { waiting.get(id)?.[error ? 1 : 0](error ? new Error(error.message) : result); waiting.delete(id); }
  });
  const send = (method, params = {}) => new Promise((...both) => { waiting.set(++last, both); browser.stdio[3].write(`${JSON.stringify({id: last, method, params, ...(session && {sessionId: session})})}\0`); });
  browser.on("exit", () => { for (const [, fail] of waiting.values()) fail(new Error("Chrome ended")); });
  const {targetInfos} = await send("Target.getTargets");
  session = (await send("Target.attachToTarget", {targetId: targetInfos.find((one) => one.type === "page").targetId, flatten: true})).sessionId;
  const run = async (expression) => {
    const {result, exceptionDetails} = await send("Runtime.evaluate", {expression, returnByValue: true, awaitPromise: true});
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const keys = async (vimNotation) => {
    for (const [token] of vimNotation.matchAll(/<[\w-]+\[?>|./gsu)) {
      const [, mods = "", name] = /^<((?:[CDS]-)*)(\w+|\[)>$/.exec(token) ?? [], [key, code, letters = ""] = NAMED[name] ?? [name ?? token, 0, mods ? "" : token];
      const press = {key, windowsVirtualKeyCode: code || (/\w/.test(key) ? key.toUpperCase().charCodeAt(0) : 0), modifiers: (mods.includes("C") ? CONTROL : 0) + (mods.includes("D") ? COMMAND : 0) + (mods.includes("S") ? SHIFT : 0)};
      await send("Input.dispatchKeyEvent", {type: letters && !mods ? "keyDown" : "rawKeyDown", text: mods ? "" : letters, ...press});
      await send("Input.dispatchKeyEvent", {type: "keyUp", ...press});
    }
  };
  const comes = async (condition) => { while (!(await run(heldAtSomeFrame(condition)).catch(() => false))); return true; };
  const go = async (to) => { await send("Page.navigate", {url: to}); await comes(readyExpression); };
  const passes = (ms) => run(pagePasses(ms));
  const until = async (condition) => {
    for (let passed = 0; passed < GIVE_UP_AFTER_MS_OF_THE_PAGE; passed += A_LITTLE_MS) {
      const held = await (typeof condition === "function" ? condition() : run(condition));
      if (held) return held;
      await passes(A_LITTLE_MS);
    }
    return false;
  };
  const still = () => run(PAGE_TAKES_NO_PRESS_UNTIL_VIEW_TRANSITION_ENDS);
  await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", {source: PAGE_CLOCK});
  await go(url);
  return {run, keys, send, go, comes, passes, until, still, close: () => new Promise((done) => { browser.on("exit", done); browser.kill(); })};
}
