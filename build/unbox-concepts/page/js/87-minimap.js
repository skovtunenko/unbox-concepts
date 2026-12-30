/* ubc: the small map of the course at the bottom of the menu. It is the map page in a frame with ?peek=mini: only the drawing of the whole map. A concept that stands on the map of a part lights the box that opens that map. The page tells the frame which boxes to light: the row or the link under the pointer or the focus, or else the place of the page. The frame tells the page which box the reader points at and which one the reader clicks. The map always has its least height. Over that, it takes only the room that the two lists of the menu do not need; the lists share the rest and scroll by themselves. */
const MINI = PEEK && location.search === '?peek=mini';
const MINI_FITS = '(min-width: 1180px) and (min-height: 700px)';
const MINI_FOLDED = 'nw:map-folded';
const MINI_LEAST_PX = 120;
const minimapSays = (data) => (data && typeof data === 'object' && typeof data.minimap === 'string' ? data : null);

function bootMinimap() {
  const root = document.documentElement;
  const main = $('main');
  const tell = tellThePageAround;
  const isBox = (node) => node instanceof SVGGraphicsElement && !node.closest('defs');
  const drawing = $$('main svg').find((one) => $$('[id]', one).some(isBox));
  root.classList.add('nw-peeked', 'nw-mini-page');
  if (!drawing) {
    tell({ minimap: 'ready', size: [0, 0], boxes: [] });
    return;
  }
  const boxes = $$('[id]', drawing).filter(isBox);
  const natural = drawing.getBoundingClientRect();
  if (!drawing.viewBox.baseVal.width) drawing.setAttribute('viewBox', `0 0 ${natural.width} ${natural.height}`);
  for (let part = drawing; part !== main; part = part.parentElement) {
    [...part.parentElement.children].filter((other) => other !== part).forEach((other) => other.classList.add('nw-mini-off'));
    part.classList.add(part === drawing ? 'nw-mini-map' : 'nw-mini-wrap');
  }
  $$('a, button, [tabindex]', main).forEach((node) => node.setAttribute('tabindex', '-1'));

  let lit = [];
  const paint = () => {
    $$('.nw-mini-ring', main).forEach((ring) => ring.remove());
    $$('.nw-on, .nw-keep', main).forEach((node) => node.classList.remove('nw-on', 'nw-keep'));
    const edge = main.getBoundingClientRect();
    boxes.filter((box) => lit.includes(box.id)).forEach((box) => {
      const at = box.getBoundingClientRect();
      box.classList.add('nw-on');
      for (let above = box.parentElement; above !== main; above = above.parentElement) above.classList.add('nw-keep');
      main.append(h('span', { class: 'nw-mini-ring', style: `left:${at.left - edge.left - 3}px;top:${at.top - edge.top - 3}px;width:${at.width + 6}px;height:${at.height + 6}px` }));
    });
  };

  const REACH = 6;
  const boxAt = (x, y) => {
    let found = null;
    let least = Infinity;
    for (const box of boxes) {
      const at = box.getBoundingClientRect();
      const away = Math.hypot(Math.max(at.left - x, 0, x - at.right), Math.max(at.top - y, 0, y - at.bottom));
      const area = at.width * at.height;
      if (away <= REACH && area < least) {
        found = box;
        least = area;
      }
    }
    return found;
  };

  let pointed = null;
  const point = (id) => {
    if (id === pointed) return;
    pointed = id;
    tell({ minimap: 'point', id });
  };
  document.addEventListener('pointermove', (e) => point(boxAt(e.clientX, e.clientY)?.id ?? null));
  root.addEventListener('pointerleave', () => point(null));
  document.addEventListener('click', (e) => {
    const box = boxAt(e.clientX, e.clientY);
    e.preventDefault();
    e.stopImmediatePropagation();
    tell(box ? { minimap: 'go', id: box.id } : { minimap: 'open' });
  }, true);

  addEventListener('message', (e) => {
    const says = fromThePageAround(e) && minimapSays(e.data);
    if (!says) return;
    if (says.minimap === 'light' && Array.isArray(says.ids)) {
      lit = says.ids.map(String);
      paint();
    }
  });
  new ResizeObserver(paint).observe(main);

  const linkOfBox = (box) => {
    const link = box.dataset.go || box.getAttribute('href');
    try { return link ? new URL(link, location.href).href : ''; } catch { return ''; }
  };
  const view = drawing.viewBox.baseVal;
  tell({ minimap: 'ready', size: [view.width, view.height], boxes: [...boxes.map((box) => [box, box]), ...boxesOfParts().filter(([, opener]) => boxes.includes(opener))].map(([box, onWhole]) => [box.id, nameOfBox(box), linkOfBox(box), onWhole.id]) });
}

function minimapOn(rail) {
  const hrefs = courseLinks().map(([href]) => href).filter(inTheCourse);
  const mapHref = hrefs.find((href) => MAP.test(bare(href)));
  const termsHref = hrefs.find((href) => TERMS.test(bare(href)));
  if (!mapHref || bare(mapHref) === bare(location.href) || PACKED) return;
  const fits = matchMedia(MINI_FITS);
  const whenIdle = window.requestIdleCallback ? (run) => requestIdleCallback(run, { timeout: 2000 }) : (run) => setTimeout(run, 200);
  const start = () => {
    if (fits.matches) whenIdle(() => minimapBuild(rail, mapHref, termsHref)); else fits.addEventListener('change', start, { once: true });
  };
  if (document.readyState === 'complete') start(); else addEventListener('load', start, { once: true });
}

function minimapBuild(rail, mapHref, termsHref) {
  const main = $('main');
  const onTerms = TERMS.test(location.pathname);
  const here = bare(location.href).replace(/-check\.html$/, '.html');
  const src = new URL(mapHref);
  src.search = '?peek=mini';
  src.hash = '';
  const frame = h('iframe', { class: 'nw-mini-frame', src: src.href, tabindex: '-1', 'aria-hidden': 'true' });
  const view = h('div', { class: 'nw-mini-view' }, frame);
  const name = h('p', { class: 'nw-mini-name' });
  const said = h('p', { class: 'nw-mini-said', role: 'status' });
  const open = h('button', { type: 'button', class: 'nw-mini-open', onclick: () => openMap() }, viewIcon('open'));
  const fold = h('button', { type: 'button', class: 'ttl nw-mini-fold', onclick: () => setFolded(fold.getAttribute('aria-expanded') === 'true') }, T.map);
  const box = h('section', { class: 'nw-mini nw-mini-away', 'aria-label': T.mapOfCourse }, h('div', { class: 'nw-mini-head' }, fold, open), name, view, said);

  const boxes = new Map();
  let pointed = null;
  let focused = null;
  let byKeyboard = false;
  let onMap = null;
  let shown = null;

  const nameOfId = (id) => (onTerms && document.getElementById(id)?.querySelector('b')?.textContent.trim()) || boxes.get(id).name;
  const place = (ids, label) => {
    const known = [...new Set(ids)].filter((id) => boxes.has(id));
    return known.length ? { ids: known, label: label || known.map(nameOfId).join(', ') } : null;
  };
  const group = (head) => {
    const ids = [];
    for (let next = head.nextElementSibling; next && next.tagName !== 'H2'; next = next.nextElementSibling) ids.push(next.id, ...$$('[id]', next).map((node) => node.id));
    return place(ids, head.dataset.title || head.textContent.trim());
  };
  const linked = (link) => {
    const url = urlOf(link);
    if (!url?.hash || !inTheCourse(url.href) || !(MAP.test(url.pathname) || TERMS.test(url.pathname))) return null;
    try { return place([decodeURIComponent(url.hash.slice(1))]); } catch { return null; }
  };
  const rowOf = (node) => {
    for (let row = node.closest('[id]'); row; row = row.parentElement?.closest('[id]')) if (boxes.has(row.id)) return place([row.id]);
    return null;
  };
  const placeOf = (node) => {
    const link = node.closest('a[href]');
    const head = onTerms && node.closest('h2');
    return (link && linked(link)) || (onTerms && rowOf(node)) || (head && group(head)) || null;
  };
  const home = () => {
    if (!onTerms) return place([...boxes].filter(([, one]) => bare(one.href) === here).map(([id]) => id));
    const at = byHash($('.nw-contents a.on', rail)?.hash || '');
    const head = at && (at.matches('h2') ? at : sectionOf(at));
    return head ? group(head) : null;
  };
  const lit = () => onMap || (byKeyboard ? focused : pointed) || home();

  const show = () => {
    const now = lit();
    const onWhole = now ? [...new Set(now.ids.map((id) => boxes.get(id).onWhole))] : [];
    const ids = onWhole.join('\n');
    const label = now ? T.mapShow.replace('{name}', now.label) : T.mapOpen;
    name.textContent = now ? now.label : '';
    name.title = name.textContent;
    open.title = label;
    open.setAttribute('aria-label', label);
    said.textContent = byKeyboard && focused ? focused.label : '';
    if (ids === shown) return;
    shown = ids;
    tellFrame(frame, { minimap: 'light', ids: onWhole });
  };

  const openMap = (id = lit()?.ids[0]) => {
    if (id) openPeek(new URL('#' + id, mapHref), nameOfId(id)); else location.href = mapHref;
  };
  const go = (id) => {
    const row = onTerms ? document.getElementById(id) : null;
    const { name: label, href } = boxes.get(id);
    open.focus({ preventScroll: true });
    if (bare(href) === bare(mapHref)) openPeek(new URL(new URL(href).hash, mapHref), label);
    else if (row) {
      if (byHash(location.hash) === row) {
        row.scrollIntoView();
        land(row);
      } else location.hash = id;
      row.classList.add('nw-found');
      setTimeout(() => row.classList.remove('nw-found'), 1200);
    } else if (termsHref && !onTerms) openPeek(new URL('#' + id, termsHref), nameOfId(id));
    else openMap(id);
  };

  const settleLists = () => $$('.nw-list', rail).forEach((list) => {
    const current = $('[aria-current], .on', list);
    if (current) keepInView(current); else edges(list);
  });
  const giveListsTheirRoom = () => {
    if (fold.getAttribute('aria-expanded') !== 'true') return;
    const lists = parseFloat(rail.style.getPropertyValue('--all')) || 0;
    const aroundTheMap = box.offsetHeight - frame.offsetHeight;
    const roomBesideLists = rail.clientHeight - lists - aroundTheMap;
    box.style.setProperty('--room', Math.max(MINI_LEAST_PX, Math.floor(roomBesideLists)) + 'px');
  };
  const setFolded = (folded) => {
    view.classList.toggle('nw-mini-away', folded);
    name.hidden = folded;
    open.hidden = folded;
    fold.setAttribute('aria-expanded', String(!folded));
    try { if (folded) localStorage.setItem(MINI_FOLDED, '1'); else localStorage.removeItem(MINI_FOLDED); } catch {}
    giveListsTheirRoom();
    settleLists();
  };

  const drop = () => {
    removeEventListener('message', hear);
    box.remove();
  };
  const late = setTimeout(drop, 4000);
  const ready = (says) => {
    const [width, height] = Array.isArray(says.size) ? says.size : [];
    const list = Array.isArray(says.boxes) ? says.boxes.filter((one) => Array.isArray(one) && one.length === 4 && one[0] && one.every((part) => typeof part === 'string')) : [];
    clearTimeout(late);
    if (boxes.size) return;
    if (!list.length || !(width > 0) || !(height > 0)) {
      drop();
      return;
    }
    list.forEach(([id, label, href, onWhole]) => boxes.set(id, { name: label, href, onWhole }));
    frame.style.aspectRatio = `${width} / ${height}`;
    box.classList.remove('nw-mini-away');
    giveListsTheirRoom();
    settleLists();
    new ResizeObserver(() => {
      giveListsTheirRoom();
      settleLists();
    }).observe(rail);
    document.addEventListener('pointerover', (e) => {
      if (e.pointerType === 'touch') return;
      pointed = main?.contains(e.target) ? placeOf(e.target) : null;
      show();
    });
    document.addEventListener('pointermove', () => {
      if (!byKeyboard) return;
      byKeyboard = false;
      show();
    });
    document.documentElement.addEventListener('pointerleave', () => {
      pointed = null;
      show();
    });
    document.addEventListener('keydown', () => {
      byKeyboard = true;
      show();
    });
    document.addEventListener('focusin', (e) => {
      focused = main?.contains(e.target) ? placeOf(e.target) : null;
      show();
    });
    if (onTerms) new MutationObserver(show).observe($('.nw-contents', rail) || rail, { subtree: true, attributes: true, attributeFilter: ['class'] });
    show();
  };
  function hear(e) {
    const says = e.source === frame.contentWindow && fromThisSite(e) && minimapSays(e.data);
    if (!says) return;
    if (says.minimap === 'ready') {
      ready(says);
      return;
    }
    if (!boxes.size) return;
    if (says.minimap === 'point') {
      onMap = place([says.id]);
      show();
    }
    if (says.minimap === 'go' && boxes.has(says.id)) go(says.id);
    if (says.minimap === 'open') {
      open.focus({ preventScroll: true });
      openMap();
    }
  }

  let folded = false;
  try { folded = localStorage.getItem(MINI_FOLDED) === '1'; } catch {}
  setFolded(folded);
  addEventListener('message', hear);
  rail.append(box);
}
