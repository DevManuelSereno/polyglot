/** `--hook` and `--changed` must find the changed files however the folder was reached. */

const { test } = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const VALIDATE = path.join(__dirname, '..', 'scripts', 'validate-keys.js');
const hook = cwd => spawnSync(process.execPath, [VALIDATE, '--hook'], { cwd, encoding: 'utf8' });

/** A committed project inside `app/` of a new git repository. */
function repository(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'polyglot-git-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const app = path.join(dir, 'app');
  fs.mkdirSync(path.join(app, 'messages'), { recursive: true });
  fs.writeFileSync(path.join(app, 'messages', 'en.json'), '{"title":"Hi"}');
  fs.writeFileSync(path.join(app, 'messages', 'pt.json'), '{"title":"Oi"}');
  const git = (...a) => spawnSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { cwd: dir });
  git('init', '-q');
  git('add', '-A');
  git('commit', '-qm', 'project');
  return { dir, app };
}

const assertReports = (r, key) => {
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, new RegExp(`Missing key "${key}"`));
};

// A junction on Windows keeps its own path as the current folder, while git answers with the real one
test('hook: project reached through a link', t => {
  const { dir, app } = repository(t);
  const link = `${dir}-link`;
  fs.symlinkSync(app, link, 'junction');
  t.after(() => fs.rmSync(link, { force: true, recursive: true }));
  fs.writeFileSync(path.join(app, 'messages', 'en.json'), '{"title":"Hi","extra":"x"}');
  assertReports(hook(link), 'extra');
});

test('hook: untracked catalog in a project that is a subfolder of the repository', t => {
  const { app } = repository(t);
  fs.writeFileSync(path.join(app, 'messages', 'es.json'), '{}');
  assertReports(hook(app), 'title');
});
