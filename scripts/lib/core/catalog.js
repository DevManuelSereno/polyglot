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
      if (e.code === 'MODULE_NOT_FOUND') throw new Error('YAML parsing requires js-yaml (run npm install js-yaml in the skill folder)');
      throw e;
    }
  }
  return null; // .po / .properties: not validated
}

/**
 * Builds one flat catalog per locale. Flat files keep their own roots; module
 * files (in a locale folder, or in a module folder) are nested under the
 * module's name (as `order-details.json` or `order-details/en.json` →
 * `OrderDetails` when the code uses that namespace). `moduleNamespaces` maps a
 * module whose name is not its namespace.
 */
function buildCatalogs(entries, codeRoots, errors, warnings, { fileIsNamespace = false, fileInScope = () => true, moduleNamespaces = {} } = {}) {
  const catalogs = {};
  const origin = {}; // locale → key → file
  const emptyObjects = {}; // locale → key holding {} → file
  const rootFiles = {}; // locale → top-level namespace → files that carry it
  for (const entry of entries) {
    let data;
    try { data = loadFile(entry.file); } catch (e) { errors.push(`${rel(entry.file)}: Parse error - ${e.message}`); continue; }
    if (data == null) continue;
    let prefix = '';
    if (entry.layout !== 'flat') {
      const base = entry.module;
      const pascal = toPascal(base);
      const rootsInFile = Object.keys(data);
      // A namespace declared in the conventions file (`module-namespaces: members=Users`) wins over the guess
      prefix = base in moduleNamespaces ? moduleNamespaces[base]
        : fileIsNamespace ? base
        : rootsInFile.length === 1 && codeRoots.has(rootsInFile[0]) ? ''
        : codeRoots.has(pascal) ? pascal : codeRoots.has(base) ? base : base === 'index' ? '' : base;
    }
    const empty = [];
    const flat = flattenKeys(data, prefix, empty);
    const holes = (emptyObjects[entry.locale] = emptyObjects[entry.locale] || {});
    for (const key of empty) holes[key] = entry.file;
    const catalog = (catalogs[entry.locale] = catalogs[entry.locale] || {});
    const from = (origin[entry.locale] = origin[entry.locale] || {});
    const roots = (rootFiles[entry.locale] = rootFiles[entry.locale] || {});
    for (const [key, value] of Object.entries(flat)) {
      if (key in catalog && from[key] !== entry.file) {
        const where = `"${key}" defined in ${rel(from[key])} and ${rel(entry.file)}`;
        // Different text: the last file wins and the other text is lost
        // With --changed (the hook) only a duplicate that touches a changed file is an error
        if (JSON.stringify(catalog[key]) !== JSON.stringify(value) && (fileInScope(entry.file) || fileInScope(from[key]))) errors.push(`${entry.locale}: ${where} with different text; only the last one is used`);
        else warnings.push(`${entry.locale}: ${where}`);
      }
      catalog[key] = value;
      from[key] = entry.file;
      if (!prefix && entry.layout !== 'flat') (roots[key.split('.')[0]] = roots[key.split('.')[0]] || new Set()).add(entry.file);
    }
  }
  // A loader that merges files with object spread replaces a repeated top-level namespace whole
  for (const [locale, roots] of Object.entries(rootFiles)) {
    for (const [root, files] of Object.entries(roots)) {
      if (files.size > 1) warnings.push(`${locale}: namespace "${root}" is in ${[...files].map(rel).join(' and ')}; a loader that merges files with object spread keeps only the last, so check how the project merges them`);
    }
  }
  return { catalogs, origin, emptyObjects };
}

module.exports = {
  buildCatalogs,
};
