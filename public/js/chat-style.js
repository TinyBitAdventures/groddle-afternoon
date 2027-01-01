/**
 * Bold and italic words in chat (I1291). Glitch let players type the web's b and i tags in every chat and turned
 * all other tags into plain words; here it is stars round the words, as the site's boards do (CommunityText.php):
 * *word* or _word_ italic, **word** or __word__ bold, ***word*** both, and marks may stand inside each other
 * (_**word**_, **all of *this***; W516, montuos 2027-01-01). The marks go, the words are drawn as <em> and <strong>.
 * I1336 (Austin 2026-12-30): the rest of what the boards take. ~~word~~ struck, `word` code, and whole lines: two
 * or more in a row that start "- " or "1. " a list, "> " a quote, lines between ``` and ``` a code block
 * (chatBlocks). One such list line alone stays as typed: "- Mab" signs a message, "1. yes" answers one.
 *
 * I587 (Austin 2026-12-30): ||word|| is a spoiler, covered until each reader presses it. coverSpoilers() is what
 * a place that shows only plain words has (a bubble, a list's preview, a notice): "(spoiler)".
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

import { gameLinkWords, plainGameLinks } from './chat-game-links.js?v=f6935cd8';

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
/** What may stand before and after `code`: faces are drawn with a grave accent too, so it needs clear ends. */
const CODE = /(^|[\s("'])`([^`\s)](?:[^`\n]*[^`\s])?)`(?=$|\s|[.,!?;:)"']+(?:\s|$))/g;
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

/** Bars touch no letter, digit, mark or other bar outside, so taking them away joins nothing. */
const SPOILER = /\|\|(?=[^\s|])((?:(?!\|\|).)*[^\s|])\|\|(?!\|)/gu;
const joinsSpoiler = (c) => Boolean(c) && (WORD.test(c) || /[|*_~]/.test(c));

/** The ||spoilers|| of one line: { a, b } with their bars. Bars in `code` are the code's own. */
function spoilersOf(line) {
  const out = [];
  if (!line.includes('||')) return out;
  let s = line;
  for (const { a, b } of codesOf(line)) s = s.slice(0, a) + OPAQUE.repeat(b - a) + s.slice(b);
  for (const m of s.matchAll(SPOILER)) {
    const [a, b] = [m.index, m.index + m[0].length];
    if (SOMETHING.test(m[1]) && !joinsSpoiler(charBefore(s, a)) && !joinsSpoiler(charAfter(s, b)) && !joinsWords(s, a, a + 2, -1) && !joinsWords(s, b - 2, b, 1)) out.push({ a, b });
  }
  return out;
}

/** What stands for a spoiler where it cannot be opened. */
export const SPOILER_WORD = '(spoiler)';

/** PURE: `text` with every spoiler covered, for a place that shows plain words. */
export function coverSpoilers(text) {
  const s = String(text ?? '');
  if (!s.includes('||')) return s;
  return s.split('\n').map((line) => {
    let out = '';
    let at = 0;
    for (const { a, b } of spoilersOf(line)) {
      out += line.slice(at, a) + SPOILER_WORD;
      at = b;
    }
    return out + line.slice(at);
  }).join('\n');
}

/** PURE: what "/spoiler words" says: each line covered. '' for no words, null for another text. */
export function spoilerCommand(text) {
  const m = /^\s*\/spoiler(?:\s+([\s\S]*))?$/i.exec(String(text ?? ''));
  if (!m) return null;
  return String(m[1] || '').split('\n').map((l) => l.replace(/\s*\|\|+\s*/g, ' ').trim()).filter(Boolean).map((l) => `||${l}||`).join('\n');
}

/** The most of a line that is quoted. */
export const QUOTE_CHARS = 140;

/** PURE: a line with the lines it quotes left out; itself when nothing else is in it. */
export function withoutQuotes(text) {
  const s = String(text ?? '');
  if (!/^\s*>\s/m.test(s)) return s;
  return s.split('\n').filter((l) => !QUOTE.test(l)).join('\n').trim() || s;
}

/**
 * PURE: the line that answers `name`'s with their words over it: "> Ada: what they said" and an empty line to
 * write on. One line, cut at a word; what they quoted themselves is left out, and a spoiler that would be cut
 * is covered.
 */
export function quoteOf(name, text) {
  // Their @ goes: a quote calls nobody again.
  let words = withoutQuotes(gameLinkWords(text).text).replace(/```/g, ' ').replace(/(^|\s)@(?=\S)/g, '$1').replace(/\s+/g, ' ').trim();
  if (words.length > QUOTE_CHARS) {
    words = coverSpoilers(words).slice(0, QUOTE_CHARS);
    words = `${words.slice(0, Math.max(words.lastIndexOf(' '), QUOTE_CHARS / 2)).trim()}…`;
  }
  return words ? `> ${String(name || 'Someone').trim()}: ${words}\n` : '';
}

/** The `code` of one line: { a, b } with its marks. */
function codesOf(s) {
  const out = [];
  if (!s.includes('`')) return out;
  for (const m of s.matchAll(CODE)) {
    const a = m.index + m[1].length;
    const b = m.index + m[0].length;
    if (SOMETHING.test(m[2]) && !joinsWords(s, a, a + 1, -1) && !joinsWords(s, b - 1, b, 1)) out.push({ a, b });
  }
  return out;
}

/** One run of marks: stars, underscores and waves, each kind once, in any order ("***", "_**", "~~*"). */
const MARK_RUN = /^(?!.*\*[^*]+\*)(?!.*_[^_]+_)(?!.*~[^~]+~)(?:\*{1,3}|_{1,3}|~~)+$/;
/** What may stand between an underscore and its words: a sentence's end inside it ("_Really?_"), a quote's start. */
const ENDS = /[.,!?;:)"'\u2019\u201D\u2026%]/;
const STARTS = /["'(\u2018\u201C:\u00BF\u00A1]/;

/** What a run of marks makes of its words. */
const styleOf = (mark) => {
  const stars = mark.split('*').length - 1;
  const lines = mark.split('_').length - 1;
  return { bold: stars > 1 || lines > 1, italic: stars % 2 === 1 || lines % 2 === 1, struck: mark.includes('~') };
};
const mirror = (mark) => [...mark].reverse().join('');

/** Whether underscores at [a, b) touch words inside (faces are drawn with them: "^_^", "-_-", "(._.)"). */
function underscoreTouches(s, a, b, out) {
  const step = out < 0 ? 1 : -1;
  let i = out < 0 ? b : a;
  const at = () => (step > 0 ? charAfter(s, i) : charBefore(s, i));
  while (at() && (step > 0 ? STARTS : ENDS).test(at())) i += step;
  return SOMETHING.test(at());
}

/** The marks of one line: { a, b, mark, open, close }. */
function marksOf(s) {
  const own = [];
  for (const m of s.matchAll(GRAWLIX_STAR)) own.push(m.index + 6);
  const out = [];
  for (const m of s.matchAll(/[*_~]+/g)) {
    const a = m.index;
    const b = a + m[0].length;
    if (!MARK_RUN.test(m[0]) || own.some((i) => i >= a && i < b)) continue;
    const before = charBefore(s, a);
    const after = charAfter(s, b);
    const free = (c) => !c || !WORD.test(c);
    const touches = (c, way) => (/^_+$/.test(m[0]) ? underscoreTouches(s, a, b, way) : c !== '' && !/\s/.test(c));
    const open = free(before) && touches(after, -1) && !joinsWords(s, a, b, -1);
    const close = free(after) && touches(before, 1) && !joinsWords(s, a, b, 1);
    if (open || close) out.push({ a, b, mark: m[0], open, close });
  }
  return out;
}

/** The marks a closing run ends together, the innermost first ("**all of *this***"), or null. */
function closesTogether(open, m) {
  const pairs = [];
  let left = m.mark;
  for (let i = open.length - 1; left && i >= 0; i -= 1) {
    const mark = mirror(open[i].mark);
    if (!left.startsWith(mark)) return null;
    const a = m.b - left.length;
    pairs.push({ open: open[i], close: { a, b: a + mark.length, mark }, keep: false });
    left = left.slice(mark.length);
  }
  return left ? null : pairs;
}

/** The styled runs of one line: { open, close (marks), keep (the marks are drawn too) }, no two crossing. */
function runsOf(line) {
  // What is in `code` is no mark: it stands as a link does.
  let s = line;
  for (const { a, b } of codesOf(line)) s = s.slice(0, a) + OPAQUE.repeat(b - a) + s.slice(b);
  const pairs = [];
  let open = [];
  for (const m of marksOf(s)) {
    if (m.close) {
      const at = open.findLastIndex((o) => mirror(o.mark) === m.mark);
      if (at >= 0) {
        const o = open[at];
        const words = s.slice(o.b, m.a);
        if (SOMETHING.test(words) && !(m.mark === '_' && /(?<![*_~])_(?![*_~])/.test(words))) {
          pairs.push({ open: o, close: m, keep: false });
          // A mark left open before this one stays as typed ("*first, it was *much* better*").
          open = open.slice(0, at).filter((x) => x.mark !== o.mark);
        }
        continue;
      }
      const ends = closesTogether(open, m);
      if (ends && ends.every((p) => SOMETHING.test(s.slice(p.open.b, m.a)))) {
        pairs.push(...ends);
        open = open.slice(0, -ends.length);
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
 * PURE: `text` as the pieces to draw, in order: { from, to, bold, italic, struck, code, spoiler (which one) } over its own characters, the marks that
 * style something left out. null when nothing is styled.
 */
export function styleRanges(text) {
  const s = String(text ?? '');
  if (!/[*_~`]|\|\|/.test(s)) return null;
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
      const style = styleOf(open.mark);
      for (const as of ['bold', 'italic', 'struck']) if (style[as]) spans.push({ from, to, as });
      for (const x of keep ? [from, to] : [open.a, open.b, close.a, close.b]) cuts.add(x);
    }
    for (const { a, b } of codesOf(line)) {
      any = true;
      skip.add(a);
      skip.add(b - 1);
      spans.push({ from: a + 1, to: b - 1, as: 'code' });
      for (const x of [a, a + 1, b - 1, b]) cuts.add(x);
    }
    for (const { a, b } of spoilersOf(line)) {
      any = true;
      skip.add(a);
      skip.add(b - 2);
      spans.push({ from: a + 2, to: b - 2, as: 'spoiler' });
      for (const x of [a, a + 2, b - 2, b]) cuts.add(x);
    }
    const at = [...cuts].sort((a, b) => a - b);
    for (let i = 0; i + 1 < at.length; i += 1) {
      const [from, to] = [at[i], at[i + 1]];
      if (skip.has(from)) continue;
      const on = spans.filter((x) => from >= x.from && to <= x.to);
      const is = (as) => on.some((x) => x.as === as);
      out.push({ from: base + from, to: base + to, bold: is('bold'), italic: is('italic'), ...(is('struck') ? { struck: true } : {}), ...(is('code') ? { code: true } : {}), ...(is('spoiler') ? { spoiler: base + on.find((x) => x.as === 'spoiler').from } : {}) });
    }
    base += line.length + 1;
    if (base <= s.length) out.push({ from: base - 1, to: base, bold: false, italic: false });
  }
  return any ? out : null;
}

const FENCE = /^\s*```[\w+#-]{0,20}\s*$/;
const FENCE_END = /^\s*```\s*$/;
const LIST = /^\s*(?:([-*+])|(\d{1,3})[.)])\s+(?=\S)/;
const QUOTE = /^\s*>\s+(?=\S)/;

/**
 * PURE (I1336): a message's lists, quotes and code blocks, in order with the plain lines between them:
 * { kind: 'text' | 'ul' | 'ol' | 'quote' | 'code', lines: [{ from, to, n? }] } over its own characters, a line's own
 * mark left out (`n`: the number typed). null when it has none.
 */
export function chatBlocks(text) {
  const s = String(text ?? '');
  if (!/^\s*(?:[-*+>]|\d{1,3}[.)])\s|^\s*```/m.test(s)) return null;
  const lines = [];
  let base = 0;
  for (const line of s.split('\n')) {
    lines.push({ from: base, to: base + line.length, line });
    base += line.length + 1;
  }
  const listKind = (l) => { const m = l && LIST.exec(l.line); return m ? (m[1] ? 'ul' : 'ol') : ''; };
  const out = [];
  const add = (kind, row) => {
    const last = out.at(-1);
    if (last?.kind === kind) last.lines.push(row);
    else out.push({ kind, lines: [row] });
  };
  for (let i = 0; i < lines.length; i += 1) {
    const l = lines[i];
    if (FENCE.test(l.line)) {
      const end = lines.findIndex((x, k) => k > i && FENCE_END.test(x.line));
      if (end > i + 1) {
        out.push({ kind: 'code', lines: lines.slice(i + 1, end).map(({ from, to }) => ({ from, to })) });
        i = end;
        continue;
      }
    }
    // An empty line parts two paragraphs; beside a list, a quote or code the block's own room does.
    if (!l.line.trim()) {
      if (out.at(-1)?.kind === 'text') add('text', { from: l.from, to: l.to, gap: true });
      continue;
    }
    const kind = listKind(l);
    if (kind && (listKind(lines.slice(i + 1).find((x) => x.line.trim())) === kind || out.at(-1)?.kind === kind)) {
      const m = LIST.exec(l.line);
      add(kind, { from: l.from + m[0].length, to: l.to, ...(m[2] ? { n: Number(m[2]) } : {}) });
      continue;
    }
    const q = QUOTE.exec(l.line);
    if (q) add('quote', { from: l.from + q[0].length, to: l.to });
    else add('text', { from: l.from, to: l.to });
  }
  for (const b of out) if (b !== out.at(-1) && b.lines.at(-1).gap) b.lines.pop();
  return out.some((b) => b.kind !== 'text') ? out : null;
}

/**
 * PURE: a line where only one plain style can be drawn (the speech bubble over a player, a list's one-line
 * preview): the double stars of bold words go, *waves* and the rest stay as typed. A spoiler is covered there,
 * and the words a line answers are left out. A link to an item or a place is its name (js/chat-game-links.js).
 */
export function withoutBoldMarks(text) {
  const s = coverSpoilers(withoutQuotes(plainGameLinks(text)));
  if (!/\*\*|__/.test(s)) return s;
  return s.split('\n').map((line) => {
    const gone = runsOf(line).filter((r) => styleOf(r.open.mark).bold).flatMap((r) => [r.open, r.close]).sort((x, y) => x.a - y.a);
    let out = '';
    let at = 0;
    for (const m of gone) {
      out += line.slice(at, m.a);
      at = m.b;
    }
    return out + line.slice(at);
  }).join('\n');
}
