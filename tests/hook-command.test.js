/** The Stop hook command of SKILL.md must find the script in a global and in a project install. */

const { test } = require('node:test');
const assert = require('node:assert');
const { spawnSync, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const skill = fs.readFileSync(path.join(__dirname, '..', 'SKILL.md'), 'utf8');
// The YAML value without its outer quotes; the command must not need YAML escapes
const COMMAND = skill.match(/^\s+command: (["'])(.*)\1\r?$/m)[2];

// On Windows a bare "bash" can be the WSL one; Claude Code runs hooks in Git Bash
const BASH = process.platform === 'win32'
  ? path.resolve(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), '../../../bin/bash.exe')
  : 'bash';

const posix = p => p.split(path.sep).join('/');

/** A fake home and project, with a space in the path. */
function folders(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'polyglot hook-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const home = path.join(dir, 'home');
  const project = path.join(dir, 'project');
  fs.mkdirSync(home);
  fs.mkdirSync(project);
  return { home, project };
}

function install(root, name) {
  const scripts = path.join(root, '.claude', 'skills', 'polyglot', 'scripts');
  fs.mkdirSync(scripts, { recursive: true });
  fs.writeFileSync(path.join(scripts, 'validate-keys.js'),
    `console.log('${name}', ...process.argv.slice(2)); process.exit(2);`);
}

function run({ home, project }) {
  const env = { ...process.env, HOME: posix(home), CLAUDE_PROJECT_DIR: posix(project) };
  delete env.CLAUDE_SKILL_DIR;
  return spawnSync(BASH, ['-c', COMMAND], { cwd: project, env, encoding: 'utf8' });
}

const assertRan = (r, name) => {
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.equal(r.stdout.trim(), `${name} --hook`);
};

test('hook command: global install', t => {
  const dirs = folders(t);
  install(dirs.home, 'global');
  assertRan(run(dirs), 'global');
});

test('hook command: a project install wins over the global one', t => {
  const dirs = folders(t);
  install(dirs.home, 'global');
  install(dirs.project, 'project');
  assertRan(run(dirs), 'project');
});
