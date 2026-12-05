/** i18next JSON: `{{var}}`, `$t(key)`, `<0>` tags and plural suffixes. */

const PLURAL_RE = /^(.+?)(_ordinal)?_(zero|one|two|few|many|other)$/;

/** What a message interpolates: variable names, `$t:key` references and tags. */
function args(message) {
  const found = new Set();
  for (const m of message.matchAll(/\{\{-?\s*([^{},]+?)\s*(?:,[^{}]*)?\}\}/g)) found.add(m[1]);
  for (const m of message.matchAll(/\$t\(\s*([^,)\s]+)/g)) found.add(`$t:${m[1]}`);
  for (const m of message.matchAll(/<([A-Za-z0-9]+)\s*\/?>/g)) found.add(`<${m[1]}>`);
  return found;
}

/** `item_one` → { base: 'item', call: 'item', category: 'one', type: 'cardinal' }; null for other keys. */
function plural(key) {
  const m = key.match(PLURAL_RE);
  return m && { base: m[1] + (m[2] || ''), call: m[1], category: m[3], type: m[2] ? 'ordinal' : 'cardinal' };
}

/** Plural categories a language uses. */
function categories(locale, type = 'cardinal') {
  try {
    return new Intl.PluralRules(locale.replace('_', '-'), { type }).resolvedOptions().pluralCategories;
  } catch {
    return ['one', 'other'];
  }
}

// "many" only covers millions in these languages and is usually left out on purpose
const optional = (locale, category) => category === 'many' && /^(es|fr|it|pt|ca)\b/i.test(locale);

module.exports = {
  name: 'i18next',
  differs: 'interpolation arguments differ',
  syntaxHint: 'keep `{{name}}`, `$t(…)` and tags such as `<0>` exactly',
  args,
  plural,
  categories,
  optional,
};
