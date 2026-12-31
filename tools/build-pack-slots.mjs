/**
 * G152 bags: the item facts the pack's slots need, from Tiny Speck's
 * GameServerJS items (CC0), read as text, nothing evaluated.
 *
 *  - stackmax: `var stackmax = N` in items/<class>.js. A pack or bag slot holds
 *    one stack of at most this many (items/bag.js:82-88, 191-206).
 *  - What the special bags take (their canContain): spices `this.is_spice = 1`
 *    (bag_spicerack.js:588-591), compounds `this.is_compound = 1`
 *    (bag_alchemistry_kit.js:588-591), elements `this.is_element = 1`
 *    (bag_elemental_pouch.js:651-659), cubimals with npc_cubimal_base in
 *    parent_classes (bag_cubimal_case.js:588-591), tools by the `tool` tag
 *    (bag_toolbox_base canContain, bag_toolbox_red.js:588-590).
 *  - What no ordinary bag takes: `no_bag` tag, bags (`bag` tag or a bag_ id)
 *    and furniture (bag_generic.js:588-590).
 *  - What takes no pack slot at all: furniture (furniture_base parent) and
 *    trophies (`var is_trophy = true`), which the source kept in hidden bags
 *    (items/bag.js:98-104).
 *  - What a specialized bag sorts in (Internal Sortitude): the classes with
 *    each category tag the bag_generic sort verbs name (bag_generic_gray.js
 *    53-415 doSpecialize categories), less those tagged nobag_<tag>
 *    (bag.js:803-808 stackMatchesBagCategory), from items/catalog_tags.js.
 *  - Ours (I728): `ingredient`, what the kitchen tools' recipes use
 *    (items/catalog_recipes.js inputs) that none of those categories take.
 *
 * Run from the game repo root:
 *   node tools/build-pack-slots.mjs           writes public/js/pack-slots-data.js
 *   node tools/build-pack-slots.mjs --check   exits 1 when it is stale
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readItemTags, readItems } from './inventory/gsjs-data.mjs';
import { POCKET_SIZE, POCKET_SIZE_ITEM } from '../public/js/small-potion.js?v=c918e6d0';
import { BOG_SAC_POWDER, BOG_SAC_ITEM } from '../public/js/powders.js?v=fea17e78';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const GSJS = join(root, '..', 'glitch-GameServerJS');
export const OUT = join(root, 'public/js/pack-slots-data.js');

/** The category tags the sort verbs specialize a bag for (bag_generic_gray.js 53-415). */
export const SORT_TAGS = Object.freeze(['key', 'upgrade_card', 'compound', 'powder', 'earth', 'firebogproduct', 'advanced_resource', 'fiberarts', 'woodproduct', 'rock', 'metal', 'gem', 'herb', 'herb_seed', 'tincture', 'crop', 'seed', 'musicblock', 'emblem', 'drink', 'foodbonus', 'animalproduct', 'trantproduct']);

/** The kitchen tools: what their recipes take is a cooking ingredient (I728). */
export const KITCHEN_TOOLS = Object.freeze(['knife_and_board', 'frying_pan', 'saucepan', 'awesome_pot', 'mike_tyson_grill', 'blender', 'cocktail_shaker']);
/** Two no recipe of Glitch's uses, kept with their like (Olive Oil, Cloudberry Jam). */
const INGREDIENTS_EXTRA = ['sesame_oil', 'whortleberry_jelly'];
/** Sno Cones go into one Blender recipe, but they are treats to eat. */
const TREAT = /^sno_cone_/;

/** The classes the kitchen tools' recipes take (catalog_recipes.js tool, inputs). */
export function kitchenInputs(gsjs = GSJS) {
  const text = readFileSync(join(gsjs, 'items', 'catalog_recipes.js'), 'utf8');
  const out = new Set();
  for (const block of text.split(/this\.recipes\["[^"]+"\]\s*=/).slice(1)) {
    if (!KITCHEN_TOOLS.includes(/\btool\s*:\s*"(\w+)"/.exec(block)?.[1])) continue;
    const inputs = block.slice(block.search(/\binputs\s*:/), block.search(/\boutputs\s*:/));
    for (const m of inputs.matchAll(/\["(\w+)"/g)) out.add(m[1]);
  }
  return out;
}

/** Non-foods that inherit GSJS food parent (items/plank.js, *_bubble.js, egghunt_egg_*.js). */
const FRIDGE_FOOD_EXCLUDED = new Set([
  'plank',
  'plain_bubble',
  'blue_bubble',
  'hard_bubble',
  'tiny_bubble',
  'egghunt_egg_1',
  'egghunt_egg_2',
  'egghunt_egg_3',
  'egghunt_egg_4',
  'egghunt_egg_5',
]);

/** Custom Groddle food/drink items without a GSJS file (pot-luck-feast.js, new-ur-party.js), plus #1860 grain_bushel (bundled grain whose GSJS parent_classes omitted 'food'). */
const FRIDGE_FOOD_EXTRA = ['harvest_stuffing', 'bubbly', 'grain_bushel'];

const flag = (text, name) => new RegExp(`^\\s*this\\.${name}\\s*=\\s*(1|true)\\s*;`, 'm').test(text);

/** The generated module text for one GameServerJS checkout. */
export function packSlotsSource(gsjs = GSJS) {
  const items = readItems(gsjs, readItemTags(gsjs));
  const stackmax = {};
  const sets = { spice: [], compound: [], element: [], cubimal: [], tool: [], noBag: [], noSlot: [], fridgeFood: [] };
  const sortTags = Object.fromEntries(SORT_TAGS.map((t) => [t, []]));
  for (const it of items) {
    const text = readFileSync(join(gsjs, 'items', `${it.id}.js`), 'utf8');
    const m = /^var stackmax\s*=\s*(\d+)\s*;/m.exec(text);
    if (!it.takeable) continue;
    const max = m ? Math.max(1, Number(m[1])) : 1;
    stackmax[it.id] = max;
    const parents = it.parents || [];
    if (flag(text, 'is_spice')) sets.spice.push(it.id);
    if (flag(text, 'is_compound')) sets.compound.push(it.id);
    if (flag(text, 'is_element')) sets.element.push(it.id);
    if (parents.includes('npc_cubimal_base')) sets.cubimal.push(it.id);
    if (it.tags.includes('tool')) sets.tool.push(it.id);
    if (it.tags.includes('no_bag')) sets.noBag.push(it.id);
    if (
      !FRIDGE_FOOD_EXCLUDED.has(it.id)
      && (parents.includes('food')
        || parents.includes('drink')
        || it.tags.includes('food')
        || it.tags.includes('drink')
        || it.tags.includes('spice')
        || it.tags.includes('cookie'))
    ) {
      sets.fridgeFood.push(it.id);
    }
    for (const t of SORT_TAGS) if (it.tags.includes(t) && !it.tags.includes(`nobag_${t}`)) sortTags[t].push(it.id);
    const trophy = /^var is_trophy\s*=\s*true/m.test(text) || flag(text, 'is_trophy');
    if (trophy || parents.includes('furniture_base')) sets.noSlot.push(it.id);
  }
  for (const id of FRIDGE_FOOD_EXTRA) if (!sets.fridgeFood.includes(id)) sets.fridgeFood.push(id);
  // I554 (ours): Bog Sac Powder stacks to 50 and sorts with powders.
  stackmax[BOG_SAC_POWDER] = BOG_SAC_ITEM.stackMax;
  if (!sortTags.powder.includes(BOG_SAC_POWDER)) sortTags.powder.push(BOG_SAC_POWDER);
  // I1292 (ours): one Pocket-Size Potion a slot, as the potions.
  stackmax[POCKET_SIZE] = POCKET_SIZE_ITEM.stackMax;
  // I728 (ours): cooking ingredients, only what no category above takes, so no other sort changes.
  // Food only: a recipe's bubbles, gases, elements, paper and guano are not kitchen goods.
  const sorted = new Set(SORT_TAGS.flatMap((t) => sortTags[t]));
  sortTags.ingredient = [...new Set([...kitchenInputs(gsjs), ...INGREDIENTS_EXTRA])]
    .filter((id) => sets.fridgeFood.includes(id) && !sorted.has(id) && !TREAT.test(id));
  // Ours (dec-27-check-calls Call #496, Femke): potions (all takeable items inheriting potion_base).
  sortTags.potion = items.filter((it) => it.takeable && (it.parents || []).includes('potion_base')).map((it) => it.id).concat(POCKET_SIZE);
  // Group the stackmax table by value so the module stays small.
  const byMax = {};
  for (const [id, max] of Object.entries(stackmax)) (byMax[max] ||= []).push(id);
  const groups = Object.keys(byMax)
    .map(Number)
    .sort((a, b) => a - b)
    .map((max) => `  ${max}: ${JSON.stringify(byMax[max].sort().join(' '))},`)
    .join('\n');
  const lines = [
    '/* Generated by tools/build-pack-slots.mjs from glitch-GameServerJS items (CC0). Do not edit. */',
    '',
    '/** Takeable classes by stackmax (items/<class>.js var stackmax); one pack slot holds one stack. */',
    'const STACKMAX_GROUPS = {',
    groups,
    '};',
    '',
    '/** @type {Map<string, number>} */',
    'export const STACKMAX = new Map();',
    'for (const [max, ids] of Object.entries(STACKMAX_GROUPS)) for (const id of ids.split(\' \')) STACKMAX.set(id, Number(max));',
    '',
    `export const SPICE_CLASSES = new Set(${JSON.stringify(sets.spice.sort())});`,
    `export const COMPOUND_CLASSES = new Set(${JSON.stringify(sets.compound.sort())});`,
    `export const ELEMENT_CLASSES = new Set(${JSON.stringify(sets.element.sort())});`,
    `export const CUBIMAL_CLASSES = new Set(${JSON.stringify(sets.cubimal.sort())});`,
    `export const TOOL_CLASSES = new Set(${JSON.stringify(sets.tool.sort())});`,
    `export const NO_BAG_CLASSES = new Set(${JSON.stringify(sets.noBag.sort())});`,
    '/** Furniture and trophies: the source kept them in hidden bags, never in pack slots (items/bag.js:98-104). */',
    `export const NO_SLOT_CLASSES = new Set(${JSON.stringify(sets.noSlot.sort())});`,
    '/** Food, drinks, produce, dairy, meat, spices and herbs accepted by the Refrigerator (I489 / #1329). */',
    `export const FRIDGE_FOOD_CLASSES = new Set(${JSON.stringify(sets.fridgeFood.sort())});`,
    '',
    '/** Internal Sortitude: the classes each sort category takes (catalog_tags.js; bag.js:803-808 leaves out nobag_<tag>). */',
    'const SORT_TAG_GROUPS = {',
    ...[...SORT_TAGS, 'ingredient', 'potion'].map((t) => `  ${t}: ${JSON.stringify(sortTags[t].sort().join(' '))},`),
    '};',
    '/** @type {Map<string, Set<string>>} */',
    "export const SORT_TAG_CLASSES = new Map(Object.entries(SORT_TAG_GROUPS).map(([t, ids]) => [t, new Set(ids ? ids.split(' ') : [])]));",
    '',
  ];
  return lines.join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (!existsSync(join(GSJS, 'items'))) {
    console.error(`No GameServerJS at ${GSJS}`);
    process.exit(2);
  }
  const next = packSlotsSource();
  const check = process.argv.includes('--check');
  const now = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
  if (check) {
    if (now !== next) {
      console.error('public/js/pack-slots-data.js is stale: run node tools/build-pack-slots.mjs');
      process.exit(1);
    }
    console.log('pack-slots-data.js is current');
  } else {
    writeFileSync(OUT, next);
    console.log(`wrote ${OUT} (${next.length} bytes)`);
  }
}
