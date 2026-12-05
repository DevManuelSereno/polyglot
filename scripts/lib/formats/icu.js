/** ICU MessageFormat, the syntax of next-intl. */

/** Reads an ICU message: its argument names and how many arguments have none (`{}`). */
function scan(message) {
  const names = new Set();
  let unnamed = 0;
  let i = 0;
  function skipQuoted() {
    if (message[i + 1] === "'") { i += 2; return; }
    const end = message.indexOf("'", i + 1);
    i = end === -1 ? message.length : end + 1;
  }
  function parseMessage(nested) {
    while (i < message.length) {
      const c = message[i];
      if (c === "'" && /[{}'#]/.test(message[i + 1] || '')) skipQuoted();
      else if (c === '{') { i++; parseArg(); }
      else if (c === '}' && nested) { i++; return; }
      else i++;
    }
  }
  function readUntil(stops) {
    const start = i;
    while (i < message.length && !stops.includes(message[i])) i++;
    return message.slice(start, i).trim();
  }
  function parseArg() {
    const name = readUntil([',', '}']);
    if (!name && (message[i] === '}' || message[i] === ',')) unnamed++;
    if (name && /^[\p{L}_][\p{L}\p{N}_]*$/u.test(name)) names.add(name);
    if (message[i] === '}') { i++; return; }
    i++;
    const type = readUntil([',', '}']);
    if (message[i] === '}') { i++; return; }
    i++;
    if (/^(plural|select|selectordinal)$/.test(type)) {
      while (i < message.length) {
        readUntil(['{', '}']);
        if (message[i] === '}') { i++; return; }
        i++;
        parseMessage(true);
      }
    } else {
      let depth = 1;
      while (i < message.length && depth > 0) { if (message[i] === '{') depth++; else if (message[i] === '}') depth--; i++; }
    }
  }
  parseMessage(false);
  return { names, unnamed };
}

/** Argument names of an ICU message (`{count, plural, one {# item} other {# items}}` → count). */
const icuArgs = message => scan(message).names;
const variables = text => [...icuArgs(String(text))].sort();
const checkSyntax = message => scan(message).unnamed ? ['empty argument {}'] : [];

module.exports = {
  icuArgs,
  variables,
  checkSyntax,
};
