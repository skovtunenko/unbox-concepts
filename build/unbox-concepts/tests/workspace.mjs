// What each test file of unbox-concepts starts from: the skill, a temporary course made of the fixture pages with the shipped page script and stylesheet, the skeleton of a page as PAGE-BLOCKS.md gives it. Each course is removed when the test process ends.
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';

const build = dirname(import.meta.dirname), top = build.lastIndexOf(`${sep}build${sep}`);
export const skill = join(build.slice(0, top), 'skills', build.slice(top + `${sep}build${sep}`.length));
export const discard = (folder) => rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

const made = [];
process.on('exit', () => made.forEach(discard));
export const temporary = (prefix) => {
  const folder = mkdtempSync(join(tmpdir(), prefix));
  made.push(folder);
  return folder;
};
export const workspace = (name = '') => {
  const folder = temporary(`ubc-${name}`);
  cpSync(join(import.meta.dirname, 'fixtures'), folder, { recursive: true });
  cpSync(join(skill, 'assets'), join(folder, 'assets'), { recursive: true });
  return folder;
};

export const pageOf = (title, body, { lang = 'en', head = '', header = `<header><h1>${title}</h1></header>`, course = true } = {}) => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><link rel="stylesheet" href="../assets/page.css">${course ? '<script src="../assets/course.js"></script>' : ''}<script src="../assets/page.js"></script>${head}</head><body>${header}<main>${body}</main></body></html>`;
