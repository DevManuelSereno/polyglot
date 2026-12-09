# i18n Create Guide

When a project has no i18n, follow this guide to create it from scratch.

## Philosophy

**Opinionated defaults beat endless configuration.** We recommend one library per framework based on ecosystem maturity, DX, and maintenance status. If the user has a strong preference, respect it — but lead with a clear recommendation.

## Step 1: Recommend Library

Based on the project's framework, recommend the best library:

| Framework | Recommended Library | Why | Status in this version |
|-----------|---------------------|-----|------------------------|
| Next.js (App Router) | next-intl | Native integration, file-based routing, RSC support | Tested |
| Next.js (Pages Router) | react-i18next | Flexible, works with any setup | Not tested |
| React (Vite) | react-i18next | Most popular, great ecosystem, TypeScript-first | Tested |
| React (CRA) | react-i18next | Same as Vite | Not tested |
| Vue 3 | vue-i18n | Official Vue i18n solution, maintained by Vue team | Not tested |
| Vue 2 | vue-i18n | Official Vue i18n solution | Not tested |
| Angular | @angular/localize | Official Angular solution, built-in extraction | Not tested |
| Svelte/SvelteKit | svelte-i18n | Native Svelte integration, reactive stores | Not tested |
| Any (universal) | i18next | Framework-agnostic, powerful plugin system | Not tested |

**Decision rule**: If the framework has an official i18n solution, use it. Otherwise, use react-i18next (React) or i18next (universal).

Ask the user to confirm before proceeding. If they disagree, respect their choice.

**What was tested**: in this version only next-intl (App Router) and react-i18next (React with Vite) were built and run. For a row marked "Not tested", recommend the library as usual, but say that the guide for it was not run. The snippets for vue-i18n, svelte-i18n, Angular and i18next on its own are starting points: they were not built or run. A project with no framework (plain HTML and JavaScript) has no recipe here: say so to the user instead of adapting a recipe made for another framework.

## Step 2: Install Dependencies

Run the appropriate install command:

```bash
# next-intl
npm install next-intl

# react-i18next
npm install react-i18next i18next

# vue-i18n
npm install vue-i18n

# @angular/localize
ng add @angular/localize

# svelte-i18n
npm install svelte-i18n

# i18next (universal)
npm install i18next
```

**Rule**: Use the project's existing package manager (npm, yarn, pnpm, bun). Detect from lockfile.

## Step 3: Create Config File

Create the i18n configuration file based on the library:

### next-intl (v4, App Router with locale in the URL)

Check the installed versions first; the file names below assume Next.js 16 (`proxy.ts`; Next.js 15 and earlier call the same file `middleware.ts`). Without a `src/` folder, drop the `src/` prefix.

```ts
// src/i18n/routing.ts
import { defineRouting } from 'next-intl/routing';

export const routing = defineRouting({
  locales: ['en', 'pt'],
  defaultLocale: 'en',
});
```

```ts
// src/i18n/request.ts
import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';
import { routing } from './routing';

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;

  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
```

```ts
// src/i18n/navigation.ts
import { createNavigation } from 'next-intl/navigation';
import { routing } from './routing';

export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing);
```

```ts
// src/proxy.ts
import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';

export default createMiddleware(routing);

export const config = {
  // Skips API, internals, files with a dot and metadata routes that have no extension
  matcher: '/((?!api|_next|_vercel|(?:opengraph-image|twitter-image|icon|apple-icon)$|.*\\..*).*)',
};
```

```ts
// next.config.ts
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const nextConfig: NextConfig = {};

export default createNextIntlPlugin()(nextConfig);
```

Rules for this setup:
- Use `Link`, `redirect` and `useRouter` from `@/i18n/navigation`, not from `next/link` or `next/navigation`, or internal links lose the locale
- Call `setRequestLocale(locale)` in **every** layout and page under `[locale]`, before any translation call, or the route stops being static
- The proxy remembers the chosen language in a cookie: clear it before testing the default language at `/`

### react-i18next

**ESM (modern projects):**
```ts
// src/i18n.ts
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import pt from './locales/pt.json';

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    pt: { translation: pt },
  },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

export default i18n;
```

Always set `fallbackLng` to the main language: since i18next 27 it is `false` by default, and a missing or empty translation would show the key. TypeScript needs `"resolveJsonModule": true` to import the JSON files.

Plurals use key suffixes, with the categories of each language (`item_one`, `item_other`, `_few`, `_many`…), and variables use `{{name}}`.

**Language code**: the template says `pt`; when the language has a region, use `pt-BR` and use the same code in the file name, the `resources` key, `lng` and `<html lang>`. i18next looks a regional code up in the language-only resources (checked with i18next 27.2.11: `lng: 'pt-BR'` with `pt` resources translates), but not the other way round (`lng: 'pt'` with `pt-BR` resources shows `fallbackLng`). With next-intl, `locales` and the names of the files in `messages/` must be the same codes.

**CommonJS (older projects):**
```ts
// src/i18n.ts
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: require('./locales/en.json') },
    pt: { translation: require('./locales/pt.json') },
  },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

export default i18n;
```

### vue-i18n

> **Not tested in this version.** A starting point: check it against the library's documentation, and say that it was not built or run here.

**ESM (modern projects):**
```ts
// src/i18n.ts
import { createI18n } from 'vue-i18n';
import en from './locales/en.json';
import pt from './locales/pt.json';

const i18n = createI18n({
  locale: 'en',
  fallbackLocale: 'en',
  messages: { en, pt },
});

export default i18n;
```

**CommonJS (older projects):**
```ts
// src/i18n.ts
import { createI18n } from 'vue-i18n';

const i18n = createI18n({
  locale: 'en',
  fallbackLocale: 'en',
  messages: {
    en: require('./locales/en.json'),
    pt: require('./locales/pt.json'),
  },
});

export default i18n;
```

### svelte-i18n

> **Not tested in this version.** A starting point: check it against the library's documentation, and say that it was not built or run here.

```ts
// src/i18n.ts
import { register, init } from 'svelte-i18n';

register('en', () => import('./locales/en.json'));
register('pt', () => import('./locales/pt.json'));

init({
  fallbackLocale: 'en',
  initialLocale: 'en',
});
```

## Step 4: Create Translation File Structure

Create the directory structure and initial files:

```
locales/
├── en.json
└── pt.json
```

### en.json

```json
{
  "common": {
    "save": "Save",
    "cancel": "Cancel",
    "delete": "Delete",
    "edit": "Edit",
    "loading": "Loading...",
    "error": "An error occurred"
  }
}
```

### pt.json

```json
{
  "common": {
    "save": "Salvar",
    "cancel": "Cancelar",
    "delete": "Excluir",
    "edit": "Editar",
    "loading": "Carregando...",
    "error": "Ocorreu um erro"
  }
}
```

For next-intl the folder is `messages/` (`messages/en.json`, `messages/pt.json`).

**Rule**: Start with a `common` namespace for shared UI strings. Add feature-specific namespaces as the app grows.

## Step 5: Add Provider to App Root

Wrap the app with the i18n provider:

### next-intl (App Router)

```tsx
// src/app/[locale]/layout.tsx
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
```

This layout replaces `app/layout.tsx`: move the pages into `app/[locale]/`. Metadata files that must follow each page (`opengraph-image`, `twitter-image`) move with them, or the pages lose the tag without any build error.

#### SEO for a public site (next-intl)

Skip it for an app behind a login or a client-rendered SPA ([seo.md](seo.md)). For a site meant to be indexed, capture the pages with [seo-snapshot.js](seo.md#before-and-after-a-change) **before** moving anything, then apply this and compare. The checklist is [seo.md](seo.md); this is how to get there in next-intl. Built and served with Next.js 16.5.0 and next-intl 4.16.3; check the installed versions.

1. **One source of `hreflang`.** The middleware sends a `Link` header with `hreflang` by default, and its `x-default` points to `/`, which redirects. Turn it off and publish the tags from the metadata (`alternateLinks` is documented in next-intl's routing configuration). The same file can turn off detection by `Accept-Language` and cookie, so the URL alone decides the language (`/` still redirects to the default language):

```ts
// src/i18n/routing.ts
export const routing = defineRouting({
  locales: ['en', 'pt-BR'],
  defaultLocale: 'en',
  alternateLinks: false,
  localeDetection: false,
});
```

2. **One helper for what a page publishes.** A page's `openGraph` replaces the layout's instead of merging with it (Next.js metadata merges shallowly), so build it whole in one place and call it from every page:

```ts
// src/i18n/seo.ts
import type { Metadata } from 'next';
import { getPathname } from './navigation';
import { routing } from './routing';

export const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://example.com';

/** `href` is the page without a locale: '/about' */
export function alternatesFor(locale: string, href: string) {
  const url = (l: string) => SITE + getPathname({ locale: l, href });
  return {
    canonical: url(locale),
    languages: {
      ...Object.fromEntries(routing.locales.map((l) => [l, url(l)])),
      'x-default': url(routing.defaultLocale),
    },
  };
}

const ogLocale = (locale: string) => locale.replace('-', '_');

export function pageMetadata(locale: string, href: string, text: { title: string; description: string }): Metadata {
  const alternates = alternatesFor(locale, href);
  const image = { url: getPathname({ locale, href: '/og' }), width: 1200, height: 630, alt: text.title };
  return {
    ...text,
    alternates,
    openGraph: {
      ...text,
      url: alternates.canonical,
      locale: ogLocale(locale),
      alternateLocale: routing.locales.filter((l) => l !== locale).map(ogLocale), // og:locale:alternate
      images: [{ ...image, type: 'image/png' }],
    },
    twitter: { card: 'summary_large_image', ...text, images: [image] },
  };
}
```

```tsx
// src/app/[locale]/about/page.tsx
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Metadata' });
  return pageMetadata(locale, '/about', { title: t('aboutTitle'), description: t('aboutDescription') });
}
```

```tsx
// src/app/[locale]/page.tsx (the home page: same shape, with the `title` and `description` keys)
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Metadata' });
  return pageMetadata(locale, '/', { title: t('title'), description: t('description') });
}
```

The layout only sets `metadataBase: new URL(SITE)` and `<html lang={locale}>` (add `dir` for right-to-left languages): the `title` and `description` it had before move to the pages. With `localePrefix: 'always'` (the default) every language, the default one included, has its own URL, and `x-default` names the default language's. The recipe was built and served with `'always'` and with `'as-needed'` (the default language without a prefix, the others with a prefix of your choice): `getPathname`, the canonical, the `hreflang` and the sitemap come out right in both, and only the `llms.txt` (step 5) needs more with `'as-needed'`.

3. **`og:image` per language, from a route handler.** `opengraph-image` with `generateImageMetadata` and `getTranslations` failed the build here (`headers()` inside `generateStaticParams`). A route handler under the locale, referenced from the metadata as above, built and served:

```tsx
// src/app/[locale]/og/route.tsx
import { ImageResponse } from 'next/og';
import { getTranslations } from 'next-intl/server';

export async function GET(_request: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Metadata' });
  return new ImageResponse(<div style={{ fontSize: 64 }}>{t('title')}</div>, { width: 1200, height: 630 });
}
```

An existing `opengraph-image` file moves under `[locale]` with the pages, or is replaced by this.

4. **Sitemap and robots**, outside `[locale]` (the `matcher` leaves files with a dot alone, so `/sitemap.xml` and `/robots.txt` answer 200 without redirect):

```ts
// src/app/sitemap.ts
import type { MetadataRoute } from 'next';
import { routing } from '@/i18n/routing';
import { alternatesFor } from '@/i18n/seo';

const pages = ['/', '/about']; // every page that exists, one entry per language

export default function sitemap(): MetadataRoute.Sitemap {
  return pages.flatMap((href) =>
    routing.locales.map((locale) => {
      const { canonical, languages } = alternatesFor(locale, href);
      return { url: canonical, alternates: { languages } };
    }),
  );
}
```

```ts
// src/app/robots.ts
import type { MetadataRoute } from 'next';
import { SITE } from '@/i18n/seo';

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/' }, sitemap: `${SITE}/sitemap.xml` };
}
```

5. **`llms.txt` per language** (optional, see [seo.md](seo.md#5-answer-engines-and-ai-features-geo-aeo)): a route handler at `src/app/[locale]/llms.txt/route.ts` answers `/en/llms.txt` and `/pt-BR/llms.txt` with text in that language. No change to the `matcher`.

   That holds with `'always'` and a prefix equal to the locale code. With **`'as-needed'`**, or a prefix that is not the code (`/pt` for `pt-BR`), the proxy does not act on a path with a dot, so the default language's `/llms.txt` answers 404 and `/pt/llms.txt` reaches the handler with `locale = 'pt'`, which is not a locale: without a check it answers **200 with the default language's text**. Map each prefix in `next.config.ts`, read from one file that the routing also reads, and have the handler refuse a locale it does not know:

```ts
// src/i18n/prefixes.ts: the prefix of each language except the default one
export const prefixes = { 'pt-BR': '/pt', es: '/es' } as const;
// src/i18n/routing.ts: localePrefix: { mode: 'as-needed', prefixes }
```

```ts
// next.config.ts
import { prefixes } from './src/i18n/prefixes';

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      { source: '/llms.txt', destination: '/en/llms.txt' }, // the default language
      ...Object.entries(prefixes).map(([locale, prefix]) => ({ source: `${prefix}/llms.txt`, destination: `/${locale}/llms.txt` })),
    ];
  },
};
```

```ts
// src/app/[locale]/llms.txt/route.ts, first lines of GET
const { locale } = await params;
if (!hasLocale(routing.locales, locale)) return new Response('Not found', { status: 404 });
```

   Checked: `/llms.txt`, `/pt/llms.txt` and `/es/llms.txt` answer each in its language and `/xx/llms.txt` answers 404. The paths named by the locale code (`/pt-BR/llms.txt`, `/en/llms.txt`) still answer too, as a duplicate that no page, sitemap or `llms.txt` links to.

6. **Structured data (JSON-LD) in the page's language**: the same texts the page shows and `inLanguage` ([seo.md](seo.md#4-structured-data-json-ld)):

```tsx
// src/components/json-ld.tsx, rendered in the home page
import { getLocale, getTranslations } from 'next-intl/server';
import { alternatesFor } from '@/i18n/seo';

export async function JsonLd() {
  const locale = await getLocale();
  const t = await getTranslations('Metadata');
  const data = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: t('title'),
    description: t('description'),
    url: alternatesFor(locale, '/').canonical,
    inLanguage: locale,
  };
  // "<" is escaped so that a text can never close the script tag
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}
```

   `seo-snapshot.js` shows the type and `inLanguage` of each page. Add types (`Person`, `FAQPage`…) only for what the page really shows.

7. **A language that is not ready**: leave it out of the `pages` loop in the sitemap and of `languages`, and add `robots: { index: false }` to its pages' metadata, until its pages are translated.

8. **Check.** Build, serve the production build, capture the same pages in each language and compare as in [seo.md](seo.md#before-and-after-a-change). A new `og:image` URL shows as `changed`, and the hash that Next adds to an `opengraph-image` URL changes whenever the image does: read both as intended.

### react-i18next

```tsx
// src/main.tsx or src/index.tsx
import './i18n'; // Import the config file
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

### vue-i18n

> **Not tested in this version.** See the note in Step 3.

```ts
// src/main.ts
import { createApp } from 'vue';
import App from './App.vue';
import i18n from './i18n';

createApp(App).use(i18n).mount('#app');
```

### svelte-i18n

> **Not tested in this version.** See the note in Step 3.

```svelte
<!-- src/App.svelte -->
<script>
  import './i18n';
  import { locale } from 'svelte-i18n';
  
  locale.set('en');
</script>

<main>
  <!-- Your app content -->
</main>
```

## Step 6: Create Example Component

Show the user how to use i18n in a component:

### next-intl

```tsx
// src/app/[locale]/page.tsx
import { use } from 'react';
import { useTranslations } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';

export default function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = use(params);
  setRequestLocale(locale);
  const t = useTranslations('common');

  return (
    <main>
      <button>{t('save')}</button>
      <Link href="/">{t('edit')}</Link>
    </main>
  );
}
```

### react-i18next

```tsx
import { useTranslation } from 'react-i18next';

export default function Example() {
  const { t } = useTranslation();
  return <button>{t('common.save')}</button>;
}
```

### vue-i18n

> **Not tested in this version.** See the note in Step 3.

```vue
<template>
  <button>{{ $t('common.save') }}</button>
</template>
```

### svelte-i18n

> **Not tested in this version.** See the note in Step 3.

```svelte
<script>
  import { _ } from 'svelte-i18n';
</script>

<button>{$_('common.save')}</button>
```

## Step 7: Next Steps

After create, guide the user:

1. **Migrate strings**: Run `/polyglot migrate src/components/Settings.tsx` to start migrating
2. **Generate translations**: Run `/polyglot translate <locale>`; the agent translates the pending values in the files
3. **Consider a Translation Management System (TMS)**: For 3+ locales, consider Lokalise, Crowdin, or Phrase

## Validation

After create, build the project and validate:

```bash
node ${CLAUDE_SKILL_DIR}/scripts/validate-keys.js
```

This ensures translation files are valid and consistent across locales.

Right after Create it exits 2 with a warning of orphan keys for the `common` sample (`Orphan: "common.save" not found in code`). They are the example catalog: the warnings go away when the keys are used, or when the user approves deleting them.
