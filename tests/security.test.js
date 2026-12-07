/**
 * SECURITY.md says what the scripts do on the machine. These tests keep it true:
 * a new network call, program, write or deletion has to be a decision, not an accident.
 */

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const SCRIPTS = path.join(ROOT, 'scripts');

function jsFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : jsFiles(full);
    return entry.name.endsWith('.js') ? [full] : [];
  });
}

const sources = jsFiles(SCRIPTS).map(file => ({ name: path.relative(SCRIPTS, file).replace(/\\/g, '/'), text: fs.readFileSync(file, 'utf8') }));

/** The files whose text matches `pattern`. */
const where = pattern => sources.filter(s => pattern.test(s.text)).map(s => s.name).sort();

test('security: scripts were found', () => {
  assert.ok(sources.length >= 10, `only ${sources.length} files read: the checks below would prove nothing`);
});

test('security: only seo-snapshot.js reaches the network', () => {
  assert.deepEqual(where(/\bfetch\(|require\(\s*['"](?:node:)?(?:https?|http2|net|tls|dgram|dns)['"]\s*\)/), ['seo-snapshot.js']);
});

test('security: only lib/core/git.js starts another program, with fixed commands', () => {
  assert.deepEqual(where(/child_process/), ['lib/core/git.js']);
  const git = sources.find(s => s.name === 'lib/core/git.js').text;
  const commands = [...git.matchAll(/run\((['"`])([\s\S]*?)\1\)/g)].map(m => m[2]);
  assert.ok(commands.length >= 3, 'the git commands were not found');
  for (const command of commands) assert.match(command, /^git [\w-]+/, command);
  assert.ok(commands.every(c => !c.includes('${')), 'a git command is built from a variable');
});

test('security: no dynamic code and no environment variable', () => {
  assert.deepEqual(where(/\beval\(|new Function\(|\bvm\.run/), []);
  assert.deepEqual(where(/process\.env/), []);
});

test('security: nothing is deleted or renamed', () => {
  assert.deepEqual(where(/\b(?:rmSync|rmdirSync|unlinkSync|renameSync|unlink|rmdir)\b|\bfs\.rm\b/), []);
});

test('security: only the state file writer and the --output options write files', () => {
  assert.deepEqual(
    where(/\b(?:writeFileSync|appendFileSync|writeFile|createWriteStream|copyFileSync|mkdirSync)\b/),
    ['detect-conventions.js', 'lib/core/state.js', 'pending-report.js', 'seo-snapshot.js'],
  );
});

test('security: the only dependency is js-yaml', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.deepEqual(Object.keys(pkg.dependencies || {}), ['js-yaml']);
});
