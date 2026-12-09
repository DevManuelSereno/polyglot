# Project i18n Conventions

This file documents the i18n conventions detected in your project and how to configure them.

## Auto-Detection

The skill automatically detects your project's i18n conventions using `detect-conventions.js`.

For CLI usage and options, see [scripts/DETECT-CONVENTIONS.md](../scripts/DETECT-CONVENTIONS.md).

---

## Skip Discovery for Established Projects

If your project has well-established i18n conventions, you can skip the discovery phase entirely, which also removes the user validation round-trips.

### How to Enable

1. Create `.claude/polyglot-conventions.md` in your project root
2. Add YAML frontmatter with your conventions
3. Set `skip-discovery: true`

### Example: Next.js + next-intl + remote host

```yaml
---
library: next-intl
hook: useTranslations("namespace")
storage: remote
remote-provider: cdn
key-casing: camelCase
namespace-pattern: module.section.key
sub-components: direct
locales: en, pt-BR
skip-discovery: true
---
```

### Example: React + react-i18next + Local JSON

```yaml
---
library: react-i18next
hook: useTranslation("namespace")
storage: local
key-casing: camelCase
namespace-pattern: flat
sub-components: prop-drilling
locales: en, pt-BR, es
skip-discovery: true
---
```

### Required Fields for Skip

The scripts read only the YAML frontmatter (the `key: value` lines between the two `---`), and from it only `storage`, `remote-provider`, `skip-discovery` and `module-namespaces`. The agent reads the whole file.

- `library` — which i18n library (next-intl, react-i18next, vue-i18n, etc.); read by the agent, no script needs it
- `storage` — `local` or `remote`
- `skip-discovery: true` — flag to skip Phase 1

### Optional Fields

- `hook` — how translations are accessed (e.g., `useTranslations("namespace")`)
- `remote-provider` — gcs, s3, crowdin, lokalise, phrase, etc.
- `key-casing` — camelCase, snake_case, kebab-case, PascalCase
- `namespace-pattern` — flat, nested, module.section.key
- `sub-components` — direct or prop-drilling
- `locales` — comma-separated list of active locales
- `module-namespaces` — `folder=Namespace` pairs, comma-separated, for modules whose folder or file is not named after the namespace the code uses (`members=Users`). Without it the namespace is guessed from the name, and `validate-keys.js` reports false errors; its message suggests the pair when it finds one. Not for a file that already carries the namespace as its top-level key

### Benefits

- **Faster execution**: Skips the discovery phase
- **No round-trips**: No user validation needed
- **Consistent**: Same conventions every session
- **Versionable**: File can be committed to git

### When to Use

- Project has been using i18n for weeks/months
- Conventions are well-established and unlikely to change
- You want maximum speed and minimum token usage

### When NOT to Use

- New project still establishing conventions
- Conventions change frequently
- You want the skill to auto-detect patterns

---

## Keeping Context Files True

A conventions file or a project note read as fact by the next session goes stale quietly: a "pending" item already done gets done again.

- Keep in the file what stays true (library, patterns, decisions). Put progress and pending work somewhere dated, or leave it to git history and the pending report.
- Before acting on a "pending", "missing" or "todo" line, check the code or run the script that answers it.
- When a task changes something the file states, update the line in the same task and say so.

## Manual Override

If the auto-detection is incorrect or you want to enforce specific conventions, edit `.claude/polyglot-conventions.md` in your project root.

The skill will read this file and prioritize these conventions over detected ones.

### Template

Only the agent reads this Markdown. The scripts read nothing from it: to give them `storage`, `skip-discovery` or `module-namespaces`, put them in the YAML frontmatter shown above.

```markdown
# Project i18n Conventions (Manual Override)

## Namespace Pattern
- Pattern: Module.Component.key
- Separator: dot (.)
- Depth: 3 levels
- Casing: PascalCase.camelCase

## Hook Usage
- Primary: Direct hook access
- Sub-components: Prop drilling (t passed as prop)

## Storage
- Type: Remote (bucket or CDN)
- Local files: No
- Workflow: Generate JSON → user uploads to bucket

## Sub-Component Pattern
- Rule: Sub-components receive t as prop
- Do NOT call useTranslations() in sub-components

## Schema Integration
- Library: Zod
- Pattern: Factory functions (createSchema(t))
- Example: `export const createOrderSchema = (t) => z.object({...})`

## Key Naming
- Casing: camelCase for leaf keys
- Examples: `saveButton`, `emailPlaceholder`, `errorMessage`
```

---

## What Gets Detected

### 1. Namespace Pattern
Analyzes existing `useTranslations('namespace')` calls and `t('key.path')` usage to determine:
- Separator (dot, colon, slash, underscore)
- Depth (how many levels)
- Casing (camelCase, PascalCase, snake_case, etc.)

### 2. Hook Usage
Checks how components access translations:
- Direct: Component calls `useTranslations()` directly
- Prop drilling: Component receives `t` as a prop

### 3. Storage Type
Detects where translation files live:
- Local: JSON/YAML files in `locales/`, `messages/`, etc.
- Remote: GCS, S3, Crowdin, Lokalise, Phrase, etc.

### 4. Sub-Component Pattern
Analyzes how sub-components handle translations:
- Prop drilling: Parent passes `t` to children
- Direct: Each component calls the hook independently

### 5. Schema Integration
Detects if schemas (Zod, Yup) use i18n:
- Factory functions: `createSchema(t)`
- Inline: Schema calls `t()` directly

### 6. Key Naming Casing
Analyzes leaf keys in translation files to determine casing convention.

---

## Confidence Levels

| Level | Meaning | Action |
|-------|---------|--------|
| **High** | 80%+ of files match pattern | Safe to use automatically |
| **Medium** | 60-79% match | Review before using |
| **Low** | <60% match or insufficient data | Ask user for clarification |

**Note**: Without a conventions file, the skill asks for validation before applying detected conventions, regardless of confidence level. A conventions file counts as confirmed conventions: no question, no analysis subagent.

---

## Integration with Polyglot Skill

The Polyglot skill uses these conventions in:

1. **Create mode**: Applies namespace pattern and key naming to new translation files
2. **Migrate mode**: Follows existing conventions when creating new keys
3. **Refactor mode**: Respects sub-component patterns when renaming namespaces

### Workflow

```
1. User runs: /polyglot migrate src/components/Settings.tsx
2. Skill runs: detect-conventions.js
3. Skill presents: Detected conventions + asks for validation (skipped when .claude/polyglot-conventions.md exists)
4. User confirms: Y / n / edit — and saves the conventions file
5. Skill applies: Validated conventions to migration
```

---

## Examples by Project Type

These are sketches of the kind of result the detection gives, not its exact output: field names such as `localFiles` are illustrative. Run `detect-conventions.js` to see the real fields.

### Next.js + next-intl + Remote Host

```json
{
  "namespace": { "pattern": "Module.Component.key", "separator": "dot", "depth": 3 },
  "hookUsage": { "primary": "direct", "subComponents": "prop-drilling" },
  "storage": { "type": "remote", "provider": "gcs", "localFiles": false },
  "schemas": { "detected": true, "library": "zod", "pattern": "factory-function" }
}
```

### React + react-i18next + Local JSON

```json
{
  "namespace": { "pattern": "flat", "separator": "dot", "depth": 2 },
  "hookUsage": { "primary": "direct", "subComponents": "direct" },
  "storage": { "type": "local", "localFiles": true },
  "schemas": { "detected": false }
}
```
