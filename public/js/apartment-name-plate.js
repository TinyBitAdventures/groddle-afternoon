/**
 * Name plates on apartment doors (#854, Austin 2026-12-01; ours, inventions apartment-door-name-plate):
 * in an apartment tower's hall each owned apartment's door carries a small plaque with its owner's
 * name, as a Quarter lot's name sign does (#807, js/quarter-lot-look.js): the same words (the owner's
 * name, cut to LOT_MAILBOX.lineMax characters with an ellipsis, mailboxLine) in the same lettering
 * (cream, the number plate's dark outline), and the owner's choice to hide it (show_name, kept with
 * the apartment: groddle-afternoon-site src/Quarter.php, the row's own show_name; solo the quarter
 * feature's slice). An unowned door has no plaque: it shows its For Sale plaque (DoorView.as 228-232).
 *
 * What Glitch had: the door's number on its upper panel (DoorView.as showNumber 233-235, here the
 * floor's own digit decos) and "Owned by <name>" on hover (doors.js doorTooltip); both stay, the hover only for a shown name (Austin 2026-12-01). No name
 * was ever painted on a door (research/coverage/apartments-refs-photos-2026-11-29.md: none in any
 * picture), so the plaque is ours. It sits where the For Sale plaque hangs (an owned door shows none),
 * under the number, clear of the hinges and the handle, on the door's planks: in the door deco's own
 * stage px (door_asset_apartment_pol, 140.2 x 195; its For Sale plaque spans x 38-106, y 100-140, the
 * number plate y 59-99, the handle from x 107).
 */
import { mailboxLine, normalizeLotLook, LOT_MAILBOX } from './quarter-lot-look.js?v=86265397';
import { STAFF_PLAQUE, ownerIsStaff } from './staff-plaque.js?v=35f3e4cd';

/** The plaque in the door deco's stage px: its middle, its widest, its height; the words' size. */
export const NAME_PLATE = Object.freeze({
  stageW: 140.2,
  stageH: 195,
  cx: 70,
  cy: 120,
  maxW: 72,
  h: 22,
  /** The words: the Quarter sign's lettering, a little bigger (a door is seen from further off than a mailbox). */
  fontSize: 13,
  padX: 5,
  fill: 0xfff6dc,
  stroke: 0x3a2a18,
  /** Two lines (a name over Staff, js/staff-plaque.js): the board this much taller, still within the For Sale plaque's 40. */
  twoLines: 1.55,
  /** The plaque: dark wood with a brass rim, the hall's own browns. */
  board: 0x3b2716,
  rim: 0xc9a46a,
});

/**
 * PURE: the words on an owned door's plaque: its owner's name, cut as the Quarter sign cuts it, and under it
 * Staff on an administrator's door (the site's `owner.staff`, js/staff-plaque.js), a hidden name or not;
 * lines joined with a newline; '' for none (unowned, or hidden and not staff).
 */
export function apartmentPlateWords(row) {
  if (!row?.owner) return '';
  const lines = [];
  if (row.owner.name && normalizeLotLook(row).showName) lines.push(mailboxLine(String(row.owner.name), LOT_MAILBOX.lineMax));
  if (ownerIsStaff(row)) lines.push(STAFF_PLAQUE.word);
  return lines.join('\n');
}

/**
 * PURE: where a door's plaque goes, in the street's screen space: door `at` ({ x, y, w, h }: the
 * door's foot middle in world px and its drawn size), street `bounds` ({ l, t }). { x, y } its middle,
 * maxW its widest and h its height, scaled from the deco's stage to the door as drawn.
 */
export function apartmentPlateBox(at, bounds = { l: 0, t: 0 }) {
  const P = NAME_PLATE;
  const sx = (Number(at?.w) || 0) / P.stageW;
  const sy = (Number(at?.h) || 0) / P.stageH;
  const left = (Number(at?.x) || 0) - (Number(bounds?.l) || 0) - (Number(at?.w) || 0) / 2;
  const top = (Number(at?.y) || 0) - (Number(bounds?.t) || 0) - (Number(at?.h) || 0);
  return { x: Math.round((left + P.cx * sx) * 10) / 10, y: Math.round((top + P.cy * sy) * 10) / 10, maxW: Math.round(P.maxW * sx), h: Math.round(P.h * sy) };
}

/** The owner's verb on their own apartment door, and what they hear. */
export const APARTMENT_PLATE_TEXT = Object.freeze({
  hide: 'Hide my name on the door',
  show: 'Show my name on the door',
  hideTip: 'Take your name off the plaque on your door',
  showTip: 'Put your name on a plaque on your door',
  shown: 'Your name is on your door now.',
  hidden: 'Your name is off your door now.',
});

/** PURE: the owner's sign verb for their apartment door. */
export function apartmentPlateVerb(row, { enabled = true } = {}) {
  const shown = normalizeLotLook(row).showName;
  return { id: 'quarter_sign', label: shown ? APARTMENT_PLATE_TEXT.hide : APARTMENT_PLATE_TEXT.show, tooltip: shown ? APARTMENT_PLATE_TEXT.hideTip : APARTMENT_PLATE_TEXT.showTip, enabled, durationMs: 0 };
}
