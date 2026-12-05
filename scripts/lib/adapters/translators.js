/**
 * Maps translator variables (`const tForm = useTranslations("Page.Form")`) to
 * their namespaces.
 */

const TRANSLATOR_DECL_RE =
  /(?:const|let|var)\s+(\w+)\s*=\s*(?:await\s+)?(?:useTranslations|getTranslations|useTranslation)\(\s*(?:\{[^}]*?namespace:\s*)?(?:['"`]([\w.:-]+)['"`])?/g;

/**
 * Translator declarations in order: [{ name, ns, index }]. A call without
 * namespace maps to ''. react-i18next's `const { t } = useTranslation("ns")`
 * is included. The same name may be declared in several functions of a file.
 */
function findTranslatorDecls(content) {
  const decls = [];
  let m;
  TRANSLATOR_DECL_RE.lastIndex = 0;
  while ((m = TRANSLATOR_DECL_RE.exec(content))) decls.push({ name: m[1], ns: m[2] || '', index: m.index });
  const destructured = /const\s*\{\s*t(?:\s*:\s*(\w+))?\s*[,}][^=]*=\s*useTranslation\(\s*(?:\[\s*)?(?:['"`]([\w.:-]+)['"`])?(?:[^)]*?keyPrefix:\s*['"`]([\w.]+)['"`])?/g;
  // react-i18next: with an array the first namespace is the default; keyPrefix is kept as "ns:prefix"
  while ((m = destructured.exec(content))) decls.push({ name: m[1] || 't', ns: m[3] ? `${m[2] || ''}:${m[3]}` : m[2] || '', index: m.index });
  return decls.sort((a, b) => a.index - b.index);
}

/** Translator variables declared in a file: { varName: namespace } (last declaration wins). */
function findTranslatorVars(content) {
  const vars = {};
  for (const d of findTranslatorDecls(content)) vars[d.name] = d.ns;
  return vars;
}

// Named functions and named arrows; a type or interface also ends the previous function
const OWNER_RE = /\bfunction\s+(\w+)|\b(?:const|let)\s+(\w+)\s*(?::[^=\n]+)?=\s*(?:async\s+)?(?:function\b|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)\s*(?::[^=\n{]+)?=>|\w+\s*=>)|^[ \t]*(?:export\s+)?(?:type|interface)\s+\w+/gm;

/** Function that owns each position of a file: index → name, or null outside any. */
function functionOwners(content) {
  const starts = [...content.matchAll(OWNER_RE)].map(m => ({ index: m.index, name: m[1] || m[2] || null }));
  return index => [...starts].reverse().find(s => s.index <= index)?.name || null;
}

/**
 * Translator parameters in order: [{ name, ns, index }] — a parameter or prop
 * named `t` / `tSomething` typed as a translator, or destructured from props
 * and called. `ns` comes from a typed namespace (`useTranslations<"Navbar">`),
 * else null.
 */
function findTranslatorParamDecls(content) {
  const decls = [];
  const typed = /\b(t|t[A-Z]\w*)\??\s*:\s*(?:TFunction\b|\w*Translat\w*|ReturnType<\s*typeof\s+(?:useTranslations|getTranslations)\s*(?:<\s*['"]([\w.]+)['"]\s*>)?\s*>|\(\s*key\b)/g;
  let m;
  while ((m = typed.exec(content))) decls.push({ name: m[1], ns: m[2] || null, index: m.index });
  const destructured = /\(\s*\{([^}]*)\}\s*(?::[^)]*)?\)\s*(?:=>|\{)/g;
  const owner = functionOwners(content);
  while ((m = destructured.exec(content))) {
    for (const part of m[1].split(',')) {
      const name = part.trim().split(/[\s:=]/)[0];
      if (/^t[A-Z]\w*$|^t$/.test(name) && new RegExp(`\\b${name}\\(`).test(content) && !decls.some(d => d.name === name && owner(d.index) === owner(m.index))) {
        decls.push({ name, ns: null, index: m.index });
      }
    }
  }
  return decls.sort((a, b) => a.index - b.index);
}

/** Names of translator parameters a file receives without declaring them as hooks. */
function findTranslatorParams(content, declared = {}) {
  const names = new Set(findTranslatorParamDecls(content).map(d => d.name));
  for (const name of Object.keys(declared)) names.delete(name);
  return [...names];
}

/** Translator variables passed as an argument or prop (`fn(tForm)`, `{ tColumns }`, `t={t}`). */
function findPassedTranslators(content, vars) {
  const passed = [];
  for (const name of Object.keys(vars)) {
    const re = new RegExp(`(?:[(,{]\\s*|=\\{\\s*)${name}\\s*[,)}](?!\\s*=>)`);
    if (re.test(content)) passed.push(name);
  }
  return passed;
}

module.exports = {
  functionOwners,
  findTranslatorDecls,
  findTranslatorVars,
  findTranslatorParamDecls,
  findTranslatorParams,
  findPassedTranslators,
};
