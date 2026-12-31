/**
 * #807 (Austin 2026-11-29): a claimed Quarter lot's name sign, chosen by its owner. "Also should give
 * ability to list the player's name, name a sign or something."
 *
 * - The house: no choice here. A lot draws its owner's one house style, the one on their home street
 *   (Austin 2026-12-05: "It shouldn't be possible to display one thing for the quarter but another on
 *   your street"; quarter-feature.js drawnHouse). The Lot look verb (plain or your own house, #807) and
 *   its saved `look` are gone (inventions quarter-lot-look-toggle, dropped); an old save's or row's
 *   `look` is read by nothing.
 * - The name sign: Tiny Speck's street Mailbox (CC0) at the lot's left (LOT_MAILBOX) with small
 *   words over it: the lot's own short name, if it has one, and the owner's name unless they hide
 *   it (shown by default). Ours (inventions quarter-lot-name-sign):
 *   Glitch's meadow houses carried only their number on a wall plaque and a For Sale board on a post
 *   (research/coverage/apartments-refs-photos-2026-11-29.md 1.7, 1.8: no name on any house).
 *
 * The site keeps the owner's choice with the lot (groddle-afternoon-site src/Quarter.php, columns
 * show_name and lot_name of groddle_quarter_lots; POST groddle/v1/quarter/look) and checks a
 * name as it checks a character's (its word filter refuses it); giving the lot up clears both.
 * After a change the owner's game says so on the block with the emote word QUARTER_LOT_WORD
 * (realtime-client OVERLAY_EMOTES: the server relays any emote word), and every other player there
 * reads the block again. Solo the choice is the quarter feature's save slice.
 */
import { NAME_REFUSED, hasBadWord } from './word-filter.js?v=bbb92ee0';
import {
  OBJECT_NAME_FULL,
  OBJECT_NAME_NEEDS,
  OBJECT_NAME_TYPING_RESTRICT,
  normalizeObjectNameInput,
} from './object-names.js?v=7bf96d88';

/** The longest lot name (Austin's brief: about 24 characters). */
export const LOT_NAME_MAX = 24;

/** The emote word an owner's game sends on the block after a change (realtime-client OVERLAY_EMOTES). */
export const QUARTER_LOT_WORD = 'quarter_lot';

/**
 * The name sign is a mailbox (Austin 2026-11-29: "The sign is blocking too much of the house. Maybe a
 * mailbox sign or a road sign would be better? Something that takes up less space."): Tiny Speck's
 * street Mailbox (npc_mailbox_variant_mailboxLeft idle, CC0, 97 x 146; the one the street furniture
 * and the home street already stand) at 0.6, at one fixed spot on its lot (lotMailboxAt), with the
 * names as small words over it.
 */
export const LOT_MAILBOX = Object.freeze({
  art: 'assets/sprites/street-furniture/mailbox-left-idle.webp',
  w: 58,
  h: 88,
  /** #1554: the mailbox's left edge this far inside its lot's left edge (lotMailboxAt). */
  inset: 0,
  /** The words: a name over two short lines at most (mailboxName), then the owner's; each this many characters. */
  lineMax: 15,
  fontSize: 10,
  lineHeight: 12,
  /** The words' widest (lineMax characters at 10 px). */
  textW: 96,
});

/** Where a meadow house's For Sale board stands in its deco: the left 0-31% of its width. */
export const FOR_SALE_SPAN = Object.freeze({ from: 0, to: 0.31 });

/** PURE: a name line cut to LOT_MAILBOX.lineMax characters, ending in an ellipsis when cut. */
export function mailboxLine(text, max = LOT_MAILBOX.lineMax) {
  const chars = [...String(text || '')];
  return chars.length <= max ? chars.join('') : `${chars.slice(0, max - 1).join('').trimEnd()}\u2026`;
}

/**
 * PURE (#2124): a lot's whole name, in one line or broken at a space into two; every name a player may give fits. A word
 * longer than a line stays whole (the drawer makes the words smaller to fit).
 */
export function mailboxName(text, max = LOT_MAILBOX.lineMax) {
  const name = String(text || '').trim();
  if ([...name].length <= max) return name ? [name] : [];
  const words = name.split(/\s+/);
  let best = [name];
  for (let i = 1; i < words.length; i += 1) {
    const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const long = (lines) => Math.max(...lines.map((l) => [...l].length));
    if (long(two) < long(best)) best = two;
  }
  return best;
}

/**
 * PURE (#1554, Austin 2026-12-18: "One fixed spot per lot: always the same side and distance from its
 * own house"): where lot `spot`'s mailbox stands (street screen space): on its lot's left, its left
 * edge LOT_MAILBOX.inset inside the lot's left edge (spot.x - spot.w / 2: the lot's own bounds, the
 * For Sale picture's, whatever house the lot draws), its words over it reaching right, over its own
 * lot. The left: a meadow house's For Sale board stood at its own left (FOR_SALE_SPAN), so a claimed
 * lot's mailbox takes the board's place. Inside the lot, not beside it: an Isalan Interval block's
 * houses stand 6 px apart (GQRII1100BLOCK1, lots 1179 and 1191), so no spot outside a lot fits every
 * block; inside it the mailbox and its words never stand in a neighbour's gap or by a neighbour's
 * house, in any style (the widest, the Shipwreck, reaches 281 px from its middle; lots stand 565 px
 * apart and more). Before, it was squeezed against the neighbour's house and flipped to the right
 * when there was no room, so two lots could share a gap, and it measured from the drawn house, a
 * For Sale picture at full width but a player's house at its real bounds. The other arguments
 * (the drawn house, the street, the neighbours) are no longer read.
 * { x (the mailbox's middle), side, box: [l, r], words: [l, r] }.
 */
export function lotMailboxAt(spot) {
  const { w, inset, textW } = LOT_MAILBOX;
  const lotW = Number(spot?.w) || 400;
  const l = (Number(spot?.x) || 0) - lotW / 2 + inset;
  return { x: l + w / 2, side: 'left', box: [l, l + w], words: [l, l + textW] };
}

/** Characters a lot name may not take as it is typed (the prompt's input_restrict; js/object-names.js). */
export const LOT_NAME_RESTRICT = OBJECT_NAME_TYPING_RESTRICT;

export const LOT_LOOK_TEXT = Object.freeze({
  nameVerb: 'Name this lot',
  renameVerb: 'Rename this lot',
  nameTip: 'Give this lot a short name for its sign',
  promptTitle: 'Name this lot',
  promptLabel: 'A name for the sign, or empty for none',
  promptHint: `Up to ${LOT_NAME_MAX} letters, numbers, spaces and simple punctuation.`,
  showName: 'Show my name on the sign',
  hideName: 'Hide my name on the sign',
  showNameTip: 'Put your name on the sign at this lot',
  hideNameTip: 'Take your name off the sign at this lot',
  named: (name) => `Your lot is called ${name} now.`,
  unnamed: 'Your lot has no name now.',
  nameShown: 'Your name is on the sign now.',
  nameHidden: 'Your name is off the sign now.',
  badName: `Lot names are up to ${LOT_NAME_MAX} letters, numbers, spaces and simple punctuation, with at least one letter or number.`,
  refused: NAME_REFUSED,
});

/** PURE: a name as typed, NFC-normalized with curly apostrophes straightened and runs of whitespace collapsed. */
export function cleanLotName(raw) {
  return normalizeObjectNameInput(raw);
}

/** PURE: why a lot can't have this name (cleaned first), or null ('' clears the name). The site checks the same. */
export function lotNameProblem(raw) {
  const name = cleanLotName(raw);
  if (!name) return null;
  if ([...name].length > LOT_NAME_MAX || !OBJECT_NAME_FULL.test(name) || !OBJECT_NAME_NEEDS.test(name)) return LOT_LOOK_TEXT.badName;
  return hasBadWord(name) ? LOT_LOOK_TEXT.refused : null;
}

/** PURE: a lot's sign as stored or sent: { showName, name } with the defaults (shown, none). An old `look` is dropped. */
export function normalizeLotLook(row) {
  const shown = row?.showName ?? row?.show_name;
  const name = cleanLotName(row?.name ?? row?.lotName ?? '');
  return { showName: !(shown === false || shown === 0 || shown === '0'), name: lotNameProblem(name) ? '' : name };
}

/**
 * Austin 2026-12-01: a hidden name is hidden everywhere in the game, not only on the sign or plaque:
 * the door's hover, its verbs, and the visit or knock it leads to. The site decides who may read it
 * (groddle-afternoon-site src/Quarter.php nameShownTo: the owner, a holder of the place's key, one with
 * the owner on their buddy list) and sends nobody else the name. What the others see in its place.
 */
export const HIDDEN_OWNER = Object.freeze({
  /** The hover line where "Owned by <name>" would be. */
  owned: 'Already owned',
  /** The name in labels made with a possessive ("Someone's Home Street"), as neighbours-mp.js possessive's own fallback. */
  name: 'Someone',
});

/** PURE: the owner's name as the site gave it to this viewer, '' when it kept it back (`owner.hidden`). */
export function ownerNameShown(row) {
  return row?.owner?.hidden === true ? '' : String(row?.owner?.name || '');
}

/** PURE: the slice's or the site's sign fields worth keeping (only those off their default). */
export function lookSlice(row) {
  const l = normalizeLotLook(row);
  const out = {};
  if (!l.showName) out.showName = false;
  if (l.name) out.name = l.name;
  return out;
}

/**
 * PURE: the site's block answer's sign fields on the claimed lots of `lots` (quarter.js normalizeLots
 * keeps only owners and houses): each row gains { showName, name, homeHouse } and the look picked for it (`treeStyle`). `homeHouse` true: the
 * owner's house style is this lot's own house (picked in Customize your house), so the lot draws its
 * own deco (Austin 2026-12-05: one house style everywhere; the site's home_house, src/Quarter.php).
 */
export function withLooks(lots, rows) {
  const byLot = new Map();
  for (const r of Array.isArray(rows) ? rows : []) byLot.set(Number(r?.lot), r);
  for (const [lot, row] of lots || []) Object.assign(row, normalizeLotLook(byLot.get(lot)), { homeHouse: byLot.get(lot)?.homeHouse === true }, typeof byLot.get(lot)?.treeStyle === 'string' ? { treeStyle: byLot.get(lot).treeStyle } : {});
  return lots;
}

/** PURE: the lines by a claimed lot's mailbox: its name, then its owner's unless hidden. None: no mailbox. */
export function lotSignLines(row) {
  if (!row?.owner) return [];
  const l = normalizeLotLook(row);
  const lines = [];
  if (l.name) lines.push(l.name);
  if (l.showName && row.owner.name) lines.push(String(row.owner.name));
  return lines;
}

/** PURE: the words as the mailbox shows them: the lot's whole name (mailboxName), then its owner's, cut short (mailboxLine). */
export function mailboxWords(row) {
  const lines = lotSignLines(row);
  const named = Boolean(row?.owner && normalizeLotLook(row).name);
  return lines.flatMap((t, i) => (named && i === 0 ? mailboxName(t) : [mailboxLine(t)]));
}

/** PURE: what the owner's change does to the sign `look` ({ showName?, name? }), checked: { next, why }. */
export function applyLookChange(look, change = {}) {
  const next = { ...normalizeLotLook(look) };
  if (change.showName !== undefined) next.showName = change.showName !== false;
  if (change.name !== undefined) {
    const why = lotNameProblem(change.name);
    if (why) return { next: normalizeLotLook(look), why };
    next.name = cleanLotName(change.name);
  }
  return { next, why: null };
}

/** PURE: the line the owner hears after a change. */
export function lookChangeLine(change = {}, next = normalizeLotLook(null)) {
  if (change.name !== undefined) return next.name ? LOT_LOOK_TEXT.named(next.name) : LOT_LOOK_TEXT.unnamed;
  if (change.showName !== undefined) return next.showName ? LOT_LOOK_TEXT.nameShown : LOT_LOOK_TEXT.nameHidden;
  return '';
}

/** PURE: the owner's verbs for their own lot's sign (after Go home and Give up). */
export function lookVerbs(row, { enabled = true } = {}) {
  const l = normalizeLotLook(row);
  return [
    { id: 'quarter_name', label: l.name ? LOT_LOOK_TEXT.renameVerb : LOT_LOOK_TEXT.nameVerb, tooltip: LOT_LOOK_TEXT.nameTip, enabled, durationMs: 0 },
    { id: 'quarter_sign', label: l.showName ? LOT_LOOK_TEXT.hideName : LOT_LOOK_TEXT.showName, tooltip: l.showName ? LOT_LOOK_TEXT.hideNameTip : LOT_LOOK_TEXT.showNameTip, enabled, durationMs: 0 },
  ];
}
