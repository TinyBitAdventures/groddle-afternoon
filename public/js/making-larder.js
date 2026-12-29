/**
 * I574 (ours): cooking from your own Refrigerator on the floor you stand on. Rules only, no DOM and no save.
 *
 * Glitch made only from what you carried (players/inc_making.js checkItemsInBag); the Refrigerator is the
 * remake's own (js/refrigerator.js, I489). The pack is used first and the Refrigerator fills what is missing.
 * Only Refrigerators, not cabinets (the default Austin was offered), and only food as it lies in its slot: a
 * slot with copies of its own (points, words) or a bag is left alone.
 *
 * I919 (ours): then your Storage Display Boxes on that floor, after the Refrigerator. Glitch's Crafty Bot looked in
 * them (items/npc_crafty_bot.js findItem 1885-1932); its Make did not. A box that is for sale is left alone.
 * In an apartment, a treehouse and a model home the boxes only (`fridges` false).
 */
import { REFRIGERATOR_CLASS } from './refrigerator.js?v=80989f10';
import { SDB_CLASS, sdbSelling } from './home-storage.js?v=288c03d1';

const whole = (n) => Math.max(0, Math.floor(Number(n) || 0));

function plainSlot(slot) {
  return Boolean(slot?.classTsid) && whole(slot.count) > 0 && !slot.contents?.length && !slot.name
    && !(Array.isArray(slot.points) && slot.points.some((p) => p != null)) && !(Array.isArray(slot.tags) && slot.tags.some((t) => t != null));
}

/**
 * Every plain stack within reach in a room, in the order it is used: the Refrigerators' (the last slots first, as
 * Take out), then the display boxes'. [{ kind: 'cab'|'sdb', pid, slot, cls, count }], a box's slot null.
 * `forSale(piece)`: a box to leave alone (its own row's word unless given). `held(piece)`: how many the site last
 * said a box has, when that is fewer than its row shows, else null. `fridges` false: the display boxes alone.
 */
export function larderStacks(decor, { forSale = sdbSelling, held = () => null, fridges = true } = {}) {
  const fridge = [];
  const boxes = [];
  for (const p of decor?.placed || []) {
    if (p?.classTsid === REFRIGERATOR_CLASS && fridges && Array.isArray(p.contents)) {
      for (let i = p.contents.length - 1; i >= 0; i -= 1) {
        const s = p.contents[i];
        if (plainSlot(s)) fridge.push({ kind: 'cab', pid: p.id, slot: i, cls: s.classTsid, count: whole(s.count) });
      }
    } else if (p?.classTsid === SDB_CLASS && plainSlot(p.display) && !forSale(p)) {
      const count = Math.min(whole(p.display.count), held(p) ?? Infinity);
      if (count > 0) boxes.push({ kind: 'sdb', pid: p.id, slot: null, cls: p.display.classTsid, count });
    }
  }
  return [...fridge, ...boxes];
}

/** { [class]: { fridge, boxes } }: how many of each the room holds, and where. */
export function larderCounts(decor, opts) {
  const out = {};
  for (const s of larderStacks(decor, opts)) {
    const row = (out[s.cls] ||= { fridge: 0, boxes: 0 });
    row[s.kind === 'sdb' ? 'boxes' : 'fridge'] += s.count;
  }
  return out;
}

/** What `qty` of a recipe needs past the pack: { [class]: n }. An input that is kept and emptied (`full`) is the pack's own. */
export function larderShort(recipe, qty, packCount) {
  const need = {};
  for (const i of recipe?.inputs || []) if (!(i.full > 0)) need[i.classTsid] = (need[i.classTsid] || 0) + whole(i.qty) * Math.max(1, whole(qty));
  const out = {};
  for (const [cls, n] of Object.entries(need)) {
    const short = n - whole(packCount(cls));
    if (short > 0) out[cls] = short;
  }
  return out;
}

/** Which stacks give it: larderStacks' rows with `n`, or null when they do not hold enough between them. */
export function larderPlan(decor, short, opts) {
  const plan = [];
  const stacks = larderStacks(decor, opts);
  for (const [cls, want] of Object.entries(short)) {
    let left = want;
    for (const s of stacks) {
      if (!left) break;
      if (s.cls !== cls) continue;
      const n = Math.min(left, s.count);
      plan.push({ ...s, n });
      left -= n;
    }
    if (left) return null;
  }
  return plan;
}

/** The ingredient row's line: "You have 1 here, 5 in the Refrigerator, 6 in your display boxes". null: the pack alone. */
export function larderLine(pack, { fridge = 0, boxes = 0 } = {}, need = 0) {
  const p = whole(pack);
  const f = whole(fridge);
  const b = whole(boxes);
  if (!f && !b) return null;
  const there = [f ? `${f} in the Refrigerator` : '', b ? `${b} in your display boxes` : ''].filter(Boolean).join(', ');
  return { here: p ? `You have ${p} here, ` : 'None here, ', there, short: p + f + b < need };
}
