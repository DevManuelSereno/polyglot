/** Picks the message syntax from the project's package.json. */

const { readFileSafe } = require('../core/project');
const { icuArgs, variables, checkSyntax } = require('./icu');
const i18next = require('./i18next');
const { markup } = require('./markup');

const icu = {
  name: 'icu',
  differs: 'ICU arguments differ',
  syntaxHint: 'keep `{name}`, `{count}` and the plural/select syntax exactly; translate only the text inside the options. `#` stays',
  args: icuArgs,
  variables,
  checkSyntax,
  markup,
  plural: () => null,
};

i18next.variables = text => [...i18next.args(String(text))].sort();
i18next.checkSyntax = () => [];
i18next.markup = message => markup(message, { openingTags: false });

function dependencies() {
  try {
    const pkg = JSON.parse(readFileSafe('package.json'));
    return { ...pkg.dependencies, ...pkg.devDependencies };
  } catch {
    return {};
  }
}

/** i18next syntax only when the project uses i18next without the ICU plugin. */
function projectFormat() {
  const deps = dependencies();
  const usesI18next = ['i18next', 'react-i18next', 'next-i18next'].some(d => d in deps);
  return usesI18next && !('next-intl' in deps) && !('i18next-icu' in deps) ? i18next : icu;
}

/** True when the code calls translations the react-i18next way (with or without the ICU plugin). */
function usesReactI18next() {
  const deps = dependencies();
  return !('next-intl' in deps) && ['i18next', 'react-i18next', 'next-i18next'].some(d => d in deps);
}

const LIBRARIES = ['next-intl', 'i18next', 'react-i18next', 'next-i18next', 'react-intl', 'vue-i18n', 'svelte-i18n', '@lingui/core', '@angular/localize'];

/** False when package.json is missing or lists no i18n library: the format is then only assumed. */
function libraryFound() {
  const deps = dependencies();
  return LIBRARIES.some(d => d in deps);
}

module.exports = { projectFormat, usesReactI18next, libraryFound };
