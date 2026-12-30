// skill-path.mjs: gives chrome-page.mjs the one file of D2 Workbench that it needs here, scripts/lib/chrome.mjs beside this folder.
export const skillUrl = (file) => new URL(`../${file}`, import.meta.url).href;
