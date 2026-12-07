# Multilingual SEO, GEO and AEO Checklist

What a public site in several languages has to get right so that each language can be found, shown to the right reader and quoted correctly. It is checked on the **published HTML and response headers**, so it holds for any i18n library.

**When to use it**: public pages meant to be indexed. For an application behind a login, an internal tool, an API, or a client-rendered SPA with no URL per language (the checks read the served HTML, and a page that only fills a `<div id="root">` with JavaScript shows nothing to read), say it was skipped and why.

**How to read the "Basis" column**: a name links to the rule's source (read in December 2026; rules change, so check the source when a decision depends on it). **Practice** means a recommendation of this guide, with no rule behind it.

Nothing here promises ranking or traffic.

## Before and after a change

Moving pages under a locale folder or adding a middleware can drop tags without any build error. Capture what the site publishes **before** touching it, from a running production build when possible:

```bash
node ${CLAUDE_SKILL_DIR}/scripts/seo-snapshot.js capture http://localhost:3000/ http://localhost:3000/about --output before.json
```

After the change, capture the new URLs into `after.json` and compare:

```bash
node ${CLAUDE_SKILL_DIR}/scripts/seo-snapshot.js compare before.json after.json --map /about=/pt-BR/about
```

It lists what was lost, changed or added per page, and exits 1 when something was lost or changed (3 for bad arguments or a URL that did not answer). Read the `added` lines even when it exits 0: a new `noindex` is an addition. Capture both from the same kind of environment, since absolute URLs of another domain show up as changes. In Git Bash, prefix a command that uses `--map` with `MSYS_NO_PATHCONV=1`, or the paths are rewritten. Explain each of those lines to the user: some are intended (a new canonical), the rest are regressions. The hash Next.js appends to an `opengraph-image` URL changes whenever the image does, so it shows as `changed`. `--map` pairs a page that moved. Pass every page that matters, including one of each type of template, since it does not discover pages. It reads the served HTML without running JavaScript, and does not judge the rules below. Keep the two files out of the repository unless the user wants them.

## 1. One URL per language

| Must be true | How to check | Typical mistake | Basis |
|---|---|---|---|
| Each language has its own URL | Open the URL in a private window: the language follows the URL, not a cookie | Same URL, language chosen by cookie or `Accept-Language` | [Google: multilingual sites][multi] |
| No automatic redirect that traps the reader or the crawler in one language | Request each URL without `Accept-Language` and with another one | Middleware sends every visitor to the browser's language; add visible links to switch instead | [Google: multilingual sites][multi] |
| `canonical` points to the page in the **same language**, as an absolute URL | Read `<link rel="canonical">` on each language | Every language's canonical points to the default language | [Google: canonical][canonical] |
| `hreflang` lists **every** version, the page itself included, with absolute URLs | Compare the set on two languages: it is the same | Missing self-reference, relative URLs | [Google: localized versions][hreflang] |
| The references are reciprocal | If A lists B, B lists A; otherwise both are ignored | A page added in one language only | [Google: localized versions][hreflang] |
| Codes are a language (ISO 639-1) with an optional script or country: `pt`, `pt-BR`, `zh-Hant` | Read the values | `es-419` (not supported), a country alone, `en-UK` instead of `en-GB` | [Google: localized versions][hreflang] |
| `x-default` names the page for readers whose language you do not have | One `hreflang="x-default"` in the set | Absent when the site redirects by language | [Google: localized versions][hreflang] |
| `hreflang` comes from **one** source: HTML tags, `Link` header or sitemap | Look at all three | Tags in the page and a header added by the i18n middleware, drifting apart | [Google: localized versions][hreflang] (equivalent; more than one adds nothing) |

## 2. The page

| Must be true | How to check | Typical mistake | Basis |
|---|---|---|---|
| `<html lang>` matches the page's language | Read the served HTML of each language | A fixed `lang="en"` in the root layout. Screen readers use it; Google does not use it to detect the language | [WCAG 3.1.1][wcag], [Google: multilingual sites][multi] |
| `dir="rtl"` for right-to-left languages | Served HTML | Set only after the page loads | Practice |
| Title, meta description, headings, navigation and main content are all in the page's language | Read each language | Translated menu over untranslated content; a title left in the source language | [Google: multilingual sites][multi]; description: Practice |
| `og:title` and `og:description` translated; `og:locale` as `language_TERRITORY` (`pt_BR`), others in `og:locale:alternate` | Served `<head>` | `og:locale` absent, so it counts as `en_US`; written with a hyphen | [Open Graph][ogp] |
| `og:url` is the canonical URL of that language | Served `<head>` | The default language's URL on every page | [Open Graph][ogp] |
| `og:image` present on every language, with an absolute URL and `og:image:alt` | Request the image URL | Lost when pages move under a locale folder, with no build error | [Open Graph][ogp]; absolute URL: Practice |
| `alt` texts, and text inside images, are translated | Read the HTML; look at the images | Only visible text was migrated | Practice |

## 3. Discovery

| Must be true | How to check | Typical mistake | Basis |
|---|---|---|---|
| The sitemap lists every language's URL | Open `/sitemap.xml` | Only the default language | Practice |
| If the sitemap carries `hreflang`, each `<url>` lists all versions, itself included | Read one entry per language | Alternates on the default language's entry only | [Google: localized versions][hreflang] |
| `robots.txt` does not block any language's pages, scripts or styles | Read it with the locale prefixes in mind | A rule written before the prefixes existed | Practice |
| The locale middleware leaves `sitemap.xml`, `robots.txt`, images and other files alone | Request each: status 200, no redirect | `/robots.txt` redirected to `/en/robots.txt` | Practice |

## 4. Structured data (JSON-LD)

| Must be true | How to check | Typical mistake | Basis |
|---|---|---|---|
| Its texts are the ones visible on that page, in that language | Compare with the screen | The same block in the source language on every page | [Google: structured data][sd] |
| `inLanguage` holds the page's BCP 47 code, on types that accept it (such as `CreativeWork` and `Event`) | Read the block | A fixed code | [schema.org][inlanguage] |
| URLs inside it are those of the same language | Read the block | Links to the default language | Practice |

## 5. Answer engines and AI features (GEO, AEO)

- **Google's AI features need nothing special**: a page indexed and eligible for a snippet. No extra file, markup or structured data is required, and Google Search does not use `llms.txt` ([Google: AI features][ai]). Sections 1 to 4 are the work that counts there.
- **`llms.txt` is optional.** It is a [community proposal][llms], not a standard of any search engine: a Markdown file with a title and lists of links, at the root or in a subfolder. Do not present it as improving visibility. When the project wants one:
  - one per language, in that language, with links to that language's pages (the proposal does not cover languages: this is Practice);
  - make sure the locale middleware serves it instead of redirecting it.
- Other answer engines have their own crawlers and rules. This guide did not check them: do not claim anything about them without their documentation.

## 6. Publishing a language

| Must be true | How to check | Basis |
|---|---|---|
| A language is published only when its pages are translated, not just the menus | `pending-report.js`, then read the pages | [Google: multilingual sites][multi] |
| An unfinished language stays out of `hreflang` and the sitemap and is not indexed (`noindex`) | Served `<head>` or `X-Robots-Tag` | Practice |
| A page meant to carry `noindex` is **not** blocked in `robots.txt`, or the rule is never read | Compare the two | [Google: noindex][noindex] |
| Pages with no translation answer 404 or are clearly the other language, not a copy under the new language's URL | Open a page that exists in one language only | Practice |

## Reporting

For each item: passed, failed (with the URL and what was found) or not checked (with why). Checking one page does not cover the others: say which URLs were read. What only the search engine can show (indexing, which URL it chose as canonical) is not verified by reading HTML.

[hreflang]: https://developers.google.com/search/docs/specialty/international/localized-versions
[multi]: https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites
[canonical]: https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls
[noindex]: https://developers.google.com/search/docs/crawling-indexing/block-indexing
[sd]: https://developers.google.com/search/docs/appearance/structured-data/sd-policies
[ai]: https://developers.google.com/search/docs/appearance/ai-features
[wcag]: https://www.w3.org/WAI/WCAG22/Understanding/language-of-page.html
[ogp]: https://ogp.me/
[inlanguage]: https://schema.org/inLanguage
[llms]: https://llmstxt.org/
