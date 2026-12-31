/* ───────────────────────── flow layout + routing (pure) ───────────────────────── */

/** Machine DSL → { name, initial, states:{id:{id,label,final,mark,bind:{shows,code,set,seq,node,say}}}, order:[], events:[{from,ev,to,label,mark}], traces:{name:[ev]}, errors }
 *  machine lifecycle initial queued
 *  state queued  shows #ui-queued  code draftStore.ts:212  set Draft.status=queued  seq 2  node store  [final]  # description
 *  queued -review-> reviewing : /feedback           (+/-/~ prefix marks proposed/removed/changed)
 *  trace happy: review send ok
 */
NW.parseMachine = function parseMachine(text) {
  const m = { name: '', initial: '', states: {}, order: [], events: [], traces: {}, grid: [], errors: [] };
  const state = (id, ln) => { if (!/^[\w.-]+$/.test(id)) m.errors.push(`line ${ln}: bad state id "${id}" — use letters, digits, ".", "_" and "-" with no space`); if (!m.states[id]) { m.states[id] = { id, label: id.replace(/[_-]+/g, ' '), final: false, mark: null, bind: {}, ln }; m.order.push(id); } return m.states[id]; };
  text.split('\n').forEach((raw, i) => {
    const ln = i + 1; let line = raw.trim(); if (!line || line.startsWith('//')) return;
    let say = ''; const hi = line.search(/\s+#\s/); if (hi >= 0) { say = line.slice(hi).replace(/^\s+#\s/, '').trim(); line = line.slice(0, hi).trim(); }
    let mm;
    if (line.startsWith('|')) { m.grid.push(line.replace(/^\||\|$/g, '').split('|').map((c) => c.trim()).map((c) => (c && c !== '.' && c !== '·') ? (state(c, ln), c) : null)); return; }
    if ((mm = line.match(/^machine\s+([\w.-]+)(?:\s+initial\s+([\w.-]+))?$/i))) { m.name = mm[1]; if (mm[2]) m.initial = mm[2]; return; }
    if ((mm = line.match(/^initial\s+([\w.-]+)$/i))) { m.initial = mm[1]; return; }
    if ((mm = line.match(/^state\s+([\w.-]+)(?:\s+"([^"]*)")?\s*(.*)$/i))) {
      const st = state(mm[1], ln); if (mm[2]) st.label = mm[2]; if (say) st.bind.say = say;
      const toks = (mm[3] || '').match(/"[^"]*"|\S+/g) || []; let k = 0;
      while (k < toks.length) { const t = toks[k++]; const low = t.toLowerCase();
        if (low === 'final') { st.final = true; continue; } if (low === 'initial') { m.initial = st.id; continue; }
        if (['shows', 'code', 'seq', 'node', 'set', 'hide', 'lit'].includes(low)) { const vals = []; while (k < toks.length && !/^(shows|code|seq|node|set|hide|lit|final|initial)$/i.test(toks[k])) vals.push(toks[k++].replace(/^"(.*)"$/, '$1')); if (!vals.length) m.errors.push(`line ${ln}: state ${st.id}: "${t}" needs a value — write it after the word, or take the word out`); else if (low === 'set') st.bind.set = [...(st.bind.set || []), ...vals]; else if (low === 'shows' || low === 'hide') st.bind[low] = [...(st.bind[low] || []), ...vals]; else st.bind[low] = vals.length === 1 ? vals[0] : vals; continue; }
        m.errors.push(`line ${ln}: state ${st.id}: unknown token "${t}" — expected shows #id · code file:line · set Entity.field=value · seq N · node id · final`); }
      return; }
    if ((mm = line.match(/^trace\s+([\w.-]+)\s*:\s*(.*)$/i))) { m.traces[mm[1]] = mm[2].split(/[\s,]+/).filter(Boolean); return; }
    let mark = null; const mk = line.match(/^([+\-~])\s+/); if (mk) { mark = { '+': 'new', '-': 'gone', '~': 'mod' }[mk[1]]; line = line.slice(mk[0].length); }
    if ((mm = line.match(/^([\w.-]+)\s+-\s*([\w.-]+)\s*->\s+([\w.-]+)\s*(?::\s*(.*))?$/))) { state(mm[1], ln); state(mm[3], ln); m.events.push({ from: mm[1], ev: mm[2], to: mm[3], label: (mm[4] || '').trim(), mark, ln }); return; }
    if ((mm = line.match(/^([\w.-]+)\s*->\s*([\w.-]+)\s*:\s*([\w.-]+)\s*(?:\((.*)\))?$/))) { state(mm[1], ln); state(mm[2], ln); m.events.push({ from: mm[1], ev: mm[3], to: mm[2], label: (mm[4] || '').trim(), mark, ln }); return; }
    m.errors.push(`line ${ln}: couldn't parse "${line}" — expected  state id [shows #id] [code f:l] [set A.b=v] [seq n] [node id] [final]  |  a -event-> b : label  |  trace name: ev ev  |  machine name initial id`);
  });
  if (m.grid.length) { const seen = {}; m.grid.forEach((row) => row.forEach((id) => { if (!id) return; if (seen[id]) m.errors.push(`grid: "${id}" appears twice — leave it in one cell and write "." in the other`); seen[id] = 1; })); m.order.forEach((id) => { if (!seen[id]) m.errors.push(`grid: state "${id}" has no cell — add it to a | row |`); }); }
  if (!m.initial && m.order.length) m.initial = m.order[0];
  if (m.initial && !m.states[m.initial]) m.errors.push(`initial state "${m.initial}" is not defined — add the line: state ${m.initial}`);
  const legal = (from, ev) => m.events.find((e) => e.from === from && e.ev === ev);
  Object.entries(m.traces).forEach(([name, evs]) => { let cur = m.initial; evs.forEach((ev, i) => { const e = legal(cur, ev); if (!e) { m.errors.push(`trace ${name}: step ${i + 1} "${ev}" is not a legal event from "${cur}" (legal: ${m.events.filter((x) => x.from === cur).map((x) => x.ev).join(', ') || 'none'}) — use a legal event, or add the arrow: ${cur} -${ev}-> state`); cur = null; } else cur = e.to; if (!cur) return; }); });
  const reach = new Set([m.initial]); let grew = true; while (grew) { grew = false; m.events.forEach((e) => { if (reach.has(e.from) && !reach.has(e.to)) { reach.add(e.to); grew = true; } }); }
  m.order.forEach((id) => { if (!reach.has(id)) m.errors.push(`state "${id}" is unreachable from "${m.initial}" — add an arrow to it, or take it out`); });
  m.order.forEach((id) => { const st = m.states[id]; if (!st.final && !m.events.some((e) => e.from === id)) m.errors.push(`state "${id}" has no outgoing events and is not marked final — add final to its line, or an arrow that leaves it`); });
  return m;
};

/** Layer states left→right by BFS distance from initial; branches stack vertically. Returns { W, H, pos:{id:[x,y]}, NW: width, NH } */
NW.layoutMachine = function layoutMachine(m, dir = 'LR') {
  const ids = m.order; if (!ids.length) return { W: 0, H: 0, pos: {} };
  const longest = Math.max(...ids.map((id) => columnsOf(m.states[id].label)));
  const NWID = clamp(Math.ceil(longest * 7.6 + 30), 90, 180), NH = 36;
  const evLen = Math.max(0, ...m.events.map((e) => columnsOf(m.short ? (e.label || e.ev) : e.ev + (e.label ? ' · ' + e.label : ''))));
  const GX = clamp(Math.ceil(evLen * 6.6 + 30), 70, 200), GY = 60, PAD = 20;
  if (m.grid?.length) { const pos = {}; let W = 0, H = 0; m.grid.forEach((row, r) => row.forEach((id, c) => { if (!id) return; const x = PAD + c * (NWID + GX), y = PAD + r * (NH + GY); pos[id] = [x, y]; W = Math.max(W, x + NWID + PAD); H = Math.max(H, y + NH + PAD); })); return { W, H: H + 8, pos, NW: NWID, NH, GX, GY, dir: 'LR', grid: true }; }
  const depth = { [m.initial]: 0 }; const q = [m.initial]; while (q.length) { const u = q.shift(); m.events.forEach((e) => { if (e.from === u && depth[e.to] == null) { depth[e.to] = depth[u] + 1; q.push(e.to); } }); }
  ids.forEach((id) => { if (depth[id] == null) depth[id] = 0; });
  // detours: a state that only bounces back to the state it came from (sending ⇄ failed) sits under its source, not in the next column
  const under = {}; ids.forEach((id) => { const outs = m.events.filter((e) => e.from === id && e.to !== id), ins = m.events.filter((e) => e.to === id && e.from !== id); const srcs = [...new Set(ins.map((e) => e.from))]; if (srcs.length === 1 && outs.length && outs.every((e) => e.to === srcs[0]) && id !== m.initial) { under[id] = srcs[0]; depth[id] = depth[srcs[0]]; } });
  const layers = []; ids.forEach((id) => { if (!under[id]) (layers[depth[id]] ||= []).push(id); });
  Object.entries(under).forEach(([id, src]) => { const l = layers[depth[src]]; const k = l.indexOf(src); l.splice(k + 1, 0, id); });
  // order within a layer: keep the "trunk" (first event's target) on top; finals sink to the bottom-most row after their sources
  for (let li = 1; li < layers.length; li++) { const prevPos = {}; layers[li - 1].forEach((id, k) => (prevPos[id] = k)); layers[li].sort((a, b) => { const pa = m.events.filter((e) => e.to === a && prevPos[e.from] != null).map((e) => prevPos[e.from]); const pb = m.events.filter((e) => e.to === b && prevPos[e.from] != null).map((e) => prevPos[e.from]); const ba = pa.length ? Math.min(...pa) : 99, bb = pb.length ? Math.min(...pb) : 99; const ia = m.events.findIndex((e) => e.to === a && prevPos[e.from] != null), ib = m.events.findIndex((e) => e.to === b && prevPos[e.from] != null); return ba - bb || ia - ib; }); Object.entries(under).forEach(([id, src]) => { const l = layers[li]; if (l.includes(id)) { l.splice(l.indexOf(id), 1); l.splice(l.indexOf(src) + 1, 0, id); } }); }
  const pos = {}; let W = 0, H = 0;
  if (dir === 'TB') { const GXt = clamp(Math.ceil(evLen * 3.4 + 24), 40, 120), GYt = clamp(Math.ceil(evLen * 0 + 56), 56, 80); layers.forEach((l, li) => l.forEach((id, k) => { const x = PAD + k * (NWID + GXt), y = PAD + li * (NH + GYt); pos[id] = [x, y]; W = Math.max(W, x + NWID + PAD); H = Math.max(H, y + NH + PAD); })); return { W, H, pos, NW: NWID, NH, GX: GXt, GY: GYt, dir }; }
  layers.forEach((l, li) => l.forEach((id, k) => { const x = PAD + li * (NWID + GX), y = PAD + k * (NH + GY); pos[id] = [x, y]; W = Math.max(W, x + NWID + PAD); H = Math.max(H, y + NH + PAD); }));
  return { W, H, pos, NW: NWID, NH, GX, GY, dir };
};

