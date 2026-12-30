/* ubc: what a drawing of the author gets with no work. A line with class="link" gets its arrow head. The pattern inside a shape is a second shape over the first one, because a pattern of SVG takes its colour from the place where it is defined: each colour has a pattern of its own. A sign of the author has its meaning in data-sign, and the key shows a small copy of the element with that meaning, so that the copy follows the theme and the styles of the course. */
const SHAPE = 'rect, path, ellipse, circle, polygon';
const PATTERNS = {
  dots: { size: 6, mark: () => svg('circle', { cx: 3, cy: 3, r: 1.1 }) },
  hatch: { size: 7, turn: 'rotate(45)', mark: () => svg('path', { d: 'M0 0V7' }) },
};
function patternOf(kind, group) {
  const id = `nw-${kind}-${group || 'none'}`;
  if (!document.getElementById(id)) {
    arrowDefs();
    const { size, turn, mark } = PATTERNS[kind];
    document.getElementById('nw-arr').parentNode.append(svg('pattern', { id, class: 'nw-' + kind, 'data-group': group || null, width: size, height: size, patternUnits: 'userSpaceOnUse', patternTransform: turn }, mark()));
  }
  return `url("#${id}")`;
}
function fillWith(kind, box) {
  const face = box.matches(SHAPE) ? box : $(SHAPE, box);
  if (!face) return;
  const over = svg(face.tagName, { class: 'nw-pattern', style: `fill: ${patternOf(kind, box.closest('[data-group]')?.dataset.group)}; stroke: none` });
  [...face.attributes].filter(({ name }) => !/^(id|class|style|fill|stroke|marker-.*|data-.*)$/.test(name)).forEach(({ name, value }) => over.setAttribute(name, value));
  face.after(over);
  box.classList.add('nw-patterned');
}
function fillWithPatterns(drawing) {
  const dotted = new Set([...conceptGroups.keys()].filter((_, at) => isDotted(at)));
  $$('[data-group]:not(.frame, .group)', drawing).filter((box) => dotted.has(box.dataset.group)).forEach((box) => fillWith('dots', box));
  $$('.hatch', drawing).forEach((box) => fillWith('hatch', box));
}
function headLinks(drawing) {
  if (!$('.link', drawing)) return;
  arrowDefs();
  $$('.link:not(.plain, [marker-end])', drawing).forEach((link) => link.setAttribute('marker-end', `url(#${link.classList.contains('main') ? 'nw-arr-bold' : 'nw-arr'})`));
}
const LARGE_PX = 40, SIGN_HEIGHT_PX = 18, SIGN_MOST_WIDE_PX = 32;
const bareCopy = (node, tag = node.tagName) => {
  const copy = svg(tag);
  [...node.attributes].filter(({ name }) => /^(class|style|fill|stroke|stroke-.*|opacity|data-group)$/.test(name)).forEach(({ name, value }) => copy.setAttribute(name, value));
  return copy;
};
const insideCopiesOfParents = (element, copy) => {
  let inner = copy;
  for (let parent = element.parentNode; parent.ownerSVGElement; parent = parent.parentNode) {
    const around = bareCopy(parent, 'g');
    around.append(inner);
    inner = around;
  }
  return svg('g', null, inner);
};
const sampleOf = (element, inner, size, viewBox) => svg('svg', { class: element.ownerSVGElement.getAttribute('class'), viewBox, 'aria-hidden': 'true', style: size }, inner);
const sizeOf = (width, height) => `width: ${width}px !important; height: ${height}px !important; min-width: 0 !important`;
function swatch(element, face, isLine) {
  const sample = bareCopy(face, isLine ? 'path' : 'rect');
  Object.entries(isLine ? { d: 'M0 7H24' } : { x: 1, y: 1, width: 22, height: 12, rx: 4 }).forEach(([name, value]) => sample.setAttribute(name, value));
  const copy = element === face ? sample : bareCopy(element, 'g');
  if (copy !== sample) copy.append(sample);
  return sampleOf(element, insideCopiesOfParents(element, copy), sizeOf(24, 14), '0 0 24 14');
}
function smallDrawing(element) {
  const copy = element.cloneNode(true);
  [copy, ...$$('*', copy)].forEach((node) => ['id', 'href', 'data-sign', 'data-comment'].forEach((name) => node.removeAttribute(name)));
  const whole = insideCopiesOfParents(element, copy);
  const sample = sampleOf(element, whole, sizeOf(SIGN_HEIGHT_PX, SIGN_HEIGHT_PX), '0 0 1 1');
  const wait = new ResizeObserver(() => {
    const { x, y, width, height } = whole.getBBox();
    if (!width || !height) return;
    wait.disconnect();
    const high = Math.min(SIGN_HEIGHT_PX, height + 2);
    sample.setAttribute('viewBox', `${x - 1} ${y - 1} ${width + 2} ${height + 2}`);
    sample.style.cssText = sizeOf(Math.min(SIGN_MOST_WIDE_PX, (width + 2) * high / (height + 2)), high);
  });
  wait.observe(sample);
  return sample;
}
function smallCopy(element) {
  const face = element.matches(SHAPE + ', line, polyline') ? element : $(SHAPE + ', line, polyline', element);
  const isLine = face && (face.matches('line, polyline') || face.matches('path') && getComputedStyle(face).fill === 'none');
  const isLargeBox = face?.matches('rect') && face.getAttribute('width') > LARGE_PX;
  const sample = isLine || isLargeBox ? swatch(element, face, isLine) : smallDrawing(element);
  fillWithPatterns(sample);
  return sample;
}
function signsOfAuthor(drawing) {
  const signs = new Map($$('[data-sign]', drawing).reverse().map((element) => [element.dataset.sign, element]));
  return [...signs].reverse().map(([meaning, element]) => [smallCopy(element), meaning]);
}
