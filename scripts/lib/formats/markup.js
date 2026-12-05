/** Tags and links inside a message, which a translation has to keep. */

const TAG_RE = /<(\/?)([A-Za-z0-9][\w.-]*)(?:\s[^<>]*?)?\s*(\/?)>/g;
// A link written in Chinese, Japanese or Korean text ends where their characters begin
const LINK_RE = /(?:https?:\/\/|mailto:|tel:)[^\s"'<>(){}\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]+|(?<=\bhref=["'])[^"']+|(?<=\]\()[^)\s]+/g;

/**
 * What a message marks up: `<b>`, `</b>`, `<br/>` and link targets. Counted
 * once each, since plural branches repeat them a different number of times per
 * language. `openingTags: false` for formats whose args already list those.
 */
function markup(message, { openingTags = true } = {}) {
  const found = new Set();
  for (const [, closing, name, selfClosing] of message.matchAll(TAG_RE)) {
    if (closing) found.add(`</${name}>`);
    else if (openingTags) found.add(selfClosing ? `<${name}/>` : `<${name}>`);
  }
  for (const [link] of message.matchAll(LINK_RE)) found.add(link.replace(/[.,;:!?]+$/, ''));
  return found;
}

module.exports = { markup };
