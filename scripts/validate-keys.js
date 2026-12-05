#!/usr/bin/env node

/**
 * Validates i18n keys in translation files and in code.
 *
 * Translation files (any of the three layouts, see lib/i18n-project.js):
 * - Parse errors and empty values
 * - Missing keys across locales (each locale's catalog vs the union)
 * - Interpolation that differs between locales (ICU, or i18next `{{var}}`, `$t()`, tags)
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
const { changedFiles } = require('./lib/core/git');
const { projectFormat, usesReactI18next } = require('./lib/formats');
const { findTranslatorVars } = require('./lib/adapters/translators');
const { collectUsage } = require('./lib/adapters/usage');
const reactI18next = require('./lib/adapters/react-i18next');

// ============================================================================
// ARGUMENTS
// ============================================================================

const options = { localesDir: null, sourceDir: null, namespaces: [], params: {}, changed: false, hook: false, quiet: false };
const argv = process.argv.slice(2);
const positional = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--namespace' && argv[i + 1]) options.namespaces.push(argv[++i]);
  else if (a === '--param' && argv[i + 1]) { const [k, v] = argv[++i].split('='); options.params[k] = v; }
  else if (a === '--changed') options.changed = true;
  else if (a === '--hook') { options.hook = true; options.changed = true; options.quiet = true; }
  else if (a === '--quiet') options.quiet = true;
  else if (a === '--help') { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0]); process.exit(0); }
  else positional.push(a);
}
options.localesDir = positional[0] || null;
options.sourceDir = positional[1] || ['src', 'app'].find(d => fs.existsSync(d)) || '.';

const out = options.hook ? console.error : console.log;

// ============================================================================
// HELPERS
// ============================================================================

const isTestFile = f => /\.(test|spec|stories)\.[jt]sx?$|[/\\](__tests__|__mocks__|mocks?)[/\\]/.test(f);
const rel = f => path.relative('.', f);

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

  const errors = [];
  const warnings = [];
  const info = [];

  const sourceFiles = findSourceFiles(options.sourceDir).filter(f => !isTestFile(f) && !/\.d\.ts$/.test(f));
  const contents = {};
  for (const f of sourceFiles) contents[path.normalize(f)] = readFileSafe(f) || '';
  const files = Object.keys(contents);
  const codeRoots = new Set();
  for (const f of files) for (const ns of Object.values(findTranslatorVars(contents[f]))) if (ns) codeRoots.add(ns.split('.')[0]);

  const format = projectFormat();
  const isI18next = usesReactI18next();
  const { catalogs, origin } = buildCatalogs(entries, codeRoots, errors, warnings, { fileIsNamespace: isI18next });
  const locales = Object.keys(catalogs).sort();
  const changed = options.changed ? changedFiles() : null;
  const inScope = key => !options.namespaces.length || options.namespaces.some(ns => key === ns || key.startsWith(`${ns}.`));
  const fileChanged = f => !changed || changed.has(rel(f));

  // Translation files: empty values, missing keys, interpolation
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
  const compare = (key, names, sets) => {
    const signatures = sets.map(s => [...s].sort().join(','));
    if (new Set(signatures).size > 1) {
      warnings.push(`"${key}": ${format.differs} — ${names.map((l, i) => `${l} {${signatures[i]}}`).join(', ')}`);
    }
  };
  for (const locale of locales) {
    const catalog = catalogs[locale];
    for (const [key, value] of Object.entries(catalog)) {
      if (!inScope(key) || !fileChanged(origin[locale][key])) continue;
      if (typeof value === 'string' && value.trim() === '') warnings.push(`${locale}: Empty value for "${key}" (${rel(origin[locale][key])})`);
      if (value === null || value === undefined) warnings.push(`${locale}: Null value for "${key}"`);
    }
    for (const key of allKeys) {
      if (key in catalog || !inScope(key) || groupOf(key)) continue;
      const owner = locales.find(l => key in catalogs[l]);
      const where = origin[owner][key];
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
    compare(base, present.map(p => p[0]), present.map(([l, have]) => new Set(have.flatMap(k => [...format.args(String(catalogs[l][k]))]))));
  }

  // Code usage
  const { used, prefixes, dynamicNamespaces, unresolved } = isI18next
    ? reactI18next.usage(files, contents, options.params, allKeys)
    : collectUsage(files, contents, options.params);
  const isDefined = key => allKeys.has(key) || [...allKeys].some(k => k.startsWith(`${key}.`)) || [...groups.values()].some(g => g.call === key);
  const changedCode = files => !changed || [...files].some(f => changed.has(f));

  for (const [key, where] of used) {
    if (!inScope(key) || isDefined(key) || !changedCode(where)) continue;
    errors.push(`Code: "${key}" used in ${[...where].join(', ')} but missing from the catalog`);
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
    if (orphans.length) {
      if (options.quiet) warnings.push(`${orphans.length} key(s) in the catalog not found in code (run without --quiet to list)`);
      else orphans.forEach(k => warnings.push(`Orphan: "${k}" not found in code`));
    }
    for (const [ns, keys] of Object.entries(dynamic)) {
      const where = [...dynamicNamespaces.get(ns)].join(', ');
      info.push(`${ns}: ${keys.length} key(s) not used literally, but ${where} calls the translator with a variable${options.quiet ? '' : ` — ${keys.map(k => k.slice(ns.length + 1)).join(', ')}`}`);
    }
    for (const [prefix, where] of prefixes) {
      if (inScope(prefix) && ![...allKeys].some(k => k.startsWith(prefix))) warnings.push(`Code: template key "${prefix}\${…}" in ${[...where].join(', ')} matches no catalog key`);
    }
  }

  // Report
  const layouts = [...new Set(entries.map(e => `${e.layout}:${rel(e.dir)}`))];
  out(`\nValidation: ${layouts.join(', ')}`);
  out(`Locales: ${locales.join(', ')} | Files: ${entries.length} | Keys: ${allKeys.size} | Source files: ${files.length} (tests skipped)${options.namespaces.length ? ` | Namespace: ${options.namespaces.join(', ')}` : ''}${changed ? ` | Changed files only (${changed.size})` : ''}\n`);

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
