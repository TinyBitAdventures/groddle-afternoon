/**
 * What a change to the player's currants was for, said beside the change (I774). Small on purpose: the rules and
 * the phone page import this; the ledger that keeps the notes (js/currants-ledger.js) signs up here when the game
 * loads it, and without it a note goes nowhere.
 */
let keep = null;

export function onCurrantsNote(fn) {
  keep = fn;
}

/** pc: whose purse; amount: signed; kind: a CURRANTS_KINDS key; detail: { c, n, l, p, back } (js/currants-ledger.js). */
export function noteCurrants(pc, amount, kind, detail, now) {
  keep?.(pc, amount, kind, detail, now);
}
