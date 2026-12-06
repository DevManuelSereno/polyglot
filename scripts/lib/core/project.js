/**
 * Project files: translation layouts, locale codes, key flattening and the
 * conventions file. Knows nothing about any i18n library.
 */

const fs = require('fs');
const path = require('path');

const IGNORE_DIRS = ['node_modules', '.git', 'dist', 'build', '.next', 'coverage', '.claude', '.turbo', 'out'];
const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.vue', '.svelte'];
const TRANSLATION_DIRS = [
  'locales', 'messages', 'i18n', 'lang', 'translations', 'public/locales',
  'src/locales', 'src/messages', 'src/i18n/locales', 'src/i18n/messages', 'src/lang',
];
const TRANSLATION_EXTENSIONS = ['.json', '.yaml', '.yml', '.po', '.properties'];
const CONVENTIONS_PATH = path.join('.claude', 'polyglot-conventions.md');

// en, pt-BR, pt-br, pt_BR, zh-Hant, zh-Hant-TW, es-419. Three-letter codes only
// with a region, so folder names like "api" or "app" are not taken as locales.
const LOCALE_RE = /^(?:[a-z]{2}|[a-z]{3}(?=[-_]))(?:[-_](?:[a-z]{4}))?(?:[-_](?:[a-z]{2}|\d{3}))?$/i;

function isLocaleCode(name) {
  return LOCALE_RE.test(name);
}

function readFileSafe(filePath) {
  try { return fs.readFileSync(filePath, 'utf8'); } catch { return null; }
}

function walkFiles(dir, { extensions, maxDepth = Infinity, ignoreDirs = IGNORE_DIRS } = {}) {
  const results = [];
  function walk(current, depth) {
    let items;
    try { items = fs.readdirSync(current, { withFileTypes: true }); } catch { return; }
    for (const item of items) {
      const fullPath = path.join(current, item.name);
      if (item.isDirectory()) {
        if (depth < maxDepth && !ignoreDirs.includes(item.name)) walk(fullPath, depth + 1);
      } else if (item.isFile() && (!extensions || extensions.includes(path.extname(item.name)))) {
        results.push(fullPath);
      }
    }
  }
  walk(dir, 0);
  return results;
}

function findSourceFiles(root = '.') {
  return walkFiles(root, { extensions: SOURCE_EXTENSIONS });
}

/**
 * Translation files with their locale and layout.
 * Returns [{ file, dir, locale, layout, module }] — `module` is the file name
 * (locale-dir) or the folder (module-dir); null for flat files.
 */
function findTranslationFiles(dirs = TRANSLATION_DIRS) {
  const results = [];
  const seen = new Set();
  for (const dir of dirs) {
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) continue;
    for (const file of walkFiles(dir, { extensions: TRANSLATION_EXTENSIONS, maxDepth: 4 })) {
      const resolved = path.resolve(file);
      if (seen.has(resolved)) continue;
      const base = path.basename(file, path.extname(file));
      const parent = path.basename(path.dirname(file));
      let entry = null;
      if (isLocaleCode(base)) {
        if (path.dirname(file) === path.normalize(dir)) entry = { locale: base, layout: 'flat', module: null };
        // <module>/<locale>.json; a folder above the module (the project) is ignored
        else if (!isLocaleCode(parent)) entry = { locale: base, layout: 'module-dir', module: parent };
      } else if (isLocaleCode(parent)) {
        entry = { locale: parent, layout: 'locale-dir', module: base };
      }
      if (entry) {
        seen.add(resolved);
        results.push({ file, dir, ...entry });
      }
    }
  }
  return results;
}

function summarizeTranslationFiles(entries) {
  const locales = [...new Set(entries.map(e => e.locale))].sort();
  const layouts = {};
  for (const e of entries) {
    const root = e.dir;
    const key = `${e.layout}:${root}`;
    if (!layouts[key]) layouts[key] = { layout: e.layout, root, files: 0, modules: new Set() };
    layouts[key].files++;
    if (e.module) layouts[key].modules.add(e.module);
  }
  return {
    locales,
    layouts: Object.values(layouts).map(l => ({ layout: l.layout, root: l.root, files: l.files, modules: l.modules.size })),
  };
}

/** `emptyObjects`, when given, collects the keys holding `{}`, which have no leaf. */
function flattenKeys(obj, prefix = '', emptyObjects = null) {
  const keys = {};
  for (const [key, value] of Object.entries(obj || {})) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      if (emptyObjects && !Object.keys(value).length) emptyObjects.push(fullKey);
      Object.assign(keys, flattenKeys(value, fullKey, emptyObjects));
    } else {
      keys[fullKey] = value;
    }
  }
  return keys;
}

/**
 * Reads the YAML frontmatter of `.claude/polyglot-conventions.md` (flat
 * `key: value` lines only). Returns null when the file does not exist.
 */
function readConventionsFile(root = '.') {
  const filePath = path.join(root, CONVENTIONS_PATH);
  const content = readFileSafe(filePath);
  if (content === null) return null;
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const fields = {};
  if (match) {
    for (const line of match[1].split(/\r?\n/)) {
      const kv = line.match(/^([\w-]+):\s*(.*)$/);
      if (kv) fields[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, '');
    }
  }
  return { path: filePath, fields };
}

module.exports = {
  IGNORE_DIRS,
  SOURCE_EXTENSIONS,
  TRANSLATION_DIRS,
  TRANSLATION_EXTENSIONS,
  CONVENTIONS_PATH,
  isLocaleCode,
  readFileSafe,
  walkFiles,
  findSourceFiles,
  findTranslationFiles,
  summarizeTranslationFiles,
  flattenKeys,
  readConventionsFile,
};
