/**
 * Tiny Speck's getDescExtras lines that disagree with their own game code, mended wherever the remake
 * shows them: the Get Info window (tools/item-info/build.mjs, item-info.json) and the item catalog and
 * encyclopedia pages (tools/catalog/build.mjs readExtras). Each row is [from, to] on the item's source
 * text; a row whose `from` is gone throws, so a re-import can't drop the mend silently.
 */
export const EXTRA_FIXES = Object.freeze({
  // #908: getDescExtras (items/npc_smuggler.js 1448) says Level 12, but the give Smuggler lets level 11
  // through (onPlayerCollision 418, `pc.stats.level < 11`), as the remake does (js/smuggling.js SMUGGLER.minLevel).
  npc_smuggler: Object.freeze([
    ['(pc.stats_get_level() < 12)', '(pc.stats_get_level() < 11)'],
    ['at least Level 12 to entice', 'at least Level 11 to entice'],
  ]),
});

/** The item's source text with its EXTRA_FIXES applied. */
export function fixExtrasSource(id, text) {
  let out = text;
  for (const [from, to] of EXTRA_FIXES[id] || []) {
    if (out.split(from).length !== 2) throw new Error(`EXTRA_FIXES ${id}: "${from}" is not in its source once any more`);
    out = out.replace(from, to);
  }
  return out;
}
