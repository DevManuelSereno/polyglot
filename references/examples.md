# i18n Examples

Before/after patterns for next-intl and react-i18next, the two libraries tested in this version, and for common scenarios. The two syntaxes differ (`{name}` in next-intl and ICU, `{{name}}` in react-i18next): each example says which one it shows.

## Library Setup Patterns

### next-intl
```tsx
import { useTranslations } from 'next-intl';
const t = useTranslations('namespace');
<h1>{t('key')}</h1>
```

### react-i18next
```tsx
import { useTranslation } from 'react-i18next';
const { t } = useTranslation('namespace');
<h1>{t('key')}</h1>
```

### Not tested in this version

These libraries are detected, but the skill's guides and recipes for them were not run. The snippets are starting points: check them against the library's documentation, and tell the user they were not built or run here. A contribution that tests one on a real build can move it up (see "Adding support for a library" in the README).

**vue-i18n**
```vue
<template>
  <h1>{{ $t('namespace.key') }}</h1>
</template>
```

**react-intl**
```tsx
import { useIntl } from 'react-intl';
const intl = useIntl();
<h1>{intl.formatMessage({ id: 'namespace.key' })}</h1>
```

## Migration Patterns

### Simple String
```tsx
// Before
<button>Save changes</button>

// After
<button>{t('actions.save')}</button>

// Translation
{ "actions": { "save": "Save changes" } }
```

### Interpolation
```tsx
// Before — WRONG: concatenation breaks translation order
<p>Hello, {user.name}! Welcome back.</p>

// After — RIGHT: whole sentence is one key
<p>{t('greeting', { name: user.name })}</p>

// Translation (next-intl, ICU)
{ "greeting": "Hello, {name}! Welcome back." }

// Translation (react-i18next)
{ "greeting": "Hello, {{name}}! Welcome back." }
```

**Good/Bad:**
- **Bad**: `t('hello') + user.name + t('welcome')` — translator can't reorder
- **Good**: `t('greeting', { name })` — translator controls word order

### Pluralization
```tsx
// Before — WRONG: breaks for Arabic, Polish, Russian
<span>{count === 1 ? '1 item' : `${count} items`}</span>

// After — RIGHT: library handles all plural forms
<span>{t('items', { count })}</span>

// Translation (i18next)
{ "items_one": "{{count}} item", "items_other": "{{count}} items" }

// Translation (ICU)
{ "items": "{count, plural, one {# item} other {# items}}" }
```

**Good/Bad:**
- **Bad**: `count === 1 ? t('one') : t('other')` — fails for languages with 3+ plural forms
- **Good**: `t('items', { count })` — library handles all locale rules

### Attributes
```tsx
// Before
<input placeholder="Enter your email" aria-label="Email field" />

// After
<input placeholder={t('form.emailPlaceholder')} aria-label={t('form.emailAriaLabel')} />
```

### Conditional Text
```tsx
// Before
{show ? 'Show more' : 'Show less'}

// After
{show ? t('actions.showMore') : t('actions.showLess')}
```

### Rich Text
```tsx
// Before
<p>Click <a href="/help">here</a> for help</p>

// After (next-intl)
<p>{t.rich('helpLink', { link: (chunks) => <a href="/help">{chunks}</a> })}</p>

// After (react-i18next)
<p><Trans i18nKey="helpLink" components={{ link: <a href="/help" /> }} /></p>

// Translation (the same in both)
{ "helpLink": "Click <link>here</link> for help" }
```

**Good/Bad:**
- **Bad**: `<p>{t('click')} <a>{t('here')}</a> {t('forHelp')}</p>` — sentence split into 3 keys
- **Good**: `t.rich('helpLink', { link })` (next-intl) or `<Trans>` (react-i18next) — translator sees full sentence

### Date/Number Formatting
```tsx
// Before — WRONG: hardcoded format
<p>Created on {new Date().toLocaleDateString('en-US')}</p>
<p>Price: ${price.toFixed(2)}</p>

// After — RIGHT: use library formatter (next-intl, `useFormatter`; with react-i18next see patterns.md)
<p>{t('createdDate', { date: formatter.dateTime(createdAt) })}</p>
<p>{t('price', { amount: formatter.number(price, { style: 'currency', currency: 'USD' }) })}</p>
```

With react-i18next, see [patterns.md](patterns.md#formatting-dates-numbers-currencies).

**Good/Bad:**
- **Bad**: `toLocaleDateString('en-US')` — hardcoded locale
- **Good**: `formatter.dateTime(date)` — uses user's locale

## Key Naming

**Good:**
- `profile.header.title` — clear hierarchy
- `settings.form.emailLabel` — context + purpose
- `billing.invoice.emptyState` — feature + entity + state

**Bad:**
- `title` — too generic, collides everywhere
- `headerText` — vague, what header?
- `page.content.section.label.text` — over-nested, 5 levels deep

## Complete Migration Example

**Before:**
```tsx
// src/components/Settings.tsx
export default function SettingsPage() {
  return (
    <div>
      <h1>Settings</h1>
      <p>Configure your preferences</p>
      <form>
        <label>Language</label>
        <select>
          <option>English</option>
          <option>Portuguese</option>
        </select>
        <button>Save changes</button>
      </form>
    </div>
  );
}
```

**After:**
```tsx
// src/components/Settings.tsx
import { useTranslations } from 'next-intl';

export default function SettingsPage() {
  const t = useTranslations('settings');
  return (
    <div>
      <h1>{t('header.title')}</h1>
      <p>{t('header.subtitle')}</p>
      <form>
        <label>{t('form.languageLabel')}</label>
        <select>
          <option>{t('form.langEnglish')}</option>
          <option>{t('form.langPortuguese')}</option>
        </select>
        <button>{t('form.saveButton')}</button>
      </form>
    </div>
  );
}
```

**Translation file (messages/en.json):**
```json
{
  "settings": {
    "header": {
      "title": "Settings",
      "subtitle": "Configure your preferences"
    },
    "form": {
      "languageLabel": "Language",
      "langEnglish": "English",
      "langPortuguese": "Portuguese",
      "saveButton": "Save changes"
    }
  }
}
```

**Response:**
```
Mode: migrate

Files changed:
- src/components/Settings.tsx
- messages/en.json

Changes:
- migrated 7 strings to t() calls
- added: [settings.header.title, settings.header.subtitle, settings.form.languageLabel, settings.form.langEnglish, settings.form.langPortuguese, settings.form.saveButton]
- namespace: settings

Validation: ✓ passed
```

## Refactor Example

**Scenario:** Rename namespace `faturas` → `invoices` across the codebase

**Before:**
```tsx
// src/components/InvoiceDetails.tsx
const t = useTranslations('faturas');
<h1>{t('faturas.titulo')}</h1>
<p>{t('faturas.mensagem')}</p>
```

**Impact Analysis:**
```
## Impact Analysis

**Target**: `faturas.*` → `invoices.*`

**Found 12 usages across 4 files:**
- src/components/InvoiceDetails.tsx (2 usages)
- src/components/InvoiceCard.tsx (3 usages)
- src/shared/hooks/useInvoiceStatus.ts (1 usage)
- src/pages/InvoiceList.tsx (6 usages)

**Cross-module dependencies:**
- src/shared/hooks/useInvoiceStatus.ts (imported by 3 other modules)

**Risk level:** MEDIUM (shared hook affected)

**Confidence:** High
```

**Preview:**
```
## Preview

**Files to change (4 total):**

### src/components/InvoiceDetails.tsx
```diff
- const t = useTranslations('faturas');
+ const t = useTranslations('invoices');

- <h1>{t('faturas.titulo')}</h1>
+ <h1>{t('invoices.titulo')}</h1>

- <p>{t('faturas.mensagem')}</p>
+ <p>{t('invoices.mensagem')}</p>
```

### src/components/InvoiceCard.tsx
...

**Translation keys to rename:**
- `faturas.titulo` → `invoices.titulo`
- `faturas.mensagem` → `invoices.mensagem`
- `faturas.botaoPagar` → `invoices.botaoPagar`

**Apply these changes? [y/N]**
```

**After (user confirms):**
```tsx
// src/components/InvoiceDetails.tsx
const t = useTranslations('invoices');
<h1>{t('invoices.titulo')}</h1>
<p>{t('invoices.mensagem')}</p>
```

**Response:**
```
Mode: refactor

Files changed:
- src/components/InvoiceDetails.tsx
- src/components/InvoiceCard.tsx
- src/shared/hooks/useInvoiceStatus.ts
- src/pages/InvoiceList.tsx

Changes:
- renamed 3 keys across 4 files
- namespace: faturas → invoices

Validation: ✓ passed (0 orphaned references)
```
