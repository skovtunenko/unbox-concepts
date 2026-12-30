// The arrows of a hand-made drawing that end in empty space. page.mjs calls it for each <svg> of a page.
// It reads <line> and <path> with marker-end or class="link", and leaves out a drawing that turns, scales or moves a group.
const NEAR_PX = 16, NEAR_TEXT_PX = 90;
const attributesOf = (tag) => Object.fromEntries([...tag.matchAll(/\s([\w-]+)=["']([^"']*)["']/g)].map(([, name, value]) => [name, value]));
const numbers = (text) => (text || '').match(/-?\d*\.?\d+(?:e-?\d+)?/gi)?.map(Number) || [];

function boxOf(name, a) {
  const [dx = 0, dy = 0] = numbers(a.transform);
  const around = (cx, cy, rx, ry) => ({ left: cx - rx + dx, right: cx + rx + dx, top: cy - ry + dy, bottom: cy + ry + dy });
  if (name === 'rect') return around(+(a.x || 0) + a.width / 2, +(a.y || 0) + a.height / 2, a.width / 2, a.height / 2);
  if (name === 'circle') return around(+(a.cx || 0), +(a.cy || 0), +a.r, +a.r);
  if (name === 'ellipse') return around(+(a.cx || 0), +(a.cy || 0), +a.rx, +a.ry);
  const at = numbers(name === 'path' ? a.d : a.points), xs = at.filter((_, i) => i % 2 === 0), ys = at.filter((_, i) => i % 2);
  return { left: Math.min(...xs) + dx, right: Math.max(...xs) + dx, top: Math.min(...ys) + dy, bottom: Math.max(...ys) + dy };
}
const isLink = (a) => /(?:^|\s)link(?:\s|$)/.test(a.class || '');
const hasHead = (a) => 'marker-end' in a || (isLink(a) && !/(?:^|\s)plain(?:\s|$)/.test(a.class));
const holds = (out, box) => out !== box && out.left <= box.left && out.right >= box.right && out.top <= box.top && out.bottom >= box.bottom;
const isInside = ([x, y], b, more = 0) => x >= b.left - more && x <= b.right + more && y >= b.top - more && y <= b.bottom + more;
const isAtEdge = (point, b) => isInside(point, b, NEAR_PX) && !isInside(point, b, -NEAR_PX);

function pointsOf(name, a) {
  if (name === 'line') return [[+(a.x1 || 0), +(a.y1 || 0)], [+(a.x2 || 0), +(a.y2 || 0)]];
  if (/[a-gi-ln-uw-y]/.test(a.d.replace(/e-?\d/gi, '')) || /[AZ]/.test(a.d)) return null;
  const points = [];
  for (const [, command, rest] of a.d.matchAll(/([MLHVCSQT])([^MLHVCSQT]*)/g)) {
    const at = numbers(rest), [x, y] = points.at(-1) || [0, 0];
    if (command === 'H') points.push(...at.map((one) => [one, y]));
    else if (command === 'V') points.push(...at.map((one) => [x, one]));
    else for (let i = 0; i + 1 < at.length; i += 2) points.push([at[i], at[i + 1]]);
  }
  return points;
}
function isOnLine([x, y], points) {
  return points.slice(1).some(([x2, y2], i) => {
    const [x1, y1] = points[i], long = (x2 - x1) ** 2 + (y2 - y1) ** 2;
    const part = long ? Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / long)) : 0;
    return Math.hypot(x - x1 - part * (x2 - x1), y - y1 - part * (y2 - y1)) <= NEAR_PX;
  });
}

export function arrowsToNowhere(svg) {
  const drawn = svg.replace(/<!--[\s\S]*?-->|<(defs|marker|mask|clipPath|symbol)\b[\s\S]*?<\/\1\s*>/gi, (cut) => ' '.repeat(cut.length));
  if (/<(?:svg|g|a|line|path)\b[^>]*\stransform=/i.test(drawn) || /\stransform=["'](?!\s*translate\()/i.test(drawn) || /<(?:use|foreignObject)\b/i.test(drawn)) return [];
  const tags = [...drawn.matchAll(/<(rect|circle|ellipse|polygon|line|path|text|tspan|image)\b[^>]*>/gi)].map((m) => ({ name: m[1].toLowerCase(), index: m.index, a: attributesOf(m[0]) }));
  const lines = tags.filter(({ name, a }) => name === 'line' || (name === 'path' && a.d && ('marker-end' in a || isLink(a) || a.fill === 'none'))).map((tag) => ({ ...tag, points: pointsOf(tag.name, tag.a) }));
  const boxes = tags.filter((tag) => /^(?:rect|circle|ellipse|polygon)$/.test(tag.name) || (tag.name === 'path' && tag.a.d && !lines.some(({ index }) => index === tag.index))).map(({ name, a }) => boxOf(name, a));
  const words = tags.filter(({ name, a }) => (name === 'text' || name === 'tspan') && a.x && a.y).map(({ a }) => [numbers(a.x)[0], numbers(a.y)[0]]);
  const labels = lines.map(({ points }) => points);
  return lines.filter(({ a, points }) => {
    if (!hasHead(a) || !points?.length) return false;
    const end = points.at(-1);
    return !boxes.some((box) => isAtEdge(end, box) || (isInside(end, box) && !boxes.some((other) => holds(box, other))))
      && !labels.some((other) => other && other !== points && isOnLine(end, other))
      && !words.some(([x, y]) => Math.abs(x - end[0]) <= NEAR_TEXT_PX && Math.abs(y - end[1]) <= NEAR_PX);
  }).map(({ index, points }) => ({ index, end: points.at(-1) }));
}
