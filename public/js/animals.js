/**
 * Stateful Animal Kinship loops inspired by Tiny Speck's npc_animal handlers.
 * Animals remember today's care, expose pack-backed feed choices, and reset on
 * the four-real-hour Groddle game day.
 */

import {
  ensureAnimalKinshipState,
  resetAnimalKinshipDay,
} from './animal-kinship.js?v=9cfb4177';
import {
  PIGGY_FEED,
  itemBaseCost,
  BABY_ANIMALS,
  babyFoodOptions,
  batterflyFeedMax,
  feedPiggyStack,
  piggyFeedMax,
  piggySnackOnly,
  incubationEggOptions,
  INCUBATION,
  isFoodItem,
  itemLabel,
} from './animal-husbandry.js?v=6718ff8d';
import { ensurePiggyMood, piggyMoodLabel } from './animal-mood.js?v=c8cc8797';

export const ANIMAL_CLASS_IDS = Object.freeze([
  'npc_piggy',
  'npc_chicken',
  'npc_butterfly',
]);

// Where a walking animal stands in its sheet's cell (the Chicken's bird 27 px right of the middle,
// 13 blank rows under its feet: G515, G583) is measured from the art with every other sprite's
// (tools/sprite-feet/build.mjs, js/sprite-feet.js standOnFeet).

const FEED_CATALOG = Object.freeze({
  npc_piggy: Object.freeze({
    apple: { label: 'Apple', nutrition: 2 },
    cherry: { label: 'Cherry', nutrition: 2 },
    grain: { label: 'Grain', nutrition: 1 },
    orange: { label: 'Orange', nutrition: 3 },
    lemon: { label: 'Lemon', nutrition: 2 },
    plum: { label: 'Plum', nutrition: 2 },
    spinach: { label: 'Spinach', nutrition: 2 },
    carrot: { label: 'Carrot', nutrition: 2 },
    corn: { label: 'Corn', nutrition: 3 },
    potato: { label: 'Potato', nutrition: 2 },
    bun: { label: 'Bun', nutrition: 4 },
    sammich: { label: 'Sammich', nutrition: 6 },
  }),
  // npc_chicken.js has no feed verb (G280, 3c6c2f47 dropped it): no chicken entry (G290).
  npc_butterfly: Object.freeze({}),
});

function defaultsFor(classId) {
  if (classId === 'npc_piggy') {
    return { petted: false, nibbled: false, fed: false, hunger: 1, petCount: 0, nibbleCount: 0, feedCount: 0 };
  }
  if (classId === 'npc_chicken') {
    // G282: no `buttered` flag: butter up has no daily limit (npc_chicken.js 163-236); js/animal-flattery.js counts butteredUp.
    // #1217: no `fed`, `hunger` or `feedCount` either: npc_chicken.js has no feed or hunger (G280).
    return { squeezedToday: 0, squeezed: 0 };
  }
  if (classId === 'npc_butterfly') {
    return {
      massaged: false,
      milked: false,
      massageUsesToday: 0,
      milkUsesToday: 0,
      massageCount: 0,
      milkCount: 0,
    };
  }
  return {};
}

/** Fill missing fields without discarding an existing animal's state. */
export function ensureAnimalState(classId, state = {}) {
  const defaults = defaultsFor(classId);
  for (const [key, value] of Object.entries(defaults)) {
    if (state[key] === undefined) state[key] = value;
  }
  ensureAnimalKinshipState(classId, state);
  // Mood 0..2 and the twice-daily hunger clock (js/animal-mood.js).
  if (classId === 'npc_piggy') ensurePiggyMood(state);
  return state;
}

export function createAnimalState(classId, seed = {}) {
  return ensureAnimalState(classId, { ...seed });
}

/** Classes whose Feed (or Deposit) eats any `is_food` item (npc_animal, npc_batterfly, piggy_feeder). */
const ANY_FOOD_CLASSES = new Set(['npc_piggy', 'npc_batterfly', 'piggy_feeder']);

/**
 * #806: the client sorted a target-item verb's choices by label, case-insensitively
 * (InteractionMenuController.as 1119 sortArrayOfItems 729-731, Array.sortOn CASEINSENSITIVE), so the
 * list reads alphabetically and Feed what? focuses its first name. Ties keep the class id order.
 */
function byLabel(a, b) {
  const x = String(a.label || '').toLowerCase();
  const y = String(b.label || '').toLowerCase();
  if (x !== y) return x < y ? -1 : 1;
  return a.classTsid < b.classTsid ? -1 : a.classTsid > b.classTsid ? 1 : 0;
}

/** Pack foods this animal will accept, by name as the client listed them (byLabel). */
export function listAnimalFeedOptions(classId, inv = {}) {
  if (BABY_ANIMALS[classId]) return babyFoodOptions(classId, inv).slice().sort(byLabel);
  const catalog = FEED_CATALOG[classId] || {};
  const known = Object.entries(catalog)
    .filter(([classTsid]) => (inv[classTsid] || 0) > 0)
    .map(([classTsid, meta]) => ({
      classTsid,
      label: meta.label,
      nutrition: meta.nutrition,
      have: inv[classTsid] || 0,
    }));
  if (!ANY_FOOD_CLASSES.has(classId)) return known.sort(byLabel);
  // The source feeds any food (include/food.js is_food): every food in the pack.
  const extra = Object.keys(inv || {})
    .filter((classTsid) => !catalog[classTsid] && (inv[classTsid] || 0) > 0 && isFoodItem(classTsid))
    .map((classTsid) => ({ classTsid, label: itemLabel(classTsid), nutrition: 0, have: inv[classTsid] || 0 }));
  return [...known, ...extra].sort(byLabel);
}

/**
 * The Feed what? footer for a food that will not fill this hungry Piggy (piggySnackOnly:
 * base cost under 5, npc_piggy.js 671-674), in our words; '' keeps the usual "Cherry (you have 5)".
 */
export function piggyFeedTip(classId, state, food) {
  if (classId !== 'npc_piggy' || !food || !piggySnackOnly(state, food.classTsid)) return '';
  return `${food.label} (you have ${Math.max(0, Math.floor(Number(food.have) || 0))}) · a snack, it won't fill a hungry Piggy`;
}

/**
 * A food too plain to fill a Piggy (base cost under 5, npc_piggy.js 671-674), hungry or not. Feed's How
 * many opens on one for it (js/ui/count-chooser.js COUNT_STARTS feedSnack) and on all the Piggy can use
 * for the rest (Austin 2026-12-24: two players fed a whole stack by accident).
 */
export function piggySnackFood(classId, classTsid) {
  return classId === 'npc_piggy' && itemBaseCost(classTsid) < PIGGY_FEED.minBaseCost;
}

/** Does this target-item verb also ask how many (requires_target_item_count)? */
export function pickerTakesCount(classId, verbId = 'feed') {
  if (verbId === 'deposit') return classId === 'piggy_feeder';
  return verbId === 'feed' && (classId === 'npc_piggy' || classId === 'npc_batterfly');
}

/**
 * Most you can give at once: what you hold, and for a Feed no more than still does something (#903,
 * Austin 2026-12-02, as eating stops at full energy): a Piggy one of anything but a crop and up to a
 * stack of a crop (piggyFeedMax), a Batterfly up to its top Guano (batterflyFeedMax: its food
 * counter, `state.foodCounter`, and the Guano cards in `upgrades`).
 */
export function pickerMaxCount(classId, classTsid, inv = {}, { state = null, upgrades = [] } = {}) {
  const have = Math.max(0, inv?.[classTsid] || 0);
  if (classId === 'npc_piggy') return Math.min(have, piggyFeedMax(classTsid));
  if (classId === 'npc_batterfly') return Math.min(have, batterflyFeedMax(state?.foodCounter, classTsid, upgrades));
  return have;
}

/** Choices for a target-item verb: Feed, Request incubation, Deposit. */
export function pickerOptionsFor(classId, verbId, inv = {}) {
  if (verbId === 'incubate') return incubationEggOptions(inv);
  if (verbId === 'deposit') return listAnimalFeedOptions('piggy_feeder', inv);
  return listAnimalFeedOptions(classId, inv);
}

/**
 * Why a target-item verb has no choices (#389). A verb's own emptyMsg first; Request incubation
 * says the chicken's line (npc_chicken.js 597 sendBubble), else the generic feeding line.
 */
export function pickerEmptyLine(verbId, label = '', emptyMsg = '') {
  if (emptyMsg) return emptyMsg;
  if (verbId === 'incubate') return INCUBATION.noEggLine;
  return `You don't have anything this ${label || 'animal'} wants to eat.`;
}

/** Consume the selected food (one, or up to a stack for a Piggy) and update care state. */
export function feedAnimal(classId, state, inv, classTsid, count = 1) {
  const catalog = FEED_CATALOG[classId] || {};
  const food = catalog[classTsid] || (classId === 'npc_piggy' && isFoodItem(classTsid)
    ? { label: itemLabel(classTsid), nutrition: 0 }
    : null);
  if (!food) return { ok: false, reason: 'not_food', msg: "That animal doesn't want to eat that." };
  if ((inv?.[classTsid] || 0) < 1) return { ok: false, reason: 'missing', msg: `You have no ${food.label}.` };
  const s = ensureAnimalState(classId, state || {});
  if (classId === 'npc_piggy') {
    const n = Math.max(1, Math.min(Math.floor(Number(count) || 1), pickerMaxCount(classId, classTsid, inv)));
    inv[classTsid] -= n;
    const fed = feedPiggyStack(s, classTsid, n);
    s.fed = true;
    s.feedCount = (s.feedCount || 0) + 1;
    s.lastFed = classTsid;
    return { ok: true, classTsid, label: food.label, nutrition: food.nutrition, count: fed.count, xp: fed.xp, plops: fed.plops, msg: fed.msg, snack: fed.snack };
  }
  inv[classTsid] -= 1;
  s.fed = true;
  s.hunger = 0;
  s.feedCount = (s.feedCount || 0) + 1;
  s.lastFed = classTsid;
  return { ok: true, classTsid, label: food.label, nutrition: food.nutrition, count: 1 };
}

/** Reset per-game-day limits while retaining lifetime counters. */
export function resetAnimalDay(classId, state) {
  const s = ensureAnimalState(classId, state || {});
  resetAnimalKinshipDay(classId, s);
  if (classId === 'npc_piggy') {
    // Hunger and mood move on the piggy's own twice-daily tick (js/animal-mood.js).
    s.fed = false;
    delete s.lastFed;
  } else if (classId === 'npc_chicken') {
    delete s.buttered; // G282: an old save's unused flag
    // #1217: an old save's feeding fields (nothing reads them since G280 took Feed away).
    delete s.fed;
    delete s.hunger;
    delete s.feedCount;
    delete s.lastFed;
  } else if (classId === 'npc_butterfly') {
    // Exact daily counters/legacy booleans are reset by resetAnimalKinshipDay.
  }
  return s;
}

/** Short world-label feedback for the animal's current care state. */
export function animalStatusLabel(classId, state = {}) {
  const s = ensureAnimalState(classId, state);
  if (classId === 'npc_piggy') {
    const mood = piggyMoodLabel(s);
    if (mood) return mood;
    if (s.nibbleUsesToday) return `Nibbled ${s.nibbleUsesToday}× today · feeling philosophical`;
    // Fed today counts as full only while the hunger is 0: a snack (piggySnackOnly) or a tick since leaves it hungry.
    const full = s.fed && !(Number(s.hunger) > 0);
    if (s.petted && full) return 'Fed and loved · ready for a nibble';
    if (s.petUsesToday) return `Petted ${s.petUsesToday}× today · ready for a nibble`;
    if (full) return 'Well fed · wants a little love';
    return s.hunger >= 2 ? 'Hungry · pet before nibbling' : 'Happy little porcine · pet before nibbling';
  }
  if (classId === 'npc_chicken') {
    if (s.squeezeUsesToday) return `Squeezed ${s.squeezeUsesToday}× today · still suspicious`;
    return 'Bok · squeeze for grain';
  }
  if (classId === 'npc_butterfly') {
    if (s.milkUsesToday) return `Milked ${s.milkUsesToday}× today · resting in higher planes`;
    if (s.massageUsesToday) return `Massaged ${s.massageUsesToday}× today · ready for milking`;
    return 'Milk can fly · massage first';
  }
  return '';
}
