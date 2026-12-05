/**
 * The shape of each locale's catalog: what kind of value sits at every path,
 * list items included. Knows nothing about any i18n library.
 */

const kindOf = value => value === null ? 'null'
  : Array.isArray(value) ? 'list'
  : typeof value === 'string' ? 'text'
  : typeof value;

/**
 * path → { kind, value, key, empty } of one locale. `flat` is its flattened
 * catalog and `emptyObjects` the keys holding `{}`, which flattening drops.
 * `key` is the catalog key the path comes from.
 */
function nodesOf(flat, emptyObjects = []) {
  const nodes = new Map();
  const add = (path, value, key) => {
    const node = { kind: kindOf(value), value, key };
    nodes.set(path, node);
    if (node.kind === 'list') value.forEach((item, i) => add(`${path}[${i}]`, item, key));
    else if (node.kind === 'object') {
      const entries = Object.entries(value);
      node.empty = entries.length === 0;
      for (const [name, child] of entries) add(`${path}.${name}`, child, key);
    }
  };
  for (const [key, value] of Object.entries(flat)) add(key, value, key);
  for (const key of emptyObjects) add(key, {}, key);
  for (const key of [...Object.keys(flat), ...emptyObjects]) {
    const parts = key.split('.');
    for (let i = 1; i < parts.length; i++) {
      const parent = parts.slice(0, i).join('.');
      if (!nodes.has(parent)) nodes.set(parent, { kind: 'object', key });
    }
  }
  return nodes;
}

const isUnder = (path, roots) => roots.some(r => path === r || path.startsWith(`${r}.`) || path.startsWith(`${r}[`));

/**
 * Paths whose kind, or list size, differs between locales. `byLocale` is
 * { locale: nodes }. Nothing below a broken type is reported again.
 */
function compareShapes(byLocale) {
  const paths = new Set(Object.values(byLocale).flatMap(nodes => [...nodes.keys()]));
  const types = [];
  const sizes = [];
  for (const path of [...paths].sort()) {
    if (isUnder(path, types.map(t => t.path))) continue;
    const found = Object.entries(byLocale).filter(([, n]) => n.has(path)).map(([locale, n]) => [locale, n.get(path)]);
    if (new Set(found.map(([, node]) => node.kind)).size > 1) types.push({ path, found });
    else if (found[0][1].kind === 'list' && new Set(found.map(([, node]) => node.value.length)).size > 1) sizes.push({ path, found });
  }
  return { types, sizes };
}

module.exports = { nodesOf, compareShapes, isUnder };
