# polyglot

[![CI](https://github.com/DevManuelSereno/polyglot/actions/workflows/ci.yml/badge.svg)](https://github.com/DevManuelSereno/polyglot/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/DevManuelSereno/polyglot)](https://github.com/DevManuelSereno/polyglot/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

> One skill for the i18n journey of a Next.js or React app — from zero to fully localized.

**Before:**
```tsx
// src/components/Settings.tsx — hardcoded strings, no i18n
export default function SettingsPage() {
  return (
    <div>
      <h1>Settings</h1>
      <p>Configure your preferences</p>
      <label>Language</label>
      <button>Save changes</button>
    </div>
  );
}
```

**After `/polyglot`:**
```tsx
// src/components/Settings.tsx — the text moved to the translation files
import { useTranslations } from 'next-intl';

export default function SettingsPage() {
  const t = useTranslations('settings');
  return (
    <div>
      <h1>{t('header.title')}</h1>
      <p>{t('header.subtitle')}</p>
      <label>{t('form.languageLabel')}</label>
      <button>{t('form.saveButton')}</button>
    </div>
  );
}
```

**Only the text and the translation call change; the structure of the component stays.**

---

Polyglot is a Claude Code skill (built on the Agent Skills standard) that handles the i18n lifecycle:

- **No i18n yet?** → Creates it from scratch (library, config, provider, translation files)
- **i18n exists?** → Surgically migrates hardcoded strings with minimal diffs
- **Need to rename keys?** → Safely refactors with impact analysis and validation
- **Need translations?** → Translates pending keys in every locale and reviews existing translations
- **Translations in a bucket/CDN?** → Validates the local copy of the files you upload; publishing and runtime loading stay with you

It auto-detects your project's state and routes to the right workflow.

## Supported

| | Libraries | What that means |
|---|---|---|
| **Supported and tested** | next-intl (Next.js App Router), react-i18next (React) | Create, migrate, rename and translate were run on real builds (see [Tested with](#tested-with)) |
| **Detected, not covered** | react-intl, vue-i18n, i18next on its own, @angular/localize, svelte-i18n, Lingui | The skill recognizes them and the validator may work, but the guides and recipes for them were not run in this version |
| **No recipe** | A project with no framework (plain HTML and JavaScript) | The skill says so instead of adapting a recipe made for another framework |

The scripts need Node 22 or newer. Nothing to install for the scripts, except for YAML catalogs: run `npm install js-yaml` in the skill folder (`~/.claude/skills/polyglot`), since the scripts look for it there.

## Install

```bash
git clone https://github.com/DevManuelSereno/polyglot.git
cp -r polyglot ~/.claude/skills/polyglot
```

On Windows (PowerShell):

```powershell
git clone https://github.com/DevManuelSereno/polyglot.git
Copy-Item -Recurse polyglot "$HOME\.claude\skills\polyglot"
```

If the destination folder already exists, both commands copy into it as `polyglot/polyglot`: use [Update](#update) instead.

### Installation Paths

The skill works in both installation scenarios:

| Installation | Path | Use Case |
|-------------|------|----------|
| **Global** | `~/.claude/skills/polyglot/` | Available in all your projects |
| **Project** | `.claude/skills/polyglot/` | Specific to one project |

The skill uses `${CLAUDE_SKILL_DIR}` internally, which resolves to the folder it was installed in. No configuration needed.

### Update

The copy you installed keeps its `.git` folder, so:

```bash
cd ~/.claude/skills/polyglot && git pull
```

```powershell
git -C "$HOME\.claude\skills\polyglot" pull
```

Read [CHANGELOG.md](CHANGELOG.md) for what changed, and run `npm test` in the folder if you want to check the copy. If you installed from a downloaded archive, download it again and replace the folder. The files the skill keeps in your projects (`.claude/polyglot-*`) were not checked across versions. The 1.x versions only knew `polyglot-conventions.md`; the state files of the scripts (baseline, same, hashes) are new in 2.0.0.

## Use

```bash
# Auto-detect (recommended)
/polyglot

# Force a mode
/polyglot create
/polyglot migrate src/Settings.tsx src/Profile.tsx
/polyglot migrate "src/app/[locale]/(dashboard)/orders"   # quote App Router paths
/polyglot refactor faturas invoices
/polyglot translate pt-br → en-us, es-es
```

Or just ask naturally: *"Add i18n to my app"*, *"Migrate strings in Settings.tsx"*, *"Rename faturas namespace to invoices"*, or *"Translate my locale files to English and Spanish"*

## What it does

### Create mode (no i18n yet)
- Recommends the library for your framework
- Installs dependencies, creates config, translation files, provider and an example component
- For a public site, follows a SEO recipe for next-intl: one source of `hreflang`, canonical, `og:image` per language, sitemap, robots, `llms.txt` ([create.md](references/create.md))

### Migrate mode (i18n exists)
- Walks a 12-point checklist on the target and the shared components it imports: hardcoded text, where each file came from (copies of other projects), labels passed by prop, validation messages, numbers and dates, date inputs, locale codes passed to libraries ([migrate.md](references/migrate.md))
- Replaces with `t()` calls following existing patterns; new keys carry the original text
- `find-hardcoded.js` lists what is still written in the code (JSX, Vue, Svelte and HTML text, messages passed to a setter, text in ternaries) and says what it does not read
- Turns schemas into `createXSchema(t)` factories only for messages that reach the screen
- Updates translation files and tests that mock the i18n library

### Refactor mode (rename keys/namespaces)
- Analyzes impact by search across the codebase, with the blast radius and cross-module dependencies
- Requires explicit confirmation before applying
- Renames keys/namespaces, validates for orphaned references and re-records the sources

### Translate mode (generate translations)
- Lists pending translations (missing, empty, still identical to the source, wrong type, incomplete list) with `pending-report.js`, as a Markdown report someone can also translate from (it reads JSON catalogs only: YAML, `.po` and `.properties` files are validated but not listed)
- Claude translates in the files, one language at a time: only values change; `{variables}`, ICU plurals (including `=0` where a locale needs it), tags and brand names are preserved
- Texts that stay the same on purpose are kept in a list (`--save-same`); the source of each translation is recorded (`--record`), so a later change of the source text is flagged
- Checklist for a new language: plural categories, calendar, font, right to left, width, every list of locales
- A translation checked by script is not reviewed by a native speaker: the skill says so

### Validation
- `validate-keys.js` checks missing, empty and mistyped keys, ICU and i18next syntax, variables, tags and links, duplicates across files, modules that lack a language or that nothing uses, and keys used in code but missing from the catalog
- `--save-baseline` records what a project already gets wrong, so only new problems are reported; the Stop hook looks only at the files changed in git and only blocks on errors
- Exit codes and the files the skill writes in your project: [scripts.md](references/scripts.md)

### SEO for public sites
- A checklist ([seo.md](references/seo.md)) with a source or "practice" for every rule
- `seo-snapshot.js` records what pages publish (status, redirects, `lang`, title, canonical, `hreflang`, Open Graph, JSON-LD) before and after a change and lists what was lost, changed or added; it reads the served HTML and does not run JavaScript

### Remote storage (bucket/CDN/TMS)
- Detects that translations are loaded at runtime (bucket, CDN, TMS) and generates the JSON for you to publish; local translation files, if any, are validated like any other
- Lists the changed files to publish; it never uploads

### Convention Detection
- Samples the target first (App Router paths with `[locale]` and `(group)` included)
- Finds locales in `messages/en.json`, `messages/en/*.json` and `messages/orders/en.json`
- Detects namespace depth and casing, translators passed to column/schema factories, `createXSchema(t)` factories and schemas with fixed messages
- Detects storage from the runtime loader: local or remote
- Asks for validation once; a `.claude/polyglot-conventions.md` counts as confirmed (no question, no subagent). `module-namespaces` there maps a module folder that is not named after its namespace

## What it does NOT do

- Change component architecture or business logic
- Modify files outside the requested scope
- Set up translation management workflows (TMS) or upload files to a bucket — the user publishes
- Refactor non-i18n code (only renames i18n keys/namespaces)
- Translate by machine: the agent translates in the files
- Promise ranking or traffic: the SEO checklist is about what the pages publish, not about results

## How it works

1. **Discover** — detects your i18n stack with confidence levels (High/Medium/Low)
2. **Detect Conventions** — samples the target, then the project, to extract namespace patterns, hook usage, translators passed along, schema integration, storage
3. **Validate** — presents detected conventions to the user and asks for confirmation (skipped with a conventions file)
4. **Route** — no i18n? → Create. Migrate strings? → Migrate. Rename keys? → Refactor. Generate translations? → Translate.
5. **Execute** — follows the appropriate workflow (create/migrate/refactor/translate)
6. **Validate** — the Stop hook checks the files changed in git; the full check also lists orphans and dynamic keys
7. **Respond** — a summary with files changed, keys added/renamed/translated, what was verified and what was not

Without a user to confirm (a scheduled or autonomous run), the skill applies what the request covers, assumes documented defaults and only proposes the rest ([SKILL.md](SKILL.md)).

## Before/after examples

See [examples.md](references/examples.md) for concrete patterns with next-intl and react-i18next (the libraries tested in this version).

## Project structure

```
polyglot/
├── SKILL.md                 # Core routing + workflow
├── references/              # Instructions the agent reads when a mode needs them
│   ├── discovery.md         # 3-level detection (fast scan → conventions → overrides)
│   ├── conventions.md       # Auto-detection + manual override documentation
│   ├── create.md            # Opinionated scaffolding per library
│   ├── migrate.md           # Migrate checklist (Phase 4) and rules (Phase 5)
│   ├── refactor.md          # Safe refactoring with impact analysis
│   ├── patterns.md          # Interpolation, plurals, formatting, date inputs, Zod schemas
│   ├── translate.md         # Translating and adding a language
│   ├── troubleshooting.md   # A text that does not translate
│   ├── seo.md               # SEO, GEO and AEO checklist for public sites
│   ├── scripts.md           # Exit codes of the scripts and the files they write
│   └── examples.md          # Before/after for every library
├── agents/
│   └── i18n-analyzer.md     # Instructions for the analysis subagent
├── scripts/
│   ├── DETECT-CONVENTIONS.md # CLI guide for detect-conventions.js
│   ├── validate-keys.js     # Validates translation files and key usage in code
│   ├── detect-conventions.js # Auto-detects project conventions
│   ├── pending-report.js    # Pending translations report
│   ├── find-hardcoded.js    # Texts still written in the code
│   ├── seo-snapshot.js      # What pages publish, before and after a change
│   └── lib/
│       ├── core/            # Layouts, catalogs, git changes
│       ├── formats/         # Message syntax (ICU, i18next)
│       ├── adapters/        # How the code calls translations
│       └── i18n-project.js  # Re-exports core + translators
├── examples/
│   ├── conventions/         # Example convention files
│   │   ├── next-intl-remote.md
│   │   └── react-i18next-local.md
│   └── date-input/          # Date input in the locale's order
├── tests/                   # Node tests + fixtures
├── package.json             # npm test; js-yaml for YAML catalogs; Node ≥ 22
├── README.md
├── CHANGELOG.md
├── SECURITY.md
└── LICENSE
```

## Tests

The scripts are tested in [tests/](tests/), with fake projects in `tests/fixtures/`. Node 22 or newer, nothing to install:

```bash
npm test          # all tests
npm run coverage  # which lines they reach
```

The same tests run on GitHub Actions on every push, on Linux and Windows. The instructions the agent follows (`SKILL.md` and `references/`) are only checked for links to files that do not exist (the `#` anchors are not checked) and for `SKILL.md` and `package.json` declaring the same version.

## Tested with

- **The agent:** Claude Code, on Windows. Other agents that read `SKILL.md` and run Node scripts may work; none was tried.
- **The scripts:** `npm test` on GitHub Actions on Linux with Node 22, 24 and 26 and on Windows with Node 22 and 26, and locally on Windows with Node 24.
- **Real builds:** Next.js 16.5 with next-intl 4.16 (create, migrate, rename, a new language and the SEO recipes, served and captured, with the default prefix and with `as-needed` and custom prefixes) and React with Vite 7 and react-i18next 18 (create, migrate, rename and a new language; build only, not opened in a browser).
- **A translated project:** the validator, the pending report and the hardcoded-text search were run, read only, on a real Next.js site with three languages.
- **Not tested:** the other libraries, the Next.js Pages Router, a run with no user from start to end, and how a search engine treats the published tags.

## Error handling

| Scenario | Action |
|----------|--------|
| Detection fails | Delegates the analysis to a read-only subagent |
| Pattern unclear | Asks before proceeding |
| Validation fails | Fixes errors, re-validates |
| Refactor impact too high | Strongly warns, suggests a manual approach or a phased rollout |
| No i18n + user wants migrate | Suggests create first |
| Translation files missing | Asks for storage method |
| Translate: variables lost or ICU broken | Restores from source, re-validates |

## Confidence levels

Every detection reports confidence:
- **High** — imports + config + multiple examples found
- **Medium** — one signal or inferred from code
- **Low** — pattern guessed, needs confirmation

Low confidence → asks before proceeding.

## Compatibility notes

**Hooks**: The `Stop` hook that validates automatically is a Claude Code feature. Where hooks are not supported, run the validation by hand:
```bash
node ~/.claude/skills/polyglot/scripts/validate-keys.js
```
The hook runs it with `--hook` (changed files only, errors only, exit 2 to block).

**Dynamic context**: the block in `SKILL.md` that runs the detection when the skill loads (a code fence opened with `!`) works in Claude Code. Elsewhere the skill may need you to describe your i18n setup.

**Hook path**: hooks get no `CLAUDE_SKILL_DIR`, so the `Stop` hook looks for the skill in the project's `.claude/skills/polyglot` and then in `~/.claude/skills/polyglot`. Installed anywhere else, or under another folder name, the hook does not find it.

**Permissions**: the skill pre-approves only reading, editing and running four of its own `node` scripts. `seo-snapshot.js`, which reaches the network, asks first. `npm install`, `git mv`, formatters and builds ask for permission, as they should.

Built on the [Agent Skills](https://agentskills.io) open standard. The scripts are plain Node.js.

## Troubleshooting

**"No translation files found"** — Tell the skill where they are: *"Translation files are in src/i18n/locales/"*

**"Cannot detect i18n library"** — Ask the skill to analyze the project (it delegates to a read-only subagent) or tell it: *"We use react-i18next with JSON files in locales/"*

**Validation fails** — The skill proposes a fix for missing keys. If it can't, it reports exactly which keys are missing in which files.

**Keys reported as orphans but used** — Usage through a variable (`t(MAP[id])`) is listed as dynamic, not orphan. A translator the script cannot follow: `validate-keys.js --param tColumns=Page.Table.Columns`.

**A module reported as unused, and "used but missing" for a namespace** — The module folder is not named after its namespace: map it with `module-namespaces: folder=Namespace` in `.claude/polyglot-conventions.md`.

**Remote storage and nothing validated** — With remote storage and no local translation files there is nothing local to check; point `validate-keys.js` at the folder with the JSON you prepare for upload.

**Large files (20+ strings)** — Proposes batching by section, asks for scope confirmation.

## Recent Updates

Full history in [CHANGELOG.md](CHANGELOG.md).

### 2.0.1 (2026-12-09)
- **Security:** `seo-snapshot.js`, the only script that reaches the network, now asks for permission; the other four scripts stay pre-approved
- **Documentation:** README, `SECURITY.md` and `references/` corrected against the code; tested and not-tested libraries marked in the guides; how to add support for a library
- **Fixed:** plural forms in the translate instructions, and the conventions examples can be copied as they are

### 2.0.0 — first complete public version (2026-12-09)
- **Supported:** Next.js (next-intl v4) and React (react-i18next), with real builds behind them; the other libraries are detected, not covered
- **Validation:** tags and links, empty values and wrong types, a baseline for a project that already fails, a list of texts that stay the same on purpose, the source of each translation, duplicates across files, modules
- **Migrate and translate:** `find-hardcoded.js`, a checklist for text outside JSX and for the impact beyond the file, one language at a time, a checklist for a new language
- **SEO:** a checklist, `seo-snapshot.js` and next-intl recipes
- **Removed:** the Python machine translation tool and the remote catalog workflow
- The 1.x versions were pre-releases

---

## Security

What the scripts and the hook do on your machine, and how to report a vulnerability in private: [SECURITY.md](SECURITY.md).

## Contributing

Fork → branch → change → PR. Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`…). Areas that need help:
- Real-world usage feedback, above all with the libraries not covered yet
- Support for a library the skill detects but does not cover yet (react-intl, vue-i18n, svelte-i18n, Lingui, Angular), or for a new one (Solid, Qwik, Astro): see below
- Additional validation rules
- README translations

### Adding support for a library

The skill is not meant to stay with two libraries. A library goes from "detected" to "supported" only after it ran on a real build, so a contribution brings both the code and the proof. It usually touches:

- `scripts/detect-conventions.js`: the list of libraries and the patterns that recognize each one
- `scripts/lib/formats/`: the message syntax the validator compares (ICU, i18next, or a new one)
- `scripts/lib/adapters/`: how the code calls translations (a hook, a `t` function, a component), so the keys in use can be found
- `tests/` and `tests/fixtures/`: a small fake project and tests that run with `npm test`
- `references/create.md`, `migrate.md`, `patterns.md` and `examples.md`: the recipe and the examples, replacing the "Not tested" notes for that library

In the pull request, say what was built and run, and what was not. The README marks a library as tested only for what was run (see [Tested with](#tested-with)).

## License

MIT

## Author

Built by [Manuel Sereno](https://manuelsereno.vercel.app)

- **Website**: [manuelsereno.vercel.app](https://manuelsereno.vercel.app)
- **GitHub**: [DevManuelSereno](https://github.com/DevManuelSereno)
- **Buy me a coffee**: [buymeacoffee.com/nelsereno](https://buymeacoffee.com/nelsereno)
