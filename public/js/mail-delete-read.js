/**
 * Delete all read mail (#1884, I851; ours: Glitch deleted a letter at a time, MailReadUI.as 533-558).
 * One button at the foot of the mail window's list (Inbox and Archived, each its own letters) deletes
 * every letter there already read. It asks once, with how many go and how many stay and why. What always
 * stays: a letter not read, and one that still holds an item or currants (the rule a single letter has,
 * MailReadUI.as 540-541 "You still have attachments!").
 *
 * Letters from players are the site's: they go in one request (features/player-mail-feature.js
 * mailDeleteRead, POST mail/delete), the site deletes only the player's own letters with nothing left in
 * them, and what it keeps stays here too. Every other letter (the game's own, all of solo's) is in the save.
 */

import { mailHolds } from './mailbox.js?v=4d3ac590';

/** The most letters one press deletes: a whole mailbox (js/mailbox.js MAILBOX_KEEP, the site's LedgerMail::DELETE_MAX). */
export const MAIL_SWEEP_MAX = 250;

/** PURE: of a folder's letters (js/mailbox.js listMailboxMessages), those that go and how many stay, by why. */
export function readMailSweep(rows = []) {
  const go = [];
  let unread = 0;
  let holding = 0;
  for (const m of Array.isArray(rows) ? rows : []) {
    if (!m || m.outgoing || m.deleted) continue;
    if (!m.read) unread += 1;
    else if (mailHolds(m)) holding += 1;
    else if (go.length < MAIL_SWEEP_MAX) go.push(m);
  }
  return { go, unread, holding };
}

const letters = (n) => `${n} ${n === 1 ? 'letter' : 'letters'}`;
const holdingLine = (n) => (n === 1 ? '1 stays: it still holds something.' : `${n} stay: they still hold something.`);

export const MAIL_SWEEP_TEXT = Object.freeze({
  button: 'Delete all read mail',
  busy: 'Deleting...',
  title: 'Delete all read mail?',
  yes: 'Delete them',
  no: 'Keep them',
  offline: 'The post office is not answering, so nothing was deleted. Try again in a moment.',
  ask: ({ go, unread, holding }, archived = 0) => [
    `${letters(go.length)} you have read ${go.length === 1 ? 'goes' : 'go'} for good.`,
    unread ? (unread === 1 ? '1 stays: you have not read it.' : `${unread} stay: you have not read them.`) : '',
    holding ? holdingLine(holding) : '',
    archived ? 'Archived letters stay too.' : '',
  ].filter(Boolean).join(' '),
  done: (n, kept = 0) => [n ? `Deleted ${letters(n)}.` : 'Nothing was deleted.', kept ? holdingLine(kept) : ''].filter(Boolean).join(' '),
});

/**
 * Deletes the letters the player said yes to. `rows()` gives the folder's letters now (a letter that no
 * longer qualifies is left alone), `site(rows)` asks the site about those from players (a Promise of
 * { ok, kept: [row id], text }, or null when there is no post office to ask), `remove(id)` takes one out
 * of the save. Resolves { ok, deleted, kept, text }.
 */
export async function deleteReadMail(ids, { rows, site, remove }) {
  const agreed = new Set(ids);
  const go = readMailSweep(rows()).go.filter((m) => agreed.has(m.id));
  const players = go.filter((m) => m.playerMail);
  let kept = new Set();
  if (players.length) {
    const answer = await site(players);
    if (!answer?.ok) return { ok: false, deleted: 0, kept: 0, text: answer?.text || MAIL_SWEEP_TEXT.offline };
    kept = new Set(answer.kept);
  }
  let deleted = 0;
  for (const m of go) if (!kept.has(m.id) && remove(m.id)?.ok) deleted += 1;
  return { ok: true, deleted, kept: kept.size, text: MAIL_SWEEP_TEXT.done(deleted, kept.size) };
}
