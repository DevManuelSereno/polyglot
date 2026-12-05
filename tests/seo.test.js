/** seo-snapshot.js against a local server. The script is spawned without blocking, so the server can answer. */

const { test } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'seo-snapshot.js');

function run(args, cwd) {
  return new Promise(resolve => {
    const child = spawn(process.execPath, [SCRIPT, ...args], { cwd });
    let out = '';
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { out += d; });
    child.on('close', code => resolve({ code, out }));
  });
}

/** A server whose pages can be swapped: path → html string, or { status, headers, body }. */
async function site(t, pages) {
  const server = http.createServer((req, res) => {
    const page = server.pages[req.url] ?? { status: 404, body: 'not found' };
    const { status = 200, headers = {}, body = '' } = typeof page === 'string' ? { body: page } : page;
    res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', ...headers });
    res.end(body.replaceAll('{origin}', server.origin));
  });
  server.pages = pages;
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  server.origin = `http://127.0.0.1:${server.address().port}`;
  t.after(() => server.close());
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'polyglot-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const capture = (name, ...paths) => run(['capture', ...paths.map(p => server.origin + p), '--output', name], dir);
  const compare = (...args) => run(['compare', 'before.json', 'after.json', ...args], dir);
  const read = name => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
  return { server, dir, capture, compare, read };
}

const page = ({ lang = 'en', title = 'Home', image = true, extra = '' } = {}) => `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <title>${title} &amp; more</title>
  <meta name="description" content="A page">
  <link rel="canonical" href="{origin}/">
  <link rel="alternate" hreflang="en" href="{origin}/">
  <link href="{origin}/pt" hreflang="pt-BR" rel="alternate" />
  <meta property="og:title" content="${title}">
  ${image ? '<meta property="og:image" content="{origin}/og.png">' : ''}
  <meta name='twitter:card' content='summary'>
  <script type="application/ld+json">{"@graph":[{"@type":"WebPage","inLanguage":"${lang}"},{"@type":"Organization"}]}</script>
  <!-- <meta property="og:comment" content="no"> -->
  <script>const x = '<meta property="og:script" content="no">';</script>
  ${extra}
</head>
<body><svg><title>icon</title></svg></body>
</html>`;

test('seo: capture reads what a page publishes, without the server origin', async t => {
  const s = await site(t, { '/': { body: page(), headers: { link: '<{x}/pt>; rel="alternate"; hreflang="pt-BR", </a.css>; rel=preload' } } });
  const r = await s.capture('before.json', '/');
  assert.equal(r.code, 0, r.out);
  const fields = s.read('before.json').pages['/'];
  assert.deepEqual(fields.status, ['200']);
  assert.deepEqual(fields['html lang'], ['en']);
  assert.deepEqual(fields.title, ['Home & more']);
  assert.deepEqual(fields.canonical, ['/']);
  assert.deepEqual(fields['hreflang pt-BR'], ['/pt']);
  assert.deepEqual(fields['og:image'], ['/og.png']);
  assert.deepEqual(fields['twitter:card'], ['summary']);
  assert.deepEqual(fields['json-ld type'], ['Organization', 'WebPage']);
  assert.deepEqual(fields['json-ld inLanguage'], ['en']);
  assert.equal(fields['header link'].length, 1);
  assert.ok(!('og:comment' in fields) && !('og:script' in fields));
});

test('seo: a lost og:image is reported and fails', async t => {
  const s = await site(t, { '/': page() });
  await s.capture('before.json', '/');
  s.server.pages = { '/': page({ image: false }) };
  await s.capture('after.json', '/');
  const r = await s.compare();
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /lost +og:image +\/og\.png/);
});

test('seo: changes fail, additions alone do not, equal pages are clean', async t => {
  const s = await site(t, { '/': page() });
  await s.capture('before.json', '/');
  await s.capture('after.json', '/');
  const same = await s.compare();
  assert.equal(same.code, 0, same.out);
  assert.match(same.out, /No differences/);

  s.server.pages = { '/': page({ extra: '<meta name="robots" content="noindex">' }) };
  await s.capture('after.json', '/');
  const added = await s.compare();
  assert.equal(added.code, 0, added.out);
  assert.match(added.out, /added +robots +noindex/);

  s.server.pages = { '/': page({ title: 'Other', extra: '<script type="application/ld+json">{broken</script>' }) };
  await s.capture('after.json', '/');
  const changed = await s.compare();
  assert.equal(changed.code, 1, changed.out);
  assert.match(changed.out, /changed +title +Home & more → Other & more/);
  assert.match(changed.out, /added +json-ld invalid/);
});

test('seo: a moved page is lost without --map and compared with it', async t => {
  const s = await site(t, { '/about': page() });
  await s.capture('before.json', '/about');
  s.server.pages = { '/about': { status: 307, headers: { location: '{x}/en/about' } }, '/en/about': page({ image: false }) };
  await s.capture('after.json', '/en/about');
  const unmapped = await s.compare();
  assert.equal(unmapped.code, 1, unmapped.out);
  assert.match(unmapped.out, /\/about\n +lost +page/);
  const mapped = await s.compare('--map', '/about=/en/about');
  assert.match(mapped.out, /\/about → \/en\/about\n +lost +og:image/);

  await s.capture('after.json', '/about');
  const redirected = await s.compare();
  assert.match(redirected.out, /changed +status +200 → 307/);
});

test('seo: bad arguments and unreachable URLs exit 3 and write nothing', async t => {
  const s = await site(t, { '/': page() });
  for (const args of [[], ['capture'], ['capture', 'not-a-url'], ['compare', 'x.json'], ['compare', 'x.json', 'y.json']]) {
    assert.equal((await run(args, s.dir)).code, 3, args.join(' '));
  }
  const dead = await run(['capture', 'http://127.0.0.1:1/', '--output', 'before.json'], s.dir);
  assert.equal(dead.code, 3, dead.out);
  assert.ok(!fs.existsSync(path.join(s.dir, 'before.json')));
});

// Found in review

test('seo: a --map that matches no captured page is an error, not silence', async t => {
  const s = await site(t, { '/about': page() });
  await s.capture('before.json', '/about');
  await s.capture('after.json', '/about');
  const r = await s.compare('--map', '/abuot=/en/about');
  assert.equal(r.code, 3, r.out);
  assert.match(r.out, /MSYS_NO_PATHCONV/);
});

test('seo: fixing a broken JSON-LD block does not fail', async t => {
  const s = await site(t, { '/': page({ extra: '<script type="application/ld+json">{broken</script>' }) });
  await s.capture('before.json', '/');
  s.server.pages = { '/': page() };
  await s.capture('after.json', '/');
  const r = await s.compare();
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /fixed +json-ld invalid/);
});

test('seo: failures during a capture exit 3', async t => {
  const s = await site(t, { '/': page() });
  const unwritable = await run(['capture', `${s.server.origin}/`, '--output', 'no/such/folder.json'], s.dir);
  assert.equal(unwritable.code, 3, unwritable.out);
  const second = await run(['capture', `${s.server.origin}/`, 'http://127.0.0.1:1/x', '--output', 'before.json'], s.dir);
  assert.equal(second.code, 3, second.out);
});

test('seo: another domain that starts like the server is left as it is', async t => {
  const s = await site(t, { '/': page({ extra: '<link rel="alternate" hreflang="de" href="{origin}9/x"><link rel="alternate" hreflang="fr" href="{origin}?a=1">' }) });
  await s.capture('before.json', '/');
  const fields = s.read('before.json').pages['/'];
  assert.deepEqual(fields['hreflang de'], [`${s.server.origin}9/x`]);
  assert.deepEqual(fields['hreflang fr'], ['/?a=1']);
});

test('seo: an inline svg does not hide the tags after it', async t => {
  const html = `<html><head><link rel="icon" href='data:image/svg+xml,<svg xmlns="x" />'><svg />
    <meta property="og:image" content="/og.png"><title>Real</title></head><body><svg><title>icon</title></svg></body></html>`;
  const s = await site(t, { '/': html });
  await s.capture('before.json', '/');
  const fields = s.read('before.json').pages['/'];
  assert.deepEqual(fields['og:image'], ['/og.png']);
  assert.deepEqual(fields.title, ['Real']);
});

test('seo: an error status is pointed out at capture', async t => {
  const s = await site(t, {});
  const r = await s.capture('before.json', '/gone');
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /\/gone answered 404/);
});
