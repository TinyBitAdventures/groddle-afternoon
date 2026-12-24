/**
 * I574 (ours): cooking from your own Refrigerator on the floor you stand on. Rules only, no DOM and no save.
 *
 * Glitch made only from what you carried (players/inc_making.js checkItemsInBag); the Refrigerator is the
 * remake's own (js/refrigerator.js, I489). The pack is used first and the Refrigerator fills what is missing.
 * Only Refrigerators, not cabinets (the default Austin was offered), and only food as it lies in its slot: a
 * slot with copies of its own (points, words) or a bag is left alone.
 */
import { REFRIGERATOR_CLASS } from './refrigerator.js?v=80989f10';

const whole = (n) => Math.max(0, Math.floor(Number(n) || 0));

function plainSlot(slot) {
  return Boolean(slot?.classTsid) && whole(slot.count) > 0 && !slot.contents?.length && !slot.name
    && !(Array.isArray(slot.points) && slot.points.some((p) => p != null)) && !(Array.isArray(slot.tags) && slot.tags.some((t) => t != null));
}

/** Every plain stack in the Refrigerators placed in a room: [{ pid, slot, cls, count }], the last slots first (as Take out). */
export function larderStacks(decor) {
  const out = [];
  for (const p of decor?.placed || []) {
    if (p?.classTsid !== REFRIGERATOR_CLASS || !Array.isArray(p.contents)) continue;
    for (let i = p.contents.length - 1; i >= 0; i -= 1) {
      const s = p.contents[i];
      if (plainSlot(s)) out.push({ pid: p.id, slot: i, cls: s.classTsid, count: whole(s.count) });
    }
  }
  return out;
}

/** { [class]: how many the Refrigerators hold }. */
export function larderCounts(decor) {
  const out = {};
  for (const s of larderStacks(decor)) out[s.cls] = (out[s.cls] || 0) + s.count;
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

/** Which slots give it: [{ pid, slot, cls, n, count }], or null when the Refrigerators do not hold enough. */
export function larderPlan(decor, short) {
  const plan = [];
  const stacks = larderStacks(decor);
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

/** The ingredient row's line: "You have 1 here, 5 in the Refrigerator". `have` counts both. */
export function larderLine(pack, fridge, need) {
  const p = whole(pack);
  const f = whole(fridge);
  if (!f) return null;
  return { here: p ? `You have ${p} here, ` : 'None here, ', there: `${f} in the Refrigerator`, short: p + f < need };
}
