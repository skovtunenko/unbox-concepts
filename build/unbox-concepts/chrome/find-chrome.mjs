// find-chrome.mjs: the path of Chrome for the tests: CHROME_BIN when it is set, or the first Chrome, Chromium or Edge of this computer.
import { existsSync } from 'node:fs';
import { delimiter, join } from 'node:path';

const NAMES = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome.exe', 'msedge.exe'];
export function findChrome({ CHROME_BIN, PATH = '' } = process.env) {
  if (CHROME_BIN) return existsSync(CHROME_BIN) ? CHROME_BIN : null;
  return ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ...PATH.split(delimiter).filter(Boolean).flatMap((folder) => NAMES.map((name) => join(folder, name)))].find((path) => existsSync(path)) ?? null;
}
