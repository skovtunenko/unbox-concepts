const markKeys = (head) => [...new Set([...Object.keys(S.comments), ...Object.keys(S.gone), ...Object.entries(S.reqs).map(([id, d]) => id.slice(d.kind.length + 1))])].filter((k) => k.startsWith(head));
function whichOf(host, start, text) {
  const whole = faceOf(host).textContent, of = timesIn(whole, text);
  return of < 2 ? '' : `, ${timesIn(whole.slice(0, start), text) + 1} of ${of} there`;
}
function wrapPhrase(range, host, key, text) {
  const span = h('span', { class: 'nw-phrase' }); span.append(range.extractContents()); $$('[data-nw-t]', span).forEach((n) => { if (!info.has(n)) delete n.dataset.nwT; }); range.insertNode(span);
  return target(span, key, () => `${refOf(host)} › phrase “${onOneLine(text)}”${whichOf(host, JSON.parse(key.slice(3))[1], text)}`, { name: `«${text.length > 28 ? text.slice(0, 27) + '…' : text}»` });
}
function dropPhrases() { dropGroups(); $$('.nw-phrase').forEach((p) => { if (p === opened || !info.has(p) || signs(keyOf(p)).length) return; const up = p.parentNode; p.replaceWith(...p.childNodes); up.normalize(); }); }
const stoodAmongEqualWords = (key) => partsOf(key)[0].places[0].name.endsWith(' there');
function restorePhrases() {
  markKeys('ph:').forEach((key) => {
    if (all().some((t) => keyOf(t) === key)) return;
    const [hostKey, start, text] = JSON.parse(key.slice(3)); const host = all().find((t) => keyOf(t) === hostKey); if (!host) return;
    const whole = faceOf(host).textContent, from = whole.startsWith(text, start) ? start : timesIn(whole, text) === 1 && !stoodAmongEqualWords(key) ? whole.indexOf(text) : -1; if (from < 0) return;
    const walk = document.createTreeWalker(faceOf(host), NodeFilter.SHOW_TEXT), range = document.createRange(); let at = 0, n;
    while ((n = walk.nextNode())) { const end = at + n.length; if (from >= at && from < end) range.setStart(n, from - at); if (from + text.length <= end) { range.setEnd(n, from + text.length - at); break; } at = end; }
    wrapPhrase(range, host, key, text);
  });
}
function selected() {
  const sel = getSelection(); if (!root || !sel.rangeCount || sel.isCollapsed || !sel.toString().trim()) return null;
  const range = sel.getRangeAt(0).cloneRange(); let host = targetOf(range.commonAncestorContainer); while (host?.matches('a, .nw-phrase')) host = targetOf(host.parentElement);
  return host && isText(host) && !host.closest('svg') && faceOf(host).contains(range.commonAncestorContainer) ? { range, host } : null;
}
const rowOf = (t) => { const up = parentOf(t); return all().filter((n) => !isGroup(n) && shown(n) && !inText(n) && parentOf(n) === up); };
let from = null;
function extend(t, step) {
  const part = isGroup(t) ? membersOf(t) : [t], row = rowOf(part[0]);
  if (!isGroup(t)) from = t; const a = row.indexOf(part.includes(from) ? from : part[0]), ends = [row.indexOf(part[0]), row.indexOf(part.at(-1))]; const end = (ends[0] === a ? ends[1] : ends[0]) + step; if (a < 0 || !row[end]) return;
  const next = row.slice(Math.min(a, end), Math.max(a, end) + 1); active = null; const to = next.length > 1 ? groupOf(next) : next[0]; focusOn(to); dropGroups(); paintMarks(); faceOf(to).scrollIntoView({ block: 'nearest' });
}
function selectedBlocks() { const sel = getSelection(); if (!root || !sel.rangeCount || sel.isCollapsed || !sel.toString().trim() || !onPage(sel.anchorNode) || !onPage(sel.focusNode)) return null; const part = blocksIn(sel.getRangeAt(0)); return part.length ? part : null; }
function takePhrase({ range, host }) {
  const letter = (c) => /[\p{L}\p{N}]/u.test(c || ''); const a = range.startContainer, b = range.endContainer; let from = range.startOffset, to = range.endOffset;
  if (a.nodeType === 3) { while (from < a.length && /\s/.test(a.data[from])) from++; while (from > 0 && letter(a.data[from]) && letter(a.data[from - 1])) from--; range.setStart(a, from); }
  if (b.nodeType === 3) { while (to > 0 && /\s/.test(b.data[to - 1])) to--; while (to < b.length && letter(b.data[to - 1]) && letter(b.data[to])) to++; range.setEnd(b, to); }
  const before = document.createRange(); before.selectNodeContents(faceOf(host)); before.setEnd(range.startContainer, range.startOffset); const text = range.toString();
  getSelection().removeAllRanges(); if (text.trim()) openFeedback(wrapPhrase(range, host, 'ph:' + JSON.stringify([keyOf(host), before.toString().length, text]), text));
}
function offerPhrase() {
  if (picking || sweep) return; take?.remove(); take = null; const found = !opened && !pairing && selected(); offered = !found && !opened && !pairing && selectedBlocks() || null; drawChoice(); if (!found && !offered) return; place(null); if (offered) return;
  take = h('button', { type: 'button', class: 'nw-btn primary nw-take', onpointerdown: (e) => e.preventDefault(), onclick: (e) => { e.stopPropagation(); takePhrase(found); } }, touch() ? T.markPhrase : T.addPhrase);
  if (touch() && bar) { bar.prepend(take); return; }
  over.append(take); const at = found.range.getBoundingClientRect(); take.style.left = Math.min(at.right + 6, html.clientWidth - take.offsetWidth - 4) + scrollX + 'px'; take.style.top = Math.max(4, at.top - 34) + scrollY + 'px';
}

