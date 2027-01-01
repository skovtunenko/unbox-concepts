/* the theme of the page. The reader chooses "as the system", light or dark: at the foot of the menu at the left, or in the ☰ menu. The choice is kept for every page of the course, and a page in a frame shows the theme of the page around it. The colours of both themes are in css/00-tokens-themes.css. */
const THEME_KEY = 'nw:theme';
const THEMES = ['system', 'light', 'dark'];
const THEME_LABEL = { system: 'themeSystem', light: 'themeLight', dark: 'themeDark' };
const THEME_STEP = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
Object.assign(DRAW, {
  themeSystem: 'M2.5 3h11v7.5h-11zM5.5 13.5h5M8 10.500v3',
  themeLight: 'M8 5.250a2.750 2.750 0 1 0 0 5.500 2.750 2.750 0 0 0 0-5.500zM8 1.500v1.500M8 13v1.500M1.500 8H3M13 8h1.500M3.400 3.400l1.100 1.100M11.500 11.500l1.100 1.100M3.400 12.600l1.100-1.100M11.500 4.500l1.100-1.100',
  themeDark: 'M13.200 9.700A5.600 5.600 0 0 1 6.300 2.800a5.600 5.600 0 1 0 6.900 6.900z',
});
const shownTheme = () => html.dataset.theme || 'system';
function savedTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return THEMES.includes(saved) ? saved : 'system';
  } catch {
    return 'system';
  }
}
function markTheme(box) {
  $$('[role="radio"]', box).forEach((step) => {
    const on = step.dataset.themeStep === shownTheme();
    step.setAttribute('aria-checked', String(on));
    step.tabIndex = on ? 0 : -1;
  });
}
function showTheme(theme) {
  if (theme === 'system') html.removeAttribute('data-theme'); else html.dataset.theme = theme;
  $$('.nw-theme').forEach(markTheme);
  ownFrames().forEach((frame) => tellFrame(frame, { theme }));
}
function chooseTheme(theme) {
  try {
    if (theme === 'system') localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, theme);
  } catch {}
  showTheme(theme);
}
function themeSwitch() {
  const steps = THEMES.map((theme) => {
    const name = T[THEME_LABEL[theme]];
    return h('button', { type: 'button', role: 'radio', 'data-theme-step': theme, 'aria-label': name, title: name, onclick: () => chooseTheme(theme) }, icon(THEME_LABEL[theme]), h('span', null, name));
  });
  const set = h('div', { class: 'nw-theme-set', role: 'radiogroup', 'aria-label': T.theme }, steps);
  set.addEventListener('keydown', (e) => {
    const at = THEMES.indexOf(shownTheme());
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? THEMES.length - 1 : e.key in THEME_STEP ? (at + THEME_STEP[e.key] + THEMES.length) % THEMES.length : -1;
    if (to < 0 || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    chooseTheme(THEMES[to]);
    steps[to].focus();
  });
  const box = h('div', { class: 'nw-theme' }, h('span', { class: 'nw-theme-name', 'aria-hidden': 'true' }, T.theme), set);
  markTheme(box);
  return box;
}
function themeOn() {
  const foot = themeSwitch();
  foot.classList.add('rail');
  $('.nw-theme-name', foot).replaceWith(logoWithCard());
  document.body.append(foot);
}
function menuButton(tocMk) {
  const title = tocMk ? tocMk.title : T.menu;
  const open = () => (tocMk ? openSheet(title, tocMk(), themeSwitch(), logoOfTheSkill()) : openSheet(title, themeSwitch(), null, logoOfTheSkill()));
  return h('button', { class: 'nw-toc-btn', title, 'aria-label': title, onclick: open }, '☰');
}
addEventListener('storage', (e) => { if (e.key === THEME_KEY) showTheme(savedTheme()); });
addEventListener('message', (e) => {
  const theme = e.data?.theme;
  if (theme === 'ask') {
    if (fromOwnFrame(e) || fromThePageAround(e)) e.source.postMessage({ theme: shownTheme() }, ORIGIN_OF_FRAMES);
  } else if (fromThePageAround(e) && THEMES.includes(theme)) showTheme(theme);
});
showTheme(savedTheme());
if (window.parent !== window) tellThePageAround({ theme: 'ask' });
