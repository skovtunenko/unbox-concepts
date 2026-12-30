/* ubc: messages between a page and the frames that the page itself made: the window over the page and the small map. A message goes only to such a frame or to the page around this one, and it counts only when it comes from there and from this site. A page that is opened from a file has no origin that a message can name: there the browser gets "*", and a page of the course must stand in the folder of the course. */
const FROM_A_FILE = location.protocol === 'file:';
const ORIGIN_OF_FRAMES = FROM_A_FILE ? '*' : location.origin;
const ORIGINS_OF_A_FILE = ['null', 'file://'];
const ownFrames = () => $$('iframe.nw-peek, iframe.nw-mini-frame');
const fromThisSite = (e) => (FROM_A_FILE ? ORIGINS_OF_A_FILE.includes(e.origin) : e.origin === location.origin);
const fromOwnFrame = (e) => fromThisSite(e) && ownFrames().some((frame) => frame.contentWindow === e.source);
const fromThePageAround = (e) => window.parent !== window && e.source === window.parent && fromThisSite(e);
const tellFrame = (frame, message) => frame.contentWindow?.postMessage(message, ORIGIN_OF_FRAMES);
const tellThePageAround = (message) => window.parent.postMessage(message, ORIGIN_OF_FRAMES);
function folderOfCourse() {
  const list = [...document.scripts].map((script) => script.src).find((src) => /\/course\.js(\?|$)/.test(src));
  return new URL('..', list || location.href).href;
}
function inTheCourse(href) {
  let url;
  try { url = new URL(href, location.href); } catch { return false; }
  if (url.protocol !== location.protocol) return false;
  return FROM_A_FILE ? url.host === location.host && url.href.startsWith(folderOfCourse()) : url.origin === location.origin;
}
