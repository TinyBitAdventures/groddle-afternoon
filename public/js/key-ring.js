/**
 * The Key Ring (I740, Austin 2026-12-23, graduated 2026-12-27, ours): one place for a character's door
 * keys, house keys, papers and tickets. Door keys and tickets hang on it instead of taking pack slots, and
 * so may an empty Greeter Badge (#1771, Austin 2026-12-23), whose buttons then work from the Papers tab.
 *
 * The inventory still keeps one count per class, so doors, routes, quests, sales and the site's ledger
 * see exactly what they always did: the ring only changes where the pack shows a thing
 * (js/pack-slots.js ringShare).
 * The character's auto-add preference is kept in the save (features/key-ring-feature.js).
 *
 * Pure rules and words, and the choice the pack and the window both read. No DOM.
 */
import { RING_BAGS } from './pack-slots.js?v=0b3145e8';
import { DOOR_KEYS, doorKeyClass } from './doors.js?v=c68aff30';
import { DOOR_KEY_OPENS } from './door-key-opens-data.js?v=538fcfff';
import { doorKeyIdOf } from './door-key-opens.js?v=96829f78';

export const KEY_RING_FEATURE_ID = 'key-ring';

export const KEY_RING_TEXT = Object.freeze({
  title: 'Key Ring',
  lab: 'Lab Beta',
  close: 'Close',
  tabs: Object.freeze({ door: 'Door keys', house: 'House keys', papers: 'Papers', tickets: 'Tickets' }),
  button: 'Key Ring',
  buttonTip: 'Key Ring · Shift K',
  auto: 'New keys and tickets go on the ring, not in your pack',
  opens: 'Opens the way to',
  hiddenDoor: 'A hidden door',
  doorAt: (at, hub) => (hub && !at.includes(hub) ? `${at}, ${hub}` : at),
  showOnMap: (into, at) => `Show the door to ${into} on the Map, in ${at}`,
  have: (n) => `You have ${n}. Each door you open uses one up.`,
  none: 'You have none. One lies near its door, and comes back 5 minutes after it is picked up.',
  noneHere: 'You have none.',
  inPack: (n) => (n === 1 ? '1 more is in your pack.' : `${n} more are in your pack.`),
  onlyPack: (n) => (n === 1 ? '1 is in your pack.' : `${n} are in your pack.`),
  takeOut: 'Take one out',
  putOn: 'Put on the ring',
  giveOne: 'Give one',
  dropOne: 'Drop one',
  dropAsk: (name, shared) => `Drop ${name} at your feet?${shared ? ' Anybody here can pick it up.' : ''}`,
  dropNo: 'Keep it',
  dropYes: 'Drop it',
  dropped: (name) => `You dropped ${name}.`,
  dropping: 'One is on its way down.',
  more: 'More',
  moreFor: (name) => `More for ${name}`,
  tookOut: (name) => `${name.charAt(0).toUpperCase()}${name.slice(1)} went into your pack.`,
  hungUp: (name) => `${name.charAt(0).toUpperCase()}${name.slice(1)} went on your ring.`,
  yourPlaces: 'Your places',
  fromFriends: 'From friends',
  noPlaces: 'You have no home yet. Once you do, set its door and hand out keys here.',
  noFriendKeys: 'No friend has given you a key yet.',
  friendKeys: "A friend's key never runs out. It works until they take it back.",
  loading: 'Looking for your keys...',
  giveKey: 'Give a key',
  chooseFriend: (home) => `Who gets a key to ${home}?`,
  noFriendsLeft: 'Every buddy of yours has one, or you have no buddies yet.',
  back: 'Back',
  takeBack: (name) => `Take back the key from ${name}`,
  gave: (name) => `${name} has a key now.`,
  visit: 'Visit',
  papersNote: 'These are your records, so they stay here for good. A spare paper in your pack is separate: you can drop it or put it in a display box.',
  badge: 'Greeter Badge',
  badgeOn: "It hangs here, so it takes no pack slot. What you top up goes in your pack.",
  badgePack: 'It is in your pack. Hang it here and it takes no slot.',
  badgeOut: 'Put in your pack',
  badgeFull: 'Take everything out of your Greeter Badge first.',
  eatOne: 'Eat one',
  noTickets: 'No tickets right now. When you get one, it hangs here.',
  ticketNote: Object.freeze({ drink_ticket: "Hell's Bartender takes one for a Wine of the Dead." }),
  putAway: 'Put on the Key Ring',
  putAwayTip: 'It takes no pack slot there',
  doorHave: (n) => (n === 1 ? '1 on your ring. This uses it.' : `${n} on your ring. This uses one.`),
  doorNone: 'None on your ring',
  unlock: 'Unlock and go in',
  openRing: 'Open the Key Ring',
  papersChecked: 'Papers checked',
  papersInOrder: 'Your Papers are in order.',
  enabledToast: 'Key Ring enabled! Press Shift K, or the ring beside your pack.',
  disabledToast: 'Key Ring disabled. Your keys and tickets are back in your pack.',
});

/* ------------------------------------------------------------------ */
/* The switch (this character's, in the save)                          */
/* ------------------------------------------------------------------ */

let choice = { on: true, auto: true };

/** The player's choices: `on` (always true since graduating from the Lab) and `auto` (new keys and tickets go on the ring). */
export function keyRingChoice() {
  return { ...choice };
}

export function setKeyRingChoice(next = {}) {
  choice = { on: true, auto: (next.auto ?? choice.auto) !== false };
  return keyRingChoice();
}

/** The save's slice, cleaned: Key Ring is enabled for everyone since graduating from the Lab. */
export function cleanKeyRingSave(saved) {
  return { on: true, auto: saved?.auto !== false };
}

/** Key Ring graduated from the Testers' Lab (2026-12-27) and is enabled for everyone. */
export function keyRingEnabled(engine) {
  return Boolean(engine);
}

/* ------------------------------------------------------------------ */
/* What hangs on it                                                    */
/* ------------------------------------------------------------------ */

/** The twelve door keys, in Glitch's order. */
export const RING_KEYS = Object.freeze(Object.keys(DOOR_KEYS).map(Number).sort((a, b) => a - b).map(doorKeyClass));

/**
 * #1846 (Austin 2026-12-25): the two cards you keep to use later hang with the tickets: the Reshuffle Card and the Get Out
 * of Hell Free Card. The upgrade picker and the pack count them in the inventory, so one on the ring is used from there too.
 */
export const RING_CARDS = Object.freeze(['upgrade_card_reshuffle', 'upgrade_card_instant_resurrection']);

const TICKET = /^(?:drink_ticket|gameshow_ticket|race_ticket(?:_(?!dispenser$)[a-z_]+)?|paradise_ticket(?:_[a-z_]+)?)$/;

/**
 * A ticket the ring holds; the Tickets to Paradise since I771. Housing permits and papers still in the pack are used
 * from there, so they stay, and so does the Home Street ticket: a new player's, spent at its machine and never from here.
 */
export const isRingTicket = (cls) => TICKET.test(String(cls || '')) || RING_CARDS.includes(String(cls || ''));

export const isRingClass = (cls) => RING_KEYS.includes(String(cls || '')) || isRingTicket(cls) || RING_BAGS.includes(String(cls || ''));

/** The Greeter Badge's row, held on the ring or in the pack, or null without one: { cls, n, pack }. */
export function badgeRow(inv, ring = {}) {
  const [cls] = RING_BAGS;
  const held = Math.max(0, Math.floor(Number(inv?.[cls]) || 0));
  const n = Math.min(held, Math.max(0, Number(ring?.[cls]) || 0));
  return held > 0 ? { cls, n, pack: held - n } : null;
}

/** js/pack-slots.js opts.ring: the classes it takes and whether it takes new ones; null when it is off. */
export function keyRingPack(engine) {
  return keyRingEnabled(engine) ? { takes: isRingClass, auto: choice.auto } : null;
}

/* ------------------------------------------------------------------ */
/* The window's rows                                                   */
/* ------------------------------------------------------------------ */

/** The door-key rail: every key, held or not ([{ id, cls, name, short, desc, n, pack }]). */
export function doorKeyRows(inv, ring = {}) {
  return RING_KEYS.map((cls) => {
    const id = doorKeyIdOf(cls);
    const held = Math.max(0, Math.floor(Number(inv?.[cls]) || 0));
    const n = Math.min(held, Math.max(0, Math.floor(Number(ring?.[cls]) || 0)));
    return { id, cls, name: DOOR_KEYS[id].label, short: DOOR_KEYS[id].label.replace(/ Key$/, ''), desc: DOOR_KEYS[id].desc, n, pack: held - n };
  });
}

/** The doors one key opens: [{ into, at, hubId, street }], hidden ones as { hidden: true } last. */
export function keyDoorRows(cls) {
  const doors = DOOR_KEY_OPENS[doorKeyIdOf(cls)]?.doors || [];
  return [
    ...doors.filter((d) => !d.hidden).map((d) => ({ into: d.into, at: KEY_RING_TEXT.doorAt(d.at, d.hub), hubId: d.hubId, street: d.street })),
    ...doors.filter((d) => d.hidden).map(() => ({ hidden: true })),
  ];
}

/** The line under a key: how many hang here, and any left in the pack. */
export function heldLine(row, none = KEY_RING_TEXT.none) {
  if (row.n > 0) return `${KEY_RING_TEXT.have(row.n)}${row.pack > 0 ? ` ${KEY_RING_TEXT.inPack(row.pack)}` : ''}`;
  return row.pack > 0 ? KEY_RING_TEXT.onlyPack(row.pack) : none;
}

/** The tickets held, on the ring or in the pack: [{ cls, n, pack }] in name order. */
export function ticketRows(inv, ring = {}, nameOf = () => '') {
  return Object.keys(inv || {})
    .filter((cls) => isRingTicket(cls) && (Number(inv[cls]) || 0) > 0)
    .map((cls) => {
      const n = Math.min(Number(inv[cls]), Math.max(0, Number(ring?.[cls]) || 0));
      return { cls, name: nameOf(cls), n, pack: Number(inv[cls]) - n };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * The papers, read from the badges that prove them (using the paper is what earns the badge, and uses
 * it up): [{ id, name, state, done, desc }]. An unused one still in the pack says so.
 */
export function paperRows(badges = [], inv = {}) {
  const has = (id) => (badges || []).includes(id);
  const waiting = (cls) => (Number(inv?.[cls]) || 0) > 0;
  const state = (done, cls, yes) => (done ? yes : waiting(cls) ? 'In your pack' : 'Not yet');
  const card = has('card_carrying_qualification');
  const papers = has('you_have_papers');
  const steward = has('stewards_qualification');
  return [
    { id: 'card', art: 'card_carrying_qualification', name: 'Card-Carrying Qualification', done: card, state: state(card, 'card_carrying_qualification', 'Active'), desc: card || !waiting('card_carrying_qualification') ? 'Proof that you may carry cards. You need it before you can have Papers.' : 'Use it from your pack to make it official.' },
    { id: 'papers', art: 'your_papers', name: 'Your Papers', done: papers, state: state(papers, 'your_papers', 'In order'), desc: papers || !waiting('your_papers') ? 'Shown for you at every subway gate. The ride still costs 50₡.' : 'Use them from your pack to put them in order.' },
    { id: 'steward', art: 'stewards_qualification', name: "Steward's Qualification", done: steward, state: steward ? 'Active' : 'Not yet', desc: steward ? 'Proof that you know your way around the forms. Nudgery III asks for it.' : 'Ask at a Bureaucratic Hall once you know Nudgery II. Nudgery III asks for it.' },
  ];
}

/** A locked door's line with the ring on, or '' for a door with no lock. */
export function ringDoorLine(door, inv, ring = {}) {
  if (!door?.key_id) return '';
  const cls = doorKeyClass(door.key_id);
  const name = DOOR_KEYS[door.key_id]?.label || 'door key';
  if (!((Number(inv?.[cls]) || 0) > 0)) return `Locked: needs a ${name}`;
  const n = Number(ring?.[cls]) || 0;
  return n > 0 ? `${name}: ${KEY_RING_TEXT.doorHave(n)}` : `Unlock with a ${name}`;
}

/** Which of the six colourings a friend's key has: always the same one for the same friend. */
export const friendKeyLook = (id) => (Math.abs(Math.floor(Number(id) || 0)) % 6) + 1;
