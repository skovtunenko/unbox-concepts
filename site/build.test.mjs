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
  const ownPages = [...readme.matchAll(/https:\/\/skovtunenko\.github\.io\/unbox-concepts\/([^\s)#"]*)/g)].map(([, path]) => path.replace(/(^|\/)$/, "$1index.html"));
  assert.ok(ownPages.includes("flow/badge.json") && ownPages.includes("flow/index.html"), "the README has no SkillFlow badge");
  for (const path of ownPages) assert.ok(existsSync(join(folder, path)), `the README links to ${path}, which the build does not write`);
}));

test("the logo is one drawing: on the home page, in the icon of the tab, in the file of the README and in the strip of the websites, and each page names the version", () => inFolder((folder) => {
  const {status, stdout, stderr} = spawnSync(process.execPath, [BUILD, "--out", folder], {encoding: "utf8"});
  assert.equal(status, 0, stdout + stderr);
  const read = (path) => readFileSync(join(folder, path), "utf8"), home = read("index.html"), shapes = (svg) => svg.match(/ d="[^"]+"/g).join();
  const logo = /const LOGO = '(.*)';/.exec(read("assets/page.js"))[1], icon = read("assets/logo.svg");
  assert.ok(read("assets/page.js").includes(icon));
  assert.ok(shapes(home.match(/<div class="mast">.*/)[0]).startsWith(shapes(logo)));
  assert.ok(shapes(home.match(/<nav class="works".*<\/nav>/)[0]).endsWith(shapes(icon)));
  for (const path of ["index.html", "lessons/0001-start.html", "examples/kubernetes/lessons/0001-pod.html", "examples/kubernetes/reference/next.html"]) assert.equal(read(path).match(/<meta name="generator" content="Unbox Concepts [\d.]+"/g)?.length, 1, path);
}));

const EXAMPLE = inEitherLayout("build/unbox-concepts/evals/golden/C1");
test("each page of the example says that it is an example, and the topics to come are the ones that its newest lesson offers", () => inFolder((folder) => {
  const example = join(folder, "example"), site = join(folder, "site"), lesson = join(example, "lessons/0002-service.html");
  cpSync(EXAMPLE, example, {recursive: true});
  const text = readFileSync(lesson, "utf8");
  assert.ok(text.includes("checked> Deployment</label>"));
  writeFileSync(lesson, text.replace("checked> Deployment</label>", "checked> Rollouts</label>"));
  const {status, stdout, stderr} = spawnSync(process.execPath, [BUILD, "--example", example, "--out", site], {encoding: "utf8"});
  assert.equal(status, 0, stdout + stderr);
  const shown = join(site, "examples/kubernetes"), read = (path) => readFileSync(join(shown, path), "utf8");
  assert.match(read("assets/example.css"), /content: "Rollouts\\A Other workloads\\A Manifest and kubectl\\A and 6 more"/);
  assert.match(read("assets/course.js"), /\["reference\/next\.html", "To be continued"\]\];/);
  for (const path of readdirSync(shown, {recursive: true}).filter((one) => one.endsWith(".html"))) {
    assert.match(read(path), /class="example-line"/, path);
    if (!path.endsWith("next.html")) assert.match(read(path), /class="goes-on"[^]*?can open Rollouts, /, path);
  }
  const map = read("reference/next.html");
  assert.deepEqual([...map.matchAll(/data-comment="([^"]*)"><rect(?:(?!<\/a>)[^])*?<g class="stop">(?:(?!<\/g>)[^])*>(\d\d)<\/text>/g)].map(([, name, number]) => [number, name]), [["01", "Pod"], ["02", "Networking"]]);
  assert.equal(map.match(/<tbody>[^]*<\/tbody>/)[0].split("<tr>").length - 1, 9);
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
    walk: async () => {
      const phase = (name) => there(`.phase[data-phase="${name}"]:not([hidden])`), lesson = () => page.run("document.querySelector('#which-lesson').textContent");
      assert.equal(await page.run("document.querySelectorAll('.phase:not([hidden])').length"), 1);
      for (const to of ["answers", "map", "lesson", "remarks", "check", "update", "next", "lesson-2"]) {
        assert.equal(await lesson(), "Lesson 01");
        await tap(`.phase:not([hidden]) button[data-to="${to}"]`);
        assert.ok(await phase(to), `the button to "${to}" does not work`);
        assert.equal(await page.run("document.querySelector('.box.cur').dataset.to"), to.replace("-2", ""));
      }
      assert.equal(await lesson(), "Lesson 02");
      await tap('svg [data-to="next"]');
      assert.ok(await phase("next"), "a box of the drawing does not open its phase");
      await tap('.phase:not([hidden]) button[data-to="lesson-2"]');
    },
    crash: async () => { for (const state of ["Running", "Terminated"]) { await tap(`doc-machine .st[data-state="${state}"]`); await there(`.st.cur[data-state="${state}"]`); } },
    light: async () => { await smallMapSettled(page); for (const place of [1, 2, 3]) { assert.equal(await page.run("!!document.querySelector('.try.did[data-step=light]')"), false); await mouseAt(page, await centreOf(page, `#try-light a:nth-of-type(${place})`), false); } },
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

const PAGES = ["index.html", "examples/kubernetes/reference/next.html", "examples/kubernetes/lessons/0002-service.html", "reference/concepts.html", "reference/glossary.html", ...readdirSync(join(HERE, "lessons")).map((file) => `lessons/${file}`)];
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
          assert.equal(await page.run("document.querySelector('.open-lesson').href"), home + "examples/kubernetes/reference/concepts.html");
          assert.equal(await page.run("document.querySelector('#kubernetes').getAttribute('href')"), "examples/kubernetes/reference/concepts.html");
          if (name === "wide") {
            await page.run("(() => { const range = document.createRange(); range.setStart(document.querySelector('.asks li b').firstChild, 0); range.setEnd(document.querySelector('.asks li:last-child span').firstChild, 9); getSelection().addRange(range); })()");
            assert.ok(await until(page, "document.querySelector('.nw-tray')?.hidden === false"), `${place}: a selection over the pages of a course takes no remark`);
            await page.run("getSelection().removeAllRanges()");
            assert.ok(await until(page, "document.querySelector('.nw-tray').hidden"), place);
          }
          assert.deepEqual(await page.run("[...document.querySelectorAll('main h2')].map((one) => one.id)"), ["install", "guide", "examples"], place);
          assert.ok(await page.run("(() => { const pod = document.querySelector('.place').getBoundingClientRect(), frame = document.querySelector('.place').closest('.fig-frame').getBoundingClientRect(); return pod.left >= frame.left && pod.right <= frame.right; })()"), `${place}: the marked Pod is outside the view of the Kubernetes map`);
        }
        if (path === "reference/glossary.html") assert.deepEqual(await page.run("[...document.querySelectorAll('.nw-onmap')].filter((link) => { const middle = (one) => { const r = one.getBoundingClientRect(); return r.top + r.height / 2; }; return Math.abs(middle(link) - middle(link.querySelector('.go'))) > 1; }).length"), 0, `${place}: an arrow is off the middle of its link`);
        if (path.endsWith("next.html")) {
          assert.ok(await page.run("[...document.querySelectorAll('.taught')].every((one) => { const r = one.getBoundingClientRect(), frame = one.closest('.fig-frame').getBoundingClientRect(); return r.left >= frame.left && r.right <= frame.right; })"), `${place}: a part with a lesson is outside the view of the map`);
          await page.run("document.querySelector('#topic').focus()");
          await page.send("Input.insertText", {text: "our payment service"});
          assert.equal(await page.run("document.querySelector('#phrase').textContent"), "use unbox concepts to learn our payment service");
          assert.equal(await page.run("new URL(document.querySelector('.yours a').href).hash"), "#install");
        }
        if (name === "wide") {
          const inMenu = await page.run("(() => { const link = document.querySelector('.nw-toc.rail [href$=\"/kubernetes/reference/concepts.html\"]'), r = link.getBoundingClientRect(); return document.elementFromPoint(r.left + 20, r.top + r.height / 2) === link; })()");
          assert.ok(inMenu, `${place}: the menu does not show the Kubernetes course`);
          for (const height of [950, 899, 800, 780]) {
            await page.send("Emulation.setDeviceMetricsOverride", {width: 1400, height, deviceScaleFactor: 1, mobile: false});
            await still(page);
            const menu = await page.run(`(${linksOfTheMenu})()`);
            if (height === 950) assert.deepEqual(menu.course.hidden, [], `${place}: the menu hides links at ${height} px`);
            for (const [list, {shown, lost}] of Object.entries(menu)) {
              assert.ok(shown > 0, `${place}: the menu shows no link of the ${list} at ${height} px`);
              assert.deepEqual(lost, [], `${place}: the ${list} does not scroll to these links at ${height} px`);
            }
          }
          await page.send("Emulation.setDeviceMetricsOverride", {width: 1400, height: 950, deviceScaleFactor: 1, mobile: false});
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

const linksOfTheMenu = () => {
  const isSeen = (link) => { const r = link.getBoundingClientRect(); return document.elementFromPoint(r.left + 60, r.top + r.height / 2) === link; };
  const isReached = (link) => { link.scrollIntoView({block: "nearest", behavior: "instant"}); return isSeen(link); };
  const names = (links) => links.map((link) => link.textContent);
  return Object.fromEntries(["course", "contents"].map((list) => {
    const links = [...document.querySelectorAll(`.nw-toc.rail .nw-${list} .nw-list a`)], hidden = links.filter((link) => !isSeen(link));
    return [list, {shown: links.length - hidden.length, hidden: names(hidden), lost: names(links.filter((link) => !isReached(link)))}];
  }));
};
const everyDrawing = () => {
  document.querySelectorAll("details").forEach((fold) => { fold.open = true; });
  document.querySelectorAll(".pl-depth button:last-child").forEach((all) => all.click());
  window.drawings = [...document.querySelectorAll("main svg")].filter((svg) => !svg.parentElement.closest("svg, button") && svg.checkVisibility() && svg.getBoundingClientRect().width > 200);
  return drawings.length;
};
const cornersOfItsCard = (at) => {
  const card = drawings[at].parentElement;
  card.scrollIntoView({block: "center"});
  const {left, top, right, bottom} = card.getBoundingClientRect();
  if (!card.contains(document.elementFromPoint(left + 4, top + 4))) throw new Error("something covers the corner of the card");
  return [[left + 4, top + 4], [right - 4, bottom - 4]];
};
const whatTheDragTook = (at) => ({drawing: drawings[at].getAttribute("aria-label"), blocks: document.querySelector(".nw-pop.feedback .nw-path")?.textContent.match(/ · (\d+) blocks$/)?.[1] ?? null, text: getSelection().toString()});

test("a mouse selection from the corner of the card takes the blocks of each drawing on each page, and no text", {timeout: 240_000, skip}, () => inFolder(async (folder) => {
  const site = join(folder, "site"), {home, stop} = await serve(site), page = await open("about:blank", folder, "true", "1400,1200");
  const pages = readdirSync(site, {recursive: true}).filter((path) => path.endsWith(".html") && !path.startsWith("flow")), missed = [], withDrawings = [];
  const mouse = (type, [x, y], buttons = 1) => page.send("Input.dispatchMouseEvent", {type, x, y, button: "left", buttons, clickCount: 1});
  try {
    for (const path of pages) {
      await visit(page, home + path, [1400, 1200]);
      const count = await page.run(inPage(everyDrawing));
      if (count) withDrawings.push(path);
      for (let at = 0; at < count; at++) {
        await still(page);
        const [from, to] = await page.run(inPage(cornersOfItsCard, at));
        await mouse("mouseMoved", from, 0);
        await mouse("mousePressed", from);
        for (const part of [0.3, 0.7, 1]) await mouse("mouseMoved", from.map((start, axis) => start + (to[axis] - start) * part));
        await mouse("mouseReleased", to, 0);
        await page.passes(200);
        const took = await page.run(inPage(whatTheDragTook, at));
        if (!took.blocks || took.text) missed.push({path, ...took});
        await page.send("Input.dispatchKeyEvent", {type: "rawKeyDown", key: "Escape", windowsVirtualKeyCode: 27});
        await page.send("Input.dispatchKeyEvent", {type: "keyUp", key: "Escape", windowsVirtualKeyCode: 27});
        await page.run("getSelection().removeAllRanges(); true");
      }
    }
    assert.deepEqual(missed, []);
    for (const path of ["index.html", "reference/concepts.html", "examples/kubernetes/reference/concepts.html"]) assert.ok(withDrawings.includes(path), `no drawing found on ${path}`);
  } finally { await page.close(); stop(); }
}));
