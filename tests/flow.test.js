/** Markup checks, baseline, remembered state and the search for hardcoded text. */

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

const write = (dir, name, content) => {
  const file = path.join(dir, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
};

function project(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'polyglot-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) write(dir, name, content);
  return dir;
}

const nextIntl = { 'package.json': { dependencies: { 'next-intl': '4' } } };
const catalogs = (t, en, pt, base = nextIntl) => project(t, { ...base, 'messages/en.json': en, 'messages/pt-BR.json': pt });
const validate = (dir, ...args) => run('validate-keys.js', ['messages', ...args], dir);
const pending = (dir, ...args) => run('pending-report.js', ['--source', 'en', ...args], dir);

// Tags and links

test('markup: a lost tag or link is reported by both scripts', t => {
  const dir = catalogs(t,
    { a: 'Read <b>the</b> <link>terms</link>', u: 'See https://example.com/help.', h: '<a href="/terms">Terms</a><br/>' },
    { a: 'Leia <b>os termos', u: 'Veja a ajuda.', h: '<a href="/termos">Termos</a>' });
  const r = validate(dir);
  for (const key of ['a', 'u', 'h']) assert.match(r.out, new RegExp(`"${key}": tags or links differ`));
  assert.match(pending(dir).out, /`a`: tags or links/);
});

test('markup: same tags, in any order or number of plural branches, are fine', t => {
  const dir = catalogs(t,
    { a: '<x>1</x> <y>2</y>', p: '{n, plural, one {<b>#</b>} other {<b>#</b>}}', u: 'https://example.com/a.' },
    { a: '<y>2</y> <x>1</x>', p: '{n, plural, other {<b>#</b> itens}}', u: 'Veja https://example.com/a' });
  assert.doesNotMatch(validate(dir).out, /tags or links/);
});

// Baseline

test('baseline: recorded problems stay quiet, new ones are reported', t => {
  const dir = project(t, {
    ...nextIntl,
    'messages/en.json': { a: 'A', old: 'x' },
    'messages/pt-BR.json': { a: 'A' },
    'src/a.tsx': "const t = useTranslations(); t('a'); t('nope');",
  });
  assert.equal(validate(dir).code, 1);
  assert.equal(validate(dir, '--save-baseline').code, 0);
  const quiet = validate(dir);
  assert.equal(quiet.code, 0, quiet.out);
  assert.match(quiet.out, /known problem\(s\) not shown/);
  assert.equal(validate(dir, '--no-baseline').code, 1);

  write(dir, 'messages/en.json', { a: 'A', old: 'x', fresh: 'F' });
  const after = validate(dir);
  assert.equal(after.code, 1, after.out);
  assert.match(after.out, /Missing key "fresh"/);
  assert.doesNotMatch(after.out, /Missing key "old"/);
});

test('baseline: refuses to record a partial run, and a broken file is an error', t => {
  const dir = catalogs(t, { a: 'A' }, { a: 'B' });
  assert.equal(validate(dir, '--save-baseline', '--quiet').code, 3);
  write(dir, '.claude/polyglot-baseline.json', '{');
  const r = validate(dir);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /polyglot-baseline\.json: invalid JSON/);
});

// Equal on purpose

test('same: --save-same keeps the texts for the next run; keys can be listed by hand', t => {
  const dir = catalogs(t, { a: 'TypeScript', b: 'Total' }, { a: 'TypeScript', b: 'Total' });
  assert.equal(pending(dir, '--same', 'TypeScript', '--save-same').code, 1);
  const file = path.join(dir, '.claude', 'polyglot-same.json');
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).texts, ['TypeScript']);
  write(dir, '.claude/polyglot-same.json', { texts: ['TypeScript'], keys: ['b'] });
  assert.equal(pending(dir).code, 0);
});

// Source changed

test('hashes: a changed source text is flagged until redone or accepted', t => {
  const dir = catalogs(t, { a: 'Save', b: 'Cancel' }, { a: 'Salvar', b: 'Cancelar' });
  assert.equal(pending(dir, '--record').code, 0);
  write(dir, 'messages/en.json', { a: 'Save all', b: 'Cancel' });
  const stale = pending(dir);
  assert.equal(stale.code, 1, stale.out);
  assert.match(stale.out, /`a` \| Save all \| source changed/);
  assert.doesNotMatch(stale.out, /`b` \|/);

  // Recording again does not silently accept it
  assert.equal(pending(dir, '--record').code, 1);
  assert.equal(pending(dir).code, 1);

  write(dir, 'messages/pt-BR.json', { a: 'Salvar tudo', b: 'Cancelar' });
  assert.equal(pending(dir).code, 0);

  write(dir, 'messages/en.json', { a: 'Save all', b: 'Cancel.' });
  assert.equal(pending(dir).code, 1);
  assert.equal(pending(dir, '--record', '--accept-stale').code, 0);
  assert.equal(pending(dir).code, 0);
});

// Hardcoded text

const screen = `import { z } from 'zod';
// <p>Commented out</p>
export function Page({ n, t }: { n: number; t: (k: string) => string }) {
  const pick = (a: Array<string>) => a.filter(x => x.length > 0);
  toast.success('Saved with success');
  const columns = [{ key: 'id', header: 'Created at' }, { type: 'text', label: t('name') }];
  const s = z.string().min(1, 'Name is required');
  return (
    <div className="p-4" data-testid="page" onClick={() => pick([])}>
      <h1>Orders</h1>
      <p>
        Bare text on its own line
      </p>
      <p>{n} items left</p>
      <p>Hello {n}</p>
      <input placeholder="Search here" aria-label={'Search box'} />
      <span>{t('title') || 'Settings'}</span>
      <span>ACME</span> {/* i18n-ignore */}
      <span>{t('ok')}</span> &nbsp; <b>42</b>
    </div>
  );
}
`;

test('hardcoded: finds JSX text, attributes, messages and fallbacks, and little else', t => {
  const dir = project(t, { 'src/page.tsx': screen, 'src/page.test.tsx': '<p>In a test</p>' });
  const r = run('find-hardcoded.js', [], dir);
  assert.equal(r.code, 1, r.out);
  const texts = [...r.out.matchAll(/"(.*)"$/gm)].map(m => m[1]).sort();
  assert.deepEqual(texts, [
    'Bare text on its own line', 'Created at', 'Hello', 'Name is required', 'Orders',
    'Saved with success', 'Search box', 'Search here', 'Settings', 'items left',
  ]);
  assert.match(r.out, /src\/page\.tsx:12 {2}jsx text {2}"Bare text/);
});

test('hardcoded: clean code exits 0, --same and a missing path behave', t => {
  const dir = project(t, { 'src/a.tsx': '<p>ACME</p>' });
  assert.equal(run('find-hardcoded.js', ['--same', 'ACME'], dir).code, 0);
  assert.equal(run('find-hardcoded.js', ['src/a.tsx'], dir).code, 1);
  assert.equal(run('find-hardcoded.js', ['nowhere'], dir).code, 3);
});

// Message extraction

test('detect: useExtracted is reported, and only then', t => {
  const using = project(t, { ...nextIntl, 'src/a.tsx': "import { useExtracted } from 'next-intl'; const t = useExtracted();" });
  assert.match(run('detect-conventions.js', ['--quick'], using).out, /do not add or rename its generated keys/);
  const plain = project(t, { ...nextIntl, 'src/a.tsx': "const t = useTranslations('A');" });
  assert.doesNotMatch(run('detect-conventions.js', ['--quick'], plain).out, /useExtracted/);
});

test('detect: a project with the library and no usage yet is not a failure', t => {
  const dir = project(t, { ...nextIntl, 'src/page.tsx': 'export default function P() { return null }', 'messages/en.json': { a: 'A' } });
  const r = run('detect-conventions.js', ['--target', 'src'], dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /No file uses i18n yet/);
  assert.match(r.out, /create\.md/);
});

test('detect: no library and no usage still fails, and points to Create', t => {
  const dir = project(t, { 'package.json': { dependencies: {} }, 'src/page.tsx': 'export default function P() { return null }' });
  const r = run('detect-conventions.js', ['--target', 'src'], dir);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /Create mode/);
});

test('validate: no library in package.json is said, not silent', t => {
  const files = { 'messages/en.json': { a: 'A' }, 'messages/pt.json': { a: 'B' } };
  const none = run('validate-keys.js', ['--no-baseline'], project(t, files));
  assert.match(none.out, /No i18n library found in package\.json: ICU \(next-intl\) is assumed/);
  const known = run('validate-keys.js', ['--no-baseline'], project(t, { ...files, ...nextIntl }));
  assert.doesNotMatch(known.out, /No i18n library found/);
});

// Found in review

test('hardcoded: "/*" inside a string does not swallow what follows', t => {
  const dir = project(t, { 'src/a.tsx': '<input accept="image/*" />\n<p>Upload your photo</p>\n{/* footer */}\n<a href="https://x.y">Go home</a>' });
  const r = run('find-hardcoded.js', [], dir);
  assert.match(r.out, /Upload your photo/);
  assert.match(r.out, /Go home/);
  assert.doesNotMatch(r.out, /footer/);
});

test('hardcoded: Vue and Svelte templates are read, bound attributes are not', t => {
  const dir = project(t, {
    'src/A.vue': '<template>\n<h1>Welcome back</h1>\n<input placeholder="Your name" :title="$t(\'a.b\')" />\n</template>',
    'src/B.svelte': '<h1>Hello there</h1>',
  });
  const r = run('find-hardcoded.js', [], dir);
  for (const found of ['Welcome back', 'Your name', 'Hello there']) assert.match(r.out, new RegExp(found));
  assert.match(r.out, /3 candidate/);
});

test('hardcoded: JSX used as values in an object is code, not text', t => {
  const dir = project(t, {
    'src/a.tsx': `const items = [
  {
    icon: <Star size={20} />,
    badge: <Badge />,
    action: <Button onClick={go} />,
    href: \`/item/\${id}\`,
  },
];
`,
  });
  const r = run('find-hardcoded.js', [], dir);
  assert.equal(r.code, 0, r.out);
});

test('hardcoded: text after a self-closing element is still found', t => {
  const dir = project(t, { 'src/a.tsx': '<button><Icon />Save changes</button>' });
  const r = run('find-hardcoded.js', [], dir);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /"Save changes"/);
});

test('hardcoded: a message passed to a setter is found, a code is not', t => {
  const dir = project(t, { 'src/a.tsx': "setError('Title must have at least 3 characters')\nsetStatus('loading')\nshowToast('Saved, well done!')\nnotify('Done')\n" });
  const r = run('find-hardcoded.js', [], dir);
  assert.match(r.out, /"Title must have at least 3 characters"/);
  assert.match(r.out, /"Saved, well done!"/);
  assert.doesNotMatch(r.out, /loading/);
});

test('hardcoded: text inside a child expression (ternary, && and ||) is found, a class name is not', t => {
  const dir = project(t, {
    'src/a.tsx': [
      '<p>{n === 1 ? \'1 task left\' : `${n} tasks left`}</p>',
      '<div className={open ? \'is open\' : \'is closed\'} />',
      '<span>{ready && \'Ready to go\'}</span>',
      '<span>{name || \'Anonymous user\'}</span>',
    ].join('\n'),
  });
  const r = run('find-hardcoded.js', [], dir);
  for (const text of ['1 task left', '${n} tasks left', 'Ready to go', 'Anonymous user']) assert.ok(r.out.includes(`"${text}"`), `${text}\n${r.out}`);
  assert.doesNotMatch(r.out, /is open|is closed/);
});

test('hardcoded: .html files are read, without scripts, styles and comments', t => {
  const dir = project(t, {
    'index.html': '<html><head><title>Tasks board</title><script>var a = "Not text here"; if (1 > 0) {}</script>\n<style>.a::after{content:"Style text"}</style></head>\n<body><!-- A comment here --><h1>Welcome home</h1><input placeholder="Your name"></body></html>',
  });
  const r = run('find-hardcoded.js', ['.'], dir);
  for (const text of ['Tasks board', 'Welcome home', 'Your name']) assert.ok(r.out.includes(`"${text}"`), `${text}\n${r.out}`);
  assert.doesNotMatch(r.out, /Not text here|Style text|A comment here/);
});

test('hardcoded: HTML built by concatenation keeps the real text and drops the code', t => {
  const dir = project(t, { 'src/a.js': 'el.innerHTML = \'<td>\' + escapeHtml(row.name || "—") + \'</td><p>No rows registered.</p>\';\n' });
  const r = run('find-hardcoded.js', [], dir);
  assert.match(r.out, /"No rows registered\."/);
  assert.doesNotMatch(r.out, /escapeHtml/);
});

test('hardcoded: the output says what it does not read, even when it finds nothing', t => {
  const dir = project(t, { 'src/a.tsx': '<p>{t("a")}</p>' });
  const r = run('find-hardcoded.js', [], dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Not read:/);
});

test('baseline: a new language does not bring old problems back', t => {
  const dir = project(t, {
    ...nextIntl,
    'messages/en.json': { b: 'B', k: { x: 'x' }, l: ['a'], v: '{n}', e: 'E' },
    'messages/fr.json': { k: 'x', l: [], v: '{m}', e: '' },
  });
  assert.equal(validate(dir, '--save-baseline').code, 0);
  write(dir, 'messages/de.json', { b: 'B', k: { x: 'x' }, l: ['a'], v: '{n}', e: 'E' });
  const r = validate(dir);
  assert.doesNotMatch(r.out, /fr: |type differs|size differs|ICU arguments differ/, r.out);
});

test('lists: variables and tags of each item are compared', t => {
  const dir = catalogs(t, { l: ['Hello {name}', '<b>x</b>'] }, { l: ['Oi {nome}', 'x'] });
  const r = validate(dir);
  assert.match(r.out, /"l\[0\]": ICU arguments differ/);
  assert.match(r.out, /"l\[1\]": tags or links differ/);
  const p = pending(dir);
  assert.match(p.out, /`l\[0\]`: variables/);
  assert.match(p.out, /`l\[1\]`: tags or links/);
});

test('validate --hook: filling one language flags the language left empty', t => {
  const dir = catalogs(t, { a: '' }, { a: '' });
  const git = (...args) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: dir });
  git('init', '-q'); git('add', '.'); git('commit', '-qm', 'x');
  write(dir, 'messages/en.json', { a: 'Hi' });
  const r = validate(dir, '--hook');
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /pt-BR: Empty value for "a"/);
});

test('validate: null inside an object in a list is an error', t => {
  assert.equal(validate(catalogs(t, { l: [{ a: null }] }, { l: [{ a: null }] })).code, 1);
});

test('pending-report: tags are checked in plural forms and next to wrong variables', t => {
  const plural = catalogs(t, { i_one: '<b>{{count}}</b>', i_other: '<b>{{count}}</b>' }, { i_one: '<b>{{count}}</b>', i_other: '{{count}}' },
    { 'package.json': { dependencies: { i18next: '23' } } });
  assert.match(pending(plural).out, /`i_other`: tags or links/);
  const both = pending(catalogs(t, { a: '<b>{x}</b>' }, { a: '{y}' })).out;
  assert.match(both, /`a`: variables/);
  assert.match(both, /`a`: tags or links/);
});

test('hashes: marks recorded from one source do not apply to another', t => {
  const dir = catalogs(t, { a: 'Save' }, { a: 'Salvar' });
  write(dir, 'messages/es.json', { a: 'Guardar' });
  assert.equal(pending(dir, '--targets', 'pt-BR', '--record').code, 0);
  assert.equal(run('pending-report.js', ['--source', 'es', '--targets', 'pt-BR'], dir).code, 0);
});

test('markup: punctuation of other scripts is not part of a link', t => {
  const dir = catalogs(t, { a: 'See https://a.com.' }, { a: '\u8be6\u89c1 https://a.com\u3002\u8c22' });
  assert.doesNotMatch(validate(dir).out, /tags or links/);
});
