/**
 * What the scripts remember about a project, in `.claude/`: the validator's
 * baseline, the texts equal on purpose and the source hashes of translations.
 * Written only when a command asks for it.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const BASELINE_PATH = path.join('.claude', 'polyglot-baseline.json');
const SAME_PATH = path.join('.claude', 'polyglot-same.json');
const HASHES_PATH = path.join('.claude', 'polyglot-hashes.json');

/** The parsed file, or `fallback` when it does not exist. A broken file throws. */
function readState(file, fallback) {
  let content;
  try { content = fs.readFileSync(file, 'utf8'); } catch (e) {
    if (e.code === 'ENOENT') return fallback;
    throw e;
  }
  try { return JSON.parse(content); } catch (e) {
    throw new Error(`${file}: invalid JSON - ${e.message}`);
  }
}

function writeState(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
}

const hash = value => crypto.createHash('sha1').update(JSON.stringify(value)).digest('hex').slice(0, 10);

module.exports = { BASELINE_PATH, SAME_PATH, HASHES_PATH, readState, writeState, hash };
