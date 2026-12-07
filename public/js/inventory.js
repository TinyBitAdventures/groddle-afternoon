/**
 * Inventory + item catalog helpers for original Glitch class_tsids.
 * Icons: OGA x1 iconic frames under assets/sprites/icons/<class_tsid>.png
 */

/** @typedef {Record<string, number>} Inventory */

/** Canonical icon path for a class_tsid (OGA iconic extract). */
import { metabolicGain, moodMax, shiftMetabolic } from './metabolics.js?v=48f784bf';
import { grantMoodXp } from './mood-xp.js?v=e311b45c';
export function itemIcon(classTsid) {
  if (!classTsid) return 'assets/sprites/icons/apple.webp';
  return `assets/sprites/icons/${classTsid}.webp`;
}

/**
 * @param {string} classTsid
 * @param {string} label
 * @param {string} desc
 * @param {{ isTool?: boolean, baseCost?: number, stackMax?: number, sellable?: boolean, donatable?: boolean }} [extra]
 */
function item(classTsid, label, desc, extra = {}) {
  return {
    classTsid,
    label,
    desc,
    icon: itemIcon(classTsid),
    ...extra,
  };
}

// G318: every description is its items/<class>.js `var description` (line 8),
// links stripped; the eat and drink lines are item.js buildVerbMessage's
// "You ate a Sammich." / "You drank an Orange Juice." (food.js 188, drink.js 120),
// with the article from each item file.
export const ITEM_CATALOG = {
  apple: item('apple', 'Apple', 'A boldly red and brazenly juicy apple.'),
  milk_butterfly: item(
    'milk_butterfly',
    'Butterfly Milk',
    'A vial of butterfly milk. It has the tingly effervescence of a thousand tiny butterfly farts.'
  ),
  butterfly_lotion: item(
    'butterfly_lotion',
    'Butterfly Lotion',
    'A tiny tube of butterfly lotion, without which a butterfly cannot be massaged. Remember: butterflies chafe easily, but they still like it pretty hard.'
  ),
  grain: item('grain', 'Grain', 'Some plain grain.'),
  plank: item('plank', 'Plank', 'A plain wooden plank with many uses.'),
  hatchet: item(
    'hatchet',
    'Hatchet',
    'A slightly dull hatchet, useful for both dead tree-clearing and showy beard-shaving.',
    { isTool: true }
  ),
  cherry: item('cherry', 'Cherry', 'A basic cherry, freshly picked from a Fruit Tree.'),
  egg_plain: item('egg_plain', 'Egg', 'A plain, unseasoned egg, newly harvested from an Egg Plant. It can be used for all kinds of cooking, or it can be hatched into different animals.'),
  bean_plain: item('bean_plain', 'Bean', 'A bean. It can be used for cooking, or it can be seasoned to turn it into seeds for different trees and plants.'),
  plain_bubble: item('plain_bubble', 'Bubble', 'A common, ordinary, plain bubble harvested from  Bubble Tree.'),
  all_spice: item('all_spice', 'Allspice', 'Some basic spice, freshly harvested from a Spice Plant.'),
  general_vapour: item('general_vapour', 'Vapour', 'A flask of all-purpose general vapour, harvested from a Gas Plant.'),
  meat: item('meat', 'Meat', 'A simple meat.'),
  flour: item('flour', 'Flour', 'Some ordinary white, powdery flour.'),
  pinch_of_salt: item('pinch_of_salt', 'Pinch of Salt', 'A tiny pinch of very salty salt.'),
  bun: item('bun', 'Bun', 'A nice round bun.'),
  sammich: item('sammich', 'Sammich', "A basic bun 'n' meat sammich."),
  waffles: item('waffles', 'Waffle', 'Fluffy waffles with extra-deep waffle-holes.', {
    baseCost: 185,
    stackMax: 20,
  }),
};

// Each item file's name_plural (items/<class>.js 6), for "You bought 3 Cherries." (item.js formatStack).
for (const [cls, plural] of Object.entries({
  apple: 'Apples', milk_butterfly: 'Butterfly Milks', butterfly_lotion: 'Butterfly Lotions', grain: 'Grains', plank: 'Planks',
  hatchet: 'Hatchets', cherry: 'Cherries', egg_plain: 'Eggs', bean_plain: 'Beans', plain_bubble: 'Plain Bubbles',
  all_spice: 'Allspices', general_vapour: 'General Vapour', meat: 'Meats', flour: 'Flour', pinch_of_salt: 'Pinches of Salt',
  bun: 'Buns', sammich: 'Sammiches', waffles: 'Waffles',
})) ITEM_CATALOG[cls].namePlural = plural;

/*
 * Eats and drinks before assets/content/making-items.json loads (game.js registerItemUse replaces
 * each at boot with the same numbers): a food's energy is base_cost x energy_factor (include/food.js
 * 214), a drink's classProps drink_mood / drink_energy / drink_xp (include/drink.js).
 */
const ITEM_USE_CATALOG = {
  // items/apple.js 16 base_cost 5 x energy_factor 1 (include/food.js 214): 5 energy, no mood.
  // The Apple a Day buff (apple.js 252) adds 5 more after 30 s (buffs.js well_fed_energy).
  apple: { verb: 'Eat', energy: 5, message: 'You ate an Apple.' },
  cherry: { verb: 'Eat', energy: 1, message: 'You ate a Cherry.' }, // cherry.js base_cost 1
  grain: { verb: 'Eat', energy: 1, message: 'You ate a Grain.' }, // grain.js base_cost 1
  milk_butterfly: { verb: 'Drink', kind: 'drink', mood: 6, message: 'You drank a Butterfly Milk.' }, // drink_mood 6
  sammich: { verb: 'Eat', energy: 29, message: 'You ate a Sammich.' }, // sammich.js base_cost 29
  bun: { verb: 'Eat', energy: 9, message: 'You ate a Bun.' }, // bun.js base_cost 9
  flour: { verb: 'Eat', energy: 7, message: 'You ate a Flour.' }, // flour.js base_cost 7
  orange_juice: { verb: 'Drink', kind: 'drink', energy: 15, mood: 20, message: 'You drank an Orange Juice.' },
  lemon_juice: { verb: 'Drink', kind: 'drink', energy: 10, mood: -5, xp: 10, message: 'You drank a Lemon Juice.' },
  fruity_juice: { verb: 'Drink', kind: 'drink', mood: 20, message: 'You drank a Fruity Juice.' },
  bubble_tea: { verb: 'Drink', kind: 'drink', energy: 10, mood: 30, xp: 10, message: 'You drank a Bubble Tea.' },
  fried_egg: { verb: 'Eat', energy: 11, message: 'You ate a Fried Egg.' }, // fried_egg.js base_cost 11
  green_eggs: { verb: 'Eat', energy: 12, message: 'You ate a Green Egg.' }, // green_eggs.js base_cost 12
  waffles: {
    verb: 'Eat',
    energy: 185,
    message: 'You ate a Waffle.',
  },
  // Neither is a recipe input or output, so making-items.json leaves them out: bacon.js 16, 23
  // (base_cost 20 x energy_factor 5, the Piggy nibble's drop) and sesame_oil.js 16, 23 (4 x 1).
  bacon: { verb: 'Eat', energy: 100, message: 'You ate a Rasher of Bacon.' },
  sesame_oil: { verb: 'Eat', energy: 4, message: 'You ate a Sesame Oil.' },
};

/**
 * The line some foods and drinks add after the eat (each item's handler sendActivity):
 * cheese_stinky.js 409, cheese_very_stinky.js 392, cheese_very_very_stinky.js 354, pi.js 112,
 * milk_butterfly.js 291-299, pumpkin_ale.js 120.
 */
export const CONSUME_FLAVOUR_LINES = Object.freeze({
  cheese_stinky: 'Stinky Cheese? Not bad. Would have been better with some stinky crackers, though.',
  cheese_very_stinky: 'After all the hubbub about the very stinky cheese, its actual stinkiness is a little anti-climactic.',
  cheese_very_very_stinky: "In addition to dazzling your friends with your intestinal fortitude, you also reap the very, very stinky cheese's bounteous nutritional benefits.",
  pi: 'You suddenly feel as though you have 3141 digits, and yet, you feel strangely incomplete.',
  milk_butterfly: 'Butterfly milk has the delicate effervescence of a thousand butterfly farts dancing on your tongue.',
  pumpkin_ale: 'The full moon and yard of vegetab-ale casts a spell on you. My, what a thriller!',
});

/**
 * Pack-facing effect preview for an item. This is also the single source used
 * by useItem, so the interaction card cannot drift from actual rewards.
 * @param {string} classTsid
 */
export function getItemUseInfo(classTsid) {
  const meta = ITEM_CATALOG[classTsid];
  if (meta?.isTool) {
    return {
      usable: false,
      verb: 'Use',
      effects: {},
      reason: `${meta.label} is a tool.`,
    };
  }
  const def = ITEM_USE_CATALOG[classTsid];
  if (!def) {
    return {
      usable: false,
      verb: 'Use',
      effects: {},
      reason: 'This item is kept for recipes, quests, or trading.',
    };
  }
  const effects = {};
  if (def.energy) effects.energy = def.energy;
  if (def.mood) effects.mood = def.mood;
  if (def.xp) effects.xp = def.xp;
  return {
    usable: true,
    verb: def.verb,
    kind: def.kind || (def.verb === 'Drink' ? 'drink' : 'food'),
    effects,
    message: def.message,
    ...(def.source ? { source: def.source } : {}),
  };
}

/**
 * Register (or refresh) an eat/drink use from GSJS metabolics.
 * Food: energy = round(base_cost × energy_factor) (include/food.js).
 * Drink: drink_mood / drink_energy / drink_xp (include/drink.js).
 * @param {string} classTsid
 * @param {{ kind?: 'food'|'drink', verb?: string, energy?: number, mood?: number, xp?: number, message?: string, source?: string }} def
 * @param {{ label?: string }} [opts]
 * @returns {boolean} whether the catalog entry was written
 */
export function registerItemUse(classTsid, def, opts = {}) {
  if (!classTsid || !def) return false;
  const kind = def.kind === 'drink' ? 'drink' : 'food';
  const verb = def.verb || (kind === 'drink' ? 'Drink' : 'Eat');
  const label = opts.label || ITEM_CATALOG[classTsid]?.label || classTsid.replace(/_/g, ' ');
  const existing = ITEM_USE_CATALOG[classTsid];
  const next = {
    verb,
    kind,
    message:
      def.message ||
      existing?.message ||
      `You ${kind === 'drink' ? 'drank' : 'ate'} ${/^[aeiou]/i.test(label) ? 'an' : 'a'} ${label}.`,
  };
  for (const key of ['energy', 'mood', 'xp']) {
    const n = Math.round(Number(def[key]) || 0);
    if (n) next[key] = n;
  }
  if (def.source) next.source = def.source;
  if (!next.energy && !next.mood && !next.xp) return false;
  ITEM_USE_CATALOG[classTsid] = next;
  return true;
}

/** Read-only view of a registered use (tests / tooling). */
export function getItemUseDef(classTsid) {
  const def = ITEM_USE_CATALOG[classTsid];
  return def ? { ...def } : null;
}

let catalogClasses = null;

/**
 * #1045: the catalog's classes in catalog order (Object.keys(ITEM_CATALOG)), one frozen list that is
 * made again only when ensureItem adds a class: the pack lays itself out on every HUD beat.
 */
export function itemCatalogClasses() {
  catalogClasses ||= Object.freeze(Object.keys(ITEM_CATALOG));
  return catalogClasses;
}

/**
 * Register (or refresh icon/label for) a catalog entry.
 * @param {string} classTsid
 * @param {{ label?: string, desc?: string, icon?: string, isTool?: boolean, baseCost?: number, stackMax?: number, sellable?: boolean, donatable?: boolean, tags?: string[], namePlural?: string }} [meta]
 */
export function ensureItem(classTsid, meta = {}) {
  if (!classTsid) return;
  const existing = ITEM_CATALOG[classTsid];
  if (!existing) catalogClasses = null;
  const label =
    meta.label ||
    existing?.label ||
    classTsid.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  // No description: the menus' own words stand in (never the class id).
  const desc = meta.desc || existing?.desc || 'A thing from Ur.';
  ITEM_CATALOG[classTsid] = {
    classTsid,
    label,
    desc,
    icon: meta.icon || existing?.icon || itemIcon(classTsid),
    isTool: meta.isTool ?? existing?.isTool ?? false,
    baseCost: Number.isFinite(meta.baseCost) ? meta.baseCost : existing?.baseCost,
    stackMax: Number.isFinite(meta.stackMax) ? Math.max(1, Math.floor(meta.stackMax)) : existing?.stackMax,
    sellable: meta.sellable ?? existing?.sellable ?? true,
    donatable: meta.donatable ?? existing?.donatable ?? true,
  };
  const tags = Array.isArray(meta.tags) ? meta.tags : existing?.tags;
  if (Array.isArray(tags)) ITEM_CATALOG[classTsid].tags = [...tags];
  const namePlural = meta.namePlural || existing?.namePlural;
  if (namePlural) ITEM_CATALOG[classTsid].namePlural = namePlural;
}

/**
 * Whether a class_tsid is a tool (bottom pack row in original Glitch).
 * @param {string} classTsid
 */
export function isToolItem(classTsid) {
  if (!classTsid) return false;
  const meta = ITEM_CATALOG[classTsid];
  if (meta?.isTool) return true;
  // Common GSJS tool class_tsids even before ensureMakingItems (whole ids: a
  // prefix match made Pickles a tool).
  return /^(knife_and_board|frying_pan|blender|gassifier|bubble_tuner|spice_mill|watering_can|irrigator_9000|hoe|high_class_hoe|hatchet|shovel|pick|trowel|shears)$/.test(
    classTsid
  );
}

/**
 * One pack slot for UI.
 * @typedef {{ classTsid: string, label: string, count: number, icon: string, desc: string, isTool: boolean, baseCost?: number, stackMax?: number, sellable: boolean, donatable: boolean }} PackSlot
 */

/**
 * Pack slots for UI: items with count > 0, stable order.
 * Tools and goods are both included (use listPackItemSlots / listPackToolSlots for dual-row pack).
 * @param {Inventory} inv
 * @returns {PackSlot[]}
 */
export function listPackSlots(inv) {
  const order = Object.keys(ITEM_CATALOG);
  const slots = [];
  const seen = new Set();
  for (const id of order) {
    const n = inv[id] || 0;
    if (n <= 0) continue;
    seen.add(id);
    const meta = ITEM_CATALOG[id];
    slots.push({
      classTsid: id,
      label: meta.label,
      count: n,
      icon: meta.icon || itemIcon(id),
      desc: meta.desc || '',
      isTool: isToolItem(id),
      baseCost: meta.baseCost,
      stackMax: meta.stackMax,
      sellable: meta.sellable !== false,
      donatable: meta.donatable !== false,
    });
  }
  // unknown extras still in pack
  for (const id of Object.keys(inv)) {
    if (seen.has(id)) continue;
    if ((inv[id] || 0) > 0) {
      ensureItem(id);
      const meta = ITEM_CATALOG[id];
      slots.push({
        classTsid: id,
        label: meta.label,
        count: inv[id],
        icon: meta.icon || itemIcon(id),
        desc: meta.desc || '',
        isTool: isToolItem(id),
        baseCost: meta.baseCost,
        stackMax: meta.stackMax,
        sellable: meta.sellable !== false,
        donatable: meta.donatable !== false,
      });
    }
  }
  return slots;
}

/**
 * Top pack row: stackable goods (not tools). Matches original dual-row pack.
 * @param {Inventory} inv
 * @returns {PackSlot[]}
 */
export function listPackItemSlots(inv) {
  return listPackSlots(inv).filter((s) => !s.isTool);
}

/**
 * Bottom pack row: tools only.
 * @param {Inventory} inv
 * @returns {PackSlot[]}
 */
export function listPackToolSlots(inv) {
  return listPackSlots(inv).filter((s) => s.isTool);
}

/**
 * Dual-row pack model for HUD: items row + tools row (+ total counts for capacity UI).
 * @param {Inventory} inv
 * @returns {{ items: PackSlot[], tools: PackSlot[], itemCount: number, toolCount: number, totalStacks: number }}
 */
export function listPackRows(inv) {
  const items = listPackItemSlots(inv);
  const tools = listPackToolSlots(inv);
  return {
    items,
    tools,
    itemCount: items.length,
    toolCount: tools.length,
    totalStacks: items.length + tools.length,
  };
}

/** js/tools.js bindToolInventory sets this hook on a bound inventory (not saved: a symbol). */
const ITEM_ARRIVING = Symbol.for('groddle.itemArriving');

/**
 * @param {Partial<Inventory>} [seed]
 * @returns {Inventory}
 */
export function createInventory(seed = {}) {
  const inv = {
    apple: 0,
    milk_butterfly: 0,
    butterfly_lotion: 3,
    grain: 0,
    plank: 0,
    hatchet: 0,
    cherry: 0,
    meat: 0,
    flour: 0,
    pinch_of_salt: 3,
    bun: 0,
    sammich: 0,
  };
  return { ...inv, ...seed };
}

/**
 * @param {Inventory} inv
 * @param {string} classTsid
 * @param {number} [n=1]
 */
export function addItem(inv, classTsid, n = 1) {
  if (!ITEM_CATALOG[classTsid]) ensureItem(classTsid);
  // Per-copy state (js/tools.js bindToolInventory): the copies that left go before new ones arrive.
  if (n > 0) inv[ITEM_ARRIVING]?.(classTsid);
  if (inv[classTsid] === undefined) inv[classTsid] = 0;
  inv[classTsid] = (inv[classTsid] || 0) + n;
  return inv[classTsid];
}

/**
 * @param {Inventory} inv
 * @param {string} classTsid
 * @param {number} [n=1]
 */
export function removeItem(inv, classTsid, n = 1) {
  const have = inv[classTsid] || 0;
  if (have < n) return false;
  inv[classTsid] = have - n;
  return true;
}

/**
 * @param {Inventory} inv
 * @param {string} classTsid
 */
export function countItem(inv, classTsid) {
  return inv[classTsid] || 0;
}

/**
 * A short fingerprint of what an open panel may show from the pack: every
 * non-zero count, the currants, the whole energy and, given the tool state
 * (js/tools.js), every tool's wear. Panels that list "you have N" keep the
 * stamp they were drawn with and redraw when it changes, so they follow the
 * pack while they stay open (player report 2026-11-01: the street project
 * panel kept "you have 2" after two more were made). Wear changes without a
 * count changing (a use, a break, a repair: Austin 2026-11-01), and a panel's
 * Work or Make can hang on a working tool.
 */
export function packStamp(inv, pc = {}, toolState = null) {
  let s = '';
  for (const k in inv || {}) {
    const n = inv[k];
    if (n) s += `${k}:${n},`;
  }
  let wear = '';
  const rows = toolState?.condition;
  for (const k in rows || {}) {
    const copies = rows[k]?.copies;
    if (Array.isArray(copies) && copies.length) wear += `${k}:${copies.join('.')},`;
  }
  return `${s}|${Number(pc?.currants) || 0}|${Math.floor(Number(pc?.energy) || 0)}|${wear}`;
}

/**
 * Why a drink is refused now, or null: include/drink.js 38-42 drink_drink refuses a mood drink only
 * at full mood (metabolics_get_percentage('mood') == 100, the player's own maximum; ticket 93: not a
 * fixed 100). The pack's Drink and a Thanksgiving Day feast pile's (#723) both ask it.
 * @param {{ mood?: number }} pc
 * @param {string} classTsid
 */
export function drinkRefusal(pc, classTsid, info = getItemUseInfo(classTsid)) {
  if (info?.kind !== 'drink' || !((info.effects?.mood || 0) > 0) || (pc?.mood || 0) < moodMax(pc)) return null;
  const label = ITEM_CATALOG[classTsid]?.label || classTsid;
  return `You tried to drink ${label}, but you're already in a perfectly good mood, so then you didn't do it.`;
}

/**
 * Use an inventory item (pack verb).
 * @param {Inventory} inv
 * @param {{ energy: number, mood: number }} pc
 * @param {string} classTsid
 */
export function useItem(inv, pc, classTsid) {
  if (countItem(inv, classTsid) < 1) {
    return { ok: false, msgs: [`No ${classTsid} in pack.`] };
  }
  const info = getItemUseInfo(classTsid);
  if (!info.usable) return { ok: false, msgs: [info.reason] };
  const refused = drinkRefusal(pc, classTsid, info);
  if (refused) return { ok: false, reason: 'mood_full', msgs: [refused] };
  if (!removeItem(inv, classTsid, 1)) {
    return { ok: false, msgs: [`No ${classTsid} in pack.`] };
  }
  const effects = {};
  // G259: drink_drink and food_eat add through metabolics_add_energy / _mood
  // (items/include/drink.js 66, 88; food.js 123), which give nothing while
  // dead or (energy) Super Pooped and say so (inc_metabolics.js 40-53, 79-86).
  // The drink is still drunk either way.
  // G300: a fall is metabolics_lose_energy / _mood (drink.js 75-76, 97-98), nothing while dead.
  const addEnergy = () => {
    if (!info.effects.energy || (info.effects.energy > 0 && !metabolicGain('energy').ok)) return;
    const landed = shiftMetabolic(pc, 'energy', info.effects.energy);
    if (landed) effects.energy = landed;
  };
  const addMood = () => {
    if (!info.effects.mood || (info.effects.mood > 0 && !metabolicGain('mood').ok)) return;
    const landed = shiftMetabolic(pc, 'mood', info.effects.mood);
    if (landed) effects.mood = landed;
  };
  // G268: drink_drink adds mood first, then energy (drink.js 66, then 88), so
  // a dead drinker hears the mood line before the energy line; food_eat
  // (food.js 123) leads with energy.
  if (info.kind === 'drink') {
    addMood();
    addEnergy();
  } else {
    addEnergy();
    addMood();
  }
  // include/drink.js 108-111: stats_add_xp(count * drink_xp, false) takes the mood bonus
  // (inc_stats.js 270-271, 559-570), after the mood the drink gave.
  if (info.effects.xp > 0) {
    const xp = grantMoodXp(pc, info.effects.xp);
    if (xp) effects.xp = xp;
  }
  return { ok: true, msgs: [info.message], effects, ...(CONSUME_FLAVOUR_LINES[classTsid] ? { flavour: CONSUME_FLAVOUR_LINES[classTsid] } : {}) };
}
