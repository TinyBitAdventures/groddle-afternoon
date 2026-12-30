/**
 * Bold and italic words in chat (I1291). Glitch let players type the web's b and i tags in every chat and turned
 * all other tags into plain words; here it is stars round the words, as the site's boards do (CommunityText.php):
 * *word* italic, **word** bold, _word_ italic. The marks go, the words are drawn as <em> and <strong>.
 *
 * Only the drawing changes: a line is sent, kept, filtered, reported and edited as it was typed.
 *
 * A mark counts only when it touches the words inside it, touches no letter, digit or other mark outside it, and
 * closes on its own line. So "5 * 3 * 2", a correction ("*first", "Lol*"), "^_^", "-_-", snake_case and a word
 * hidden by the word filter stay as typed. A line that is nothing but one starred action ("*hides*") goes italic
 * and keeps its stars, so it still reads as an action.
 *
 * This is the one copy of the rule: every chat in the game and on the website draws its lines through
 * js/chat-links.js appendLinkedText, which asks styleRanges. tests/fixtures/chat-style-cases.json has the cases.
 *
 * Taking a mark away must never put a word together that the word filter (js/word-filter.js) reads in two pieces
 * ("f-*u*-..."): joinsWords() leaves such a mark as typed.
 */

const WORD = /[\p{L}\p{N}]/u;
/** What a styled run needs in it: a letter, a digit, an emoji, or a link (OPAQUE). */
const SOMETHING = /[\p{L}\p{N}\p{Extended_Pictographic}\uFFFC]/u;
/** Stands for a link in the text styleRanges reads (its own stars and underscores are its address's). */
export const OPAQUE = '\uFFFC';
/** The seventh symbol of the filter's row (js/word-filter.js SYMBOLS) is a star of its own. */
const GRAWLIX_STAR = /#!@\$%&\*/g;
/** js/word-filter.js: what may stand inside a word, and what may join its pieces. */
const FILTER_WORD = /[A-Za-z0-9@$!]/;
const FILTER_JOIN = /[.\-_*'`]/;
/** js/word-filter.js JOIN_MAX: a longer piece is never joined to another. */
const FILTER_PIECE = 2;

const charBefore = (s, i) => {
  if (i <= 0) return '';
  const low = s.charCodeAt(i - 1);
  return low >= 0xdc00 && low <= 0xdfff && i > 1 ? s.slice(i - 2, i) : s[i - 1];
};
const charAfter = (s, i) => (i < s.length ? String.fromCodePoint(s.codePointAt(i)) : '');

/** Whether the filter would read the words either side of the mark at [a, b) as one once it is gone. `out`: which way is outside (-1 before it, 1 after). */
function joinsWords(s, a, b, out) {
  const outer = (k) => (out < 0 ? s[a - 1 - k] : s[b + k]) || '';
  const inner = (k) => (out < 0 ? s[b + k] : s[a - 1 - k]) || '';
  let k = 0;
  // "wow*!" is only punctuation; "*sh*!..." is not.
  while (outer(k) === '!') k += 1;
  const next = outer(k);
  if (k && (out < 0 || FILTER_WORD.test(next) || next === '*')) return true;
  if (k) return false;
  if (FILTER_WORD.test(next)) return true;
  if (!FILTER_JOIN.test(next)) return false;
  if (!FILTER_WORD.test(outer(1)) && outer(1) !== '*' && outer(1) !== '_') return false;
  let piece = 0;
  while (piece <= FILTER_PIECE && FILTER_WORD.test(inner(piece))) piece += 1;
  return piece <= FILTER_PIECE;
}

/** The marks of one line: { a, b, mark, open, close }. */
function marksOf(s) {
  const own = new Set();
  for (const m of s.matchAll(GRAWLIX_STAR)) own.add(m.index + 6);
  const out = [];
  for (const m of s.matchAll(/\*+|_+/g)) {
    const a = m.index;
    const b = a + m[0].length;
    if (m[0].length > (m[0][0] === '*' ? 2 : 1) || own.has(a)) continue;
    const before = charBefore(s, a);
    const after = charAfter(s, b);
    const free = (c) => !c || !(WORD.test(c) || c === '*' || c === '_');
    // An underscore touches a letter or a digit inside (faces are drawn with them); a star anything but a space.
    const touches = (c) => (m[0] === '_' ? WORD.test(c) || c === OPAQUE : c !== '' && !/[\s*]/.test(c));
    const open = free(before) && touches(after) && !joinsWords(s, a, b, -1);
    const close = free(after) && touches(before) && !joinsWords(s, a, b, 1);
    if (open || close) out.push({ a, b, mark: m[0], open, close });
  }
  return out;
}

/** The styled runs of one line: { open, close (marks), keep (the marks are drawn too) }, no two crossing. */
function runsOf(s) {
  const pairs = [];
  let open = [];
  for (const m of marksOf(s)) {
    if (m.close) {
      const at = open.findLastIndex((o) => o.mark === m.mark);
      if (at >= 0) {
        const o = open[at];
        const words = s.slice(o.b, m.a);
        if (SOMETHING.test(words) && !(m.mark === '_' && words.includes('_'))) {
          pairs.push({ open: o, close: m, keep: false });
          // A mark left open before this one stays as typed ("*first, it was *much* better*").
          open = open.slice(0, at).filter((x) => x.mark !== m.mark);
        }
        continue;
      }
    }
    if (m.open) open.push(m);
  }
  const [one] = pairs;
  if (pairs.length === 1 && one.open.mark === '*' && !s.slice(0, one.open.a).trim() && !s.slice(one.close.b).trim()) one.keep = true;
  return pairs;
}

/**
 * PURE: `text` as the pieces to draw, in order: { from, to, bold, italic } over its own characters, the marks that
 * style something left out. null when nothing is styled.
 */
export function styleRanges(text) {
  const s = String(text ?? '');
  if (!/[*_]/.test(s)) return null;
  const out = [];
  let any = false;
  let base = 0;
  for (const line of s.split('\n')) {
    const cuts = new Set([0, line.length]);
    const skip = new Set();
    const spans = [];
    for (const { open, close, keep } of runsOf(line)) {
      any = true;
      if (!keep) {
        skip.add(open.a);
        skip.add(close.a);
      }
      const [from, to] = keep ? [open.a, close.b] : [open.b, close.a];
      spans.push({ from, to, bold: open.mark === '**' });
      for (const x of keep ? [from, to] : [open.a, open.b, close.a, close.b]) cuts.add(x);
    }
    const at = [...cuts].sort((a, b) => a - b);
    for (let i = 0; i + 1 < at.length; i += 1) {
      const [from, to] = [at[i], at[i + 1]];
      if (skip.has(from)) continue;
      const on = spans.filter((x) => from >= x.from && to <= x.to);
      out.push({ from: base + from, to: base + to, bold: on.some((x) => x.bold), italic: on.some((x) => !x.bold) });
    }
    base += line.length + 1;
    if (base <= s.length) out.push({ from: base - 1, to: base, bold: false, italic: false });
  }
  return any ? out : null;
}

/**
 * PURE: a line where only one plain style can be drawn (the speech bubble over a player, a list's one-line
 * preview): the double stars of bold words go, *waves* and the rest stay as typed.
 */
export function withoutBoldMarks(text) {
  const s = String(text ?? '');
  if (!s.includes('**')) return s;
  return s.split('\n').map((line) => {
    const gone = runsOf(line).filter((r) => r.open.mark === '**').flatMap((r) => [r.open, r.close]).sort((x, y) => x.a - y.a);
    let out = '';
    let at = 0;
    for (const m of gone) {
      out += line.slice(at, m.a);
      at = m.b;
    }
    return out + line.slice(at);
  }).join('\n');
}
