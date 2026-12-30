/**
 * Multiplayer phase 4, trading: which items two players may trade and how
 * many fit in one trade slot, for the realtime server (the realtime server's trade.go,
 * go:embed) and the trade window (js/features/trade-feature.js), both from
 * the same file so they never disagree.
 *
 * Source rules (glitch-GameServerJS, read as text, nothing evaluated):
 *  - Only pack items trade: classes with the takeable parent or include
 *    (items/<id>.js parent_classes, //#include), not is_hidden, not retired
 *    (an onLoad replaceWith).
 *  - The client refused items tagged no_trade (TradeManager.as:38
 *    TRADE_TAGS_TO_EXCLUDE, TradeDialog.as:1061 and 1083), with the tags of
 *    items/<id>.js `var tags` plus items/catalog_tags.js item_tags.
 *  - Soulbound items cannot be traded (inc_trading.js:473-479). The classes
 *    that bind themselves to whoever carries them are play_cube
 *    (items/play_cube.js:121-140) and greeter_twig (items/greeter_twig.js:
 *    214-219); both are also tagged no_trade. Default home furniture was
 *    soulbound per stack (players/inc_furniture.js:97-132); the remake does
 *    not track stacks, so furniture trades like any item.
 *  - One trade slot is one stack: a slot holds at most the class's stackmax
 *    (MakingSlot.as:162 min(has, stackmax, MAX_COUNT 9999)).
 *  - The remake's pack has no bags with contents, so the non-empty bag rule
 *    (inc_trading.js:465-471) never applies.
 *  - A tool carries its points left across a trade (the source moved the
 *    itemstack with its tool_state). pts is the class's points capacity
 *    (js/tools.js TOOL_CONDITION_CATALOG, from items/<tool>.js
 *    points_capacity), so the server clamps a sent r to what the tool holds.
 *  - A copy's own words travel with it as t (a Cubimal's name, a Draught's
 *    Giant, a Still's contents, a pumpkin's phrases): tag names the kind
 *    (js/tools.js TOOL_CONDITION_CATALOG tag) and tags the rules for each
 *    kind (js/copy-tags.js COPY_TAG_RULES), so the server's copytags.go and
 *    the site's CopyTags.php check them as the game does.
 *  - food: the class includes include/food.js (is_food, include/food.js:1),
 *    which a street Piggy eats off the ground (items/npc_piggy.js
 *    onContainerItemAdded 1393-1411, onFoodPathing 1482-1500; the server's
 *    drops.go and objects_pigs.go).
 *  - sates: food whose base_cost (items/<id>.js) is 5 or more, which sates a
 *    hungry Piggy when fed (items/npc_piggy.js feed 672-676, stack.base_cost
 *    >= 5; the game's js/animal-husbandry.js PIGGY_FEED.minBaseCost). The
 *    server asks the site's ledger for the food before it sates a street
 *    Piggy for everyone (G335 slice 5, objects_pigs.go askFeed).
 *  - cost: a food's base_cost, what feeding it adds to a Batterfly's food
 *    counter (items/npc_batterfly.js feed 796-797; the server's
 *    objects_creatures.go decides the Guano from the shared counter).
 *  - float: itemDef obey_physics false (tools/build-item-floats.mjs): the
 *    stack stays where it is dropped, mid-air included, so the server's
 *    drops.go holds it to the dropper's feet (#764).
 *  - rare (R64): a rare_item (parent_classes; antique_spigot.js 326-334 canPickup, only its owner):
 *    on the shared ground drops.go lets only its dropper pick it up.
 *
 * The untradeable list also goes to public/js/untradeable-data.js, for the rules that must answer at
 * once without fetching the table (js/tradeable.js canBeTraded: Find Sellers, Storage Display Boxes;
 * #868, R5).
 *
 * Run from the game repo root:
 *   node tools/build-realtime-trade.mjs           writes the server repo's data/trade.json, public/assets/content/trade-items.json and public/js/untradeable-data.js
 *   node tools/build-realtime-trade.mjs --check   exits 1 when any of them is stale
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireServer, serverPath } from './repos.mjs';

import { readItemTags, readItems } from './inventory/gsjs-data.mjs';
import { buildItemFloats } from './build-item-floats.mjs';
import { TOOL_CONDITION_CATALOG, copyTagKind } from '../public/js/tools.js?v=efaa113d';
import { PIGGY_CROP_SEEDS } from '../public/js/animal-husbandry.js?v=ef359583';
import { POT_LUCK_ITEMS } from '../public/js/pot-luck.js?v=e704c060';
import { COPY_TAG_RULES } from '../public/js/copy-tags.js?v=feb6da36';
import { KEEPSAKE, STUFFING, STUFFING_ITEM } from '../public/js/pot-luck-feast.js?v=971888be';
import { NEW_UR_ITEMS } from '../public/js/new-ur-party.js?v=7a936cb6';
import { NOTE_PICKUP_CLASSES } from '../public/js/ground-rules.js?v=d6d33297';
import { GREETING_LOCATIONS } from '../public/js/exploration.js?v=ca6cca23';
import { GENTLE_ISLAND_TSIDS } from '../public/js/newxp.js?v=58af14e1';
import { MADE_CASE, MADE_CASE_ITEM } from '../public/js/trophy-case-styles.js?v=e411193a';
import { REFRIGERATOR_CLASS, REFRIGERATOR_ITEM } from '../public/js/refrigerator.js?v=80989f10';
import { BOOK_CLASS, BOOK_ITEM } from '../public/js/books.js?v=36d137e2';
import { POCKET_SIZE, POCKET_SIZE_ITEM } from '../public/js/small-potion.js';
import { BOG_SAC_POWDER, BOG_SAC_ITEM } from '../public/js/powders.js?v=8e43cb43';
import { BIG_TOOLBOX, BIG_TOOLBOX_ITEM } from '../public/js/big-toolbox.js?v=0f527994';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const GSJS = join(root, '..', 'glitch-GameServerJS');
export const OUT_SERVER = serverPath('data', 'trade.json');
export const OUT_CLIENT = join(root, 'public/assets/content/trade-items.json');
export const OUT_UNTRADEABLE = join(root, 'public/js/untradeable-data.js');

/** MakingSlot.as:25 MAX_COUNT: no slot holds more, whatever the stackmax. */
export const SLOT_MAX = 9999;
/** items/npc_piggy.js feed 672: stack.base_cost >= 5 sates a hungry Piggy (js/animal-husbandry.js PIGGY_FEED.minBaseCost). */
export const PIGGY_SATES_COST = 5;
/** Classes that soulbind to their carrier (see the header). */
export const SOULBOUND = Object.freeze(['play_cube', 'greeter_twig']);

function scalar(text, name) {
  const m = new RegExp(`^var ${name}\\s*=\\s*("(?:[^"\\\\]|\\\\.)*"|[^;\\n]+)`, 'm').exec(text);
  if (!m) return '';
  const raw = m[1].trim();
  if (raw.startsWith('"')) {
    try { return JSON.parse(raw); } catch { return raw.slice(1, -1); }
  }
  return raw;
}

/** The trade table: tradeable classes with their slot limit and names, and the pack items that may not trade, with why. */
export function tradeTable(gsjs = GSJS) {
  const items = readItems(gsjs, readItemTags(gsjs));
  const floats = new Set(buildItemFloats(gsjs));
  const tradeable = {};
  const untradeable = {};
  for (const it of items) {
    if (!it.takeable || it.hidden || it.retiredTo) continue;
    if (SOULBOUND.includes(it.id)) {
      untradeable[it.id] = 'soulbound';
      continue;
    }
    if (it.tags.includes('no_trade')) {
      untradeable[it.id] = 'no_trade';
      continue;
    }
    const text = readFileSync(join(gsjs, 'items', `${it.id}.js`), 'utf8');
    const stackmax = Math.floor(Number(scalar(text, 'stackmax'))) || 1;
    const name = scalar(text, 'name_single') || scalar(text, 'label') || it.id;
    const plural = scalar(text, 'name_plural') || name;
    tradeable[it.id] = { max: Math.max(1, Math.min(SLOT_MAX, stackmax)), name, plural };
    const pts = Math.floor(Number(TOOL_CONDITION_CATALOG[it.id]?.capacity) || 0);
    if (pts > 0) tradeable[it.id].pts = pts;
    // Only the kinds whose words travel between players (js/copy-tags.js COPY_TAG_RULES): a note's
    // since R63 (a trade, a letter, an auction), as Glitch moved the item itself.
    const tag = copyTagKind(it.id);
    if (tag && Object.hasOwn(COPY_TAG_RULES, tag)) tradeable[it.id].tag = tag;
    // G605: a crop's seed class, which a street Piggy fed it counts toward a Plop (objects_pigs_plops.go).
    if (PIGGY_CROP_SEEDS[it.id]) tradeable[it.id].seed = PIGGY_CROP_SEEDS[it.id];
    // #764: itemDef obey_physics false, it stays where it is dropped, mid-air included (drops.go dropFloatAt).
    if (floats.has(it.id)) tradeable[it.id].float = true;
    // R64: a rare_item (antique_spigot.js 326-334 canPickup): on the shared ground only its owner, the dropper, picks it up (drops.go).
    if (it.parents.includes('rare_item')) tradeable[it.id].rare = true;
    if (it.include.some((i) => /(^|\/)include\/food\.js$/.test(i))) {
      tradeable[it.id].food = true;
      const cost = Number(scalar(text, 'base_cost'));
      if (cost >= PIGGY_SATES_COST) tradeable[it.id].sates = true;
      // npc_batterfly.js feed 796-797: a Batterfly's food counter adds count x base_cost.
      if (cost > 0) tradeable[it.id].cost = cost;
    }
  }
  // G982: items the remake designed (no GSJS file) trade like any pack item: Pot Luck Day's costumes and feather.
  for (const [id, meta] of Object.entries(POT_LUCK_ITEMS)) tradeable[id] = { max: Math.max(1, Math.min(SLOT_MAX, meta.stackMax)), name: meta.label, plural: meta.namePlural };
  // G982: Harvest Stuffing (ours, no GSJS file) is food like any dish; Pot's Cornucopia is a trophy, no_trade.
  tradeable[STUFFING] = { max: Math.max(1, Math.min(SLOT_MAX, STUFFING_ITEM.stackMax)), name: STUFFING_ITEM.label, plural: STUFFING_ITEM.namePlural, food: true, sates: STUFFING_ITEM.baseCost >= PIGGY_SATES_COST, cost: STUFFING_ITEM.baseCost };
  untradeable[KEEPSAKE] = 'no_trade';
  // #960 (ours): a made Trophy Case trades like any furniture; the case a claim gives (bag_trophycase_*,
  // tagged no_trade in GSJS and never in the pack) does not.
  tradeable[MADE_CASE] = { max: Math.max(1, Math.min(SLOT_MAX, MADE_CASE_ITEM.stackMax)), name: MADE_CASE_ITEM.label, plural: MADE_CASE_ITEM.namePlural };
  // #1329 / I489 (ours): the Refrigerator trades like any furniture (js/refrigerator.js).
  tradeable[REFRIGERATOR_CLASS] = { max: Math.max(1, Math.min(SLOT_MAX, REFRIGERATOR_ITEM.stackMax)), name: REFRIGERATOR_ITEM.label, plural: REFRIGERATOR_ITEM.namePlural };
  // I554 (ours): Bog Sac Powder trades like any stackable powder (js/powders.js).
  tradeable[BOG_SAC_POWDER] = { max: Math.max(1, Math.min(SLOT_MAX, BOG_SAC_ITEM.stackMax)), name: BOG_SAC_ITEM.label, plural: BOG_SAC_ITEM.namePlural };
  // I1292 (ours): the Pocket-Size Potion trades like any potion (js/small-potion.js).
  tradeable[POCKET_SIZE] = { max: 1, name: POCKET_SIZE_ITEM.label, plural: POCKET_SIZE_ITEM.namePlural };
  // I699 (ours): the Big Toolbox trades like Glitch's three toolboxes (js/big-toolbox.js).
  tradeable[BIG_TOOLBOX] = { max: 1, name: BIG_TOOLBOX_ITEM.label, plural: BIG_TOOLBOX_ITEM.namePlural };
  // Austin 2026-12-12 ("expand books to work everywhere like normal items", reversing #1201 #1207): a Book
  // (ours, js/books.js) trades, drops, mails and auctions like any pack item, its words carried as its site
  // key (js/copy-tags.js `book`).
  tradeable[BOOK_CLASS] = { max: Math.max(1, Math.min(SLOT_MAX, BOOK_ITEM.stackMax)), name: BOOK_ITEM.label, plural: BOOK_ITEM.namePlural, tag: copyTagKind(BOOK_CLASS) };
  // G1195: Happy New Ur's pieces (ours): the keepsake is a keepsake, and Bubbly stays with whoever has it. The
  // Confetti Poppers trade, sell and mail like any item (#1920, Austin 2026-12-27).
  for (const [id, meta] of Object.entries(NEW_UR_ITEMS)) {
    if (meta.tags.includes('no_trade')) untradeable[id] = 'no_trade';
    else tradeable[id] = { max: Math.max(1, Math.min(SLOT_MAX, meta.stackMax)), name: meta.label, plural: meta.namePlural };
  }
  // Items the remake designed keep their wear or charges in a trade too (a used Bog Sac Powder came out full, #1990).
  for (const [id, row] of Object.entries(tradeable)) {
    const pts = Math.floor(Number(TOOL_CONDITION_CATALOG[id]?.capacity) || 0);
    if (pts > 0 && !row.pts) row.pts = pts;
  }
  const sort = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
  return {
    _doc: 'Generated by tools/build-realtime-trade.mjs from glitch-GameServerJS items (do not edit). items: tradeable class -> slot limit, names, (tools) pts, the points capacity, tag the kind of words a copy carries (tags: the rules for each, js/copy-tags.js), food (include/food.js, a Piggy eats it), sates (food of base cost 5 or more: feeding it sates a hungry Piggy) and cost (the base_cost a food adds to a Batterfly food counter), seed (a crop seed class, toward a Piggy Plop), float (itemDef obey_physics false: it stays where it is dropped, mid-air included), rare (a rare_item: on the shared ground only its dropper picks it up); greeting: the note classes no one picks up off a greeting street, and those streets (js/ground-rules.js); untradeable: pack items that may not trade, and why.',
    slots: 6, // TradeDialog.as:50 MAX_TRADE_SLOTS
    tags: COPY_TAG_RULES,
    // #891 (R64): note.js 200-207 canPickup and the classes built on it: none comes up off a greeting
    // location's street (location.js 3837-3846: the newbie_island instance, Gentle Island here, and
    // config_prod.js:916 greeting_locations), so a note shared there stays for new players (drops.go).
    greeting: { classes: [...NOTE_PICKUP_CLASSES].sort(), streets: [...new Set([...GENTLE_ISLAND_TSIDS, ...GREETING_LOCATIONS])].sort() },
    items: sort(tradeable),
    untradeable: sort(untradeable),
  };
}

/** public/js/untradeable-data.js: the table's untradeable rows as a module (js/tradeable.js reads it). */
export function untradeableModule(gsjs = GSJS) {
  const rows = Object.entries(tradeTable(gsjs).untradeable).map(([c, why]) => `  ${c}: '${why}',`).join('\n');
  return `// Generated by tools/build-realtime-trade.mjs from glitch-GameServerJS items (do not edit).
// The pack items that may never go to another player, and why: soulbound to whoever carries them, or
// tagged no_trade. The same rows as assets/content/trade-items.json untradeable; js/tradeable.js reads it.
export const UNTRADEABLE = Object.freeze({
${rows}
});
`;
}

export function tradeJson(gsjs = GSJS) {
  return `${JSON.stringify(tradeTable(gsjs), null, 0).replace(/,"(?=[a-z0-9_]+":\{"max")/g, ',\n"')}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  requireServer();
  const text = tradeJson();
  const outputs = [[OUT_SERVER, text], [OUT_CLIENT, text], [OUT_UNTRADEABLE, untradeableModule()]];
  if (process.argv.includes('--check')) {
    let stale = false;
    for (const [p, want] of outputs) {
      let have = '';
      try { have = readFileSync(p, 'utf8'); } catch { /* missing */ }
      if (have !== want) {
        console.error(`${p} is stale: run node tools/build-realtime-trade.mjs`);
        stale = true;
      }
    }
    process.exit(stale ? 1 : 0);
  }
  for (const [p, want] of outputs) {
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, want);
  }
  const t = tradeTable();
  console.log(`trade table: ${Object.keys(t.items).length} tradeable, ${Object.keys(t.untradeable).length} untradeable`);
}
