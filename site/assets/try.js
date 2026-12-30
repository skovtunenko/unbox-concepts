// try.js: ticks off each .try step when the reader has done it on the page, and shows the answer written for the action that the reader chose.
// It reads only what the reader sees: the open parts, the marks and the text of the response.
addEventListener('DOMContentLoaded', () => {
  const see = (selector) => document.querySelector(selector);
  const DID = {
    walk: () => see('doc-machine .st.cur[data-state="lesson"]'),
    open: () => see('doc-claim.open'),
    light: () => see('#try-light:hover, #try-light:focus-visible'),
    peek: () => see('iframe.nw-peek'),
    expand: () => see('dialog.nw-view[open]'),
    remark: () => see('.nw-respond .n:not(.ok)'),
    phrase: () => see('.nw-phrase'),
    respond: () => see('.nw-sheet pre'),
  };
  const answer = (response) => {
    const about = response.split(/^## Remark /m).slice(1).find((remark) => /^Source: .*id="practice"/m.test(remark));
    const actions = [...(about ?? '').matchAll(/^Action: ([^:\n]+)/gm)].map(([, name]) => name);
    document.querySelectorAll('[data-answer]').forEach((one) => { one.hidden = !actions.includes(one.dataset.answer); });
    see('#no-answer').hidden = actions.length > 0;
  };
  const look = () => {
    for (const step of document.querySelectorAll('.try:not(.did)')) if (DID[step.dataset.step]()) step.classList.add('did');
    if (see('#no-answer') && DID.respond()) answer(DID.respond().textContent);
  };
  new MutationObserver(look).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'open'] });
  document.addEventListener('pointerover', look);
  document.addEventListener('focusin', look);
});
