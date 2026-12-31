import assert from "node:assert/strict";
import {spawn, spawnSync} from "node:child_process";
import {cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {pathToFileURL} from "node:url";
import {inflateRawSync} from "node:zlib";

const ROOT = [join(import.meta.dirname, ".."), join(import.meta.dirname, "../../..")].find((folder) => existsSync(join(folder, "skills")));
const inEitherLayout = (path) => [join(ROOT, path), join(ROOT, path.replace("/", "/productivity/"))].find((one) => existsSync(one));
const {skip} = await import(pathToFileURL(inEitherLayout("build/unbox-concepts/chrome/chrome-page.mjs")).href);
const {centreOf, clickOn, errorsOf, inPage, mouseAt, open, smallMapSettled, still, TEXTS_WITH_LOW_CONTRAST, until, visit, watchErrors} = await import(pathToFileURL(inEitherLayout("build/unbox-concepts/tests/browser.mjs")).href);

const HERE = import.meta.dirname, BUILD = join(HERE, "build.mjs"), SKILL = inEitherLayout("skills/unbox-concepts");
const inFolder = async (run) => { const folder = mkdtempSync(join(tmpdir(), "unbox-site-test-")); try { await run(folder); } finally { rmSync(folder, {recursive: true, force: true, maxRetries: 5}); } };

for (const [name, from, to, says] of [
  ["an action that the guide does not answer", "const REQS = [", "const REQS = [['shorter', 'Make it shorter'], ", /no answer for the action shorter/],
  ["a button that is gone", "addPhrase:", "addWords:", /names the button "addPhrase"/],
]) test(`the build stops at ${name}`, () => inFolder((folder) => {
  const skill = join(folder, "skill"), file = join(skill, "assets/page.js");
  cpSync(SKILL, skill, {recursive: true});
  const runtime = readFileSync(file, "utf8");
  assert.ok(runtime.includes(from), `page.js has no ${from}`);
  writeFileSync(file, runtime.replaceAll(from, to));
  const {status, stderr} = spawnSync(process.execPath, [BUILD, "--skill", skill, "--out", join(folder, "site")], {encoding: "utf8"});
  assert.equal(status, 1);
  assert.match(stderr, says);
}));

test("the build finds no error in the guide, and each statement was compared with the skill", () => inFolder((folder) => {
  const {status, stdout, stderr} = spawnSync(process.execPath, [BUILD, "--out", folder], {encoding: "utf8"});
  assert.equal(status, 0, stdout + stderr);
}));

test("the SkillFlow badge of the README shows the version of the flow file and opens that flow in the playground under the name of the skill", () => inFolder((folder) => {
  const {status, stdout, stderr} = spawnSync(process.execPath, [BUILD, "--out", folder], {encoding: "utf8"});
  assert.equal(status, 0, stdout + stderr);
  const flow = readFileSync(inEitherLayout("build/unbox-concepts/flow.kdl"), "utf8");
  const [, packed] = readFileSync(join(folder, "flow/index.html"), "utf8").match(/http-equiv="refresh" content="0;url=https:\/\/skovtunenko\.github\.io\/skillflow\/play\/\?skill=unbox-concepts#kdl=([\w-]+)"/);
  assert.equal(inflateRawSync(Buffer.from(packed, "base64url")).toString(), flow);
  assert.ok(flow.split("\n", 1)[0].includes(`skill-version="${JSON.parse(readFileSync(join(folder, "flow/badge.json"), "utf8")).message.slice(1)}"`));
  const readme = decodeURIComponent(readFileSync([join(HERE, "../public/README.md"), join(HERE, "../README.md")].find((file) => existsSync(file)), "utf8"));
  const ownPages = [...readme.matchAll(/https:\/\/skovtunenko\.github\.io\/unbox-concepts\/([^\s)#]*)/g)].map(([, path]) => path.replace(/(^|\/)$/, "$1index.html"));
  assert.ok(ownPages.includes("flow/badge.json") && ownPages.includes("flow/index.html"), "the README has no SkillFlow badge");
  for (const path of ownPages) assert.ok(existsSync(join(folder, path)), `the README links to ${path}, which the build does not write`);
}));

const serve = async (out) => {
  const server = spawn(process.execPath, [BUILD, "--serve", "--out", out], {env: {...process.env, PORT: "0"}, stdio: ["ignore", "pipe", "inherit"]});
  let text = "";
  const home = await new Promise((ready, fail) => {
    server.stdout.on("data", (chunk) => { text += chunk; const at = /http:\S+/.exec(text.slice(text.lastIndexOf(out)))?.[0]; if (at) ready(at); });
    server.on("exit", () => fail(new Error(`the website was not built\n${text}`)));
  });
  return {home, stop: () => server.kill()};
};

const gesturesOn = (page, phone, picture) => {
  const there = (selector) => until(page, `!!document.querySelector(${JSON.stringify(selector)})`);
  const press = (selector) => page.run(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const sign = (name) => page.run(inPage((says) => [...document.querySelectorAll(".nw-sign")].find((one) => says === (one.getAttribute("aria-label") ?? one.textContent.trim())).click(), name));
  const tap = async (selector) => {
    if (!phone) return clickOn(page, selector);
    const [x, y] = await centreOf(page, selector);
    await page.send("Input.dispatchTouchEvent", {type: "touchStart", touchPoints: [{x, y}]});
    await page.send("Input.dispatchTouchEvent", {type: "touchEnd", touchPoints: []});
  };
  const openRow = async (id) => { if (!await page.run(`document.querySelector('#${id}').classList.contains('open')`)) await tap(`#${id} > .pl-row`); };
  const openRemark = async (target) => {
    if (phone) { await tap(target); await page.passes(400); await tap(target); return; }
    await mouseAt(page, await centreOf(page, target), false);
    await there(".nw-plus.show");
    await mouseAt(page, await page.run("(() => { const r = document.querySelector('.nw-plus').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()"));
  };
  return {
    there,
    tap,
    walk: async () => { for (const state of ["questions", "map", "lesson"]) { await tap(`doc-machine .st[data-state="${state}"]`); await there(`.st.cur[data-state="${state}"]`); } },
    open: () => openRow("mission"),
    light: async () => { await smallMapSettled(page); await mouseAt(page, await centreOf(page, "#try-light"), false); },
    peek: async () => { await tap("#try-peek"); await until(page, "document.querySelector('iframe.nw-peek')?.offsetHeight > 40"); },
    expand: async () => { await openRow("concept-map"); await tap("#signs .nw-view-open"); },
    files: () => tap("#record summary"),
    arrow: async () => {
      await openRemark('#feedback .msg[data-step="3"]');
      await there(".nw-pop.feedback textarea");
      await page.run("document.querySelector('.nw-pop.feedback textarea').focus()");
      await page.send("Input.insertText", {text: "Show me exactly what to paste."});
      await press(".nw-pop .nw-btn.primary");
      await tap(".nw-respond");
      await there(".nw-sheet pre");
      assert.match(await page.run("document.querySelector('.nw-sheet pre').textContent"), /you → agent: paste[^]*?Show me exactly what to paste\./);
      assert.equal(await page.run("!!document.querySelector('.try.did[data-step=remark], .try.did[data-step=respond]')"), false);
      await press(".nw-sheet header .nw-btn");
    },
    remark: async () => { await openRemark("#practice"); await there(".nw-pop.feedback"); await sign("Example"); await picture("window"); await press(".nw-pop .nw-btn.primary"); },
    respond: async () => { await tap(".nw-respond"); await there(".nw-sheet pre"); },
    phrase: async () => {
      await page.run("(() => { const word = document.querySelector('#practice'), range = document.createRange(); word.scrollIntoView({block: 'center'}); range.setStart(word.firstChild, 2); range.setEnd(word.firstChild, 17); getSelection().removeAllRanges(); getSelection().addRange(range); })()");
      await there(".nw-take"); await press(".nw-take"); await there(".nw-pop.feedback"); await sign("Not clear"); await press(".nw-pop .nw-btn.primary");
    },
  };
};

const PAGES = ["index.html", "reference/concepts.html", "reference/glossary.html", ...readdirSync(join(HERE, "lessons")).map((file) => `lessons/${file}`)];
const STEPS = "[...document.querySelectorAll('.try')].filter((one) => getComputedStyle(one).display !== 'none').map((one) => one.dataset.step)";

test("a reader can do each step of the guide on a wide screen and on a phone", {timeout: 240_000, skip}, () => inFolder(async (folder) => {
  const {home, stop} = await serve(join(folder, "site")), page = await open("about:blank", folder, "true", "1400,950"), shots = process.env.SHOTS;
  try {
    await watchErrors(page);
    for (const [name, size] of [["wide", [1400, 950]], ["phone", [390, 844]]]) {
      await page.send("Emulation.setTouchEmulationEnabled", {enabled: name === "phone"});
      for (const path of PAGES) {
        const place = `${name}-${path.replace(/^.*\/|\.html$/g, "")}`;
        const picture = async (what) => {
          if (!shots) return;
          mkdirSync(shots, {recursive: true});
          await still(page);
          writeFileSync(join(shots, `${place}-${what}.png`), Buffer.from((await page.send("Page.captureScreenshot", {format: "png"})).data, "base64"));
        };
        const guide = gesturesOn(page, name === "phone", picture);
        await visit(page, home + path, size);
        await page.run("localStorage.clear()");
        await visit(page, home + path, size);
        if (name === "wide") await smallMapSettled(page);
        if (path === "index.html") assert.ok(await guide.there(".works [aria-current]"), `${place}: no strip of the websites`);
        await picture("top");
        if (path === "index.html") {
          assert.equal(await page.run("document.querySelector('.repo').href"), "https://github.com/skovtunenko/unbox-concepts");
          assert.equal(await page.run("document.querySelector('.open-lesson').href"), home + "examples/kubernetes/lessons/0002-service.html#selector");
          assert.equal(await page.run("document.querySelector('#kubernetes').getAttribute('href')"), "examples/kubernetes/reference/concepts.html");
          for (const [choice, pods] of [[2, ["Pod 2"]], [3, ["Pod 3"]], [1, ["Pod 1", "Pod 2"]]]) {
            await guide.tap(`.network label:nth-of-type(${choice})`);
            assert.deepEqual(await page.run("[...document.querySelectorAll('.pods .match b')].map(b => b.textContent)"), pods, place);
            assert.equal(await page.run("document.querySelectorAll('.network path.match').length"), pods.length);
          }
        }
        for (const step of await page.run(STEPS)) {
          await guide[step]();
          assert.ok(await guide.there(`.try.did[data-step="${step}"]`), `${place}: the step "${step}" does not work`);
          await picture(step);
          if (step === "respond") assert.match(await page.run("document.querySelector('.nw-sheet pre').textContent"), new RegExp(`^Page: \`${home}${path}`, "m"));
          await page.run("document.querySelector('.nw-sheet header .nw-btn')?.click(); document.querySelector('dialog.nw-view')?.close(); true");
          if (step === "respond") assert.equal(await page.run("document.querySelectorAll('[data-answer]:not([hidden])').length"), 1, `${place}: no answer for the chosen action`);
        }
        await still(page);
        assert.ok(await page.run("document.documentElement.scrollWidth <= innerWidth"), `${place}: the page scrolls to the side`);
        assert.deepEqual([...await errorsOf(page), ...await page.run(TEXTS_WITH_LOW_CONTRAST)], [], place);
      }
    }
  } finally { await page.close(); stop(); }
}));
