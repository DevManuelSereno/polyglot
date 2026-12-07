#!/usr/bin/env node

/**
 * find-hardcoded.js — Texts still written in the code
 *
 * Lists candidates for translation: text between tags (JSX, Vue, Svelte, HTML) (quoted or not),
 * text in a child expression (`{n === 1 ? 'one' : 'many'}`, `{ready && 'Ready'}`),
 * visible attributes, toast and alert messages, messages handed to a setter
 * (`setError('…')`), label-like object fields,
 * validation messages and fallbacks that hide a missing key. It reads the code
 * with regular expressions: confirm each finding, and do not take an empty list
 * as proof that nothing is left. Text between two elements that starts with a
 * comma or holds a backtick is taken as code (JSX values in an object), so a
 * sentence starting that way right after a self-closing element is not found.
 *
 * Usage:
 *   node find-hardcoded.js [file or folder…]     (default: src, app or .)
 *
 * Options:
 *   --same <a,b>   Texts that stay as they are, on top of those in .claude/polyglot-same.json
 *
 * A line holding `i18n-ignore` is skipped, as are tests, stories and mocks.
 *
 * Exit codes: 0 = nothing found, 1 = candidates found, 3 = bad arguments
 */

const fs = require('fs');
const path = require('path');
const { walkFiles, SOURCE_EXTENSIONS, readFileSafe } = require('./lib/core/project');
const { SAME_PATH, readState } = require('./lib/core/state');

const argv = process.argv.slice(2);
const targets = [];
const same = new Set();
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--same') String(argv[++i] || '').split(',').forEach(s => same.add(s.trim()));
  else if (argv[i] === '--help') { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0]); process.exit(0); }
  else targets.push(argv[i]);
}
if (!targets.length) targets.push(['src', 'app'].find(d => fs.existsSync(d)) || '.');
const missing = targets.filter(t => !fs.existsSync(t));
if (missing.length) {
  console.error(`Not found: ${missing.join(', ')}`);
  process.exit(3);
}
try {
  for (const text of readState(SAME_PATH, {}).texts || []) same.add(text);
} catch (e) {
  console.error(e.message);
  process.exit(3);
}

const skipped = file => /\.(test|spec|stories)\.[jt]sx?$|\.d\.ts$|[/\\](__tests__|__mocks__|mocks?)[/\\]/.test(file);
const files = targets
  .flatMap(t => (fs.statSync(t).isDirectory() ? walkFiles(t, { extensions: [...SOURCE_EXTENSIONS, '.html'] }) : [t]))
  .filter(f => !skipped(f));

// Comments become blanks, so line numbers stay. Strings are matched too, so that a "/*" or "//"
// inside one ("image/*", a URL) does not start a comment
const STRING_OR_COMMENT = /("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)|\/\*[\s\S]*?\*\/|(?<![:\\])\/\/.*/g;
const withoutComments = code => code.replace(STRING_OR_COMMENT, (match, string) => string || match.replace(/[^\n]/g, ' '));

const QUOTED = `(?:"((?:[^"\\\\\\n]|\\\\.)*)"|'((?:[^'\\\\\\n]|\\\\.)*)'|\`([^\`]*)\`)`;
const rule = (kind, source, { jsxOnly = false, prose = false } = {}) => ({ kind, re: new RegExp(source, 'g'), jsxOnly, prose });

const RULES = [
  // `<p>Hello</p>`, `{n} items</p>`
  rule('jsx text', `(?<![=\\-])[>}]([^<>{}]+)(?=</[A-Za-z>])`, { jsxOnly: true }),
  // `<p>Hello {name}`, `<p>Read <a>`
  rule('jsx text', `(?<![=\\- ])>([^<>{}();=&|]+)(?=\\{|<[A-Za-z])`, { jsxOnly: true }),
  rule('attribute', `(?<![\\w:-])(?:placeholder|title|alt|label|description|helperText|emptyMessage|tooltip|aria-label|aria-description)=\\{?\\s*${QUOTED}`, { jsxOnly: true }),
  rule('message', `\\b(?:toast(?:\\.\\w+)?|alert|confirm)\\(\\s*${QUOTED}`),
  // `setError('Title is too short')`, `showToast('Saved')`: a message handed to a function that puts it on screen
  rule('message', `\\b(?:(?:set|show)\\w*(?:Error|Message|Notice|Warning|Success|Feedback|Toast|Alert|Title|Text)\\w*|notify\\w*)\\(\\s*${QUOTED}`, { prose: true }),
  // `<p>{n === 1 ? 'one left' : \`\${n} left\`}</p>`, `{ready && 'Ready'}`: text in an expression that is a child of an element
  rule('jsx text', `(?<=[>}]\\{[^{}<>\\n]*?(?:\\?\\??|:|&&|\\|\\|)\\s*)${QUOTED}`, { jsxOnly: true, prose: true }),
  rule('object field', `\\b(?:label|title|message|description|placeholder|header|subtitle|emptyMessage|required_error|invalid_type_error)\\s*:\\s*${QUOTED}`, { prose: true }),
  rule('validation', `\\.(?:min|max|length|email|url|regex|refine|nonempty)\\([^()\\n]*?,\\s*${QUOTED}`, { prose: true }),
  rule('fallback', `\\bt\\w*\\([^()\\n]*\\)\\s*(?:\\|\\||\\?\\?)\\s*${QUOTED}`),
  rule('fallback', `\\bdefaultValue\\s*:\\s*${QUOTED}`),
];

// A word, not a symbol, a number or an entity
const hasWords = text => /\p{L}{2,}/u.test(text.replace(/&#?\w+;/g, ''));
// Between two elements, a comma or a backtick means JavaScript (`icon: <Star />, badge: <Badge />`), and so does
// a quote next to a `+` (HTML built by concatenation: `'<td>' + name + '</td>'`)
const looksLikeCode = text => /^[,;]/.test(text) || text.includes('`') || /['"]\s*\+|\+\s*['"]/.test(text);
// For object fields: identifiers and codes are not sentences
const looksLikeProse = text => /\s/.test(text) || /^\p{Lu}\p{Ll}+[.!?:]?$/u.test(text);

const found = [];
for (const file of files) {
  const raw = readFileSafe(file);
  if (raw === null) continue;
  const lines = raw.split('\n');
  const isHtml = file.endsWith('.html');
  // In HTML, comments, scripts and styles become blanks too
  const code = isHtml ? withoutComments(raw).replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1\s*>/gi, m => m.replace(/[^\n]/g, ' ')) : withoutComments(raw);
  const isJsx = isHtml || /\.([jt]sx|vue|svelte)$/.test(file) || (file.endsWith('.js') && /<\/[A-Za-z]/.test(code));
  const hits = new Map(); // "line:text" → finding
  for (const { kind, re, jsxOnly, prose } of RULES) {
    if (jsxOnly && !isJsx) continue;
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(code))) {
      const captured = m.slice(1).find(g => g !== undefined) || '';
      const text = captured.replace(/\s+/g, ' ').trim();
      if (!text || !hasWords(text) || same.has(text) || (prose && !looksLikeProse(text))) continue;
      if (kind === 'jsx text' && looksLikeCode(text)) continue;
      const at = m.index + m[0].indexOf(captured) + captured.length - captured.trimStart().length;
      const line = code.slice(0, at).split('\n').length;
      if ((lines[line - 1] || '').includes('i18n-ignore')) continue;
      hits.set(`${line}:${text}`, hits.get(`${line}:${text}`) || { file, line, kind, text });
    }
  }
  found.push(...[...hits.values()].sort((a, b) => a.line - b.line));
}

for (const { file, line, kind, text } of found) {
  console.log(`${path.relative('.', file).replace(/\\/g, '/')}:${line}  ${kind}  "${text}"`);
}
console.log(`\n${found.length} candidate(s) in ${files.length} file(s)`);
console.log('Not read: text assembled from several strings, expressions spread over several lines, and files that are not code (JSON, CSS).');
process.exit(found.length ? 1 : 0);
