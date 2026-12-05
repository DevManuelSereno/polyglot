/**
 * Which catalog keys the code uses: follows translator variables, including
 * the ones passed to other functions and files.
 */

const fs = require('fs');
const path = require('path');
const {
  findTranslatorDecls,
  findTranslatorVars,
  findTranslatorParamDecls,
  findPassedTranslators,
  functionOwners,
} = require('./translators');

const rel = f => path.relative('.', f);

/** Local import specifier → file path (relative, `@/`, extensionless, index). */
function resolveImport(fromFile, spec) {
  let base = null;
  if (spec.startsWith('.')) base = path.join(path.dirname(fromFile), spec);
  else if (spec.startsWith('@/')) base = path.join(fs.existsSync('src') ? 'src' : '.', spec.slice(2));
  else if (spec.startsWith('~/')) base = path.join(fs.existsSync('src') ? 'src' : '.', spec.slice(2));
  if (!base) return null;
  for (const c of [base, ...['.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx', '/index.js'].map(e => base + e)]) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return path.normalize(c);
  }
  return null;
}

function importsOf(file, content) {
  const map = {}; // imported name → file
  const re = /import\s+(?:type\s+)?(?:(\w+)\s*,?\s*)?(?:\{([^}]*)\})?\s*from\s*['"]([^'"]+)['"]/g;
  let m;
  while ((m = re.exec(content))) {
    const target = resolveImport(file, m[3]);
    if (!target) continue;
    if (m[1]) map[m[1]] = target;
    for (const part of (m[2] || '').split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop();
      if (name) map[name.replace(/^type\s+/, '')] = target;
    }
  }
  return map;
}

/** Translator parameters of the function `fnName` in `content`. */
function paramsOfFunction(content, fnName) {
  const owner = functionOwners(content);
  const own = findTranslatorParamDecls(content).filter(d => owner(d.index) === fnName);
  if (own.length) return [...new Set(own.map(d => d.name))];
  // Typed outside the signature (a props type): look from the definition on
  const def = new RegExp(`(?:function\\s+${fnName}\\b|(?:const|let)\\s+${fnName}\\s*(?::[^=]+)?=)`).exec(content);
  const scope = def ? content.slice(def.index, def.index + 1500) : content;
  return [...new Set(findTranslatorParamDecls(scope).map(d => d.name))];
}

/**
 * Translator namespaces received by other functions: when a file passes its
 * `tColumns` (namespace known) to a function — imported or defined in the same
 * file — that receives a translator, that parameter gets the namespace.
 */
function propagateTranslators(files, contents) {
  const received = {}; // file → { param: { function: Set(namespaces) } }
  const add = (file, param, fn, ns) => {
    const byParam = (received[file] = received[file] || {});
    const byFn = (byParam[param] = byParam[param] || {});
    (byFn[fn] = byFn[fn] || new Set()).add(ns);
  };
  for (const file of files) {
    const content = contents[file];
    const decls = findTranslatorDecls(content);
    const vars = findTranslatorVars(content);
    const passed = findPassedTranslators(content, vars);
    if (!passed.length) continue;
    const imports = importsOf(file, content);
    for (const name of passed) {
      // The translator itself, not a call to it (`deleteLabel: tCommon("delete")` passes a string)
      const self = `\\b${name}\\b(?!\\s*\\()`;
      const forms = [
        { re: new RegExp(`\\b(\\w+)\\(\\s*(?:[^(){}]*?,\\s*)?${self}\\s*[,)]`, 'g'), positional: true }, // fn(a, tVar)
        { re: new RegExp(`\\b(\\w+)\\(\\s*\\{[^{}]*?(?:\\b(\\w+)\\s*:\\s*)?${self}\\s*[,}]`, 'g') }, // fn({ tVar }) / fn({ x: tVar })
        { re: new RegExp(`<(\\w+)[^>]*?\\b(\\w+)=\\{\\s*${self}\\s*\\}`, 'g') }, // <Comp x={tVar} />
      ];
      for (const form of forms) {
        let m;
        while ((m = form.re.exec(content))) {
          const callee = m[1];
          const local = new RegExp(`(?:function\\s+${callee}\\b|(?:const|let)\\s+${callee}\\s*(?::[^=]+)?=)`).test(content);
          const target = imports[callee] || (local ? file : null);
          if (!target || !contents[target]) continue;
          const params = paramsOfFunction(contents[target], callee);
          const wanted = m[2] || name;
          const param = params.find(p => p === wanted) || (form.positional && params.length === 1 ? params[0] : null);
          // The namespace the translator had where it was passed
          const decl = [...decls].reverse().find(d => d.name === name && d.index < m.index) || decls.find(d => d.name === name);
          if (param && decl) add(target, param, callee, decl.ns);
        }
      }
    }
  }
  return received;
}

function collectUsage(files, contents, params = {}, joinKey = null) {
  const used = new Map(); // full key → Set(files)
  const prefixes = new Map(); // dynamic prefix → Set(files)
  const dynamicNamespaces = new Map(); // namespace → Set(files) (t(variable))
  const unresolved = new Map(); // key used through a translator of unknown namespace → Set(files)
  const received = propagateTranslators(files, contents);
  const addTo = (map, key, file) => { if (!map.has(key)) map.set(key, new Set()); map.get(key).add(rel(file)); };
  const join = joinKey || ((ns, key) => {
    if (key.includes(':')) { const [n, k] = key.split(':'); return `${n}.${k}`; }
    return ns ? `${ns}.${key}` : key;
  });
  const namespaceName = ns => (joinKey ? joinKey(ns, '') : ns);

  for (const file of files) {
    const content = contents[file];
    // Every declaration of a translator, in order: [{ name, namespaces, index }] (null = unknown namespace)
    const decls = findTranslatorDecls(content).map(d => ({ ...d, namespaces: [d.ns] }));
    const hookNames = new Set(decls.map(d => d.name));
    const owner = functionOwners(content);
    const paramDecls = findTranslatorParamDecls(content);
    for (const p of paramDecls) {
      if (hookNames.has(p.name) && !p.ns) continue;
      const byFn = received[file]?.[p.name] || {};
      // This function's callers; else those of functions that declare no such parameter of their own
      const claimed = new Set(paramDecls.filter(d => d.name === p.name).map(d => owner(d.index)));
      const unclaimed = Object.keys(byFn).filter(fn => !claimed.has(fn)).flatMap(fn => [...byFn[fn]]);
      const fromCallers = byFn[owner(p.index)] || (unclaimed.length ? new Set(unclaimed) : null);
      const namespaces = p.ns ? [p.ns] : params[p.name] ? [params[p.name]] : fromCallers ? [...fromCallers] : [null];
      decls.push({ name: p.name, namespaces, index: p.index });
    }
    for (const [param, ns] of Object.entries(params)) {
      if (!decls.some(d => d.name === param) && new RegExp(`\\b${param}\\(`).test(content)) decls.push({ name: param, namespaces: [ns], index: 0 });
    }
    if (decls.length === 0 && /(?:\$t|\bi18n\.t)\(/.test(content)) decls.push({ name: '$t', namespaces: [''], index: 0 });
    decls.sort((a, b) => a.index - b.index);

    for (const name of new Set(decls.map(d => d.name))) {
      const own = decls.filter(d => d.name === name);
      const callee = name.replace('$', '\\$');
      const call = new RegExp(`(?:^|[^\\w$.])${callee}(?:\\.(?:rich|markup|raw|has))?\\(\\s*([^)\\s,]+)`, 'g');
      let m;
      while ((m = call.exec(content))) {
        // The nearest declaration before the call (functions in one file may each declare `t`)
        const decl = [...own].reverse().find(d => d.index <= m.index) || own[0];
        const arg = m[1];
        const literal = arg.match(/^(['"])([^'"]+)\1$/) || arg.match(/^`([^`$]+)`$/);
        const template = arg.match(/^`([^`]*?)\$\{/);
        for (const ns of decl.namespaces) {
          if (literal) {
            const key = literal[2] || literal[1];
            if (ns === null) addTo(unresolved, key, file);
            else addTo(used, join(ns, key), file);
          } else if (template) {
            const prefix = template[1];
            if (ns === null) addTo(unresolved, `${prefix}*`, file);
            else addTo(prefixes, join(ns, prefix), file);
          } else if (ns !== null) {
            addTo(dynamicNamespaces, namespaceName(ns), file);
          }
        }
      }
    }
  }
  return { used, prefixes, dynamicNamespaces, unresolved };
}

module.exports = {
  collectUsage,
};
