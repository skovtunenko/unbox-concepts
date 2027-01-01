/* ───────────────────────── syntax highlight (tiny, generic) ───────────────────────── */
const KW = {
  js: 'abstract as async await break case catch class const continue debugger default delete do else enum export extends finally for from function get if implements import in instanceof interface let new of package private protected public readonly return set static super switch this throw try type typeof var void while with yield declare namespace keyof satisfies infer is',
  py: 'and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case self',
  go: 'break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var',
  rs: 'as async await break const continue crate dyn else enum extern fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait type unsafe use where while',
  c: 'auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while class namespace template typename public private protected virtual override new delete this using try catch throw nullptr bool',
  java: 'abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while var record sealed permits fun val override object companion data when suspend',
  sh: 'if then else elif fi for while do done case esac in function return local export set unset echo exit source alias cd',
  sql: 'select from where and or not insert into values update set delete create table index view drop alter add column primary key foreign references join inner left right outer on group by order having limit offset as distinct union all null is like in exists between case when then else end default unique constraint returning with',
  rb: 'def end if elsif else unless while until for in do begin rescue ensure class module return yield self nil true false and or not then require include attr_accessor',
};
const LANG_ALIAS = { ts: 'js', tsx: 'js', jsx: 'js', mjs: 'js', cjs: 'js', javascript: 'js', typescript: 'js', python: 'py', golang: 'go', rust: 'rs', cpp: 'c', 'c++': 'c', h: 'c', hpp: 'c', cc: 'c', cs: 'java', kt: 'java', kotlin: 'java', swift: 'java', scala: 'java', bash: 'sh', zsh: 'sh', shell: 'sh', console: 'sh', ruby: 'rb', yml: 'yaml', htm: 'html', xml: 'html', svg: 'html', vue: 'html', svelte: 'html', jsonc: 'json', json5: 'json' };
const LITS = new Set('true false null undefined None True False nil NULL'.split(' '));
NW.langOf = (l) => { l = String(l || '').toLowerCase(); return LANG_ALIAS[l] || l; };
const skipQuoted = (code, at) => { const quote = code[at++]; while (at < code.length && code[at] !== quote && code[at] !== '\n') at += code[at] === '\\' ? 2 : 1; return at + 1; };
function skipExpression(code, at) {
  for (let depth = 1; at < code.length;) {
    const c = code[at];
    if (c === '`') at = skipTemplate(code, at); else if (c === '"' || c === "'") at = skipQuoted(code, at);
    else { at++; if (c === '{') depth++; if (c === '}' && !--depth) break; }
  }
  return at;
}
function skipTemplate(code, at) {
  for (at++; at < code.length && code[at] !== '`';) at = code[at] === '\\' ? at + 2 : code.startsWith('${', at) ? skipExpression(code, at + 2) : at + 1;
  return at + 1;
}
const jsTemplate = { lastIndex: 0, exec(code) { const at = this.lastIndex, end = code[at] === '`' ? skipTemplate(code, at) : Infinity; return end <= code.length ? Object.assign([code.slice(at, end)], { index: at }) : null; } };
const JS_REGEX = /(?<=(?:^|[(,=:[!&|?{};+>]|\breturn|\bcase|\btypeof)\s*)\/(?![*\/])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^\/\\\n[])+\/[dgimsuvy]*(?!\w)/y;
NW.highlight = function highlight(code, lang) {
  lang = NW.langOf(lang);
  if (!lang || lang === 'plain' || lang === 'text' || lang === 'txt') return esc(code);
  if (lang === 'html') return esc(code)
    .replace(/&lt;!--[\s\S]*?--&gt;/g, (m) => `<span class="tk-c">${m}</span>`)
    .replace(/(&lt;\/?)([\w:-]+)([^&]*?)(\/?&gt;)/g, (m, a, t, attrs, z) => `${a}<span class="tk-k">${t}</span>${attrs.replace(/([\w:@.-]+)(=)(&quot;[^&]*?&quot;|'[^']*'|[^\s]*)?/g, (mm, n, eq, v) => `<span class="tk-f">${n}</span>${eq}${v ? `<span class="tk-s">${v}</span>` : ''}`)}${z}`);
  if (lang === 'css') {
    const part = String.raw`&\w+;|(?!\/\*)[^;{}`, value = `(?:${part}])+(?=\\/\\*|[;}]|$)|(?:${part}\\n])+`;
    return esc(code).replace(new RegExp(String.raw`(\/\*[\s\S]*?\*\/)|([\w-]+)(\s*:\s*)(${value})`, 'g'), (m, comment, p, c, v) => comment ? `<span class="tk-c">${comment}</span>` : `<span class="tk-f">${p}</span>${c}<span class="tk-s">${v}</span>`);
  }
  if (lang === 'md' || lang === 'markdown') return esc(code).replace(/^(#{1,6} .*)$/gm, '<span class="tk-k">$1</span>').replace(/(`[^`\n]+`)/g, '<span class="tk-s">$1</span>').replace(/^(\s*[-*] )/gm, '<span class="tk-p">$1</span>');
  const kws = new Set((KW[lang] || KW.js).split(' '));
  const hashComment = ['py', 'sh', 'yaml', 'toml', 'rb', 'dockerfile', 'make', 'ini'].includes(lang);
  const dashComment = lang === 'sql';
  const blockComment = KW[lang] ? /(?<!\*)\/\*[\s\S]*?(?:\*\/|(?![\s\S]))/y : /(?<!\*)\/\*(?:[\s\S]*?\*\/|[^\n]*)/y;
  const rules = [
    [blockComment, 'c', !hashComment], [/(?<!:)\/\/[^\n]*/y, 'c', !hashComment || lang === 'yaml' ? !hashComment : false], [/#[^\n]*/y, 'c', hashComment], [/--[^\n]*/y, 'c', dashComment],
    [/"""[\s\S]*?(?:"""|(?![\s\S]))|'''[\s\S]*?(?:'''|(?![\s\S]))/y, 's', lang === 'py'], [jsTemplate, 's', lang === 'js'], [JS_REGEX, '', lang === 'js'], [/`[^`]*`/y, 's', lang === 'go'],
    [/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/y, 's', true],
    [/\b\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?\w*\b|0x[\da-f]+/iy, 'n', true],
    [/@[\w.]+/y, 'f', true],
    [/[A-Za-z_$][\w$]*(?=\s*\()/y, 'fcall', true],
    [/[A-Za-z_$][\w$-]*/y, 'id', true],
  ].filter((r) => r[2]);
  let out = '', i = 0; const n = code.length;
  outer: while (i < n) {
    for (const [re, kind] of rules) { re.lastIndex = i; const mm = re.exec(code); if (mm && mm.index === i) { const t = mm[0]; let cls = kind;
        if (kind === 'id' || kind === 'fcall') { cls = kws.has(t) ? 'k' : LITS.has(t) ? 'n' : kind === 'fcall' ? 'f' : /^[A-Z][a-z]/.test(t) && lang !== 'sql' ? 't' : (lang === 'yaml' || lang === 'toml' || lang === 'json') ? '' : ''; if (lang === 'sql' && kws.has(t.toLowerCase())) cls = 'k'; }
        if ((lang === 'yaml' || lang === 'toml' || lang === 'ini') && kind === 'id' && /^\s*:|^\s*=/.test(code.slice(i + t.length, i + t.length + 3))) cls = 'f';
        if (lang === 'json' && kind === 's' && /^\s*:/.test(code.slice(i + t.length, i + t.length + 3))) cls = 'f';
        out += cls ? `<span class="tk-${cls}">${esc(t)}</span>` : esc(t); i += t.length; continue outer; } }
    out += esc(code[i]); i++;
  }
  return out;
};
NW.highlightLines = function highlightLines(code, lang) {
  let open = [];
  return NW.highlight(code, lang).split('\n').map((line) => {
    const fromLineBefore = open.join('');
    for (const [tag] of line.matchAll(/<span[^>]*>|<\/span>/g)) open = tag === '</span>' ? open.slice(0, -1) : [...open, tag];
    return fromLineBefore + line + '</span>'.repeat(open.length);
  });
};

NW.diffLines = function diffLines(a, b) {
  const A = a.split('\n'), B = b.split('\n'); const n = A.length, m = B.length;
  if (n * m > 4e6) return [{ t: '-', s: a }, { t: '+', s: b }];
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out = []; let i = 0, j = 0;
  while (i < n && j < m) { if (A[i] === B[j]) { out.push({ t: ' ', s: A[i] }); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push({ t: '-', s: A[i] }); i++; } else { out.push({ t: '+', s: B[j] }); j++; } }
  while (i < n) out.push({ t: '-', s: A[i++] }); while (j < m) out.push({ t: '+', s: B[j++] });
  return out;
};
NW.unifiedDiff = function unifiedDiff(a, b, name = 'text', ctx = 2) {
  const d = NW.diffLines(a, b); if (!d.some((x) => x.t !== ' ')) return '';
  const keep = d.map((x, i) => x.t !== ' ' || d.slice(Math.max(0, i - ctx), i + ctx + 1).some((y) => y.t !== ' '));
  let out = `--- ${name}\n+++ ${name} (edited)\n`; let gap = false;
  d.forEach((x, i) => { if (keep[i]) { if (gap) out += '@@ … @@\n'; gap = false; out += x.t + x.s + '\n'; } else gap = true; });
  return out.trimEnd();
};
NW.diffWords = function diffWords(a, b) {
  const T = (s) => s.match(/\s+|[\w$]+|[^\s\w]/g) || []; const A = T(a), B = T(b); const n = A.length, m = B.length;
  if (n * m > 6e6) return null;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  let out = '', i = 0, j = 0, del = '', ins = '';
  const flush = () => { if (del) out += `<del>${esc(del)}</del>`; if (ins) out += `<ins>${esc(ins)}</ins>`; del = ins = ''; };
  while (i < n && j < m) { if (A[i] === B[j]) { flush(); out += esc(A[i]); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) del += A[i++]; else ins += B[j++]; }
  while (i < n) del += A[i++]; while (j < m) ins += B[j++]; flush();
  return out;
};

