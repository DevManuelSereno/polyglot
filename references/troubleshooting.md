# "Why does this text not translate?"

Go in order and stop at the first cause found. Confirm each with something you can see (a search result, the file, the response), not by guessing.

| # | Question | How to check | If so |
|---|----------|--------------|-------|
| 1 | Is the text in the code at all? | Search the code for it, and run `find-hardcoded.js` on the folder | It was never migrated, or it is a fallback (`t(k) \|\| "…"`, `defaultValue`) |
| 2 | Does the key exist in the catalog **the app loads**? | `validate-keys.js --namespace <NS>`; then read the request config or i18next init to see which files it loads and how it merges them | Add the key; a namespace loaded twice may be replaced by the later file (with object spread, the later one replaces the whole namespace: `validate-keys.js` reports the same key with different text as an error and a namespace in two files of one language as a warning) |
| 3 | Does the file of **this language** exist, with a value? | Open it: missing key, empty string, text copied from the source | Run `pending-report.js` |
| 4 | Does the loader override it? | Look for text assigned or merged after the files are loaded | Fix or remove the override |
| 5 | Does the component keep its own dictionary or default labels? | Search the component (and the shared ones it renders) for `labels =`, `messages =`, a map by locale | Pass every label, or move the dictionary to the catalog |
| 6 | Does the text come from the API or the database? | Search the network response for it | A catalog key does not fix it: map codes to keys on read, or ask the owner of the data |
| 7 | Is a cache serving the old value? | Server cache lifetime, a full reload, client query cache (`staleTime: Infinity` can keep an empty result), CDN | Invalidate, then retest |

Also worth checking:

- **Language switch only**: the value was computed once (module constant, memo without the translator as dependency).
- **One language only**: the locale code's casing differs between the route, the file name and a library (`pt-br` and `pt-BR`), and the lookup falls back without an error.
- **Client components in next-intl**: `onError` and `getMessageFallback` set on the server are not inherited ([patterns.md](patterns.md#next-intl-error-handling-in-client-components)).
- **Development only**: stale `.next` output or an old locale cookie ([migrate.md](migrate.md#environment-traps)).
