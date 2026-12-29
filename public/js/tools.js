/**
 * Persistent Glitch-style tool condition and Tinkertool repairs.
 *
 * Capacities and base costs come from the generated Tiny Speck item classes.
 * Tools whose GSJS points_capacity is 0 remain intentionally wear-free.
 */

import { itemName as nameOfItem } from './item-names.js?v=02574403';
import { GAME_MODE } from './game-mode.js?v=3c344dd8';
import { repairGivesMood } from './imagination-effects.js?v=97efb054';
import { energyMax, gainMetabolic, loseEnergy } from './metabolics.js?v=48f784bf';
import { COPY_TAG_CLASSES, COPY_TAG_JSON_MAX, arrivedCopyTagOf, cleanCopyTagOf } from './copy-tags.js?v=615eefb8';

export const TOOL_CONDITION_CATALOG = Object.freeze({
  butterfly_lotion: {
    label: 'Butterfly Lotion',
    capacity: 5,
    baseCost: 10,
    repairable: false,
    source: 'butterfly_lotion.js',
  },
  watering_can: { label: 'Watering Can', capacity: 100, baseCost: 75, source: 'watering_can.js' },
  // irrigator_9000.js:16,18,25: parent watering_can, points_capacity 500, base_cost 750.
  irrigator_9000: { label: 'Irrigator 9000', capacity: 500, baseCost: 750, source: 'irrigator_9000.js' },
  hoe: { label: 'Hoe', capacity: 50, baseCost: 60, source: 'hoe.js' },
  // high_class_hoe.js:16,25: parent hoe, points_capacity 250, base_cost 600.
  high_class_hoe: { label: 'High-Class Hoe', capacity: 250, baseCost: 600, source: 'high_class_hoe.js' },
  hatchet: { label: 'Hatchet', capacity: 100, baseCost: 100, source: 'hatchet.js' },
  class_axe: { label: 'Class Axe', capacity: 300, baseCost: 900, source: 'class_axe.js' },
  pick: { label: 'Pick', capacity: 100, baseCost: 500, source: 'pick.js' },
  fancy_pick: { label: 'Fancy Pick', capacity: 200, baseCost: 1000, source: 'fancy_pick.js' },
  smelter: { label: 'Smelter', capacity: 500, baseCost: 700, source: 'smelter.js' },
  ore_grinder: { label: 'Grinder', capacity: 100, baseCost: 200, source: 'ore_grinder.js' },
  // grand_ol_grinder.js:16,25: parent ore_grinder, points_capacity 500, base_cost 2000.
  grand_ol_grinder: { label: "Grand Ol' Grinder", capacity: 500, baseCost: 2000, source: 'grand_ol_grinder.js' },
  alchemical_tongs: { label: 'Alchemical Tongs', capacity: 100, baseCost: 600, source: 'alchemical_tongs.js' },
  knife_and_board: { label: 'Knife & Board', capacity: 100, baseCost: 75, source: 'knife_and_board.js' },
  frying_pan: { label: 'Frying Pan', capacity: 100, baseCost: 125, source: 'frying_pan.js' },
  blender: { label: 'Blender', capacity: 100, baseCost: 150, source: 'blender.js' },
  tinkertool: { label: 'Tinkertool', capacity: 200, baseCost: 500, source: 'tinkertool.js' },
  // Recipe-import making tools (points_capacity / base_cost from each GSJS item).
  saucepan: { label: 'Saucepan', capacity: 100, baseCost: 200, source: 'saucepan.js' },
  mike_tyson_grill: { label: 'Famous Pugilist Grill', capacity: 100, baseCost: 175, source: 'mike_tyson_grill.js' },
  cocktail_shaker: { label: 'Cocktail Shaker', capacity: 100, baseCost: 150, source: 'cocktail_shaker.js' },
  awesome_pot: { label: 'Awesome Pot', capacity: 100, baseCost: 300, source: 'awesome_pot.js' },
  cauldron: { label: 'Cauldron', capacity: 200, baseCost: 3500, source: 'cauldron.js' },
  tincturing_kit: { label: 'Tincturing Kit', capacity: 100, baseCost: 1250, source: 'tincturing_kit.js' },
  loomer: { label: 'Loomer', capacity: 100, baseCost: 400, source: 'loomer.js' },
  construction_tool: { label: 'Construction Tool', capacity: 100, baseCost: 500, source: 'construction_tool.js' },
  crystallizer: { label: 'Crystalmalizing Chamber', capacity: 1000, baseCost: 2500, source: 'crystallizer.js' },
  // Resource-node tools (js/resource-nodes.js): tool_base points_capacity overrides.
  scraper: { label: 'Scraper', capacity: 50, baseCost: 300, source: 'scraper.js' },
  super_scraper: { label: 'Super Scraper', capacity: 250, baseCost: 2000, source: 'super_scraper.js' },
  shovel: { label: 'Shovel', capacity: 100, baseCost: 300, source: 'shovel.js' },
  ace_of_spades: { label: 'Ace of Spades', capacity: 500, baseCost: 3000, source: 'ace_of_spades.js' },
  // Fox Brushing (js/foxes.js): fox_brush overrides points_capacity to 100.
  fox_brush: { label: 'Fox Brush', capacity: 100, baseCost: 200, source: 'fox_brush.js' },
  // Teleportation Scripts (js/teleportation.js): one wear per script written.
  quill: { label: 'Quill', capacity: 100, baseCost: 400, source: 'quill.js' },
  // Spinning (spindle.js / splendid_spindle.js points_capacity).
  spindle: { label: 'Spindle', capacity: 100, baseCost: 200, source: 'spindle.js' },
  splendid_spindle: { label: 'Splendid Spindle', capacity: 500, baseCost: 2000, source: 'splendid_spindle.js' },
  // Machines (js/machines.js): the condition is the fuel tank, machine_base
  // max_fuel 200. Fuel Cells refill it; a Tinkertool cannot.
  metalmaker: { label: 'Metalmaker', capacity: 200, baseCost: 0, repairable: false, fuel: true, source: 'metalmaker.js machine_base max_fuel' },
  woodworker: { label: 'Woodworker', capacity: 200, baseCost: 0, repairable: false, fuel: true, source: 'woodworker.js machine_base max_fuel' },
  fuelmaker: { label: 'Fuelmaker', capacity: 200, baseCost: 0, repairable: false, fuel: true, source: 'fuelmaker.js machine_base max_fuel' },
  blockmaker: { label: 'Blockmaker', capacity: 200, baseCost: 0, repairable: false, fuel: true, source: 'blockmaker.js machine_base max_fuel' },
  // Not wear: what one jar holds. firefly_jar.js 25-27 initInstanceProps num_flies "0" (a new
  // jar is empty), 239-262 addFirefly and 444-451 removeFirefly change only that jar, max 7
  // (469 max_consumable), stackmax 1 (15). Held here so each jar keeps its own Fireflies and they
  // go with it wherever a tool's wear goes (bags, drops, gifts, trades, auctions, storage, the
  // site's ledger `r`). `contents`: a new copy starts at `empty`, never breaks, never wears.
  firefly_jar: { label: 'Firefly Jar', capacity: 7, baseCost: 100, repairable: false, contents: true, empty: 0, jar: true, source: 'firefly_jar.js num_flies' },
  // A Butterfly Net is a tool like any other (butterfly_net.js 16, 25, 32: base_cost 150,
  // points_capacity 100, points_remaining 100; tool_base repair).
  butterfly_net: { label: 'Butterfly Net', capacity: 100, baseCost: 150, source: 'butterfly_net.js' },
  // dusty_stick.js 25, 32: points_capacity 20, points_remaining 20; Unleash empties it (298) and
  // it comes back one point every 12 minutes (onRejuvination 336-343). No repair: it refills itself.
  // Held as contents (it never breaks, it recharges): a new stick holds 20.
  dusty_stick: { label: 'Dusty Stick', capacity: 20, baseCost: 0, repairable: false, contents: true, empty: 20, meter: 'Points', source: 'dusty_stick.js' },
  ...chargeClasses(),
  ...taggedClasses(),
});

/*
 * Per copy, as Glitch kept them per item (2026-11-04: a type-level value made a new copy inherit the
 * old one's). `charges`: uses or charges that run down and empty the copy, which then leaves the pack
 * (tool_base use(1) and apiConsume at 0 for potions; powder_base use() and apiDelete at 0 for
 * powders); a new copy holds `capacity`, never breaks and is never repaired. `meter` names what the
 * number counts. `contents` with `bits`: the Emotional Bear's upgrades (emotional_bear.js 620-641,
 * this.upgrades per bear), one bit each. `tags`: a copy's own words (a Cubimal's name, a lit
 * pumpkin's phrases, a Still's hopper and Hooch, a Draught's Giant), kept beside the copies in
 * row.tags; they move with the copy in the pack and its bags, and online with it to another player
 * (`tag` names the kind of words, js/copy-tags.js; "t" beside "r" on the wire). baseCost 0: the
 * vendor's catalog price.
 */
function chargeClasses() {
  const charge = (label, capacity, source, meter = 'Uses') =>
    ({ label, capacity, baseCost: 0, repairable: false, charges: true, meter, source });
  const potion = (cls, label, capacity) => [cls, charge(label, capacity, `${cls}.js points_remaining`)];
  const powder = (cls, label) => [cls, charge(label, 5, `${cls}.js charges (powder_base maxCharges 5)`, 'Charges')];
  return Object.fromEntries([
    // js/potions.js POTIONS (the bottles with more than one use; one-use bottles hold nothing).
    potion('potion_amorous_philtre', 'Amorous Philtre', 5),
    potion('potion_elixir_of_avarice', 'Elixir of Avarice', 5),
    // potion_favor.js 25 points_capacity 11 (its initInstanceProps 35 says 5, tool_base's default; the remake gives 11).
    ['potion_favor', { ...charge('Draught of Giant Amicability', 11, 'potion_favor.js points_capacity; favor_giant per bottle (onLoad 585-589)'), tags: true, tag: 'giant' }],
    potion('potion_keycutter_tonic', 'Keycutter Tonic', 5),
    potion('potion_animal_youth', 'Potion of Animal Youth', 3),
    potion('potion_avatar_large', 'Embiggenifying Potion', 5),
    potion('potion_avatar_small', 'De-Embiggenifying Potion', 5),
    potion('potion_trantsformation_fluid', 'Trantsformation Fluid', 3),
    potion('potion_xp', 'Draught of Wisdom', 5),
    potion('potion_rocky_regeneration_solution', 'Rocky Regeneration Solution', 3),
    // potion_rook_balm.js 25 points_capacity 5, 36 points_remaining 5: five pours a tube (rook-attack-feature).
    potion('potion_rook_balm', 'Rook Balm', 5),
    // random_kindness.js points_capacity 20, can_repair 0: online its Bestow uses a point of it (G432). Solo has no
    // Bestow and keeps it as it always was, with no meter (GAME_MODE, js/game-mode.js).
    ...(GAME_MODE === 'multiplayer' ? [['random_kindness', charge('Random Kindness', 20, 'random_kindness.js points_capacity; features/player-verbs-mp-feature.js')]] : []),
    // js/tree-poison.js POTION_USES (potion_tree_poison.js 36, potion_tree_poison_antidote.js 36).
    potion('potion_tree_poison', 'Tree Poison', 5),
    potion('potion_tree_poison_antidote', 'Tree Poison Antidote', 5),
    // js/master-garden.js POTION_USES 5 (potion_garden_*.js 36 points_remaining 5).
    potion('potion_garden_water', 'Soak-All Solution', 5),
    potion('potion_garden_plant', 'Seed-Dibber Libation', 5),
    potion('potion_garden_harvest', 'Manyharvest Cordial', 5),
    potion('potion_garden_clear', 'Liquid Super-Hoe', 5),
    potion('potion_garden_fertilize', 'Dung-Kicker Drops', 5),
    // js/powders.js POWDERS with maxCharges 5 (<powder>.js 23, 33).
    powder('sneezing_powder', 'Sneezing Powder'),
    powder('sparkle_powder', 'Sparkle Powder'),
    powder('powder_of_mild_fecundity', 'Powder of Mild Fecundity'),
    powder('powder_of_startling_fecundity', 'Powder of Startling Fecundity'),
    powder('fertilidust', 'Fertilidust'),
    powder('fertilidust_lite', 'Fertilidust Lite'),
    powder('fairly_hallowed_shrine_powder', 'Fairly Hallowed Shrine Powder'),
    powder('extremely_hallowed_shrine_powder', 'Extremely Hallowed Shrine Powder'),
    powder('juju_shoo_shoo_powder', 'Juju Shoo-Shoo Powder'),
    powder('bog_sac_powder', 'Bog Sac Powder'),
  ]);
}

function taggedClasses() {
  const tagged = (label, source, tag) => ({ label, capacity: 0, baseCost: 0, repairable: false, contents: true, empty: 0, tags: true, tag, noMeter: true, source });
  const cubimals = ['chick', 'piggy', 'butterfly', 'crab', 'batterfly', 'frog', 'firefly', 'bureaucrat', 'cactus', 'snoconevendor', 'squid', 'juju', 'smuggler', 'deimaginator', 'greeterbot', 'dustbunny', 'gwendolyn', 'unclefriendly', 'helga', 'magicrock', 'yeti', 'rube', 'rook', 'fox', 'sloth', 'emobear', 'foxranger', 'groddlestreetspirit', 'uraliastreetspirit', 'firebogstreetspirit', 'gnome', 'butler', 'craftybot', 'phantom', 'ilmenskiejones', 'trisor', 'toolvendor', 'mealvendor', 'gardeningtoolsvendor', 'maintenancebot', 'senorfunpickle', 'hellbartender', 'scionofpurple'];
  return Object.fromEntries([
    // npc_cubimal_*.js user_name per figure (npc_cubimal_chick.js 437-483, getLabel 581-583).
    ...cubimals.map((slug) => [`npc_cubimal_${slug}`, tagged('Cubimal', `npc_cubimal_${slug}.js user_name`, 'name')]),
    // pumpkin_lit_*.js this.phrases per pumpkin (380-391, at most 3).
    ...[1, 2, 3, 4, 5].map((n) => [`pumpkin_lit_${n}`, tagged('Lit Pumpkin', `pumpkin_lit_${n}.js phrases`, 'phrases')]),
    // still.js 30-31 instanceProps hooch and hopper_amount per Still; stackmax 1, so each Still lies on
    // the ground on its own with its own hopper (#285: it works there), never in one pile (ownStack).
    ['still', { ...tagged('Still', 'still.js hooch, hopper_amount', 'still'), ownStack: true }],
    // teleportation_script.js 15-19 stackmax 1, has_instance_props; destination and is_imbued per script
    // (setTarget 298-319, getLabel 254-260), which never share a stack, on the ground either (ownStack).
    ['teleportation_script', { ...tagged('Teleportation Script', 'teleportation_script.js destination, is_imbued', 'script'), ownStack: true }],
    // #891 (R63): note.js 15 stackmax 1, its contents, title and last_editor on the item itself (onInputBoxResponse
    // 228-260), so a note dropped, stored or packed keeps them. Not ownStack: stackmax 1 already keeps one to a pile,
    // and its words never go on the shared ground (js/drops-mp.js KEPT_OWN, js/copy-tags.js `note`).
    ['note', tagged('Note', 'note.js contents, title, last_editor', 'note')],
    // Lane hallbooks1203 (ours, js/books.js): a Book keeps its title and pages, each a note's words and
    // writer, on its copy (stackmax 1), so it goes whole wherever a note goes in your own keeping.
    ['book', tagged('Book', 'ours: js/books.js, pages bound from notes', 'book')],
    // Lane treehome1206 (ours, js/gazette.js): a Groddle Gazette keeps the Groddle day it was printed (a whole
    // number), so an old copy reads as old. No tradeable class: it never travels as a copy's words.
    ['groddle_gazette', tagged('Groddle Gazette', 'ours: js/gazette.js, the day it was printed', 'day')],
    // #1094: a wrapped Gift Box keeps its own id on its copy (js/gifts.js giftTag), so what is inside (the gifts
    // slice, by that id) stays the box's wherever it goes in your own keeping (a cabinet, a bag, the floor), as
    // Glitch kept it in the box itself (bag_gift_box_wrapped.js hiddenItems; bag_furniture_cabinet.js canContain
    // 437-444 took it whole). No tradeable class: it never travels as a copy's words.
    ['bag_gift_box_wrapped', tagged('Gift Box', 'bag_gift_box_wrapped.js hiddenItems; ours: the box id', 'gift')],
    // R63 (2026-12-13): glitchmas_card.js 15-19 stackmax 1, has_instance_props: which_poem, and once signed its
    // title, contents and last_editor, on the card itself (onCreate 272-285, onInputBoxResponse 287-306), so a
    // card goes anywhere with its own words and signer (js/copy-tags.js `card`, js/glitchmas-cards.js).
    ['glitchmas_card', tagged('Glitchmas Card', 'glitchmas_card.js which_poem, contents, title, last_editor', 'card')],
    // R63 (#1260): glitchmas_cracker_joke.js and _factoid.js 15-19 stackmax 1: each its own joke or fact, picked
    // once (onCreate 212-226), kept as its place in the list (js/copy-tags.js `line`).
    ['glitchmas_cracker_joke', tagged('Glitchmas Cracker Joke', 'glitchmas_cracker_joke.js contents, title (onCreate choose_one)', 'line')],
    ['glitchmas_cracker_factoid', tagged('Glitchmas Cracker Fun Fact', 'glitchmas_cracker_factoid.js contents, title (onCreate choose_one)', 'line')],
    // #1266: help_juju_bandits.js giveHint 297-301 wrote the clue's title and contents onto the Secret Juju Hint
    // (note_hint.js readNote 214-231 showed them), so a hint held kept its words. Here with the spot they lead to
    // (js/quest-rooms/juju-camp.js hintWords). No tradeable class (no_trade): never a traveling copy's words.
    ['note_hint', tagged('Secret Juju Hint', 'note_hint.js title, contents (giveHint)', 'hint')],
    // #1861: note_pole.js 15-20 stackmax 1, has_instance_props: its size, pole and sign (and the way it faces) are
    // the item's own, so a pole taken up keeps its look wherever it goes (js/copy-tags.js `pole`). `look`: its
    // words are only how it looks, so a store that keeps a count alone still takes a plain one (plainCopies).
    ['note_pole', { ...tagged('Note Pole', 'note_pole.js instanceProps size, pole, sign; dir', 'pole'), look: true }],
    // emotional_bear.js 620-641: this.upgrades per bear. Bit 1 Lips (kiss), bit 2 Moon.
    ['emotional_bear', { label: 'Emotional Bear', capacity: 3, baseCost: 0, repairable: false, contents: true, empty: 0, bits: ['kiss', 'moon'], noMeter: true, source: 'emotional_bear.js upgrades' }],
  ]);
}

/** Whether a class is a tool that wears (not charges, contents or a copy's own words): the catalog's and the job board's tools. */
export function isWearTool(classTsid) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  return Boolean(def && !def.charges && !def.tags && !def.bits && !def.jar);
}

/**
 * The wear one unit of project work takes, for the work-step line: 0 when none of the step's tools
 * wears. Tools with GSJS points_capacity 0 and display_wear 0 (focusing_orb.js 25-26, beaker,
 * spice_mill, test_tube, gassifier...) are not in the catalog and canUseTool spends nothing on
 * them, so the line names no wear for them (#366).
 */
export function workUnitWear(classIds, wear) {
  const n = points(wear);
  const list = Array.isArray(classIds) ? classIds : [classIds];
  return n > 0 && list.some((c) => isWearTool(c) && !TOOL_CONDITION_CATALOG[c].contents) ? n : 0;
}

/** A project work step's cost line (street projects, the home tower): "8 energy · 2 wear a unit", or "8 energy" with a tool that never wears. */
export function workStepCost(req) {
  const wear = workUnitWear(req.classIds?.length ? req.classIds : [req.classId], req.wear);
  return wear ? `${req.energy} energy · ${wear} wear a unit` : `${req.energy} energy`;
}

/** Whether a class's copies run down and empty (potions, powders). */
export function isChargesClass(classTsid) {
  return TOOL_CONDITION_CATALOG[classTsid]?.charges === true;
}

/** What a copy's number says in the pack menu: "Uses 3/5", "Charges 4/5", "Fireflies 2/7", wear, or null (no meter). */
export function copyMeterNote(classTsid, condition) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  // A meter a feature keeps itself (door-drink.js doorDrinkMeter, #845) names what it counts.
  if (!def && condition?.tracked && condition.meter) return `${condition.meter} ${condition.remaining}/${condition.capacity}`;
  if (!def || !condition?.tracked || def.noMeter) return null;
  if (def.jar) return `Fireflies ${condition.remaining}/${condition.capacity}`;
  if (def.charges || def.meter) return `${def.meter || 'Uses'} ${condition.remaining}/${condition.capacity}`;
  return null;
}

/** Whether a class's copies hold contents (a Firefly Jar's Fireflies), not wear. */
export function isContentsClass(classTsid) {
  return TOOL_CONDITION_CATALOG[classTsid]?.contents === true;
}

/** What a new copy of a class holds: a full meter for a tool, `empty` for contents. */
function newPoints(def) {
  return def.contents ? Math.max(0, Math.min(def.capacity, finiteInt(def.empty, 0))) : def.capacity;
}

/**
 * Tools that stand in for one another, in the order the source looks for a
 * working one.
 * - Hoes: include/garden.js:233-238 and patch.js:393-402 take a working
 *   High-Class Hoe first, then a plain Hoe (patch.js:342-347 accepts either).
 * - Watering cans: include/garden.js:125-130 and include/trants.js:117-121
 *   water with a working Irrigator 9000 first, then a Watering Can.
 * - Grinders: dullite.js:108,126 and barnacle.js:108,119 crush with either
 *   (#1352: prefer Grand Ol' Grinder over plain Grinder when both are in the pack).
 */
export const HOE_TOOLS = Object.freeze(['high_class_hoe', 'hoe']);

/**
 * Ticket 63: the tools whose pack icon turns broken (assets/sprites/icons/<class>_broken.png):
 * every tool_base item's SWF has a broken_iconic state, which the client drew for a broken
 * tool in the pack (ItemstackAnimation.as 178-186: tool_state.is_broken -> 'broken_iconic').
 * Butterfly Lotion, the Quill, the Fox Brush's own frames and the four machines have none.
 */
export const BROKEN_TOOL_ICONS = Object.freeze(new Set([
  'ace_of_spades', 'alchemical_tongs', 'awesome_pot', 'blender', 'cauldron', 'class_axe', 'cocktail_shaker',
  'construction_tool', 'crystallizer', 'fancy_pick', 'fox_brush', 'frying_pan', 'grand_ol_grinder', 'hatchet',
  'high_class_hoe', 'hoe', 'irrigator_9000', 'knife_and_board', 'loomer', 'mike_tyson_grill', 'ore_grinder',
  'pick', 'saucepan', 'scraper', 'shovel', 'smelter', 'spindle', 'splendid_spindle', 'super_scraper',
  'tincturing_kit', 'tinkertool', 'watering_can',
]));

/** The broken pack icon of a tool class, or null when it has none. */
export function brokenToolIcon(classTsid) {
  return BROKEN_TOOL_ICONS.has(classTsid) ? `assets/sprites/icons/${classTsid}_broken.webp` : null;
}
export const GRINDER_TOOLS = Object.freeze(['grand_ol_grinder', 'ore_grinder']);
export const WATERING_CAN_TOOLS = Object.freeze(['irrigator_9000', 'watering_can']);

/**
 * The first owned tool in `candidates` that can take `wear` (any owned one
 * when no condition state is given). `owned` says whether the pack holds any
 * of them, so callers can tell "no hoe" from "a broken hoe".
 * @param {object|null} state  tool condition state (createToolConditionState)
 * @param {Record<string, number>} inv
 * @param {readonly string[]} candidates
 * @param {number} [wear]
 */
export function firstWorkingTool(state, inv, candidates, wear = 1) {
  const owned = candidates.filter((id) => (Number(inv?.[id]) || 0) > 0);
  for (const id of owned) {
    if (!state || canUseTool(state, id, wear).ok) return { tool: id, owned: true, fallback: owned[0] };
  }
  return { tool: null, owned: owned.length > 0, fallback: owned[0] || null };
}

/** Rank data from catalog_skill_packages.js `tinkering`. */
export const TINKERING_RANKS = Object.freeze({
  tinkering_1: { rank: 1, repairPerSecond: 3, energyPercent: 50 },
  tinkering_2: { rank: 2, repairPerSecond: 6, energyPercent: 40 },
  tinkering_3: { rank: 3, repairPerSecond: 12, energyPercent: 40 },
  tinkering_4: { rank: 4, repairPerSecond: 18, energyPercent: 30 },
  tinkering_5: { rank: 5, repairPerSecond: 25, energyPercent: 20 },
});

function finiteInt(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.floor(number) : fallback;
}

function points(value) {
  return Math.max(1, finiteInt(value, 1));
}

export function createToolConditionState(seed = {}) {
  return normalizeToolConditionState(seed);
}

/*
 * Each tool you hold wears on its own (ticket 12). In the source wear is an
 * instance prop of each tool stack: tool_base points_remaining (pick.js 32,
 * initInstanceProps; isWorking 405-430), use() lowers only the stack in use,
 * a stack made or bought is new at its class's points_capacity, and a repair
 * is a verb on one stack (pick.js repair 120-240, tinkertool.js startRepair).
 * Which one a verb uses: the first working one in pack order
 * (players/inc_items.js items_find_working_tool 729-732 and
 * items/include/mining.js 203-204: pc.findFirst(is_tool && isWorking), and
 * bag.js findFirst 672-694 walks the pack's slots in order, a bag's contents
 * where the bag sits).
 *
 * The remake's pack is one count per class (js/inventory.js), so a class's
 * row keeps one wear value per copy held, `copies`, in pack order (the
 * Nth stack of the class as js/pack-slots.js lays the pack out, findFirst's
 * order: toolCopyPlaces). Bound to the inventory (bindToolInventory), the
 * copies follow its count: a copy that arrives is new and full (a purchase,
 * a craft, a reward), and when one leaves it is the last one, unless the
 * path that moves it says which (takeToolCopy, receiveToolCopy carry a
 * given, dropped or traded tool's own wear). `remaining` and `broken` on
 * the row repeat the copy in use, for readers of older saves.
 *
 * Saves from before (one shared value per class): that value stays with
 * the first copy, the one that was in use, and any other copy held starts
 * full (the shared value was only ever charged once per use, so it is one
 * tool's wear; a pick bought on top of a worn one was charged that wear).
 */

/** The inventory a state's copies follow (not saved: a hidden property). */
export function bindToolInventory(state, inv) {
  if (!state || typeof state !== 'object') return state;
  Object.defineProperty(state, 'inv', { value: inv || null, writable: true, configurable: true, enumerable: false });
  // js/inventory.js addItem asks before more of a class arrive: the copies that left go first.
  if (inv && typeof inv === 'object') {
    Object.defineProperty(inv, ITEM_ARRIVING, { value: (cls) => syncToolCopies(state, cls), writable: true, configurable: true, enumerable: false });
  }
  return state;
}

/** The hook js/inventory.js addItem calls (Symbol.for, so neither module imports the other). */
export const ITEM_ARRIVING = Symbol.for('groddle.itemArriving');

/** A copy's points, clamped to the class's capacity; none given (null: the site's "new") is new (full, or an empty jar). */
function clampPoints(def, value) {
  if (value == null || value === '') return newPoints(def);
  // A potion or powder held always has a use left: an empty one has already left the pack.
  return Math.max(def.charges ? 1 : 0, Math.min(def.capacity, finiteInt(value, newPoints(def))));
}

/** A copy's own words, JSON-safe and small (a name, phrases, a Still's contents, a note), else null. */
function cleanTag(value) {
  if (value == null) return null;
  try {
    const text = JSON.stringify(value);
    return text && text.length <= COPY_TAG_JSON_MAX ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

/** Keep row.tags beside row.copies (tagged classes only): same length, null for a copy with none. */
function alignTags(row, def) {
  if (!def.tags) {
    delete row.tags;
    return row;
  }
  if (!Array.isArray(row.tags)) row.tags = [];
  if (row.tags.length > row.copies.length) row.tags.length = row.copies.length;
  while (row.tags.length < row.copies.length) row.tags.push(null);
  return row;
}

function heldCount(state, classTsid) {
  const inv = state?.inv;
  if (!inv) return null;
  const n = Number(inv[classTsid]);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

/**
 * #972 (Austin's ruling 2026-12-04; Glitch took the first copy that could take the whole wear,
 * findFirst isWorking(wear), and refused a copy short of it): a tool that wears is used most worn
 * first. The copy a verb takes when the player names none is the most worn copy with any wear left
 * (the first of equals in pack order), and a use that costs more than that copy has left still
 * happens and breaks it (canUseTool, useToolCondition). Fuel tanks, charges and contents keep
 * Glitch's rule: those run out, they don't break.
 */
export function wearsMostWornFirst(classTsid) {
  const def = typeof classTsid === 'string' ? TOOL_CONDITION_CATALOG[classTsid] : classTsid;
  return Boolean(def && !def.contents && !def.charges && !def.fuel);
}

/** The copy in use: a wear tool's most worn working copy (#972); else the first that can take `wear` (findFirst isWorking); else the first. */
function inUseIndex(copies, wear = 1, def = null) {
  if (wearsMostWornFirst(def)) {
    let at = -1;
    for (let i = 0; i < copies.length; i += 1) {
      if (copies[i] > 0 && (at < 0 || copies[i] < copies[at])) at = i;
    }
    return at >= 0 ? at : 0;
  }
  const cost = points(wear);
  const at = copies.findIndex((r) => r >= cost);
  return at >= 0 ? at : 0;
}

/** #972: the copy of a wear tool a verb takes when the player names none (its place in pack order), or -1 when every copy is broken. */
export function toolCopyInUse(state, classTsid) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def) return -1;
  const row = ensureToolCondition(state, classTsid);
  if (!row?.copies.length) return -1;
  const at = inUseIndex(row.copies, 1, def);
  return row.copies[at] > 0 || def.contents ? at : -1;
}

/** Repeat the copy in use on the row (older readers, and break events). */
function settleRow(row, def) {
  alignTags(row, def);
  const copies = row.copies;
  const r = copies.length ? copies[def.contents ? 0 : inUseIndex(copies, 1, def)] : newPoints(def);
  row.remaining = r;
  row.broken = !def.contents && r <= 0;
  return row;
}

export function normalizeToolConditionState(seed = {}) {
  const source = seed?.condition && typeof seed.condition === 'object' ? seed.condition : {};
  const condition = {};
  for (const [classTsid, def] of Object.entries(TOOL_CONDITION_CATALOG)) {
    const row = source[classTsid];
    if (!row || typeof row !== 'object') continue;
    // An older save's one value per class becomes the first copy's (see above).
    const copies = Array.isArray(row.copies)
      ? row.copies.map((r) => clampPoints(def, r))
      : [row.broken === true ? 0 : clampPoints(def, row.remaining)];
    condition[classTsid] = settleRow({
      copies,
      ...(def.tags ? { tags: (Array.isArray(row.tags) ? row.tags : []).slice(0, copies.length).map(cleanTag) } : {}),
      remaining: newPoints(def),
      broken: false,
      uses: Math.max(0, finiteInt(row.uses, 0)),
      repairs: Math.max(0, finiteInt(row.repairs, 0)),
    }, def);
  }
  return {
    condition,
    totalUses: Math.max(0, finiteInt(seed?.totalUses, 0)),
    totalBreaks: Math.max(0, finiteInt(seed?.totalBreaks, 0)),
    totalRepairs: Math.max(0, finiteInt(seed?.totalRepairs, 0)),
  };
}

/**
 * Return a class's stable mutable row, its copies in step with the inventory
 * (when bound): new copies full, the last ones gone. Unbound (a machine's own
 * tank, tests), a row always has at least one copy.
 */
export function ensureToolCondition(state, classTsid) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def || !state) return null;
  if (!state.condition || typeof state.condition !== 'object') state.condition = {};
  let row = state.condition[classTsid];
  if (!row) {
    row = { copies: [], remaining: newPoints(def), broken: false, uses: 0, repairs: 0 };
    state.condition[classTsid] = row;
  }
  if (!Array.isArray(row.copies)) {
    row.copies = [row.broken === true ? 0 : clampPoints(def, row.remaining)];
  }
  const held = heldCount(state, classTsid);
  const want = held == null ? Math.max(1, row.copies.length) : held;
  if (row.copies.length > want) row.copies.length = want;
  while (row.copies.length < want) row.copies.push(newPoints(def));
  return settleRow(row, def);
}

/**
 * Bring every row's copies in step with the pack now (ticket 12 follow-up, 2026-11-04: a Fancy
 * Pick dropped broken and then bought again "came pre-broken"). The copies used to follow the
 * count only when a tool was next looked at, so a tool that left and a new one that arrived
 * before then (a drop and a purchase, or a save in between) were the same copy to them, and the
 * new one took the old one's wear. game.js calls this every frame, before a save and after a
 * load, and addItem calls it for a class just before more of it arrive (ITEM_ARRIVING), so a
 * copy that left is gone before a new one comes. Rows are never created here.
 */
export function syncToolCopies(state, classTsid = null) {
  if (!state?.condition || !state.inv) return state;
  const rows = classTsid ? [classTsid] : Object.keys(state.condition);
  for (const cls of rows) {
    const row = state.condition[cls];
    if (!row || !TOOL_CONDITION_CATALOG[cls]) continue;
    const held = heldCount(state, cls);
    if (!Array.isArray(row.copies) || row.copies.length !== held) ensureToolCondition(state, cls);
  }
  return state;
}

/** Every copy's wear, in pack order (what each tool slot shows). */
export function toolCopies(state, classTsid) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def) return [];
  const row = ensureToolCondition(state, classTsid);
  return row.copies.map((r) => ({ remaining: r, capacity: def.capacity, percent: def.capacity ? r / def.capacity : 1, broken: !def.contents && r <= 0 }));
}

function copyIndexFor(row, opts, wear = 1, def = null) {
  const n = Number(opts?.copy);
  if (Number.isInteger(n) && n >= 0 && n < row.copies.length) return n;
  return inUseIndex(row.copies, wear, def);
}

/**
 * One tool's condition: the copy `opts.copy` (its place in pack order), else
 * the one a verb would use now (a wear tool's most worn working copy, #972; else the first that
 * can take `opts.wear`, 1 by default; `opts.exact`: the first that can take all of it).
 */
export function getToolCondition(state, classTsid, opts = {}) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def) {
    return {
      classTsid,
      label: nameOfItem(classTsid),
      tracked: false,
      remaining: 0,
      capacity: 0,
      percent: 1,
      broken: false,
      needsRepair: false,
      repairable: false,
    };
  }
  const row = ensureToolCondition(state, classTsid);
  const copy = row?.copies.length ? copyIndexFor(row, opts, opts?.wear, opts?.exact ? null : def) : -1;
  const remaining = copy >= 0 ? Math.max(0, Math.min(def.capacity, Number(row.copies[copy]) || 0)) : newPoints(def);
  return {
    classTsid,
    label: def.label,
    tracked: true,
    copy,
    copies: row?.copies.length || 0,
    remaining,
    capacity: def.capacity,
    percent: def.capacity ? remaining / def.capacity : 1,
    broken: !def.contents && remaining <= 0,
    needsRepair: !def.contents && !def.charges && remaining < def.capacity,
    repairable: def.repairable !== false,
    ...(def.contents ? { contents: true } : {}),
    ...(def.charges ? { charges: true } : {}),
    ...(def.noMeter ? { noMeter: true } : {}),
    uses: row?.uses || 0,
    repairs: row?.repairs || 0,
  };
}

/**
 * Whether a copy can take `wear`: the copy in use (inUseIndex), or `opts.copy`. A wear tool with
 * any wear left can (#972: the last use is free and breaks it), unless `opts.exact` asks whether
 * one copy holds all of it (a spin, smelt or crush batch, #507).
 */
export function canUseTool(state, classTsid, wear = 1, opts = {}) {
  const condition = getToolCondition(state, classTsid, { ...opts, wear });
  // Contents (a jar's Fireflies) never wear: a jar is always usable as a jar.
  if (!condition.tracked || condition.contents) return { ok: true, condition, wear: 0 };
  const cost = points(wear);
  const freeLast = !opts?.exact && wearsMostWornFirst(classTsid);
  if (condition.broken || (!freeLast && condition.remaining < cost)) {
    return {
      ok: false,
      reason: 'broken_tool',
      condition,
      wear: cost,
      msg: TOOL_CONDITION_CATALOG[classTsid]?.fuel
        ? "That machine doesn't have enough fuel left."
        : TOOL_CONDITION_CATALOG[classTsid]?.charges
          ? `This ${condition.label} is empty.`
          : `This ${condition.label} has become broken, and must be repaired.`,
    };
  }
  return { ok: true, condition, wear: cost };
}

/**
 * Spend condition only after the associated gameplay mutation is known to succeed.
 * Only the copy in use wears (tool_base use(): its own points_remaining).
 */
/** I699: who is told, after the wear, that a tool of `state` was used (one listener: js/features/big-toolbox-feature.js). */
let toolWorn = null;
export function listenForTools(fn) {
  toolWorn = typeof fn === 'function' ? fn : null;
}
/** Who is told when a wear transition breaks a tool of `state` (game.js plays TOOL_BREAKS). */
let toolBroken = null;
export function listenForToolBreaks(fn) {
  toolBroken = typeof fn === 'function' ? fn : null;
}

export function useToolCondition(state, classTsid, wear = 1, opts = {}) {
  const check = canUseTool(state, classTsid, wear, opts);
  if (!check.ok || !check.condition.tracked || check.condition.contents) return check;
  const row = ensureToolCondition(state, classTsid);
  const def = TOOL_CONDITION_CATALOG[classTsid];
  const at = check.condition.copy;
  const before = row.copies[at];
  const wasBroken = before <= 0;
  row.copies[at] = Math.max(0, before - check.wear);
  row.uses = (row.uses || 0) + check.wear;
  state.totalUses = (state.totalUses || 0) + check.wear;
  const nowBroken = row.copies[at] <= 0;
  settleRow(row, def);
  const broke = !wasBroken && nowBroken;
  if (broke) {
    state.totalBreaks = (state.totalBreaks || 0) + 1;
    toolBroken?.(state, classTsid, { copy: at, fuel: Boolean(def?.fuel), charges: Boolean(def?.charges) });
  }
  toolWorn?.(state, classTsid);
  return {
    ok: true,
    classTsid,
    copy: at,
    wear: check.wear,
    remaining: row.copies[at],
    capacity: check.condition.capacity,
    broke,
    msg: broke
      ? TOOL_CONDITION_CATALOG[classTsid]?.fuel
        ? `Your ${check.condition.label} is out of fuel. Refuel it with Fuel Cells.`
        : `Ooops! You done broke your ${check.condition.label}.`
      : '',
  };
}

/**
 * The wear a copy leaving the pack takes with it (a gift, a trade, a drop, an
 * auction): the last copy, unless `copy` says which. Call it while the copy is
 * still held; with `take`, that copy is the one that goes when the count drops.
 */
export function takeToolCopy(state, classTsid, { copy, take = true } = {}) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def) return null;
  const row = ensureToolCondition(state, classTsid);
  if (!row.copies.length) return newPoints(def);
  const n = Number(copy);
  const at = Number.isInteger(n) && n >= 0 && n < row.copies.length ? n : row.copies.length - 1;
  const r = row.copies[at];
  if (take && at !== row.copies.length - 1) {
    // The count drops next: move this copy last so it is the one that goes (its own words with it).
    row.copies.splice(at, 1);
    row.copies.push(r);
    if (def.tags) {
      alignTags(row, def);
      const [t] = row.tags.splice(at, 1);
      row.tags.push(t ?? null);
    }
    settleRow(row, def);
  }
  return r;
}

/**
 * #1864 / #1957: return the per-copy tags (e.g. Giant for Draught of Giant Amicability) of the
 * first `n` untouched (full-charge) copies that `takeFullChargeCopies` will move out. Returns
 * `null` for untagged potions or when no copy carries a tag.
 */
export function fullChargeCopyTags(state, classTsid, n = 1) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def || !def.charges || def.tag !== 'giant' || !state) return null;
  const row = ensureToolCondition(state, classTsid);
  const want = Math.max(0, Math.floor(Number(n) || 0));
  if (!row || !row.copies.length || want <= 0) return null;
  alignTags(row, def);
  const tags = [];
  for (let i = 0; i < row.copies.length && tags.length < want; i += 1) {
    if (row.copies[i] >= def.capacity) tags.push(row.tags[i] ?? null);
  }
  return tags.length && tags.some((t) => t != null) ? tags : null;
}

/**
 * #1864 / #1957: move up to `n` untouched (full-charge) copies to the end of `row.copies` so the next
 * inventory removal drops full bottles instead of partially-used ones (preventing a free refill
 * when stocking full potions in a Group Hall Shop Box while holding a partially-used bottle).
 * Moves parallel `row.tags` in lockstep for giant-tagged potions (`potion_favor`).
 * Scans oldest-first so any prefix `0..moved` matches `fullChargeCopyTags(state, classTsid, n)`.
 * Returns how many full copies were queued to leave.
 */
export function takeFullChargeCopies(state, classTsid, n = 1) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def || !def.charges || (def.tags && def.tag !== 'giant') || !state) return 0;
  const row = ensureToolCondition(state, classTsid);
  const want = Math.max(0, Math.floor(Number(n) || 0));
  if (!row || !row.copies.length || want <= 0) return 0;
  if (def.tags) alignTags(row, def);
  const kept = [];
  const leaving = [];
  const keptTags = [];
  const leavingTags = [];
  for (let i = 0; i < row.copies.length; i += 1) {
    if (leaving.length < want && row.copies[i] >= def.capacity) {
      leaving.push(row.copies[i]);
      if (def.tags) leavingTags.push(row.tags[i] ?? null);
    } else {
      kept.push(row.copies[i]);
      if (def.tags) keptTags.push(row.tags[i] ?? null);
    }
  }
  if (!leaving.length) return 0;
  row.copies = [...kept, ...leaving];
  if (def.tags) row.tags = [...keptTags, ...leavingTags];
  settleRow(row, def);
  return leaving.length;
}

/**
 * #2015 (Austin 2026-12-28 Option A): move up to `n` brand-new (full-condition) copies of a wear
 * tool to the end of `row.copies` so the next inventory removal drops unused tools into a Group
 * Hall Shop Box while keeping worn copies in the player's pack.
 */
export function takeFullWearCopies(state, classTsid, n = 1) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def || def.charges || def.contents || def.tags || !state) return 0;
  const row = ensureToolCondition(state, classTsid);
  const want = Math.max(0, Math.floor(Number(n) || 0));
  if (!row || !row.copies.length || want <= 0) return 0;
  const kept = [];
  const leaving = [];
  for (let i = 0; i < row.copies.length; i += 1) {
    if (leaving.length < want && row.copies[i] >= def.capacity) leaving.push(row.copies[i]);
    else kept.push(row.copies[i]);
  }
  if (!leaving.length) return 0;
  row.copies = [...kept, ...leaving];
  settleRow(row, def);
  return leaving.length;
}

/**
 * The wear a hand-over of `n` tools carries (a gift, a trade, an auction: one
 * value per class on the wire): the most worn of the `n` that will leave (the
 * last ones), so a tool passed between characters is never mended by it.
 */
export function leavingToolWear(state, classTsid, n = 1) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def) return null;
  const row = ensureToolCondition(state, classTsid);
  const k = Math.max(1, Math.floor(Number(n) || 1));
  const leaving = row.copies.slice(Math.max(0, row.copies.length - k));
  if (!leaving.length) return newPoints(def);
  return def.contents ? Math.max(...leaving) : Math.min(...leaving);
}

/**
 * Copies that just arrived with their own wear (a dropped, given, traded or
 * auctioned tool): the newest `n` (the last ones; the count already went up) take it.
 * `tag`: the words one copy came with (n 1; js/copy-tags.js checks them again here), else none.
 */
export function receiveToolCopy(state, classTsid, remaining, n = 1, tag = null) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def) return null;
  const row = ensureToolCondition(state, classTsid);
  if (!row.copies.length) return null;
  const k = Math.min(row.copies.length, Math.max(1, Math.floor(Number(n) || 1)));
  for (let i = row.copies.length - k; i < row.copies.length; i += 1) row.copies[i] = clampPoints(def, remaining);
  alignTags(row, def);
  if (def.tags) for (let i = row.copies.length - k; i < row.copies.length; i += 1) row.tags[i] = null;
  if (def.tags && k === 1 && tag != null) row.tags[row.copies.length - 1] = arrivedCopyTag(classTsid, tag);
  settleRow(row, def);
  return getToolCondition(state, classTsid, { copy: row.copies.length - 1 });
}

/** The kind of words a class's copies keep and carry ('' for none): name, phrases, giant, still. */
export function copyTagKind(classTsid) {
  return TOOL_CONDITION_CATALOG[classTsid]?.tag || COPY_TAG_CLASSES[classTsid] || '';
}

/** A class whose words are only how a copy looks (a Note Pole): one with none is an ordinary item. */
export function keepsOnlyLook(classTsid) {
  return Boolean(TOOL_CONDITION_CATALOG[classTsid]?.look);
}

/**
 * #1861 (ours): how many held copies of a `look` class have no look of their own: what a store that keeps
 * only a count (a group cabinet, a hall's shop box) may take, so no look is lost there.
 */
export function plainCopies(state, classTsid) {
  return keepsOnlyLook(classTsid) && state ? copyTags(state, classTsid).filter((t) => t == null).length : 0;
}

/** ... and those plain copies leave: up to `n` of them move last, so the count going down takes them. */
export function plainCopiesLast(state, classTsid, n = 1) {
  if (!keepsOnlyLook(classTsid) || !state) return 0;
  const plain = copyTags(state, classTsid).flatMap((t, i) => (t == null ? [i] : []));
  return pickToolCopies(state, classTsid, plain.slice(-Math.max(1, Math.floor(Number(n) || 1)))).length;
}

/** A class whose copies never lie in one pile, each its own on the ground as in the pack (stackmax 1 with words of its own). */
export function keepsOwnStack(classTsid) {
  return Boolean(TOOL_CONDITION_CATALOG[classTsid]?.ownStack);
}

/** A copy's words as they may travel (js/copy-tags.js rules), or null. */
export function cleanCopyTag(classTsid, value, opts = {}) {
  const kind = copyTagKind(classTsid);
  return kind ? cleanCopyTagOf(kind, value, opts) : null;
}

/**
 * A copy's words as they arrive from another player, as the pack keeps them: checked as cleanCopyTag
 * does, and a note's (R63) as the pack's own notes keep theirs (js/copy-tags.js noteArrivedWords).
 */
export function arrivedCopyTag(classTsid, value, opts = {}) {
  const kind = copyTagKind(classTsid);
  return kind ? arrivedCopyTagOf(kind, value, opts) : null;
}

/**
 * The words one copy leaving the pack takes with it, as they may travel ("t"): `copy` (its place in
 * pack order) when it names one, else the last (the one the count going down takes). Only one copy
 * at a time carries words (n 1); null for none.
 */
export function leavingCopyTag(state, classTsid, n = 1, copy = null) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def?.tags || Math.floor(Number(n) || 0) !== 1) return null;
  const row = ensureToolCondition(state, classTsid);
  if (!row.copies.length) return null;
  const c = Number(copy);
  const at = copy != null && Number.isInteger(c) && c >= 0 && c < row.copies.length ? c : row.copies.length - 1;
  return cleanCopyTag(classTsid, row.tags[at] ?? null);
}

/**
 * #922: the points of the last `n` copies of a class held, oldest first: the ones a count going down
 * takes (the dragged copy is moved last first: js/drag-stack.js takeDragged). [] for a class with none.
 */
export function lastCopyPoints(state, classTsid, n = 1) {
  if (!TOOL_CONDITION_CATALOG[classTsid] || !state) return [];
  const k = Math.max(0, Math.floor(Number(n) || 0));
  return k ? ensureToolCondition(state, classTsid).copies.slice(-k) : [];
}

/**
 * Copies that came one to a slot, each with its own wear and words (a trade's slots of a class
 * that holds its words): the newest list.length copies, in order, take [{ r, t }].
 */
export function receiveToolCopies(state, classTsid, list = []) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def || !Array.isArray(list) || !list.length) return false;
  const row = ensureToolCondition(state, classTsid);
  const k = Math.min(row.copies.length, list.length);
  if (!k) return false;
  alignTags(row, def);
  const from = row.copies.length - k;
  for (let i = 0; i < k; i += 1) {
    const it = list[list.length - k + i] || {};
    row.copies[from + i] = clampPoints(def, it.r ?? null);
    if (def.tags) row.tags[from + i] = it.t == null ? null : arrivedCopyTag(classTsid, it.t);
  }
  settleRow(row, def);
  return true;
}

/**
 * A bag about to leave the pack with tools in it (bags-feature packTakeBag): the
 * copies at `ranks` (their places in pack order, js/pack-slots.js unitPlaces) move
 * last, in order, so the count going down takes exactly those. Returns their points.
 */
export function pickToolCopies(state, classTsid, ranks = []) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def) return [];
  const row = ensureToolCondition(state, classTsid);
  const set = new Set(ranks.filter((r) => Number.isInteger(r) && r >= 0 && r < row.copies.length));
  const out = row.copies.filter((_, i) => set.has(i));
  row.copies = [...row.copies.filter((_, i) => !set.has(i)), ...out];
  if (def.tags) {
    alignTags(row, def);
    const tags = row.tags.filter((_, i) => set.has(i));
    row.tags = [...row.tags.filter((_, i) => !set.has(i)), ...tags];
    // The words ride along beside the points (bags-feature keeps them with the bag's contents).
    Object.defineProperty(out, 'tags', { value: tags, enumerable: false });
  }
  settleRow(row, def);
  return out;
}

/**
 * Tools that came back into the pack inside a bag (bags-feature packGiveBag): the
 * newest copies (the count already went up) take `points` (null: full) and move to
 * `ranks`, their places in pack order, ascending.
 */
export function placeToolCopies(state, classTsid, ranks = [], points = [], tags = []) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def) return false;
  const row = ensureToolCondition(state, classTsid);
  const k = Math.min(ranks.length, row.copies.length);
  if (!k) return false;
  alignTags(row, def);
  const fresh = row.copies.splice(row.copies.length - k, k).map((r, i) => (points[i] === undefined ? r : clampPoints(def, points[i])));
  const freshTags = def.tags ? row.tags.splice(row.tags.length - k, k).map((t, i) => cleanTag(tags?.[i] ?? t)) : [];
  const order = ranks.slice(0, k).map((r, i) => [r, fresh[i], freshTags[i] ?? null]).sort((a, b) => a[0] - b[0]);
  for (const [r, v, t] of order) {
    const at = Math.max(0, Math.min(row.copies.length, r));
    row.copies.splice(at, 0, v);
    if (def.tags) row.tags.splice(at, 0, t);
  }
  settleRow(row, def);
  return true;
}

/** A drag moved a class's copy from one place in pack order to another (bags-feature packMove). */
export function moveToolCopy(state, classTsid, from, to) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def) return false;
  const row = ensureToolCondition(state, classTsid);
  const n = row.copies.length;
  if (!(from >= 0 && from < n && to >= 0 && to < n) || from === to) return false;
  const [r] = row.copies.splice(from, 1);
  row.copies.splice(to, 0, r);
  if (def.tags) {
    alignTags(row, def);
    const [t] = row.tags.splice(from, 1);
    row.tags.splice(to, 0, t ?? null);
  }
  settleRow(row, def);
  return true;
}

/** How many copies of a class are broken now (break events, js/quest-offers.js toolBreakEvents). */
export function brokenToolCopies(row, classTsid = null) {
  // A Firefly Jar never breaks (an empty one is just empty), nor does a potion or a powder (an empty one is gone).
  if (classTsid && (TOOL_CONDITION_CATALOG[classTsid]?.contents || TOOL_CONDITION_CATALOG[classTsid]?.charges)) return 0;
  if (Array.isArray(row?.copies)) return row.copies.filter((r) => Number(r) <= 0).length;
  return row?.broken === true || Number(row?.remaining) <= 0 ? 1 : 0;
}

export function highestTinkeringRank(learned = []) {
  const set = new Set(Array.isArray(learned) ? learned : []);
  return Object.entries(TINKERING_RANKS)
    .filter(([classTsid]) => set.has(classTsid))
    .map(([, def]) => def)
    .sort((a, b) => b.rank - a.rank)[0] || null;
}

/** Official repair rate/energy math, with the visible wait demo-scaled for this single-player spike. */
export function quoteToolRepair(state, classTsid, learned = [], opts = {}) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  // A repair is a verb on one tool (pick.js repair 120-240): `opts.copy`, else the first that needs one.
  const condition = getToolCondition(state, classTsid, { copy: repairCopyIndex(state, classTsid, opts) });
  if (!def || !condition.tracked) return { ok: false, reason: 'not_repairable', condition };
  if (def.repairable === false) return { ok: false, reason: 'not_repairable', condition };
  if (!condition.needsRepair) return { ok: false, reason: 'full', condition };
  const tinkering = highestTinkeringRank(learned);
  if (!tinkering) return { ok: false, reason: 'skill', condition };
  // A Tinkertool fixing itself needs Tinkering III; one dropped onto another (opts.by, G794) is
  // repaired by that one and needs Tinkering I, as any tool does (tinkertool.js repair conditions
  // 214-223: the drop_stack branch asks for tinkering_1).
  if (classTsid === 'tinkertool' && !repairsOther(classTsid, condition.copy, opts) && tinkering.rank < 3) {
    return { ok: false, reason: 'self_skill', condition, tinkering };
  }
  const missing = condition.capacity - condition.remaining;
  const rawSeconds = Math.ceil(missing / tinkering.repairPerSecond);
  const durationSeconds = Math.max(2, rawSeconds);
  const evenSeconds = durationSeconds % 2 ? durationSeconds + 1 : durationSeconds;
  const energyPerTwoTicks = Math.round(
    (tinkering.energyPercent / 100) * (def.baseCost / def.capacity) * tinkering.repairPerSecond
  );
  const energy = Math.max(1, Math.ceil(evenSeconds * (energyPerTwoTicks / 2)));
  return {
    ok: true,
    classTsid,
    condition,
    tinkering,
    missing,
    durationSeconds,
    durationMs: repairDurationMs(durationSeconds),
    // The full repair's energy (tinkertool.js tooltip: "The full repair takes $total_energy energy").
    energy,
    energyPerTwoTicks: Math.max(1, energyPerTwoTicks),
    tinkertoolWear: rawSeconds,
  };
}

/**
 * Why a repair can't start for energy, with the numbers (ticket 12 follow-up, 2026-11-04: "the
 * message was not informative enough (turns out my Energy Tank wasn't big enough)"). The source's
 * line is pick.js 194-196: a repair needs more than its two-tick cost plus one
 * (getEnergyPerTwoTicksRepair + 1); its words stay first, the numbers follow.
 */
export function repairEnergyRefusal(quote, pc) {
  const need = Math.max(1, Number(quote?.energyPerTwoTicks) || 1) + 1;
  const have = Math.max(0, Math.floor(Number(pc?.energy) || 0));
  const tank = energyMax(pc);
  const base = "You don't have enough energy to repair this.";
  if (tank <= need) return `${base} A repair needs more than ${need} energy, and your energy tank holds only ${tank}.`;
  return `${base} A repair needs more than ${need} energy, and you have ${have}.`;
}

/**
 * Why no Tinkertool can do a repair (pick.js repair conditions 168-175: a working one, isWorking,
 * is one with a point left). A Tinkertool repairs itself, so this is only ever another tool's.
 */
export function tinkertoolRefusal() {
  return 'You need a Tinkertool to repair this.';
}

/**
 * The Tinkertool that does a repair: a Tinkertool repairs itself (pick.js repair handler 302-306:
 * `tinkertool = this`, even a broken one, with Tinkering III), any other tool takes the first
 * working Tinkertool in pack order (findFirst isWorking, 297-299; here the most worn working one, #972).
 * Returns { self, copy, points } or null when there is none.
 */
export function repairingTinkertool(state, classTsid, quote = null, opts = {}) {
  // G794: a drop names the Tinkertool that does it (opts.by, its place in pack order).
  if (Number.isInteger(opts?.by) && opts.by >= 0 && repairsOther(classTsid, quote?.condition?.copy, opts)) {
    if (!state || (state.inv && heldCount(state, 'tinkertool') < 1)) return null;
    const by = toolCopies(state, 'tinkertool')[opts.by];
    return by && by.remaining >= 1 ? { self: false, copy: opts.by, points: by.remaining } : null;
  }
  if (classTsid === 'tinkertool') {
    const c = quote?.condition || getToolCondition(state, 'tinkertool');
    return { self: true, copy: c.copy, points: c.remaining };
  }
  if (!state || (state.inv && heldCount(state, 'tinkertool') < 1)) return null;
  // #972: the most worn working Tinkertool (Glitch: the first working one in pack order).
  const at = toolCopyInUse(state, 'tinkertool');
  return at >= 0 ? { self: false, copy: at, points: toolCopies(state, 'tinkertool')[at].remaining } : null;
}

/**
 * The Repair row's tip: the full repair's energy and time (tinkertool.js tooltip), how far the
 * energy you have now takes it, and when the full repair needs more than your energy tank holds,
 * that it takes more than one repair (each keeps what it fixed, tinkertool.js onTick 405-445).
 */
export function repairTip(quote, plan, pc) {
  if (!quote?.ok) return 'Repair with your Tinkertool';
  const full = `The full repair takes ${quote.energy} energy and ${quote.durationSeconds} seconds`;
  const tank = energyMax(pc);
  const more = quote.energy > tank ? `, more than your energy tank holds (${tank}), so it takes more than one repair` : '';
  if (plan?.ok && !plan.full) {
    const pct = Math.floor(((quote.condition.remaining + plan.points) / quote.condition.capacity) * 100);
    return `Your energy repairs it to ${pct}% (${full.charAt(0).toLowerCase()}${full.slice(1)}${more})`;
  }
  return `${full}${more}`;
}

/** How long the remake shows a repair of `seconds` source ticks. */
function repairDurationMs(seconds) {
  return Math.max(900, Math.min(8000, seconds * 180));
}

/**
 * One second of a repair (tinkertool.js onTick 405-455), on plain numbers: `s` holds the energy `e`, the two-tick
 * `cost`, the tool's points `have` of `cap`, the rank's `perTick`, the points left in the Tinkertool doing it
 * (`tink`; `self`: the tool is that Tinkertool) and what the repair has come to (`t`, `ticks`, `spent`, `broke`).
 * Returns { used (the Tinkertool wore a point), paid (energy), end }.
 */
function repairTick(s) {
  let missing = null;
  let used = false;
  let paid = 0;
  s.t += 1;
  if (s.e > s.cost) {
    s.have = Math.min(s.cap, s.have + s.perTick);
    missing = s.cap - s.have;
    // this.use(): one point, if the Tinkertool has one (tool_base use 583-600).
    if (s.self && s.have >= 1) {
      s.have -= 1;
      used = true;
      if (s.have <= 0) s.broke = true;
    } else if (!s.self && s.tink >= 1) {
      s.tink -= 1;
      used = true;
      if (s.tink <= 0) s.broke = true;
    }
    if (used) s.ticks += 1;
  }
  if (s.t % 2 === 1) {
    if (s.e <= s.cost) return { used, paid, end: true };
    s.e -= s.cost;
    s.spent += s.cost;
    paid = s.cost;
  }
  return { used, paid, end: missing === 0 || s.e <= s.cost || (s.self ? s.have : s.tink) < 1 };
}

/**
 * PURE: how far a repair gets (tinkertool.js onTick 405-455). Each one-second tick, while energy is
 * above the two-tick cost, repairs the rank's points and wears the Tinkertool doing it one point
 * (this.use()); every other tick pays that cost; the repair ends when energy is at or under it,
 * when the tool is whole, or when the Tinkertool breaks (!isWorking), keeping what it fixed.
 * opts.tinkertool: the points left in the Tinkertool doing it (none given: enough); opts.self: a
 * Tinkertool repairing itself, whose own points rise and wear in the same tick (so a whole one
 * ends one short of full, as the source's did). The verb needs more than the cost plus one to
 * start (repair conditions, pick.js 193-196).
 * Returns { ok, points (the repaired tool's change), energy (spent), ticks (that repaired: the
 * Tinkertool's wear), full, broke (the Tinkertool broke), durationMs }.
 */
export function toolRepairPlan(quote, energy, opts = {}) {
  if (!quote?.ok) return { ok: false, reason: quote?.reason || 'quote', points: 0, energy: 0, ticks: 0, full: false };
  const cost = Math.max(1, Number(quote.energyPerTwoTicks) || 1);
  const e = Math.max(0, Number(energy) || 0);
  if (e <= cost + 1) return { ok: false, reason: 'energy', points: 0, energy: 0, ticks: 0, full: false };
  const cap = Number(quote.condition.capacity) || 0;
  const start = Math.max(0, Number(quote.condition.remaining) || 0);
  const s = {
    e,
    cost,
    cap,
    have: start,
    perTick: quote.tinkering.repairPerSecond,
    self: opts.self === true,
    tink: Number.isFinite(Number(opts.tinkertool)) ? Math.max(0, Number(opts.tinkertool)) : Infinity,
    t: 0,
    ticks: 0,
    spent: 0,
    broke: false,
  };
  while (s.t < 10000 && !repairTick(s).end);
  return { ok: true, points: s.have - start, energy: s.spent, ticks: s.ticks, full: s.have >= cap, broke: s.broke, durationMs: repairDurationMs(s.ticks) };
}

/**
 * PURE: what one copy of a tool is worth to a vendor or a shrine (tool_base.js getBaseCost 360-368):
 * 20% of its base cost plus 80% by the wear it has left. A tool with no wear meter is worth its base
 * cost: null, as for a class this module does not track, so the caller uses its catalog value.
 */
export function toolWornBaseCost(state, classTsid, opts = {}) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def) return null;
  if (def.jar) return fireflyJarBaseCost(getToolCondition(state, classTsid, opts).remaining);
  // A machine's tank is fuel, not points_capacity: getBaseCost's else branch, the item's full
  // base cost, which the caller's catalog holds (this catalog keeps 0 for machines).
  if (def.fuel || !(def.baseCost > 0)) return null;
  const c = getToolCondition(state, classTsid, opts);
  const left = Math.max(0, Math.min(def.capacity, Number(c.remaining) || 0));
  return def.baseCost * 0.2 + def.baseCost * 0.8 * (left / def.capacity);
}

/** firefly_jar.js getBaseCost 306-335: an empty jar is 100, then 110, 120, 130, 150, 175, 225 and 300 full. */
export function fireflyJarBaseCost(flies) {
  return [100, 110, 120, 130, 150, 175, 225, 300][Math.max(0, Math.min(7, finiteInt(flies, 0)))];
}

/** The copy a sale or a donation takes: the most worn one (its place in pack order). */
export function mostWornToolCopy(state, classTsid) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def) return null;
  const row = ensureToolCondition(state, classTsid);
  if (!row.copies.length) return null;
  // Copies that hold something (a jar's Fireflies, a bear's upgrades, words) are all worth the same here: the last goes.
  if (def.contents) return row.copies.length - 1;
  let at = 0;
  for (let i = 1; i < row.copies.length; i += 1) if (row.copies[i] < row.copies[at]) at = i;
  return at;
}

/**
 * Start a repair (tinkertool.js startRepair): { ok, quote, plan, run }, or refused with why. Nothing is spent yet:
 * tickToolRepair does one second of it and finishToolRepair says how it ended, so it can be stopped between any
 * two ticks and keeps what it fixed, as Glitch's did (onTick 405-455). Inventory presence is supplied by the
 * caller (opts.hasTinkertool).
 */
export function startToolRepair(state, classTsid, pc, opts = {}) {
  const quote = quoteToolRepair(state, classTsid, opts.learned || [], opts);
  if (!quote.ok) return quote;
  const self = classTsid === 'tinkertool' && !repairsOther(classTsid, quote.condition.copy, opts);
  if (!self && opts.hasTinkertool !== true) {
    return { ok: false, reason: 'tinkertool', quote, msg: tinkertoolRefusal() };
  }
  const tinker = repairingTinkertool(state, classTsid, quote, opts);
  if (!tinker) return { ok: false, reason: 'tinkertool', quote, msg: tinkertoolRefusal() };
  // tinkertool.js onTick: the repair runs while the energy lasts and keeps what it fixed.
  const plan = toolRepairPlan(quote, pc?.energy, { self, tinkertool: tinker.points });
  if (!plan.ok) {
    return { ok: false, reason: 'energy', quote, msg: repairEnergyRefusal(quote, pc) };
  }
  const run = {
    classTsid,
    quote,
    plan,
    self,
    tool: { copy: quote.condition.copy, points: quote.condition.remaining, held: toolCopies(state, classTsid).length },
    tinker: self ? null : { copy: tinker.copy, points: tinker.points, held: toolCopies(state, 'tinkertool').length },
    mood: repairGivesMood(opts.upgrades || pc?.imaginationUpgrades),
    s: {
      e: 0,
      cost: Math.max(1, Number(quote.energyPerTwoTicks) || 1),
      cap: quote.condition.capacity,
      have: quote.condition.remaining,
      perTick: quote.tinkering.repairPerSecond,
      self,
      tink: self ? 0 : tinker.points,
      t: 0,
      ticks: 0,
      spent: 0,
      broke: false,
    },
    energyUsed: 0,
    moodGained: 0,
    tinkertoolUse: null,
    done: false,
  };
  return { ok: true, quote, plan, run };
}

/**
 * The copy a repair works on, wherever the pack has it now: its slot may change place while the repair runs. Two of a
 * class with the same wear are the same to us; one that wore meanwhile keeps its place. -1: it left the pack.
 */
export function findRepairCopy(copies, at) {
  if (copies[at.copy] === at.points) return at.copy;
  const i = copies.indexOf(at.points);
  if (i >= 0) return i;
  return copies.length === at.held && at.copy < copies.length ? at.copy : -1;
}

/** One second of a started repair (tinkertool.js onTick): the wear, the energy and the mood as they are now. False once it is over. */
export function tickToolRepair(state, run, pc) {
  if (!run || run.done) return false;
  const row = ensureToolCondition(state, run.classTsid);
  const at = findRepairCopy(row.copies, run.tool);
  let by = -1;
  if (run.tinker) {
    const copies = ensureToolCondition(state, 'tinkertool').copies;
    by = findRepairCopy(copies, run.tinker);
    if (by >= 0 && copies[by] < 1) by = -1;
    if (by >= 0) run.s.tink = copies[by];
  }
  if (at < 0 || (run.tinker && by < 0)) {
    run.done = true;
    return false;
  }
  run.s.e = Math.max(0, Number(pc?.energy) || 0);
  run.s.have = row.copies[at];
  const { used, paid, end } = repairTick(run.s);
  row.copies[at] = run.s.have;
  run.tool = { copy: at, points: run.s.have, held: row.copies.length };
  // tinkertool.js 435: each tick is metabolics_lose_energy; 368 reports what was used.
  if (paid) run.energyUsed += loseEnergy(pc, paid);
  if (used && run.self) {
    // Its own wear is in `have` already (it rose and wore in the same tick).
    row.uses = (row.uses || 0) + 1;
    state.totalUses = (state.totalUses || 0) + 1;
    if (run.s.broke) state.totalBreaks = (state.totalBreaks || 0) + 1;
    run.tinkertoolUse = { ok: true, classTsid: run.classTsid, copy: at, wear: run.s.ticks, remaining: run.s.have, broke: run.s.broke, msg: run.s.broke ? 'Ooops! You done broke your Tinkertool.' : '' };
  }
  settleRow(row, TOOL_CONDITION_CATALOG[run.classTsid]);
  if (used && !run.self) {
    run.tinkertoolUse = { ...useToolCondition(state, 'tinkertool', 1, { copy: by }), wear: run.s.ticks };
    run.tinker = { copy: by, points: run.tinkertoolUse.remaining, held: ensureToolCondition(state, 'tinkertool').copies.length };
  }
  // Tink Happy Thoughts (tinkertool.js:419): each repair tick adds mood equal to that tick's Tinkertool wear.
  // metabolics_add_mood: nothing while dead (inc_metabolics.js 79-86).
  if (used && run.mood && pc) run.moodGained += gainMetabolic(pc, 'mood', 1);
  run.done = end;
  return !end;
}

/** A repair over, whole or stopped part way (tinkertool.js endRepair): its counters, and what to say. */
export function finishToolRepair(state, run) {
  run.done = true;
  const { quote, s } = run;
  const capacity = quote.condition.capacity;
  const full = s.have >= capacity;
  const row = ensureToolCondition(state, run.classTsid);
  // tinkertool.js endRepair 346-364: the badge and quest counters count a finished repair only.
  if (full) {
    row.repairs = (row.repairs || 0) + 1;
    state.totalRepairs = (state.totalRepairs || 0) + 1;
  }
  // endRepair 337-348: a tool short of full says how far it got.
  const said = full
    ? `You fixed the ${quote.condition.label} up just perfect.`
    : `You repaired the ${quote.condition.label} to ${Math.floor((s.have / capacity) * 100)} percent.`;
  // tool_base doBreak: the Tinkertool that broke doing it.
  const broke = run.tinkertoolUse?.broke ? ` ${run.tinkertoolUse.msg}` : '';
  return {
    ok: true,
    full,
    quote,
    plan: { ...run.plan, points: s.have - quote.condition.remaining, energy: s.spent, ticks: s.ticks, full, broke: s.broke },
    remaining: s.have,
    tinkertoolUse: run.tinkertoolUse,
    moodGained: run.moodGained,
    msg: `${said} You spent ${run.energyUsed} energy.${broke}`,
  };
}

/** A whole repair at once (tinkertool.js startRepair, onTick, endRepair), as far as the energy and the Tinkertool doing it go. */
export function repairToolCondition(state, classTsid, pc, opts = {}) {
  const started = startToolRepair(state, classTsid, pc, opts);
  if (!started.ok) return started;
  for (let i = 0; i < 10000 && tickToolRepair(state, started.run, pc); i += 1);
  return finishToolRepair(state, started.run);
}

/**
 * G794: a repair done by a named Tinkertool (opts.by, from a drop) that is not the tool itself.
 * A Tinkertool's own Repair (no `by`, or `by` on itself) is the self repair.
 */
function repairsOther(classTsid, copy, opts = {}) {
  const by = opts?.by;
  if (!Number.isInteger(by) || by < 0) return false;
  return classTsid !== 'tinkertool' || by !== copy;
}

/** The words a drop onto (or with) a Tinkertool shows (tinkertool.js repair drop_tip 166). */
export const TINKERTOOL_DROP_TIP = 'Repair with your Tinkertool';

/**
 * PURE (G794): what dropping one pack tool onto another does, as Glitch's repair verb did (GSJS
 * items/tinkertool.js 154-311, tool_base: is_drop_target, drop_ok_code 167-181, handler 273-311;
 * main.js 5464-5516 asks the target's verbs with the dragged stack). A worn or broken tool dropped
 * onto a Tinkertool, or a Tinkertool dropped onto a worn or broken tool, is a repair by that
 * Tinkertool; one Tinkertool onto another: the working one repairs the worn one (the target first,
 * handler 276-284; a broken target is repaired by the dragged one, 291-309).
 * `dragged`, `target`: { cls, copy } (copy: its place among its class's tools in pack order).
 * Returns null when the drop is no repair (it stays a move), { classTsid, copy, by } for one, or
 * { refuse } with why not (only a broken Tinkertool, which can do no repair: handler 293-295).
 * Ours: a whole Tinkertool dropped onto a broken one repairs it too; Glitch's drop_ok_code read the
 * dragged stack's wear there (170-173) and turned that drop away, though its handler (291-309) has
 * the dragged Tinkertool repair the broken one whenever the drop is let through.
 */
export function dropRepair(state, dragged, target) {
  const cls = (s) => String(s?.cls || '');
  const copyOf = (s) => (Number.isInteger(s?.copy) && s.copy >= 0 ? s.copy : 0);
  if (!state || !cls(dragged) || !cls(target)) return null;
  if (cls(dragged) === cls(target) && copyOf(dragged) === copyOf(target)) return null;
  const isTink = (s) => cls(s) === 'tinkertool';
  if (!isTink(dragged) && !isTink(target)) return null;
  // can_repair "0" and a tool with no wear are no drop target (drop_ok_code 167-181, conditions 183-212).
  const needs = (s) => {
    const def = TOOL_CONDITION_CATALOG[cls(s)];
    if (!def || def.repairable === false) return false;
    const c = getToolCondition(state, cls(s), { copy: copyOf(s) });
    return Boolean(c.tracked && c.repairable !== false && c.needsRepair);
  };
  // isWorking: a Tinkertool with a point left.
  const works = (s) => {
    const c = getToolCondition(state, 'tinkertool', { copy: copyOf(s) });
    return Boolean(c.tracked && !c.broken && c.remaining >= 1);
  };
  const repair = (tool, by) => ({ classTsid: cls(tool), copy: copyOf(tool), by: copyOf(by) });
  const broken = { refuse: 'This Tinkertool has become broken, and must be repaired.' };
  if (isTink(dragged) && isTink(target)) {
    if (works(target) && needs(dragged)) return repair(dragged, target);
    if (works(dragged) && needs(target)) return repair(target, dragged);
    return needs(dragged) || needs(target) ? broken : null;
  }
  const tink = isTink(target) ? target : dragged;
  const tool = isTink(target) ? dragged : target;
  if (!needs(tool)) return null;
  return works(tink) ? repair(tool, tink) : broken;
}

/** The copy a repair works on: `opts.copy`, else the first (pack order) that needs one. */
function repairCopyIndex(state, classTsid, opts = {}) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  const row = ensureToolCondition(state, classTsid);
  if (!def || !row?.copies.length) return undefined;
  const n = Number(opts?.copy);
  if (Number.isInteger(n) && n >= 0 && n < row.copies.length) return n;
  const at = row.copies.findIndex((r) => r < def.capacity);
  return at >= 0 ? at : 0;
}

/**
 * Set one tool to an exact remaining-point value (QA, a machine's fuel): the
 * copy `opts.copy`, else the one in use.
 */
export function setToolRemaining(state, classTsid, remaining, opts = {}) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def) return null;
  const row = ensureToolCondition(state, classTsid);
  if (!row.copies.length) return getToolCondition(state, classTsid);
  const at = copyIndexFor(row, opts, 1, def);
  row.copies[at] = clampPoints(def, remaining);
  settleRow(row, def);
  return getToolCondition(state, classTsid, { copy: at });
}

/** A copy's own words (row.tags), or null. */
export function copyTag(state, classTsid, copy) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def?.tags) return null;
  const row = ensureToolCondition(state, classTsid);
  const n = Number(copy);
  return Number.isInteger(n) && n >= 0 && n < row.copies.length ? row.tags[n] ?? null : null;
}

/** Set a copy's own words (null clears them). Returns whether that copy is held. */
export function setCopyTag(state, classTsid, copy, value) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def?.tags) return false;
  const row = ensureToolCondition(state, classTsid);
  const n = Number(copy);
  if (!(Number.isInteger(n) && n >= 0 && n < row.copies.length)) return false;
  row.tags[n] = cleanTag(value);
  return true;
}

/** Every copy's words, in pack order (tests, the canvas). */
export function copyTags(state, classTsid) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def?.tags) return [];
  return [...ensureToolCondition(state, classTsid).tags];
}

/**
 * The copy a verb on a class acts on: `copy` when that one is held (the stack picked in the pack:
 * Glitch's verbs named the itemstack, main.js doVerb), else the one in use (the first in pack order
 * with something left, findFirst). -1 when none is held.
 */
export function copyForVerb(state, classTsid, copy = null) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def) return -1;
  const row = ensureToolCondition(state, classTsid);
  if (!row.copies.length) return -1;
  const n = Number(copy);
  if (copy != null && Number.isInteger(n) && n >= 0 && n < row.copies.length) return n;
  return def.contents ? 0 : inUseIndex(row.copies);
}

/** Uses or charges left in one copy (a new copy is full). */
export function chargesLeft(state, classTsid, copy = null) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def) return 0;
  const at = copyForVerb(state, classTsid, copy);
  if (at < 0) return 0;
  return ensureToolCondition(state, classTsid).copies[at];
}

/**
 * One use or charge off one copy (tool_base use(1), powder_base use()). Emptied, the copy is moved
 * last so the count going down takes it (the caller removes the item: `emptied`), and the others keep
 * theirs. Returns { ok, copy, left, emptied }.
 */
export function useCharge(state, classTsid, copy = null, n = 1) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def) return { ok: false, copy: -1, left: 0, emptied: false };
  const at = copyForVerb(state, classTsid, copy);
  if (at < 0) return { ok: false, copy: -1, left: 0, emptied: false };
  const row = ensureToolCondition(state, classTsid);
  const left = Math.max(0, row.copies[at] - Math.max(1, Math.floor(Number(n) || 1)));
  if (left <= 0) {
    takeToolCopy(state, classTsid, { copy: at });
    return { ok: true, copy: at, left: 0, emptied: true };
  }
  row.copies[at] = left;
  settleRow(row, def);
  return { ok: true, copy: at, left, emptied: false };
}

/**
 * An older save's one value for a whole class (2026-11-04): it goes to the first copy, the one a
 * verb used, and every other copy is new, as each new one was in Glitch. Nothing is lost: the value
 * was only ever spent on one copy at a time.
 */
export function migrateClassValue(state, classTsid, value) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def || value == null) return false;
  const row = ensureToolCondition(state, classTsid);
  if (!row.copies.length) return false;
  row.copies[0] = clampPoints(def, value);
  settleRow(row, def);
  return true;
}

/** An older save's words for a whole class: the first copy's (see migrateClassValue). */
export function migrateClassTag(state, classTsid, value) {
  const def = TOOL_CONDITION_CATALOG[classTsid];
  if (!def?.tags || value == null) return false;
  const row = ensureToolCondition(state, classTsid);
  if (!row.copies.length) return false;
  row.tags[0] = cleanTag(value);
  return true;
}
