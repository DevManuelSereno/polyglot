/** ICU MessageFormat, the syntax of next-intl: only argument names count, never the text of a branch. */

const { test } = require('node:test');
const assert = require('node:assert');
const { icuArgs, variables, checkSyntax } = require('../scripts/lib/formats/icu');

const args = message => [...icuArgs(message)].sort();

test('icu: plain and formatted arguments', () => {
  assert.deepEqual(args('Hello, {name}'), ['name']);
  assert.deepEqual(args('{ day, date, long } at {hour,time,short}'), ['day', 'hour']);
  assert.deepEqual(args('{price, number, ::currency/EUR}'), ['price']);
  assert.deepEqual(args('No arguments'), []);
});

test('icu: the text of plural branches is not an argument', () => {
  assert.deepEqual(args('{count, plural, =0 {no files} one {# file} other {# files}}'), ['count']);
  assert.deepEqual(args('{place, selectordinal, one {#st} two {#nd} other {#th}}'), ['place']);
});

test('icu: select, and arguments nested inside branches', () => {
  assert.deepEqual(args('{gender, select, female {her} male {his} other {their}}'), ['gender']);
  assert.deepEqual(args('{count, plural, one {{name} has # file in {folder}} other {{name} has # files}}'), ['count', 'folder', 'name']);
  assert.deepEqual(args('{kind, select, a {{count, plural, one {x {inner}} other {y}}} other {z}} after {last}'), ['count', 'inner', 'kind', 'last']);
});

test('icu: apostrophes quote braces, and are plain text elsewhere', () => {
  assert.deepEqual(args("Type '{name}' to confirm"), []);
  assert.deepEqual(args("'{' {real} '}'"), ['real']);
  assert.deepEqual(args("Don't remove {name}"), ['name']);
  assert.deepEqual(args("It''s {name}"), ['name']);
  assert.deepEqual(args("''{name}''"), ['name']);
  assert.deepEqual(args("{count, plural, one {'#' {item}} other {#}}"), ['count', 'item']);
});

test('icu: unfinished messages do not hang or throw', () => {
  for (const broken of ['{', '{name', '{n, plural, one {x', "'{never closed", '}']) {
    assert.doesNotThrow(() => icuArgs(broken), broken);
  }
});

test('icu: the sorted names the pending report compares', () => {
  assert.deepEqual(variables('{b} and {a, number} and {b}'), ['a', 'b']);
});

test('icu: the pending report ignores the text of a one-word plural branch', () => {
  assert.deepEqual(variables('{n, plural, one {file} other {files}}'), ['n']);
});

test('icu: an argument without a name is a syntax problem', () => {
  for (const bad of ['Hi {}', '{ }', '{, number}', '{n, plural, one {a {}} other {b}}']) {
    assert.deepEqual(checkSyntax(bad), ['empty argument {}'], bad);
  }
  for (const good of ["'{}'", '{n, plural, one {} other {x}}', 'Hi {name}', '{']) {
    assert.deepEqual(checkSyntax(good), [], good);
  }
});
