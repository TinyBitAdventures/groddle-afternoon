/**
 * Live chat message editing with revision history viewable by all viewers.
 *
 * - Who can edit: the message author, on any kept line (or thread reply) in Global Chat,
 *   Live Help, Trade Channel, Greeters, a player group's chat, or an IM conversation. Never Local, party, or notes.
 * - Who can view edit history: every signed-in viewer who may read that channel, group, or IM (IMs: strictly the two participants).
 * - How: clicking the Edit button opens an inline edit form in the Social drawer; saving calls
 *   POST /groddle/v1/chat/channels/<key>/lines/<lid>/edit (ChatHistory::editLine) or
 *   POST /groddle/v1/chat/ims/<with>/lines/<line>/edit (ChatHistory::editImLine),
 *   recording the prior text and notifying the realtime server to broadcast chat_edited / im_edited live.
 *   Clicking "(edited)" on any edited line opens its edit history card (GET .../revisions).
 * - Deleting your own line (Austin 2026-12-24: "It leaves everyone's screen. You still see it in the
 *   console."; Glitch's channels had no deletion): for ten minutes after you said it, in the same chats but
 *   the IMs, a Delete line button sits beside Edit (mayDeleteOwn; the drawer's MODERATION draws it and
 *   confirms). The site (ChatHistory::deleteOwnLine) and the server (chatdelete_own.go) check whose it is
 *   and when it was said. A line somebody else has replied to stays (answeredByOthers).
 */
import { lineLidOf } from './chat-delete.js?v=c13de035';
import { parseKey } from './chat-reactions.js?v=e2534d9c';
import { chatLines } from './chat-lines.js?v=1b7abda1';
import { filterText } from './word-filter.js?v=bbb92ee0';
import { CHAT_MAX_CHARS } from './ui/chat-input.js?v=d93172fe';

/** Plain copy (no em-dashes or en-dashes). */
export const EDIT_TEXT = Object.freeze({
  button: 'Edit line',
  buttonLabel: 'Edit your line',
  inputLabel: 'Edit your message',
  save: 'Save',
  cancel: 'Cancel',
  editedTag: '(edited)',
  revisionsLabel: 'View edit history',
  revisionsTitle: 'Edit history',
  closeRevisions: 'Close edit history',
  original: 'Original',
  current: 'Current',
  editStep: (n) => `Edit ${n}`,
  loading: 'Loading edit history...',
  empty: 'No earlier versions kept.',
  blank: 'Write something first.',
  unchanged: 'Nothing changed.',
  failed: 'That didn\'t work. Try again in a moment.',
});

/** PURE: the site's channel key ('global', 'help', 'trade', 'greeters', 'group-<id>') for an editable drawer chat, or ''. */
export function editableChannel(chatId) {
  const c = String(chatId || '');
  if (c === 'global' || c === 'help' || c === 'trade' || c === 'greeters') return c;
  const m = /^group:([1-9]\d{0,18})$/.exec(c);
  return m ? `group-${m[1]}` : '';
}

/** PURE: the peer player id for an editable IM drawer conversation ('im:<id>'), or 0. */
export function editableIm(chatId) {
  const m = /^im:([1-9]\d{0,18})$/.exec(String(chatId || ''));
  return m ? Number(m[1]) : 0;
}

/** PURE: an IM line's numeric id from its reaction key ("im:<with>:<id>"), else 0. */
export function imLineIdOf(rk) {
  const k = parseKey(rk);
  return k?.kind === 'im' && k.line > 0 ? k.line : 0;
}

/** PURE: whether the drawer draws an Edit button on a line: editable channel or IM, author's own kept line. */
export function mayEdit({ chatId = '', line = null } = {}) {
  if (!line || line.mine !== true || line.note || line.sep) return false;
  if (editableChannel(chatId) !== '' && lineLidOf(line.rk) > 0) return true;
  if (editableIm(chatId) > 0 && imLineIdOf(line.rk) > 0) return true;
  return false;
}

/** How long after saying a line its author may delete it (ChatHistory::DELETE_OWN_MS, chatdelete_own.go), ms. */
export const DELETE_OWN_MS = 10 * 60 * 1000;

/** PURE: when a line stops being its author's to delete (the server's ms, from when it was said, never the edit), or 0 when it never was. */
export function deleteOwnUntil({ chatId = '', line = null } = {}) {
  const at = Number(line?.at) || 0;
  return at > 0 && editableChannel(chatId) !== '' && mayEdit({ chatId, line }) ? at + DELETE_OWN_MS : 0;
}

/** PURE: whether the drawer draws Delete line on a player's own line at `now` (the server's ms). */
export function mayDeleteOwn({ chatId = '', line = null, now = Date.now(), thread = null, me = 0 } = {}) {
  return now < deleteOwnUntil({ chatId, line }) && !answeredByOthers(thread, me);
}

/**
 * PURE: whether somebody else has replied to a line (Austin 2026-12-25: then it stays, their replies would go
 * with it), by its thread as the drawer knows it ({ n, last, replies }). Before the replies are loaded only the
 * last one's author is known; the site and the server look at them all.
 */
export function answeredByOthers(thread, me) {
  if (!thread || !(thread.n > 0)) return false;
  if ((thread.replies || []).some((r) => r && r.mine !== true)) return true;
  const last = Number(thread.last?.id) || 0;
  return last > 0 && last !== Number(me);
}

/** PURE: normalizes edited chat text the same way the server's cleanChatLines does (its line breaks stay, I899). */
export function cleanEditText(raw) {
  return chatLines(raw).slice(0, CHAT_MAX_CHARS).trim();
}

/**
 * PURE: returns a new lines array with the matching lid/id's text, edited timestamp, and revisions updated;
 * returns the same array reference if the line is not present.
 */
export function applyLineEdit(lines, { lid = 0, id = 0, text = '', edited = 0, revisions = null } = {}) {
  const n = Math.floor(Number(lid || id)) || 0;
  const nextText = String(text || '');
  if (!n || !nextText || !Array.isArray(lines)) return lines;
  let idx = -1;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const l = lines[i];
    if ((Math.floor(Number(l?.lid)) || Math.floor(Number(l?.id)) || lineLidOf(l?.rk) || imLineIdOf(l?.rk)) === n) {
      idx = i;
      break;
    }
  }
  if (idx < 0) return lines;
  const cur = lines[idx];
  const at = Math.max(1, Math.floor(Number(edited)) || Date.now());
  const updated = {
    ...cur,
    // I922: the site answers your own edit covered; the same edit from the server keeps the words you may see (js/chat-swears.js).
    text: at === cur.edited && filterText(cur.text) === nextText ? cur.text : nextText,
    edited: at,
    ...(Array.isArray(revisions) ? { revisions } : {}),
  };
  const out = lines.slice();
  out[idx] = updated;
  return out;
}

/** PURE: formats a revision timestamp cleanly for the edit history card. */
export function formatRevisionTime(ms) {
  const n = Math.floor(Number(ms)) || 0;
  if (!(n > 0)) return '';
  const d = new Date(n);
  if (Number.isNaN(d.getTime())) return '';
  const h = d.getHours();
  const time = `${((h + 11) % 12) + 1}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getMonth()]} ${d.getDate()}, ${time}`;
}
