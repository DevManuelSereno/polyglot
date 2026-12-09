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

# Project i18n Conventions (example: React + react-i18next + local JSON)

Copy this file to `.claude/polyglot-conventions.md` and edit it. The block above, from the first `---`, is what the scripts read; the text below is for the agent.

## Additional Notes
- Translation files in `public/locales/` directory
- Sub-components receive `t` as prop from parent
- Flat key structure: `common.save`, `form.emailLabel`
- Auto-validation runs on every session via Stop hook
