/** The module-first layout is read, modules are checked, and the same key in two files of a language is checked. */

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

function project(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'polyglot-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  write(dir, files);
  return dir;
}

function write(dir, files) {
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(dir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
  }
}

const git = (dir, ...a) => spawnSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { cwd: dir });
const commitAll = dir => { git(dir, 'init', '-q'); git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'project'); };

const nextIntl = { 'package.json': { dependencies: { 'next-intl': '4' } } };
const page = (...namespaces) => `import { useTranslations } from 'next-intl';
export default function P() {
${namespaces.map((n, i) => `  const t${i} = useTranslations('${n}');`).join('\n')}
  return <div>{t0('x')}{${namespaces.map((n, i) => `t${i}('x')`).join('}{')}}</div>;
}
`;

// Module-first layout: <folder>/<module>/<locale>.json

const moduleFirst = {
  ...nextIntl,
  'src/page.tsx': page('Orders', 'Users'),
  'messages/orders/en.json': { Orders: { x: 'Orders' } },
  'messages/orders/pt-BR.json': { Orders: { x: 'Pedidos' } },
  'messages/users/en.json': { Users: { x: 'Users' } },
  'messages/users/pt-BR.json': { Users: { x: 'Usuários' } },
};

test('module-first: files are read, with their modules and locales', t => {
  const dir = project(t, moduleFirst);
  const r = run('validate-keys.js', ['--no-baseline'], dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Validation: module-dir:messages/);
  assert.match(r.out, /Locales: en, pt-BR \| Files: 4 \| Keys: 2/);
  assert.doesNotMatch(r.out, /not read|No translation files/);
  const detected = JSON.parse(run('detect-conventions.js', ['--quick'], dir).out);
  assert.deepEqual(detected.locales, ['en', 'pt-BR']);
  assert.deepEqual(detected.layouts, ['module-dir:messages (2 modules)']);
});

test('module-first: a missing key and an untranslated text are found as in any layout', t => {
  const dir = project(t, { ...moduleFirst, 'messages/users/pt-BR.json': { Users: {} } });
  const r = run('validate-keys.js', ['--no-baseline'], dir);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /pt-BR: Missing key "Users\.x"/);
});

test('module-first: a folder above the module, such as the project name, is ignored', t => {
  const dir = project(t, {
    ...nextIntl,
    'src/page.tsx': page('Orders'),
    'messages/shop/orders/en.json': { Orders: { x: 'Orders' } },
    'messages/shop/orders/pt-BR.json': { Orders: { x: 'Pedidos' } },
  });
  const r = run('validate-keys.js', ['--no-baseline'], dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Files: 2 \| Keys: 1/);
});

test('module-first: a module named like its file prefix still gets the namespace the code uses', t => {
  const dir = project(t, {
    ...nextIntl,
    'src/page.tsx': page('OrderDetails'),
    'messages/order-details/en.json': { x: 'Details' },
    'messages/order-details/pt-BR.json': { x: 'Detalhes' },
  });
  const r = run('validate-keys.js', ['--no-baseline'], dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Keys: 1/);
  assert.doesNotMatch(r.out, /Missing key|Code:/);
});

test('module-first: a catalog folder pointed at directly, outside the usual names, is read', t => {
  const dir = project(t, {
    ...nextIntl,
    'src/page.tsx': page('Orders'),
    'downloaded/shop/orders/en.json': { Orders: { x: 'Orders' } },
    'downloaded/shop/orders/pt-BR.json': { Orders: { x: 'Pedidos' } },
  });
  const r = run('validate-keys.js', ['downloaded', '--no-baseline'], dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Files: 2/);
});

test('module-first: the pending report lists each module', t => {
  const dir = project(t, { ...moduleFirst, 'messages/users/pt-BR.json': { Users: { x: 'Users' } } });
  const r = run('pending-report.js', ['--source', 'en'], dir);
  assert.match(r.out, /users/);
  assert.match(r.out, /`Users\.x`|`x`/);
});

// Module checks

const withoutUsersPt = (() => {
  const { ['messages/users/pt-BR.json']: _, ...rest } = moduleFirst;
  return rest;
})();

test('modules: a module with no file for a language is an error', t => {
  const dir = project(t, withoutUsersPt);
  const r = run('validate-keys.js', ['--no-baseline'], dir);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /module "users" has no file for pt-BR \(it has en\)/);
});

test('modules: the same check applies to a folder per language', t => {
  const dir = project(t, {
    ...nextIntl,
    'src/page.tsx': page('Orders', 'Users'),
    'messages/en/orders.json': { Orders: { x: 'Orders' } },
    'messages/en/users.json': { Users: { x: 'Users' } },
    'messages/pt-BR/orders.json': { Orders: { x: 'Pedidos' } },
  });
  const r = run('validate-keys.js', ['--no-baseline'], dir);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /module "users" has no file for pt-BR \(it has en\)/);
});

test('modules: a module none of whose keys is used in code is one warning, not one per key', t => {
  const dir = project(t, {
    ...moduleFirst,
    'messages/billing/en.json': { Billing: { a: 'A', b: 'B', c: 'C' } },
    'messages/billing/pt-BR.json': { Billing: { a: 'A', b: 'B', c: 'C' } },
  });
  const r = run('validate-keys.js', ['--no-baseline'], dir);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /module "billing": none of its 3 keys is used in code/);
  assert.doesNotMatch(r.out, /Orphan: "Billing\./);
});

test('modules: a module that is partly used keeps the per-key warnings', t => {
  const dir = project(t, {
    ...moduleFirst,
    'messages/orders/en.json': { Orders: { x: 'Orders', unused: 'U' } },
    'messages/orders/pt-BR.json': { Orders: { x: 'Pedidos', unused: 'U' } },
  });
  const r = run('validate-keys.js', ['--no-baseline'], dir);
  assert.match(r.out, /Orphan: "Orders\.unused"/);
  assert.doesNotMatch(r.out, /module "orders"/);
});

test('modules: a project with one file per language has no module checks', t => {
  const dir = project(t, {
    ...nextIntl,
    'src/page.tsx': page('Orders'),
    'messages/en.json': { Orders: { x: 'Orders' }, Billing: { a: 'A' } },
    'messages/pt-BR.json': { Orders: { x: 'Pedidos' }, Billing: { a: 'A' } },
  });
  assert.doesNotMatch(run('validate-keys.js', ['--no-baseline'], dir).out, /module "/);
});

test('modules: the hook looks at a module only when one of its files changed', t => {
  const dir = project(t, withoutUsersPt);
  commitAll(dir);
  const untouched = run('validate-keys.js', ['--hook'], dir);
  assert.equal(untouched.code, 0, untouched.out);

  write(dir, { 'messages/users/en.json': { Users: { x: 'Users, edited' } } });
  const touched = run('validate-keys.js', ['--hook'], dir);
  assert.equal(touched.code, 2, touched.out);
  assert.match(touched.out, /module "users" has no file for pt-BR/);
});

// A module folder that is not named after its namespace

const members = {
  ...nextIntl,
  'src/page.tsx': "import { useTranslations } from 'next-intl';\nexport default function P() {\n  const t = useTranslations('Users');\n  return <div>{t('title')}{t('invite')}</div>;\n}\n",
  'messages/members/en.json': { title: 'Users', invite: 'Invite a user' },
  'messages/members/pt-BR.json': { title: 'Usuários', invite: 'Convidar um usuário' },
};

test('namespace: a folder not named after its namespace gives a hint, and module-namespaces fixes it', t => {
  const dir = project(t, members);
  const guessed = run('validate-keys.js', ['--no-baseline'], dir);
  assert.equal(guessed.code, 1, guessed.out);
  assert.match(guessed.out, /"Users\.title" used in .* but missing from the catalog \(module "members" may hold Users\.\*: map it with module-namespaces: members=Users\)/);

  write(dir, { '.claude/polyglot-conventions.md': '---\nmodule-namespaces: members=Users\n---\n' });
  const mapped = run('validate-keys.js', ['--no-baseline'], dir);
  assert.equal(mapped.code, 0, mapped.out);
  assert.doesNotMatch(mapped.out, /module "members"/);
});

test('namespace: no hint when the module does not hold what is missing', t => {
  const dir = project(t, { ...members, 'messages/members/en.json': { other: 'x', more: 'y' }, 'messages/members/pt-BR.json': { other: 'x', more: 'y' } });
  const r = run('validate-keys.js', ['--no-baseline'], dir);
  assert.match(r.out, /"Users\.title" used in/);
  assert.doesNotMatch(r.out, /may hold/);
});

// The same key in two files of one language

const shared = (en, pt) => ({
  ...nextIntl,
  'src/page.tsx': page('Shared'),
  'messages/en/a.json': en[0],
  'messages/en/b.json': en[1],
  'messages/pt-BR/a.json': pt[0],
  'messages/pt-BR/b.json': pt[1],
});

test('duplicate: different text for the same key is an error, because one text is lost', t => {
  const dir = project(t, shared(
    [{ Shared: { x: 'From A' } }, { Shared: { x: 'From B' } }],
    [{ Shared: { x: 'Do A' } }, { Shared: { x: 'Do B' } }]));
  const r = run('validate-keys.js', ['--no-baseline'], dir);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /ERRORS[\s\S]*en: "Shared\.x" defined in .*a\.json and .*b\.json with different text; only the last one is used/);
});

test('duplicate: equal text is a warning', t => {
  const dir = project(t, shared(
    [{ Shared: { x: 'Same' } }, { Shared: { x: 'Same' } }],
    [{ Shared: { x: 'Igual' } }, { Shared: { x: 'Igual' } }]));
  const r = run('validate-keys.js', ['--no-baseline'], dir);
  assert.equal(r.code, 2, r.out);
  assert.doesNotMatch(r.out, /ERRORS/);
  assert.match(r.out, /"Shared\.x" defined in/);
});

test('duplicate: the same namespace in two files warns even with no repeated key', t => {
  const dir = project(t, shared(
    [{ Shared: { x: 'One' } }, { Shared: { y: 'Two' } }],
    [{ Shared: { x: 'Um' } }, { Shared: { y: 'Dois' } }]));
  const r = run('validate-keys.js', ['--no-baseline'], dir);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /en: namespace "Shared" is in .*a\.json and .*b\.json; a loader that merges files with object spread keeps only the last/);
});

test('duplicate: react-i18next, where each file is a namespace, has nothing to warn about', t => {
  const dir = project(t, {
    'package.json': { dependencies: { 'react-i18next': '15', i18next: '24' } },
    'src/page.tsx': `import { useTranslation } from 'react-i18next';
export default function P() {
  const a = useTranslation('a');
  const b = useTranslation('b');
  return <div>{a.t('title')}{b.t('title')}</div>;
}
`,
    'locales/en/a.json': { title: 'A' },
    'locales/en/b.json': { title: 'B' },
    'locales/pt-BR/a.json': { title: 'A' },
    'locales/pt-BR/b.json': { title: 'B' },
  });
  const r = run('validate-keys.js', ['locales', '--no-baseline'], dir);
  assert.match(r.out, /Files: 4/);
  assert.doesNotMatch(r.out, /namespace "|with different text/);
});

test('duplicate: a known duplicate in the baseline is not reported again', t => {
  const dir = project(t, shared(
    [{ Shared: { x: 'From A' } }, { Shared: { x: 'From B' } }],
    [{ Shared: { x: 'Do A' } }, { Shared: { x: 'Do B' } }]));
  assert.equal(run('validate-keys.js', ['--save-baseline'], dir).code, 0);
  const r = run('validate-keys.js', [], dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Baseline: \d+ known problem/);
});

test('duplicate: the hook only blocks a duplicate that touches a changed file', t => {
  const dir = project(t, shared(
    [{ Shared: { x: 'From A' } }, { Shared: { x: 'From B' } }],
    [{ Shared: { x: 'Do A' } }, { Shared: { x: 'Do B' } }]));
  commitAll(dir);
  const untouched = run('validate-keys.js', ['--hook'], dir);
  assert.equal(untouched.code, 0, untouched.out);

  write(dir, { 'messages/en/b.json': { Shared: { x: 'From B, edited' } } });
  const touched = run('validate-keys.js', ['--hook'], dir);
  assert.equal(touched.code, 2, touched.out);
  assert.match(touched.out, /en: "Shared\.x" defined in .*with different text/);
  assert.doesNotMatch(touched.out, /pt-BR: "Shared\.x"/);
});
