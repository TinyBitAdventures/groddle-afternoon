/**
 * #807 (Austin 2026-11-29): how a claimed Quarter lot looks, chosen by its owner. "Default to show the
 * owner's house, with the ability for folks to make it look generic. Also should give ability to list
 * the player's name, name a sign or something."
 *
 * - The look: 'own' (the default, as v0.81.0: the house the owner keeps on their home street, G796)
 *   or 'plain' (the lot's own house, as Glitch's quarter houses were: quarter.js
 *   create_pols_from_markers 91-113 made each from its marker, #775). Ours (inventions
 *   quarter-lot-look-toggle): Glitch had no such choice.
 * - The name sign: Tiny Speck's street Mailbox (CC0) beside the house (LOT_MAILBOX) with small
 *   words over it: the lot's own short name, if it has one, and the owner's name unless they hide
 *   it (shown by default). Ours (inventions quarter-lot-name-sign):
 *   Glitch's meadow houses carried only their number on a wall plaque and a For Sale board on a post
 *   (research/coverage/apartments-refs-photos-2026-11-29.md 1.7, 1.8: no name on any house).
 *
 * The site keeps the owner's choice with the lot (groddle-afternoon-site src/Quarter.php, columns
 * look, show_name and lot_name of groddle_quarter_lots; POST groddle/v1/quarter/look) and checks a
 * name as it checks a character's (its word filter refuses it); giving the lot up clears all three.
 * After a change the owner's game says so on the block with the emote word QUARTER_LOT_WORD
 * (realtime-client OVERLAY_EMOTES: the server relays any emote word), and every other player there
 * reads the block again. Solo the choice is the quarter feature's save slice.
 */
import { NAME_REFUSED, hasBadWord } from './word-filter.js?v=9a7a7ebb';

export const LOT_LOOK_OWN = 'own';
export const LOT_LOOK_PLAIN = 'plain';

/** The longest lot name (Austin's brief: about 24 characters). */
export const LOT_NAME_MAX = 24;

/** The emote word an owner's game sends on the block after a change (realtime-client OVERLAY_EMOTES). */
export const QUARTER_LOT_WORD = 'quarter_lot';

/**
 * The name sign is a mailbox (Austin 2026-11-29: "The sign is blocking too much of the house. Maybe a
 * mailbox sign or a road sign would be better? Something that takes up less space."): Tiny Speck's
 * street Mailbox (npc_mailbox_variant_mailboxLeft idle, CC0, 97 x 146; the one the street furniture
 * and the home street already stand) at 0.6, beside the house, outside its footprint, on its left
 * (lotMailboxAt), with the names as small words over it, reaching away from the house.
 */
export const LOT_MAILBOX = Object.freeze({
  art: 'assets/sprites/street-furniture/mailbox-left-idle.webp',
  w: 58,
  h: 88,
  /** The space between the house's footprint and the mailbox. */
  gap: 6,
  /** The words: two short lines at most, each cut to this many characters. */
  lineMax: 15,
  fontSize: 10,
  lineHeight: 12,
  /** The words' widest (lineMax characters at 10 px). */
  textW: 96,
});

/** Half the distance between two lots' middles on every block (565 px). */
export const LOT_PITCH_HALF = 282.5;

/** Where a meadow house's For Sale board stands in its deco: the left 0-31% of its width. */
export const FOR_SALE_SPAN = Object.freeze({ from: 0, to: 0.31 });

/** PURE: a name line cut to LOT_MAILBOX.lineMax characters, ending in an ellipsis when cut. */
export function mailboxLine(text, max = LOT_MAILBOX.lineMax) {
  const chars = [...String(text || '')];
  return chars.length <= max ? chars.join('') : `${chars.slice(0, max - 1).join('').trimEnd()}\u2026`;
}

/**
 * PURE: where lot `spot`'s mailbox stands (street screen space): beside the drawn house's footprint
 * (`house`: { l, r } from the lot's foot, the deco's +-w/2 or a chassis house's houseLot bounds),
 * `gap` clear of it, on its left: every meadow house's For Sale board stands at its own left (the left
 * 0-31% of the deco), so a mailbox on the right would stand by the next lot's board. On the right only
 * where the street's start leaves no room on the left. { x (the mailbox's middle), side, box: [l, r],
 * words: [l, r] }: the words reach away from the house, from the mailbox's inner edge.
 */
export function lotMailboxAt(spot, house = null, streetW = Infinity) {
  const half = (Number(spot?.w) || 400) / 2;
  const hl = Number.isFinite(house?.l) ? house.l : -half;
  const hr = Number.isFinite(house?.r) ? house.r : half;
  const { w, gap, textW } = LOT_MAILBOX;
  const sx = Number(spot?.x) || 0;
  const leftX = Math.round(sx + hl - gap - w / 2);
  const side = leftX + w / 2 - textW >= 8 || sx + hr + gap + textW > streetW - 8 ? 'left' : 'right';
  const x = side === 'left' ? leftX : Math.round(sx + hr + gap + w / 2);
  const inner = side === 'left' ? x + w / 2 : x - w / 2;
  return { x, side, box: [x - w / 2, x + w / 2], words: side === 'left' ? [inner - textW, inner] : [inner, inner + textW] };
}

/** A lot name may hold letters, numbers, spaces and simple punctuation, starting with a letter or number. */
const NAME_CHARS = /^[\p{L}\p{N}][\p{L}\p{N} '.,!&?-]*$/u;
/** Characters a lot name may not take as it is typed (the prompt's input_restrict). */
export const LOT_NAME_RESTRICT = /[^\p{L}\p{N} '.,!&?-]/gu;

export const LOT_LOOK_TEXT = Object.freeze({
  toOwn: 'Lot look: My house',
  toPlain: 'Lot look: Plain lot house',
  toOwnTip: 'Show the house from your home street on this lot',
  toPlainTip: "Show this lot's own plain house",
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
  lookOwn: 'Your lot shows your house now.',
  lookPlain: 'Your lot shows its own plain house now.',
  named: (name) => `Your lot is called ${name} now.`,
  unnamed: 'Your lot has no name now.',
  nameShown: 'Your name is on the sign now.',
  nameHidden: 'Your name is off the sign now.',
  badName: `Lot names are up to ${LOT_NAME_MAX} letters, numbers, spaces and simple punctuation, starting with a letter or number.`,
  refused: NAME_REFUSED,
});

/** PURE: a name as typed, its runs of spaces one space. */
export function cleanLotName(raw) {
  return String(raw ?? '').replace(/\s+/gu, ' ').trim();
}

/** PURE: why a lot can't have this name (cleaned first), or null ('' clears the name). The site checks the same. */
export function lotNameProblem(raw) {
  const name = cleanLotName(raw);
  if (!name) return null;
  if ([...name].length > LOT_NAME_MAX || !NAME_CHARS.test(name)) return LOT_LOOK_TEXT.badName;
  return hasBadWord(name) ? LOT_LOOK_TEXT.refused : null;
}

/** PURE: a lot's look as stored or sent: { look, showName, name } with the defaults (own, shown, none). */
export function normalizeLotLook(row) {
  const look = row?.look === LOT_LOOK_PLAIN ? LOT_LOOK_PLAIN : LOT_LOOK_OWN;
  const shown = row?.showName ?? row?.show_name;
  const name = cleanLotName(row?.name ?? row?.lotName ?? '');
  return { look, showName: !(shown === false || shown === 0 || shown === '0'), name: lotNameProblem(name) ? '' : name };
}

/**
 * Austin 2026-12-01: a hidden name is hidden everywhere in the game, not only on the sign or plaque:
 * the door's hover, its verbs, and the visit or knock it leads to never name the owner to anyone but
 * the owner (no exception for key-holders or buddies). What other players see in its place.
 */
export const HIDDEN_OWNER = Object.freeze({
  /** The hover line where "Owned by <name>" would be. */
  owned: 'Already owned',
  /** The name in labels made with a possessive ("Someone's Home Street"), as neighbours-mp.js possessive's own fallback. */
  name: 'Someone',
});

/**
 * PURE: the owner's name as the viewer may read it: the name for the owner (`mine`) or when it is
 * shown, else '' (hidden). `row`: a claimed lot's or apartment's row ({ owner: { name }, showName }).
 */
export function ownerNameShown(row, { mine = false } = {}) {
  const name = String(row?.owner?.name || '');
  if (!name) return '';
  return mine || normalizeLotLook(row).showName ? name : '';
}

/** PURE: the slice's or the site's look fields worth keeping (only those off their default). */
export function lookSlice(row) {
  const l = normalizeLotLook(row);
  const out = {};
  if (l.look !== LOT_LOOK_OWN) out.look = l.look;
  if (!l.showName) out.showName = false;
  if (l.name) out.name = l.name;
  return out;
}

/**
 * PURE: the site's block answer's look fields on the claimed lots of `lots` (quarter.js normalizeLots
 * keeps only owners and houses): each row gains { look, showName, name }.
 */
export function withLooks(lots, rows) {
  const byLot = new Map();
  for (const r of Array.isArray(rows) ? rows : []) byLot.set(Number(r?.lot), r);
  for (const [lot, row] of lots || []) Object.assign(row, normalizeLotLook(byLot.get(lot)));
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

/** PURE: the words as the mailbox shows them: those lines, each cut short (mailboxLine). */
export function mailboxWords(row) {
  return lotSignLines(row).map((t) => mailboxLine(t));
}

/** PURE: what the owner's change does to `look` ({ look?, showName?, name? }), checked: { next, why }. */
export function applyLookChange(look, change = {}) {
  const next = { ...normalizeLotLook(look) };
  if (change.look !== undefined) next.look = change.look === LOT_LOOK_PLAIN ? LOT_LOOK_PLAIN : LOT_LOOK_OWN;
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
  if (change.look !== undefined) return next.look === LOT_LOOK_PLAIN ? LOT_LOOK_TEXT.lookPlain : LOT_LOOK_TEXT.lookOwn;
  if (change.name !== undefined) return next.name ? LOT_LOOK_TEXT.named(next.name) : LOT_LOOK_TEXT.unnamed;
  if (change.showName !== undefined) return next.showName ? LOT_LOOK_TEXT.nameShown : LOT_LOOK_TEXT.nameHidden;
  return '';
}

/** PURE: the owner's verbs for their own lot's look and sign (after Go home and Give up). */
export function lookVerbs(row, { enabled = true } = {}) {
  const l = normalizeLotLook(row);
  const plain = l.look === LOT_LOOK_PLAIN;
  return [
    { id: 'quarter_look', label: plain ? LOT_LOOK_TEXT.toOwn : LOT_LOOK_TEXT.toPlain, tooltip: plain ? LOT_LOOK_TEXT.toOwnTip : LOT_LOOK_TEXT.toPlainTip, enabled, durationMs: 0 },
    { id: 'quarter_name', label: l.name ? LOT_LOOK_TEXT.renameVerb : LOT_LOOK_TEXT.nameVerb, tooltip: LOT_LOOK_TEXT.nameTip, enabled, durationMs: 0 },
    { id: 'quarter_sign', label: l.showName ? LOT_LOOK_TEXT.hideName : LOT_LOOK_TEXT.showName, tooltip: l.showName ? LOT_LOOK_TEXT.hideNameTip : LOT_LOOK_TEXT.showNameTip, enabled, durationMs: 0 },
  ];
}
