/**
 * Drinks on Naraka's high ledges (report #965, Austin 2026-12-04), and Ancestral Spirits and a
 * Cauldron (#1214, Austin 2026-12-12). Pure data and rules (no DOM/Pixi).
 *
 * What the footage shows (reference only, never shipped):
 * - a Spicy Grog on Panka Surazu's high rock mound, the ledge west of the Hell Bar door, in two
 *   separate recordings: KFjgqf9hTIM ~527-536 s (tooltip "Pick up the Spicy Grog", picked up from
 *   the floor below, "+1") and 1qsoo4vYM74 ~222-231 s (the same glass on the same spot, left alone);
 * - an Earthshaker on a high ledge in Mada Tamaha: KFjgqf9hTIM ~381-386 s (picked up from below).
 * Glitch's Naraka streets list `spawner` objrefs (streets/mnt/stos/location_data/L*.xml) whose
 * spawn_class, position and interval were instanceProps (items/spawner.js 24-31) and were never
 * archived, so which spawner put a drink where is lost.
 *
 * Ours, from that footage (inventions naraka-ledge-drinks):
 * - the spots: each frame matched to our street by its minimap dot and landmarks (Panka Surazu's
 *   Valuka Himsa signpost at x -1795; the avatar's height for scale, about 2.1 street px to a video
 *   px in KFjgqf9hTIM). The Grog stands on the mound ledge plat_1334183250667 (x -1053..-938, y -400,
 *   about 250 px over the floor) at x -995; the Earthshaker on the long ledge plat_1330398275537
 *   (x -1545..-1069, y -836, about 310 px over the floor) at x -1240, straight over the player.
 * - one drink a spot at a time (spawner.js max_count default 1);
 * - respawn: as the Naraka grapes do in this game. A squished bunch is gone for the rest of that
 *   trip and every bunch is back on the next (js/hell.js croak 819-822 clears squishedGrapeIds), so
 *   a picked-up drink comes back on the player's next trip into Naraka (a croak, or the Hell Hole),
 *   never while the player stays down there. The spawners' own spawn_interval is lost.
 * - per player in solo and online alike, as the grapes are (nothing in the realtime server).
 *
 * From Glitch: pick up works from the floor below, within 800 px (spicy_grog.js and earthshaker.js
 * verbs.pickup proximity_override 800; main.js 2940-2960 measures item x,y to the player's x,y;
 * config_prod.js verb_radius 800). Nothing asks for Wine of the Dead (the dead pick them up in both
 * recordings), and nothing stops the dead taking one (they still cannot drink it, food.js 13/42).
 */

/** spicy_grog.js / earthshaker.js verbs.pickup proximity_override; config_prod.js verb_radius. */
export const NARAKA_DRINK_REACH = 800;

/**
 * One row a spot. `x` is the street's source x; the drink stands on `platform` at that x, or at
 * source `y` where no ledge is. `footage` names the recordings (YouTube id @ seconds) the spot was
 * read from; `report` the player report that told of a spot no recording shows.
 *
 * #1214 (Austin 2026-12-12) adds two spawns the same way (inventions naraka-ledge-drinks): Ancestral
 * Spirits on Valuka Himsa's spire and a Cauldron on Panka Surazu's high rock shelf (#1267). Both are takeables with
 * verbs.pickup proximity_override 800 in GSJS (potion_ancestral_spirits.js 63, cauldron.js 59), as
 * the drinks are, and Naraka's spawners for them are as lost as the drinks' (items/spawner.js), so
 * they follow the same rules: one at a time, back on the player's next trip.
 */
export const NARAKA_DRINKS = Object.freeze([
  Object.freeze({
    id: 'panka-surazu-grog',
    street: 'GA5RPAFK9OE28GN',
    classTsid: 'spicy_grog',
    x: -995,
    platform: 'plat_1334183250667',
    footage: Object.freeze(['KFjgqf9hTIM@534', '1qsoo4vYM74@225']),
  }),
  Object.freeze({
    id: 'mada-tamaha-earthshaker',
    street: 'GA524M0OMOE2OGT',
    classTsid: 'earthshaker',
    x: -1240,
    platform: 'plat_1330398275537',
    footage: Object.freeze(['KFjgqf9hTIM@384']),
  }),
  // #1214 (Austin 2026-12-12): Ancestral Spirits on the spire in the middle of Valuka Himsa's round
  // spiky room, the street's highest platform (plat_1330395190073, x -120..-24, y -836, 656 px over
  // the floor), where IeNVxro7HvY 185-187 s shows the bottle and its "Pick up" tag.
  Object.freeze({
    id: 'valuka-himsa-ancestral-spirits',
    street: 'GA5S44RM9OE2416',
    classTsid: 'potion_ancestral_spirits',
    x: -72,
    platform: 'plat_1330395190073',
    footage: Object.freeze(['IeNVxro7HvY@186']),
  }),
  // #1214 told of a Cauldron "over the hell door"; #1267 (a player footage frame, Info mode on Panka
  // Surazu, the "Cauldron" tag at the top left of the view) shows where: on the high floating rock
  // shelf east of the Hell Bar, not over its door. Matched to our render of the street: the view's top
  // left at about x 798, y -720 (the lava glows and mounds along its foot line up there and nowhere
  // else on the street), the shelf's pointed west end under the tag, and the tag 46 px east of that end.
  // So it stands on plat_1330392363065 (x 952..1048, y -713..-723, the shelf's heights_topper decos),
  // about 590 px over the floor below, inside GSJS's 800 px pick-up reach.
  Object.freeze({
    id: 'panka-surazu-cauldron',
    street: 'GA5RPAFK9OE28GN',
    classTsid: 'cauldron',
    x: 980,
    platform: 'plat_1330392363065',
    footage: Object.freeze([]),
    report: 1267,
  }),
  // W262 (2026-12-29): Mada Tamaha floor blood-puddle Tomatoes shown in GlitchAddict footage
  // (P0RI-eDCBBA frames 7-11), sitting along the lower central cavern floor platforms.
  Object.freeze({
    id: 'mada-tamaha-tomato-1',
    street: 'GA524M0OMOE2OGT',
    classTsid: 'tomato',
    x: -740,
    platform: 'plat_1318974673731',
    footage: Object.freeze(['P0RI-eDCBBA@7']),
  }),
  Object.freeze({
    id: 'mada-tamaha-tomato-2',
    street: 'GA524M0OMOE2OGT',
    classTsid: 'tomato',
    x: -395,
    platform: 'plat_1318974673793',
    footage: Object.freeze(['P0RI-eDCBBA@8']),
  }),
  Object.freeze({
    id: 'mada-tamaha-tomato-3',
    street: 'GA524M0OMOE2OGT',
    classTsid: 'tomato',
    x: -55,
    platform: 'plat_1318974673797',
    footage: Object.freeze(['P0RI-eDCBBA@9']),
  }),
  Object.freeze({
    id: 'mada-tamaha-tomato-4',
    street: 'GA524M0OMOE2OGT',
    classTsid: 'tomato',
    x: 155,
    platform: 'plat_1318991020498',
    footage: Object.freeze(['P0RI-eDCBBA@10']),
  }),
  Object.freeze({
    id: 'mada-tamaha-tomato-5',
    street: 'GA524M0OMOE2OGT',
    classTsid: 'tomato',
    x: 340,
    platform: 'plat_1318991020499',
    footage: Object.freeze(['P0RI-eDCBBA@11']),
  }),
]);

const NARAKA_DRINK_STREETS = new Set(NARAKA_DRINKS.map((d) => d.street));

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

/** The drink spots on a street (tsid), in table order. */
export function narakaDrinksOn(tsid) {
  const t = String(tsid || '');
  return NARAKA_DRINK_STREETS.has(t) ? NARAKA_DRINKS.filter((d) => d.street === t) : [];
}

/**
 * Save slice: `trip` counts the player's trips into Naraka, `inNaraka` whether the last street was
 * a Naraka one (so a reload down there is no new trip), `taken[id]` the trip a spot's drink went on.
 */
export function normalizeNarakaDrinks(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const trip = Math.max(0, Math.floor(num(src.trip)));
  const taken = {};
  const ids = new Set(NARAKA_DRINKS.map((d) => d.id));
  if (src.taken && typeof src.taken === 'object') {
    for (const [id, t] of Object.entries(src.taken)) {
      const n = Math.floor(num(t, -1));
      if (ids.has(id) && n >= 0 && n <= trip) taken[id] = n;
    }
  }
  return { trip, inNaraka: src.inNaraka === true, taken };
}

/**
 * Arriving on a street. Coming into Naraka from outside starts a new trip (the grapes' rule: back on
 * every new trip); moving between Naraka streets, or reloading on one, does not.
 * @param {ReturnType<typeof normalizeNarakaDrinks>} state
 * @param {boolean} naraka  the street is in Naraka (js/hell.js narakaStreet)
 */
export function noteNarakaArrival(state, naraka) {
  const s = normalizeNarakaDrinks(state);
  if (!naraka) return s.inNaraka ? { ...s, inNaraka: false } : s;
  if (s.inNaraka) return s;
  return { ...s, trip: s.trip + 1, inNaraka: true };
}

/** Whether the spot's drink is lying there now (one at a time: not taken on this trip). */
export function narakaDrinkPresent(state, id) {
  const s = normalizeNarakaDrinks(state);
  return s.inNaraka && s.taken[id] !== s.trip;
}

/** The spots on this street whose drink lies there now. */
export function narakaDrinksHere(state, tsid) {
  return narakaDrinksOn(tsid).filter((d) => narakaDrinkPresent(state, d.id));
}

/** Pick one up: { ok, state, classTsid } (ok false when it is not there). */
export function takeNarakaDrink(state, id) {
  const s = normalizeNarakaDrinks(state);
  const row = NARAKA_DRINKS.find((d) => d.id === id);
  if (!row || !narakaDrinkPresent(s, id)) return { ok: false, state: s, classTsid: row?.classTsid || '' };
  return { ok: true, state: { ...s, taken: { ...s.taken, [id]: s.trip } }, classTsid: row.classTsid };
}

function platformY(p, x) {
  const dx = p.x2 - p.x1;
  if (Math.abs(dx) < 1e-6) return (p.y1 + p.y2) / 2;
  return p.y1 + ((x - p.x1) / dx) * (p.y2 - p.y1);
}

/**
 * Where a spot's drink stands on a loaded street, in screen space (source less bounds.l / bounds.t,
 * like the grapes): { x, y, sourceX, sourceY }, or null when its ledge is not on the street. A spot
 * with no ledge stands at its own `y`, inside the street.
 */
export function narakaDrinkPoint(row, street) {
  if (!row?.platform && Number.isFinite(row?.y)) {
    const b = street?.bounds;
    if (!b || row.x < num(b.l) || row.x > num(b.r) || row.y < num(b.t) || row.y > num(b.b)) return null;
    return { x: row.x - num(b.l), y: row.y - num(b.t), sourceX: row.x, sourceY: row.y };
  }
  const p = (street?.platforms || []).find((q) => q && q.id === row?.platform);
  if (!p || row.x < Math.min(p.x1, p.x2) || row.x > Math.max(p.x1, p.x2)) return null;
  const b = street.bounds || { l: 0, t: 0 };
  const sourceY = Math.round(platformY(p, row.x));
  return { x: row.x - num(b.l), y: sourceY - num(b.t), sourceX: row.x, sourceY };
}

/** In pick-up reach: item x,y to the player's x,y within 800 px (main.js 2940-2960). */
export function narakaDrinkInReach(point, player, reach = NARAKA_DRINK_REACH) {
  if (!point || !player) return false;
  return Math.hypot(num(point.x) - num(player.x), num(point.y) - num(player.y)) <= reach;
}
