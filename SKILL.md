---
name: polyglot
version: 2.0.1
description: >
  One skill for the i18n journey of a Next.js (next-intl) or React
  (react-i18next) app. Creates i18n from scratch, migrates hardcoded strings
  to translation calls, refactors existing i18n keys with impact analysis,
  AND translates locale files. Tested with next-intl and react-i18next only:
  react-intl, vue-i18n, Angular, Svelte and Lingui are detected but not
  covered. Does NOT change component architecture or refactor non-i18n code.
when_to_use: >
  "add i18n", "create i18n", "setup i18n", "internationalize", "localize",
  "migrate strings", "hardcoded text", "translate", "i18n this component",
  "add translation keys", "configure i18n", "rename i18n keys", "refactor i18n",
  "change namespace", "rename namespace"
argument-hint: "[mode] [target]"
arguments:
  - mode
  - target
allowed-tools:
  - Read
  - Grep
  - Glob
  - Edit
  - Write
  - Bash(node ${CLAUDE_SKILL_DIR}/scripts/detect-conventions.js *)
  - Bash(node ${CLAUDE_SKILL_DIR}/scripts/validate-keys.js *)
  - Bash(node ${CLAUDE_SKILL_DIR}/scripts/pending-report.js *)
  - Bash(node ${CLAUDE_SKILL_DIR}/scripts/find-hardcoded.js *)
hooks:
  Stop:
    - hooks:
        - type: command
          command: 'f="${CLAUDE_PROJECT_DIR:-.}/.claude/skills/polyglot/scripts/validate-keys.js"; [ -f "$f" ] || f="$HOME/.claude/skills/polyglot/scripts/validate-keys.js"; node "$f" --hook'
---

# Polyglot

One skill for the entire i18n journey. Four modes:

- **Create** — create i18n from scratch when your project has none
- **Migrate** — surgically migrate hardcoded strings when i18n exists
- **Refactor** — rename keys/namespaces safely with impact analysis
- **Translate** — generate translations for all locales from a source file

## Project Context

```!
node ${CLAUDE_SKILL_DIR}/scripts/detect-conventions.js --quick
```

## Arguments

- **mode**: `create`, `migrate`, `refactor`, or `translate`. Auto-detected if omitted.
- **target**: File(s) to process (migrate/refactor mode)

Passed in this run: mode `$mode`, target `$target` (empty when not given).

## Routing

1. Run discovery → [discovery.md](references/discovery.md)
2. No i18n → **Create**
3. i18n exists + user wants migrate → **Migrate**
4. i18n exists + user wants rename/refactor → **Refactor**
5. i18n exists + user wants translations → **Translate**
6. Storage is `remote` → output the keys/JSON alongside the mode; the user publishes
7. User passed explicit mode → follow it

## Scope Rules

### Create
- Create i18n architecture (providers, config, translation files)
- Follow framework conventions
- Minimal scaffolding — no over-engineering

### Migrate
- Do not modify files outside scope
- Do not create new architecture
- Do not refactor or modernize
- Do not alter business logic
- Do not touch unrelated lines
- A new key carries the **original text**, exactly; text fixes are a separate, approved decision
- Exception: a schema may become a `createXSchema(t)` factory when a message that reaches the screen must be translated ([migrate.md](references/migrate.md#rule-2-schema-factories-are-allowed))
- Copied/vendored files: check where a file came from **before** proposing a change; editing a copy is a divergence the user decides

### Refactor
- **Impact analysis is mandatory** before any change
- **Explicit confirmation** required at each phase (analyze → preview → apply → validate)
- Only rename keys/namespaces — do not change component logic
- Report all cross-module dependencies

### Translate
- Claude translates directly in the translation files
- Only values change: never rename or remove keys, and add only the plural forms a language needs that the pending report lists as `missing` (i18next suffixes such as `_few`)
- Always preserve `{interpolation}` variables and ICU syntax from source
- Fixing an existing translation is a proposal; apply after approval

### Without a user to confirm

A scheduled or autonomous run has nobody to answer the confirmations above. Do not skip them and do not guess:
- **The request already covers the gate** when it names the choice or the action ("create i18n with react-i18next in en and pt-BR"): go on, and say in the report what was taken as authorization.
- **A choice with a documented default** (the library for the framework, the detected conventions): use the default and list it in the report as an assumption.
- **A change the request does not cover** (applying a refactor, fixing an existing translation, deleting an orphan key, anything to publish in a bucket or TMS): do not apply it. Hand over the preview or the proposal and stop.

## Workflow

### Phase 1: Discover

Load this skill at the start of every target (each module, page or batch), not only the first one: the checklists below are what catch the strings a quick scan misses.

**Step 1: Check for conventions file**
- The Project Context above reports it (`conventions`). The file is `.claude/polyglot-conventions.md`.
- If it exists, its conventions are **already confirmed**:
  - Load them; they override anything detected
  - Do **not** ask for confirmation and do **not** run the analysis subagent
  - With `skip-discovery: true`, skip Steps 2-4 and go to Phase 2
  - Without it, run Step 3 on the target only, to read its local patterns
- If it does not exist, proceed to Step 2

**Step 2: Fast Scan**
- The Project Context above already ran `detect-conventions.js --quick`: library, locales, layouts, storage

**Step 3: Convention Detection**
- Run `node ${CLAUDE_SKILL_DIR}/scripts/detect-conventions.js --target "<target>"`
- **Quote the target**: App Router paths (`src/app/[locale]/(group)/page`) lose their segments otherwise. If the argument reached you mangled (e.g. `/orders`), the script still resolves it by suffix and warns.
- The target's files are sampled first (including column/schema factories that receive a translator), then the sample is filled from across the project
- Reports: namespace depth with root and leaf casing, hook usage (call the hook / receive a translator / pass one along), schemas (`createXSchema(t)` factories and schemas with fixed messages to review), storage
- A project that has the library and no file using it yet (just created) answers with `filesAnalyzed: 0` and a warning, exit 0: take the conventions from [create.md](references/create.md) and report them as assumptions. With no library either, it exits 1: use Create mode

**Step 4: Present to User** (only without a conventions file)
- Show detected conventions and ask: "Do these conventions match your project? [Y/n/edit]"
- Offer to save `.claude/polyglot-conventions.md` so future runs skip this step

Low confidence and no conventions file → delegate the analysis to a read-only subagent (Read, Grep, Glob), passing it the instructions of [agents/i18n-analyzer.md](agents/i18n-analyzer.md) in the prompt. If you already gathered the context in this session, present it instead of re-running the analysis.

**Storage types** (from detection or the conventions file):
- `local` — translation files live in the repo; edit them
- `remote` — fetched at runtime (bucket, TMS); output keys/JSON for the user to upload

### Phase 2: Route

- **No i18n?** → Create
- **Migrate strings?** → Migrate
- **Rename keys/namespaces?** → Refactor
- **Generate translations?** → Translate

### Phase 3A: Create

Follow [create.md](references/create.md):
0. Public site already running? Capture what its pages publish **before** touching it (`seo-snapshot.js capture`, see [seo.md](references/seo.md))
1. Recommend library based on framework
2. Install dependencies (`npm install` and the like ask for permission: the frontmatter pre-approves only the reading and editing tools and `node` scripts)
3. Create config + translation files
4. Add provider to app root
5. Create example component
6. **SEO phase, required for a public site meant to be indexed** (recipes for next-intl in create.md): build, serve the production build, capture the same pages and run `seo-snapshot.js compare`; explain every `lost` and `changed` line; check the rest of [seo.md](references/seo.md) and report each item as passed, failed or not checked. For an app behind a login, or a client-rendered SPA with no URL per language (`seo-snapshot.js` reads the served HTML without running JavaScript), say it was skipped and why.

Adding a language later to a public site repeats step 6 for the new language ([translate.md](references/translate.md)).

### Phase 3B: Migrate

Read reference + target + translation files. Extract: hook pattern, key convention, reusable keys.

### Phase 3C: Refactor

Follow [refactor.md](references/refactor.md):
1. **Impact Analysis** — find all usages, cross-module dependencies, blast radius
2. **Preview** — show exact diff, list all files to change
3. **Apply** — rename in all components + translation files
4. **Validate** — check for orphaned references, run validation

### Phase 3D: Translate

Follow [translate.md](references/translate.md) (reuse and glossary, legal text, adding a language).

1. Detect the source locale (the most complete one) and the files; ask for target locales if not specified
2. List what is pending:
   ```bash
   node ${CLAUDE_SKILL_DIR}/scripts/pending-report.js --source <locale> [--module <m>] [--same "ID,Total"]
   ```
   Missing, empty, still identical to the source, of the wrong type, or a list with items missing. Texts that are genuinely the same in both languages go in `--same`
3. **Translate** the pending values in each target file:
   - keep `{variables}`, `#` and the plural/select structure; translate only the text inside options
   - check plural categories per target locale (`=0` where needed, see [patterns.md](references/patterns.md#pluralization))
   - do not translate brand/product names or native language names
   - follow the terms already used in the same file and in the project's other modules (glossary); reuse an existing translation of the same source text
   - short interface tone
4. **Review existing translations** in the same files while there — report, do not silently change:
   - wrong term (e.g. "Estimate" for invoice), text still in another language, typos, inconsistent terms across modules, capitalization out of the file's style
   - propose each fix with key, current and suggested text; apply what the user approves
5. **Validate**, one language at a time: `validate-keys.js --namespace <NS>` (same keys, types, ICU arguments, tags and links in every locale) and `pending-report.js` again; when the project has an ICU parser (`intl-messageformat`), parse every changed message
6. **Record** the source of each translation: `pending-report.js --source <locale> --record`. Later runs flag translations whose source text changed. The `.claude/polyglot-*` files this writes belong in git: tell the user ([scripts.md](references/scripts.md))
7. Say that the translation was not reviewed by a native speaker, unless it was
8. Remote storage: list the changed files the user must publish

### Phase 4: Identify (Migrate only)

Size the work first (`find-hardcoded.js`, then calibrate: [migrate.md](references/migrate.md#before-phase-4-size-the-work)). Walk the full checklist in [migrate.md](references/migrate.md#phase-4-identify) on the target **and on the shared components it imports**:

1. Hardcoded text: labels, placeholders (example dates included), errors, aria-labels, tooltips, buttons, toasts, fallbacks like `t("x") || "Text"`
2. Where each file came from (copy of another project or UI library?) — before proposing anything
3. Components with label props: does the consumer pass every label?
4. Validation messages: library defaults leaking in its language, fixed messages, and which ones reach the screen
5. Numbers, dates, currency: `toFixed`, `String(n)`, fixed-locale `toLocale*`/`Intl`
6. Date input fields: mask, parsing and placeholder in the locale's order
7. Locale codes passed to libraries (`pt-br` vs `pt-BR`)
8. Shared components imported by the target
9. Text outside JSX: constants, columns, schemas, metadata, SVG
10. Wiring versus screen: is the translated value what renders, and does it follow a language switch
11. Saved data in one language (resolve on read)
12. Sentences built from pieces

Exclude: constants, logs, identifiers, CSS, data attributes, API field names, brand names.
Check the [impact beyond the file](references/migrate.md#impact-beyond-the-file). Present findings with a proposed decision each; apply after approval, and report what was left unchanged and why.

### Phase 5: Apply Patterns (Migrate only)

Follow [patterns.md](references/patterns.md): interpolation, pluralization, formatting, rich text, date inputs.
Smallest change only: replace strings, add hook/import if absent. Rules in [migrate.md](references/migrate.md#phase-5-rules): original text in the new key, schema factories only for messages that reach the screen, update tests that mock the i18n library.

### Phase 6: Update Translations (All modes except Create)

- **New keys go to every locale**: the source text in the source locale and, until translated, the same source text in the other locales (the catalog stays complete; nothing breaks at runtime)
- Then either translate now (Phase 3D, if the user wants) or hand over the pending list: `pending-report.js --source <locale> --output <file>` writes a Markdown report with instructions that someone else can translate from
- Tests that mock the i18n library with labels: add the new keys ([migrate.md](references/migrate.md#rule-4-tests-that-mock-the-i18n-library))
- **Local**: edit the translation files
- **Remote**: output keys/JSON for the user to upload to the TMS or bucket; list the changed files so the user knows what to publish (a key moved between files changes both). Before editing a catalog that is published elsewhere, ask the user for the published version and compare its whole structure with the local file, so a stale local copy does not overwrite what is live

### Phase 7: Validate

The Stop hook runs `validate-keys.js --hook`: only files changed in git, errors only (missing keys in a locale, keys used in code but missing from the catalog, a value empty where another locale has text, types or list sizes that differ between locales, null list items, `{}` inside an ICU message). Fix errors → re-validate.

A project that already fails: run `validate-keys.js --save-baseline` **after the user agrees**, and only new problems are reported from then on, hook included (`.claude/polyglot-baseline.json`; `--no-baseline` shows everything). Never save a baseline to silence problems the task introduced. A key recorded with a broken type hides what is later added below it: fix those rather than keeping them in the baseline.

Before reporting, run the full check on the target's namespaces:

```bash
node ${CLAUDE_SKILL_DIR}/scripts/validate-keys.js --namespace <Namespace>
```

- Reads every local layout (`messages/en.json`, `messages/en/*.json`, `messages/orders/en.json`)
- With modules (a file or a folder per module): an error when a module has no file for a language; a warning when none of the keys of a module with two or more keys is used in code (one line, not one per key)
- Follows each translator variable, template keys (`t(`status.${s}`)`) and translators passed to column/schema factories
- **Orphans** are keys not found in code: list them, do not delete without the user's approval
- **Dynamic** namespaces (`t(variable)`, `t(MAP[id])`) are not orphans: check by hand which keys the variable can take
- A translator the script cannot resolve: `--param tColumns=Page.Table.Columns`

Also:
- **Tests are not validation**: screen tests often mock the i18n library with their own labels, so a missing key still passes them. The validator skips test files on purpose
- **Format only the files you changed**: pass the file list to the formatter (`biome format --write <files>`, `prettier --write <files>`), never a folder — it reformats files outside the task
- Run the project's type check and build when the task touched code (schemas, props)

### Phase 8: Respond

```
Mode: [create|migrate|refactor|translate]

Files changed:
- path/to/file.tsx

Changes:
- [create] created i18n config with [library]
- [migrate] migrated N strings
- [refactor] renamed X keys across Y files
- [translate] translated N keys to M locales; K existing translations flagged for review

Validation: ✓ passed / ✗ failed (see errors above)

Notes:
- <decisions only>
```

## Key Strategy (Migrate)

1. Check reference for equivalent keys
2. Check target (may be partially migrated)
3. Reuse when semantically equivalent
4. With a remote catalog, moving a key to another file (e.g. into `common`) changes both files — say so and list them

**Good**: `profile.header.title`, `profile:header.title`
**Bad**: `title`, `headerText`, `page.content.section.label.text`

## Large Files (20+ strings, Migrate mode only)

Batch by section. Ask scope. One batch at a time.

## Error Handling

| Scenario | Action |
|----------|--------|
| Detection fails | Delegate the analysis of `agents/i18n-analyzer.md` to a read-only subagent |
| A text does not translate | Follow [troubleshooting.md](references/troubleshooting.md) in order |
| Pattern unclear | Ask before proceeding |
| Validation fails | Fix, re-validate |
| Refactor impact too high | Strongly warn, suggest a manual approach or a phased rollout ([refactor.md](references/refactor.md)) |
| Create: user disagrees with library choice | Respect user's choice |
| Refactor: 0 usages found | Abort — target doesn't exist |
| Translate: variables lost or ICU broken | Restore from source; re-run `validate-keys.js` |
| Translate: text identical to source | Translate, or add to `--same` if genuinely the same |

## Resources

- [translate.md](references/translate.md) — Translating and adding a language
- [seo.md](references/seo.md) — SEO, GEO and AEO checklist for public sites
- [scripts.md](references/scripts.md) — exit codes of the scripts and the files they write in the project
- [scripts/seo-snapshot.js](scripts/seo-snapshot.js) — What pages publish, before and after a change
- [scripts/find-hardcoded.js](scripts/find-hardcoded.js) — Texts still written in the code
- [troubleshooting.md](references/troubleshooting.md) — A text that does not translate
- [discovery.md](references/discovery.md) — Detection + routing
- [conventions.md](references/conventions.md) — Auto-detection + manual override
- [create.md](references/create.md) — Scaffolding per library
- [migrate.md](references/migrate.md) — Migrate checklist (Phase 4) and rules (Phase 5)
- [refactor.md](references/refactor.md) — Safe refactoring with impact analysis
- [patterns.md](references/patterns.md) — Interpolation, pluralization, Good/Bad
- [examples.md](references/examples.md) — Before/after for every library
- [agents/i18n-analyzer.md](agents/i18n-analyzer.md) — Instructions for the analysis subagent
- [scripts/pending-report.js](scripts/pending-report.js) — Pending translations report
- [scripts/validate-keys.js](scripts/validate-keys.js) — Key validation
- [scripts/detect-conventions.js](scripts/detect-conventions.js) — Convention detection
