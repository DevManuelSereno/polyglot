# What the scripts return and write

Every script is run with `node ${CLAUDE_SKILL_DIR}/scripts/<name>.js` and has its options in the comment at the top of the file (`--help` prints it).

## Exit codes

| Script | 0 | 1 | 2 | 3 |
|---|---|---|---|---|
| `validate-keys.js` | all valid, or nothing local to validate | errors | warnings only (with `--hook`: errors) | no translation files found, or bad arguments |
| `pending-report.js` | nothing pending (the "Also check" section can still list problems: it does not change the code) | something pending | | bad arguments |
| `find-hardcoded.js` | no candidate | candidates found | | bad arguments |
| `seo-snapshot.js` | captured, or nothing lost or changed | something lost or changed | | bad arguments, an unreadable file, or a URL that did not answer |
| `detect-conventions.js` | detected, including a project with the library and nothing using it yet | no usage and no library (in the full mode, with or without `--target`) | | |

How to read them:
- **1 from `pending-report.js` and `find-hardcoded.js` is a result, not a failure of the script**: it says the list is not empty.
- **2 from `validate-keys.js` is the usual state of a project with only warnings**, such as the orphan keys of the `common` sample right after Create. Only 1 means errors. With `--hook` (the Stop hook), 2 means errors, and the hook ignores warnings.
- **0 from `find-hardcoded.js` does not prove that nothing is left**: the script says at the end what it does not read.

## Files written in the project

| File | Written by | What it holds | In git? |
|---|---|---|---|
| `.claude/polyglot-conventions.md` | the agent, once the user approves | the confirmed conventions (library, hook, key casing, `module-namespaces`…) | Yes |
| `.claude/polyglot-baseline.json` | `validate-keys.js --save-baseline` | the problems a project already had, so only new ones are reported | Yes, and review it: it is a recorded debt |
| `.claude/polyglot-same.json` | `pending-report.js --save-same` (`find-hardcoded.js` reads it too) | the texts that stay the same in every language on purpose | Yes |
| `.claude/polyglot-hashes.json` | `pending-report.js --record` | from which source text each translation came (short hashes, no text) | Yes |

They are decisions of the project, not of one machine: the team and the CI should see the same state. None holds a secret or a path of the machine (paths are relative to the project, hashes are truncated). Do not ignore `.claude/polyglot-*`: a project that ignores the whole `.claude/` folder loses them on a new clone. Ignoring only local files such as `.claude/settings.local.json` is enough.

A project with no such file works the same; the files appear when the matching option is used for the first time.
