# Translate Guide

How to translate catalogs (Phase 3D) and what to check when adding a language.

## Before translating

1. **Reuse first.** The same source text already translated in another module or app of the project is the translation to use. Translate each distinct source text once and apply it everywhere it means the same.
2. **Glossary by precedent.** For each domain term, search the target language's files and follow what is there, noting where it came from. Two words for one concept is a finding to report.
3. **Do not translate** brand and product names, native names of languages, units, identifiers, stored values, text meant for another program (including prompts to a model), mocks and fixtures.
4. **Legal and regulated text** (terms, privacy notice, consent, contract, medical or financial warnings): do not publish a machine translation as final. Ask whether an approved version exists; if translating a draft, say it needs review by someone responsible for it.

## One language at a time

Finish one language, verify it, report, then start the next. A problem found in the first one (a term, an ambiguous source text) is fixed before it repeats in all of them. With several languages and a user who asked for them all, still report after each.

## Verify with the scripts, not by reading

```bash
node ${CLAUDE_SKILL_DIR}/scripts/validate-keys.js
node ${CLAUDE_SKILL_DIR}/scripts/pending-report.js --source <locale> --targets <locale>
```

| Check | Reported by |
|-------|-------------|
| Same keys, no empty value, same types and list sizes | `validate-keys.js` |
| Same variables, tags and links | both |
| No `{}` inside an ICU message | `validate-keys.js` |
| Texts still identical to the source | `pending-report.js` (`--same`, `--save-same` for the ones that stay) |
| Order of keys and file formatting unchanged | `git diff --stat` and a read of the diff |
| ICU messages parse | the project's parser (`intl-messageformat`), when it has one |

**First run on a project that is already translated**: `pending-report.js` lists as "same as source" every text that is the same in both languages on purpose: brand and product names, acronyms, years, place names, technical terms people keep in English. Read the list once; do not translate what belongs there. Keep those with `--same "A,B"` and `--save-same`, which writes `.claude/polyglot-same.json`, so they leave the report. What stays in the list is what still needs translating.

Then record which source each translation came from, so a later change of the source text is flagged:

```bash
node ${CLAUDE_SKILL_DIR}/scripts/pending-report.js --source <locale> --targets <locale> --record
```

Record only after translating and reviewing. `--record --accept-stale` marks flagged translations as still right (for a typo fixed in the source, for example); use it after looking at them.

**Say what was not done**: unless a native speaker reviewed it, state that the translation is checked by script and not reviewed by a native speaker. Watch in particular for domain terms that look like a word of the source language, gender and number agreement after replacing a term, abbreviations copied from the source, and transliteration where a word of the language exists.

## Adding a language

| Item | Check |
|------|-------|
| Plural | Categories of the language and a count for each ([patterns.md](patterns.md#pluralization)) |
| Locale code | The same casing in routing, file names, stored preference and `<html lang>`; libraries may want `pt-BR` where the route says `pt-br` |
| Registration | Every list of locales: routing config, middleware matcher, language switcher, sitemap, date and phone libraries, tests ([how to find them](#finding-every-list-of-locales)) |
| Calendar and digits | The language's default calendar and numbering system may not be the app's ([patterns.md](patterns.md#formatting-dates-numbers-currencies)) |
| Font | The loaded subsets cover the script (a Latin-only subset falls back to a system font) |
| Right to left | `dir="rtl"` on the document, logical CSS properties (`margin-inline-start`, `start`/`end` classes), mirrored icons |
| Width | German and Russian run longer, Chinese and Japanese shorter and wrap differently: buttons, tabs, table headers, mobile |
| A language that shows up on its own | If locales are discovered from files, a file copied from another language appears as a new language with the wrong text |
| Public site | `hreflang`, canonical, sitemap and whether the language is ready to be indexed ([seo.md](seo.md)); with next-intl add the language to the `pages` and `languages` of the sitemap helper ([create.md](create.md#seo-for-a-public-site-next-intl)) and capture and compare its pages |

### Finding every list of locales

Do not rely on the list above: search the code, outside the catalogs, for a language that already exists, by its code (`es-ES`) and by its URL prefix (`/es`, `"es"`). Every hit is a place to extend for the new language (`fr-FR`, `/fr`).

The compiler only catches the typed ones (a `Record<Locale, …>` fails to build until the new language is in it). The rest fail in silence:
- rewrites of static files in the framework config (a missing `/fr/llms.txt` rewrite answers 404, with no error at build time);
- maps of language names, flags or greetings typed as `Record<string, …>`;
- lists in tests and in docs.

Where you can, make the list derive from the routing instead of repeating it: keep the URL prefix of each language in one file that the routing and the framework config both read (`create.md`, step 5 of the SEO recipe), so a new language is one line there and the lists built from it need no registration.

After registering, request one page of the new language and one static file (`/fr`, `/fr/llms.txt`), and read the `hreflang` of any language: the new one must be there.

Layout, font and right to left are checked on screen. If that was not done, say so.
