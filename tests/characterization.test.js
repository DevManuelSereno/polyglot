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

const SCRIPTS = path.join(__dirname, '..', 'scripts');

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

const twoNamespaces = (t, data) => project(t, {
  ...nextIntl,
  'messages/en.json': { Invoices: { steps: { one: 'x' } }, Contacts: { items: { two: 'y' } } },
  'src/data.tsx': data,
  'src/a.tsx': `import { useTranslations } from 'next-intl';
import { getSteps, getItems } from './data';
export function Page() {
  const tInvoices = useTranslations('Invoices');
  const tContacts = useTranslations('Contacts');
  return <p>{getSteps(tInvoices)}{getItems(tContacts)}</p>;
}
`,
});

const assertClean = r => {
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /ERRORS|WARNINGS/, r.out);
};

test('validate: typed `t` parameters of one file keep their own namespace', t => {
  assertClean(run('validate-keys.js', [], twoNamespaces(t, `export function getSteps(t: Translator) { return [t('steps.one')]; }
export const getItems = (t: Translator) => [t('items.two')];
`)));
});

test('validate: untyped destructured `t` in two functions of one file', t => {
  assertClean(run('validate-keys.js', [], twoNamespaces(t, `export function getSteps({ t }) { return [t('steps.one')]; }
export function getItems({ t }) { return [t('items.two')]; }
`)));
});

test('validate: translator typed in a props type declared above the function', t => {
  assertClean(run('validate-keys.js', [], twoNamespaces(t, `export function getSteps(tA: Translator) { return [tA('steps.one')]; }
type Props = { tItems: Translator };
export function getItems({ tItems }: Props) { return [tItems('items.two')]; }
`)));
});

test('validate: a key missing in the right namespace is still reported', t => {
  const r = run('validate-keys.js', [], twoNamespaces(t, `export function getSteps(t: Translator) { return [t('steps.one'), t('steps.nope')]; }
export function getItems(t: Translator) { return [t('items.two')]; }
`));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /"Invoices\.steps\.nope" used in/);
  assert.doesNotMatch(r.out, /Contacts\.steps/);
});

const i18nextProject = (t, pt) => project(t, {
  ...i18next,
  'locales/en.json': { hello: 'Hi {{name}}', item_one: '{{count}} item', item_other: '{{count}} items' },
  'locales/pt.json': pt,
  'src/a.tsx': `import { useTranslation } from 'react-i18next';
export function A({ n }) { const { t } = useTranslation(); return <p>{t('hello', { name: n })}{t('item', { count: n })}</p>; }
`,
});

test('i18next: plural suffixes belong to the key the code calls', t => {
  const dir = i18nextProject(t, { hello: 'Oi {{name}}', item_one: '{{count}} item', item_other: '{{count}} itens' });
  const r = run('validate-keys.js', ['locales'], dir);
  assert.equal(r.code, 0, r.out);
});

test('i18next: lost or renamed {{variables}} are reported', t => {
  const dir = i18nextProject(t, { hello: 'Oi', item_one: '{{count}} item', item_other: '{{total}} itens' });
  const r = run('validate-keys.js', ['locales'], dir);
  assert.match(r.out, /"hello": interpolation arguments differ/, r.out);
  assert.match(r.out, /"item": interpolation arguments differ/, r.out);
});

test('i18next: pending-report compares {{variables}} by name', t => {
  const dir = i18nextProject(t, { hello: 'Oi {{nome}}', item_one: '{{count}} item', item_other: '{{count}} itens' });
  const r = run('pending-report.js', ['--source', 'en'], dir);
  assert.match(r.out, /`hello`: variables \{nome\} ≠ source \{name\}/, r.out);
});

test('i18next: plural categories follow each language', t => {
  const dir = project(t, {
    ...i18next,
    'locales/en.json': { item_one: '{{count}} item', item_other: '{{count}} items' },
    'locales/ja.json': { item_other: '{{count}} 件' },
    'locales/ru.json': { item_one: '{{count}} a', item_other: '{{count}} b' },
    'src/a.tsx': `import { useTranslation } from 'react-i18next';
export function A({ n }) { const { t } = useTranslation(); return <p>{t('item', { count: n })}</p>; }
`,
  });
  const r = run('validate-keys.js', ['locales'], dir);
  assert.doesNotMatch(r.out, /ERRORS/, r.out);
  assert.doesNotMatch(r.out, /ja: /, r.out);
  assert.match(r.out, /ru: "item" has no plural form for few/, r.out);
  const p = run('pending-report.js', ['--source', 'en', '--targets', 'ja'], dir);
  assert.equal(p.code, 0, p.out);
});

test('i18next: namespace files, ns:key, keyPrefix, array of namespaces, Trans and context', t => {
  const common = { save: 'Save', friend_male: 'Boyfriend', friend_female: 'Girlfriend' };
  const page = { form: { name: 'Name' }, intro: 'Read <1>this</1>' };
  const dir = project(t, {
    ...i18next,
    'public/locales/en/common.json': common,
    'public/locales/en/page.json': page,
    'src/a.tsx': `import { useTranslation, Trans } from 'react-i18next';
export function A({ g }) {
  const { t } = useTranslation(['page', 'common']);
  return <p>{t('common:save')}{t('common:friend', { context: g })}<Trans i18nKey="intro" t={t} /></p>;
}
export function B() { const { t } = useTranslation('page', { keyPrefix: 'form' }); return <p>{t('name')}</p>; }
`,
  });
  const r = run('validate-keys.js', [], dir);
  assert.equal(r.code, 0, r.out);
});

test('i18next: a key that does not exist is still an error', t => {
  const dir = project(t, {
    ...i18next,
    'public/locales/en/translation.json': { title: 'Hi' },
    'src/a.tsx': `import { useTranslation } from 'react-i18next';
export function A() { const { t } = useTranslation(); return <p>{t('title')}{t('nope')}</p>; }
`,
  });
  const r = run('validate-keys.js', [], dir);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /"translation\.nope" used in/);
  assert.doesNotMatch(r.out, /translation\.title/);
});

test('i18next with i18next-icu keeps ICU syntax', t => {
  const dir = project(t, {
    'package.json': { dependencies: { i18next: '23', 'react-i18next': '15', 'i18next-icu': '2' } },
    'locales/en.json': { hello: 'Hi {name}' },
    'locales/pt.json': { hello: 'Oi' },
    'src/a.tsx': `import { useTranslation } from 'react-i18next';
export function A() { const { t } = useTranslation(); return <p>{t('hello')}</p>; }
`,
  });
  assert.match(run('validate-keys.js', ['locales'], dir).out, /ICU arguments differ/);
});

// pending-report.js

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

// Empty values and broken types

const catalogs = (t, en, pt, base = nextIntl) => project(t, { ...base, 'messages/en.json': en, 'messages/pt-BR.json': pt });
const validate = dir => run('validate-keys.js', ['messages'], dir);
const pending = dir => run('pending-report.js', ['--source', 'en'], dir);

test('validate: empty is an error when another locale has the text, a warning when all are empty', t => {
  const one = validate(catalogs(t, { a: 'Hi' }, { a: ' ' }));
  assert.equal(one.code, 1, one.out);
  assert.match(one.out, /pt-BR: Empty value for "a".*en has text/);
  const all = validate(catalogs(t, { a: '' }, { a: '' }));
  assert.equal(all.code, 2, all.out);
});

test('validate: {} in an ICU message is an error, but not in plain i18next', t => {
  const r = validate(catalogs(t, { a: 'Hi {}', l: ['{}'] }, { a: 'Oi {}', l: ['x'] }));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /en: "a": empty argument \{\}/);
  assert.match(r.out, /en: "l\[0\]": empty argument/);
  assert.doesNotMatch(validate(catalogs(t, { a: 'Hi {}' }, { a: 'Oi {}' }, i18next)).out, /empty argument/);
});

test('validate: a type that differs between locales is one error, without the cascade', t => {
  for (const [en, pt, kinds] of [
    [['x', 'y'], 'x,y', /en list, pt-BR text/],
    ['Hi', 3, /en text, pt-BR number/],
    ['Hi', null, /en text, pt-BR null/],
    ['Hi', {}, /en text, pt-BR object/],
    [{ 1: 'x', 2: 'y' }, ['x', 'y'], /en object, pt-BR list/],
  ]) {
    const r = validate(catalogs(t, { a: en }, { a: pt }));
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /"a": type differs/);
    assert.match(r.out, kinds);
    assert.doesNotMatch(r.out, /Missing key/);
  }
});

test('validate: an empty object is missing keys, or a warning when it is empty everywhere', t => {
  const missing = validate(catalogs(t, { a: { b: 'x' } }, { a: {} }));
  assert.match(missing.out, /Missing key "a\.b"/);
  assert.doesNotMatch(missing.out, /type differs/);
  const everywhere = validate(catalogs(t, { a: {} }, { a: {} }));
  assert.equal(everywhere.code, 2, everywhere.out);
  assert.match(everywhere.out, /"a": empty object/);
});

test('validate: lists are compared by size and item', t => {
  const r = validate(catalogs(t, { s: ['a', 'b'], n: ['a', 'b'], e: [{ title: 'T' }] }, { s: ['a'], n: ['a', null], e: [{ title: '' }] }));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /"s": list size differs.*en 2, pt-BR 1/);
  assert.match(r.out, /"n\[1\]": type differs.*en text, pt-BR null/);
  assert.match(r.out, /pt-BR: Empty value for "e\[0\]\.title"/);
  assert.equal(validate(catalogs(t, { s: ['a'] }, { s: ['b'] })).code, 2);
  assert.match(validate(catalogs(t, { s: [null] }, { s: [null] })).out, /Null item "s\[0\]"/);
});

test('pending-report: broken types and incomplete lists count as pending', t => {
  const r = pending(catalogs(t, { a: { 1: 'x' }, n: 'Hi', s: ['a', 'b'] }, { a: ['y'], n: 3, s: ['c'] }));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /\| `a` \|.*wrong type \(list, source: object\)/);
  assert.match(r.out, /\| `n` \|.*wrong type \(number, source: text\)/);
  assert.match(r.out, /\| `s` \|.*incomplete list/);
  assert.doesNotMatch(r.out, /`a\.1`|not in the source/);
});

test('pending-report: a translated one-word plural is not flagged', t => {
  const r = pending(catalogs(t, { a: '{n, plural, one {file} other {files}}' }, { a: '{n, plural, one {arquivo} other {arquivos}}' }));
  assert.doesNotMatch(r.out, /Also check/);
});
