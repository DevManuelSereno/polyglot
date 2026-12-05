/**
 * The skill works by one document sending the agent to another: a broken link
 * raises no error, the agent just goes on without the instruction.
 */

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
// local/ holds notes that are never published; fixtures are fake projects
const SKIP = new Set(['.git', '.claude', 'local', 'node_modules', 'fixtures']);

function markdownFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return SKIP.has(entry.name) ? [] : markdownFiles(full);
    return entry.name.endsWith('.md') ? [full] : [];
  });
}

const read = file => fs.readFileSync(file, 'utf8');

test('docs: every relative link points to a file that exists', () => {
  const broken = [];
  let checked = 0;
  for (const file of markdownFiles(ROOT)) {
    // Links inside code are examples, not instructions
    const text = read(file).replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
    for (const [, target] of text.matchAll(/\]\(\s*<?([^)\s>]+)/g)) {
      if (/^(?:[a-z][\w+.-]*:|#)/i.test(target)) continue; // URLs and anchors
      checked++;
      if (!fs.existsSync(path.resolve(path.dirname(file), decodeURI(target.split('#')[0])))) {
        broken.push(`${path.relative(ROOT, file)} → ${target}`);
      }
    }
  }
  assert.ok(checked > 0, 'no link found: the check is not reading anything');
  assert.deepEqual(broken, []);
});

test('docs: SKILL.md and package.json declare the same version', () => {
  const skill = read(path.join(ROOT, 'SKILL.md')).match(/^version:\s*(\S+)/m);
  assert.ok(skill, 'SKILL.md has no version in its frontmatter');
  assert.equal(skill[1], JSON.parse(read(path.join(ROOT, 'scripts', 'package.json'))).version);
});
