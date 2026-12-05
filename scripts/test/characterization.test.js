/**
 * Records what the scripts do today, so that moving code around cannot change
 * behaviour unnoticed. Tests named "known bug" assert the wrong result on
 * purpose: whoever fixes one updates the assertion.
 */

const { test } = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const SCRIPTS = path.join(__dirname, '..');

function run(script, args, cwd) {
  const r = spawnSync(process.execPath, [path.join(SCRIPTS, script), ...args], { cwd, encoding: 'utf8' });
  return { code: r.status, out: r.stdout + r.stderr };
}

/** A throwaway project: { 'relative/path': string | object (written as JSON) }. */
function project(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'polyglot-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(dir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
  }
  return dir;
}

const nextIntl = { 'package.json': { dependencies: { 'next-intl': '4' } } };
const i18next = { 'package.json': { dependencies: { i18next: '23', 'react-i18next': '15' } } };

const page = (ns, body) => `import { useTranslations } from 'next-intl';
export function Page({ k }) { const t = useTranslations('${ns}'); return <p>${body}</p>; }
`;

// validate-keys.js

test('validate: a key used in code and absent from the catalog is an error', t => {
  const dir = project(t, { ...nextIntl, 'messages/en.json': { Home: { title: 'Hi' } }, 'src/a.tsx': page('Home', "{t('title')}{t('subtitle')}") });
  const r = run('validate-keys.js', [], dir);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /"Home\.subtitle" used in .* but missing/);
});

test('validate: t(variable) reports the namespace as dynamic, not orphan', t => {
  const dir = project(t, { ...nextIntl, 'messages/en.json': { Home: { a: 'A', b: 'B' } }, 'src/a.tsx': page('Home', '{t(k)}') });
  const r = run('validate-keys.js', [], dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /DYNAMIC/);
  assert.doesNotMatch(r.out, /Orphan/);
});

test('validate: empty value warns, invalid JSON errors, no catalog exits 3', t => {
  const code = page('Home', "{t('title')}");
  const empty = run('validate-keys.js', [], project(t, { ...nextIntl, 'messages/en.json': { Home: { title: '' } }, 'src/a.tsx': code }));
  assert.equal(empty.code, 2, empty.out);
  assert.match(empty.out, /Empty value for "Home\.title"/);
  const broken = run('validate-keys.js', [], project(t, { ...nextIntl, 'messages/en.json': '{', 'src/a.tsx': code }));
  assert.equal(broken.code, 1, broken.out);
  assert.match(broken.out, /Parse error/);
  const none = run('validate-keys.js', [], project(t, { ...nextIntl, 'src/a.tsx': code }));
  assert.equal(none.code, 3, none.out);
});

test('validate: --namespace limits the report', t => {
  const dir = project(t, { ...nextIntl, 'messages/en.json': { Home: { title: 'Hi' }, Other: { unused: 'x' } }, 'src/a.tsx': page('Home', "{t('title')}") });
  assert.equal(run('validate-keys.js', [], dir).code, 2);
  assert.equal(run('validate-keys.js', ['--namespace', 'Home'], dir).code, 0);
});

test('known bug: functions of one file sharing a parameter name get each other\'s namespaces', t => {
  const dir = project(t, {
    ...nextIntl,
    'messages/en.json': { Services: { steps: { one: 'x' } }, Flow: { items: { two: 'y' } } },
    // The parameter has to be typed as a translator for the script to see it
    'src/data.ts': `export function getSteps(t: Translator) { return [t('steps.one')]; }
export function getItems(t: Translator) { return [t('items.two')]; }
`,
    'src/a.tsx': `import { useTranslations } from 'next-intl';
import { getSteps, getItems } from './data';
export function Page() {
  const tServices = useTranslations('Services');
  const tFlow = useTranslations('Flow');
  return <p>{getSteps(tServices)}{getItems(tFlow)}</p>;
}
`,
  });
  const r = run('validate-keys.js', [], dir);
  // Correct result: exit 0 and neither of these keys mentioned
  assert.match(r.out, /Flow\.steps\.one/, r.out);
  assert.match(r.out, /Services\.items\.two/, r.out);
});

const i18nextProject = (t, pt) => project(t, {
  ...i18next,
  'locales/en.json': { hello: 'Hi {{name}}', item_one: '{{count}} item', item_other: '{{count}} items' },
  'locales/pt.json': pt,
  'src/a.tsx': `import { useTranslation } from 'react-i18next';
export function A({ n }) { const { t } = useTranslation(); return <p>{t('hello', { name: n })}{t('item', { count: n })}</p>; }
`,
});

test('known bug: i18next plural suffixes are reported as a missing key', t => {
  const dir = i18nextProject(t, { hello: 'Oi {{name}}', item_one: '{{count}} item', item_other: '{{count}} itens' });
  const r = run('validate-keys.js', ['locales'], dir);
  assert.equal(r.code, 1, r.out); // correct: 0
  assert.match(r.out, /"item" used in .* but missing/);
});

test('known bug: lost or renamed {{variables}} are not reported by validate', t => {
  const dir = i18nextProject(t, { hello: 'Oi', item_one: '{{count}} item', item_other: '{{total}} itens' });
  const r = run('validate-keys.js', ['locales'], dir);
  assert.doesNotMatch(r.out, /arguments differ/, r.out); // correct: reported for hello and item_other
});

// pending-report.js

test('known bug: pending-report cannot read a {{variable}} that was kept or lost', t => {
  const dir = i18nextProject(t, { hello: 'Oi', item_one: '{{count}} item', item_other: '{{total}} itens' });
  const r = run('pending-report.js', ['--source', 'en'], dir);
  assert.match(r.out, /`hello`: variables \{\} ≠ source \{name\}/, r.out); // right finding, by accident
});

test('pending-report: exit 0 when nothing is pending, 3 without --source', t => {
  const dir = project(t, { ...nextIntl, 'messages/en.json': { a: 'Hello' }, 'messages/pt.json': { a: 'Olá' } });
  assert.equal(run('pending-report.js', ['--source', 'en'], dir).code, 0);
  assert.equal(run('pending-report.js', [], dir).code, 3);
});

test('pending-report: a text that is equal on purpose stays pending unless --same is repeated', t => {
  const dir = project(t, { ...nextIntl, 'messages/en.json': { a: 'TypeScript' }, 'messages/pt.json': { a: 'TypeScript' } });
  assert.equal(run('pending-report.js', ['--source', 'en'], dir).code, 1);
  assert.equal(run('pending-report.js', ['--source', 'en', '--same', 'TypeScript'], dir).code, 0);
});
