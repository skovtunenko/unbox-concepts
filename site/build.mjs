// build.mjs: builds the website of Unbox Concepts: the home page, the guide that the skill makes about itself, the examples, and flow/, which the SkillFlow badge of the README shows and opens.
//   node build.mjs [--skill <folder>] [--example <folder>] [--out <folder>] [--compared] [--serve]
//   --out       default: a new temporary folder
//   --compared  record that somebody compared the guide with the present files of the skill: writes reviewed.json and assets/compared.json
//   --serve     show the website, also when the check of the pages finds errors. PORT sets the port, 4173 by default
// All that the skill owns comes from the skill: page.js, page.css, the names of the buttons and the list of the actions.
// The build stops when the guide names a button that is gone, lacks the answer for an action, or has a statement that nobody compared with the skill.
import {createHash} from "node:crypto";
import {cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync} from "node:fs";
import {createServer} from "node:http";
import {tmpdir} from "node:os";
import {dirname, extname, join, resolve} from "node:path";
import {spawnSync} from "node:child_process";
import {parseArgs} from "node:util";
import {deflateRawSync} from "node:zlib";
import {worksCss, worksNav} from "./works.mjs";

const here = import.meta.dirname, root = [join(here, ".."), join(here, "../../..")].find((folder) => existsSync(join(folder, "skills")));
const inEitherLayout = (kind, rest = "") => [join(root, kind, "unbox-concepts", rest), join(root, kind, "productivity/unbox-concepts", rest)].find((folder) => existsSync(folder));
const {values: flags} = parseArgs({options: {skill: {type: "string"}, example: {type: "string"}, out: {type: "string"}, compared: {type: "boolean"}, serve: {type: "boolean"}}});
const skill = resolve(flags.skill ?? inEitherLayout("skills")), example = resolve(flags.example ?? inEitherLayout("build", "evals/golden/C1")), site = resolve(flags.out ?? mkdtempSync(join(tmpdir(), "unbox-concepts-site-")));
const source = (name) => readFileSync(join(here, name), "utf8");
const stop = (text) => { console.error(`✗ ${text}`); process.exit(1); };

const version = readFileSync(join(skill, "SKILL.md"), "utf8").match(/^  version: "([^"]+)"$/m)[1];
const runtime = readFileSync(join(skill, "assets/page.js"), "utf8");
const taken = (what, pattern) => new Function(`return ${runtime.match(pattern)?.[1] ?? stop(`page.js has no ${what} where the build looks for it`)}`)();
const labels = taken("English labels", /^  en: (\{.*\}),$/m), asked = taken("list of actions", /^const REQS = (\[\[.*\]\]);$/m);
const actions = [...asked, ["gone", "Remove"]], answers = JSON.parse(source("answers.json"));
const without = actions.filter(([key]) => !answers[key]).map(([key]) => key), old = Object.keys(answers).filter((key) => !actions.some(([one]) => one === key));
if (without.length) stop(`answers.json has no answer for the action ${without.join(", ")} of the skill`);
if (old.length) stop(`answers.json answers the action ${old.join(", ")}, which the skill does not have`);

const rows = JSON.parse(source("glossary.json"));
const parts = {
  repo: "https://github.com/skovtunenko/unbox-concepts/blob/main/skills/unbox-concepts",
  actions: `<table><thead><tr><th>Action</th><th>What the agent does</th></tr></thead><tbody>${actions.map(([key]) => `<tr><td>${labels[key]}</td><td>${labels[`${key}Title`]}</td></tr>`).join("")}</tbody></table>`,
  answers: actions.map(([key, name]) => `<div class="card" data-answer="${name}" hidden><h4>${labels[key]}</h4><p>${answers[key]}</p></div>`).join("\n    "),
  glossary: [...new Set(rows.map(([group]) => group))].map((group) => `  <h2 data-group="${group}"></h2>\n  <table>\n    <thead><tr><th>Name</th><th>What it is</th><th>What it is physically</th></tr></thead>\n    <tbody>\n${rows.filter(([one]) => one === group).map(([, id, name, lesson, is, form]) => `      <tr id="${id}"><td><b>${name}</b> <a href="concepts.html#${id}">on the map</a> <a href="../lessons/${lesson}.html#${id}">lesson</a></td><td>${is}</td><td>${form}</td></tr>`).join("\n")}\n    </tbody>\n  </table>`).join("\n"),
};
const filled = (html, own = {}) => html.replace(/\{\{(\w+)\}\}/g, (_, key) => own[key] ?? parts[key] ?? labels[key] ?? stop(`the guide names the button "${key}", which the skill does not have`));
const page = (up, title, body, head = "") => `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${title}</title>\n<link rel="stylesheet" href="${up}assets/page.css"><link rel="stylesheet" href="${up}assets/try.css">${head}<script src="${up}assets/course.js"></script><script src="${up}assets/page.js"></script><script src="${up}assets/try.js"></script>\n</head>\n<body>\n${body.trim()}\n</body>\n</html>\n`;
const h1 = (html) => html.match(/<h1>(.*?)<\/h1>/)[1];

const out = {};
for (const name of ["reference/concepts.html", "reference/glossary.html", ...readdirSync(join(here, "lessons")).map((file) => `lessons/${file}`)]) {
  const body = filled(source(name));
  out[name] = page("../", h1(body), body);
}
const DOUBLE_FRAME = /(<a href="#map-[^>]*>)<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" rx="9"\/>/g;
const wholeMap = source("reference/concepts.html").match(/<figure>[\s\S]*?<\/figure>/)[0]
  .replace(DOUBLE_FRAME, (all, _, x, y, w, h) => `${all}<rect class="nw-inner" x="${+x + 4}" y="${+y + 4}" width="${w - 8}" height="${h - 8}" rx="6"/>`)
  .replace("../lessons/0002-pages.html#kubernetes", "../examples/kubernetes/reference/concepts.html")
  .replaceAll('href="#map-', 'href="reference/concepts.html#map-').replaceAll("../", "").replace("<figure>", '<figure class="draw">');
const service = readFileSync(join(example, "lessons/0002-service.html"), "utf8");
const drawing = service.match(/<doc-claim id="selector"[^>]*>[^]*?<svg\b([^]*?)<\/svg>/)?.[1] ?? "";
const values = Array.from(drawing.matchAll(/<text class="m eg"[^>]*>([\w: ,.-]+)<\/text>/g), m => m[1]);
if (values.length !== 4 || values[0] !== values[1]) stop("Check the home page against the selector and three Pods in the Service lesson");
const pods = values.slice(1).map((value, i) => `<a href="examples/kubernetes/lessons/0001-pod.html"><b>Pod ${i + 1}</b><samp>${value}</samp></a>`).join("");
const selectors = values.slice(1).map((value, i) => `<label><input type="radio" name="selector" value="${value}"${i ? "" : " checked"}><samp>${value}</samp></label>`).join("");
const home = filled(source("home.html"), {map: wholeMap, strip: worksNav("unbox-concepts"), selectors, pods});
out["index.html"] = page("", h1(home), home, `<link rel="stylesheet" href="assets/home.css"><style>${worksCss}</style><meta name="generator" content="Unbox Concepts ${version}">`);
for (const file of readdirSync(join(here, "assets"))) out[`assets/${file}`] = source(`assets/${file}`);

const flow = readFileSync(inEitherLayout("build", "flow.kdl"), "utf8"), flowVersion = flow.match(/^skillflow .*?\bskill-version="([^"]+)"/)?.[1] ?? stop("flow.kdl has no skill-version on its first line");
const graph = `https://skovtunenko.github.io/skillflow/play/?skill=unbox-concepts#kdl=${deflateRawSync(flow).toString("base64url")}`, LINK_LIMIT = 32_000;
if (graph.length > LINK_LIMIT) stop(`the link to the flow has ${graph.length} characters, more than ${LINK_LIMIT}`);
out["flow/index.html"] = `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">\n<meta name="color-scheme" content="light dark"><title>Flow graph of Unbox Concepts</title>\n<meta http-equiv="refresh" content="0;url=${graph}">\n</head>\n<body><a href="${graph}">Open the flow graph of Unbox Concepts in SkillFlow</a></body>\n</html>\n`;
out["flow/badge.json"] = JSON.stringify({schemaVersion: 1, label: "skillflow", message: `v${flowVersion}`, color: "115bcd", logoSvg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 1.5 12 13"><path d="M3 2.5h4v3H3zM9 10.5h4v3H9zM5 5.5V8h6v2.5" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'});

const shown = join(site, "examples/kubernetes");
for (const part of ["assets", "lessons", "reference"]) cpSync(join(example, part), join(shown, part), {recursive: true});
out["examples/kubernetes/assets/course.js"] = readFileSync(join(example, "assets/course.js"), "utf8").replace("window.COURSE = [", 'window.COURSE = [["../../index.html", "← Unbox Concepts"], ');
for (const [name, text] of Object.entries(out)) {
  const secret = text.match(/\p{Script=Cyrillic}+|sergio|\/Users\/[^"\s]*/iu);
  if (secret) stop(`${name} holds "${secret[0]}": the website is in English and has no personal data`);
  mkdirSync(dirname(join(site, name)), {recursive: true});
  writeFileSync(join(site, name), text);
}
for (const folder of [site, shown]) for (const file of ["page.css", "page.js"]) cpSync(join(skill, "assets", file), join(folder, "assets", file));

const TEACHES = {"SKILL.md": ["0001-start", "0004-files"], "MISSION-FORMAT.md": ["0001-start"], "PAGE-BLOCKS.md": ["0002-pages", "0003-remarks"], "CONCEPT-FORMAT.md": ["0002-pages"], "MAP-FORMAT.md": ["0002-pages"], "SELF-CHECK-FORMAT.md": ["0002-pages"], "RESPONSE-FORMAT.md": ["0003-remarks"]};
const review = join(here, "reviewed.json"), now = Object.fromEntries(Object.keys(TEACHES).map((file) => [file, createHash("sha256").update(readFileSync(join(skill, file), "utf8").replace(/^  version: .*$/m, "")).digest("hex").slice(0, 12)]));
if (flags.compared) writeFileSync(review, `${JSON.stringify(now, null, 2)}\n`);
const before = JSON.parse(readFileSync(review, "utf8"));
for (const [file, lessons] of Object.entries(TEACHES)) if (before[file] !== now[file]) console.log(`⚠ ${file} changed after the last review: read ${lessons.map(lesson => `lessons/${lesson}.html`).join(" and ")} again`);

const check = spawnSync(process.execPath, [join(skill, "scripts/page.mjs"), site, ...(flags.compared ? ["--compared"] : [])], {encoding: "utf8"});
if (flags.compared) cpSync(join(site, "assets/compared.json"), join(here, "assets/compared.json"));
console.log(check.stdout + check.stderr);
if (check.status) console.error("✗ correct the sources beside build.mjs; after you compared the listed statements with the skill, run build.mjs --compared");
if (check.status && !flags.serve) process.exit(1);
console.log(site);

if (flags.serve) {
  const TYPES = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml"};
  createServer((request, response) => {
    const path = new URL(request.url, "http://localhost").pathname.replace(/^\/unbox-concepts/, "").replace(/\/$/, "/index.html"), file = join(site, path);
    if (!existsSync(file)) { response.writeHead(404).end(); return; }
    response.writeHead(200, {"content-type": `${TYPES[extname(file)] ?? "application/octet-stream"}; charset=utf-8`}).end(readFileSync(file));
  }).listen(+(process.env.PORT ?? 4173), "localhost", function () { console.log(`http://localhost:${this.address().port}/unbox-concepts/`); });
}
