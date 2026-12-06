/**
 * Read and deleted, the same in the game, on the website's Mailbox and on the phone (lane mail1206,
 * Austin 2026-12-05; the site keeps them, groddle-afternoon-site src/LedgerMail.php read_at and
 * deleted_at). Glitch kept is_read on the letter and told its website each time it changed
 * (inc_mail.js mail_read 588-605: "send callback to www so it can update unread count on mobile"), and
 * deleted a letter only once nothing was left in it (MailReadUI.as:540-541). Here read anywhere is read
 * everywhere and deleted anywhere is deleted everywhere; nothing is ever marked unread again. Its own
 * module, loaded by the game's player mail feature only (the phone page has a budget, and reads the
 * marks in js/phone/companion-data.js mergePlayerMail).
 */

import { parcelWaits } from './player-mail.js?v=70562124';

/**
 * What the site's answer (GET groddle/v1/mail) says: the letters it lists to you, those read, and those
 * deleted.
 */
export function siteMarks(answer) {
  const listed = new Set();
  const read = new Set();
  for (const letter of Array.isArray(answer?.letters) ? answer.letters : []) {
    const id = String(letter?.id || '');
    if (!/^[0-9a-f]{16}$/.test(id) || (letter.box !== 'in' && letter.box !== 'returned')) continue;
    listed.add(id);
    if (letter.read === true) read.add(id);
  }
  const deleted = new Set((Array.isArray(answer?.deleted) ? answer.deleted : []).map(String).filter((id) => /^[0-9a-f]{16}$/.test(id)));
  return { listed, read, deleted };
}

/**
 * The site's marks onto the mailbox's rows (a letter from the site: playerMail set, not one you sent):
 * read there is read here, deleted there is deleted here. Returns how many rows changed.
 */
export function applySiteMarks(rows, marks) {
  let changed = 0;
  for (const m of Array.isArray(rows) ? rows : []) {
    if (!m?.playerMail || m.outgoing) continue;
    if (marks.read.has(m.playerMail) && !m.read) {
      m.read = true;
      changed += 1;
    }
    if (marks.deleted.has(m.playerMail) && !m.deleted) {
      m.deleted = true;
      m.read = true;
      changed += 1;
    }
  }
  return changed;
}

/**
 * What this save knows that the site does not yet: letters the site lists that were read here (to
 * POST mail/read), and those deleted here with nothing left to collect (to POST mail/delete). `tried`
 * holds ids the site refused, never asked again. At most PLAYER_MAIL_MARK_MAX of each.
 */
export const PLAYER_MAIL_MARK_MAX = 100;
export function marksToSend(rows, marks, tried = new Set()) {
  const read = [];
  const del = [];
  for (const m of Array.isArray(rows) ? rows : []) {
    const id = m?.playerMail;
    if (!id || m.outgoing || !marks.listed.has(id) || tried.has(id)) continue;
    if (m.deleted) {
      if (!parcelWaits(m) && del.length < PLAYER_MAIL_MARK_MAX && !del.includes(id)) del.push(id);
    } else if (m.read && !marks.read.has(id) && read.length < PLAYER_MAIL_MARK_MAX && !read.includes(id)) {
      read.push(id);
    }
  }
  return { read, delete: del };
}
