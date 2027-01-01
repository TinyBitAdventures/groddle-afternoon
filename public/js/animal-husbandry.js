/**
 * Animal systems beyond daily Animal Kinship care, ported from Tiny Speck's
 * GSJS (CC0). Pure rules plus two small shared runtime registries (the plop
 * queue and the pack-item side tables) that content.js and the
 * animal-husbandry feature both import from this one URL.
 *
 * Sources:
 * - items/npc_batterfly.js feed (food_counter in base-cost units: 15 → 1
 *   Guano, 50 → 2, 100 → 3; batterfly_bonus_guano 50 → 3,
 *   batterfly_bonus_guano_2 80 → 5) and onInterval (one Guano an hour while
 *   the street holds fewer than 10).
 * - items/npc_piggy.js feed (npc_animal): one stack up to stackmax, +2 XP when
 *   base_cost >= 5 and the piggy is hungry, crop counters keyed by the crop's
 *   produced_by_class, a plop queue of {type, num: round(count/3)} (pumpkin:
 *   any count, num = count*2) and doPlop (2-7 seeds a plop, one every 5 s).
 * - items/plop.js examine (the plop becomes its seeds, plops_inspected),
 *   sniff (-2 energy, +2 XP) and taste.
 * - items/npc_chicken.js incubate (Animal Husbandry, one egg, 30 s halfway
 *   bubble, 60 s hatch, the player must still be there), giveIncubatedItem
 *   (piggy_egg → piglet, butterfly_egg → caterpillar, chicken_egg → chick,
 *   twin upgrades 5%/10%).
 * - items/chick.js (10 Grain), piglet.js (3 crops), caterpillar.js (1 bubble)
 *   feed → the grown animal appears where the baby is.
 * - items/include/animal_naming.js canName/onInputBoxResponse (Animal
 *   Kinship V, 32 letters/digits/spaces, an hour before someone else may
 *   rename, owners always may).
 * - items/npc_piggy.js capture (Herdkeeping, Pig Bait, 20 energy, 75%),
 *   hogtied_piggy.js (escape timer, release), catalog_buffs.js hog_tie (1 XP
 *   every 30 s) and piggy_capture_cooldown (600 s).
 * - items/magic_*_stick.js (place in a location you own, distance 250).
 * - items/meat_collector.js, butterfly_milker.js, piggy_feeder.js (any home location
 *   you own, 24/22/20-minute collection, 20-minute feeding, capacities 60/80/80).
 * - items/catalog_drop_tables.js ak_chicken_squeeze, ..._seasoned_eggs, bacon
 *   (rolled with the shared js/drop-tables.js runDropTable).
 */

import { homeRoomOfKey } from './home-rooms.js?v=6bb87bd6';
import { itemName } from './item-names.js?v=02574403';
import { ITEM_CATALOG, ensureItem, getItemUseInfo } from './inventory.js?v=f2b875a0';
import { DROP_TABLES, applyDropResult, rollDropTable } from './drop-tables.js?v=e2bd83de';
import { gainMetabolic, loseEnergy, loseMood } from './metabolics.js?v=48f784bf';
import {
  OBJECT_NAME_DROP,
  OBJECT_NAME_NEEDS,
  OBJECT_NAME_NEEDS_MSG,
  OBJECT_NAME_RULE_CHARS,
  sanitizeObjectName,
} from './object-names.js?v=7bf96d88';
import { grantMoodXp } from './mood-xp.js?v=ef83f02b';
import { musicblockItemMeta } from './musicblocks.js?v=70f7289a';
import { isEnchantedForest } from './enchanted-forests.js?v=f280df86';
import { isSymphoniousTsid } from './symphonious-maximus.js?v=3c61f67b';
import { isMissingFloorTsid } from './hidden-floors.js?v=b2573d6b';
import { stationByTsid } from './subway.js?v=0e5cd8a5';
import { ensurePiggyMood, piggyTwiceDailyTick, satePiggy } from './animal-mood.js?v=c8cc8797';
import { isCrowdSad } from './animal-crowding.js?v=e19b67ed';
import { ecologyForStreet } from './street-ecology.js?v=70b96171';
import { filterText } from './word-filter.js?v=bbb92ee0';
import { getGameDayKey } from './game-day.js?v=fbd5cf0d';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
/** One game day is four real hours (js/game-day.js); half a day is two. */
export const GAME_DAY_MS = 4 * HOUR;

/** randInt(min, max) inclusive, like GSJS utils. */
export function randInt(min, max, rng = Math.random) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

const pick = (list, rng = Math.random) => list[Math.floor(rng() * list.length) % list.length];

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

/** Pack items this module introduces (labels, costs, stack sizes and descriptions from each GSJS item file; G315 restored four shortened descriptions). */
export const HUSBANDRY_ITEMS = Object.freeze({
  guano: { label: 'Guano', namePlural: 'Guano', baseCost: 20, stackMax: 40, desc: 'An unobtrusive pellet from the back end of a Batterfly, Guano can be used as a fertilizer to boost the growth of Crops and Herbs, as an ingredient for Potions, or in the street-building trade.' },
  plop: { label: 'Piggy Plop', namePlural: 'Piggy Plops', baseCost: 0, stackMax: 1, desc: 'Piggy plop is the delicately scented excrescence of a healthy piggy. Round, brown, and mysterious, it may contain presents.', sellable: false, donatable: false },
  caterpillar: { label: 'Caterpillar', namePlural: 'Caterpillars', baseCost: 500, stackMax: 1, desc: 'A proto-Butterfly.' },
  chick: { label: 'Chick', namePlural: 'Chicks', baseCost: 300, stackMax: 1, desc: 'A wide-eyed chick, fresh from the egg. It needs grain in order to reach full chickenhood.' },
  piglet: { label: 'Piglet', namePlural: 'Piglets', baseCost: 400, stackMax: 1, desc: 'One wiggly little piggly. He wants to turn into a big pig. Feed him nourishing plant-y food to help him grow.' },
  hogtied_piggy: { label: 'Hog-tied Piggy', namePlural: 'Hog-tied Piggies', baseCost: 500, stackMax: 1, desc: 'One wiggly wild piggy, bound and gagged. Better pen him up fast. Drop this piggy in your home before he gets away.', sellable: false },
  magic_pig_stick: { label: 'Pig Stick', namePlural: 'Pig Sticks', baseCost: 400, stackMax: 1, desc: 'The saying "Speak softly and carry a Pig Stick" is wise but misleading, as the Pig Stick is not effective when carried, only once placed somewhere in your home or on your land. There, Piggies within trotting distance will feel irresistibly drawn to the precious Pig Stick, and want to stay near it.' },
  magic_chicken_stick: { label: 'Chicken Stick', namePlural: 'Chicken Sticks', baseCost: 400, stackMax: 1, desc: 'A stick for summoning and containing poultry in a happy feathery cabal. When placed in a house or on your land, chickens within walking, flapping or climbing range will feel an irresistible physical draw to this chick magnet.' },
  magic_butterfly_stick: { label: 'Butterfly Stick', namePlural: 'Butterfly Sticks', baseCost: 400, stackMax: 1, desc: 'One stick imbued with purest butterfly attractant. Placed in a house or on your land, any Butterflies close enough that their wings tingle with the frequency of buttervibes the stick resonates at (a very precise range) will be irresistibly attracted to it.' },
  meat_collector: { label: 'Meat Collector', namePlural: 'Meat Collectors', baseCost: 500, stackMax: 1, desc: "A farm-grade meat collector. It works around the clock to collect meat from your piggies when you can't." },
  butterfly_milker: { label: 'Butterfly Milker', namePlural: 'Butterfly Milkers', baseCost: 400, stackMax: 1, desc: 'A mechanized butterfly milker. It will gently milk your butterflies in your absence. Good for busy farmers or those with chapped hands.' },
  piggy_feeder: { label: 'Piggy Feeder', namePlural: 'Piggy Feeders', baseCost: 200, stackMax: 1, desc: 'A piggy feeder is a must-have device for lazy farmers. It will feed your pigs while you are away.' },
  bacon: { label: 'Rasher of Bacon', namePlural: 'Rashers of Bacon', baseCost: 20, stackMax: 20, desc: "A delicious, greasy, surprise Piggy treat from the Piggy's newly discovered Orthogonal Meat Generator (OMG).", tags: ['food'] },
  musicblock_d_blue_01: musicblockItemMeta('musicblock_d_blue_01'),
  musicblock_d_red_02: musicblockItemMeta('musicblock_d_red_02'),
  musicblock_b_brown_04: musicblockItemMeta('musicblock_b_brown_04'),
  musicblock_d_green_05: musicblockItemMeta('musicblock_d_green_05'),
  musicblock_x_shiny_03: musicblockItemMeta('musicblock_x_shiny_03'),
});

/** Register the items above (keeps any richer existing catalog entry). */
export function ensureHusbandryItems() {
  for (const [id, meta] of Object.entries(HUSBANDRY_ITEMS)) {
    const existing = ITEM_CATALOG[id];
    ensureItem(id, {
      ...meta,
      label: existing?.label && existing.label !== id ? existing.label : meta.label,
      icon: existing?.icon || `assets/sprites/icons/${id}.webp`,
    });
  }
}

export function itemLabel(id, count = 1) {
  if (ITEM_CATALOG[id] || !HUSBANDRY_ITEMS[id]) return itemName(id, count);
  const meta = HUSBANDRY_ITEMS[id];
  return count === 1 ? meta.label : meta.namePlural || `${meta.label}s`;
}

/** GSJS base_cost of common feeds, for when the making catalog has not loaded yet. */
const FOOD_BASE_COSTS = Object.freeze({
  apple: 5, cherry: 1, grain: 1, orange: 5, lemon: 5, plum: 3, spinach: 3, carrot: 6, corn: 6,
  potato: 7, bun: 9, sammich: 29, meat: 10, pumpkin: 41, broccoli: 5, cabbage: 7, cucumber: 4,
  onion: 4, parsnip: 6, rice: 4, tomato: 5, zucchini: 5, gandlevery: 40, hairball_flower: 66,
  purple_flower: 12, rookswort: 75, rubeweed: 55, silvertongue: 50, yellow_crumb_flower: 66,
  plain_bubble: 2, tiny_bubble: 10, blue_bubble: 5, hard_bubble: 15,
});

export function itemBaseCost(id) {
  const n = Number(ITEM_CATALOG[id]?.baseCost ?? HUSBANDRY_ITEMS[id]?.baseCost ?? FOOD_BASE_COSTS[id]);
  return Number.isFinite(n) ? n : 0;
}

/** Crop stackmax when the catalog has not loaded (crop .js files: 80, pumpkin 11, herbs 50). */
const CROP_STACKMAX = Object.freeze({ pumpkin: 11 });

export function itemStackMax(id) {
  const n = Number(ITEM_CATALOG[id]?.stackMax ?? HUSBANDRY_ITEMS[id]?.stackMax);
  if (Number.isFinite(n) && n > 0) return n;
  if (CROP_STACKMAX[id]) return CROP_STACKMAX[id];
  if (String(PIGGY_CROP_SEEDS[id] || '').startsWith('herb_seed_')) return 50;
  return PIGGY_CROP_SEEDS[id] ? 80 : 1;
}

/** crop_base produced_by_class: every crop and herb and the seed it grows from. */
export const PIGGY_CROP_SEEDS = Object.freeze({
  broccoli: 'seed_broccoli',
  cabbage: 'seed_cabbage',
  carrot: 'seed_carrot',
  corn: 'seed_corn',
  cucumber: 'seed_cucumber',
  onion: 'seed_onion',
  parsnip: 'seed_parsnip',
  potato: 'seed_potato',
  pumpkin: 'seed_pumpkin',
  rice: 'seed_rice',
  spinach: 'seed_spinach',
  tomato: 'seed_tomato',
  zucchini: 'seed_zucchini',
  gandlevery: 'herb_seed_gandlevery',
  hairball_flower: 'herb_seed_hairball_flower',
  purple_flower: 'herb_seed_purple_flower',
  rookswort: 'herb_seed_rookswort',
  rubeweed: 'herb_seed_rubeweed',
  silvertongue: 'herb_seed_silvertongue',
  yellow_crumb_flower: 'herb_seed_yellow_crumb_flower',
});

export const isCrop = (id) => Object.prototype.hasOwnProperty.call(PIGGY_CROP_SEEDS, id);

/** Bubbles (the `bubble` tag) for Caterpillars. */
const BUBBLES = new Set(['plain_bubble', 'tiny_bubble', 'blue_bubble', 'hard_bubble']);
export function isBubble(id) {
  return BUBBLES.has(id) || (ITEM_CATALOG[id]?.tags || []).includes('bubble');
}

/** include/food.js `is_food`: anything the remake can eat (not drinks), plus crops. */
export function isFoodItem(id) {
  if (!id) return false;
  if (isCrop(id) || isBubble(id) || FOOD_BASE_COSTS[id]) return true;
  const tags = ITEM_CATALOG[id]?.tags || HUSBANDRY_ITEMS[id]?.tags || [];
  if (tags.includes('food') || tags.includes('crop')) return true;
  const use = getItemUseInfo(id);
  return Boolean(use?.usable && use.kind === 'food');
}

// ---------------------------------------------------------------------------
// Batterflies and Guano
// ---------------------------------------------------------------------------

export const BATTERFLY_ID = 'npc_batterfly';

export const BATTERFLY = Object.freeze({
  label: 'Batterfly',
  plural: 'Batterflies',
  subtitle: 'Fed at one end, useful at the other',
  description: 'Found in caverns (where the perpetual darkness may account for their pissy mood) it has been shown that Batterflies, when fed at one end, produce useful agricultural materials from the other.',
  /** npc_batterfly onCreate apiSetInterval('onInterval', 1*60): minutes. */
  passiveIntervalMs: 60 * MINUTE,
  passiveCap: 10,
  /** flyAround: the bottom 400 px of the street. */
  flyHeight: 400,
  feedTooltip: 'Or, drag food to the Batterfly',
  noFoodMsg: "You don't have anything the Batterfly wants to eat!",
});

export const BATTERFLY_RESPONSES = Object.freeze({
  feed_drops_1: ['poop', '*heaving sigh*', 'this is all you deserve', 'small comfort for you', 'a little gift from the darkness'],
  feed_drops_2: ['poop poop', '*deep sigh*', "this is all you're getting", 'a measure of comfort for your trouble, yes?', 'a glitch sized guanoparcel from the deep'],
  feed_drops_3: ['happy poopday. poop poop poop.', '*sigh*', 'this is all i have', 'make yourself comfortable with this', 'giant guanogifts for your dungeonic overkindness'],
  feed_no_guano: ['Nope. No poop.', '*Unnngh* Nope.', 'for that? nothing.', 'My stomach is not even full.', "I don't really need to go yet."],
});

/** The guano a fed Batterfly releases for its running food counter (base-cost units). */
export function guanoForFoodCounter(counter, upgrades = []) {
  const owned = new Set(upgrades || []);
  if (owned.has('batterfly_bonus_guano_2') && counter >= 80) return { guano: 5, response: 'feed_drops_3' };
  if (counter >= 100 || (owned.has('batterfly_bonus_guano') && counter >= 50)) return { guano: 3, response: 'feed_drops_3' };
  if (counter >= 50) return { guano: 2, response: 'feed_drops_2' };
  if (counter >= 15) return { guano: 1, response: 'feed_drops_1' };
  return { guano: 0, response: 'feed_no_guano' };
}

/** One stack's most (bag.js removeItemStackSlot: a feed takes from one slot), or no limit when the catalog has not said. */
function oneStackMost(classTsid) {
  const known = Number(ITEM_CATALOG[classTsid]?.stackMax ?? HUSBANDRY_ITEMS[classTsid]?.stackMax) > 0;
  return known || isCrop(classTsid) ? itemStackMax(classTsid) : Infinity;
}

/**
 * #903 (Austin 2026-12-02: feed only as much as still does something, the way eating stops at full
 * energy: food.js food_eat 105-116 eats ceil(energy needed / energy a unit)). The most of one food a
 * Batterfly takes at once: what brings its food counter to the top Guano (npc_batterfly.js feed
 * 796-816: 100 base cost gives 3, or 50 with batterfly_bonus_guano, 80 gives 5 with _2), then the
 * counter goes back to 0 (818), so anything past it was eaten for nothing. Never more than a stack.
 */
export function batterflyFeedMax(counter, classTsid, upgrades = []) {
  const cost = itemBaseCost(classTsid);
  if (!(cost > 0)) return 1;
  const owned = new Set(upgrades || []);
  const top = owned.has('batterfly_bonus_guano_2') ? 80 : owned.has('batterfly_bonus_guano') ? 50 : 100;
  const need = Math.ceil((top - Math.max(0, Number(counter) || 0)) / cost);
  return Math.max(1, Math.min(need, oneStackMost(classTsid)));
}

/**
 * Feed `count` of one food to a Batterfly. Mutates the Batterfly state and the
 * pack. Returns the guano released (to drop on the ground) and the reply.
 * The count is the one the verb carries (#903: the picker's Max is batterflyFeedMax; online the
 * street's claim sends the same count, so it is not cut again here against a counter that moved).
 */
export function feedBatterfly(state, inv, classTsid, count = 1, { upgrades = [], rng = Math.random } = {}) {
  const n = Math.max(1, Math.floor(Number(count) || 1));
  if (!isFoodItem(classTsid)) return { ok: false, msg: "That isn't something a Batterfly eats." };
  if ((inv?.[classTsid] || 0) < n) return { ok: false, msg: `You don't have ${n} ${itemLabel(classTsid, n)}.` };
  inv[classTsid] -= n;
  const s = state || {};
  s.foodCounter = (Number(s.foodCounter) || 0) + n * itemBaseCost(classTsid);
  const { guano, response } = guanoForFoodCounter(s.foodCounter, upgrades);
  if (guano) s.foodCounter = 0;
  s.fedCount = (Number(s.fedCount) || 0) + 1;
  return {
    ok: true,
    guano,
    response,
    reply: pick(BATTERFLY_RESPONSES[response], rng),
    msg: `You fed the Batterfly ${n} ${itemLabel(classTsid, n)}.${guano ? ` It "released" ${guano} guano.` : ''}`,
  };
}

/**
 * Passive Guano: each Batterfly adds one every hour while the street holds
 * fewer than 10. Advances `state.passiveAt` and returns how many to drop.
 */
export function passiveGuano(state, now, guanoOnStreet = 0) {
  const s = state || {};
  if (!Number.isFinite(s.passiveAt)) {
    s.passiveAt = now;
    return 0;
  }
  const due = Math.floor((now - s.passiveAt) / BATTERFLY.passiveIntervalMs);
  if (due <= 0) return 0;
  s.passiveAt += due * BATTERFLY.passiveIntervalMs;
  return Math.max(0, Math.min(due, BATTERFLY.passiveCap - guanoOnStreet));
}

/**
 * The hourly Guano this page's own clock owes one Batterfly, by who keeps the street's Guano
 * (register G641; online the realtime server keeps each street Batterfly's Guano where it fell, for
 * everyone, groddle-afternoon-server objects_guano.go):
 * - `sharing` false: this page does (solo, or a server from before the shared pile): passiveGuano.
 * - `sharing` null: not known yet (online, the street's first word from the server has not come):
 *   nothing moves, so nothing is made twice.
 * - `sharing` { since }: the server has, since that Unix ms. What this page's clock had earned
 *   before then still lands, once (a player's own Guano from before is kept until picked up);
 *   from then on the clock only keeps time, so a return to the page's own clock starts from now
 *   and never pays for hours the server counted.
 */
export function ownGuanoDue(state, now, guanoOnStreet = 0, sharing = false) {
  if (sharing == null) return 0;
  if (!sharing) return passiveGuano(state, now, guanoOnStreet);
  const since = Number(sharing.since);
  if (!(since > 0)) return 0;
  const s = state || {};
  const n = passiveGuano(s, Math.min(now, since), guanoOnStreet);
  if (now > since) s.passiveAt = now;
  return n;
}

/**
 * Cave streets: the Ilmenskie Caverns, Ilmenskie Deeps and Uralia hubs, plus
 * any street whose public or template name says cave, cavern, grotto, tunnel
 * or hollow (the item says "Found in caverns"). Seasonal outdoor things keep
 * out of them (seasons-feature.js). Batterflies used to be placed by this
 * guess; they now come from the live street pages (batterflyCountForStreet).
 */
export const BATTERFLY_CAVE_HUBS = Object.freeze(['Ilmenskie Caverns', 'Ilmenskie Deeps', 'Uralia']);
const CAVE_WORDS = /(cave|cavern|grotto|tunnel|hollow)/i;

export function isBatterflyHabitat(street = {}) {
  if (!street) return false;
  // The Enchanted Forest wood tree hollows (js/enchanted-forests.js) are no caves.
  if (isEnchantedForest(street.tsid)) return false;
  // Nor is Symphonious Maximus, Uralia's open star street (js/symphonious-maximus.js).
  if (isSymphoniousTsid(street.tsid)) return false;
  // Nor the missing floor, Uralia's hidden hall (js/hidden-floors.js): its Snaps show no Batterflies.
  if (isMissingFloorTsid(street.tsid)) return false;
  // Nor the subway stations (js/subway.js): Eastern Approach's sits in Uralia.
  if (stationByTsid(street.tsid)) return false;
  if (BATTERFLY_CAVE_HUBS.includes(String(street.hubName || ''))) return true;
  return CAVE_WORDS.test(String(street.label || '')) || CAVE_WORDS.test(String(street.internalLabel || ''));
}

/**
 * A street's Batterflies: the count its live glitch.com street page listed
 * (build-street-ecology.mjs, counts.npc_batterfly; 60 streets, evidence in
 * the catalog's `batterflies` map). A street with no evidence has none.
 */
export function batterflyCountForStreet(street = {}) {
  const row = street?.tsid ? ecologyForStreet(street.tsid) : null;
  const n = Math.floor(Number(row?.counts?.npc_batterfly) || 0);
  return n > 0 ? n : 0;
}

/**
 * #1220: how many of a street's Batterflies the research table added (the row's `animalEstimate`,
 * build-street-ecology.mjs applyResearch: the three Vantalu caves), planned aside so they move nothing.
 */
export function batterflyAsideForStreet(street = {}) {
  const row = street?.tsid ? ecologyForStreet(street.tsid) : null;
  const n = Math.floor(Number(row?.animalEstimate?.npc_batterfly) || 0);
  return Math.min(n > 0 ? n : 0, batterflyCountForStreet(street));
}

// ---------------------------------------------------------------------------
// Piggy feeding and Piggy Plop
// ---------------------------------------------------------------------------

export const PIGGY_FEED = Object.freeze({
  xp: 2,
  minBaseCost: 5,
  cropsPerPlop: 3,
  plopEveryMs: 5000,
  seedsPerPlop: [2, 7],
});

/**
 * npc_piggy.js feed 671-674 only sates a hungry Piggy with food of base cost
 * 5 or more: anything cheaper (Cherry, Grain, Plum, Spinach, Rice, Onion,
 * Cucumber) is eaten and leaves the hunger as it was. True for such a snack
 * offered to a Piggy that is hungry (hunger above 0, the state the croak and
 * the subtitle read).
 */
export function piggySnackOnly(state, classTsid) {
  return Number(state?.hunger) > 0 && itemBaseCost(classTsid) < PIGGY_FEED.minBaseCost;
}

/**
 * The line after a feed that did not fill a hungry Piggy (remake copy, Austin's
 * call 2026-11-13: GSJS says nothing, and players kept hearing "I'm about to
 * croak!" after feeding Cherries). Read before the feed; '' when it fills or
 * the Piggy was not hungry.
 */
export function piggySnackLine(state, classTsid, count = 1) {
  if (!piggySnackOnly(state, classTsid)) return '';
  const name = typeof state?.userName === 'string' && state.userName.trim() ? state.userName.trim() : 'Piggy';
  return `The ${name} ate the ${itemLabel(classTsid, count)}, but it's still hungry. Something more filling would help.`;
}

/**
 * #903 (Austin 2026-12-02: feed only as much as still does something, as eating stops at full
 * energy, food.js food_eat 105-116). The most of one food a Piggy takes at once. Glitch took up to
 * a stack (npc_piggy.js feed 628-629: "We will only feed one stack, so limit to stackmax"), but past
 * the first only a crop does more: its count feeds the plops (686-693, 721-727: round(count / 3)
 * seeds, a Pumpkin count * 2). Any other food gives the same 2 XP once (671-674), the same reply (676) and
 * one animals_fed (704) whatever the count, so it is one.
 */
export function piggyFeedMax(classTsid) {
  return isCrop(classTsid) ? itemStackMax(classTsid) : 1;
}

/**
 * What a Piggy says to food that is no crop or herb (ours, Austin 2027-01-01, #2305: "Maybe the pig can complain how they
 * don't like that stuff ... I'll eat anything but this is not what I call food"). It eats it all the same.
 */
export const PIGGY_FUSSY_LINES = Object.freeze([
  "I'll eat anything, but this is not what I call food.",
  'Well, it went down. Got anything from a garden?',
  'I ate that to be polite. A Potato next time?',
  'Hmm. Crunchy in the wrong places. Feed me something good!',
  "One was plenty. Now, a handful of Corn, that's a meal.",
]);

/** PURE: the Piggy's line for that food, '' for a crop or a herb. */
export function piggyFussyLine(classTsid, rng = Math.random) {
  if (isCrop(classTsid)) return '';
  return PIGGY_FUSSY_LINES[Math.min(PIGGY_FUSSY_LINES.length - 1, Math.floor(rng() * PIGGY_FUSSY_LINES.length))];
}

/**
 * npc_animal feed for a Piggy: feed up to one stack at once (#903: piggyFeedMax). Mutates the
 * piggy state and returns the XP, plop entries to queue, the source line,
 * and `snack` (piggySnackLine) when the food did not fill a hungry Piggy.
 */
export function feedPiggyStack(state, classTsid, requested = 1) {
  const s = state || {};
  const count = Math.max(1, Math.min(Math.floor(Number(requested) || 1), piggyFeedMax(classTsid)));
  let xp = 0;
  const snack = piggySnackLine(s, classTsid, count);
  const hungry = Number(s.hunger) !== 0;
  if (itemBaseCost(classTsid) >= PIGGY_FEED.minBaseCost && hungry) {
    satePiggy(s);
    xp = PIGGY_FEED.xp;
  }
  const plops = [];
  const seed = PIGGY_CROP_SEEDS[classTsid];
  if (seed) {
    const crops = s.crops && typeof s.crops === 'object' ? s.crops : (s.crops = {});
    crops[seed] = (Number(crops[seed]) || 0) + count;
    if (seed === 'seed_pumpkin' || crops[seed] >= PIGGY_FEED.cropsPerPlop) {
      crops[seed] = 0;
      plops.push({ type: seed, num: seed === 'seed_pumpkin' ? Math.round(count * 2) : Math.round(count / 3) });
    }
  }
  return {
    count,
    xp,
    plops,
    msg: `You fed the Piggy ${count} ${itemLabel(classTsid, count)}.`,
    snack,
    says: piggyFussyLine(classTsid),
  };
}

/** doPlop: take one plop (2-7 seeds, capped by what is left) off a queue. */
export function takePlop(queue, rng = Math.random) {
  if (!Array.isArray(queue) || !queue.length) return null;
  const head = queue[0];
  const seedCount = Math.min(randInt(PIGGY_FEED.seedsPerPlop[0], PIGGY_FEED.seedsPerPlop[1], rng), head.num);
  if (head.num > seedCount) head.num -= seedCount;
  else queue.shift();
  return { seedClass: head.type, seedCount, more: queue.length > 0 };
}

/** Pending plops per piggy target (shared by content.js and the feature). */
const plopQueues = new Map();

export function queuePlops(target, entries, now = Date.now()) {
  if (!target || !entries?.length) return;
  const row = plopQueues.get(target) || { queue: [], nextAt: now };
  row.queue.push(...entries.map((e) => ({ type: e.type, num: e.num })));
  if (!plopQueues.has(target)) row.nextAt = now;
  plopQueues.set(target, row);
}

/** Plops due now: [{ target, seedClass, seedCount }]. */
export function drainPlops(now = Date.now(), rng = Math.random) {
  const out = [];
  for (const [target, row] of plopQueues) {
    if (now < row.nextAt) continue;
    const plop = takePlop(row.queue, rng);
    if (plop) out.push({ target, seedClass: plop.seedClass, seedCount: plop.seedCount });
    if (!row.queue.length) plopQueues.delete(target);
    else row.nextAt = now + PIGGY_FEED.plopEveryMs;
  }
  return out;
}

export function clearPlopQueues() {
  plopQueues.clear();
}

export function pendingPlopCount() {
  let n = 0;
  for (const row of plopQueues.values()) n += row.queue.length;
  return n;
}

export const PLOP = Object.freeze({
  examineTooltip: 'Take a closer look at this plop',
  sniffTooltip: "It can't hurt to have a little smell",
  tasteTooltip: 'Um ...',
  sniffMsg: "Not bad, actually. You've smelled worse. Indeed you have.",
  tasteMsg: "To be frank, we didn't think anyone would ever choose to taste a Piggy Plop. We're kind of at a loss here. Let's all just go about our business and pretend this never happened.",
  sniffEnergy: 2,
  sniffXp: 2,
});

/** plop.js examine: what the plop turns into. */
export function examinePlop(plop = {}) {
  const seedClass = plop.seedClass || 'seed_corn';
  const seedCount = Number(plop.seedCount) > 0 ? Math.floor(Number(plop.seedCount)) : 1;
  return {
    seedClass,
    seedCount,
    msg: `You found ${seedCount} ${itemLabel(seedClass, seedCount)} in that plop!`,
  };
}

// ---------------------------------------------------------------------------
// Pack side tables: plop contents, baby feed progress, hog-tie timers
// ---------------------------------------------------------------------------

/** Today's pets and nibbles a captured Piggy carries (they belong to the game day they were made). */
const KINSHIP_CARRIED = Object.freeze(['petUsesToday', 'nibbleUsesToday', 'petted', 'nibbled']);

/** Runtime state the feature saves (see normalizeHusbandryPack). */
const packState = { plops: [], babies: {}, hogtie: null, captures: {}, captureCooldownUntil: 0 };

export function husbandryPack() {
  return packState;
}

export function normalizeHusbandryPack(seed = {}) {
  const s = seed && typeof seed === 'object' ? seed : {};
  packState.plops = (Array.isArray(s.plops) ? s.plops : [])
    .filter((p) => p && typeof p.seedClass === 'string')
    .slice(0, 200)
    .map((p) => ({ seedClass: p.seedClass, seedCount: Math.max(0, Math.floor(Number(p.seedCount) || 0)) }));
  packState.babies = {};
  for (const id of Object.keys(BABY_ANIMALS)) {
    const list = Array.isArray(s.babies?.[id]) ? s.babies[id] : [];
    packState.babies[id] = list.slice(0, 50).map((n) => Math.max(0, Math.floor(Number(n) || 0)));
  }
  packState.hogtie = s.hogtie && Number.isFinite(Number(s.hogtie.escapeAt))
    ? {
      escapeAt: Number(s.hogtie.escapeAt),
      nextXpAt: Number(s.hogtie.nextXpAt) || 0,
      name: typeof s.hogtie.name === 'string' ? s.hogtie.name : '',
      ...(s.hogtie.kinship && typeof s.hogtie.kinship === 'object' && typeof s.hogtie.kinship.day === 'string'
        ? { kinship: hogtieKinship(s.hogtie.kinship, 0, s.hogtie.kinship.day) }
        : {}),
    }
    : null;
  packState.captures = {};
  for (const [tsid, at] of Object.entries(s.captures || {})) {
    if (Number.isFinite(Number(at))) packState.captures[tsid] = Number(at);
  }
  packState.captureCooldownUntil = Number(s.captureCooldownUntil) || 0;
  return packState;
}

/** Keep a FIFO side table the same length as the pack count. */
function reconcile(list, count, fill) {
  while (list.length > count) list.shift();
  while (list.length < count) list.push(fill());
  return list;
}

export function reconcilePackPlops(inv) {
  return reconcile(packState.plops, Math.max(0, inv?.plop || 0), () => ({ seedClass: 'seed_corn', seedCount: 1 }));
}

// ---------------------------------------------------------------------------
// Incubation and baby animals
// ---------------------------------------------------------------------------

export const INCUBATION = Object.freeze({
  skill: 'animalhusbandry_1',
  halfwayMs: 30 * 1000,
  completeMs: 60 * 1000,
  giveRadius: 100,
  hatches: Object.freeze({ piggy_egg: 'piglet', butterfly_egg: 'caterpillar', chicken_egg: 'chick' }),
  tooltip: 'Ask this Chicken to incubate a seasoned egg',
  halfwayLine: "I'm almost done with this thing.",
  busyLine: "Sorry, I've already got a bun in the oven. Come back when I have free space for more eggs.",
  noEggLine: "Chickens incubate eggs. You don't have any!",
  twinLine: 'You got a bonus baby animal!',
});

export const INCUBATION_RESPONSES = Object.freeze({
  incubation_start: [
    "Now the chicken is superior, eh? Wait here ONE MINUTE and I'll give it back.",
    "No squeezing while I sit? Ok deal. But, you can't leave for a whole minute. Stay, if you want your animal.",
    "Well, comfortable it isn't... but ok. Deal is that you have to wait a full minute.",
    "I'm egg-static to be of service. That was sarcasm. But whatever ... if you stick around for a minute I'll get 'er done.",
    'At least you appreciate my warm underfeatheredside.  Love it! Also, stick around for sixty seconds or lose it!',
  ],
  incubation_complete: [
    'Ping!',
    'Done! What were you expecting, 3 1/2 minutes?',
    'Buk! It bit my butt! You owe me a beer.',
    'Here. Another new life. A miracle. Thank me later.',
    'Ta DA!',
  ],
});

export function incubationEggOptions(inv = {}) {
  return Object.keys(INCUBATION.hatches)
    .filter((id) => (inv[id] || 0) > 0)
    .map((id) => ({ classTsid: id, label: itemLabel(id), have: inv[id] }));
}

/** Verb availability for a Chicken (null = hidden, like {state:null}). */
export function incubateVerbState(state = {}, learned = []) {
  if (!(learned || []).includes(INCUBATION.skill)) return null;
  if (state.incubatingEgg) return { enabled: false, reason: INCUBATION.busyLine };
  return { enabled: true, reason: '' };
}

export function startIncubation(state, inv, eggClass, now = Date.now(), rng = Math.random) {
  const s = state || {};
  if (s.incubatingEgg) return { ok: false, msg: INCUBATION.busyLine, bubble: INCUBATION.busyLine };
  if (!INCUBATION.hatches[eggClass]) return { ok: false, msg: "Chickens incubate eggs. That isn't one." };
  if ((inv?.[eggClass] || 0) < 1) return { ok: false, msg: INCUBATION.noEggLine, bubble: INCUBATION.noEggLine };
  inv[eggClass] -= 1;
  s.incubatingEgg = eggClass;
  s.incubationStartedAt = now;
  s.incubationHalfwaySaid = false;
  const bubble = pick(INCUBATION_RESPONSES.incubation_start, rng);
  return { ok: true, egg: eggClass, bubble, msg: `You gave the Chicken a ${itemLabel(eggClass)} to incubate.` };
}

/** idle | sitting | halfway | complete */
export function incubationPhase(state = {}, now = Date.now(), timing = INCUBATION) {
  if (!state.incubatingEgg) return 'idle';
  const t = now - (Number(state.incubationStartedAt) || now);
  if (t >= timing.completeMs) return 'complete';
  if (t >= timing.halfwayMs) return 'halfway';
  return 'sitting';
}

export function resetIncubation(state = {}) {
  delete state.incubatingEgg;
  delete state.incubationStartedAt;
  delete state.incubationHalfwaySaid;
}

/** #1408: classTsids of your own eggs currently incubating on Chickens in `interactables`. */
export function activeOwnIncubations(interactables = []) {
  const eggs = [];
  for (const target of interactables || []) {
    if (target?.classId !== 'npc_chicken' || !target.state?.incubatingEgg || target.state.incubBy) continue;
    eggs.push(String(target.state.incubatingEgg));
  }
  return eggs;
}

function incubationEggsPhrase(eggs = []) {
  const n = eggs.length;
  if (n <= 0) return '';
  if (n === 1) return itemLabel(eggs[0], 1);
  const first = eggs[0];
  if (eggs.every((e) => e === first)) return `${n} ${itemLabel(first, n)}`;
  return `${n} eggs`;
}

/** #1408: confirmation prompt before leaving a street while Chickens sit on your eggs. */
export function incubationLeavePromptText(eggs = []) {
  const n = Array.isArray(eggs) ? eggs.length : 0;
  if (n <= 0) return '';
  if (n === 1) {
    return `A Chicken here is still incubating your ${itemLabel(eggs[0], 1)}. Leaving now will lose it. Leave anyway?`;
  }
  const first = eggs[0];
  const what = eggs.every((e) => e === first) ? `your ${itemLabel(first, n)}` : 'your eggs';
  return `${n} Chickens here are still incubating ${what}. Leaving now will lose them. Leave anyway?`;
}

/** #1408: Activity and toast message when leaving (or reloading) loses incubating eggs. */
export function incubationLostNotice(eggs = []) {
  const n = Array.isArray(eggs) ? eggs.length : 0;
  if (n <= 0) return '';
  if (n === 1) {
    return `You left before the Chicken finished incubating your ${itemLabel(eggs[0], 1)}, so the egg was lost.`;
  }
  return `You left before your Chickens finished incubating ${incubationEggsPhrase(eggs)}, so the eggs were lost.`;
}

/** giveIncubatedItem: the hatchling (and a twin with the upgrades) into the pack. */
export function hatchIncubation(state, inv, { upgrades = [], rng = Math.random, maxLuck = false } = {}) {
  const egg = state?.incubatingEgg;
  const itemClass = INCUBATION.hatches[egg];
  if (!itemClass) {
    resetIncubation(state || {});
    return { ok: false };
  }
  const owned = new Set(upgrades || []);
  let count = 1;
  if (owned.has('animal_husbandry_twin_animals_2')) {
    if (rng() < 0.1 || maxLuck) count = 2;
  } else if (owned.has('animal_husbandry_twin_animals_1')) {
    if (rng() < 0.05 || maxLuck) count = 2;
  }
  inv[itemClass] = (inv[itemClass] || 0) + count;
  const babies = packState.babies[itemClass] || (packState.babies[itemClass] = []);
  for (let i = 0; i < count; i += 1) babies.push(0);
  resetIncubation(state);
  return {
    ok: true,
    egg,
    itemClass,
    count,
    bubble: pick(INCUBATION_RESPONSES.incubation_complete, rng),
    counter: `eggs_incubated:${egg}`,
  };
}

export const BABY_ANIMALS = Object.freeze({
  chick: Object.freeze({
    growsInto: 'npc_chicken',
    feedsToGrow: 10,
    eats: (id) => id === 'grain',
    tooltip: 'Chicks like grain',
    emptyMsg: 'With what? Chicks need to eat grain to grow!',
    grewMsg: 'It grew into a Chicken!',
    extraVerb: Object.freeze({
      id: 'smile_at',
      label: 'smile at',
      tooltip: 'Caution: potential disappointment',
      msg: 'The chick stares back at you with its unblinking little eyes. For such a small creature, this is surprisingly unnerving.',
      energy: 0,
      mood: -3,
    }),
  }),
  piglet: Object.freeze({
    growsInto: 'npc_piggy',
    feedsToGrow: 3,
    eats: (id) => isCrop(id),
    tooltip: 'Piglet likes crops',
    emptyMsg: 'With what? Piggies will eat just about anything that grows in the ground!',
    grewMsg: 'It grew into a Piggy!',
    extraVerb: Object.freeze({
      id: 'hum_to',
      label: 'hum to',
      tooltip: 'A mood brightener. Costs 2 energy',
      msg: 'You hum an off-key hum. Fortunately, piggies are tone deaf. The piglet squirms delightedly. You squirm a little bit, too.',
      energy: -2,
      mood: 2,
    }),
  }),
  caterpillar: Object.freeze({
    growsInto: 'npc_butterfly',
    feedsToGrow: 1,
    eats: (id) => isBubble(id),
    tooltip: 'Caterpillar likes bubbles',
    emptyMsg: 'With what? Caterpillars like leaves and things that pop.',
    grewMsg: 'It grew into a Butterfly!',
    extraVerb: null,
  }),
});

/**
 * #2027 (Austin Option A): order animal Feed What? menus with raw crops / cheap foods first
 * (ascending baseCost, then alphabetical label, then classTsid) so expensive cooked meals
 * like Abbasid Ribs never sit at the front of the list.
 */
export function compareFeedFood(a, b) {
  const ca = itemBaseCost(a.classTsid);
  const cb = itemBaseCost(b.classTsid);
  const pa = ca > 0 ? ca : Number.MAX_SAFE_INTEGER;
  const pb = cb > 0 ? cb : Number.MAX_SAFE_INTEGER;
  if (pa !== pb) return pa - pb;
  const la = String(a.label || '').toLowerCase();
  const lb = String(b.label || '').toLowerCase();
  if (la !== lb) return la < lb ? -1 : 1;
  return a.classTsid < b.classTsid ? -1 : a.classTsid > b.classTsid ? 1 : 0;
}

export function babyFoodOptions(babyClass, inv = {}) {
  const baby = BABY_ANIMALS[babyClass];
  if (!baby) return [];
  return Object.keys(inv)
    .filter((id) => (inv[id] || 0) > 0 && baby.eats(id))
    .map((id) => ({ classTsid: id, label: itemLabel(id), have: inv[id] }))
    .sort(compareFeedFood);
}

/**
 * Feed the first baby of a class in the pack one food. Returns { grew } when
 * it reaches full size: the caller places the grown animal on the street and
 * removes the baby from the pack (this function already did).
 */
export function feedBaby(babyClass, inv, foodClass) {
  const baby = BABY_ANIMALS[babyClass];
  if (!baby) return { ok: false, msg: "That isn't a baby animal." };
  if ((inv?.[babyClass] || 0) < 1) return { ok: false, msg: `You have no ${itemLabel(babyClass)}.` };
  if (!baby.eats(foodClass) || (inv[foodClass] || 0) < 1) return { ok: false, msg: baby.emptyMsg };
  const list = reconcile(packState.babies[babyClass] || (packState.babies[babyClass] = []), inv[babyClass], () => 0);
  inv[foodClass] -= 1;
  list[0] = (list[0] || 0) + 1;
  const xp = 2;
  if (list[0] >= baby.feedsToGrow) {
    list.shift();
    inv[babyClass] -= 1;
    return { ok: true, xp, grew: baby.growsInto, msg: baby.grewMsg, counter: `animals_grown:${babyClass}`, fed: baby.feedsToGrow, need: baby.feedsToGrow };
  }
  return { ok: true, xp, grew: null, msg: `You fed the ${itemLabel(babyClass)} one ${itemLabel(foodClass)}.`, fed: list[0], need: baby.feedsToGrow };
}

export function babyProgress(babyClass, inv = {}) {
  const baby = BABY_ANIMALS[babyClass];
  if (!baby) return null;
  const list = reconcile(packState.babies[babyClass] || (packState.babies[babyClass] = []), inv[babyClass] || 0, () => 0);
  return { fed: list[0] || 0, need: baby.feedsToGrow };
}

// ---------------------------------------------------------------------------
// Naming (Animal Kinship V)
// ---------------------------------------------------------------------------

export const NAMING = Object.freeze({
  skill: 'animalkinship_5',
  maxLength: 32,
  renameAfterS: 3600,
  questCounters: Object.freeze({ npc_piggy: 'piggies_named', npc_butterfly: 'butterflies_named', npc_chicken: 'chickens_named' }),
  nameTooltip: (label) => `Give this ${label} a name`,
  renameTooltip: (label) => `Change this ${label}'s name`,
});

export const NAMEABLE_ANIMALS = Object.freeze({
  npc_piggy: 'Piggy',
  npc_chicken: 'Chicken',
  npc_butterfly: 'Butterfly',
  npc_batterfly: 'Batterfly',
});

/**
 * Unified NFC Unicode object naming rule (Report #1320 / I487, Option A; js/object-names.js):
 * Unicode letters, Unicode numbers, spaces and ' - . , ! ? ¡ ¿; curly apostrophes normalized to
 * straight `'`, whitespace collapsed and trimmed, capped at 32 characters, requiring at least one
 * letter or number. The realtime server cleans street animals by the same rule (objects_pigs.go
 * sanitizeAnimalName / object_names.go).
 */
export const ANIMAL_NAME_DROP = OBJECT_NAME_DROP;
export const ANIMAL_NAME_NEEDS = OBJECT_NAME_NEEDS;

export function sanitizeAnimalName(value) {
  return sanitizeObjectName(value, { max: NAMING.maxLength }).name;
}

/** A name as it is saved: unified NFC Unicode rule (js/object-names.js), then the word filter. */
export function animalNameAsSaved(value) {
  return filterText(sanitizeAnimalName(value));
}

/** #604: what each kind spells, for the naming box's hint. */
export const NAMING_KIND_PLURALS = Object.freeze({ npc_piggy: 'Piggies', npc_chicken: 'Chickens', npc_butterfly: 'Butterflies', npc_batterfly: 'Batterflies' });

/**
 * PURE (#604, #1320): the naming box's live hint while you type. Uses the unified NFC Unicode
 * object-name rule (js/object-names.js): up to 32 characters of Unicode letters, numbers, spaces
 * and ' - . , ! ? ¡ ¿. { saved, ok, rule, savedLine }:
 * `ok` false when no letter or number would be left (OK is then off); `rule` the line about the
 * characters (only when some will be dropped); `savedLine` the name as it will be saved (only when
 * it differs from what was typed), or that nothing would be left.
 */
export function animalNameHint(classId, typed) {
  const raw = String(typed ?? '');
  const { name: cleaned, stripped, ok: cleanOk } = sanitizeObjectName(raw, { max: NAMING.maxLength });
  const saved = cleanOk ? filterText(cleaned) : cleaned;
  const ok = cleanOk && OBJECT_NAME_NEEDS.test(saved);
  const who = NAMING_KIND_PLURALS[classId] || 'Animals';
  const rule = stripped ? `${who} only spell ${OBJECT_NAME_RULE_CHARS}.` : '';
  const rawCollapsed = raw.normalize('NFC').replace(/\s+/gu, ' ').trim();
  let savedLine = '';
  if (!ok && rawCollapsed) savedLine = 'Nothing would be left to save.';
  else if (ok && (stripped || saved !== rawCollapsed)) savedLine = `Saved as: ${saved}`;
  return { saved, ok, rule, savedLine };
}

/** animal_naming.js canName for the solo remake (the player id is constant). */
export function canNameAnimal(state = {}, { learned = [], playerId = 'player', nowS = Math.floor(Date.now() / 1000), ownYard = false } = {}) {
  if (!(learned || []).includes(NAMING.skill)) return false;
  if (ownYard) return true;
  if (!state.userName) return true;
  if (state.namer === playerId) return true;
  if (!state.namedOn || nowS - Number(state.namedOn) > NAMING.renameAfterS) return true;
  return false;
}

/** Name / Rename verb rows ({state:null} → omitted). */
export function namingVerbs(classId, state = {}, ctx = {}) {
  const label = NAMEABLE_ANIMALS[classId];
  if (!label || !canNameAnimal(state, ctx)) return [];
  if (!state.userName) {
    return [{ id: 'name', label: 'name', sort: 57, tooltip: NAMING.nameTooltip(label), enabled: true }];
  }
  return [{ id: 'rename', label: 'rename', sort: 58, tooltip: NAMING.renameTooltip(label), enabled: true }];
}

export function nameAnimal(classId, state, value, ctx = {}) {
  if (!canNameAnimal(state, ctx)) return { ok: false, reason: "You can't name this animal right now." };
  // The word filter (the remake's own addition, js/word-filter.js): a bad word is kept as a grawlix.
  const cleaned = sanitizeObjectName(value, { max: NAMING.maxLength });
  const name = cleaned.ok ? filterText(cleaned.name) : '';
  if (!ANIMAL_NAME_NEEDS.test(name)) return { ok: false, reason: OBJECT_NAME_NEEDS_MSG };
  if (name === state.userName) return { ok: false, reason: 'unchanged' };
  const previous = state.userName || '';
  state.userName = name;
  state.namer = ctx.playerId || 'player';
  state.namedOn = Number.isFinite(ctx.nowS) ? ctx.nowS : Math.floor(Date.now() / 1000);
  return {
    ok: true,
    name,
    stripped: cleaned.stripped,
    previous,
    bubble: `And they shall call me "${name}"`,
    counter: `animals_named:${classId}`,
    questCounter: NAMING.questCounters[classId] || null,
  };
}

/** getLabel: "A Piggy Named Wilbur". */
export function namedAnimalLabel(classId, state = {}, fallback = '') {
  const label = NAMEABLE_ANIMALS[classId] || fallback || classId;
  return state?.userName ? `A ${label} Named ${filterText(state.userName)}` : fallback || label;
}

// ---------------------------------------------------------------------------
// Herdkeeping: capture, hog-tied piggies, Magic Sticks
// ---------------------------------------------------------------------------

export const HERDKEEPING = Object.freeze({
  skill: 'herdkeeping_1',
  bait: 'pig_bait',
  energy: 20,
  chance: 0.75,
  successMood: 30,
  successXp: 50,
  failMood: 30,
  /** piggy_capture_cooldown duration (s). */
  cooldownMs: 600 * 1000,
  /** achievements_place_time_ago_enough('piggies_captured', tsid, 60*24*24*7) (s). */
  locationCooldownMs: 60 * 24 * 24 * 7 * 1000,
  tooltip: 'Hogtie this Piggy. Uses 1 Bait',
  handsFull: 'Your hands are full. You already have a Piggy to deal with!',
  locationLimit: 'You can only capture one piggy per location per 42 game-days...',
  exhausted: 'You are too exhausted to capture another Piggy right now.',
  noSkill: 'You need to know Herdkeeping to attempt capture.',
  packFull: "There's no room in your pack!",
  noEnergy: "You don't have enough energy to do that",
  noBait: "The piggy ran away! You'll need something in your inventory with which to lure it.",
  hogtieTickMs: 30 * 1000,
  hogtieTickLine: 'Be careful, you can lose the Piggy any minute!',
  escapeLine: 'Your pig has escaped! Oh, cruel fortune!',
  escapeChance: 0.1666667,
  escapeStepMs: 5 * MINUTE,
  releaseTooltip: 'Release the Piggy here',
  // R64: hogtied_piggy.js verbs.drop conditions are {state: null}, which hide Drop (Release lets
  // it go). Drop shows greyed with this hint, as the Garden Gnome's does. Its second line points to
  // OMG, Bacon!'s carry rule (js/snap-subjects.js).
  useRelease: 'Use Release to set the Piggy down. For OMG, Bacon!, carry it and be in the photo yourself.',
});

export const PIGGY_CAPTURE_RESPONSES = Object.freeze({
  capture_failed: [
    "No way, dude! I'm not a one-Glitch piggy.",
    "Man, I'm totally not ready to settle down.",
    'I like to think of myself as a free spirit.',
    "Not today, friend. I'm happy chewing on this gnarly patch.",
    "No, dude. I'm dandy just hangin' out here. Mañana.",
  ],
  capture_released: [
    'FREEEEEEEDOM!!!',
    'Pigs like us: totally born to run, dude!',
    'YES! I feel the wind blowing up my snout once more!',
    'Another victory for the pig liberation front!',
    'I am not a captive meat repository! I am a free pig!',
    'Free! Free to be the pig I long to be!',
    'Free to waddle! Waddle like the wind!',
    'I was born to roam, friend.',
  ],
});

/** Capture verb state (conditions in source order). */
export function captureVerbState({ inv = {}, learned = [], energy = 0, streetTsid = '', now = Date.now(), ownYard = false, packFull = false, depressing = false } = {}) {
  if ((inv.hogtied_piggy || 0) > 0) return { enabled: false, reason: HERDKEEPING.handsFull };
  const last = packState.captures[streetTsid];
  // No location cooldown where animals are sad (npc_piggy.js 383-386).
  if (!ownYard && !depressing && Number.isFinite(last) && now - last < HERDKEEPING.locationCooldownMs) {
    return { enabled: false, reason: HERDKEEPING.locationLimit };
  }
  if (now < packState.captureCooldownUntil) return { enabled: false, reason: HERDKEEPING.exhausted };
  if (!(learned || []).includes(HERDKEEPING.skill)) return { enabled: false, reason: HERDKEEPING.noSkill };
  if (packFull) return { enabled: false, reason: HERDKEEPING.packFull };
  if (energy <= HERDKEEPING.energy) return { enabled: false, reason: HERDKEEPING.noEnergy };
  return { enabled: true, reason: '' };
}

/** Geometric escape timer: attempts × 5 minutes at 1-in-6 per attempt. */
export function hogtieEscapeDelayMs(chance = HERDKEEPING.escapeChance, rng = Math.random) {
  let u = rng();
  if (u < 0.0000001) u = 0.0000001;
  const attempts = Math.floor(Math.log(u) / Math.log(1 - chance)) + 1;
  return attempts * HERDKEEPING.escapeStepMs;
}

/**
 * Capture a Piggy. Mutates pc/inv/pack state. On success the caller removes
 * the piggy from the street (`removePiggy`). `sad` is isSad() (always
 * captured, 439-444); `depressing` is locationIsDepressing() (no location
 * cooldown, 383-386) and defaults to `sad`: a piggy sulking from crowding
 * (js/animal-crowding.js) is sad but still minds the cooldown.
 */
export function capturePiggy(state, { pc, inv, learned = [], streetTsid = '', now = Date.now(), ownYard = false, sad = false, depressing = sad, rng = Math.random } = {}) {
  const gate = captureVerbState({ inv, learned, energy: pc?.energy || 0, streetTsid, now, ownYard, depressing });
  if (!gate.enabled) return { ok: false, msg: gate.reason };
  const effects = { energy: 0, mood: 0, xp: 0, items: {} };
  if ((inv.pig_bait || 0) < 1) return { ok: false, msg: HERDKEEPING.noBait, effects };
  inv.pig_bait -= 1;
  effects.items.pig_bait = -1;
  // npc_piggy.js 426: metabolics_lose_energy(20) (nothing while dead).
  const lost = loseEnergy(pc, HERDKEEPING.energy);
  effects.energy = lost ? -lost : 0;
  // A sad piggy is happy to be captured (npc_piggy.js 439-444).
  if (rng() < HERDKEEPING.chance || sad) {
    inv.hogtied_piggy = (inv.hogtied_piggy || 0) + 1;
    effects.items.hogtied_piggy = 1;
    // npc_piggy.js 451: metabolics_add_mood(30), nothing while dead (inc_metabolics.js 79-86).
    effects.mood = gainMetabolic(pc, 'mood', HERDKEEPING.successMood);
    if (!ownYard) {
      // npc_piggy.js 460: stats_add_xp(50, false) takes the mood bonus.
      effects.xp = grantMoodXp(pc, HERDKEEPING.successXp);
    }
    packState.captures[streetTsid] = now;
    if (!ownYard) packState.captureCooldownUntil = now + HERDKEEPING.cooldownMs;
    packState.hogtie = {
      escapeAt: now + hogtieEscapeDelayMs(HERDKEEPING.escapeChance, rng),
      nextXpAt: now + HERDKEEPING.hogtieTickMs,
      name: state?.userName || '',
      // npc_piggy.js 478-494: petters, nibblers and the package limits go into the hog-tie.
      kinship: hogtieKinship(state, now),
    };
    return {
      ok: true,
      captured: true,
      effects,
      questCounter: ownYard ? null : 'pigs_hogtied',
      counter: 'piggies_captured:npc_piggy',
      msg: 'You captured a Piggy!',
    };
  }
  const before = pc.mood || 0;
  // npc_piggy.js 515: a failed capture is metabolics_lose_mood(30) (G300: nothing while dead).
  loseMood(pc, HERDKEEPING.failMood);
  effects.mood = (pc.mood || 0) - before;
  return { ok: false, attempted: true, effects, bubble: pick(PIGGY_CAPTURE_RESPONSES.capture_failed, rng), msg: 'You failed to capture the Piggy.' };
}

/** released(): the hog-tied piggy becomes a normal piggy (mood 0) here. */
function hogtieKinship(state, now, day = getGameDayKey(now)) {
  const out = { day };
  for (const key of KINSHIP_CARRIED) {
    const v = state?.[key];
    if (typeof v === 'boolean') out[key] = v;
    else if (Number.isFinite(Number(v)) && v != null) out[key] = Math.max(0, Math.floor(Number(v)));
  }
  return out;
}

export function releaseHogtied(inv, rng = Math.random, now = Date.now()) {
  if ((inv?.hogtied_piggy || 0) < 1) return { ok: false, msg: 'You have no Hog-tied Piggy.' };
  inv.hogtied_piggy -= 1;
  const name = packState.hogtie?.name || '';
  // hogtied_piggy.js 197-213: released, it remembers who petted and nibbled it today.
  const carried = packState.hogtie?.kinship;
  const kinship = carried && carried.day === getGameDayKey(now)
    ? Object.fromEntries(KINSHIP_CARRIED.filter((k) => carried[k] != null).map((k) => [k, carried[k]]))
    : {};
  packState.hogtie = inv.hogtied_piggy > 0
    ? { escapeAt: Date.now() + hogtieEscapeDelayMs(HERDKEEPING.escapeChance, rng), nextXpAt: Date.now() + HERDKEEPING.hogtieTickMs, name: '' }
    : null;
  return { ok: true, name, kinship, bubble: pick(PIGGY_CAPTURE_RESPONSES.capture_released, rng) };
}

/** hog_tie buff tick + escape timer. Returns { xp, escaped }. */
export function stepHogtie(inv, now = Date.now()) {
  const h = packState.hogtie;
  if (!h || (inv?.hogtied_piggy || 0) < 1) {
    if (h && (inv?.hogtied_piggy || 0) < 1) packState.hogtie = null;
    return { xp: 0, escaped: false };
  }
  let xp = 0;
  while (h.nextXpAt && now >= h.nextXpAt && xp < 20) {
    xp += 1;
    h.nextXpAt += HERDKEEPING.hogtieTickMs;
  }
  return { xp, escaped: now >= h.escapeAt };
}

export const MAGIC_STICKS = Object.freeze({
  magic_pig_stick: Object.freeze({ animal: 'npc_piggy', label: 'Pig Stick', upgrade: 'herdkeeping_pig_stick', radiusTooltip: 'Set how close Piggies stick to the Pig Stick!' }),
  magic_chicken_stick: Object.freeze({ animal: 'npc_chicken', label: 'Chicken Stick', upgrade: 'herdkeeping_chicken_stick', radiusTooltip: 'Set how close Chickens stick to the Chicken Stick!' }),
  magic_butterfly_stick: Object.freeze({ animal: 'npc_butterfly', label: 'Butterfly Stick', upgrade: 'herdkeeping_butterfly_stick', radiusTooltip: 'Set how close Butterflies stick to the Butterfly Stick!' }),
});

export const STICK_DISTANCE = 250;

/**
 * #810: is x inside a Magic Pig Stick's window? npc_piggy.js move_limits ({ x, w }: the stick's x and
 * distance) bounded every food search: onContainerItemAdded 1395-1406 (food dropped), onContainerItemStateChanged
 * 1417-1430 (a tree worked) and onTwiceDaily 1880-1910 (the tick's search) skip food outside x - w .. x + w.
 * `limits` is { x, w } or a placed stick { x, distance }; no limits (no stick) or no x: inside. PURE.
 */
export function insideStickWindow(limits, x) {
  if (!limits || !Number.isFinite(Number(limits.x))) return true;
  const at = Number(x);
  if (!Number.isFinite(at)) return true;
  const w = Number(limits.w ?? limits.distance);
  const reach = Number.isFinite(w) && w >= 0 ? w : STICK_DISTANCE;
  return at >= Number(limits.x) - reach && at <= Number(limits.x) + reach;
}
export const STICK_RADIUS_CHOICES = Object.freeze([
  { label: 'Very wide', value: 300 },
  { label: 'Kinda wide', value: 200 },
  { label: 'Medium', value: 150 },
  { label: 'Tight', value: 100 },
  { label: 'Very Tight', value: 50 },
]);

/**
 * Where these work (Austin 2026-11-28, reversing G697 / #299 of 2026-11-13: "If the backyard
 * collectors worked in Glitch, let's do the same"): in every home location the player owns. In
 * Glitch a Magic Stick placed "in a location you own" (magic_pig_stick.js 58, 90) and a collector
 * worked wherever pc.location.pols_is_pol() (meat_collector.js / butterfly_milker.js verbs.drop
 * 74-91), true for any owned home location (locations/inc_pols.js 726-734: is_home || home_id):
 * the home street, the house with its back yard, and the Tower (locations/tower.js 3-8: is_home,
 * home_id 'tower', isOwnable). Each item's description: "This tool only works in your yard or on
 * your home street." (butterfly_milker.js 488). As in Glitch there are three such locations, each
 * one herd (herdPlaceOf): the home street; the house, every floor of it and its back yard (Glitch's
 * house was one location with its floors in it, inc_homes.js homes_add_floor_at 189-219, so a
 * collector on any floor worked on every animal in the house); and the Tower, all its floors
 * (tower.js: a location of its own). Each animal, stick, machine and pile keeps its floor (`floor`,
 * 0 when absent: the ground floor and back yard) and is drawn there only. The house's wall at its
 * left end keeps the back yard's animals out of the rooms (yard-wander.js YARD_WALL_DX, inc_homes.js
 * 1425-1431).
 */
export const STICK_PLACE_ONLY = 'You can only place this in a location you own: your yard, your house, your treehouse, your apartment, your Tower or your home street.';

/** A home place's dropped-stack key: home street, house (ground + upper floors), treehouse, apartment, or Tower floor (#1686). */
// R99: RH_HOME_TREE_1, RH_HOME_APT_1: a second treehouse's or apartment's, a location of its own (js/home-rooms.js).
// A model home's is its number's: RH_HOME_MODEL_1.
const HERD_HOME_KEY = /^RH_HOME_(EXT|INT|TREE(_\d{1,2})?|APT(_\d{1,2})?|FLOOR_\d+|TOWER_\d+)$/;
const modelHerd = (key) => (/_\d{1,2}$/.test(key) && homeRoomOfKey(key)?.kind === 'model' ? key : '');

export function isHerdHomeKey(key) {
  return HERD_HOME_KEY.test(String(key || '')) || modelHerd(String(key || '')) !== '';
}

/** The herds: home street, house (all floors + back yard), treehouse (interior + yard), apartment, and Tower (all floors). */
export const STREET_HERD = 'RH_HOME_EXT';
export const HOUSE_HERD = 'RH_HOME_INT';
export const TREEHOUSE_HERD = 'RH_HOME_TREE';
export const APARTMENT_HERD = 'RH_HOME_APT';
export const TOWER_HERD = 'RH_HOME_TOWER';

/**
 * A home place's dropped-stack key as its location's herd and the floor in it ({ herd, floor }), or
 * null: RH_HOME_EXT the street; RH_HOME_INT (floor 0) and RH_HOME_FLOOR_<n> the house; RH_HOME_TREE
 * the treehouse; RH_HOME_APT the apartment; RH_HOME_TOWER_<n> the Tower.
 */
export function herdPlaceOf(key) {
  const k = String(key || '');
  if (k === STREET_HERD) return { herd: STREET_HERD, floor: 0 };
  if (k === HOUSE_HERD) return { herd: HOUSE_HERD, floor: 0 };
  if (k === TREEHOUSE_HERD) return { herd: TREEHOUSE_HERD, floor: 0 };
  if (k === APARTMENT_HERD) return { herd: APARTMENT_HERD, floor: 0 };
  if (/^RH_HOME_(TREE|APT)_\d{1,2}$/.test(k) || modelHerd(k)) return { herd: k, floor: 0 };
  let m = /^RH_HOME_FLOOR_(\d+)$/.exec(k);
  if (m) return { herd: HOUSE_HERD, floor: Number(m[1]) };
  m = /^RH_HOME_TOWER_(\d+)$/.exec(k);
  if (m) return { herd: TOWER_HERD, floor: Number(m[1]) };
  return null;
}

/** The floor a herd row stands on (0 when it names none: the ground floor, the back yard, the street). */
export function rowFloor(row) {
  return Math.max(0, Math.floor(Number(row?.floor) || 0));
}

/**
 * The home location the player stands in and owns, as its herd's key ('' anywhere else): the place's
 * dropped-stack key (engine.dropTsid: RH_HOME_EXT, RH_HOME_INT, RH_HOME_FLOOR_<n>, RH_HOME_TOWER_<n>).
 * A visit to someone else's home is not yours (homeContext). Without a home context (tests), any home key.
 */
export function herdHomeKey(engine) {
  const tsid = String(engine?.streetTsid || '');
  if (!tsid.startsWith('RH_HOME_')) return '';
  const home = typeof engine?.homeContext === 'function' ? engine.homeContext() : null;
  if (home && !(home.inHome && home.owned)) return '';
  const key = String(engine?.dropTsid || tsid);
  return isHerdHomeKey(key) ? key : '';
}

export function stickPlaceState(classTsid, { learned = [], ownYard = false, placed = [] } = {}) {
  const def = MAGIC_STICKS[classTsid];
  if (!def) return { enabled: false, reason: '' };
  if (!ownYard) return { enabled: false, reason: STICK_PLACE_ONLY };
  if (!(learned || []).includes(HERDKEEPING.skill)) return { enabled: false, reason: 'You need to know Herdkeeping to use this.' };
  if ((placed || []).some((p) => p.classTsid === classTsid)) return { enabled: false, reason: `You already have a ${def.label} here.` };
  return { enabled: true, reason: '' };
}

// ---------------------------------------------------------------------------
// Remote Herdkeeping: Meat Collector, Butterfly Milker, Piggy Feeder
// ---------------------------------------------------------------------------
// `inoperable`: the source's refusal (butterfly_milker.js 87, meat_collector.js 87: "is inoperable. You can
// use only a ... in a back yard."), naming every place it works, after the description (see STICK_PLACE_ONLY).

export const REMOTE_SKILL = 'remoteherdkeeping_1';

const WORKS_AT_HOME = 'It only works in your yard, your house, your treehouse, your apartment, your Tower or on your home street.';

export const REMOTE_MACHINES = Object.freeze({
  meat_collector: Object.freeze({
    label: 'Meat Collector',
    animal: 'npc_piggy',
    output: 'meat',
    capacity: 60,
    intervalMin: 24,
    questCounter: 'meat_collected',
    fullFlag: 'meat_collector_full',
    fullPrompt: 'Your Meat Collector is full! Come back to your house to collect from it.',
    collectTooltip: 'Retrieve any meat inside',
    placeTooltip: 'Place this Meat Collector here',
    inoperable: `This Meat Collector is inoperable here. ${WORKS_AT_HOME}`,
  }),
  butterfly_milker: Object.freeze({
    label: 'Butterfly Milker',
    animal: 'npc_butterfly',
    output: 'milk_butterfly',
    capacity: 80,
    intervalMin: 24,
    questCounter: 'milk_collected',
    fullFlag: 'butterfly_milker_full',
    fullPrompt: 'Your Butterfly Milker is full! Come back to your house to collect from it.',
    collectTooltip: 'Retrieve any milk inside',
    placeTooltip: 'Place this Butterfly Milker here',
    inoperable: `This Butterfly Milker is inoperable here. ${WORKS_AT_HOME}`,
  }),
  piggy_feeder: Object.freeze({
    label: 'Piggy Feeder',
    animal: 'npc_piggy',
    output: null,
    capacity: 80,
    intervalMin: 20,
    depositTooltip: 'Stock with food for the piggies',
    placeTooltip: 'Place this Piggy Feeder here',
    inoperable: `This Piggy Feeder is inoperable here. ${WORKS_AT_HOME}`,
  }),
});

/**
 * The warning a new collector or milker gives when there are many in its location (meat_collector.js /
 * butterfly_milker.js verbs.drop 74-85: find_items in this.container, the location): at 5 and at 10.
 * `count` counts the new one. The Piggy Feeder never warns (piggy_feeder.js has a plain drop).
 */
export function machineCrowdWarning(classTsid, count) {
  const many = classTsid === 'butterfly_milker' ? 'milkers' : classTsid === 'meat_collector' ? 'collectors' : '';
  if (!many) return '';
  if (count >= 10) return `WARNING: You have so many ${many} now that you are freaking the animals out a bit. You shouldn't add any more, for sure!`;
  if (count >= 5) return `Warning: Too many ${many} can confuse the animals and make collection less efficient.`;
  return '';
}

export const BUTTERFLY_LIFE_POINTS = 400;

// ---------------------------------------------------------------------------
// A Chicken's and a Butterfly's life (W147, Austin 2026-12-25: "as in Glitch")
// ---------------------------------------------------------------------------

/** instanceProps.life_points: npc_chicken.js 36 and npc_butterfly.js 31. */
export const ANIMAL_LIFE = Object.freeze({ npc_chicken: 2000, npc_butterfly: BUTTERFLY_LIFE_POINTS });

/**
 * What takes of it: a squeeze (npc_chicken.js onSqueezeComplete 1436) and an egg hatched (doneIncubating
 * 926), a milking by hand (npc_butterfly.js onMilkComplete 1212). The Butterfly Milker's is advanceYard's.
 */
export const ANIMAL_LIFE_COST = Object.freeze({ 'npc_chicken:squeeze': 1, 'npc_chicken:hatch': 10, 'npc_butterfly:milk': 2 });

/**
 * The end of it (removeLifePoints, npc_chicken.js 1641-1672, npc_butterfly.js 1533-1562): 50 iMG to
 * whoever's hands it was, one of the source's goodbyes (ascend_to_higher_plain, npc_chicken.js 2418-2429,
 * npc_butterfly.js 1835-1846), the smoke puff 5.5 s on, and gone at 6 s, leaving nothing.
 */
export const ASCEND = Object.freeze({
  xp: 50,
  puffMs: 5500,
  goneMs: 6000,
  goneLine: 'It is on its way to a higher plane.',
  lines: Object.freeze({
    npc_chicken: Object.freeze([
      "Next time, I'm coming back as a piggy!",
      'Peace! Merciful, unsqueezable peace. Ah…',
      'Thanks! Released from this squeezy, egg-sitty toil. Finally.',
      'So long a life, so many squeezes, so many eggs.',
      'Is it over? Really? Oh, thank you. You, I like.',
      "I'll miss the squeezes. I suppose.",
      'Goodbye, cruel-ish world.',
      "That was it? Life? Meh. Could've been worse.",
      "I get to go?!? Happy! I'm happy! This is what happy must be like!",
      "I've no more grain to give. My last egg is sat. Now, I rest.",
    ]),
    npc_butterfly: Object.freeze([
      'k flutterin off now. bai!',
      'k bai!!!!1!',
      'g2g byeeeeeee!!!!!!!!',
      '<3 u bai!!! have a nice life!!!',
      '{{{{hugz}}}}} byeeeee!!!',
      'No moar milx! Dyin now! Yay bai!!',
      'OMG back 2 Cosma!!! I <3 U!!!',
      'g2g!',
      'Done?! I won?!? YAY!!!',
      'l8rs! /Nevrs! Bai bai bai 4eva!!!!!!!!',
    ]),
  }),
});

/**
 * The life an animal's state has left, its fields put right. `lifeSince` marks a state whose life is
 * counted: one without it is from before W147 and starts whole (a Butterfly the Milker had worn down
 * too), so nobody's animal goes the first time it is used. 0 for a class with no life to lose.
 */
export function ensureAnimalLife(classId, state) {
  const whole = ANIMAL_LIFE[classId];
  if (!whole || !state) return 0;
  const left = Number(state.lifePoints);
  if (state.lifeSince !== 1 || state.lifePoints === '' || state.lifePoints == null || !Number.isFinite(left)) state.lifePoints = whole;
  else state.lifePoints = Math.min(whole, left);
  state.lifeSince = 1;
  return state.lifePoints;
}

/**
 * removeLifePoints 1649-1653: a use counts at a home (pols_is_pol), and on a public street only while
 * there is another of the class there (`population`, countItemClass). True when it was the last of it.
 */
export function useAnimalLife(classId, state, verb, { home = false, population = 1 } = {}) {
  const cost = ANIMAL_LIFE_COST[`${classId}:${verb}`];
  if (!cost || !state) return false;
  const left = ensureAnimalLife(classId, state);
  if (!home && !(population > 1)) return false;
  state.lifePoints = Math.max(0, left - cost);
  return state.lifePoints <= 0;
}

/**
 * The activity line: the source's for a Butterfly (npc_butterfly.js 1310), said of a Chicken too (which had
 * none), by its name if it has one, and kindly.
 */
export function ascendLine(classId, name = '', by = '') {
  const who = name || (classId === 'npc_chicken' ? 'The chicken' : 'The butterfly');
  const life = by ? `, after a long and well-${classId === 'npc_chicken' ? 'squeezed' : 'milked'} life` : '';
  return `${who} ascends to a higher plane${life}.`;
}
export const HALF_DAY_MS = GAME_DAY_MS / 2;

/** onChangeInterval: production upgrades shorten collection to 22 / 20 minutes. */
export function machineIntervalMs(classTsid, upgrades = []) {
  const def = REMOTE_MACHINES[classTsid];
  if (!def) return 0;
  if (classTsid === 'piggy_feeder') return def.intervalMin * MINUTE;
  const owned = new Set(upgrades || []);
  if (owned.has('remoteherdkeeping_production_2')) return 20 * MINUTE;
  if (owned.has('remoteherdkeeping_production_1')) return 22 * MINUTE;
  return def.intervalMin * MINUTE;
}

export function createMachine(classTsid, x, now = Date.now()) {
  return { classTsid, x: Math.round(Number(x) || 0), inside: 0, nextAt: now + machineIntervalMs(classTsid), fullNotified: false };
}

export function machineLabel(machine) {
  const def = REMOTE_MACHINES[machine?.classTsid];
  if (!def) return '';
  return `${def.label} (${machine.inside || 0}/${def.capacity})`;
}

/** isLeftMost: the left-most collector of its class that is not full does the work. */
function isLeftMost(machine, machines) {
  const def = REMOTE_MACHINES[machine.classTsid];
  if ((machine.inside || 0) >= def.capacity) return false;
  return !machines.some((m) => m !== machine && m.classTsid === machine.classTsid && m.x <= machine.x && (m.inside || 0) < def.capacity);
}

/**
 * npc_animal onTwiceDaily (js/animal-mood.js): mood -1 each game day unless
 * petted since the last one, the other yard piggies cheer up a mood-0 piggy,
 * hunger +1 each half day below 2, then only on the daily tick, croaking at
 * 10 with the 50% starvation roll: the yard herd is yours, so it can die
 * (PIGGY_STARVATION_DEATH). The yard is never a depressing place, but a
 * piggy sulking from crowding (crowdSadUntil, js/animal-crowding.js) skips
 * its tick. A hungry piggy eats a stack on the ground or a fruit off a
 * yard tree at once (yardFoodFinder), besides the Piggy Feeder pass below.
 */
function hungerTick(subject, animals, rng, at, findFood) {
  const neighbourMoods = animals
    .filter((a) => a !== subject && a.classId === 'npc_piggy')
    .map((a) => a.state.mood);
  // A piggy sulking from crowding skips the tick (onTwiceDaily 1834: isSad()).
  return piggyTwiceDailyTick(subject.state, { neighbourMoods, owned: true, rng, sad: isCrowdSad(subject.state, at), findFood });
}

/**
 * The yard's food for a hungry piggy's tick (npc_piggy.js onTwiceDaily
 * 1879-1915, then 1977-2018): a food stack on the ground first, else a tree
 * with fruit. `food.stacks` are the yard's dropped stacks ({ classTsid,
 * count, x }); `food.trees` are tree states with a fruitCount (the yard's
 * grown Patch trees). A placed Magic Pig Stick ({ x, distance }) limits the
 * stacks (and a tree with an x) to x ± distance (move_limits 1880-1883, 1899,
 * 1908; insideStickWindow); the remake keeps no x for a yard tree away from
 * home, so such a tree always counts.
 */
function isDecorFoodRow(row) {
  return row.on != null || row.decor === true || row.float === true;
}

function yardFoodReachable(food, subject, row) {
  if (!row || !(row.count > 0) || isDecorFoodRow(row) || !isFoodItem(row.classTsid)) return false;
  const subjFloor = subject ? rowFloor(subject) : 0;
  const stackFloor = typeof food.floorOf === 'function'
    ? food.floorOf(row)
    : (row.floor != null ? rowFloor(row) : subjFloor);
  if (stackFloor !== subjFloor) return false;
  if (!insideStickWindow(food.stick, row.x)) return false;
  const bounds = food.bounds || null;
  const pen = food.pen === true || bounds?.pen === true;
  const rawWall = food.wall ?? bounds?.wall ?? null;
  const wall = rawWall != null && Number.isFinite(Number(rawWall)) ? Number(rawWall) : null;
  const rawLeft = food.left ?? bounds?.left ?? null;
  const left = rawLeft != null && Number.isFinite(Number(rawLeft)) ? Number(rawLeft) : null;
  const rawFloorY = food.yardFloorY ?? bounds?.yardFloorY ?? null;
  const yardFloorY = rawFloorY != null && Number.isFinite(Number(rawFloorY)) ? Number(rawFloorY) : null;
  if (pen) {
    if (Number.isFinite(Number(row.x))) {
      if (left != null && Number(row.x) < left) return false;
      if (wall != null && Number(row.x) >= wall) return false;
    }
    if (yardFloorY != null && Number.isFinite(Number(row.y)) && Math.abs(Number(row.y) - yardFloorY) > 120) return false;
    return true;
  }
  if (wall != null) {
    const rawSide = food.stick && Number.isFinite(Number(food.stick.x))
      ? Number(food.stick.x)
      : (Number.isFinite(Number(subject?.homeX ?? subject?.x)) ? Number(subject.homeX ?? subject.x) : null);
    const elevatedRoom = bounds?.roomLeft != null
      && Number.isFinite(Number(subject?.homeY))
      && yardFloorY != null
      && Math.abs(Number(subject.homeY) - yardFloorY) > 150;
    const onYardSide = !elevatedRoom && (rawSide == null || rawSide < wall);
    if (onYardSide) {
      if (Number.isFinite(Number(row.x))) {
        if (Number(row.x) >= wall) return false;
        if (left != null && Number(row.x) < left) return false;
      }
      if (yardFloorY != null && Number.isFinite(Number(row.y)) && Math.abs(Number(row.y) - yardFloorY) > 150) return false;
    } else if (elevatedRoom && Number.isFinite(Number(row.y)) && Math.abs(Number(row.y) - Number(subject.homeY)) > 150) {
      return false;
    }
  }
  return true;
}

function yardFoodFinder(food, subject = null) {
  if (!food) return null;
  return () => {
    const stick = food.stick;
    const stack = (food.stacks || []).find((row) => yardFoodReachable(food, subject, row));
    if (stack) return { kind: 'stack', row: stack };
    if (subject && rowFloor(subject) > 0) return null;
    const bounds = food.bounds || null;
    const pen = food.pen === true || bounds?.pen === true;
    const rawWall = food.wall ?? bounds?.wall ?? null;
    const wall = rawWall != null && Number.isFinite(Number(rawWall)) ? Number(rawWall) : null;
    const rawLeft = food.left ?? bounds?.left ?? null;
    const left = rawLeft != null && Number.isFinite(Number(rawLeft)) ? Number(rawLeft) : null;
    const tree = (food.trees || []).find((t) => {
      if (!t || !(Number(t.fruitCount) > 0) || !insideStickWindow(stick, t.x)) return false;
      if (Number.isFinite(Number(t.x))) {
        if (pen && left != null && Number(t.x) < left) return false;
        if (wall != null && Number(t.x) >= wall) {
          const rawSide = stick && Number.isFinite(Number(stick.x))
            ? Number(stick.x)
            : (Number.isFinite(Number(subject?.homeX ?? subject?.x)) ? Number(subject.homeX ?? subject.x) : null);
          if (pen || rawSide == null || rawSide < wall) return false;
        }
      }
      return true;
    });
    return tree ? { kind: 'trant', state: tree } : null;
  };
}

/** onFoodPathing 1482-1533, landed at once (the yard replays while you are away): one item or one fruit. */
function eatYardFood(found) {
  if (found?.kind === 'stack' && found.row.count > 0) {
    found.row.count -= 1;
    return found.row.classTsid;
  }
  if (found?.kind === 'trant' && Number(found.state.fruitCount) > 0) {
    found.state.fruitCount = Number(found.state.fruitCount) - 1;
    return found.state.classTsid || 'trant';
  }
  return null;
}

/**
 * Advance a back yard (animals + machines) to `now`, replaying every hunger
 * tick, feeder pass and collector pass in time order so a long absence works
 * like the server's intervals did. Returns events: { type: 'full', classTsid },
 * { type: 'ascend', animal, drops }, { type: 'happy'|'croak', animal, line },
 * { type: 'ate', animal, kind: 'stack'|'trant', classTsid, at } (a hungry
 * piggy fed itself from `food`, see yardFoodFinder; the caller saves the
 * stack or tree it mutated) and { type: 'die', animal, at } (a starved
 * piggy, already taken out of yard.animals; the caller puts down its Meat
 * and Plop). `deathRng` rolls only the starvation chance (QA forces it),
 * `rng` everything else. Animals sulking from crowding skip their hunger
 * tick and the collectors (isCrowdSad at the pass time).
 */
export function advanceYard(yard, now = Date.now(), { upgrades = [], rng = Math.random, deathRng = rng, food = null } = {}) {
  const events = [];
  if (!yard) return events;
  const animals = (yard.animals ||= []);
  const machines = (yard.machines ||= []);
  for (const a of animals) {
    a.state ||= {};
    if (a.classId === 'npc_piggy') {
      if (!Number.isFinite(a.state.hungerAt)) a.state.hungerAt = now + HALF_DAY_MS;
      ensurePiggyMood(a.state, now);
    }
    if (a.classId === 'npc_butterfly') ensureAnimalLife(a.classId, a.state);
  }
  for (const m of machines) if (!Number.isFinite(m.nextAt)) m.nextAt = now + machineIntervalMs(m.classTsid, upgrades);

  for (let guard = 0; guard < 20000; guard += 1) {
    // Next event across hunger ticks and machine passes.
    let at = Infinity;
    let kind = null;
    let subject = null;
    for (const a of animals) {
      if (a.classId === 'npc_piggy' && a.state.hungerAt < at) {
        at = a.state.hungerAt;
        kind = 'hunger';
        subject = a;
      }
    }
    for (const m of machines) {
      if (m.nextAt < at) {
        at = m.nextAt;
        kind = 'machine';
        subject = m;
      }
    }
    if (!kind || at > now) break;
    if (kind === 'hunger') {
      const tick = hungerTick(subject, animals, deathRng, at, yardFoodFinder(food, subject));
      for (const ev of tick) {
        if (ev.type === 'happy' || ev.type === 'croak') events.push({ type: ev.type, animal: subject, line: ev.line });
        if (ev.type === 'seek') {
          const ate = eatYardFood(ev.food);
          if (ate) {
            satePiggy(subject.state);
            events.push({ type: 'ate', animal: subject, kind: ev.food.kind, classTsid: ate, at });
          }
        }
      }
      subject.state.hungerAt += HALF_DAY_MS;
      if (tick.some((ev) => ev.type === 'die')) {
        animals.splice(animals.indexOf(subject), 1);
        events.push({ type: 'die', animal: subject, at });
      }
      continue;
    }
    const m = subject;
    m.nextAt += machineIntervalMs(m.classTsid, upgrades);
    const def = REMOTE_MACHINES[m.classTsid];
    if (m.classTsid === 'piggy_feeder') {
      if (!(m.inside > 0)) continue;
      for (const a of animals) {
        if (a.classId !== 'npc_piggy' || Number(a.state.hunger) === 0) continue;
        m.inside -= 1;
        satePiggy(a.state);
        if (m.inside <= 0) break;
      }
      continue;
    }
    if (!isLeftMost(m, machines)) continue;
    const count = machines.filter((x) => x.classTsid === m.classTsid).length;
    if (count >= 23 || (count > 3 && rng() < (count - 3) * 0.05)) continue;
    for (const a of [...animals]) {
      if (a.classId !== def.animal) continue;
      // meat_collector.js 371 / butterfly_milker.js 366: never a sad animal.
      if (isCrowdSad(a.state, at)) continue;
      if (m.classTsid === 'meat_collector' && Number(a.state.hunger) !== 0) continue;
      m.inside = (m.inside || 0) + 1;
      if (m.classTsid === 'butterfly_milker') {
        a.state.lifePoints -= 1; // butterfly_milker.js 380
        if (a.state.lifePoints <= 0) {
          const roll = rng();
          const drops = roll < 0.1 ? { butterfly_egg: 1 } : roll < 0.5 ? { milk_butterfly: 2 } : roll < 0.8 ? { milk_butterfly: 3 } : { milk_butterfly: 4 };
          animals.splice(animals.indexOf(a), 1);
          events.push({ type: 'ascend', animal: a, drops, xp: 50 });
        }
      }
      if (m.inside >= def.capacity) {
        m.inside = def.capacity;
        if (!m.fullNotified) {
          m.fullNotified = true;
          events.push({ type: 'full', classTsid: m.classTsid });
        }
        break;
      }
    }
  }
  return events;
}

export function collectMachine(machine, inv, learned = []) {
  const def = REMOTE_MACHINES[machine?.classTsid];
  if (!def?.output) return { ok: false, msg: '' };
  if (!(learned || []).includes(REMOTE_SKILL)) return { ok: false, msg: "You don't know how to use this contraption." };
  const n = machine.inside || 0;
  if (!n) return { ok: false, msg: "It's empty!" };
  inv[def.output] = (inv[def.output] || 0) + n;
  machine.inside = 0;
  machine.fullNotified = false;
  return {
    ok: true,
    count: n,
    item: def.output,
    questCounter: def.questCounter,
    msg: def.output === 'meat' ? `You collected ${n} meat.` : `You collected ${n} ${itemLabel(def.output, n)}.`,
  };
}

/**
 * Saves from before 2026-11-28 (the rule was home street only, G697): a Magic Stick, Meat Collector,
 * Butterfly Milker or Piggy Feeder dropped as a ground stack in a home location you own lay there
 * inert. In Glitch that drop was the place (butterfly_milker.js / meat_collector.js verbs.drop 51-93;
 * piggy_feeder.js: a plain drop that works in a POL), so on load each becomes the placed, working
 * one where it lies: `rows` are the place's own ground rows (each converted stack's count goes to
 * 0 or down; the caller prunes and saves), `slot` its location's herd (machines and sticks pushed,
 * on `floor`). A machine starts its rounds now, when it becomes one (Austin 2026-11-28: no catch-up
 * for the time it lay there); a stack of several stands side by side, MACHINE_STACK_GAP apart. A
 * stick needs what Place needs (stickPlaceState: Herdkeeping, one of each class in the location);
 * one that cannot be placed stays a stack.
 * Ours for a stick: Glitch's stick drop was takeable's, the stick lying unplaced until its Place
 * verb (magic_pig_stick.js verbs.place 40-100, ok_states in_location); here it is placed for you.
 * Nothing else is touched. Returns what was placed ({ kind, classTsid, x }).
 */
export const MACHINE_STACK_GAP = 40;

export function convertHomeStacks(rows, slot, { now = Date.now(), learned = [], floor = 0 } = {}) {
  const out = [];
  if (!Array.isArray(rows) || !slot) return out;
  slot.machines ||= [];
  slot.sticks ||= [];
  for (const row of rows) {
    const cls = row?.classTsid;
    const count = Math.max(0, Math.floor(Number(row?.count) || 0));
    if (!count || !(REMOTE_MACHINES[cls] || MAGIC_STICKS[cls])) continue;
    const x = Math.round(Number(row.x) || 0);
    const on = floor > 0 ? { floor } : {};
    if (REMOTE_MACHINES[cls]) {
      for (let i = 0; i < count; i += 1) {
        const m = { ...createMachine(cls, x + i * MACHINE_STACK_GAP, now), ...on };
        slot.machines.push(m);
        out.push({ kind: 'machine', classTsid: cls, x: m.x });
      }
      row.count = 0;
      continue;
    }
    if (!stickPlaceState(cls, { learned, ownYard: true, placed: slot.sticks }).enabled) continue;
    slot.sticks.push({ classTsid: cls, x, distance: STICK_DISTANCE, ...on });
    out.push({ kind: 'stick', classTsid: cls, x });
    row.count = count - 1;
  }
  return out;
}

/** Piggy Feeder deposit: any food, up to its 80 capacity. */
/** #903: how much more food a Piggy Feeder takes (piggy_feeder.js capacity - food_inside). */
export function feederRoom(machine) {
  return Math.max(0, REMOTE_MACHINES.piggy_feeder.capacity - Math.max(0, Number(machine?.inside) || 0));
}

/** piggy_feeder.js valid_items 125-131: said before the picker when it has no room. */
export const FEEDER_FULL_LINE = "It's full!";

export function depositFeeder(machine, inv, classTsid, count, learned = []) {
  if (!(learned || []).includes(REMOTE_SKILL)) return { ok: false, msg: 'You need to know Remote Herdkeeping to use this' };
  if (feederRoom(machine) <= 0) return { ok: false, msg: FEEDER_FULL_LINE };
  if (!isFoodItem(classTsid)) return { ok: false, msg: "You don't have any food to deposit!" };
  const want = Math.max(1, Math.floor(Number(count) || 1));
  const have = inv?.[classTsid] || 0;
  const amt = Math.min(want, have, feederRoom(machine));
  if (amt <= 0) return { ok: false, msg: "You don't have any food to deposit!" };
  inv[classTsid] -= amt;
  machine.inside = (machine.inside || 0) + amt;
  return { ok: true, count: amt, msg: amt > 1 ? `You deposited ${amt} ${itemLabel(classTsid, amt)} in a Piggy Feeder.` : `You deposited 1 ${itemLabel(classTsid)} in a Piggy Feeder.` };
}

// ---------------------------------------------------------------------------
// Animal Kinship drop tables (AK V-VII): Chicken squeeze, Piggy nibble bacon
// ---------------------------------------------------------------------------

/** The package drop tables Animal Kinship uses (rows live in js/drop-tables-data.js). */
export const AK_DROP_TABLE_IDS = Object.freeze(['ak_chicken_squeeze', 'ak_chicken_squeeze_seasoned_eggs', 'bacon']);

/** Item classes those tables can hand out (for the supply report). */
export function akDropItems() {
  const out = new Set();
  const walk = (id, depth = 0) => {
    for (const [, entries] of DROP_TABLES[id]?.rows || []) {
      for (const e of entries) {
        if (e.item) out.add(e.item);
        else if (e.table && depth < 4) walk(e.table, depth + 1);
      }
    }
  };
  for (const id of AK_DROP_TABLE_IDS) walk(id);
  return out;
}

/**
 * trySkillPackage drop: drop_chance% (×1.25 under Rubeweed) to run the
 * package's drop table (shared runDropTable). Mutates pc/inv; returns
 * { table, items, currants, musicblock, lines } or null.
 */
export function applyKinshipDrop(profile, { pc, inv, rng = Math.random, rubeweed = false, ownedCount = null } = {}) {
  if (!profile?.dropClassId || !(profile.dropChance > 0)) return null;
  const chance = Math.min(100, profile.dropChance * (rubeweed ? 1.25 : 1));
  if (!(rng() < chance / 100)) return null;
  const countFn = typeof ownedCount === 'function' ? ownedCount : (inv ? (cls) => Number(inv[cls]) || 0 : null);
  const result = rollDropTable(profile.dropClassId, rng, undefined, 0, countFn ? { ownedCount: countFn } : null);
  const { lines, landed } = applyDropResult(result, { inv, pc });
  const items = {};
  for (const it of landed.items) items[it.classTsid] = (items[it.classTsid] || 0) + it.qty;
  return {
    table: profile.dropClassId,
    items,
    currants: landed.currants,
    lines,
    musicblock: Object.keys(items).some((id) => id.startsWith('musicblock_')),
  };
}
