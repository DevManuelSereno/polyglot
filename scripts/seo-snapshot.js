#!/usr/bin/env node

/**
 * seo-snapshot.js — What each page publishes, before and after a change
 *
 * Capture before touching the site, capture again after, then compare: status,
 * redirect, `Link` and `X-Robots-Tag` headers, `<html lang>`, title,
 * description, robots, canonical, hreflang, Open Graph and Twitter tags, and
 * JSON-LD types and languages. A tag lost on the way (an `og:image` left behind
 * when pages move under a locale folder) shows up without any build error.
 *
 * It reads the HTML the server sends, with regular expressions and without
 * running JavaScript. It visits only the URLs given, and it compares: it does
 * not judge whether the values are right (see references/seo.md).
 *
 * Usage:
 *   node seo-snapshot.js capture <url…> [--output before.json]
 *   node seo-snapshot.js compare before.json after.json [--map /old=/new]
 *
 * Options:
 *   --output <file>   Write the capture to a file instead of stdout
 *   --map </old=/new> The page at /old is now at /new (repeatable)
 *
 * Pages are paired by path and query, so the server address may differ. The
 * captured server's own address is left out of the values.
 *
 * Exit codes: 0 = captured, or nothing lost or changed; 1 = something lost or
 * changed; 3 = bad arguments, unreadable file or a URL that did not answer
 */

const fs = require('fs');

const fail = message => {
  console.error(message);
  process.exit(3);
};

// ============================================================================
// READING A PAGE
// ============================================================================

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = text => text.replace(/&(#x?[0-9a-f]+|\w+);/gi, (whole, name) => {
  if (name[0] !== '#') return ENTITIES[name.toLowerCase()] ?? whole;
  const code = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
  return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
});

function attributes(source) {
  const found = {};
  for (const m of source.matchAll(/([^\s"'=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
    found[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return found;
}

/** `@type` and `inLanguage` of every object in a JSON-LD block. */
function readJsonLd(node, add) {
  if (!node || typeof node !== 'object') return;
  for (const [key, value] of Object.entries(node)) {
    if (key === '@type') [value].flat().forEach(v => add('json-ld type', String(v)));
    else if (key === 'inLanguage') [value].flat().forEach(v => add('json-ld inLanguage', typeof v === 'string' ? v : JSON.stringify(v)));
    else readJsonLd(value, add);
  }
}

function readHtml(html, add) {
  // Comments and scripts go in one pass, so that neither can open inside the other
  const markup = html.replace(/<!--[\s\S]*?-->|<(script|style)\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/\1\s*>/gi, (whole, tag, attrs, body) => {
    if (tag && attributes(attrs).type?.toLowerCase() === 'application/ld+json') {
      try { readJsonLd(JSON.parse(body), add); } catch { add('json-ld invalid', 'a block is not valid JSON'); }
    }
    return ' ';
  });

  // Whole tags, quoted attributes included: an "<svg" inside a data: URL is not a tag
  let svg = 0; // an <svg> has titles of its own
  let titled = false;
  for (const m of markup.matchAll(/<(\/?)([a-z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/gi)) {
    const [whole, closing, source] = [m[0], m[1], m[3]];
    const tag = m[2].toLowerCase();
    if (tag === 'svg') {
      if (closing) svg = Math.max(0, svg - 1);
      else if (!whole.endsWith('/>')) svg++;
      continue;
    }
    if (closing) continue;
    if (tag === 'title' && !svg && !titled) {
      const rest = markup.slice(m.index + whole.length);
      add('title', decode(rest.split(/<\/title\s*>/i)[0]));
      titled = true;
    }
    if (!['html', 'meta', 'link'].includes(tag)) continue;
    const a = attributes(source);
    if (tag === 'html') {
      if (a.lang !== undefined) add('html lang', a.lang);
      if (a.dir !== undefined) add('html dir', a.dir);
    } else if (tag === 'meta') {
      const name = (a.property || a.name || '').toLowerCase();
      if (/^(og|twitter):/.test(name) || ['description', 'robots', 'googlebot'].includes(name)) add(name, a.content || '');
    } else {
      const rel = (a.rel || '').toLowerCase().split(/\s+/);
      if (rel.includes('canonical')) add('canonical', a.href || '');
      if (rel.includes('alternate') && a.hreflang) add(`hreflang ${a.hreflang}`, a.href || '');
    }
  }
}

async function capturePage(url) {
  const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(20000) });
  const fields = {};
  // Only where the host ends: https://site.com must not eat the start of https://site.com.br
  const server = new RegExp(`${url.origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(/?)(?=$|[/?#"'<>\\s,;]|(?<=/))`, 'g');
  const own = value => value.replace(server, '/').replace(/\s+/g, ' ').trim();
  const add = (name, value) => (fields[name] = fields[name] || []).push(own(value));

  add('status', String(response.status));
  if (response.headers.get('location')) add('redirect', response.headers.get('location'));
  if (response.headers.get('x-robots-tag')) add('header x-robots-tag', response.headers.get('x-robots-tag'));
  // Only the links search engines read: preload entries change with every build
  for (const entry of (response.headers.get('link') || '').split(/,\s*(?=<)/)) {
    if (/;\s*rel="?(alternate|canonical)\b/i.test(entry)) add('header link', entry);
  }
  const body = await response.text();
  if (/html/i.test(response.headers.get('content-type') || '')) readHtml(body, add);
  for (const values of Object.values(fields)) values.sort();
  return fields;
}

// ============================================================================
// COMMANDS
// ============================================================================

const keyOf = url => url.pathname + url.search;

async function capture(args) {
  let output = null;
  const urls = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--output') output = args[++i] || fail('--output needs a file name');
    else if (/^https?:\/\//i.test(args[i]) && URL.canParse(args[i])) urls.push(new URL(args[i]));
    else fail(`Not a URL: ${args[i]}`);
  }
  if (!urls.length) fail('Pass at least one URL (see --help)');
  const repeated = urls.map(keyOf).find((key, i, all) => all.indexOf(key) !== i);
  if (repeated) fail(`Two URLs share the path ${repeated}: capture them in separate files`);

  const pages = {};
  for (const url of urls) {
    // No process.exit() once a request was made: on Windows it can abort with another exit code
    try { pages[keyOf(url)] = await capturePage(url); } catch (e) { return stop(`${url.href}: ${e.cause?.message || e.message}`); }
    const status = pages[keyOf(url)].status[0];
    if (Number(status) >= 400) console.error(`Warning: ${keyOf(url)} answered ${status}`);
  }
  const text = `${JSON.stringify({ pages }, null, 2)}\n`;
  if (!output) return process.stdout.write(text);
  try { fs.writeFileSync(output, text); } catch (e) { return stop(e.message); }
  console.log(`${urls.length} page(s) saved to ${output}`);
}

function stop(message) {
  console.error(message);
  process.exitCode = 3;
}

function load(file) {
  try {
    const { pages } = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (pages && typeof pages === 'object') return pages;
  } catch (e) {
    fail(`${file}: ${e.message}`);
  }
  return fail(`${file}: not a capture of this script`);
}

function compare(args) {
  const files = [];
  const moved = new Map();
  for (let i = 0; i < args.length; i++) {
    if (args[i] !== '--map') { files.push(args[i]); continue; }
    const [from, ...to] = String(args[++i] || '').split('=');
    if (!from || !to.length) fail('--map needs /old=/new');
    moved.set(from, to.join('='));
  }
  if (files.length !== 2) fail('Pass the two captures: compare before.json after.json');
  const [before, after] = files.map(load);
  const unknown = [...moved.keys()].filter(path => !(path in before));
  if (unknown.length) {
    fail(`--map: ${unknown.join(', ')} is not in ${files[0]}. Git Bash rewrites arguments that start with "/": prefix the command with MSYS_NO_PATHCONV=1`);
  }

  const lines = [];
  let broken = 0;
  const paired = new Set();
  for (const [path, fields] of Object.entries(before)) {
    const now = moved.get(path) || path;
    const heading = now === path ? path : `${path} → ${now}`;
    const next = after[now];
    if (!next) {
      lines.push(heading, '  lost     page (not in the second capture)');
      broken++;
      continue;
    }
    paired.add(now);
    const found = [];
    for (const name of [...new Set([...Object.keys(fields), ...Object.keys(next)])]) {
      const [old, value] = [fields[name], next[name]].map(v => v?.join(' | '));
      if (old === value) continue;
      if (value === undefined && name === 'json-ld invalid') {
        found.push(`  fixed    ${name}`);
        continue;
      }
      if (value === undefined) found.push(`  lost     ${name}  ${old}`);
      else if (old === undefined) found.push(`  added    ${name}  ${value}`);
      else found.push(`  changed  ${name}  ${old} → ${value}`);
      // A new JSON-LD error is an addition that breaks something
      if (old !== undefined || name === 'json-ld invalid') broken++;
    }
    if (found.length) lines.push(heading, ...found);
  }
  for (const path of Object.keys(after)) {
    if (!paired.has(path)) lines.push(path, '  added    page');
  }

  console.log(lines.length ? lines.join('\n') : 'No differences');
  console.log(`\n${Object.keys(before).length} page(s) compared, ${broken} lost or changed`);
  process.exitCode = broken ? 1 : 0;
}

const [command, ...rest] = process.argv.slice(2);
if (command === '--help') console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0]);
else if (command === 'capture') capture(rest);
else if (command === 'compare') compare(rest);
else fail('Pass capture or compare (see --help)');
