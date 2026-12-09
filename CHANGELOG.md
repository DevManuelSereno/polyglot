# Changelog

All notable changes to this project are documented here. Commit messages follow
[Conventional Commits](https://www.conventionalcommits.org/).

Versions 1.x were pre-releases. 2.0.0 is the first complete public version for
Next.js (next-intl) and React (react-i18next); the other libraries the skill
detects are not covered yet (see the README).

## 2.0.0 (2026-12-09)

### Features

* **react-i18next and next-intl v4:** the validator and the pending report read i18next syntax when the project uses it without `i18next-icu` (`{{var}}`, `$t()`, tags compared by name, suffix plurals checked against each language's categories, namespaces, `keyPrefix`, `<Trans i18nKey>`, `context`); the Create guide has the next-intl v4 setup (routing, request config, proxy, plugin, navigation, static rendering) and the `fallbackLng` note for i18next
* **validation:** empty values, wrong types and list sizes, `{}` inside an ICU message, tags and links that are lost; `--save-baseline` for a project that already fails (only new problems are reported, the hook included); a persistent list of texts that stay the same on purpose (`--save-same`); a warning when the source text of a translation changed (`--record`, `--accept-stale`); the same key in two files of one language (an error when the text differs, since one is lost)
* **find-hardcoded.js:** lists text still written in the code: JSX, Vue, Svelte and HTML text, visible attributes, messages passed to a setter, text in a child expression (ternary, `&&`, `||`), object fields and validation messages; it says at the end what it does not read
* **layouts:** a folder per module with a file per language (`messages/orders/en.json`) is read again, with a check that every language has every module and a warning for a module that nothing uses; `module-namespaces` in the conventions file maps a folder that is not named after its namespace
* **SEO:** a checklist for public multilingual sites (`references/seo.md`), a script that records what pages publish before and after a change (`seo-snapshot.js`), and next-intl recipes (one source of `hreflang`, canonical, `og:locale:alternate`, `og:image` per language, sitemap, robots, `llms.txt`, JSON-LD with `inLanguage`), required for a public site, built and served with `localePrefix` `'always'` and with `'as-needed'` and custom prefixes (where the `llms.txt` needs rewrites in `next.config.ts` and a locale check)
* **migrate:** preview and a list of what was left out, estimate with calibration, text outside JSX, impact beyond the file (internal links, `pathname`, consumers that are not UI, tests, SVG), a guide for "why does this text not translate"
* **translate:** reuse and glossary by precedent, one language at a time, a checklist for a new language (plural, calendar, font, right to left, width, every list of locales), legal text
* **detection:** `detect-conventions.js --target` no longer fails on a project that has the library and nothing using it yet; `validate-keys.js` warns when `package.json` lists no i18n library
* **without a user:** the skill says what it applies, what it assumes and what it only proposes when nobody can confirm
* **docs:** `references/scripts.md` with the exit codes and the files written in the project; patterns for `_zero`, `<Trans>`, what the validator checks in plurals, and a next-intl fallback to the default language's text for a missing key

### Fixed

* **hook:** `--changed` and `--hook` no longer pass silently when the project is reached through a short Windows path or a link, or when a new file sits in a project that is a subfolder of the repository
* **hook:** the Stop hook now runs with the skill installed in `~/.claude/skills/polyglot`. It only looked inside the project, so a global install failed with `Cannot find module` and nothing was validated
* **skill:** the analysis step told the agent to run `/i18n-analyzer`, a command that does not exist: a subagent is not registered from a skill's `agents/` folder and is not called with a slash. `SKILL.md` now delegates the analysis to a read-only subagent, passing it the instructions of `agents/i18n-analyzer.md`
* **validation:** translators passed to functions keep their namespace per function; two functions of one file with a `t` parameter no longer report each other's keys
* **find-hardcoded.js:** JSX used as values in an object, and HTML built by concatenation, are no longer taken as text
* **skill:** `SKILL.md` no longer carries `paths:`. With it, a new session in a project with no i18n answered `Unknown skill: polyglot` to `/polyglot` and the skill was missing from the `/` menu; the field only loads a skill when a matching file is touched. The skill is now invoked by `/polyglot` or by what you ask
* **skill:** the "Arguments" section of `SKILL.md` named the arguments `$mode` and `$target`, which the host replaces with the values passed: with none, the names came out empty (`- ****:`). The names are plain words now, and a line shows the values of the run

### Changed

* **layout:** the instruction documents moved to `references/`; `SKILL.md` stays at the root; the tests moved to `tests/` and `package.json` to the root
* **node:** Node 22 or newer (18 and 20 are no longer supported upstream)
* **storage:** the `remote-mirror` type and the `local-mirror` option are gone. Storage is `local` or `remote`
* **scripts:** split into core, formats and adapters, with tests that record the previous behaviour

### Removed

* **translate:** the Python machine translation tool (`translate.py`, its tests, wrappers and `requirements.txt`). It rewrote the whole target file, turned arrays and numbers into strings, could break ICU syntax and added `_draft` keys to the catalog. The agent translates in the files
* **remote catalogs:** no tooling to mirror or publish a remote catalog. The 1.6.0 notes below describe a guide, an example loader and a `remote-check.js` that are not in this repository's history. Polyglot keeps detecting remote storage; publishing and runtime loading stay with the user
* **ci:** the earlier workflows and the release-please setup

### Security

* `SECURITY.md`: how to report in private, what the scripts and the hook do on the machine (network only in `seo-snapshot.js`, `git` as the only program started, no deletion, no dynamic code) and what counts as a vulnerability; `tests/security.test.js` fails if the code stops matching it
* the skill pre-approves only its own scripts (`Bash(node ${CLAUDE_SKILL_DIR}/scripts/*)`) instead of any `node` command, and the analysis subagent no longer pre-approves `node`

### Tests and CI

* tests for the scripts, with fake projects (`npm test`), run on GitHub Actions on Linux with Node 22, 24 and 26 and on Windows with Node 22 and 26; a test checks the links between the documents and that the versions match; ICU parsing has its own tests. There is no release automation

### Documentation

* the README says what was tested and what was not, and no longer carries timings, token counts or compatibility claims that were never measured
* README and examples use neutral sample domains (orders, invoices, contacts)

## 1.6.0 (2026-11-12, pre-release)

### Features

* **detection:** `--target` samples the target first (App Router paths included); locales in locale folders; storage from the runtime loader (`local`, `remote`); namespace depth and casing; translators passed to factories; `createXSchema(t)` and fixed messages
* **validation:** `validate-keys.js` rewritten — every layout, translator variables, template keys, translators passed across files, dynamic keys; ICU arguments by name; `--namespace`, `--param`, `--changed`; the Stop hook blocks only on errors in changed files
* **remote catalogs:** `remote.md`, an example loader (`examples/remote-catalog`), `remote-check.js` (what to republish, moved keys, remote vs mirror) — announced in these notes, but not in this repository's history
* **migrate:** `migrate.md` checklist and rules — file origin, labels passed by prop, validation messages that reach the screen, `toFixed` and fixed locales, date inputs, library locale codes, shared components; a new key keeps the original text
* **patterns:** `useFormatter` time-zone prerequisite, zero in ICU plurals per locale, date inputs (`examples/date-input`), explicit locale import maps
* **translate:** Claude translates by default; `pending-report.js`; review of existing translations; `translate.py` optional — removed in 2.0.0
* a conventions file counts as confirmed: no confirmation round-trip and no subagent
* Node tests with fixtures; Node ≥ 18

## 1.5.0 (June 2026, pre-release)

### Features

* **translate:** Python translation tool (`scripts/translate.py`) for generating locale translations
* multi-backend support: Google (free), DeepL (API key), ChatGPT (API key)
* automatic `{variable}` preservation across translations
* batch translation for performance with large files
* draft marking for review workflows and dry-run mode for previewing changes
* automatic validation with `validate-keys.js`
* `translate` mode in the skill routing
* test suite (`scripts/test_translate.py`), `uv` support and wrapper scripts (`translate.sh`, `translate.bat`)

## 1.4.0 (2026-06-16, pre-release)

### Features

* **detection:** auto-detect project i18n conventions (`detect-conventions.js`): namespace, hook usage, sub-components, storage, schemas and key naming
* 3-level detection: fast scan → convention detection → user overrides
* always asks the user to validate detected conventions before applying them
* Windows, macOS and Linux compatible (pure Node.js)
* manual override and `skip-discovery` through `.claude/polyglot-conventions.md`
* sub-component translation patterns (prop drilling, context)
* Zod schema i18n patterns (factory functions)
* `${CLAUDE_SKILL_DIR}` for cross-platform path resolution

## 1.3.0 (2026-06-13, pre-release)

### Features

* **compatibility:** Kimi, Qwen, Llama, Mistral, DeepSeek and Yi
* model-specific optimization notes
* fallback for the `${CLAUDE_SKILL_DIR}` variable
* hook support documentation per LLM

## Earlier versions (June 2026, pre-release)

### Features

* initial i18n migration skill for Claude Code, with the `i18n-analyzer` subagent
* migration and setup unified into one skill (Create and Migrate modes)
* Refactor mode: rename keys and namespaces with impact analysis
* `validate-keys.js` detects orphaned references
