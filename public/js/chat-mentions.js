/**
 * Calling a player by name in chat (I1340, Austin 2026-12-30; ours, Glitch had none): "@Femke" in what is said
 * stands out as a name, and for the player it names the whole line does, with a notice when they were not looking.
 *
 * It is words, not an address: the line is sent and kept as typed, and each page finds the names in it. A name may
 * have spaces ("@The Catface"), so an @ is read against the names the page has met (noteName: whoever spoke, stands
 * on the street or is a buddy) and the reader's own, the longest first. A name that starts with "The " answers to the
 * rest of it too ("@catface"). The website keeps the same rule for its bell (src/ChatHistory.php mentionNotices).
 *
 * No @everyone: only a player's own name calls them.
 */

/** Names kept at most; past it the oldest goes. */
export const NAMES_KEPT = 600;
/** A name's most letters (the server's own cap is lower). */
const NAME_MAX = 40;
const WORD = /[\p{L}\p{N}_]/u;

const known = new Map(); // lower case -> as written
let me = '';

const clean = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);

/** A name this page has met. */
export function noteName(name) {
  const n = clean(name);
  if (n.length < 2) return;
  const k = n.toLowerCase();
  known.delete(k);
  known.set(k, n);
  if (known.size > NAMES_KEPT) known.delete(known.keys().next().value);
}

/** Who reads this page. */
export function setMyName(name) {
  me = clean(name);
}
export const myName = () => me;

/** The names met, the latest first, without the reader's own. */
export const knownNames = () => [...known.values()].reverse().filter((n) => n.toLowerCase() !== me.toLowerCase());

/** PURE: the words a name answers to after an @, in lower case. */
export function callsOf(name) {
  const n = clean(name).toLowerCase();
  if (n.length < 2) return [];
  const rest = n.startsWith('the ') ? n.slice(4).trim() : '';
  return rest.length > 1 ? [n, rest] : [n];
}

/** Whether an @ here starts a call: at the start, or after something that is no word ("a@b.net" is an address). */
const opens = (s, i) => i === 0 || !(WORD.test(s[i - 1]) || /[@./:]/.test(s[i - 1]));

/**
 * PURE: a line's words and the names called in it, in order: [{ text }] and [{ text: '@Femke', name, mine }].
 * `names`: as written; `mine`: the reader's own.
 */
export function mentionSegments(text, { names = [...known.values()], mine = me } = {}) {
  const s = String(text ?? '');
  if (!s.includes('@')) return s ? [{ text: s }] : [];
  const calls = [...new Set([...(mine ? [mine] : []), ...names])]
    .flatMap((name) => callsOf(name).map((call) => ({ call, name })))
    .sort((a, b) => b.call.length - a.call.length);
  const out = [];
  let at = 0;
  for (let i = s.indexOf('@'); i >= 0; i = s.indexOf('@', i + 1)) {
    if (i < at || !opens(s, i)) continue;
    const rest = s.slice(i + 1, i + 1 + NAME_MAX + 2);
    const hit = calls.find(({ call }) => rest.slice(0, call.length).toLowerCase() === call && !WORD.test(rest[call.length] || ' '));
    if (!hit) continue;
    if (i > at) out.push({ text: s.slice(at, i) });
    at = i + 1 + hit.call.length;
    out.push({ text: s.slice(i, at), name: hit.name, mine: Boolean(mine) && hit.name.toLowerCase() === mine.toLowerCase() });
  }
  if (at < s.length) out.push({ text: s.slice(at) });
  return out;
}

/** PURE: whether a line calls this player. */
export const callsMe = (text, mine = me) => Boolean(mine) && mentionSegments(text, { names: [], mine }).some((seg) => seg.mine);

/** PURE: what is being typed after an @ before the caret ({ from, typed }), or null. Names have spaces, so words follow until no name fits. */
export function callAt(text, caret) {
  const s = String(text ?? '').slice(0, caret);
  const from = s.lastIndexOf('@');
  if (from < 0 || !opens(s, from)) return null;
  const typed = s.slice(from + 1);
  return typed.length <= NAME_MAX && !/[\n@]|^\s|\s\s/.test(typed) ? { from, typed } : null;
}

/** PURE: the names that fit what is typed: those that start with it, then those with a later word that does. */
export function matchNames(typed, names = knownNames()) {
  const t = String(typed || '').toLowerCase();
  const starts = names.filter((n) => callsOf(n).some((c) => c.startsWith(t)));
  return t ? [...starts, ...names.filter((n) => !starts.includes(n) && n.toLowerCase().split(/[\s_-]+/).some((w) => w.startsWith(t)))] : starts;
}
