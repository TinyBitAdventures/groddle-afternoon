/**
 * I414 (ours): a Group Hall's guestbook: its words, its place in the Hall Room and what the site's answer means.
 * Glitch had no guestbook. The site keeps it and settles who may read, sign and remove
 * (groddle-afternoon-site src/HallGuestbook.php); the window and the stand are
 * js/ui/guestbook-window.js. A Tower's guestbook (js/tower-guestbook.js) has the same words and stand. Styles: .hgb-* in style.css and classic.css.
 */

/** The stand and its place in the room are with the hall's other fixtures (Decorate moves all three). */
export { GUEST_STAND, hallBookSpot, standSpot } from './group-hall-social.js?v=d5df23ca';

/** The most letters in a line (the site's HallGuestbook::MAX). */
export const GUEST_MAX = 140;

/** The window's picture: the closed book of the Hall's bookcase. */
export const GUEST_ICON = 'assets/sprites/books/book-forest@3x.webp';

export const GUEST_TEXT = Object.freeze({
  title: 'Guestbook',
  sub: (group) => `${String(group || '').trim() || 'The group'}'s hall`,
  verb: (n) => (n > 0 ? `Read the guestbook (${n} new)` : 'Read the guestbook'),
  tip: (n) => (n > 0 ? `${n} new ${n === 1 ? 'line' : 'lines'} since you last looked` : 'Read what visitors wrote, and sign it'),
  line: 'Your line',
  hint: `One line a day, up to ${GUEST_MAX} letters.`,
  left: (n) => `${n} ${n === 1 ? 'letter' : 'letters'} left`,
  sign: 'Sign',
  signed: 'You signed the guestbook.',
  empty: 'Nobody has signed yet.',
  emptyLine: 'Write a line before you sign.',
  today: 'Today',
  yesterday: 'Yesterday',
  fresh: 'New',
  remove: 'Remove',
  removeAsk: (name) => `Remove ${name}'s line from the guestbook?`,
  removeMine: 'Remove your line from the guestbook?',
  removeYes: 'Remove it',
  removeNo: 'Keep it',
  removed: 'The line is gone from the guestbook.',
  report: 'Report',
  reportTitle: 'Report this line?',
  reportLabel: 'What is wrong with it?',
  reportHint: 'The line and who signed it go to the people who run the game.',
  reportSend: 'Send report',
  reported: 'Thanks. Your report was sent.',
  reportedAlready: 'You have reported that line already.',
  loading: 'Opening the guestbook...',
  offline: 'The guestbook can\'t be reached right now. Try again in a moment.',
});

/** PURE: the site's answer, checked. */
export function normalizeGuestbook(a) {
  const id = (v) => Math.max(0, Math.floor(Number(v) || 0));
  return {
    group: { id: id(a?.group?.id), name: String(a?.group?.name || '').slice(0, 80) },
    member: a?.member === true,
    sign: { ok: a?.sign?.ok === true, text: String(a?.sign?.text || '') },
    pages: (Array.isArray(a?.pages) ? a.pages : []).map((p) => ({
      id: id(p?.id),
      by: String(p?.by?.name || 'Someone').slice(0, 60),
      text: String(p?.text || '').slice(0, 400),
      at: Number(p?.at) || 0,
      mine: p?.mine === true,
      remove: p?.remove === true,
      fresh: p?.fresh === true,
    })).filter((p) => p.id && p.text),
  };
}

/** PURE: the day a line was signed, as the reader's own calendar has it: Today, Yesterday, "Dec 19", with the year once it is another. */
export function guestDay(at, now = Date.now()) {
  const d = new Date(at);
  const t = new Date(now);
  const day = (x) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 86400000;
  const ago = day(t) - day(d);
  if (ago <= 0) return GUEST_TEXT.today;
  if (ago === 1) return GUEST_TEXT.yesterday;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() === t.getFullYear() ? {} : { year: 'numeric' }) });
}
