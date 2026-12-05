# Changelog

All notable changes to this project are documented here. Commit messages follow
[Conventional Commits](https://www.conventionalcommits.org/).

## Unreleased

### Features

* **ci:** tests run on GitHub Actions, on Linux with Node 22, 24 and 26, Windows with 22 and 26; no release automation. A test checks the links between the documents and that the versions match. ICU parsing has its own tests, and `npm run coverage` reports what they reach
* **react-i18next:** the validator and the pending report read i18next syntax when the project uses it without `i18next-icu`: `{{var}}`, `$t()` and tags compared by name, suffix plurals checked against each language's categories, namespaces, `keyPrefix`, `<Trans i18nKey>` and `context`
* **create:** next-intl v4 setup (routing, request config, proxy, plugin, navigation, static rendering); `fallbackLng` note for i18next
* **patterns:** missing keys and fallbacks, API codes, i18next plurals, client-side error handling

### Fixed

* **hook:** `--changed` and `--hook` no longer pass silently when the project is reached through a short Windows path or a link, or when a new file sits in a project that is a subfolder of the repository
* **validation:** translators passed to functions keep their namespace per function; two functions of one file with a `t` parameter no longer report each other's keys

### Removed

* **translate:** the Python machine translation tool (`translate.py`, its tests, wrappers and `requirements.txt`) is gone. It rewrote the whole target file, turned arrays and numbers into strings, could break ICU syntax and added `_draft` keys to the catalog. The agent translates in the files
* **remote catalogs:** the remote catalog guide (`remote.md`), the example loader (`examples/remote-catalog`) and `remote-check.js` are gone. Polyglot keeps detecting remote storage; publishing and runtime loading stay with the user
* **ci:** the GitHub Actions workflows and the release-please setup. Run the checks locally: `npm test`

### Changed

* **layout:** the instruction documents moved to `references/`; `SKILL.md` stays at the root
* **layout:** the tests moved to `tests/` and `package.json` to the root
* **node:** Node 22 or newer (18 and 20 are no longer supported upstream); `npm test` works again
* **storage:** the `remote-mirror` type, the `module-dir` layout (`messages/features/<module>/<locale>.json`) and the `local-mirror` option are gone. Storage is `local` or `remote`; local layouts are `flat` and `locale-dir`

### Documentation

* README and examples use neutral sample domains (orders, invoices, contacts)

## 1.6.0 (2026-11-04)

### Features

* **detection:** `--target` samples the target first (App Router paths included); locales in locale folders; storage from the runtime loader (`local`, `remote`); namespace depth and casing; translators passed to factories; `createXSchema(t)` and fixed messages
* **validation:** `validate-keys.js` rewritten — every layout, translator variables, template keys, translators passed across files, dynamic keys; ICU arguments by name; `--namespace`, `--param`, `--changed`; the Stop hook blocks only on errors in changed files
* **remote catalogs:** `remote.md`, an example loader (`examples/remote-catalog`), `remote-check.js` (what to republish, moved keys, remote vs mirror) — removed in Unreleased
* **migrate:** `migrate.md` checklist and rules — file origin, labels passed by prop, validation messages that reach the screen, `toFixed` and fixed locales, date inputs, library locale codes, shared components; a new key keeps the original text
* **patterns:** `useFormatter` time-zone prerequisite, zero in ICU plurals per locale, date inputs (`examples/date-input`), explicit locale import maps
* **translate:** Claude translates by default; `pending-report.js`; review of existing translations; `translate.py` optional
* a conventions file counts as confirmed: no confirmation round-trip and no subagent
* Node tests with fixtures; Node ≥ 18

## 1.5.0 (June 2026)

### Features

* **translate:** Python translation tool (`scripts/translate.py`) for generating locale translations
* multi-backend support: Google (free), DeepL (API key), ChatGPT (API key)
* automatic `{variable}` preservation across translations
* batch translation for performance with large files
* draft marking for review workflows and dry-run mode for previewing changes
* automatic validation with `validate-keys.js`
* `translate` mode in the skill routing
* test suite (`scripts/test_translate.py`), `uv` support and wrapper scripts (`translate.sh`, `translate.bat`)

## 1.4.0 (2026-06-16)

### Features

* **detection:** auto-detect project i18n conventions (`detect-conventions.js`): namespace, hook usage, sub-components, storage, schemas and key naming
* 3-level detection: fast scan → convention detection → user overrides
* always asks the user to validate detected conventions before applying them
* Windows, macOS and Linux compatible (pure Node.js)
* manual override and `skip-discovery` through `.claude/polyglot-conventions.md`
* sub-component translation patterns (prop drilling, context)
* Zod schema i18n patterns (factory functions)
* `${CLAUDE_SKILL_DIR}` for cross-platform path resolution

## 1.3.0 (2026-06-13)

### Features

* **compatibility:** Kimi, Qwen, Llama, Mistral, DeepSeek and Yi
* model-specific optimization notes
* fallback for the `${CLAUDE_SKILL_DIR}` variable
* hook support documentation per LLM

## Earlier versions (June 2026)

### Features

* initial i18n migration skill for Claude Code, with the `i18n-analyzer` subagent
* migration and setup unified into one skill (Create and Migrate modes)
* Refactor mode: rename keys and namespaces with impact analysis
* `validate-keys.js` detects orphaned references
