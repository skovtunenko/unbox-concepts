// skill-path.mjs: chrome-page.mjs is shared with D2 Workbench and asks this file where the code that finds Chrome is. Here it is find-chrome.mjs.
export const skillUrl = () => new URL('./find-chrome.mjs', import.meta.url).href;
