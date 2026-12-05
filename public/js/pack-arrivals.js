/**
 * #1026: where a stack that just came into the pack went, when the pack row cannot show it.
 *
 * A pack whose slots all hold bags puts what arrives into a bag (Glitch's bag.js addItemStack
 * 113-188; js/pack-slots.js layoutPack phase 2b), and a closed bag's stacks are not on the page.
 * Glitch showed the move: the server's FLOOR_TO_PACK (and PC_TO_PACK, BAG_TO_PACK ...)
 * announcement flew the item's icon to its dest_path, and for a slot in a closed bag that point is
 * the bag's own slot in the pack (glitch-client PackDisplayManager.as translateSlotCenterToGlobal
 * 1039-1065: "it is a closed container, so get the pt for the slot of its icon view instead";
 * AnnouncementController.as 1310-1331, ItemstackAnimation.as 237-269). Its lines never named the bag.
 *
 * Ours, on top of that: the line that says what came names the bag ("You picked up 5× Bead of
 * Nyanite Necklace (in your Bigger Green Bag).") and, in Modern, the bag's slot lights up briefly.
 * Nothing here changes where things go. Pure: features/bags-feature.js keeps the arrivals,
 * game.js draws the light.
 */

/** How long after it lands an arrival can still be named by the line that tells of it. */
export const ARRIVAL_NAME_MS = 2500;
/** Modern: how long a bag's slot stays lit after something lands in it (style.css pack-bag-arrived). */
export const BAG_LIT_MS = 1600;

const countIn = (box, cls) => (box?.slots || []).reduce((n, s) => n + (s && s.kind !== 'bag' && s.kind !== 'empty' && s.cls === cls ? Number(s.count) || 0 : 0), 0);
const totalOf = (layout, cls) => (Number(layout?.slotted?.[cls]) || 0) + (Number(layout?.rock?.[cls]) || 0);

/**
 * What came into the pack between two layouts (pack-slots.js layoutPack) and went into a closed
 * bag: [{ cls, n, bags: [{ key, cls, label, n }] }], n the units the player gained. Only a gain
 * counts (a stack moved between the pack and a bag, a bag taking in a stack as it arrives, or the
 * magic rock giving one back changes no total); a bag that is open shows its stacks, so it is left out.
 */
export function bagArrivals(before, after, { open = '' } = {}) {
  if (!before || !after) return [];
  const classes = new Set([...Object.keys(after.slotted || {}), ...Object.keys(after.rock || {})]);
  const out = [];
  for (const cls of classes) {
    const n = totalOf(after, cls) - totalOf(before, cls);
    if (!(n > 0)) continue;
    let left = n;
    const bags = [];
    for (const [key, box] of Object.entries(after.bags || {})) {
      if (key === open) continue;
      const more = Math.min(left, countIn(box, cls) - countIn(before.bags?.[key], cls));
      if (!(more > 0)) continue;
      bags.push({ key, cls: box.cls, label: String(box.label || box.className || ''), n: more });
      left -= more;
    }
    if (bags.length) out.push({ cls, n, bags });
  }
  return out;
}

/**
 * The words added after the item's name: " (in your Bigger Green Bag)" when all of it went into one
 * bag, else how many went where (" (3 in your Bigger Green Bag)", "... and 2 in your Bigger Bag").
 */
export function arrivalNote(arrival) {
  const bags = (arrival?.bags || []).filter((b) => b.label && b.n > 0);
  if (!bags.length) return '';
  const inBags = bags.reduce((k, b) => k + b.n, 0);
  if (bags.length === 1 && inBags >= arrival.n) return ` (in your ${bags[0].label})`;
  return ` (${bags.map((b) => `${b.n} in your ${b.label}`).join(' and ')})`;
}

const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * A line that names an item which just went into a closed bag, with the bag named after the item
 * (its last mention: "You traded Ann 3 Apples for 5 Cherries" names what came, at the end).
 * namesOf(cls) gives the item's names (plural first is fine; the longest that matches wins). A line
 * that already says the bag ("... into your Elemental Pouch.") is left as it is.
 * Returns { text, used: arrivals named }.
 */
export function noteArrivalLine(text, arrivals = [], namesOf = () => []) {
  let out = String(text ?? '');
  const used = [];
  if (!out || !arrivals.length) return { text: out, used };
  const cuts = [];
  for (const a of arrivals) {
    const note = arrivalNote(a);
    if (!note) continue;
    if (a.bags.some((b) => new RegExp(`\\bin(?:to)? your ${escapeRe(b.label)}\\b`, 'i').test(out))) continue;
    const names = [...new Set((namesOf(a.cls) || []).filter(Boolean).map(String))].sort((x, y) => y.length - x.length);
    let at = -1;
    for (const name of names) {
      const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${escapeRe(name)})(?![\\p{L}\\p{N}])`, 'giu');
      let m;
      let last = -1;
      while ((m = re.exec(out))) last = m.index + m[1].length + m[2].length;
      if (last > at) at = last;
      if (at >= 0) break;
    }
    if (at < 0 || cuts.some((c) => c.at === at)) continue;
    cuts.push({ at, note });
    used.push(a);
  }
  for (const c of cuts.sort((x, y) => y.at - x.at)) out = out.slice(0, c.at) + c.note + out.slice(c.at);
  return { text: out, used };
}
