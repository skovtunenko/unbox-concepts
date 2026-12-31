// try.js: ticks off each .try step when the reader has done it on the page, and shows the answer written for the action that the reader chose.
// It also plays the course of lesson 1: a button or a box with data-to opens the phase with that name, marks its box and shows the number of the lesson in the drawing.
// It reads only what the reader sees: the open parts, the marks and the text of the response.
addEventListener('DOMContentLoaded', () => {
  const see = (selector) => document.querySelector(selector);
  const pointedAt = new Set();
  const DID = {
    walk: () => see('.phase[data-phase="lesson-2"]:not([hidden])'),
    crash: () => see('doc-machine .st.cur[data-state="Terminated"]'),
    light: () => {
      const link = see('#try-light a:hover, #try-light a:focus-visible');
      if (link) pointedAt.add(link);
      return pointedAt.size === document.querySelectorAll('#try-light a').length;
    },
    files: () => see('#record[open]'),
    peek: () => see('iframe.nw-peek'),
    expand: () => see('dialog.nw-view[open]'),
    arrow: () => see('.nw-tag.on[aria-label*=": paste:"]'),
    remark: () => see('.nw-tag.on[aria-label*=": Dense paragraph:"]'),
    phrase: () => see('.nw-phrase'),
    respond: () => see('.nw-sheet pre')?.textContent.includes('id="practice"'),
  };
  const answer = (response) => {
    const about = response.split(/^## Remark /m).slice(1).find((remark) => /^Source: .*id="practice"/m.test(remark));
    const actions = [...(about ?? '').matchAll(/^Action: ([^:\n]+)/gm)].map(([, name]) => name);
    document.querySelectorAll('[data-answer]').forEach((one) => { one.hidden = !actions.includes(one.dataset.answer); });
    see('#no-answer').hidden = actions.length > 0;
  };
  const play = (name) => {
    document.querySelectorAll('.phase').forEach((phase) => { phase.hidden = phase.dataset.phase !== name; });
    see('#which-lesson').textContent = name === 'lesson-2' ? 'Lesson 02' : 'Lesson 01';
    for (const box of document.querySelectorAll('svg [data-to]')) {
      const here = box.dataset.to === name.replace('-2', '');
      box.classList.toggle('cur', here);
      box.setAttribute('aria-pressed', here);
      const frame = box.closest('.fig-frame');
      if (here && frame) frame.scrollLeft += box.getBoundingClientRect().left + box.getBoundingClientRect().width / 2 - frame.getBoundingClientRect().left - frame.clientWidth / 2;
    }
  };
  const look = () => {
    for (const step of document.querySelectorAll('.try:not(.did)')) if (DID[step.dataset.step]()) step.classList.add('did');
    const response = see('.nw-sheet pre');
    if (response && see('#no-answer')) answer(response.textContent);
  };
  new MutationObserver(look).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'open'] });
  if (see('.phase')) {
    play('topic');
    document.addEventListener('click', ({ target }) => {
      const to = target.closest('[data-to]');
      if (!to) return;
      play(to.dataset.to);
      if (to.matches('button')) see('.phase:not([hidden]) button').focus({ preventScroll: true });
    });
    document.addEventListener('keydown', (e) => {
      const box = e.target.closest('svg [data-to]');
      if (!box || !['Enter', ' '].includes(e.key)) return;
      e.preventDefault();
      play(box.dataset.to);
    });
  }
  document.addEventListener('pointerover', look);
  document.addEventListener('focusin', look);
});
