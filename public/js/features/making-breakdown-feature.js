/**
 * I465: Break down, on a compound's pack menu while a Test Tube is carried. The sums are
 * js/compound-breakdown.js; the count is the pack's own "how many" chooser (game.js renderPackPopover `count`).
 *
 * Ours, not Glitch's. It gives no iMG and counts for no badge, and the Test Tube takes no wear (it has none:
 * test_tube.js 25 points_capacity 0). Everything happens in one step, and only when the pouches have room for
 * all of it: nothing is thrown away. Online the site checks the save's loss of compounds against its gain of
 * Elements (src/LedgerMath.php breakdowns).
 *
 * Canvas: breakdownLast ("<class>:<n>:<ok|refused>").
 */
import { addItem, countItem, removeItem } from '../inventory.js?v=f2b875a0';
import { itemCount, itemName } from '../item-names.js?v=02574403';
import { BREAKDOWN_TOOL, breakdownOf, isCompound } from '../compound-breakdown.js?v=f7229195';

export const MAKING_BREAKDOWN_FEATURE_ID = 'making-breakdown';

const listed = (parts) => (parts.length < 3 ? parts.join(' and ') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);

export const BREAKDOWN_TEXT = Object.freeze({
  verb: 'Break down',
  tip: 'Needs your Test Tube. Turns it back into its Elements. At least a tenth is lost.',
  gives: (from, back) => `Needs your Test Tube. ${from} ${/^1 /.test(from) ? 'gives' : 'give'} back ${back}. At least a tenth is lost.`,
  tooFew: (from) => `${from} is too little to break down. Nothing would be left.`,
  noRoom: 'Your Elemental Pouch has no room for the Elements.',
  noPouch: 'You need an Elemental Pouch to hold the Elements.',
  noTool: 'You need a Test Tube to break this down.',
  done: (from, back) => `You broke down ${from} and got ${back}.`,
});

/** "36 Blue Elements and 180 Shiny Elements". */
export const elementsLine = (back) => listed(Object.entries(back).map(([cls, n]) => itemCount(cls, n)));

/** What breaking `n` would do now: { ok, back, tip } or { ok: false, reason }. */
export function breakdownQuote(engine, classTsid, n) {
  const from = itemCount(classTsid, n);
  if (countItem(engine.inv, BREAKDOWN_TOOL) < 1) return { ok: false, reason: BREAKDOWN_TEXT.noTool };
  const back = breakdownOf(classTsid, n);
  if (!Object.keys(back).length) return { ok: false, reason: BREAKDOWN_TEXT.tooFew(from) };
  for (const [cls, k] of Object.entries(back)) {
    const room = engine.query?.('packRoom', cls, k, engine);
    if (room == null || Math.floor(Number(room)) >= k) continue;
    return { ok: false, reason: countItem(engine.inv, 'bag_elemental_pouch') < 1 ? BREAKDOWN_TEXT.noPouch : BREAKDOWN_TEXT.noRoom };
  }
  return { ok: true, back, tip: BREAKDOWN_TEXT.gives(from, elementsLine(back)) };
}

function canOffer(engine, classTsid) {
  return isCompound(classTsid) && countItem(engine.inv, classTsid) > 0 && countItem(engine.inv, BREAKDOWN_TOOL) > 0;
}

export function runBreakdown(engine, classTsid, asked) {
  const n = Math.min(countItem(engine.inv, classTsid), Math.max(1, Math.floor(Number(asked)) || 1));
  const quote = n > 0 ? breakdownQuote(engine, classTsid, n) : { ok: false, reason: '' };
  engine.setData?.('breakdownLast', `${classTsid}:${n}:${quote.ok ? 'ok' : 'refused'}`);
  if (!quote.ok) {
    if (quote.reason) engine.toast?.(quote.reason, 2600);
    return false;
  }
  if (!removeItem(engine.inv, classTsid, n)) return false;
  for (const [cls, k] of Object.entries(quote.back)) addItem(engine.inv, cls, k);
  const line = BREAKDOWN_TEXT.done(itemCount(classTsid, n), elementsLine(quote.back));
  engine.pushActivity?.(line);
  engine.toast?.(line, 3400);
  engine.playSound?.('TEST_TUBE', { volume: 0.5 });
  engine.updateHud?.();
  engine.refreshPack?.();
  engine.save?.();
  return true;
}

export const makingBreakdownFeature = {
  id: MAKING_BREAKDOWN_FEATURE_ID,

  packVerbs(classTsid, engine, opts = {}) {
    if (!canOffer(engine, classTsid)) return [];
    const have = countItem(engine.inv, classTsid);
    const stack = Math.floor(Number(opts.stackCount));
    const max = stack > 0 ? Math.min(have, stack) : have;
    const all = breakdownQuote(engine, classTsid, max);
    if (max === 1) {
      return [{ id: 'breakdown:1', label: BREAKDOWN_TEXT.verb, enabled: all.ok, reason: all.reason || '', tooltip: all.tip || BREAKDOWN_TEXT.tip }];
    }
    return [{
      id: 'breakdown:count',
      label: BREAKDOWN_TEXT.verb,
      enabled: true,
      reason: '',
      tooltip: all.tip || BREAKDOWN_TEXT.tip,
      count: { max, verb: BREAKDOWN_TEXT.verb, plural: itemName(classTsid, max), idPrefix: 'breakdown', quote: (n) => breakdownQuote(engine, classTsid, n) },
    }];
  },

  runPackVerb(classTsid, verbId, engine) {
    const n = /^breakdown:(\d+)$/.exec(String(verbId || ''))?.[1];
    if (!n || !canOffer(engine, classTsid)) return false;
    runBreakdown(engine, classTsid, Number(n));
    return true;
  },
};
