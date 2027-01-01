// Reads the remarks back from the response of a page, as an agent does: the title, the lines and the comment of each one. A line inside a fence is a part of the comment.
import assert from 'node:assert/strict';

export function readRemarks(text) {
  const found = [];
  let fence = '', field = '';
  for (const line of text.split('\n')) {
    const now = found.at(-1);
    if (fence) { if (line === fence) fence = ''; else now.comment.push(line); continue; }
    if (/^## Remark \d+ of \d+$/.test(line)) { found.push({ title: line, lines: [], comment: [] }); continue; }
    if (field === 'Comment:' && /^`{3,}text$/.test(line)) fence = line.slice(0, -4);
    else if (now) now.lines.push(line);
    field = line;
  }
  assert.equal(fence, '', 'a comment has no end');
  return found.map(({ title, lines, comment }) => ({ title, lines: lines.filter(Boolean), comment: comment.join('\n') }));
}
