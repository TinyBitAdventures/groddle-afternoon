/**
 * Receive all (I1136): with no letter open, the mail window lists what waits in the folder's letters, and
 * at a mailbox one button collects it (MailDialog.as 98-103, 257-262 "Accept all items"). As Glitch's
 * doMailReceive (GSJS main.js 6742-6772) it goes through every letter: what does not fit whole stays in
 * its letter, the ones after it are still tried, and it is said once at the end.
 *
 * Each letter goes through the mailbox's own Receive (game.js), one after another, and only what is seen
 * to come into the pack is counted, so a dropped connection is never reported as a parcel.
 */
import { mailHolds } from './mailbox.js?v=5629e4f6';

/** This many letters in a row with no answer: the connection is down, so the rest are left for later. */
export const RECEIVE_ALL_MISSES = 3;

const letters = (n) => `${n} ${n === 1 ? 'letter' : 'letters'}`;
const list = (parts) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0] || '');

export const RECEIVE_ALL_TEXT = Object.freeze({
  title: (n) => `Waiting in ${letters(n)}`,
  button: 'Receive all',
  busy: 'Receiving...',
  noRoom: 'No room. It stays in its letter.',
  away: 'Open a mailbox to collect them: yours on your home street, or any mailbox on a street.',
  noneFit: 'Nothing here fits in your pack. Make some room first.',
});

/**
 * PURE. What waits in these letters (a folder's rows, js/mailbox.js listMailboxMessages), in their order:
 * [{ id, item, currants, from, fits }]. `room(classTsid, count, added)` is how many of `count` more would
 * fit once `added` ({ class: n }, what the letters before it bring) is in; null for a thing that takes no slot.
 */
export function waitingInLetters(rows, room = () => null) {
  const added = {};
  return (Array.isArray(rows) ? rows : []).filter(mailHolds).map((m) => {
    const item = m.attachment || null;
    const space = item ? room(item.classTsid, item.count, { ...added }) : null;
    const fits = !item || space == null || Number(space) >= item.count;
    if (item && fits) added[item.classTsid] = (added[item.classTsid] || 0) + item.count;
    // An auction's letters all come from the same desk; their subject says which they are.
    return { id: m.id, item, currants: m.currants || 0, from: (m.auction && m.subject) || m.sender, fits };
  });
}

/**
 * Collects the letters of `ids` one after another. Resolves { got: [{ item, currants }], noRoom, failed, left }.
 *   rows()        the folder's letters now: one collected, deleted or moved meanwhile is left alone
 *   here()        still at the mailbox; once not, the rest (`left`) wait
 *   room(c, n)    how many of n more fit now (null: takes no slot)
 *   has(m)        { item, currants }: the count of the letter's item, and the purse, now
 *   receive(m)    the mailbox's own Receive: true (or a Promise of it) when it was collected
 *   each(m)       after each letter
 */
export async function receiveAllMail(ids, { rows, here, room, has, receive, each = null }) {
  const out = { got: [], noRoom: 0, failed: 0, left: 0 };
  const todo = [...new Set(ids)];
  let misses = 0;
  for (let i = 0; i < todo.length; i += 1) {
    if (!here() || misses >= RECEIVE_ALL_MISSES) {
      const still = new Set(todo.slice(i));
      out.left = rows().filter((m) => still.has(m.id) && mailHolds(m)).length;
      break;
    }
    const m = rows().find((row) => row.id === todo[i] && mailHolds(row));
    if (!m) continue;
    const item = m.attachment || null;
    const space = item ? room(item.classTsid, item.count) : null;
    if (space != null && Number(space) < item.count) {
      out.noRoom += 1;
      continue;
    }
    const before = has(m);
    try {
      await receive(m);
    } catch { /* not collected, as far as this game knows: the pack says */ }
    const after = has(m);
    // What came is what the pack and the purse show, whatever the answer was (or whether one came at all).
    const came = item ? after.item - before.item >= item.count : after.currants > before.currants;
    if (came) {
      out.got.push({ item, currants: m.currants || 0 });
      misses = 0;
    } else {
      out.failed += 1;
      misses += 1;
    }
    each?.(m);
  }
  return out;
}

/** PURE. What came in, one part for each kind of thing (in the order they came) and the currants last. */
export function gotParts(got, { name, price }) {
  const items = new Map();
  let currants = 0;
  for (const g of got) {
    if (g.item) items.set(g.item.classTsid, (items.get(g.item.classTsid) || 0) + g.item.count);
    currants += g.currants || 0;
  }
  return { items: [...items].map(([c, n]) => `${n}× ${name(c)}`), currants: currants ? price(currants) : '' };
}

const SAY_KINDS = 5;

/** PURE. The one message at the end: what came in, and why anything stayed. */
export function receiveAllLine(result, words) {
  const { items, currants } = gotParts(result.got, words);
  const over = items.length - SAY_KINDS;
  const shown = over > 1 ? [...items.slice(0, SAY_KINDS), `${over} other kinds of thing`] : items;
  const parts = [...shown, currants].filter(Boolean);
  const { noRoom, failed, left } = result;
  return [
    parts.length ? `Received ${list(parts)}.` : 'Nothing was received.',
    noRoom ? `${letters(noRoom)} ${noRoom === 1 ? 'keeps its parcel: there is' : 'keep their parcels: there is'} no room in your pack.` : '',
    failed ? `${letters(failed)} could not be collected. Try again in a moment.` : '',
    left ? `${letters(left)} still ${left === 1 ? 'waits' : 'wait'} at the mailbox.` : '',
  ].filter(Boolean).join(' ');
}
