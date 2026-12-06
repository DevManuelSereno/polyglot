# Migrate Guide

How to find what to migrate in a target (Phase 4) and the rules for changing it (Phase 5). Walk the whole list for every target: the categories catch strings a quick scan misses (placeholders with example dates, labels inside shared components).

## Before Phase 4: size the work

1. **Scan** the target for candidates:
   ```bash
   node ${CLAUDE_SKILL_DIR}/scripts/find-hardcoded.js "<target>"
   ```
   It reads the code with regular expressions: it misses texts and reports some that are not texts. It feeds the checklist below and does not replace it.
2. **Calibrate before estimating.** A first count usually comes out well below the real one (1.5 to 2.5 times in the cases this rule comes from): shared components, validation messages and enum labels are found late. Take one representative screen through the whole checklist, compare its real count with the scan, and apply that ratio. Present the result as an estimate.
3. **Split** large targets into one module or screen at a time: finish, verify and report each before the next.

## Phase 4: Identify

Run each check on the target's files, then on the shared components it imports. Record each finding with its file and line and a proposed decision; apply only after the user agrees.

### 1. Hardcoded text

Labels, placeholders, error and empty-state messages, `aria-label`/`title`/`alt`, tooltips, buttons, toast titles **and** descriptions, modal titles, table headers, summary cards.

- **Placeholders with example data**: an example name or plate can stay; an example **date** in one order (`15/12/2025`) must not — see [patterns.md](patterns.md#date-input-fields).
- **Fallbacks that hide missing keys**: `t("x") || "Text"`, `t.has(k) ? t(k) : "Text"` with a hardcoded language.
- **Enum values shown as text**: `` t(`status.${value}`) `` needs a key for every value the API can send, including legacy codes still in the data.

Exclude: constants, logs, identifiers, CSS classes, data attributes, API field names (`sort: "Title"`), brand and product names, native names of languages in a language picker.

### 2. Where the file came from

Before proposing any change to a file, check whether it is a **copy** of another project or of a UI library (vendored component, design-system copy, generated code):

- the linter/formatter ignore list (`biome.json`, `.eslintignore`, `.prettierignore`);
- the file's git history (`git log --follow --format='%h %s' -- <file>`): added in one "copy"/"port" commit, never edited;
- a project document that lists copied files or divergences.

For a copy, editing it is a **divergence from its source**: propose it as a decision (edit and record the divergence, or ask the source's owners to accept the text by prop) — never as a routine fix. Do this check during identification, not when applying.

### 3. Labels passed by prop

A component with label props and defaults in one language (`labels = { toggle: "Toggle menu" }`) is translated only if **every** consumer passes **every** label. For each such component the target renders, compare the props it accepts with what the consumer passes; a missing one leaves the default on screen.

### 4. Validation messages

For each schema (Zod, Yup…) in the target, list the rules and what each shows on screen:

- **Library default messages** leak in the library's language: `.max()`, `.email()`, `.refine()` or `.regex()` without a message, `invalid_type`. Check whether the field already prevents the rule from failing (`maxLength`, a select with fixed options, a numeric input): then the message never shows.
- **Fixed messages** in the source language (`.min(1, "Name is required")`).
- **What the error component does**: many forms replace some rules with a generic text (e.g. every `too_small` becomes "Fill in the required fields") and show others as they are. Read the error component to know which.

Then decide per rule (see Rule 3 below): a message that reaches the screen needs a key; one that never does is removed, not migrated.

### 5. Numbers, dates and currency

- `toFixed(n)` shown to users: always a dot as decimal separator (`1234.50 km` in Portuguese).
- `String(n)` / template literals with numbers: no grouping, dot decimals.
- `toLocaleString("pt-BR")`, `Intl.NumberFormat("en-US")`, `toLocaleDateString` with a **fixed** locale, or with none (uses the browser's language, not the app's).
- Currency: the locale formats the number; the currency code stays whatever the data says.

Use the current locale (see [patterns.md](patterns.md#formatting-dates-numbers-currencies) for `useFormatter` and its time-zone prerequisite). `toFixed` used only to build a value sent to an API is not user-facing — leave it.

### 6. Date input fields

A text field where users type a date must follow the locale's order for the mask, the parsing and the placeholder, and must reject impossible dates. A field that displays with the locale but parses as day/month (or a mask fixed to `dd/mm/yyyy`) breaks in `en-US`. See [patterns.md](patterns.md#date-input-fields).

### 7. Locale codes passed to libraries

Routing locales are often lowercase (`pt-br`), while date pickers, `date-fns`, `dayjs`, phone inputs and similar libraries key their locale maps by BCP 47 casing (`pt-BR`) or by language only (`pt`). A lookup like `locales[locale]` silently falls back to English. Look for maps keyed by locale codes and normalize first:

```ts
const tag = new Intl.Locale(locale); // "pt-br" → language "pt", region "BR"
const key = tag.region ? `${tag.language}-${tag.region}` : tag.language; // "pt-BR"
const candidates = [key, tag.language]; // try the full tag, then the language
```

### 8. Shared components the target imports

Follow the target's imports into shared folders (`components/`, `ui/`, `lib/`) and run checks 1–7 on what it renders: a file upload, a date picker, a phone field. Orphan keys in the target's namespace often point to text that moved into such a component.

Text in a shared component goes to the shared namespace (e.g. `Common.fileUpload.*`), not to the target's — and changes every screen that uses it; say so.

### 9. Text outside JSX

The scan of the screen markup does not see: constants and maps (`STATUS_LABELS`), column definitions, schema files, toast and error helpers, `document.title` and route metadata, `window.confirm`, e-mail or PDF templates, chart legends, export headers, text inside SVG files, and messages built in the API layer.

A module-level constant cannot call a hook. Keep keys in the constant and translate where it is rendered, or turn it into a function that receives the translator.

### 10. Where a text is wired and where it appears

A key replaced in the code is not yet a translated screen. For each text, follow it to the place it renders:

- a label passed down through props may be overridden by the receiving component;
- a value computed at module load keeps the first language;
- a memo or a column list without the translator in its dependencies keeps the previous language after a switch;
- text that comes from the API or the database is not fixed by a catalog key.

### 11. Saved data

Text stored in the language of whoever created it (a default name for a new record, a saved status label) stays in that language for everyone. Do not change what is written without a decision from the user: resolve it **when reading** (map the stored type or code to a key) and leave stored values, identifiers and operators as they are. A default label saved before the migration may need both: show the translation when the stored text equals a known default, the stored text otherwise.

### 12. Sentences built from pieces

`t("deleted") + " " + name + " " + t("success")`, a word inserted into a template, or one sentence for each fragment forces one word order and one gender on every language. Write one full message per variant (`select` or one key per case), with placeholders for the data. Choosing text by testing a locale prefix (`locale.startsWith("pt") ? … : …`) is a sign that a key is missing.

## Preview and what was left out

Before applying, show the findings with a proposed decision each. After applying, report the texts **left unchanged**, each with its reason (brand name, copied file, belongs to the API, waits for a decision), and what was not verified. An omission that is not listed reads as done.

## Impact beyond the file

Check before applying; each one has broken a migration:

| Area | Check |
|------|-------|
| Internal links and redirects | With locale routing, `<Link>`, `router.push`, `redirect` and hardcoded paths need the library's localized navigation |
| `pathname` comparisons | The active menu item, guards and analytics that compare `pathname` now see a locale prefix |
| Consumers that are not screens | Exports, e-mails, logs read by other systems, API payloads and saved filters that used the displayed text |
| Tests | Mocks of the i18n library ([Rule 4](#rule-4-tests-that-mock-the-i18n-library)), assertions on text, end-to-end selectors by text, snapshots |
| While the migration is partial | Which language shows for a key not translated yet, and whether the screen mixes languages |
| SVG and images with text | Text drawn in an image is not translated by a key |
| Rich text | A sentence with a link or bold word stays one message (`t.rich`, `<Trans>`) |

## Phase 5: Rules

The Migrate scope rules still hold (no refactors, no logic changes, no unrelated lines). These are the explicit exceptions and clarifications.

### Rule 1: The new key carries the original text

The value of a new key in the source locale is **exactly** the text that was on screen — same capitalization, punctuation and wording, typos included. Fixing a typo, unifying capitalization ("Total de Pedidos" vs "Total de pedidos") or improving wording is a separate decision: list it as a suggestion, apply only with approval.

For the other locales, see Translate (Phase 6): until translated, they hold the source text and go into the pending-translation report.

### Rule 2: Schema factories are allowed

Moving a schema to a factory that receives the translator — `export const createOrderSchema = (t) => z.object({…})` — changes its type and its call sites. That is **allowed in Migrate** when a validation message must be translated (Rule 3), as the minimum change:

- keep the original schema's shape and rules; only messages change;
- export the inferred type from the factory's return (`type OrderForm = z.infer<ReturnType<typeof createOrderSchema>>`);
- at call sites, build it once per translator (`useMemo(() => createOrderSchema(t), [t])`);
- give `t` a narrow type (the keys it may receive) when the project's translator type is strict;
- schemas that only validate API payloads stay as they are.

### Rule 3: Migrate a validation message only if it reaches the screen

From check 4:

| The message… | Action |
|---|---|
| reaches the screen as written (regex, `refine`, `.email()`, a max the field does not prevent) | Key + factory (Rule 2) |
| comes from the library default and reaches the screen | Add a message with a key — the default leaks the library's language |
| is replaced by the error component's generic text | Remove the fixed message (dead text); behavior unchanged |
| belongs to a rule the field already prevents (`maxLength`, fixed options) | Leave it; note it |

The same project can need both outcomes in different forms; decide per rule, not per project.

### Rule 4: Tests that mock the i18n library

When a test mocks the library with a map of labels (`vi.mock("next-intl", …)` returning `{ "Page.title": "Orders" }`), turning a hardcoded string into a key makes the test fail or, worse, pass while asserting the old text. Search the target's tests for such mocks and add the new keys with their source text. Tests never validate keys (they do not read the catalog): validation is `validate-keys.js`. A mock of the translation hook also needs what the migrated code starts calling (`t.has`, `useLocale`), or the test fails with "is not a function".

### Rule 5: Keep the translation file as it is formatted

Edit translation files in place. Keep the indentation, line endings, key order, escaping style and final newline: do not read a file and write it back through a serializer, which turns a ten-line change into a whole-file diff. New keys go next to their siblings.

### Environment traps

- **Next.js dev server after moving routes** (for example into `app/[locale]/`): type errors or old routes can come from stale files under `.next`. Stop the server and remove the `.next` folder before debugging the code.
- **Moving routes on a public site**: capture the pages with `seo-snapshot.js` before the move and compare after it ([seo.md](seo.md#before-and-after-a-change)). The build does not fail when an `og:image` or a `canonical` is lost: on a real Next.js 16 build, moving the pages and leaving `opengraph-image` behind dropped every `og:image` and `twitter:image` tag with no error.
- **Locale cookie**: in next-intl 4 `NEXT_LOCALE` is a session cookie by default and an old value can win over the browser's language. To test detection, clear it or use a private window; to keep the choice, set `localeCookie.maxAge`.
- **Moving files**: use `git mv` so the history follows. A change of letter case only (`pt-br` → `pt-BR`) is not noticed on case-insensitive file systems: rename in two steps.
