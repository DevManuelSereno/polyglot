/** Loads the translation files into one flat catalog per locale. */

const path = require('path');
const { flattenKeys, readFileSafe } = require('./project');

const toPascal = name => name.replace(/(^|[-_.\s])(\w)/g, (_, __, c) => c.toUpperCase());
const rel = f => path.relative('.', f);

function loadFile(file) {
  const content = readFileSafe(file);
  if (file.endsWith('.json')) return JSON.parse(content);
  if (file.endsWith('.yaml') || file.endsWith('.yml')) {
    try { return require('js-yaml').load(content); } catch (e) {
      if (e.code === 'MODULE_NOT_FOUND') throw new Error('YAML parsing requires js-yaml (npm install js-yaml)');
      throw e;
    }
  }
  return null; // .po / .properties: not validated
}

/**
 * Builds one flat catalog per locale. Module-per-file and flat files keep their
 * own roots; files in a locale folder are nested under their name (as
 * `order-details.json` → `OrderDetails` when the code uses that namespace).
 */
function buildCatalogs(entries, codeRoots, errors, warnings, { fileIsNamespace = false } = {}) {
  const catalogs = {};
  const origin = {}; // locale → key → file
  const emptyObjects = {}; // locale → key holding {} → file
  for (const entry of entries) {
    let data;
    try { data = loadFile(entry.file); } catch (e) { errors.push(`${rel(entry.file)}: Parse error - ${e.message}`); continue; }
    if (data == null) continue;
    let prefix = '';
    if (entry.layout === 'locale-dir') {
      const base = entry.module;
      const pascal = toPascal(base);
      const rootsInFile = Object.keys(data);
      prefix = fileIsNamespace ? base
        : rootsInFile.length === 1 && codeRoots.has(rootsInFile[0]) ? ''
        : codeRoots.has(pascal) ? pascal : codeRoots.has(base) ? base : base === 'index' ? '' : base;
    }
    const empty = [];
    const flat = flattenKeys(data, prefix, empty);
    const holes = (emptyObjects[entry.locale] = emptyObjects[entry.locale] || {});
    for (const key of empty) holes[key] = entry.file;
    const catalog = (catalogs[entry.locale] = catalogs[entry.locale] || {});
    const from = (origin[entry.locale] = origin[entry.locale] || {});
    for (const [key, value] of Object.entries(flat)) {
      if (key in catalog && from[key] !== entry.file) warnings.push(`${entry.locale}: "${key}" defined in ${rel(from[key])} and ${rel(entry.file)}`);
      catalog[key] = value;
      from[key] = entry.file;
    }
  }
  return { catalogs, origin, emptyObjects };
}

module.exports = {
  buildCatalogs,
};
