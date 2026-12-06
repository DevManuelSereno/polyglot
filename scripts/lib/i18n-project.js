/**
 * i18n-project.js — Shared helpers for detect-conventions.js and validate-keys.js
 *
 * Finds translation files in the common layouts, recognizes locale codes,
 * reads `.claude/polyglot-conventions.md` and maps translator variables
 * (`const tForm = useTranslations("Page.Form")`) to their namespaces.
 *
 * Supported translation layouts (inside messages/, locales/, i18n/…):
 *   flat         messages/en.json, messages/pt-BR.json
 *   locale-dir   messages/en/common.json, messages/pt-br/page.json
 *   module-dir   messages/orders/en.json, messages/orders/pt-br.json
 */


module.exports = {
  ...require('./core/project'),
  ...require('./adapters/translators'),
};
