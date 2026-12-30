// Headless Chrome: `lookAt` opens a page of the skill and returns the picture of every diagram and board, with the errors of the page; `withPage` turns SVG into PNG and PDF.
import {spawn} from "node:child_process";
import {randomBytes} from "node:crypto";
import {existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {createServer} from "node:http";
import {tmpdir} from "node:os";
import {delimiter, join} from "node:path";
import {pathToFileURL} from "node:url";

const NAMES = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "chrome.exe", "msedge.exe"];
export function findChrome({CHROME_BIN, PATH = ""} = process.env) {
  if (CHROME_BIN) return existsSync(CHROME_BIN) ? CHROME_BIN : null;
  return ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ...PATH.split(delimiter).filter(Boolean).flatMap((folder) => NAMES.map((name) => join(folder, name)))].find((path) => existsSync(path)) ?? null;
}

const FLAGS = ["--headless=new", "--disable-gpu", "--disable-extensions", "--no-first-run"];
async function stop(browser, folder) {
  browser?.removeAllListeners("exit");
  const gone = browser?.pid && browser.exitCode === null && browser.signalCode === null ? new Promise((done) => browser.once("exit", done)) : null;
  browser?.kill("SIGKILL");
  await gone;
  rmSync(folder, {recursive: true, force: true, maxRetries: 5, retryDelay: 100});
}

const PROBE_IN_PAGE_COPY = (address) => `<script type="module">
const errors = [], wait = (ms) => new Promise((done) => setTimeout(done, ms));
addEventListener("error", (event) => errors.push(event.message));
addEventListener("unhandledrejection", (event) => errors.push(String(event.reason?.message ?? event.reason)));
let pictures = [];
for (let i = 0; i < 400 && !globalThis.d2Studio; i++) await wait(50);
if (!globalThis.d2Studio) errors.push("the page's engine did not start in 20 s");
else {
  try { const out = await globalThis.d2Studio.pictures(); pictures = out.pictures; errors.push(...out.errors); } catch (error) { errors.push(error.message); }
  for (let i = 0; i < 100 && globalThis.d2Studio.doc.diagrams.length && !document.querySelector("#pic svg"); i++) await wait(50);
  if (globalThis.d2Studio.doc.diagrams.length && !document.querySelector("#pic svg")) errors.push("the page shows no diagram");
}
if (document.documentElement.scrollWidth > innerWidth) errors.push("the page is wider than the window");
await fetch(${JSON.stringify(address)}, {method: "POST", mode: "no-cors", body: JSON.stringify({errors, pictures})});
</script>`;

export async function lookAt(chrome, file, {seconds = 60} = {}) {
  const folder = mkdtempSync(join(tmpdir(), "d2-workbench-")), path = `/${randomBytes(12).toString("hex")}`, state = {};
  const answer = new Promise((done) => { state.done = done; });
  const server = createServer((request, response) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk)).on("end", () => {
      response.end();
      if (request.method === "POST" && request.url === path) state.done(JSON.parse(Buffer.concat(chunks).toString("utf8")));
    });
  });
  try {
    await new Promise((done, fail) => server.once("error", fail).listen(0, "127.0.0.1", done));
    const html = readFileSync(file, "utf8"), end = html.lastIndexOf("</body>"), copy = join(folder, "page.html");
    writeFileSync(copy, html.slice(0, end) + PROBE_IN_PAGE_COPY(`http://127.0.0.1:${server.address().port}${path}`) + html.slice(end));
    state.browser = spawn(chrome, [...FLAGS, `--user-data-dir=${join(folder, "profile")}`, "--window-size=1440,900", pathToFileURL(copy).href], {stdio: "ignore"});
    state.browser.on("error", () => state.done(null)).on("exit", () => state.done(null));
    state.timer = setTimeout(() => state.done({errors: [`the page gave no answer in ${seconds} s`], pictures: []}), seconds * 1000);
    return await answer;
  } finally {
    clearTimeout(state.timer);
    server.close();
    server.closeAllConnections?.();
    await stop(state.browser, folder);
  }
}

// a picture takes nothing from the network and runs no script, whatever its text holds
const SHEET = (svg) => `<!DOCTYPE html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'"><style>html, body { margin: 0; overflow: hidden; } body > svg { display: block; }</style>${svg}`;
// the icons of a picture are pictures too: Chrome reads them after the page is there. One that is broken stays empty
const READY = `await document.fonts.ready; await Promise.all([...document.querySelectorAll("image")].map((it) => it.decode().catch(() => {})));`;
const LOOK_PNG_PX_PER_UNIT = 2, MAX_PNG_LONGER_SIDE_PX = 8000, MAX_PDF_PAGE_INCHES = 200, CSS_PX_PER_INCH = 96;

export async function withPage(chrome, work, {seconds = 60} = {}) {
  const folder = mkdtempSync(join(tmpdir(), "d2-workbench-")), waiting = new Map();
  const browser = spawn(chrome, [...FLAGS, `--user-data-dir=${join(folder, "profile")}`, "--remote-debugging-pipe", "about:blank"], {stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"]});
  let text = "", last = 0, ended = false, up = false, timer, sessionId, size;
  const end = () => { ended = true; for (const [, fail] of waiting.values()) fail(new Error("Chrome ended")); };
  browser.on("error", end).on("exit", end);
  browser.stdio[3]?.on("error", end);
  browser.stdio[4]?.setEncoding("utf8").on("data", (chunk) => {
    const [first, ...more] = chunk.split("\0"), whole = [text + first, ...more];
    text = whole.pop();
    for (const {id, result, error} of whole.map((one) => JSON.parse(one))) { waiting.get(id)?.[error ? 1 : 0](error ? new Error(error.message) : result); waiting.delete(id); }
  });
  const send = (method, params = {}) => new Promise((...both) => {
    if (ended) return both[1](new Error("Chrome ended"));
    clearTimeout(timer);
    timer = setTimeout(() => browser.kill("SIGKILL"), seconds * 1000);
    waiting.set(++last, both);
    browser.stdio[3].write(`${JSON.stringify({id: last, method, params, sessionId})}\0`);
  });
  const run = async (expression) => {
    const {result, exceptionDetails} = await send("Runtime.evaluate", {expression, returnByValue: true, awaitPromise: true});
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const shot = async (scale) => Buffer.from((await send("Page.captureScreenshot", {format: "png", captureBeyondViewport: true, clip: {x: 0, y: 0, ...size, scale}})).data, "base64");
  try {
    const {targetId} = await send("Target.createTarget", {url: "about:blank"});
    ({sessionId} = await send("Target.attachToTarget", {targetId, flatten: true}));
    const {frameTree: {frame: {id: frameId}}} = await send("Page.getFrameTree");
    up = true;
    await send("Emulation.setEmulatedMedia", {features: [{name: "prefers-color-scheme", value: "light"}, {name: "prefers-reduced-motion", value: "no-preference"}]});
    return await work({
      async show(svg) {
        await send("Page.setDocumentContent", {frameId, html: SHEET(svg)});
        size = await run(`(async () => { const svg = document.querySelector("body > svg"), {width, height} = svg.viewBox.baseVal, size = {width: Math.ceil(width), height: Math.ceil(height)}; svg.style.width = size.width + "px"; svg.style.height = size.height + "px"; svg.getBoundingClientRect(); ${READY} return size; })()`);
        await send("Emulation.setDeviceMetricsOverride", {...size, deviceScaleFactor: 0, mobile: false});
      },
      png: () => shot(Math.min(LOOK_PNG_PX_PER_UNIT, MAX_PNG_LONGER_SIDE_PX / Math.max(size.width, size.height))),
      async pdf(svgs) {
        await send("Page.setDocumentContent", {frameId, html: SHEET(svgs.join(""))});
        await run(`(async () => {
          // what is hidden outside the first page is hidden on a wider one too
          document.head.append(Object.assign(document.createElement("style"), {textContent: "html, body { overflow: visible; }" + [...document.querySelectorAll("body > svg")].map((svg, n) => {
            const sides = [svg.viewBox.baseVal.width, svg.viewBox.baseVal.height].map(Math.ceil), scale = Math.min(1, ${MAX_PDF_PAGE_INCHES * CSS_PX_PER_INCH} / Math.max(...sides)), [width, height] = sides.map((side) => side * scale + "px");
            return "@page p" + n + " { size: " + width + " " + height + "; margin: 0; } body > svg:nth-of-type(" + (n + 1) + ") { page: p" + n + "; width: " + width + "; height: " + height + "; }";
          }).join("\\n")}));
          ${READY}
        })()`);
        return Buffer.from((await send("Page.printToPDF", {printBackground: true, preferCSSPageSize: true})).data, "base64");
      },
      async frames(leastMs, stepMs) {
        const roundOfBoards = await run(`(() => { document.querySelectorAll("svg").forEach((it) => it.pauseAnimations()); return Math.max(${leastMs}, ...document.getAnimations().map((it) => { it.pause(); return it.animationName.startsWith("d2Transition") ? it.effect.getTiming().duration : 0; })); })()`);
        const list = [];
        for (let at = 0; at < roundOfBoards; at += stepMs) {
          await run(`document.getAnimations().forEach((it) => { it.currentTime = ${at}; }); document.querySelectorAll("svg").forEach((it) => it.setCurrentTime(${at / 1000})); void 0`);
          list.push(await shot(1));
        }
        return list;
      },
    });
  } catch (error) {
    if (!up) return null;
    throw error;
  } finally {
    clearTimeout(timer);
    await stop(browser, folder);
  }
}
