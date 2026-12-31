const NW = {};
const HAS_DOM = typeof document !== 'undefined';

/* ───────────────────────── utils ───────────────────────── */
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const words = (s, n) => { const w = String(s).trim().split(/\s+/); return w.slice(0, n).join(' ') + (w.length > n ? '…' : ''); };
const WIDE_LETTER = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\uff01-\uff60]/g;
const columnsOf = (text) => text.length + 0.8 * (text.match(WIDE_LETTER)?.length ?? 0);
function dedent(text) {
  const lines = String(text).replace(/\t/g, '  ').split('\n');
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  const ind = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length), 999);
  return lines.map((l) => l.slice(ind === 999 ? 0 : ind)).join('\n');
}
/** A block's source: its <script type="text/plain"> child if present, else its own text. */
function srcOf(el) {
  const s = el.querySelector(':scope > script[type="text/plain"]');
  return dedent(s ? s.textContent : [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(''));
}
const MARK = { '+': 'new', '-': 'gone', '~': 'mod', '!': 'hl' };
function takeMark(line) { const m = line.match(/^([+\-~!])\s+(?=\S)|^([+\-!])(?=[A-Za-z_])/); return m && !/^--/.test(line) && !/^->/.test(line) ? [MARK[m[1] || m[2]], line.slice(m[0].length)] : [null, line]; }
NW.util = { esc, dedent, srcOf };

/* ───────────────────────── parsers (pure) ───────────────────────── */
const SHAPES = new Set(['box', 'pill', 'diamond', 'db', 'circle', 'note', 'hex', 'actor']);
const TONES = new Set(['amber', 'red', 'muted', 'ink']);
const EDGE_RE = /^(\S+)\s+(<?)(-->|->|=>|==>|-x->|\.\.>|--(?=\s))\s*(\S+?)(?:\s*:\s*(.*))?$/;

NW.shownTone = (n) => (n.group && !n.mark ? '' : n.tone);

/** Flow DSL → { nodes:{id:{id,label,sub,shape,tone,mark,href,detail}}, edges:[], grid:[[id|null]], groups:[{label,ids,group}], dir, errors:[] } */
NW.parseFlow = function parseFlow(text) {
  const m = { nodes: {}, order: [], edges: [], grid: [], groups: [], dir: 'TB', errors: [] };
  const node = (id, ln) => { if (!/^[\w.-]+$/.test(id)) m.errors.push(`line ${ln}: bad node id "${id}" — use letters, digits, ".", "_" and "-" with no space, and put the text after "=": id = Label`); if (!m.nodes[id]) { m.nodes[id] = { id, label: id, sub: '', shape: 'box', tone: '', group: '', mark: null, href: '', detail: [] }; m.order.push(id); } return m.nodes[id]; };
  let last = null;
  text.split('\n').forEach((raw, i) => {
    const ln = i + 1;
    if (!raw.trim() || /^\s*\/\//.test(raw)) return;
    if (/^\s+\S/.test(raw) && last) { last.detail.push(raw.trim()); return; }   // indented → detail of previous node
    let line = raw.trim(); last = null;
    let [mark, rest] = takeMark(line); line = rest;
    let mm;
    if ((mm = line.match(/^dir\s*[:=]?\s*(LR|TB)$/i))) { m.dir = mm[1].toUpperCase(); return; }
    if (line.startsWith('|')) {                                                     // grid row
      const cells = line.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      m.grid.push(cells.map((c) => (c && c !== '.' && c !== '·') ? (node(c, ln), c) : null)); return;
    }
    if ((mm = line.match(/^group\s+(?:"([^"]+)"|([^:@]+?))(?:\s+@([\w-]+))?\s*:\s*(.+)$/i))) {
      const ids = mm[4].split(/[\s,]+/).filter(Boolean); ids.forEach((id) => node(id, ln));
      m.groups.push({ label: mm[1] || mm[2], ids, group: mm[3] || '' }); return;
    }
    if ((mm = line.match(EDGE_RE))) {
      const [, a, back, op, b, said] = mm; node(a, ln); node(b, ln); if (back) m.errors.push(`line ${ln}: "${a} <-> ${b}" has two arrow heads — write one line for each direction, each with its own verb: ${a} -> ${b} : … and ${b} -> ${a} : …`); const count = (said || '').match(/\s*\[([\w.*]{1,5}):([\w.*]{1,5})\]\s*$/), label = count ? said.slice(0, count.index) : said;   // ubc: [1:N] at the end of a label puts 1 and N at the two ends of the line, and "--" is a line with no arrow head
      m.edges.push({ from: a, to: b, counts: count && [count[1], count[2]], plain: op === '--', label: (label || '').trim(), dash: op === '-->' || op === '..>', bold: op === '=>' || op === '==>', mark, ln }); return;
    }
    if ((mm = line.match(/^([\w.-]+)\s*=\s*(.*)$/))) {                               // node def
      const n = node(mm[1], ln); let body = mm[2];
      const attr = body.match(/\[([^\]]*)\]\s*$/); if (attr) { body = body.slice(0, attr.index).trim();
        attr[1].split(/[\s,]+/).filter(Boolean).forEach((t) => { if (SHAPES.has(t)) n.shape = t; else if (t === 'hatch') n.hatch = true; else if (TONES.has(t)) n.tone = t; else if (t.startsWith('@')) n.group = t.slice(1); else if (t.startsWith('#') || /\.html?(#|$)/.test(t)) n.href = t;   /* ubc: a link to another page too */ else m.errors.push(`line ${ln}: unknown node attribute "${t}" — use one of these (shapes: ${[...SHAPES].join(' ')}; tones: ${[...TONES].join(' ')}; the group of the concept: @id; hatch, with hatch="what it means" on the <doc-flow>)`); }); }
      const parts = body.split(/\s+\/\s+/); n.label = parts[0].replace(/\\n/g, '\n') || n.id; n.sub = parts.slice(1).join(' / ');
      if (mark) n.mark = mark; last = n; return;
    }
    if (/^[\w.-]+$/.test(line)) { const n = node(line, ln); if (mark) n.mark = mark; last = n; return; }
    m.errors.push(`line ${ln}: couldn't parse "${line}" — expected  id = Label [attrs]  |  a -> b : label  |  | a | b |  |  group Name: a b`);
  });
  // grid sanity
  const seen = {}; m.grid.forEach((row, r) => row.forEach((id, c) => { if (!id) return; if (seen[id]) m.errors.push(`grid: "${id}" appears twice (${seen[id]} and ${r},${c}) — leave it in one cell and write "." in the other`); seen[id] = `${r},${c}`; }));
  if (m.grid.length) m.order.forEach((id) => { if (!seen[id]) m.errors.push(`grid: node "${id}" is used but has no cell — add it to a | row |`); });
  return m;
};

/** Sequence DSL → { actors:[{id,label}], steps:[{kind:'msg'|'note'|'div', ...}], errors } */
NW.parseSeq = function parseSeq(text) {
  const m = { actors: [], steps: [], errors: [] }; const idx = {};
  const actor = (id, label, group) => { if (!(id in idx)) { idx[id] = m.actors.length; m.actors.push({ id, label: label || id, group: '' }); } else if (label) m.actors[idx[id]].label = label; if (group) m.actors[idx[id]].group = group; };
  text.split('\n').forEach((raw, i) => {
    const ln = i + 1; let line = raw.trim(); if (!line || line.startsWith('//')) return;
    let mm;
    if ((mm = line.match(/^participants?\s*:\s*(.+)$/i))) { mm[1].match(/[\w.-]+(?:\s+"[^"]*")?(?:\s+@[\w-]+)?/g).forEach((p) => { const q = p.match(/^([\w.-]+)(?:\s+"([^"]*)")?(?:\s+@([\w-]+))?/); actor(q[1], q[2], q[3]); }); return; }
    if ((mm = line.match(/^---+\s*(.*?)\s*-*$/))) { m.steps.push({ kind: 'div', text: mm[1] }); return; }
    if ((mm = line.match(/^note\s+(?:over|on)\s+([\w.,\s-]+?)\s*:\s*(.+)$/i))) { const ids = mm[1].split(/[\s,]+/).filter(Boolean); ids.forEach((a) => actor(a)); m.steps.push({ kind: 'note', over: ids, text: mm[2] }); return; }
    let [mark, rest] = takeMark(line);
    if ((mm = rest.match(EDGE_RE))) { const [, a, back, op, b, label] = mm; actor(a); actor(b); if (back) m.errors.push(`line ${ln}: "${a} <-> ${b}" has two arrow heads — write one line for each direction, each with its own verb: ${a} -> ${b} : … and ${b} -> ${a} : …`); m.steps.push({ kind: 'msg', from: a, to: b, text: (label || '').trim(), dash: op === '-->' || op === '..>', lost: op === '-x->', mark, ln }); return; }
    m.errors.push(`line ${ln}: couldn't parse "${line}" — expected  a -> b : message  |  a --> b : reply  |  note over a: text  |  --- label ---`);
  });
  return m;
};

/** Tree DSL (indented paths) → { rows:[{depth,name,dir,note,mark,last:[]}], errors } */
NW.parseTree = function parseTree(text) {
  const rows = []; const errors = [];
  text.split('\n').forEach((raw) => {
    if (!raw.trim()) return; const ind = raw.match(/^ */)[0].length; let line = raw.trim();
    let note = ''; const hi = line.search(/\s+#\s/); if (hi >= 0) { note = line.slice(hi).replace(/^\s+#\s/, ''); line = line.slice(0, hi); }
    let [mark, rest] = takeMark(line);
    rows.push({ ind, name: rest, dir: rest.endsWith('/'), note, mark });
  });
  const levels = [...new Set(rows.map((r) => r.ind))].sort((a, b) => a - b);
  rows.forEach((r) => { r.depth = levels.indexOf(r.ind); });
  // compute "is last sibling" chain for guides
  rows.forEach((r, i) => { r.last = []; for (let d = 0; d <= r.depth; d++) { let last = true; for (let j = i + 1; j < rows.length; j++) { if (rows[j].depth < d) break; if (rows[j].depth === d) { last = false; break; } } r.last[d] = last; } });
  return { rows, errors };
};

/** Call-tree diff DSL → { roots:[node], nodes:[node], errors }
 *  node = { id, depth, mark:' '|'+'|'-'|'~'|'?', name, kind, loc, file, line, note, tags:{ui,net,data,cond,new}, children, parent }
 *  line grammar:  [mark] <indent> name  [@ file[:line]]  [-- note]      indent = 2 spaces per level (tabs ok)
 *  name conventions:  <Comp/> → ui · post(/…) | POST … | fetch( → net · if (…) / else → cond · **bold** or *x* → new symbol
 *  a leading `…` line ("… 5 framework frames") is a collapsed gap row */
NW.parseCalls = function parseCalls(text) {
  const m = { roots: [], nodes: [], errors: [] }; const stack = [];
  // pass 1: split mark from body, measure indent of the body; depth is relative to the shallowest line
  const pre = []; text.replace(/\t/g, '  ').split('\n').forEach((raw, i) => {
    if (!raw.trim() || /^\s*\/\//.test(raw)) return;
    // column 0 is the rail: a mark char or a space. Body indent is measured from column 1, so
    //   "+   foo()"  and  "    foo()"  are the same depth (2 spaces per level after the rail).
    let mark = ' ', line = raw; const mm = raw.match(/^([+\-~?·=])(?=[ \t])/); if (mm) { mark = mm[1] === '·' || mm[1] === '=' ? ' ' : mm[1]; line = ' ' + raw.slice(1); }
    pre.push({ ln: i + 1, mark, col: line.match(/^ */)[0].length, marked: !!mm, line });
  });
  // depth 0 = the body column of the shallowest MARKED line (marks sit in column 0, so a root reads "+ foo" / "~ foo");
  // an unmarked root may start at column 0 or at that same column — both are depth 0. 2 spaces per level after that.
  const marked = pre.filter((x) => x.marked); const base = marked.length ? Math.min(...marked.map((x) => x.col)) : Math.min(...pre.map((x) => x.col), 0);
  pre.forEach(({ ln, mark, col, marked: isM, line }) => {
    const rel = isM ? col - base : (col < base ? 0 : col - base);
    const depth = Math.max(0, Math.round(rel / 2));
    let body = line.trim(); let note = '', loc = '';
    const ni = body.search(/\s(--|—|\/\/)\s/); if (ni >= 0) { note = body.slice(ni).replace(/^\s(--|—|\/\/)\s/, '').trim(); body = body.slice(0, ni).trim(); }
    const li = body.search(/\s@\s*\S+$/); if (li >= 0) { loc = body.slice(li).replace(/^\s@\s*/, ''); body = body.slice(0, li).trim(); }
    else { const lm = body.match(/\s((?:[\w.-]+\/)*[\w.-]+\.\w+(?::\d+(?:-\d+)?)?)$/); if (lm && !/^\w+\(/.test(lm[1])) { loc = lm[1]; body = body.slice(0, lm.index).trim(); } }
    const gap = /^…|^\.\.\./.test(body);
    const isNew = /\*\*[^*]+\*\*|\*[^*\s][^*]*\*/.test(body); const name = body.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*\s][^*]*)\*/g, '$1');
    const kind = gap ? 'gap' : /^<[\w.]+\s*\/?>|^<[\w.]+\b/.test(name) ? 'ui' : /^(post|get|put|patch|delete|fetch|http)\s*\(|^(POST|GET|PUT|PATCH|DELETE)\s/i.test(name) && !/^delete[A-Z]/.test(name) ? 'net' : /^(if|else|when|unless|switch|case|catch|try)\b/.test(name) ? 'cond' : /^(write|read|set|save|persist|rm|remove|store)[A-Z(]/.test(name) || /→\s*(record|store|disk)/i.test(name) ? 'data' : /^(useKey|on\s+\w+|onKey|key\s+\w+)/.test(name) ? 'key' : 'fn';
    const [file, lineNo] = loc.split(':');
    const bold = body.match(/\*\*([^*]+)\*\*/); const comp = name.match(/<([\w.]+)/); const lastCall = [...name.matchAll(/([A-Za-z_$][\w$.]*)\s*\(/g)].pop();
    const sym = bold ? bold[1] : comp ? comp[1] : lastCall ? lastCall[1] : name.replace(/\(.*$/, '').trim();
    const node = { id: `n${m.nodes.length + 1}`, depth, mark, name, sym, kind, loc, file: file || '', line: lineNo || '', note, isNew, gap, children: [], parent: null, ln };
    let d = depth; if (d > stack.length) { m.errors.push(`line ${ln}: indented ${d} levels but the line above is at ${stack.length - 1} — indent by exactly 2 spaces per level`); d = stack.length; }
    node.depth = d; stack.length = d;
    if (d === 0 || !stack[d - 1]) { if (d > 0) m.errors.push(`line ${ln}: no parent for indented line — start the first line at the left edge`); node.depth = 0; m.roots.push(node); }
    else { node.parent = stack[d - 1]; node.parent.children.push(node); }
    stack[d] = node; m.nodes.push(node);
  });
  if (!m.roots.length) m.errors.push('no calls — first line should be an entrypoint at indent 0');
  m.roots.forEach((r) => { if (r.mark === '+' && r.children.length === 0 && m.roots.length > 1) {} });
  const walk = (n, f) => { f(n); n.children.forEach((c) => walk(c, f)); }; m.walk = (f) => m.roots.forEach((r) => walk(r, f));
  m.find = (key) => m.nodes.find((n) => n.id === key) || m.nodes.find((n) => n.sym === key) || m.nodes.find((n) => n.name === key) || m.nodes.find((n) => n.name.replace(/\(.*$/, '').trim() === key) || null;
  return m;
};

