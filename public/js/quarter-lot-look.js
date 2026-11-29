/**
 * #807 (Austin 2026-11-29): how a claimed Quarter lot looks, chosen by its owner. "Default to show the
 * owner's house, with the ability for folks to make it look generic. Also should give ability to list
 * the player's name, name a sign or something."
 *
 * - The look: 'own' (the default, as v0.81.0: the house the owner keeps on their home street, G796)
 *   or 'plain' (the lot's own house, as Glitch's quarter houses were: quarter.js
 *   create_pols_from_markers 91-113 made each from its marker, #775). Ours (inventions
 *   quarter-lot-look-toggle): Glitch had no such choice.
 * - The name sign: Tiny Speck's blank wooden sign on two posts (sign_blank_wide_g1, coU-decos CC0)
 *   at the lot's front, its words printed the way the client printed a sign deco's `sign_txt`
 *   (deco-sign.js, DecoRenderer.as 287-322): the lot's own short name, if it has one, and the
 *   owner's name unless they hide it (shown by default). Ours (inventions quarter-lot-name-sign):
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
 * The sign: Tiny Speck's blank wooden sign on two posts (436 x 290; its board fills rows 15-195), drawn
 * at 136 x 90. It stands at its own house's left front, where every meadow house's For Sale board
 * stood (the boards fill the left 0-31% of each pol_ext_meadow door deco, measured against the plain
 * deco), so it reads as the lot's own and never meets a neighbour's board or sign.
 */
export const LOT_SIGN = Object.freeze({
  sprite: 'sign_blank_wide_g1',
  w: 136,
  h: 90,
  /** The board's middle above the sign's feet (rows 15-195 of 290, at 90 px high). */
  boardMid: 58,
  /** The words' wrap width on the board. */
  textW: 116,
});

/** Where a meadow house's For Sale board stands in its deco: the left 0-31% of its width. */
export const FOR_SALE_SPAN = Object.freeze({ from: 0, to: 0.31 });

/**
 * PURE: the sign's feet x in the street's screen space for lot `spot` (screen space too): its left
 * edge on the drawn house's left edge (`houseLeft`, from the lot's foot: the deco's -w/2, or a chassis
 * house's houseLot bounds.l), never left of the lot's own slot, so it stands in front of its own house;
 * kept inside the street (`streetW`, bounds.r - bounds.l) with a margin.
 */
export function lotSignX(spot, houseLeft = null, streetW = Infinity) {
  const half = (Number(spot?.w) || 400) / 2;
  const left = Math.max(-half, Number.isFinite(houseLeft) ? houseLeft : -half);
  const x = Number(spot?.x) + left + LOT_SIGN.w / 2;
  return Math.round(Math.max(LOT_SIGN.w / 2 + 8, Math.min(x, streetW - LOT_SIGN.w / 2 - 8)));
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

/** PURE: the lines on a claimed lot's sign: its name, then its owner's unless hidden. None: no sign. */
export function lotSignLines(row) {
  if (!row?.owner) return [];
  const l = normalizeLotLook(row);
  const lines = [];
  if (l.name) lines.push(l.name);
  if (l.showName && row.owner.name) lines.push(String(row.owner.name));
  return lines;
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
