NW.layoutFlow = function layoutFlow(m, opt = {}) {
  const ids = m.order; if (!ids.length) return { W: 0, H: 0, boxes: {}, routes: [], groups: [] };
  const wrapAt = 18;
  // wrap labels at ~18 chars; long identifiers soft-break at camelCase / punctuation without inserting spaces
  const soft = (w) => w.length > wrapAt ? w.replace(/([a-z0-9])([A-Z])/g, '$1\u200b$2').replace(/([._/:-])(?=\w)/g, '$1\u200b').split('\u200b').map((t, i) => ({ t, sp: i === 0 })) : [{ t: w, sp: true }];
  const wrap = (s) => { const out = []; String(s).split('\n').forEach((para) => { let cur = ''; para.split(/\s+/).filter(Boolean).flatMap(soft).forEach(({ t, sp }) => { const join = cur ? cur + (sp ? ' ' : '') + t : t; if (join.length > wrapAt && cur) { out.push(cur); cur = t; } else cur = join; }); if (cur) out.push(cur); }); return out.length ? out : ['']; };
  const wrapSub = (t) => { t = String(t || ''); if (t.length <= 24) return t ? [t] : []; const mid = Math.round(t.length / 2); let at = -1; for (let d = 0; d < mid; d++) { if (/[\s/·,]/.test(t[mid - d])) { at = mid - d; break; } if (/[\s/·,]/.test(t[mid + d])) { at = mid + d; break; } } return at > 0 ? [t.slice(0, at + (t[at] === ' ' ? 0 : 1)).trim(), t.slice(at + 1).trim()] : [t]; };
  Object.values(m.nodes).forEach((n) => { n.lines = wrap(n.label); n.subLines = wrapSub(n.sub); });
  const maxLines = Math.max(...Object.values(m.nodes).map((n) => n.lines.length + n.subLines.length * 0.85));
  const longest = Math.max(...Object.values(m.nodes).flatMap((n) => { const pad = n.shape === 'actor' ? 22 : 0; return [...n.lines.map((l) => columnsOf(l) * 7.3 + pad), ...n.subLines.map((l) => columnsOf(l) * 6.5 + pad)]; }));
  const splitLbl = (t) => { t = String(t || ''); if (t.length <= 22) return t ? [t] : []; const mid = Math.round(t.length / 2); let at = -1; for (let d = 0; d < mid; d++) { if (t[mid - d] === ' ') { at = mid - d; break; } if (t[mid + d] === ' ') { at = mid + d; break; } } return at > 0 ? [t.slice(0, at), t.slice(at + 1)] : [t]; };
  m.edges.forEach((e) => { e.lines = splitLbl(e.label); e.tw = e.lines.length ? Math.max(24, Math.max(...e.lines.map(columnsOf)) * 6.4 + 12) : 0; e.th = e.lines.length > 1 ? 30 : 18; });
  const maxLbl = Math.max(0, ...m.edges.map((e) => e.tw ? e.tw + 4 : 0));
  const countWidth = (text) => 7.6 * text.length + 4, awayOf = (text) => Math.max(13, countWidth(text) / 2 + 4), counted = m.groups.length ? m.edges.flatMap((e) => e.counts || []) : [];
  const SIDE = Math.ceil(Math.max(14, ...counted.map((text) => Math.max(23, awayOf(text) + countWidth(text) / 2 + 4)))), ROOM = 2 * (SIDE - 14), UNDER = Math.min(SIDE, 23), ABOVE = counted.length ? 48 : 32;
  let NWID = opt.nodeW || clamp(Math.ceil(longest + 30), 120, 240), NH = Math.max(50, Math.ceil(20 + maxLines * 16)), GX = clamp(Math.ceil(maxLbl + (m.edges.some((e) => e.counts) ? 52 : 26)), 64, 176) + ROOM, PAD = SIDE + 14;
  let GY = m.edges.some((e) => e.counts) ? 72 : m.edges.some((e) => e.th > 18) ? 62 : maxLbl > 0 ? 54 : 44;
  let cells = {}; // id -> {c, r} possibly fractional c for auto layout
  if (m.grid.length) { m.grid.forEach((row, r) => row.forEach((id, c) => { if (id) cells[id] = { c, r }; })); }
  else {
    // longest-path layering over a DAG (back edges ignored via DFS)
    const out = {}, inn = {}; ids.forEach((id) => { out[id] = []; inn[id] = []; });
    const state = {}; const back = new Set();
    m.edges.forEach((e, i) => { if (e.from !== e.to) { out[e.from].push([e.to, i]); inn[e.to].push([e.from, i]); } });
    const dfs = (u) => { state[u] = 1; out[u].forEach(([v, i]) => { if (state[v] === 1) back.add(i); else if (!state[v]) dfs(v); }); state[u] = 2; };
    ids.forEach((id) => { if (!state[id]) dfs(id); });
    const layer = {}; const L = (u) => { if (layer[u] != null) return layer[u]; layer[u] = -1; let best = 0; inn[u].forEach(([p, i]) => { if (!back.has(i)) best = Math.max(best, L(p) + 1); }); return (layer[u] = best); };
    ids.forEach((id) => L(id));
    const layers = []; ids.forEach((id) => { (layers[layer[id]] ||= []).push(id); });
    // barycenter ordering, two down-sweeps
    for (let pass = 0; pass < 2; pass++) for (let i = 1; i < layers.length; i++) { const pos = {}; layers[i - 1].forEach((id, k) => { pos[id] = k; }); layers[i].sort((a, b) => { const pa = inn[a].map(([p]) => pos[p]).filter((x) => x != null), pb = inn[b].map(([p]) => pos[p]).filter((x) => x != null); const ba = pa.length ? pa.reduce((s, x) => s + x, 0) / pa.length : 1e9, bb = pb.length ? pb.reduce((s, x) => s + x, 0) / pb.length : 1e9; return ba - bb; }); }
    const maxN = Math.max(...layers.map((l) => l.length));
    layers.forEach((l, li) => l.forEach((id, k) => { const off = (maxN - l.length) / 2; cells[id] = m.dir === 'LR' ? { c: li, r: k + off } : { c: k + off, r: li }; }));
  }
  m.groups.forEach((g) => { const columns = g.ids.filter((id) => cells[id]).map((id) => cells[id].c); if (!columns.length) return; const between = Math.max(...columns) - Math.min(...columns); NWID = Math.max(NWID, Math.min(240, Math.ceil((columnsOf(g.label) * 7.3 + 28 - 2 * SIDE - between * GX) / (between + 1)))); });
  const framesOf = (id) => m.groups.filter((g) => g.ids.includes(id)).map((g) => g.label).join();
  if (m.edges.some(({ from, to }) => cells[from] && cells[to] && cells[from].r !== cells[to].r && framesOf(from) !== framesOf(to))) GY = Math.max(GY, UNDER + ABOVE + 25);
  const boxes = {}; let W = 0, H = 0;
  ids.forEach((id) => { const cell = cells[id]; if (!cell) return; const n = m.nodes[id]; const x = PAD + cell.c * (NWID + GX), y = PAD + cell.r * (NH + GY); boxes[id] = { id, x, y, w: NWID, h: NH, cx: x + NWID / 2, cy: y + NH / 2, c: cell.c, r: cell.r, n }; W = Math.max(W, x + NWID + PAD); H = Math.max(H, y + NH + PAD); });
  // groups
  const groups = m.groups.map((g) => { const bs = g.ids.map((id) => boxes[id]).filter(Boolean); if (!bs.length) return null; const x0 = Math.min(...bs.map((b) => b.x)) - SIDE, y0 = Math.min(...bs.map((b) => b.y)) - ABOVE, x1 = Math.max(...bs.map((b) => b.x + b.w)) + SIDE, y1 = Math.max(...bs.map((b) => b.y + b.h)) + UNDER; W = Math.max(W, x1 + 8); H = Math.max(H, y1 + 8); return { label: g.label, group: g.group, x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; }).filter(Boolean);
  if (groups.length) { const miny = Math.min(0, ...groups.map((g) => g.y - 6)); if (miny < 0) { Object.values(boxes).forEach((b) => { b.y -= miny; b.cy -= miny; }); groups.forEach((g) => { g.y -= miny; }); H -= miny; } }
  // routing
  const occupied = (x, y, skip) => Object.values(boxes).some((b) => !skip.includes(b.id) && x > b.x - 4 && x < b.x + b.w + 4 && y > b.y - 4 && y < b.y + b.h + 4);
  const segClear = (x1, y1, x2, y2, skip) => { const steps = 24; for (let i = 1; i < steps; i++) { const t = i / steps; if (occupied(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, skip)) return false; } return true; };
  const lane = {}; const laneOff = (key) => { lane[key] = (lane[key] || 0) + 1; const k = lane[key] - 1; return k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 8; };
  // 1) decide each edge's exit/entry sides
  const plans = m.edges.map((e) => {
    const a = boxes[e.from], b = boxes[e.to]; if (!a || !b || a === b) return null;
    const skip = [a.id, b.id]; const dx = b.cx - a.cx, dy = b.cy - a.cy;
    const sameRow = Math.abs(dy) < 2, sameCol = Math.abs(dx) < 2;
    let orient; // 'h' = leave from left/right, 'v' = leave from top/bottom
    if (sameRow) orient = 'h'; else if (sameCol) orient = 'v';
    else {
      const hFirstClear = segClear(dx > 0 ? a.x + a.w : a.x, a.cy, dx > 0 ? b.x - GX / 2 : b.x + b.w + GX / 2, a.cy, skip) && segClear(dx > 0 ? b.x - GX / 2 : b.x + b.w + GX / 2, b.cy, dx > 0 ? b.x : b.x + b.w, b.cy, skip);
      const vFirstClear = segClear(a.cx, dy > 0 ? a.y + a.h : a.y, a.cx, dy > 0 ? b.y - GY / 2 : b.y + b.h + GY / 2, skip) && segClear(b.cx, dy > 0 ? b.y - GY / 2 : b.y + b.h + GY / 2, b.cx, dy > 0 ? b.y : b.y + b.h, skip);
      const cols = Math.abs(dx) / (NWID + GX), rws = Math.abs(dy) / (NH + GY);
      const preferH = Math.abs(cols - rws) < 0.2 ? m.dir === 'LR' : cols > rws;
      orient = preferH ? (hFirstClear ? 'h' : vFirstClear ? 'v' : 'h') : (vFirstClear ? 'v' : hFirstClear ? 'h' : 'v');
    }
    const sideA = orient === 'h' ? (dx >= 0 ? 'r' : 'l') : (dy >= 0 ? 'b' : 't');
    const sideB = orient === 'h' ? (sameRow ? (dx >= 0 ? 'l' : 'r') : (dx >= 0 ? 'l' : 'r')) : (sameCol ? (dy >= 0 ? 't' : 'b') : (dy >= 0 ? 't' : 'b'));
    return { e, a, b, skip, dx, dy, sameRow, sameCol, orient, sideA, sideB };
  }).filter(Boolean);
  plans.forEach((p) => { p.back = plans.find((q) => q.a === p.b && q.b === p.a); });   // ubc: a relation there and a relation back are two lines with room between them
  // 2) spread ports: several edges on one side of a node get distinct attachment points
  const portList = {}; plans.forEach((p) => { (portList[p.a.id + p.sideA] ||= []).push([p, 'A']); (portList[p.b.id + p.sideB] ||= []).push([p, 'B']); });
  Object.values(portList).forEach((list) => {
    const side = list[0][1] === 'A' ? list[0][0].sideA : list[0][0].sideB; const horizSide = side === 't' || side === 'b';
    list.sort((u, v) => { const ou = u[1] === 'A' ? u[0].b : u[0].a, ov = v[1] === 'A' ? v[0].b : v[0].a; return horizSide ? ou.cx - ov.cx : ou.cy - ov.cy; });
    const n = list.length, thereAndBack = list.some(([p]) => p.back); list.forEach(([p, end], i) => { const off = (i - (n - 1) / 2) * (horizSide ? Math.min(thereAndBack ? 28 : 22, (NWID - 30) / Math.max(1, n - 1)) : Math.min(thereAndBack ? 22 : 14, (NH - 16) / Math.max(1, n - 1))); p['off' + end] = n > 1 ? off : 0; });
  });
  const port = (bx, side, off) => side === 'r' ? [bx.x + bx.w, bx.cy + off] : side === 'l' ? [bx.x, bx.cy + off] : side === 'b' ? [bx.cx + off, bx.y + bx.h] : [bx.cx + off, bx.y];
  const placed = groups.map((g) => ({ x: g.x + 14 + columnsOf(g.label) * 3.65, y: g.y + 20, w: columnsOf(g.label) * 7.3, h: 16 })); // label rects for collision avoidance
  const frameLines = groups.flatMap(({ x, y, w, h }) => [[x, y, x + w, y], [x, y + h, x + w, y + h], [x, y, x, y + h], [x + w, y, x + w, y + h]]);
  const routes = plans.map((p) => {
    const { e, a, b, skip, dx, dy, sameRow, sameCol, orient } = p;
    if (sameRow || sameCol) { const o = ((p.offA || 0) + (p.offB || 0)) / 2; p.offA = p.offB = o; }  // straight edges stay straight
    const [sx, sy] = port(a, p.sideA, p.offA), [tx, ty] = port(b, p.sideB, p.offB); let pts;
    if (orient === 'h') {
      if (sameRow && segClear(sx, sy, tx, ty, skip)) pts = [[sx, sy], [tx, ty]];
      else if (sameRow) { const gy = a.y - GY / 2 + laneOff('h' + a.r + ':' + Math.min(a.c, b.c)); pts = [[a.cx + p.offA, a.y], [a.cx + p.offA, gy], [b.cx + p.offB, gy], [b.cx + p.offB, b.y]]; }
      else { let mx = dx >= 0 ? b.x - GX / 2 : b.x + b.w + GX / 2; mx += laneOff('vx' + Math.round(mx / 10)); pts = [[sx, sy], [mx, sy], [mx, ty], [tx, ty]];
        if (!segClear(sx, sy, mx, sy, skip)) { const gy = (dy > 0 ? a.y + a.h + GY / 2 : a.y - GY / 2) + laneOff('hy' + Math.round((dy > 0 ? a.y + a.h : a.y) / 10)); pts = [[a.cx, dy > 0 ? a.y + a.h : a.y], [a.cx, gy], [mx, gy], [mx, ty], [tx, ty]]; } }
    } else {
      if (sameCol && segClear(sx, sy, tx, ty, skip)) pts = [[sx, sy], [tx, ty]];
      else if (sameCol) { const gx = a.x + a.w + GX / 2 + laneOff('v' + a.c + ':' + Math.min(a.r, b.r)); pts = [[a.x + a.w, a.cy + p.offA], [gx, a.cy + p.offA], [gx, b.cy + p.offB], [b.x + b.w, b.cy + p.offB]]; }
      else { let my = dy >= 0 ? b.y - GY / 2 : b.y + b.h + GY / 2; my += laneOff('hy' + Math.round(my / 10)); pts = [[sx, sy], [sx, my], [tx, my], [tx, ty]];
        if (!segClear(sx, sy, sx, my, skip)) { const gx = (dx > 0 ? a.x + a.w + GX / 2 : a.x - GX / 2) + laneOff('vx' + Math.round((dx > 0 ? a.x + a.w : a.x) / 10)); pts = [[dx > 0 ? a.x + a.w : a.x, a.cy], [gx, a.cy], [gx, my], [tx, my], [tx, ty]]; } }
    }
    // simplify collinear points
    pts = pts.filter((pt, i) => i === 0 || i === pts.length - 1 || !((pts[i - 1][0] === pt[0] && pt[0] === pts[i + 1][0]) || (pts[i - 1][1] === pt[1] && pt[1] === pts[i + 1][1])));
    const segsOut = pts.slice(0, -1).map((pt, i) => [pt[0], pt[1], pts[i + 1][0], pts[i + 1][1]]);
    return { e, pts, lx: 0, ly: 0, segs: segsOut, outer: p.back && (sameRow || sameCol) ? Math.sign((p.offA || 0)) : 0 };
  });
  // ubc: a relation of a concept to itself (a commit has a parent commit) is a small loop at the top right corner of its box
  m.edges.forEach((e) => { const b = boxes[e.from]; if (e.from !== e.to || !b) return; const x1 = b.x + b.w - 22, x2 = b.x + b.w + 16, y1 = b.y - 14; const pts = [[x1, b.y], [x1, y1], [x2, y1], [x2, b.y + 12], [b.x + b.w, b.y + 12]]; routes.push({ e, pts, lx: 0, ly: 0, segs: pts.slice(0, -1).map((pt, i) => [pt[0], pt[1], pts[i + 1][0], pts[i + 1][1]]) }); });
  // 3) labels — placed once every route is known: try along own segments (longest first), then just off the line,
  //    avoiding nodes, other labels, and other edges' lines
  routes.forEach((r) => {
    if (!r.e.counts) return; const side = r.outer || 0, end = ([x1, y1], [x2, y2], text) => { const l = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / l, uy = (y2 - y1) / l, c = { x: x1 + ux * awayOf(text) + Math.abs(uy) * (r.e.bold ? 15 : 12) * (side || 1), y: y1 + uy * 13 + Math.abs(ux) * 9 * (side || -1), w: countWidth(text), h: 14, text }; placed.push(c); return c; };
    r.counts = [end(r.pts[0], r.pts[1], r.e.counts[0]), end(r.pts.at(-1), r.pts.at(-2), r.e.counts[1])];
  });
  routes.forEach((r) => {
    const { e, pts } = r; if (!e.label) return;
    const tw = e.tw, th = e.th; const others = [...routes.filter((o) => o !== r).flatMap((o) => o.segs), ...frameLines];
    const segs = pts.slice(0, -1).map((pt, i) => ({ i, l: Math.hypot(pts[i + 1][0] - pt[0], pts[i + 1][1] - pt[1]) })).sort((u, v) => v.l - u.l);
    const at = (i, t) => [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t];
    const cands = [];
    segs.slice(0, 2).forEach(({ i, l }) => { const horiz = Math.abs(pts[i + 1][1] - pts[i][1]) < 1, sides = r.outer ? [r.outer] : [-1, 1]; if (l < 24) return; [0.5, 0.35, 0.65].forEach((t) => { const [cx, cy] = at(i, t); sides.forEach((side) => cands.push(horiz ? [cx, cy + side * (th / 2 + 3)] : [cx + side * (tw / 2 + 3), cy])); }); });   // ubc: the words stand beside the line, so that the line stays whole
    segs.forEach(({ i }) => [0.5, 0.33, 0.67, 0.2, 0.8].forEach((t) => cands.push(at(i, t))));
    segs.slice(0, 2).forEach(({ i }) => { const horiz = Math.abs(pts[i + 1][1] - pts[i][1]) < 1; [0.5, 0.35, 0.65].forEach((t) => { const [cx, cy] = at(i, t); if (horiz) { cands.push([cx, cy - th / 2 - 5], [cx, cy + th / 2 + 5]); } else { cands.push([cx - tw / 2 - 6, cy], [cx + tw / 2 + 6, cy]); } }); });
    segs.slice(0, 2).forEach(({ i }) => { const horiz = Math.abs(pts[i + 1][1] - pts[i][1]) < 1; const [cx, cy] = at(i, 0.5); if (horiz) cands.push([cx, cy - NH / 2 - th / 2 - 4], [cx, cy + NH / 2 + th / 2 + 4]); else cands.push([cx - NWID / 2 - tw / 2 - 4, cy], [cx + NWID / 2 + tw / 2 + 4, cy]); });  // last resort: clear of the whole node row/column
    const bad = (x, y) => (!r.outer && x - tw / 2 < 2) || y - th / 2 < 2 || placed.some((q) => Math.abs(q.x - x) < (q.w + tw) / 2 + 4 && Math.abs(q.y - y) < (q.h + th) / 2 + 2) || Object.values(boxes).some((bx) => x + tw / 2 > bx.x - 2 && x - tw / 2 < bx.x + bx.w + 2 && y + th / 2 > bx.y - 2 && y - th / 2 < bx.y + bx.h + 2);
    const onOther = (x, y) => others.some(([x1, y1, x2, y2]) => (Math.abs(y1 - y2) < 1 && Math.abs(y - y1) < th / 2 + 1 && x + tw / 2 > Math.min(x1, x2) && x - tw / 2 < Math.max(x1, x2)) || (Math.abs(x1 - x2) < 1 && Math.abs(x - x1) < tw / 2 + 1 && y + th / 2 > Math.min(y1, y2) && y - th / 2 < Math.max(y1, y2)));
    const ok = cands.find(([x, y]) => !bad(x, y) && !onOther(x, y)) || cands.find(([x, y]) => !bad(x, y)) || cands[0];
    [r.lx, r.ly] = ok; placed.push({ x: ok[0], y: ok[1], w: tw, h: th }); W = Math.max(W, ok[0] + tw / 2 + 6); H = Math.max(H, ok[1] + th / 2 + 6);
  });
  const over = Math.max(0, 6 - Math.min(...routes.filter((r) => r.e.label).map((r) => r.lx - r.e.tw / 2), 6));   // ubc: room for the words at the left of a line back
  if (over) {
    W += over;
    Object.values(boxes).forEach((b) => { b.x += over; b.cx += over; });
    groups.forEach((g) => { g.x += over; });
    routes.forEach((r) => { r.lx += over; r.pts = r.pts.map(([x, y]) => [x + over, y]); (r.counts || []).forEach((c) => { c.x += over; }); });
  }
  return { W, H, boxes, routes, groups, NH, NWID };
};

