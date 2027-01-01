/* the logo of the skill: a box that comes out of an open box. It stands at the foot of the menu at the left and in the header of the ☰ menu, is the icon of the page in the tab, names the version that the check wrote into the head of the page, and leads to the repository. */
const SKILL_REPOSITORY = 'https://github.com/skovtunenko/unbox-concepts';
const LOGO = '<path class="left" d="M3 13.500l13 7v11l-13-7z"/><path class="right" d="M29 13.500l-13 7v11l13-7z"/><g class="idea"><path class="top" d="M16 .8l7.500 4.050-7.500 4.050-7.500-4.050z"/><path class="near" d="M8.500 4.850l7.500 4.050v9l-7.500-4.050z"/><path class="far" d="M23.500 4.850l-7.500 4.050v9l7.500-4.050z"/></g>';
const TAB_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#141413"/><path fill="#faf9f5" d="M4 14l12 6.500 12-6.500v8.500l-12 6.500-12-6.500z"/><path fill="#eb9551" d="M16 2.500l7 3.800v7.400l-7 3.800-7-3.800v-7.400z"/><path fill="#ffd9b5" d="M16 2.500l7 3.800-7 3.800-7-3.800z"/></svg>';
const versionOfThePage = () => $('meta[name="generator"]')?.content.match(/^Unbox Concepts ([\d.]+)$/)?.[1];
function logoOfTheSkill() {
  const drawing = svg('svg', { viewBox: '0 0 32 32', class: 'nw-logo', 'aria-hidden': 'true' }), version = versionOfThePage();
  drawing.innerHTML = LOGO;
  return h('a', { class: 'nw-made', href: SKILL_REPOSITORY, target: '_blank', rel: 'noopener', 'aria-label': ['Unbox Concepts', version, 'GitHub'].filter(Boolean).join(', ') },
    drawing, h('span', { class: 'nw-made-with', 'aria-hidden': 'true' }, h('b', null, 'Unbox Concepts'), version && h('span', null, version)));
}
function logoWithCard() {
  const link = logoOfTheSkill(), show = (on) => link.classList.toggle('open', on);
  link.addEventListener('mouseenter', () => show(true));
  link.addEventListener('mouseleave', () => show(link.matches(':focus-visible')));
  link.addEventListener('focus', () => show(link.matches(':focus-visible')));
  link.addEventListener('blur', () => show(false));
  addEventListener('keydown', (e) => { if (e.key === 'Escape') show(false); });
  return link;
}
function tabIcon() {
  if (!$('link[rel~="icon"]')) document.head.append(h('link', { rel: 'icon', type: 'image/svg+xml', href: 'data:image/svg+xml,' + encodeURIComponent(TAB_ICON) }));
}
