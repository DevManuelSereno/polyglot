# i18n Patterns Reference

## String Interpolation

When a hardcoded string contains dynamic values, never concatenate — use the interpolation mechanism of the detected i18n library.

**Detect the interpolation pattern** from the reference module or translation files:
- ICU / named: `"Hello, {name}"` → `t('greeting', { name })`
- Positional: `"Hello, %s"` → `t('greeting', name)` (avoid if ICU is available)
- Template: `` `Hello, ${name}` `` → must be converted to interpolation

**Rules:**
- Never split a sentence into multiple `t()` calls joined by concatenation.
- If the reference module uses ICU MessageFormat, follow it exactly.
- If interpolation is used in the reference module, replicate the same variable naming style.
- Watch for implicit concatenation in JSX: `<p>Hello, {user.name}</p>` is interpolation, not two strings.

**Good/Bad:**
- **Bad**: `t('hello') + ' ' + user.name + ' ' + t('welcome')` — translator can't reorder words
- **Good**: `t('greeting', { name: user.name })` — translator controls full sentence structure

## Pluralization

When a string changes based on a count, use the pluralization mechanism detected in the project.

**Detect the pluralization pattern** from translation files or the reference module:
- **ICU MessageFormat**: `"You have {count, plural, one {# item} other {# items}}"`
- **Key suffix**: `items.one`, `items.other` (or `items_singular`, `items_plural`)
- **Object form** (i18next): `{ "items_one": "{{count}} item", "items_other": "{{count}} items" }`, one key per category of each language (`_zero`, `_two`, `_few`, `_many` where it has them), called as `t('items', { count })`. With the `i18next-icu` plugin, use ICU

**Rules:**
- Never use `count === 1 ? t('singular') : t('plural')` in code — this breaks for languages with complex plural rules (Arabic has 6 forms, Polish has 3, Russian has 3).
- Always delegate plural logic to the i18n library.
- If the reference module has pluralized keys, replicate the exact same pattern.

**Categories by language** (cardinal numbers, as `new Intl.PluralRules(locale)` reports them on Node 24):

| Languages | Categories | Test with |
|-----------|-----------|-----------|
| ja, ko, zh | other | 0, 1, 2 |
| en, de, tr | one, other | 0, 1, 2 |
| hi | one (0 and 1), other | 0, 1, 2 |
| pt-BR, fr | one (0 and 1), many (millions), other | 0, 1, 2, 1000000 |
| es, it, pt-PT | one, many (millions), other | 0, 1, 2, 1000000 |
| he | one, two, other | 1, 2, 3 |
| ru | one (1, 21), few (2, 3), many (0, 5, 11), other (fractions) | 1, 2, 5, 11, 21, 1.5 |
| pl | one (1), few (2, 3), many (0, 5, 21), other (fractions) | 1, 2, 5, 21, 1.5 |
| ar | zero, one, two, few, many, other | 0, 1, 2, 5, 11, 100 |

Test each message with a count from every category of that language: a missing form only shows with the right number.

`validate-keys.js` does part of this: a missing `_other` is an error, and any other category the language has is a warning (`"items" has no plural form for one`). It leaves out `many` in es, fr, it, pt and ca on purpose, because there it only covers millions. Add that form when the text changes for them (the noun takes "de" after millions: `1 000 000 de tareas`) and test with `1000000`; otherwise `other` is used.

**Plural categories differ per locale — check zero.** The CLDR rules decide which category a number falls in, and they are not the same everywhere: in English `0` is `other` ("0 files"), in Portuguese and French `0` is `one` ("0 arquivo"). When replacing `` `${n} files` `` with a plural message:
- Compare with the old text for `0`, `1` and `2` in each locale.
- If the old text used the plural for zero, add an exact match in the locales where `0` is `one`: `{count, plural, =0 {# arquivos} one {# arquivo} other {# arquivos}}`.
- With i18next suffix keys, add a `_zero` key: when `count` is `0` and `items_zero` exists, i18next uses it instead of the language's plural form, in any language (`"items_zero": "nenhum item", "items_one": "{{count}} item", "items_other": "{{count}} itens"`). It is the counterpart of `=0` in ICU. `validate-keys.js` accepts it.
- Check with `new Intl.PluralRules(locale).select(0)`.

**Good/Bad:**
- **Bad**: `count === 1 ? t('item.one') : t('item.other')` — fails for Arabic, Polish, Russian
- **Good**: `t('items', { count })` — library handles all locale-specific plural rules

## Formatting (Dates, Numbers, Currencies)

When a hardcoded string contains formatted values, use the formatting mechanism of the detected i18n library.

**Detect the formatting pattern** from the reference module:
- **next-intl**: `useFormatter()` → `formatter.dateTime()`, `formatter.number()`
- **react-intl**: `<FormattedMessage>` with `values` + `Intl` API, or `useIntl().formatDate()`
- **i18next**: custom formatters via `i18next.services.formatter`
- **Native**: `Intl.DateTimeFormat`, `Intl.NumberFormat` wrapped in a helper

**Rules:**
- Do not format dates/numbers inline with `toLocaleDateString()` if the project has a formatting utility.
- Follow the existing formatting pattern from the reference module exactly.
- The locale is always the app's current one (`useLocale()`, the router), never a literal (`"pt-BR"`) and never omitted (that uses the browser's language).
- **Calendar when showing dates**: some locales default to another calendar (`th-TH` Buddhist, `fa-IR` Persian, and the default can change with the runtime's ICU data). When the app means Gregorian dates, set `calendar: "gregory"` in the format options, not only in date inputs.
- **Currency stays with the data**: the reader's locale formats the number and the date; the currency code comes from the value.
- `toFixed(n)` and `String(n)` are not formatting: they always use a dot. Use `Intl.NumberFormat(locale, { minimumFractionDigits: n, maximumFractionDigits: n })`.

### next-intl: `useFormatter` needs a time zone

`useFormatter().dateTime()` uses the `timeZone` configured for next-intl. Without one, next-intl reports `ENVIRONMENT_FALLBACK` and the server and the browser may format the same date in different time zones (hydration mismatches, a different day).

Before recommending `useFormatter` for dates:
1. Check for `timeZone` in `getRequestConfig` (server) **and** in the client provider (`NextIntlClientProvider timeZone=…`).
2. If both are set, use `useFormatter`.
3. If not, either propose configuring it as a **separate step** (it affects every date in the app — not part of migrating one screen), or keep `useLocale()` + `Intl.DateTimeFormat(locale)` / `toLocaleDateString(locale)`, which formats in the browser's time zone as before.
4. Warn about date-only values (`"2025-12-15"`): `new Date("2025-12-15")` is midnight **UTC**, and with a fixed time zone users elsewhere may see the previous or next day. Parse date-only strings as local dates (`new Date(y, m - 1, d)`) or format them with `timeZone: "UTC"`.

Numbers are not affected: `useFormatter().number()` needs no time zone.

**Good/Bad:**
- **Bad**: `new Date().toLocaleDateString('en-US')` — hardcoded locale, ignores user preference
- **Good**: `formatter.dateTime(date)` — uses user's locale automatically

## Date Input Fields

A text field where users **type** a date needs more than a translated label: the mask, the parsing and the placeholder must follow the locale's order, or a user in `en-US` types `12/15/2025` and the field reads month 15.

- **Order and separator from `Intl`**, not from a table: `new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric" }).formatToParts(date)` gives `["month", "day", "year"]` and `/` for `en-US`, `.` for `de-DE`, `/` year-first for `ja-JP`, `. ` with a trailing `.` for `ko-KR`. A new locale then works without code.
- **Latin digits, Gregorian calendar**: build the locale with `new Intl.Locale(locale, { calendar: "gregory", numberingSystem: "latn" })`, so Arabic or Thai locales still produce typeable digits; strip direction marks (`\u200e`, `\u200f`, `\u061c`).
- **Reject impossible dates**: `new Date(2025, 1, 31)` silently becomes March 3. Rebuild the date and compare year, month and day.
- **Display, mask and parse with the same pattern**: a field that displays with `Intl` but parses as day/month breaks in `en-US`.
- **Placeholder from the pattern**, with only the letters translated (e.g. `dd`/`mm`/`yyyy`, `jj`/`mm`/`aaaa` in French) — not a fixed `"dd/mm/yyyy"` key per locale, and not an example date.
- **Store** a locale-independent value (`YYYY-MM-DD`).

A complete implementation, with no dependencies: [examples/date-input/localized-date.ts](../examples/date-input/localized-date.ts) (`dateFieldFormat`, `toFieldText`, `applyMask`, `fromFieldText`, `fieldPlaceholder`).

## Library Locale Maps

Date pickers, `date-fns`, `dayjs`, phone inputs and similar libraries name locales with BCP 47 casing (`pt-BR`) or language only (`pt`), while routing often uses lowercase (`pt-br`). A direct lookup falls back to English without an error.

- **Normalize** with `Intl.Locale`, then try the full tag and the language: `"pt-br"` → `["pt-BR", "pt"]` (`localeLookupKeys` in the date-input example).
- **Load locale data with an explicit import map**, not a template path:

```ts
// Bad: bundlers may not expand it — Turbopack builds without error but ships one locale
const mod = await import(`date-fns/locale/${code}`);

// Good: one chunk per locale, each loaded on demand
const DATE_FNS_LOCALES: Record<string, () => Promise<unknown>> = {
	"pt-BR": () => import("date-fns/locale/pt-BR"),
	"en-US": () => import("date-fns/locale/en-US"),
	es: () => import("date-fns/locale/es"),
};
```

- **Check the build output**: after building, confirm a chunk exists for each locale (search the build folder for a string unique to each locale, such as a month name). A locale missing from the map falls back to the default until it gets a line.

## Missing Keys and Fallbacks

A missing key is not an empty string: next-intl renders `Namespace.key` and logs an error, i18next returns the key. Both are truthy, so these never work:

```tsx
t('title') || 'Settings'                      // the fallback never runs
t('title', { defaultValue: 'Settings' })      // i18next habit; in next-intl the second argument is for message values
t.has('title') ? t('title') : 'Configurações' // hides the missing key behind one language
```

Remove the fallback and add the key to every catalog. When a key is legitimately optional, ask the library:

| Need | next-intl | react-i18next |
|------|-----------|---------------|
| Does the key exist? | `t.has('key')` | `i18n.exists('ns:key')` |
| Fallback text | none per call; fallback messages in the request config | `t('key', { defaultValue })` (the text stays in the code, outside the catalogs) |

### next-intl: a missing key falls back to the default language

By default a key missing in a language shows `Namespace.key` on the page. To show the default language's text instead, merge the default catalog under the requested one in `getRequestConfig`:

```ts
type Messages = { [key: string]: string | Messages };

function merge(base: Messages, override: Messages): Messages {
  const out: Messages = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const current = out[key];
    out[key] = typeof value === 'object' && typeof current === 'object' ? merge(current, value) : value;
  }
  return out;
}

// inside getRequestConfig
const fallback = (await import(`../../messages/${routing.defaultLocale}.json`)).default;
const messages = (await import(`../../messages/${locale}.json`)).default;
return { locale, messages: merge(fallback, messages) };
```

Checked on a build: with a key removed from one language the page showed `TaskList.done`; with the merge it showed the default language's "Mark as done", and the `MISSING_MESSAGE` error of the build was gone. The trade: nobody sees a raw key any more, **and nobody sees a missing translation in production either**. `validate-keys.js` still reports it (`Missing key`), so keep running it. Do not use it to avoid translating.

### Codes that come from an API

`t(`status.${code}`)` works only while every code has a key. Before migrating, list the possible values (types, API docs, schema), add one key per value, keep the old keys when new codes appear, and guard lists that can grow:

```tsx
t.has(`status.${code}`) ? t(`status.${code}`) : code // the raw code, not a text in one language
```

### next-intl: error handling in Client Components

`onError` and `getMessageFallback` set in `getRequestConfig` are **not** inherited by Client Components. To customize both sides, create a client provider that passes them to `NextIntlClientProvider`.

## Rich Text and Inline Components

When a translated string contains markup, links, or inline components, use the mechanism detected in the project.

**Detect the rich text pattern** from the reference module:
- **Component-based**: `<Trans>` (react-i18next, react-intl), `<FormattedMessage>` with JSX children
- **Tag-based**: `"Click <link>here</link>"` → `t('cta', { link: (chunks) => <a href="...">{chunks}</a> })`
- **HTML injection**: `dangerouslySetInnerHTML` with sanitized translations (rare, flag as risk)

**Rules:**
- Never hardcode markup inside a translation key unless the project already does this.
- If the reference module uses `<Trans>` or equivalent, replicate the exact pattern.
- Do not split a rich text sentence into multiple keys.

**Good/Bad:**
- **Bad**: `<p>{t('click')} <a>{t('here')}</a> {t('forHelp')}</p>` — sentence split, translator loses context
- **Good**: `t('helpLink', { link: (chunks) => <a>{chunks}</a> })` — translator sees full sentence

**react-i18next (`<Trans>`)**: the tags are written inside the key's text and the components are passed by name:

```tsx
// "helpLink": "Need help? Read the <link>guide</link>."
<Trans i18nKey="helpLink" components={{ link: <a href="/help" /> }} />
```

- The tags are part of the text, so "a new key carries the original text" holds with them, and the sentence stays whole.
- Named components need react-i18next 11.6.0 or later. Before that, number them: `"Read the <0>guide</0>"` with `components={[<a href="/help" />]}`.
- Every language keeps the same tags: `validate-keys.js` warns when a tag or a link is lost (`tags or links differ`).

## Sub-Component Translation Patterns

Sub-components need special handling to avoid runtime errors like "t is not defined".

### Pattern A: Direct Hook Access (Client Components)

```tsx
// ChildComponent.tsx — standalone client component
import { useTranslations } from 'next-intl';

export default function ChildComponent() {
  const t = useTranslations('namespace');
  return <h1>{t('title')}</h1>;
}
```

**When to use**: Component is a client component with direct access to the hook.

### Pattern B: Prop Drilling (Server Components / Shared Components)

```tsx
// Parent.tsx
import { useTranslations } from 'next-intl';
import ChildComponent from './ChildComponent';

export default function Parent() {
  const t = useTranslations('namespace');
  return <ChildComponent t={t} />;
}

// ChildComponent.tsx
type Props = { t: any };

export default function ChildComponent({ t }: Props) {
  return <h1>{t('title')}</h1>;
}
```

**When to use**: 
- Sub-component is shared across multiple parents
- Sub-component is a server component (cannot use hooks)
- Project convention requires prop drilling

**Rules:**
- If detected convention says "prop-drilling", ALWAYS pass `t` as prop
- Never call `useTranslations()` in sub-components if project uses prop drilling
- Type the `t` prop appropriately (usually `any` or the specific type from your library)

### Pattern C: Context-Based (Advanced)

```tsx
// i18n-context.tsx
import { createContext, useContext } from 'react';
import { useTranslations } from 'next-intl';

const I18nContext = createContext<any>(null);

export function I18nProvider({ children, namespace }: { children: React.ReactNode; namespace: string }) {
  const t = useTranslations(namespace);
  return <I18nContext.Provider value={t}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const t = useContext(I18nContext);
  if (!t) throw new Error('useI18n must be used within I18nProvider');
  return t;
}

// ChildComponent.tsx
import { useI18n } from './i18n-context';

export default function ChildComponent() {
  const t = useI18n();
  return <h1>{t('title')}</h1>;
}
```

**When to use**: Deep component trees where prop drilling becomes cumbersome.

### Detection Rules

The `detect-conventions.js` script automatically detects which pattern your project uses:

- If 70%+ of sub-components receive `t` as prop → **Pattern B**
- If 70%+ of sub-components call hook directly → **Pattern A**
- If project has i18n context → **Pattern C**

**ALWAYS validate detected pattern with user before applying.**

## Zod Schema i18n Pattern

When using Zod schemas with i18n, follow the detected pattern.

### Factory Function Pattern (Recommended)

```tsx
// schemas/contact.ts
import { z } from 'zod';

export const createContactSchema = (t: any) =>
  z.object({
    name: z.string().min(1, t('schema.name.required')),
    email: z.string().email(t('schema.email.invalid')),
    website: z.string().url(t('schema.website.invalid')).optional(),
  });

// component.tsx
import { useTranslations } from 'next-intl';
import { createContactSchema } from '@/schemas/contact';

export default function ContactForm() {
  const t = useTranslations('contact');
  const schema = createContactSchema(t);
  
  // Use schema with react-hook-form, formik, etc.
}
```

In Migrate, only messages that reach the screen justify the factory; dead messages are removed instead. See [migrate.md](migrate.md#rule-3-migrate-a-validation-message-only-if-it-reaches-the-screen).

**Rules:**
- Schemas MUST receive `t` as parameter (never call hook directly in schema file)
- Validation messages use full key path: `t('schema.field.rule')`
- Schema files are separate from component files
- Export factory function, not schema instance

### Inline Pattern (Less Common)

```tsx
// component.tsx
import { z } from 'zod';
import { useTranslations } from 'next-intl';

export default function MyForm() {
  const t = useTranslations('form');
  
  const schema = z.object({
    name: z.string().min(1, t('name.required')),
  });
}
```

**When to use**: Simple forms with few fields, schema not reused.

### Detection

The `detect-conventions.js` script detects:
- If schemas use factory functions → apply factory pattern
- If schemas use inline `t()` → apply inline pattern
- If no schemas detected → skip this section

**Good/Bad:**
- **Bad**: Schema file imports `useTranslations` directly (breaks server components)
- **Good**: Schema receives `t` as parameter (works everywhere)

## JSX Contexts

Strings appear in different positions in JSX. Each has specific handling:

| Context | Example | Handling |
|---------|---------|----------|
| Text content | `<p>Hello</p>` | Replace text with `{t('key')}` |
| Attribute | `<input placeholder="Name" />` | Replace value with `{t('key')}` |
| Attribute (string) | `<img alt="Logo" />` | Replace value with `{t('key')}` |
| Conditional text | `{show ? 'Yes' : 'No'}` | Replace each branch: `{show ? t('yes') : t('no')}` |
| Template literal | `` `Hello ${name}` `` | Convert to interpolation: `t('greeting', { name })` |
| Object value | `{ label: 'Save' }` | Replace value: `{ label: t('save') }` |
| Nested JSX | `<p>Click <b>here</b></p>` | See Rich Text section |

**Rules:**
- Migrate all user-visible strings regardless of context.
- Do not skip aria-labels, titles, or placeholders — they are user-visible.
- Exclude: CSS class names, data attributes, event handler names, non-visible debug strings.

## Large Files Strategy (Migrate mode only)

When a module has many hardcoded strings (20+):

1. Count total hardcoded strings in the target module.
2. If more than 20, propose batching by logical section (e.g., header, form, footer).
3. Ask the user if they want all strings migrated or a specific subset.
4. Process one batch at a time.

**Rules:**
- Do not silently skip strings. If a string is not migrated, note it in the response.
- If a module is too large to analyze in one pass, say so and propose a strategy.
