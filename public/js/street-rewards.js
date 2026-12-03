/**
 * Street rewards (#927, root R18): the trades a street's own event script made with the player, run here
 * because their code is the kind js/location-events.js leaves unsupported (code_player with items_has,
 * removeItemStackClass, createItemFromOffsetDelayed and sendActivity) and the Collision-triggered Event
 * Box that fired them was never archived (its objref survives, not its x, y or instanceProps).
 *
 * Unnu Slight (LIFUNGIBHQ1243A.xml events, the dragon in the rock):
 * - check_apples (80-102): with 80 Broccoli in the pack, events_broadcast('apples_got'), take the 80
 *   (each stack put at -1000, -525 and deleted: fed into the mouth), give one Modestly Sized Ruby 2 s
 *   later from that point (createItemFromOffsetDelayed, players/inc_items.js 379-396) and say
 *   "Nom nom nom". Fewer than 80: nothing happens.
 * - apples_got (106-124) fades the two red rays in (1500 ms) and runs turn_off_glow 3 s later, which
 *   fades them out (125-138). Both run on the street's own scripts (location-events-feature).
 * - The street's one Collision-triggered Event Box fired check_apples. Where it stood is OUR reading:
 *   the throat, read from the art (the template render shows the red throat from x 420 to 700, y 900 to
 *   1180 in screen space), over the jaw's floor (plat_1305281073640 and plat_1305273855968) and around
 *   the point the script feeds the Broccoli to, -1000, -525 (screen 500, 1075).
 *
 * Online the trade is the player's own, like Glitch's code_player: the save shows the Broccoli gone and
 * the Ruby come, and the site's ledger takes the pair as a transform (tools/build-economy.mjs
 * economyTransforms, `street:<tsid>:<event>`), so the Ruby stands outside the earning budget.
 */

/** Unnu Slight. */
export const UNNU_SLIGHT_TSID = 'GIFUNGIBHQ1243A';

export const STREET_REWARDS = Object.freeze({
  [UNNU_SLIGHT_TSID]: Object.freeze({
    name: 'Unnu Slight',
    /** The event the lost box fired. */
    event: 'check_apples',
    /** items_has('broccoli', 80), then removeItemStackClass until 80 are gone. */
    take: Object.freeze({ classTsid: 'broccoli', count: 80 }),
    /** createItemFromOffsetDelayed('gem_ruby', 1, ..., false, 2000): a full pack drops the rest at the player. */
    give: Object.freeze({ classTsid: 'gem_ruby', count: 1, delayMs: 2000 }),
    /** pc.sendActivity("Nom nom nom", null, true, false). */
    activity: 'Nom nom nom',
    /** loc.events_broadcast('apples_got'): the glow. */
    broadcast: 'apples_got',
    /** Where the script puts the Broccoli and the Ruby comes from, location space (screen 500, 1075). */
    mouth: Object.freeze({ x: -1000, y: -525 }),
    /** Ours (inventions street-reward-unnu-dragon-mouth): the box, screen space, bottom centre (x, y, w, h). */
    box: Object.freeze({
      id: 'unnu_dragon_mouth',
      x: 490,
      y: 1215,
      w: 220,
      h: 175,
      why: 'Ours: the box\'s place was not archived. Read from the art: the dragon\'s throat (the red inside of the mouth in the template render, x 420-700, y 900-1180), from the back of the throat (the jaw floor starts at x 364) to where the floor drops to the teeth (x 600), from the floor up past the point check_apples feeds the Broccoli to (500, 1075).',
    }),
  }),
});

const sameTsid = (a, b) => String(a || '').slice(1) === String(b || '').slice(1);

/** The street's reward entry (either TSID prefix), or null. */
export function streetRewardFor(tsid) {
  for (const [key, def] of Object.entries(STREET_REWARDS)) if (sameTsid(key, tsid)) return def;
  return null;
}

/** inEventBox's rule (js/location-events.js): feet within the box's width, between its top and bottom (+4). */
export function inRewardBox(box, x, y) {
  return Boolean(box) && Math.abs(x - box.x) <= box.w / 2 && y <= box.y + 4 && y >= box.y - box.h;
}

/** A location point in the street's screen space (the remake's world: x - bounds.l, y - bounds.t). */
export function locationToScreen(street, point) {
  const b = street?.bounds || { l: 0, t: 0 };
  return { x: point.x - (Number(b.l) || 0), y: point.y - (Number(b.t) || 0) };
}

/**
 * PURE: the script's check on what the pack holds. Answers { ok: false, have } when it does nothing,
 * else { ok: true, take, give } (the counts to move).
 */
export function checkStreetReward(def, have) {
  const n = Math.max(0, Math.floor(Number(have) || 0));
  if (!def || n < def.take.count) return { ok: false, have: n };
  return {
    ok: true,
    take: { classTsid: def.take.classTsid, count: def.take.count },
    give: { classTsid: def.give.classTsid, count: def.give.count, delayMs: def.give.delayMs },
  };
}

/** The ledger's transforms for every street reward (tools/build-economy.mjs): s, i, o, w (the output comes later). */
export function streetRewardTransforms() {
  return Object.entries(STREET_REWARDS).map(([tsid, def]) => ({
    s: `street:${tsid}:${def.event}`,
    i: { [def.take.classTsid]: def.take.count },
    o: { [def.give.classTsid]: def.give.count },
    w: def.give.delayMs > 0,
  }));
}

/** A saved pending gift (a reload inside the 2 s still pays it): { classTsid, count, at }. */
export function normalizePendingGifts(raw, now = Date.now()) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((g) => g && typeof g.classTsid === 'string' && /^[a-z0-9_]+$/.test(g.classTsid) && Number(g.count) > 0)
    .slice(0, 20)
    .map((g) => ({ classTsid: g.classTsid, count: Math.floor(Number(g.count)), at: Number.isFinite(Number(g.at)) ? Number(g.at) : now, x: Number(g.x) || 0, y: Number(g.y) || 0 }));
}

/** The gifts due by `now` and the rest. */
export function dueGifts(pending, now) {
  const due = [];
  const rest = [];
  for (const g of pending || []) (g.at <= now ? due : rest).push(g);
  return { due, rest };
}
