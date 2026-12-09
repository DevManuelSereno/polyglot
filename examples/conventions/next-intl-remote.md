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

# Project i18n Conventions (example: Next.js + next-intl + remote host)

Copy this file to `.claude/polyglot-conventions.md` and edit it. The block above, from the first `---`, is what the scripts read; the text below is for the agent.

## Additional Notes
- We use ICU MessageFormat for plurals
- Zod schemas use factory functions: `createSchema(t)`
- Remote storage: a bucket or CDN (user provides JSONs for translation)
- Each sub-component calls useTranslations independently
