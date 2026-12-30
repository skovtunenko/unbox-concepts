/* ───────────────────────── answers (forms inside doc-ask) ───────────────────────── */
function controls() { return $$('doc-ask input[name], doc-ask textarea[name], doc-ask select[name], doc-ask ol.rank[data-name]'); }
const lastPlay = {};   // ask-group → last trace played, so re-checking the same option doesn't replay
const machines = {};   // name → { get state, fire, play, reset }  — machines publish their state like an ask publishes an answer
function readAnswers() {
  const out = {}; Object.values(machines).forEach((mc) => { out[mc.name] = mc.state; });
  controls().forEach((c) => {
    if (c.matches('ol.rank')) { out[c.dataset.name] = $$(':scope > li', c).map((li) => li.dataset.value || li.textContent.trim()); return; }
    const nm = c.name;
    if (c.type === 'radio') { if (!(nm in out)) out[nm] = null; if (c.checked) out[nm] = c.value; }
    else if (c.type === 'checkbox') { const many = $$(`doc-ask input[type=checkbox][name="${CSS.escape(nm)}"]`).length > 1; if (many) { out[nm] ||= []; if (c.checked) out[nm].push(c.value); } else out[nm] = c.checked; }
    else out[nm] = c.value;
  });
  return out;
}
function writeAnswers(ans) {
  if (!ans) return;   // machines always start at initial — a restored 'sent' with nothing reachable just looks broken
  controls().forEach((c) => {
    if (c.matches('ol.rank')) { const order = ans[c.dataset.name]; if (Array.isArray(order)) { const lis = $$(':scope > li', c); order.forEach((v) => { const li = lis.find((l) => (l.dataset.value || l.textContent.trim()) === v); if (li) c.append(li); }); } return; }
    const v = ans[c.name]; if (v === undefined) return;
    if (c.type === 'radio') c.checked = c.value === v;
    else if (c.type === 'checkbox') c.checked = Array.isArray(v) ? v.includes(c.value) : !!v;
    else c.value = v ?? '';
  });
}
const labelOf = (input) => { const l = input.closest('label'); if (!l) return input.value; const c = l.cloneNode(true); c.querySelectorAll('small, input, pre, doc-code, code-block').forEach((x) => x.remove()); return c.textContent.trim().replace(/\s+/g, ' '); };
function optionLabel(name, value) { const i = $(`doc-ask input[name="${CSS.escape(name)}"][value="${CSS.escape(value)}"]`); return i ? labelOf(i) : value; }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* data-if="name=value" | name!=value | name | !name | name~value (multi includes) */
function applyIfs(ans) {
  $$('[data-if]').forEach((el) => {
    const ok = el.dataset.if.split(/\s*&&\s*/).every((cond) => { let mm;
      if ((mm = cond.match(/^(!?)([\w.-]+)$/))) { const v = ans[mm[2]]; const t = Array.isArray(v) ? v.length > 0 : !!v && v !== ''; return mm[1] ? !t : t; }
      if ((mm = cond.match(/^([\w.-]+)\s*(!=|=|~)\s*(.+)$/))) { const v = ans[mm[1]], want = mm[3].trim(); if (mm[2] === '~') return Array.isArray(v) ? v.includes(want) : String(v).includes(want); const eq = Array.isArray(v) ? v.includes(want) : String(v) === want; return mm[2] === '=' ? eq : !eq; }
      return true; });
    el.hidden = !ok;
  });
}

/* ───────────────────────── decisions: which ones the reader still has to open ───────────────────────── */
const ownOf = (c) => (c.matches('textarea') && c.name.includes('.') && $$('input[type=radio]', c.closest('doc-ask')).find((r) => `${r.name}.${r.value}` === c.name)) || null;
const askQ = (ask, i) => onOneLine(ask.querySelector(':scope > p, :scope > h3, :scope > h4')?.textContent || '') || ask.id || `Question ${i + 1}`;
const askNames = (ask) => [...new Set($$('input[name], textarea[name], select[name], ol.rank[data-name]', ask).map((c) => c.name || c.dataset.name))];
const askChanged = (ask, ans) => askNames(ask).some((nm) => !same(ans[nm], S.defaults[nm]));
/* ubc: self-check. A <doc-ask test> is a question. The page checks it when it has marks of the right answer (data-ok, data-pos); the agent judges a text answer. */
const isTest = (ask) => ask.hasAttribute('test');
const testCtl = (ask) => $$('input[name], textarea[name], select[name], ol.rank[data-name]', ask);
const testAuto = (ask) => !!ask.querySelector('[data-ok], [data-pos]');
const pick = (c) => c.type === 'radio' || c.type === 'checkbox';
function testAnswered(ask) { const c = testCtl(ask); const sel = c.filter((x) => x.matches('select')); if (sel.length) return sel.every((x) => x.value); return c.some((x) => x.matches('ol.rank') ? !!x.dataset.moved : pick(x) ? x.checked : !!x.value.trim()); }
function testGrade(ask) { if (!testAuto(ask)) return null; return testCtl(ask).every((c) => c.matches('ol.rank') ? $$(':scope > li', c).every((li, i) => +li.dataset.pos === i + 1) : c.matches('select') ? c.value === c.dataset.ok : pick(c) ? c.checked === c.hasAttribute('data-ok') : true); }
function testPaint(ask) {
  const st = S.checked[ask.id]; const on = !!st;
  ask.classList.toggle('checked', on); ask.classList.toggle('right', st?.ok === true); ask.classList.toggle('wrong', st?.ok === false);
  testCtl(ask).forEach((c) => {
    if (c.matches('ol.rank')) { c.classList.toggle('locked', on); $$(':scope > li', c).forEach((li, i) => { li.draggable = !on; li.classList.toggle('ok', on && +li.dataset.pos === i + 1); li.classList.toggle('bad', on && +li.dataset.pos !== i + 1); }); return; }
    c.disabled = on; const box = c.closest('label, li') || c.parentElement;
    if (c.matches('select')) { box.classList.toggle('ok', on && c.value === c.dataset.ok); box.classList.toggle('bad', on && c.value !== c.dataset.ok); box.dataset.fix = c.dataset.ok || ''; }
    else if (pick(c)) { box.classList.toggle('ok', on && c.hasAttribute('data-ok')); box.classList.toggle('bad', on && c.checked && !c.hasAttribute('data-ok')); }
  });
  const v = ask.querySelector('.t-verdict'); if (v) v.textContent = !on ? '' : st.ok === true ? '✓ ' + T.right : st.ok === false ? '✗ ' + T.wrong : T.forAgent;
  const b = ask.querySelector('.t-check'); if (b) b.disabled = on || !testAnswered(ask);
}
const testState = (ask) => { const st = S.checked[ask.id]; return !st ? 'todo' : st.ok === true ? 'right' : st.ok === false ? 'wrong' : 'agent'; };
const sigOf = (t) => { let x = 5381; for (let i = 0; i < t.length; i++) x = ((x << 5) + x + t.charCodeAt(i)) | 0; return String(x); };
function testLines(ask) {
  const st = S.checked[ask.id]; const bad = st?.ok === false; const out = [];
  testCtl(ask).forEach((c) => {
    if (c.matches('ol.rank')) { const lis = $$(':scope > li', c); const row = (l) => l.map((li, k) => `${k + 1}. ${li.dataset.value}`).join('  '); out.push('   → ' + row(lis)); if (bad) out.push('   right: ' + row(lis.slice().sort((a, b) => a.dataset.pos - b.dataset.pos))); }
    else if (c.matches('select')) out.push(`   → ${c.closest('li')?.dataset.left || c.name}: **${c.value || 'no answer'}**` + (st && c.value !== c.dataset.ok ? ` (right: ${c.dataset.ok})` : ''));
    else if (pick(c)) { if (c.checked) out.push(`   → **${labelOf(c)}**`); }
    else if (c.value.trim()) out.push(...verbatim(c.value));
  });
  if (bad) { const ok = $$('input[data-ok]', ask).map(labelOf); if (ok.length) out.push('   right: ' + ok.map((x) => `**${x}**`).join(', ')); }
  return out;
}
const askTodo = (ask, ans) => isTest(ask) ? !S.checked[ask.id] : !S.seen[ask.id] && !askChanged(ask, ans) && !ask.querySelector('[checked]');       // a question: not checked; a decision: not opened and not answered. ubc: a choice with a proposal waits for no answer
function askPick(ask, ans) {
  const said = [];
  for (const nm of askNames(ask)) {
    const c = ask.querySelector(`[name="${CSS.escape(nm)}"], ol.rank[data-name="${CSS.escape(nm)}"]`);
    const v = ans[nm];
    if (!c || v == null) continue;
    if (c.matches('ol.rank')) { if (!same(v, S.defaults[nm])) said.push(v.join(' → ')); }
    else if (c.type === 'radio') said.push(optionLabel(nm, v));
    else if (c.type === 'checkbox') said.push(...(Array.isArray(v) ? v.map((x) => optionLabel(nm, x)) : v ? [labelOf(c)] : []));
    else if (!ownOf(c) || ownOf(c).checked) said.push(String(v).trim());
  }
  return said.filter(Boolean).join(', ');
}
function markSeen(ask) { if (!ask.id || S.seen[ask.id]) return; S.seen[ask.id] = 1; save(); }
function goToAsk(ask) {
  closeSheet(); for (let d = ask.closest('details'); d; d = d.parentElement?.closest('details')) d.open = true;
  ask.closest('doc-plan')?._reveal?.(ask);
  setTimeout(() => { ask.scrollIntoView({ block: 'center', behavior: scrollPace() }); ask.classList.add('flash'); setTimeout(() => ask.classList.remove('flash'), 1500); }, 30);   // a timer, not rAF: rAF does not run while the tab is hidden
}
function nextAsk() { const ans = readAnswers(); const a = $$('doc-ask').find((x) => askTodo(x, ans)); if (!a) return; goToAsk(a); markSeen(a); }   // in page order; the one you land on counts as opened

