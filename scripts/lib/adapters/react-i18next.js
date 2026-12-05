/**
 * react-i18next and i18next: namespaces (`ns:key`, defaultNS, keyPrefix),
 * `<Trans i18nKey>` and `context`, on top of the shared usage collection.
 */

const path = require('path');
const { collectUsage } = require('./usage');
const { findTranslatorDecls } = require('./translators');

const rel = f => path.relative('.', f);

/** Keys used by the code, named as in the catalog (`allKeys`). */
function usage(files, contents, params, allKeys) {
  const roots = new Set([...allKeys].map(k => k.split('.')[0]));
  const declared = files.map(f => contents[f].match(/\bdefaultNS\s*[:=]\s*['"]([\w-]+)['"]/)).find(Boolean);
  const defaultNS = declared ? declared[1] : 'translation';

  // `ns` may carry a keyPrefix as "ns:prefix"
  const join = (ns, key) => {
    let [space, prefix] = ns.split(':');
    let name = prefix && key ? `${prefix}.${key}` : prefix || key;
    if (key.includes(':')) [space, name] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
    space = space || defaultNS;
    // A flat catalog has no level for the default namespace
    if (!roots.has(space) && space === defaultNS) return name;
    return name ? `${space}.${name}` : space;
  };

  const result = collectUsage(files, contents, params, join);
  const add = (map, key, file) => { if (!map.has(key)) map.set(key, new Set()); map.get(key).add(rel(file)); };

  for (const file of files) {
    const content = contents[file];
    const decls = findTranslatorDecls(content);
    for (const m of content.matchAll(/<Trans\b([^>]*?\bi18nKey=(?:\{\s*)?['"]([^'"]+)['"][^>]*)/g)) {
      const attr = m[1].match(/\bns=['"]([\w-]+)['"]/);
      const decl = [...decls].reverse().find(d => d.index < m.index);
      add(result.used, join(attr ? attr[1] : decl ? decl.ns : '', m[2]), file);
    }
  }

  // `t('friend', { context })` reads friend_<context>
  for (const file of files) {
    for (const m of contents[file].matchAll(/\(\s*['"]([\w.:-]+)['"]\s*,\s*\{[^{}]*\bcontext\b/g)) {
      const name = m[1].includes(':') ? m[1].replace(':', '.') : m[1];
      for (const key of [...result.used.keys()]) {
        if (key !== name && !key.endsWith(`.${name}`) && !name.endsWith(`.${key}`)) continue;
        add(result.prefixes, `${key}_`, file);
        if (!allKeys.has(key)) result.used.delete(key);
      }
    }
  }
  return result;
}

module.exports = { usage };
