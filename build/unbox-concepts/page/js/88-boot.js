/* ───────────────────────── boot ───────────────────────── */
function boot() {
  rememberSource();
  if (!$('meta[name=viewport]')) document.head.append(h('meta', { name: 'viewport', content: 'width=device-width, initial-scale=1' }));
  $$('body table').forEach((t) => { if (!t.closest('.table-wrap, doc-code, doc-mock, template, .nw-sheet, doc-ask')) { const w = h('div', { class: 'table-wrap' }); t.replaceWith(w); w.append(t); } });
  prepPlans();
  nameGroups();
  const tocMk = PEEK ? null : buildToc();
  if (!PEEK) themeOn();
  $$('doc-ask').forEach((a, i) => { if (!a.id) a.id = 'ask-n' + (i + 1); });
  $$('a[href^="#"]').forEach((a) => { if (a.closest('.nw-toc') || a.textContent.trim()) return; const t = document.getElementById(a.getAttribute('href').slice(1)); if (!t) { a.textContent = a.getAttribute('href'); return; } const sec = t.matches('h2[data-sec]') ? t : sectionOf(t); const own = t.matches('h2') ? '' : (t.getAttribute('label') || t.getAttribute('caption') || t.querySelector?.(':scope > p')?.textContent || t.textContent || '').trim(); a.textContent = (sec ? `${sec.dataset.sec ? `§${sec.dataset.sec}` : sec.dataset.title}${t === sec && sec.dataset.sec ? ' ' + sec.dataset.title : ''}` : '') + (t !== sec && own ? (sec ? ' › ' : '') + words(own, 6) : ''); });
  upgradeAll();
  // snapshot defaults BEFORE restoring saved answers
  Object.values(machines).forEach((mc) => mc.reset(true));   // after every block exists, so bindings resolve
  $$('doc-ask input[data-play]:checked').forEach((inp) => { lastPlay[inp.name || inp.dataset.play] = inp.dataset.play; });   // a pre-checked option must not autoplay on load
  S.defaults = readAnswers();
  $$('doc-ask[test]').forEach((a) => { const st = S.checked[a.id]; if (st && st.sig !== a._sig) { delete S.checked[a.id]; if (S.loaded?.answers) $$('[name], ol.rank[data-name]', a).forEach((c) => { delete S.loaded.answers[c.name || c.dataset.name]; }); } });   // ubc
  if (S.loaded?.answers) writeAnswers(S.loaded.answers);
  $$('doc-ask[test] ol.rank').forEach((ol) => { if (S.loaded?.answers?.[ol.dataset.name]) ol.dataset.moved = '1'; });
  $$('main figure > svg').forEach((sv) => { headLinks(sv); const fr = h('div', { class: 'fig-frame' }); sv.replaceWith(fr); fr.append(sv); fitFigure(fr, sv, sv.viewBox?.baseVal?.width || sv.getBoundingClientRect().width || 720); drawKey(fr.parentElement, sv, signsOfFigure(sv)); });   // ubc: a hand-made figure gets the frame and the full-size view of a diagram
  document.fonts.ready.then(() => $$('main svg').filter((sv) => $('.eg', sv)).forEach(markValues));
  window.addEventListener('beforeprint', () => { closeView(); $$('details').forEach((d) => { d.open = true; }); });
  outsideLinks(); holdPunctuation();
  chipsToTheMap();
  linkMaps(); glossaryOn(); if (PEEK) { (MINI ? bootMinimap : bootPeek)(); document.documentElement.dataset.nwReady = '1'; return; } peeksOn();
  const feedbackOff = document.body.dataset.feedback === 'off' || $('meta[name="htmlplan"][content~="readonly"]');
  if (!feedbackOff) {
    bar = h('div', { class: 'nw-bar' }, menuButton(tocMk), h('button', { class: 'nw-next', hidden: '', onclick: nextAsk }), h('button', { class: 'nw-respond', onclick: openResponse }, T.respond));
    document.body.append(bar);
  } else { bar = null; const menu = menuButton(tocMk); if (tocMk) menu.style.display = 'block'; document.body.append(h('div', { class: 'nw-bar' }, menu)); }
  if (!feedbackOff && 'IntersectionObserver' in window) {   // a decision counts as opened once most of it has been on screen for a moment, or the reader touches it
    const io = new IntersectionObserver((ents) => ents.forEach((en) => { const a = en.target; clearTimeout(a._seenT); if (en.isIntersecting) a._seenT = setTimeout(() => markSeen(a), 900); }), { threshold: 0.4 });
    $$('doc-ask').forEach((a) => { io.observe(a); a.addEventListener('pointerdown', () => markSeen(a)); });
  }
  if (!feedbackOff) feedbackOn();
  onFormChange();
  placesOn();
  document.documentElement.dataset.nwReady = '1';
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
