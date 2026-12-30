/* ubc: offline export of the active full-screen drawing or mockup as a self-contained SVG (for vector drawings), 2x PNG or JPEG file, or a PNG image on the clipboard. Inlines resolved computed styles and referenced document <defs> (markers and patterns) so exported images keep their exact theme colours and arrowheads outside the page. */
const VIEW_EXPORT_PAD = 20;
const VIEW_EXPORT_SCALE = 2;
const VIEW_EXPORT_MAX = 4096;
const VIEW_EXPORT_JPG = 0.92;
const VIEW_SVG_PROPS = ['fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-linecap', 'stroke-linejoin', 'paint-order', 'opacity', 'color', 'visibility', 'display'];
const VIEW_SVG_TEXT_PROPS = ['font-family', 'font-size', 'font-weight', 'font-style', 'letter-spacing', 'text-anchor', 'dominant-baseline', 'text-decoration'];
const VIEW_SVG_DEF_ATTRS = ['marker-start', 'marker-mid', 'marker-end', 'fill', 'stroke', 'clip-path', 'mask', 'filter'];
const VIEW_SVG_TEXT_TAGS = new Set(['svg', 'text', 'tspan', 'textPath']);
const VIEW_HTML_PROPS = ['display', 'position', 'top', 'right', 'bottom', 'left', 'z-index', 'box-sizing', 'width', 'min-width', 'max-width', 'height', 'min-height', 'max-height', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'flex-direction', 'flex-wrap', 'flex-grow', 'flex-shrink', 'flex-basis', 'align-items', 'align-self', 'justify-content', 'gap', 'row-gap', 'column-gap', 'grid-template-columns', 'grid-template-rows', 'grid-column', 'grid-row', 'overflow', 'overflow-x', 'overflow-y', 'background-color', 'background-image', 'background-size', 'background-position', 'background-repeat', 'color', 'border-top-width', 'border-top-style', 'border-top-color', 'border-right-width', 'border-right-style', 'border-right-color', 'border-bottom-width', 'border-bottom-style', 'border-bottom-color', 'border-left-width', 'border-left-style', 'border-left-color', 'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius', 'box-shadow', 'opacity', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-align', 'text-decoration', 'text-indent', 'text-overflow', 'white-space', 'word-break', 'overflow-wrap', 'vertical-align', 'list-style-type', 'border-collapse', 'border-spacing'];
const VIEW_HTML_ATTRS = ['src', 'alt', 'colspan', 'rowspan', 'href', 'type', 'value', 'placeholder'];

function viewExportSlug(title) {
  return String(title || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'diagram';
}

function viewExportPalette() {
  let ctx = null;
  const cache = new Map();
  const hexByte = (n) => n.toString(16).padStart(2, '0');
  return (value) => {
    if (!value || value === 'none' || value === 'transparent' || value.startsWith('url(') || value.startsWith('#')) return value;
    if (cache.has(value)) return cache.get(value);
    if (!ctx) {
      const probe = document.createElement('canvas');
      probe.width = 1;
      probe.height = 1;
      ctx = probe.getContext('2d', { willReadFrequently: true });
    }
    if (!ctx) return value;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = value;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    const out = '#' + (a === 255 ? [r, g, b] : [r, g, b, a]).map(hexByte).join('');
    cache.set(value, out);
    return out;
  };
}

function viewInlineSvgStyles(live, copy, tone) {
  const cs = getComputedStyle(live);
  const tag = live.localName;
  const parts = [];
  const strokeOff = cs.stroke === 'none';
  for (const prop of VIEW_SVG_PROPS) {
    let val = cs.getPropertyValue(prop).trim();
    if (!val) continue;
    if (prop === 'stroke-width' && strokeOff) continue;
    if (prop === 'stroke-dasharray' && val === 'none') continue;
    if (prop === 'stroke-dashoffset' && val === '0px') continue;
    if ((prop === 'opacity' || prop === 'fill-opacity' || prop === 'stroke-opacity') && val === '1') continue;
    if (prop === 'visibility' && val === 'visible') continue;
    if (prop === 'display' && val !== 'none') continue;
    if (prop === 'paint-order' && val === 'normal') continue;
    if (prop === 'fill' || prop === 'stroke' || prop === 'color') val = tone(val);
    parts.push(`${prop}:${val}`);
  }
  if (VIEW_SVG_TEXT_TAGS.has(tag)) {
    for (const prop of VIEW_SVG_TEXT_PROPS) {
      const val = cs.getPropertyValue(prop).trim();
      if (!val) continue;
      if (prop === 'font-style' && val === 'normal') continue;
      if (prop === 'letter-spacing' && val === 'normal') continue;
      if (prop === 'text-decoration' && val.startsWith('none')) continue;
      parts.push(`${prop}:${val}`);
    }
  }
  if (tag === 'rect') {
    for (const prop of ['rx', 'ry']) {
      const val = cs.getPropertyValue(prop).trim();
      if (val && val !== 'auto' && val !== '0px') copy.setAttribute(prop, String(parseFloat(val)));
    }
  }
  copy.removeAttribute('tabindex');
  if (parts.length) copy.setAttribute('style', parts.join(';'));
  else copy.removeAttribute('style');
  for (let i = 0; i < live.children.length && i < copy.children.length; i++) {
    viewInlineSvgStyles(live.children[i], copy.children[i], tone);
  }
}

function viewRefIds(root) {
  const found = new Set();
  const addFrom = (val) => {
    if (!val) return;
    for (const m of val.matchAll(/url\(["']?#([^"')]+)["']?\)/g)) found.add(m[1]);
  };
  for (const el of [root, ...root.querySelectorAll('*')]) {
    const cs = getComputedStyle(el);
    for (const attr of VIEW_SVG_DEF_ATTRS) {
      addFrom(el.getAttribute(attr));
      addFrom(cs.getPropertyValue(attr));
    }
    const href = el.getAttribute('href') || el.getAttribute('xlink:href');
    if (href?.startsWith('#')) found.add(href.slice(1));
  }
  return [...found];
}

function viewExportSvg(svgEl, bg, tone) {
  const vb = svgEl.viewBox?.baseVal;
  const hasBox = vb && vb.width > 0 && vb.height > 0;
  const k = openedView?.k || 1;
  const rect = svgEl.getBoundingClientRect();
  const vx = hasBox ? vb.x : 0;
  const vy = hasBox ? vb.y : 0;
  const vw = hasBox ? vb.width : (svgEl.width?.baseVal?.value || rect.width / k || 640);
  const vh = hasBox ? vb.height : (svgEl.height?.baseVal?.value || rect.height / k || 400);
  const copy = svgEl.cloneNode(true);
  viewInlineSvgStyles(svgEl, copy, tone);
  const seen = new Set();
  const queue = viewRefIds(svgEl);
  let defs = null;
  while (queue.length) {
    const id = queue.shift();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    if (copy.querySelector('#' + CSS.escape(id))) continue;
    const src = document.getElementById(id);
    if (!src) continue;
    if (!defs) {
      defs = document.createElementNS(SVGNS, 'defs');
      copy.prepend(defs);
    }
    const defCopy = src.cloneNode(true);
    viewInlineSvgStyles(src, defCopy, tone);
    defs.append(defCopy);
    viewRefIds(src).forEach((next) => { if (!seen.has(next)) queue.push(next); });
  }
  const pad = VIEW_EXPORT_PAD;
  const width = Math.ceil(vw + pad * 2);
  const height = Math.ceil(vh + pad * 2);
  copy.setAttribute('xmlns', SVGNS);
  copy.setAttribute('width', String(width));
  copy.setAttribute('height', String(height));
  copy.setAttribute('viewBox', `${vx - pad} ${vy - pad} ${vw + pad * 2} ${vh + pad * 2}`);
  const backdrop = document.createElementNS(SVGNS, 'rect');
  backdrop.setAttribute('x', String(vx - pad));
  backdrop.setAttribute('y', String(vy - pad));
  backdrop.setAttribute('width', String(vw + pad * 2));
  backdrop.setAttribute('height', String(vh + pad * 2));
  backdrop.setAttribute('fill', bg);
  if (defs) defs.after(backdrop);
  else copy.prepend(backdrop);
  return {
    markup: '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(copy),
    width,
    height,
  };
}

function viewCopyHtmlStyle(cs, tone) {
  const parts = [];
  for (const prop of VIEW_HTML_PROPS) {
    let val = cs.getPropertyValue(prop).trim();
    if (!val) continue;
    if (prop.endsWith('color')) val = tone(val);
    parts.push(`${prop}:${val}`);
  }
  return parts.join(';');
}

function viewCloneHtml(node, tone) {
  if (node.nodeType === 3) return document.createTextNode(node.textContent);
  if (node.nodeType !== 1) return null;
  if (node.localName === 'style' || node.localName === 'script') return null;
  const copy = document.createElementNS('http://www.w3.org/1999/xhtml', node.localName);
  for (const attr of VIEW_HTML_ATTRS) {
    const val = node.getAttribute(attr);
    if (val != null) copy.setAttribute(attr, val);
  }
  if (node.localName === 'input' && node.checked) copy.setAttribute('checked', '');
  copy.setAttribute('style', viewCopyHtmlStyle(getComputedStyle(node), tone));
  const before = getComputedStyle(node, '::before');
  if (before.content && before.content !== 'none' && before.content !== 'normal') {
    const pseudo = document.createElementNS('http://www.w3.org/1999/xhtml', 'span');
    const text = before.content.replace(/^["']|["']$/g, '');
    if (text) pseudo.textContent = text;
    pseudo.setAttribute('style', viewCopyHtmlStyle(before, tone));
    copy.append(pseudo);
  }
  const source = node.shadowRoot || node;
  for (const child of source.childNodes) {
    const cloned = viewCloneHtml(child, tone);
    if (cloned) copy.append(cloned);
  }
  return copy;
}

function viewExportMock(portEl, bg, tone) {
  const frame = portEl.querySelector('.mk-frame');
  if (!frame) throw new Error('no mockup frame');
  const fw = Math.ceil(frame.offsetWidth);
  const fh = Math.ceil(frame.offsetHeight);
  const pad = VIEW_EXPORT_PAD;
  const width = fw + pad * 2;
  const height = fh + pad * 2;
  const wrap = document.createElementNS('http://www.w3.org/1999/xhtml', 'div');
  wrap.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
  wrap.setAttribute('style', `position:relative;width:${fw}px;height:${fh}px;box-sizing:border-box`);
  wrap.append(viewCloneHtml(frame, tone));
  const pins = portEl.querySelector('.nw-pin-layer');
  const host = frame.querySelector('.mk-host');
  if (pins?.children.length && host) {
    const layer = document.createElementNS('http://www.w3.org/1999/xhtml', 'div');
    layer.setAttribute('style', `position:absolute;left:${host.offsetLeft + (frame.clientLeft || 0)}px;top:${host.offsetTop + (frame.clientTop || 0)}px;width:${host.offsetWidth}px;height:${host.offsetHeight}px;pointer-events:none`);
    for (const dot of pins.children) {
      const cloned = viewCloneHtml(dot, tone);
      if (cloned) layer.append(cloned);
    }
    wrap.append(layer);
  }
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('xmlns', SVGNS);
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  const backdrop = document.createElementNS(SVGNS, 'rect');
  backdrop.setAttribute('width', String(width));
  backdrop.setAttribute('height', String(height));
  backdrop.setAttribute('fill', bg);
  const fo = document.createElementNS(SVGNS, 'foreignObject');
  fo.setAttribute('x', String(pad));
  fo.setAttribute('y', String(pad));
  fo.setAttribute('width', String(fw));
  fo.setAttribute('height', String(fh));
  fo.append(wrap);
  svg.append(backdrop, fo);
  return {
    markup: '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(svg),
    width,
    height,
  };
}

function viewExportSnapshot(art, stage) {
  const tone = viewExportPalette();
  const bg = tone(getComputedStyle(stage).backgroundColor || getComputedStyle(document.documentElement).backgroundColor);
  const data = art instanceof SVGSVGElement ? viewExportSvg(art, bg, tone) : viewExportMock(art, bg, tone);
  return { ...data, bg };
}

function viewExportRaster(snapshot, mime) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      const scale = Math.min(VIEW_EXPORT_SCALE, VIEW_EXPORT_MAX / Math.max(snapshot.width, snapshot.height, 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(snapshot.width * scale));
      canvas.height = Math.max(1, Math.round(snapshot.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) { reject(new Error('no canvas context')); return; }
      ctx.fillStyle = snapshot.bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      try {
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('empty blob'))), mime, mime === 'image/jpeg' ? VIEW_EXPORT_JPG : undefined);
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('image load failed'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(snapshot.markup);
  });
}

function viewExportTrigger(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = h('a', { href: url, download: filename, hidden: '' });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function viewExportFile(format) {
  const v = openedView;
  if (!v) return;
  const art = v.pan.firstElementChild;
  if (!art) return;
  try {
    const snapshot = viewExportSnapshot(art, v.stage);
    const name = viewExportSlug(v.titleText);
    if (format === 'svg') {
      if (!(art instanceof SVGSVGElement)) return;
      viewExportTrigger(new Blob([snapshot.markup], { type: 'image/svg+xml;charset=utf-8' }), name + '.svg');
      viewNotify(T.viewSaved.replace('{fmt}', 'SVG'));
    } else if (format === 'png') {
      const blob = await viewExportRaster(snapshot, 'image/png');
      viewExportTrigger(blob, name + '.png');
      viewNotify(T.viewSaved.replace('{fmt}', 'PNG'));
    } else if (format === 'jpeg') {
      const blob = await viewExportRaster(snapshot, 'image/jpeg');
      viewExportTrigger(blob, name + '.jpg');
      viewNotify(T.viewSaved.replace('{fmt}', 'JPEG'));
    }
    viewPulse(v.tools.save);
  } catch {
    viewNotify(T.viewExportFail);
  }
}

async function viewExportCopy() {
  const v = openedView;
  if (!v) return;
  const art = v.pan.firstElementChild;
  if (!art) return;
  if (!navigator.clipboard?.write || typeof ClipboardItem !== 'function') {
    viewNotify(T.viewCopyFail);
    return;
  }
  try {
    const snapshot = viewExportSnapshot(art, v.stage);
    const pngPromise = viewExportRaster(snapshot, 'image/png');
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngPromise })]);
    viewNotify(T.viewCopiedImg);
    viewPulse(v.tools.save);
  } catch {
    viewNotify(T.viewCopyFail);
  }
}
