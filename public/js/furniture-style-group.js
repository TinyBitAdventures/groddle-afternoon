/**
 * I1307: one change of style for every piece like it in the room (rules only: no Pixi, no DOM). The style picker's
 * footer has the tick (js/furniture-upgrade-picker.js), features/homes-feature.js applies it, and online the site
 * prices a paid one and takes it all in one step (groddle-afternoon-site src/HomePieceStyle.php).
 *
 * Ours: Glitch changed one piece at a time (inc_furniture.js furniture_upgrade_purchase 737-785), so a wall of
 * Storage Display Boxes was opened box by box. A paid style still unlocks on each piece it is bought for, so the
 * price is the style's for every piece that has not worn it, and a piece that has pays nothing again.
 */

import { applyUpgrade, cleanUpgradeId, currantsText, listUpgrades, pieceOwns, saveButtonText, UPGRADE_TEXT } from './furniture-upgrades.js?v=9c2c28ab';
import { isSdbClass } from './home-storage.js?v=2365e9e0';

const things = (cls) => (isSdbClass(cls) ? 'boxes' : 'pieces');

/** All ours. */
export const STYLE_GROUP_TEXT = Object.freeze({
  tick: (n, cls) => `All ${n} ${things(cls)} like this in the room`,
  free: (n, cls) => `Change ${n} ${things(cls)} for FREE!`,
  owned: (n, cls) => `Change ${n} ${things(cls)}`,
  paid: (n, cls, cost) => `Change ${n} ${things(cls)} for ${currantsText(cost)}`,
  each: (cls) => `Paid styles cost the same for each ${isSdbClass(cls) ? 'box' : 'piece'}.`,
  some: (k, cls) => `${k} of these ${things(cls)} ${k === 1 ? 'has' : 'have'} this style already paid for.`,
  done: (n, cls) => `Changed ${n} ${things(cls)}. Undo puts them all back.`,
  doneOutside: (n, cls) => `Changed ${n} ${things(cls)}. To put them back, open Decorate and press Undo.`,
  paidFor: (n, cls, cost, name) => `You paid ${currantsText(cost)} for the ${name} on ${n} ${things(cls)}.`,
  sending: 'Changing the styles…',
  gone: 'Some of those pieces have changed. Try again.',
  failed: 'That did not work, and nothing was paid. Try again in a moment.',
  old: 'Changing them all at once is not ready yet. Nothing was paid.',
});

/** The style a piece wears, '0' for the plain one. */
export const styleNow = (item) => cleanUpgradeId(item?.classTsid, item?.upgradeId) || '0';

/**
 * The pieces a change of `item`'s style may take along, `item` first: the same class in the same style, indoors (a
 * yard piece has its own styles), and free to change (`held(row)` says why one is not: up for sale). PURE.
 */
export function matchingPieces(state, item, { held = null } = {}) {
  if (!item || item.yard) return item ? [item] : [];
  const style = styleNow(item);
  return [item, ...(state?.placed || []).filter((row) => row !== item && row.id !== item.id && row.classTsid === item.classTsid && !row.yard && styleNow(row) === style && !held?.(row))];
}

/** What a style costs for all of `pieces`: { count, cost, toPay (how many are charged), had (how many own it) }. `option` is the opened piece's own row (listUpgrades). PURE. */
export function groupQuote(pieces, option) {
  const count = pieces?.length || 0;
  if (!option || !count) return { count, cost: 0, toPay: 0, had: 0 };
  // The opened piece may own what the others do not, so its row is asked for one that owns nothing.
  const each = plainPrice(pieces[0].classTsid, option);
  const had = pieces.filter((p) => pieceOwns(p, option.id)).length;
  return { count, cost: each * (count - had), toPay: each > 0 ? count - had : 0, had: each > 0 ? had : 0 };
}

function plainPrice(classTsid, option) {
  if (option.labOnly || !(option.credits > 0)) return 0;
  return listUpgrades({ classTsid }).find((row) => row.id === option.id)?.currants || 0;
}

/** The save button for the whole group: saveButtonText's shape, with the full price in its words. PURE. */
export function groupButtonText(pieces, option, { currants = 0 } = {}) {
  const item = pieces?.[0];
  if (!option || option.id === styleNow(item)) return { text: UPGRADE_TEXT.pick, disabled: true };
  if (pieces.length < 2) return saveButtonText(item, option, { currants });
  const q = groupQuote(pieces, option);
  const T = STYLE_GROUP_TEXT;
  if (!(q.cost > 0)) return { text: q.had ? T.owned(q.count, item.classTsid) : T.free(q.count, item.classTsid), disabled: false, ...q };
  const short = !((Number(currants) || 0) >= q.cost);
  return { text: T.paid(q.count, item.classTsid, q.cost), disabled: short, ...(short ? { short: true, tip: UPGRADE_TEXT.needCurrants } : {}), ...q };
}

/**
 * Puts style `id` on every piece of `pieces`, all or none (applyUpgrade on each). { ok, name, cost, pieces } or the
 * refusal, with nothing changed: the purse holds the whole price or no piece changes.
 */
export function applyGroupStyle(pieces, id, { currants = 0, now = Date.now(), baseLabel = '', includeHidden = false, labTier = 0 } = {}) {
  const item = pieces?.[0];
  const option = listUpgrades(item, baseLabel, { includeHidden, labTier }).find((row) => row.id === String(id));
  if (!option) return { ok: false, reason: 'invalid', msg: UPGRADE_TEXT.invalid };
  const style = styleNow(item);
  if (pieces.some((p) => p.classTsid !== item.classTsid || styleNow(p) !== style || p.yard)) return { ok: false, reason: 'gone', msg: STYLE_GROUP_TEXT.gone };
  const { cost } = groupQuote(pieces, option);
  if (cost > 0 && !((Number(currants) || 0) >= cost)) return { ok: false, reason: 'currants', msg: UPGRADE_TEXT.notEnough, cost };
  const was = pieces.map((p) => ({ upgradeId: p.upgradeId, upgradeHistory: p.upgradeHistory }));
  let paid = 0;
  for (const p of pieces) {
    const res = applyUpgrade(p, id, { now, baseLabel, currants: Infinity, includeHidden, labTier });
    if (!res.ok) {
      pieces.forEach((row, i) => { for (const k of ['upgradeId', 'upgradeHistory']) if (was[i][k] === undefined) delete row[k]; else row[k] = was[i][k]; });
      return res;
    }
    paid += res.cost;
  }
  return { ok: true, id: option.id, name: option.label, cost: paid, pieces, counter: `upgraded:${item.classTsid}` };
}
