function openFeedback(t, kind, at) {
  closeView(); t = live(t); if (!t) return; closePop(); spot = at; learnt(); clearTimeout(resting); plusFor = null;
  const { key, extra } = info.get(t); const phone = touch(); active = opened = t; take?.remove(); take = null; endChoice();
  let last = kind || picks(key).sort((a, b) => pickOf(a, key).t - pickOf(b, key).t).pop() || null, legend = false, inReasons = '', hovered = null;
  const say = h('p', { class: 'nw-say' }); const tell = (k) => { say.textContent = k ? `${T[k]}: ${T[k + 'Title']}` : T.act; reasons.hidden = !reasons.childElementCount || !!hovered && hovered !== last; say.hidden = !reasons.hidden; };
  const told = (k) => ({ onmouseenter: () => { if (!touch()) { hovered = k; tell(k); } }, onmouseleave: () => { hovered = null; tell(last); }, onfocus: () => tell(k) });
  const press = (k, n) => h('button', { type: 'button', class: k === 'gone' ? 'nw-drop' : 'nw-sign', title: `${T[k]} (${n})`, 'aria-label': T[k], ...told(k), onclick: (e) => { last = toggle(t, k) ? k : null; e.currentTarget.classList.toggle('nw-play', !!last); sync(); tell(last); } }, icon(k), h(k === 'gone' ? 'span' : 'small', null, T[k]));
  const row = REQS.map(([k], i) => press(k, i + 1)), drop = press('gone', 'Delete'); const reasons = h('div', { class: 'nw-chips', role: 'group' });
  const why = (d) => d.why || [];
  const drawReasons = (d) => {
    const list = d ? REASONS[last] || [] : []; const pair = d && PAIRED.includes(last); inReasons = d ? last : '';
    reasons.className = 'nw-chips' + (list.length === 2 ? ' two' : ''); if (last) reasons.setAttribute('aria-label', T[last]);
    reasons.replaceChildren(...list.map(([k, text]) => { const b = h('button', { type: 'button', title: T[k + 'Title'], onclick: () => { d.why = why(d).includes(text) ? why(d).filter((x) => x !== text) : [...why(d), text]; save(); sync(); } }, T[k]); b._text = text; return b; }),
      ...(pair ? [h('button', { type: 'button', class: 'nw-pair', onclick: () => startPair(t, last) }, d.withName ? `${T.against}: ${d.withName}` : T.pickPair)] : []));
  };
  const sync = () => {
    row.forEach((b, i) => b.setAttribute('aria-pressed', String(!!pickOf(REQS[i][0], key)))); drop.setAttribute('aria-pressed', String(!!S.gone[key]));
    const d = last && pickOf(last, key); if (inReasons !== (d ? last : '')) drawReasons(d);
    [...reasons.children].forEach((b) => { if (b._text) b.setAttribute('aria-pressed', String(why(d).includes(b._text))); });
  };
  const grow = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + ta.offsetHeight - ta.clientHeight + 'px'; };
  const ta = h('textarea', { rows: 2, placeholder: T.commentPh, 'aria-label': T.comment, oninput: () => { grow(); const v = ta.value; if (v.trim()) S.comments[key] = { places: placesOf(t), text: v, t: S.comments[key]?.t || Date.now() }; else delete S.comments[key]; save(); } }); ta.value = S.comments[key]?.text || '';
  const step = (n) => h('button', { type: 'button', onclick: () => openFeedback(n) }, nameOf(n)); const path = pathOf(t);
  const crumbs = h('div', { class: 'nw-path' }, path.map((n, i) => [i ? h('span', { 'aria-hidden': 'true' }, '›') : null, n === t ? h('b', null, nameOf(n) + (levelOf(n) ? ` (${T.wholeSection})` : '')) : step(n)]));
  const inner = all().filter((n) => n !== t && t.contains(n) && (inText(n) || (phone && (n.matches('a') || info.get(n).go || faceOf(n).matches('.pl-row, summary')))) && parentOf(n) === t && shown(n));
  const list = h('div', { class: 'nw-legend' }, [...REQS.map(([k]) => k), 'gone'].map((k) => [icon(k), h('span', null, `${T[k]}: ${T[k + 'Title']}`)])); list.hidden = true;
  const help = h('button', { type: 'button', class: 'nw-link', 'aria-expanded': 'false', onclick: () => { legend = !legend; list.hidden = !legend; help.textContent = legend ? T.legendOff : T.legend; help.setAttribute('aria-expanded', String(legend)); seatWindow(t); } }, T.legend);
  pop = h('div', { class: 'nw-pop feedback', role: 'dialog', 'aria-modal': 'true', 'aria-label': `${T.feedback}: ${path.slice(1).map(nameOf).join(' › ') || nameOf(t)}` }, crumbs, t === root || t.matches('.nw-phrase') ? null : membersBox(t), inner.length ? h('div', { class: 'nw-path' }, T.inner, inner.map(step)) : null, val(extra) || null,
    h('div', { class: 'nw-signs', role: 'group', 'aria-label': T.feedback }, row), h('div', { class: 'nw-slot' }, say, reasons), list, ta, h('div', { class: 'nw-foot' }, drop, help, h('button', { class: 'nw-btn primary', type: 'button', onclick: closePop }, T.done)));
  drawReasons(last && pickOf(last, key)); sync(); tell(last); document.body.append(pop); if (extra) upgradeWithin(pop); grow(); paintMarks(); seatWindow(t); fly(leftTheTray, beadsInWindow());
  (phone ? row[0] : ta).focus({ preventScroll: true });
  pop.addEventListener('keydown', (e) => {
    keepTab(e, pop); const typing = e.target === ta, at = row.indexOf(e.target);
    if (e.key === 'Enter' && !e.isComposing && (e.metaKey || e.ctrlKey || (typing && !touch() && !e.shiftKey && !e.repeat))) { e.preventDefault(); closePop(); }
    else if (at >= 0 && /^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); row[(at + (e.key === 'ArrowRight' ? 1 : row.length - 1)) % row.length].focus(); }
    else if (at >= 0 && /^[1-7]$/.test(e.key)) row[e.key - 1].click();
    else if (!typing && e.key === 'Delete') drop.click();
  });
}
function seatWindow(t) {
  const ta = $('textarea', pop), r = whereOf(t), H = innerHeight, tall = pop.offsetHeight - ta.offsetHeight + parseFloat(getComputedStyle(ta).maxHeight);   // ubc: the room for the longest text field, so a growing comment never moves the window
  if (touch()) { const room = H - pop.offsetHeight - 16; if (r.bottom > room || r.top < 8) scrollBy(0, r.height > room - 8 ? r.top - 8 : r.bottom - room); return; }
  const huge = r.height > H - tall - 24, below = r.bottom + 8, above = r.top - tall - 8, extra = below + tall + 10 - H; const up = above >= 8 && (extra > 0 || !!levelOf(t)); let top = below; const y = scrollY;
  if (up) { pop.style.top = 'auto'; pop.style.bottom = html.clientHeight - r.top + (levelOf(t) ? 14 : 8) - y + 'px'; }
  else if (huge && extra > 0) top = clamp(r.top, 8, Math.max(8, H - tall - 8));
  else if (extra > 0) scrollBy(0, extra);
  pop.style.left = clamp(huge && extra > 0 ? r.right - pop.offsetWidth : r.left, 8, html.clientWidth - pop.offsetWidth - 8) + scrollX + 'px'; if (!up) { pop.style.bottom = 'auto'; pop.style.top = top + y + 'px'; }
}
function closePop() {
  clearShownPlace();
  const t = opened, held = pop?.contains(document.activeElement); pop?.remove(); pop = null; opened = null; $$('.nw-cmark').forEach((e) => e.classList.remove('nw-cmark'));
  if (!t) return; dropPhrases(); const back = live(t); active = back; paintMarks(); if (held && back) focusOn(back);
}
function whereOf(t) { const b = isGroup(t) && boxOf((pieces(membersOf(t)).find((some) => some.includes(spot) && shown(some[0])) || [t]).map(faceOf)); return b ? { ...b, height: b.bottom - b.top } : faceOf(t).getBoundingClientRect(); }
const TAB_STOP = 'a[href], summary, .pl-row, .flow > .node:is([role=link], [role=button])';
function focusOn(t) { const f = faceOf(t); if (stop && stop !== f && !stop.matches(TAB_STOP)) stop.tabIndex = -1; stop = f; f.tabIndex = 0; active = t; f.focus({ preventScroll: true }); }
function choose(t) { focusOn(t); if (touch()) learnt(); if (touch() || byKeys()) paintMarks(); else place(t); }

function startPair(t, kind) {
  closePop(); pairing = { t, kind }; place(null);
  pairing.hint = h('div', { class: 'nw-hint', role: 'status' }, T.second + ' ', h('button', { type: 'button', class: 'nw-btn', onclick: () => endPair() }, T.cancel)); document.body.append(pairing.hint); focusOn(t);
}
function endPair(other) { const { t, kind, hint } = pairing; if (other === t) return; pairing = null; hint.remove(); const d = other && pickOf(kind, keyOf(t)); if (d) { d.with = placeOf(other); d.withName = nameOf(other); save(); } openFeedback(t, kind); }

