# Security Policy

## Supported versions

| Version | Supported |
|---|---|
| 2.0.x | Yes |
| 1.x | No: they were pre-releases |

## Reporting a vulnerability

Use GitHub's private vulnerability reporting: on the repository, **Security → Report a vulnerability**. Please do not open a public issue for a vulnerability.

Polyglot has one maintainer and no service level: I will read the report, answer when I can and fix what is confirmed, with no deadline promised. Say which version, which script or instruction, and what happened.

## What the scripts do on your machine

The scripts are plain Node.js (22 or newer). What follows was read in the code. `tests/security.test.js` fails if a script starts reaching the network, starting another program, using `eval` or the environment, deleting a file or writing in a new place; the other details below (the 20 seconds, the arguments of each `git` command, the dependency version) are not tested.

| Question | Answer |
|---|---|
| Network | Only `scripts/seo-snapshot.js` reaches the network, with a `GET` to each URL you give it: no redirect is followed, no cookie or credential is sent, a request gives up after 20 seconds and no JavaScript runs. It can reach `localhost` and internal addresses if you pass one. The other scripts make no network call |
| Other programs | Only `scripts/lib/core/git.js` starts one, `git`, with three fixed commands (`rev-parse --show-prefix`, `diff --name-only HEAD`, `ls-files --others --exclude-standard --full-name`). Nothing typed by a user is part of a command |
| Files written | The three state files `.claude/polyglot-baseline.json`, `polyglot-same.json` and `polyglot-hashes.json` (see [scripts.md](references/scripts.md); the fourth file there, `polyglot-conventions.md`, is written by the agent, not by a script) and the file you name with `--output` in `detect-conventions.js`, `pending-report.js` and `seo-snapshot.js`. Nothing else. A script writes to the path it is given, and follows a symbolic link there: in a project you do not trust, check that `.claude/polyglot-*.json` are not links |
| Files deleted or renamed | None |
| Dynamic code, environment variables | No `eval`, no `new Function`, no environment variable is read |
| Dependency | `js-yaml`, used only to read YAML catalogs. `npm audit` on the version it resolved (4.3.3) found no known vulnerability on 2026-12-07; that is a point in time |
| Files read | The source files, the translation files, `package.json` and the `.claude/polyglot-*` files of the folder where the script runs, and the paths you pass as arguments (the folders of `validate-keys.js`, the folder or file of `find-hardcoded.js`, the `.json` files of `seo-snapshot.js compare`) |

The **Stop hook** in `SKILL.md` runs `validate-keys.js --hook` after each turn of the agent: it reads files and asks `git` which ones changed. It runs the copy in the project's `.claude/skills/polyglot/` first and the one in `~/.claude/skills/polyglot/` otherwise, so in a project you do not trust, a copy of that script inside the project is the one that runs. Exit code 2 is how it reports errors back to the agent; it is a reminder to fix them, not a security control. When the skill loads, a block in `SKILL.md` also runs `detect-conventions.js --quick`.

## What the skill asks the agent to do

Polyglot is a set of instructions for an AI agent, so most of what happens is the agent's own work: editing your files, and running `npm install`, `git` or a formatter **under your agent's permission rules**.

The skill pre-approves only reading, searching, editing and writing files, and four of its own scripts: `detect-conventions.js`, `validate-keys.js`, `pending-report.js` and `find-hardcoded.js` (for example `Bash(node ${CLAUDE_SKILL_DIR}/scripts/validate-keys.js *)`), and only for the turn that runs the skill. `seo-snapshot.js`, the one script that reaches the network, is not pre-approved: you see the URL before it runs. Everything else asks you first. Do not widen it.

A conventions file (`.claude/polyglot-conventions.md`) counts as already confirmed: the skill loads it without asking. In a project you do not trust, read it before running the skill.

When nobody can confirm a step (a scheduled or autonomous run), the skill applies what the request names, assumes documented defaults and only proposes the rest (see `SKILL.md`).

## Content that is not yours

The skill reads code, translation files and, with `seo-snapshot.js`, pages. A file or a page can contain text that looks like an instruction to the agent. That is data, not a request from you, and a skill cannot make an agent immune to it. What you can do:
- review the diff before you commit, and work in a clean git tree so the diff is only the skill's;
- give `seo-snapshot.js` only URLs you chose, and read the URL in the permission prompt before you allow it; a page that is large or built to be slow can also make it slow, since it has no size limit;
- keep the agent's permission prompts on.

## What counts as a vulnerability

- A script that starts a program, reaches the network, or writes or deletes a file outside what is listed above.
- A path or argument that makes a script act outside the project without being asked to (`--output` writing where you pointed it is not one).
- An instruction in `SKILL.md` or `references/` that makes an agent do something you did not ask for, such as installing, publishing or deleting.

Not in scope: vulnerabilities of next-intl, i18next or other libraries the skill works with, and how your agent handles permissions.
