#!/usr/bin/env node

/**
 * Validates i18n keys in translation files and in code.
 *
 * Translation files (any of the three layouts, see lib/i18n-project.js):
 * - Parse errors; empty values (error when another locale has the text)
 * - A value whose type differs between locales, null list items, `{}` as a value
 * - Lists of different sizes, and `{}` inside an ICU message
 * - Missing keys across locales (each locale's catalog vs the union)
 * - Interpolation that differs between locales (ICU, or i18next `{{var}}`, `$t()`, tags)
 * - Tags and links that differ between locales (warning)
 * - i18next plural forms, by the categories of each language
 *
 * Code (tests and mocks are skipped: they often mock the i18n library):
 * - Follows each translator variable (`const tForm = useTranslations("Page.Form")`)
 * - Template keys (`t(`status.${s}`)`) cover every key under their prefix
 * - Translators passed to other files (`getColumns({ tColumns })`,
 *   `createSchema(tForm)`) keep their namespace there; unresolved ones match
 *   catalog keys by suffix
 * - `t(variable)` / `t(MAP[id])`: keys of that namespace are "dynamic", not orphans
 * - Keys used in code but missing from the catalog → error
 * - Keys in the catalog not found in code → warning (orphan)
 *
 * Usage:
 *   node validate-keys.js [locales-dir] [source-dir] [options]
 *
 * Options:
 *   --namespace <NS>    Report only keys under this namespace (repeatable)
 *   --param <var=NS>    Namespace of a translator parameter the script cannot resolve
 *   --changed           Only report problems in files changed in git (code and translations)
 *   --hook              Stop-hook mode: --changed, errors only, exit 2 on errors
 *   --quiet             Do not list orphans and dynamic namespaces, only count them
 *   --save-baseline     Record today's errors and warnings in .claude/polyglot-baseline.json
 *   --no-baseline       Report everything, including what the baseline records
 *
 * With a baseline file, only problems it does not record are reported (hook included).
 *
 * Exit codes:
 * 0 = all valid (or nothing local to validate)
 * 1 = errors found
 * 2 = warnings only (in --hook mode: errors found)
 * 3 = no translation files found
 */

const fs = require('fs');
const path = require('path');
const {
  TRANSLATION_DIRS,
  findSourceFiles,
  findTranslationFiles,
  readFileSafe,
  readConventionsFile,
} = require('./lib/core/project');
const { buildCatalogs } = require('./lib/core/catalog');
const { nodesOf, compareShapes, isUnder } = require('./lib/core/shape');
const { changedFiles } = require('./lib/core/git');
const { BASELINE_PATH, readState, writeState } = require('./lib/core/state');
const { projectFormat, usesReactI18next, libraryFound } = require('./lib/formats');
const { findTranslatorVars } = require('./lib/adapters/translators');
const { collectUsage } = require('./lib/adapters/usage');
const reactI18next = require('./lib/adapters/react-i18next');

// ============================================================================
// ARGUMENTS
// ============================================================================

const options = { localesDir: null, sourceDir: null, namespaces: [], params: {}, changed: false, hook: false, quiet: false, saveBaseline: false, baseline: true };
const argv = process.argv.slice(2);
const positional = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--namespace' && argv[i + 1]) options.namespaces.push(argv[++i]);
  else if (a === '--param' && argv[i + 1]) { const [k, v] = argv[++i].split('='); options.params[k] = v; }
  else if (a === '--changed') options.changed = true;
  else if (a === '--hook') { options.hook = true; options.changed = true; options.quiet = true; }
  else if (a === '--quiet') options.quiet = true;
  else if (a === '--save-baseline') options.saveBaseline = true;
  else if (a === '--no-baseline') options.baseline = false;
  else if (a === '--help') { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0]); process.exit(0); }
  else positional.push(a);
}
options.localesDir = positional[0] || null;
options.sourceDir = positional[1] || ['src', 'app'].find(d => fs.existsSync(d)) || '.';

if (options.saveBaseline && (options.changed || options.namespaces.length || options.quiet)) {
  console.error('--save-baseline records the whole project: drop --changed, --hook, --namespace and --quiet');
  process.exit(3);
}

const out = options.hook ? console.error : console.log;

// ============================================================================
// HELPERS
// ============================================================================

const isTestFile = f => /\.(test|spec|stories)\.[jt]sx?$|[/\\](__tests__|__mocks__|mocks?)[/\\]/.test(f);
const rel = f => path.relative('.', f);
// The same problem on any machine and after a language is added: no path separators, no list of
// files that use a key, no names of the other locales
const distinct = list => [...new Set(list.split(', ').map(part => part.replace(/^\S+ /, '')))].sort().join(' | ');
const fingerprint = message => message
  .replace(/\\/g, '/')
  .replace(/ used in .* but missing/, ' used but missing')
  .replace(/ \(module "[^"]+" may hold [^)]*\)$/, '')
  .replace(/ \(present in [^)]+\)$/, '')
  .replace(/ — \S+ has text$/, '')
  .replace(/((?:type|list size|arguments|tags or links) differs?) — (.*)$/, (_, what, list) =>
    `${what} — ${distinct(list.replace(/\{[^}]*\}/g, set => set.replace(/, /g, '+')))}`);

// ============================================================================
// VALIDATION
// ============================================================================

function validate() {
  const conventions = readConventionsFile();
  const fields = conventions ? conventions.fields : {};
  const dirs = options.localesDir ? [options.localesDir] : TRANSLATION_DIRS;

  if (options.localesDir && !fs.existsSync(options.localesDir)) {
    out(`Directory not found: ${options.localesDir}`);
    process.exit(3);
  }
  const entries = findTranslationFiles(dirs).filter(e => !/\.(po|properties)$/.test(e.file));
  if (entries.length === 0) {
    if (fields.storage === 'remote') {
      out('Remote storage and no local translation files: nothing local to validate');
      process.exit(0);
    }
    out(`No translation files found in ${dirs.filter(d => fs.existsSync(d)).join(', ') || 'the usual folders'}`);
    process.exit(options.hook ? 0 : 3);
  }

  let errors = [];
  let warnings = [];
  const info = [];
  let known = new Set();
  if (options.baseline && !options.saveBaseline) {
    try { known = new Set(readState(BASELINE_PATH, { problems: [] }).problems); } catch (e) { errors.push(e.message); }
  }
  const seen = new Set();
  const isNew = message => {
    const id = fingerprint(message);
    if (!known.has(id)) return true;
    seen.add(id);
    return false;
  };

  const sourceFiles = findSourceFiles(options.sourceDir).filter(f => !isTestFile(f) && !/\.d\.ts$/.test(f));
  const contents = {};
  for (const f of sourceFiles) contents[path.normalize(f)] = readFileSafe(f) || '';
  const files = Object.keys(contents);
  const codeRoots = new Set();
  for (const f of files) for (const ns of Object.values(findTranslatorVars(contents[f]))) if (ns) codeRoots.add(ns.split('.')[0]);

  const format = projectFormat();
  const isI18next = usesReactI18next();
  if (!libraryFound()) warnings.push('No i18n library found in package.json: ICU (next-intl) is assumed. Run it from the folder that has package.json; with i18next the plural and variable checks would be wrong');
  const changed = options.changed ? changedFiles() : null;
  const fileChanged = f => !changed || changed.has(rel(f));
  // `module-namespaces: members=Users, team=Teams` in the conventions file
  const moduleNamespaces = Object.fromEntries(String(fields['module-namespaces'] || '').split(',')
    .map(pair => pair.split('=').map(s => s.trim())).filter(([from, to]) => from && to));
  const { catalogs, origin, emptyObjects } = buildCatalogs(entries, codeRoots, errors, warnings, { fileIsNamespace: isI18next, fileInScope: fileChanged, moduleNamespaces });
  const locales = Object.keys(catalogs).sort();
  const inScope = key => !options.namespaces.length || options.namespaces.some(ns => key === ns || key.startsWith(`${ns}.`));

  // Modules (a file per module in a locale folder, or a folder per module): every language has every module
  const moduleOf = new Map(entries.filter(e => e.module).map(e => [e.file, e.module]));
  const modules = {}; // module → locale → files
  for (const e of entries) if (e.module) ((modules[e.module] = modules[e.module] || {})[e.locale] = modules[e.module][e.locale] || []).push(e.file);
  const lacks = new Set(); // "module\0locale", reported here rather than as one missing key per key
  for (const [name, byLocale] of Object.entries(modules)) {
    const lacking = locales.filter(l => !byLocale[l]);
    if (!lacking.length) continue;
    for (const l of lacking) lacks.add(`${name}\0${l}`);
    if (Object.values(byLocale).flat().some(fileChanged)) errors.push(`module "${name}" has no file for ${lacking.join(', ')} (it has ${Object.keys(byLocale).sort().join(', ')})`);
  }

  // Translation files: types, empty values, message syntax, missing keys, interpolation
  const allKeys = new Set(locales.flatMap(l => Object.keys(catalogs[l])));
  const groups = new Map(); // plural base → { call, type, keys } (only formats with suffix plurals)
  for (const key of allKeys) {
    const p = format.plural(key);
    if (!p) continue;
    if (!groups.has(p.base)) groups.set(p.base, { call: p.call, type: p.type, keys: [] });
    groups.get(p.base).keys.push(key);
  }
  // Keys are plural forms only when their group has an "_other"
  for (const [base, group] of groups) if (!group.keys.some(k => format.plural(k).category === 'other')) groups.delete(base);
  const groupOf = key => { const p = format.plural(key); return p && groups.has(p.base) ? groups.get(p.base) : null; };
  const compare = (key, names, sets, differs = format.differs) => {
    const signatures = sets.map(s => [...s].sort().join(','));
    if (new Set(signatures).size > 1) {
      warnings.push(`"${key}": ${differs} — ${names.map((l, i) => `${l} {${signatures[i]}}`).join(', ')}`);
    }
  };
  const nodes = {};
  for (const locale of locales) nodes[locale] = nodesOf(catalogs[locale], Object.keys(emptyObjects[locale]));
  const fileOf = (locale, node) => origin[locale][node.key] || emptyObjects[locale][node.key];
  const pathInScope = (path, node) => inScope(path) || inScope(node.key);
  const touched = (path, found) => found.some(([, node]) => pathInScope(path, node)) && found.some(([l, node]) => fileChanged(fileOf(l, node)));

  const shapes = compareShapes(nodes);
  const broken = shapes.types.map(t => t.path);
  for (const { path, found } of shapes.types) {
    if (touched(path, found)) errors.push(`"${path}": type differs — ${found.map(([l, n]) => `${l} ${n.kind}`).join(', ')}`);
  }
  for (const { path, found } of shapes.sizes) {
    if (touched(path, found)) errors.push(`"${path}": list size differs — ${found.map(([l, n]) => `${l} ${n.value.length}`).join(', ')}`);
  }

  for (const locale of locales) {
    const catalog = catalogs[locale];
    for (const [path, node] of nodes[locale]) {
      if (!pathInScope(path, node)) continue;
      const own = fileChanged(fileOf(locale, node));
      const empty = node.kind === 'text' && node.value.trim() === '';
      const other = empty && locales.find(l => nodes[l].get(path)?.value?.trim?.());
      // An empty text also counts when the change was to the language that has it
      if (!own && !(other && fileChanged(fileOf(other, nodes[other].get(path))))) continue;
      const where = rel(fileOf(locale, node));
      if (node.kind === 'text') {
        for (const problem of format.checkSyntax(node.value)) errors.push(`${locale}: "${path}": ${problem} (${where})`);
      }
      if (isUnder(path, broken)) continue;
      if (empty) {
        const message = `${locale}: Empty value for "${path}" (${where})`;
        if (other) errors.push(`${message} — ${other} has text`);
        else warnings.push(message);
      }
      if (node.kind === 'null') {
        if (path.includes('[')) errors.push(`${locale}: Null item "${path}" (${where})`);
        else warnings.push(`${locale}: Null value for "${path}"`);
      }
      // {} in one locale only shows up as missing keys; {} everywhere would show nowhere
      if (node.empty && locales.every(l => nodes[l].get(path)?.empty !== false)) warnings.push(`${locale}: "${path}": empty object (${where})`);
    }
    for (const key of allKeys) {
      if (key in catalog || !inScope(key) || groupOf(key) || isUnder(key, broken)) continue;
      const owner = locales.find(l => key in catalogs[l]);
      const where = origin[owner][key];
      if (lacks.has(`${moduleOf.get(where)}\0${locale}`)) continue;
      const sibling = path.join(path.dirname(where), path.basename(where).replace(owner, locale));
      if (changed && !changed.has(rel(where)) && !changed.has(rel(sibling))) continue;
      errors.push(`${locale}: Missing key "${key}" (present in ${owner})`);
    }
  }
  for (const key of allKeys) {
    if (!inScope(key) || groupOf(key)) continue;
    const present = locales.filter(l => typeof catalogs[l][key] === 'string');
    if (present.length < 2) continue;
    if (changed && !present.some(l => changed.has(rel(origin[l][key])))) continue;
    compare(key, present, present.map(l => format.args(catalogs[l][key])));
    compare(key, present, present.map(l => format.markup(catalogs[l][key])), 'tags or links differ');
  }
  // List items are not catalog keys: their arguments and tags are compared by path
  for (const path of new Set(locales.flatMap(l => [...nodes[l].keys()].filter(p => p.includes('['))))) {
    if (isUnder(path, broken)) continue;
    const present = locales.filter(l => nodes[l].get(path)?.kind === 'text');
    if (present.length < 2 || !touched(path, present.map(l => [l, nodes[l].get(path)]))) continue;
    const text = l => nodes[l].get(path).value;
    compare(path, present, present.map(l => format.args(text(l))));
    compare(path, present, present.map(l => format.markup(text(l))), 'tags or links differ');
  }
  for (const [base, group] of groups) {
    if (!inScope(base)) continue;
    const files = locales.flatMap(l => group.keys.filter(k => k in catalogs[l]).map(k => origin[l][k]));
    if (changed && !files.some(f => changed.has(rel(f)))) continue;
    const present = [];
    for (const locale of locales) {
      const have = group.keys.filter(k => k in catalogs[locale]);
      if (!have.length) { errors.push(`${locale}: Missing key "${base}" (plural)`); continue; }
      present.push([locale, have]);
      const forms = new Set(have.map(k => format.plural(k).category));
      const lacking = format.categories(locale, group.type).filter(c => !forms.has(c) && !format.optional(locale, c));
      if (lacking.includes('other')) errors.push(`${locale}: Missing key "${base}_other"`);
      else if (lacking.length) warnings.push(`${locale}: "${base}" has no plural form for ${lacking.join(', ')}`);
    }
    // One form may leave `{{count}}` out, so the whole group is compared
    const union = read => present.map(([l, have]) => new Set(have.flatMap(k => [...read(String(catalogs[l][k]))])));
    compare(base, present.map(p => p[0]), union(format.args));
    compare(base, present.map(p => p[0]), union(format.markup), 'tags or links differ');
  }

  // Code usage
  const { used, prefixes, dynamicNamespaces, unresolved } = isI18next
    ? reactI18next.usage(files, contents, options.params, allKeys)
    : collectUsage(files, contents, options.params);
  const isDefined = key => allKeys.has(key) || [...allKeys].some(k => k.startsWith(`${key}.`)) || [...groups.values()].some(g => g.call === key);
  const changedCode = files => !changed || [...files].some(f => changed.has(f));

  const missing = [...used].filter(([key, where]) => inScope(key) && !isDefined(key) && changedCode(where));
  // A module whose folder is not its namespace: the keys code asks for under one root are all in an unused module
  const usedRoots = new Set([...used.keys()].map(key => key.split('.')[0]));
  const moduleLeaves = {}; // module → { root, leaves } from the keys it holds
  for (const locale of locales) {
    for (const [key, file] of Object.entries(origin[locale])) {
      const name = moduleOf.get(file);
      if (!name) continue;
      const [root, ...rest] = key.split('.');
      const held = (moduleLeaves[name] = moduleLeaves[name] || { root, leaves: new Set() });
      held.leaves.add(rest.join('.'));
    }
  }
  const missingUnder = {};
  for (const [key] of missing) {
    const [root, ...rest] = key.split('.');
    (missingUnder[root] = missingUnder[root] || []).push(rest.join('.'));
  }
  const hintFor = key => {
    const root = key.split('.')[0];
    const found = Object.entries(moduleLeaves).find(([, held]) => held.root !== root && !usedRoots.has(held.root)
      && missingUnder[root].every(rest => held.leaves.has(rest)));
    return found ? ` (module "${found[0]}" may hold ${root}.*: map it with module-namespaces: ${found[0]}=${root})` : '';
  };
  for (const [key, where] of missing) {
    errors.push(`Code: "${key}" used in ${[...where].join(', ')} but missing from the catalog${hintFor(key)}`);
  }
  for (const [key, where] of unresolved) {
    if (!changedCode(where)) continue;
    const suffix = key.endsWith('*') ? `.${key.slice(0, -1)}` : `.${key}`;
    const match = [...allKeys].some(k => (key.endsWith('*') ? k.includes(suffix) : k.endsWith(suffix) || k.includes(`${suffix}.`)));
    if (!match) warnings.push(`Code: "${key}" used through a translator with unknown namespace (${[...where].join(', ')}) and no catalog key ends with it — pass --param <var>=<Namespace>`);
  }

  if (!options.hook) {
    // A key reached through a translator of unknown namespace counts by suffix
    const matchesUnresolved = key => [...unresolved.keys()].some(k => (k.endsWith('*')
      ? key.includes(`.${k.slice(0, -1)}`)
      : key.endsWith(`.${k}`) || key.includes(`.${k}.`)));
    const isUsed = key =>
      used.has(key) ||
      used.has(groupOf(key)?.call) ||
      [...used.keys()].some(u => key.startsWith(`${u}.`)) ||
      [...prefixes.keys()].some(p => key.startsWith(p)) ||
      matchesUnresolved(key);
    const dynamicOwner = key => [...dynamicNamespaces.keys()].find(ns => key.startsWith(`${ns}.`));
    const orphans = [];
    const dynamic = {};
    for (const key of [...allKeys].sort()) {
      if (!inScope(key) || isUsed(key)) continue;
      const owner = dynamicOwner(key);
      if (owner) (dynamic[owner] = dynamic[owner] || []).push(key);
      else orphans.push(key);
    }
    // A module of two or more keys, none of them used, is one line, not one per key
    const moduleKeys = {}; // module → its keys, in any language
    for (const locale of locales) {
      for (const [key, file] of Object.entries(origin[locale])) {
        const name = moduleOf.get(file);
        if (name) (moduleKeys[name] = moduleKeys[name] || new Set()).add(key);
      }
    }
    const orphanSet = new Set(orphans);
    for (const [name, found] of Object.entries(moduleKeys)) {
      const keys = [...found];
      if (keys.length < 2 || !keys.every(k => orphanSet.has(k))) continue;
      for (const k of keys) orphanSet.delete(k);
      warnings.push(`module "${name}": none of its ${keys.length} keys is used in code`);
    }
    const messages = orphans.filter(k => orphanSet.has(k)).map(k => `Orphan: "${k}" not found in code`).filter(isNew);
    if (messages.length) {
      if (options.quiet) warnings.push(`${messages.length} key(s) in the catalog not found in code (run without --quiet to list)`);
      else warnings.push(...messages);
    }
    for (const [ns, keys] of Object.entries(dynamic)) {
      const where = [...dynamicNamespaces.get(ns)].join(', ');
      info.push(`${ns}: ${keys.length} key(s) not used literally, but ${where} calls the translator with a variable${options.quiet ? '' : ` — ${keys.map(k => k.slice(ns.length + 1)).join(', ')}`}`);
    }
    for (const [prefix, where] of prefixes) {
      if (inScope(prefix) && ![...allKeys].some(k => k.startsWith(prefix))) warnings.push(`Code: template key "${prefix}\${…}" in ${[...where].join(', ')} matches no catalog key`);
    }
  }

  if (options.saveBaseline) {
    const problems = [...new Set([...errors, ...warnings].map(fingerprint))].sort();
    writeState(BASELINE_PATH, { problems });
    out(`Baseline saved to ${BASELINE_PATH}: ${problems.length} problem(s). Only new ones are reported from now on.`);
    process.exit(0);
  }
  errors = errors.filter(isNew);
  warnings = warnings.filter(m => / not found in code(?: \(|$)/.test(m) || isNew(m));

  // Report
  const layouts = [...new Set(entries.map(e => `${e.layout}:${rel(e.dir)}`))];
  out(`\nValidation: ${layouts.join(', ')}`);
  out(`Locales: ${locales.join(', ')} | Files: ${entries.length} | Keys: ${allKeys.size} | Source files: ${files.length} (tests skipped)${options.namespaces.length ? ` | Namespace: ${options.namespaces.join(', ')}` : ''}${changed ? ` | Changed files only (${changed.size})` : ''}\n`);

  if (seen.size) {
    const gone = options.changed || options.namespaces.length || options.hook ? 0 : known.size - seen.size;
    out(`Baseline: ${seen.size} known problem(s) not shown${gone ? `; ${gone} no longer occur (--save-baseline to update)` : ''}\n`);
  }
  if (errors.length > 0) { out('❌ ERRORS:'); errors.forEach(e => out(`  ${e}`)); }
  if (!options.hook && warnings.length > 0) { out('\n⚠️  WARNINGS:'); warnings.forEach(w => out(`  ${w}`)); }
  if (!options.hook && info.length > 0) { out('\nℹ️  DYNAMIC (check by hand, not counted as orphans):'); info.forEach(i => out(`  ${i}`)); }

  if (errors.length === 0 && (options.hook || warnings.length === 0)) {
    out('✅ All translation files are valid');
    process.exit(0);
  }
  if (options.hook) process.exit(2);
  process.exit(errors.length > 0 ? 1 : 2);
}

validate();
