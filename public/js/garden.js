/**
 * Crop gardens — simplified from GSJS items/include/garden.js + seed_*.js.
 *
 * Plot states (original): clean → seeds → shoots → crop → dirty → (clear) clean
 * Growth only advances while wet. A watering lasts 12 garden hours
 * (timings.water); a plot that dries pauses its growth until watered again.
 * Wetness carries over through picking, hoeing and replanting, and any dry plot
 * takes water, an empty one too (G537), so a seed planted there grows at once.
 *
 * Garden time runs GARDEN_SPEEDUP times faster than Glitch's (below): the seeds keep the
 * source's hours (time_grow1, time_grow2 x config.garden_grow_multiplier, 1.0 on prod) and
 * every time here is those hours at that speed.
 * Produce counts are the GSJS seed classProps produces_count.
 */

import { ITEM_CATALOG, addItem, removeItem, countItem, ensureItem, itemIcon } from './inventory.js?v=f2b875a0';
import { HOE_TOOLS, WATERING_CAN_TOOLS, canUseTool, firstWorkingTool, useToolCondition } from './tools.js?v=b7d8e78e';
import { skillPackageDetails } from './skill-packages.js?v=bfb87281';
import { gardenGrowModifier } from './imagination-effects.js?v=97efb054';
import { gainMetabolic, loseEnergy, loseMood } from './metabolics.js?v=48f784bf';
import { grantMoodXp } from './mood-xp.js?v=ef83f02b';
import { isCropGardenStreet } from './garden-beds.js?v=04d74264';
import { superHarvestWords } from './words.js?v=274023af';
import { SEASONS } from './seasons.js?v=05dd1fae';

/** @typedef {'clean'|'seeds'|'shoots'|'crop'|'dirty'} PlotState */

/**
 * @typedef {{
 *   seedId: string,
 *   label: string,
 *   cropId: string,
 *   cropLabel: string,
 *   produces: number,
 *   grow1H: number,
 *   grow2H: number,
 *   grow1Ms: number,
 *   grow2Ms: number,
 *   gardenType: 'default'|'herb',
 *   source?: string,
 * }} SeedDef
 */

/**
 * How many times faster than Glitch a garden runs (Austin 2026-11-10: about 10, beside the
 * other sped-up systems: a mining swing is 8 times, a rock's respawn about 11). The one number
 * every garden time comes from, here, in the realtime server's data/gardens.json
 * (tools/build-realtime-gardens.mjs) and in the site's data/garden-seeds.json
 * (tools/build-garden-seeds.mjs): change it, run those two builders, and all three agree.
 */
export const GARDEN_SPEEDUP = 10;

/** One hour of the source's garden time, in real ms (6 minutes at 10 times). */
export const GARDEN_HOUR_MS = Math.round(3_600_000 / GARDEN_SPEEDUP);

/**
 * The source hours a watering lasts. Ours: Glitch's was 12 (include/garden.js 3-4 timings.water),
 * and its longest crop 11.5 (potato), which left a gardener 30 real minutes to pick, hoe and plant
 * a bed after watering it. At 10 times that was 3 minutes, too few for a bed of twelve, so a
 * watering lasts 14 (#1904, Austin 2026-12-26): 15 minutes to tend. The growing times are Glitch's.
 */
export const GARDEN_WATER_HOURS = 14;

/** A watering at the garden's speed (84 minutes at 10 times): one long crop, and time to plant it. */
export const GARDEN_WATER_MS = GARDEN_WATER_HOURS * GARDEN_HOUR_MS;

/**
 * The clock gardens ran on before GARDEN_SPEEDUP (8 s a source hour and never under 4 s a stage,
 * so 8 to 92 s a crop; a watering was 12 real hours). A crop planted then finishes on it, and a
 * watering poured then lasts its 12 hours: a plot says which clock its crop and its water run on
 * with `pace` (set at planting) and `wetPace` (set at watering), and a plot stored without them
 * is from before. Nothing in the ground is lost, reset or made to wait when the speed changes.
 */
export const LEGACY_GARDEN = Object.freeze({ hourMs: 8000, floorMs: 4000, waterMs: 12 * 60 * 60 * 1000 });

/** A stage of `hours` source hours at the garden's speed, in ms. */
export function growHoursToMs(hours) {
  return Math.round(Number(hours) * GARDEN_HOUR_MS);
}

/** The same stage on the clock from before GARDEN_SPEEDUP. */
export function legacyGrowMs(hours) {
  return Math.max(LEGACY_GARDEN.floorMs, Math.round(Number(hours) * LEGACY_GARDEN.hourMs));
}

/** Whether the crop in this plot was planted on today's clock (else: before it, see LEGACY_GARDEN). */
export function plotOnPace(plot) {
  return Number(plot?.pace) === GARDEN_SPEEDUP;
}

/**
 * How long a stage of this plot's crop takes, with its grow modifier: on the clock the crop was
 * planted under. state: 'seeds' (grow 1) or 'shoots' (grow 2); the plot's own when left out.
 */
export function plotStageMs(plot, state = plot?.state) {
  const seed = SEED_CATALOG[plot?.seed];
  if (!seed || (state !== 'seeds' && state !== 'shoots')) return 0;
  const mod = Number(plot.growModifier) > 0 ? Number(plot.growModifier) : 1;
  const base = plotOnPace(plot)
    ? (state === 'seeds' ? seed.grow1Ms : seed.grow2Ms)
    : legacyGrowMs(state === 'seeds' ? seed.grow1H : seed.grow2H);
  return Math.ceil(base * mod);
}

/** How long this plot's watering lasts: on the clock it was poured under. */
export function plotWaterMs(plot) {
  return Number(plot?.wetPace) === GARDEN_SPEEDUP ? GARDEN_WATER_MS : LEGACY_GARDEN.waterMs;
}

/** Growth so far in the plot's current stage, paused while dry. */
export function stageElapsedMs(plot, now = Date.now()) {
  const banked = Math.max(0, Number(plot?.growthMs) || 0);
  if (!plot?.wet) return banked;
  // stageStartedAt may be 0 in tests — do not treat as missing
  const started = typeof plot.stageStartedAt === 'number' ? plot.stageStartedAt : now;
  return banked + Math.max(0, now - started);
}

/** Water a plot: restart a paused stage clock and the watering's dry timer (GARDEN_WATER_MS). */
export function wetPlot(plot, now = Date.now()) {
  // A watering poured on the old 12-hour clock with more left than a new one gives keeps it.
  if (plot.wet && plotWaterLeftMs(plot, now) > GARDEN_WATER_MS) return;
  if (!plot.wet) plot.stageStartedAt = now;
  plot.wet = true;
  plot.wetAt = now;
  plot.wetPace = GARDEN_SPEEDUP;
}

/**
 * Put a seed in a plot (include/garden.js 357-378): seeds, its stage clock from now, the
 * planter's grow modifier, and today's clock. Every planting goes through here (a hand, a
 * Seed Dibber, a key-holder's act), so no new crop is ever taken for one from before.
 */
export function sowPlot(plot, seedId, now = Date.now(), growModifier = 1) {
  plot.state = 'seeds';
  plot.seed = seedId;
  plot.fertilized = false;
  // A home-street plot's planter (G777, js/neighbours-mp.js homePlotHeld) is the new crop's to set,
  // and so is its ripe time (tickPlot).
  delete plot.planter;
  delete plot.ripeAt;
  plot.growModifier = Number(growModifier) > 0 ? Number(growModifier) : 1;
  plot.pace = GARDEN_SPEEDUP;
  startStage(plot, now);
}

/** stateChanged('dry'): bank the stage's growth and stop the clock. */
function dryPlot(plot, at) {
  if (plot.state === 'seeds' || plot.state === 'shoots') {
    const started = typeof plot.stageStartedAt === 'number' ? plot.stageStartedAt : at;
    plot.growthMs = Math.max(0, Number(plot.growthMs) || 0) + Math.max(0, at - started);
  }
  plot.stageStartedAt = at;
  plot.wet = false;
  plot.wetAt = null;
  delete plot.wetPace;
}

/** Enter a new stage (or plant/clear): its clock starts now. */
function startStage(plot, now) {
  plot.stageStartedAt = now;
  plot.growthMs = 0;
}

/** @param {Omit<SeedDef,'grow1Ms'|'grow2Ms'> & { grow1H: number, grow2H: number }} def */
function seedDef(def) {
  return {
    seedId: def.seedId,
    label: def.label,
    cropId: def.cropId,
    cropLabel: def.cropLabel,
    produces: def.produces,
    // The source's hours (seed_*.js, herb_seed_*.js classProps time_grow1, time_grow2), and the
    // same two stages at the garden's speed.
    grow1H: def.grow1H,
    grow2H: def.grow2H,
    grow1Ms: growHoursToMs(def.grow1H),
    grow2Ms: growHoursToMs(def.grow2H),
    gardenType: def.gardenType || 'default',
    source: def.source || `${def.seedId}.js classProps`,
  };
}

/** Crop + herb seeds mined from GSJS seed_*.js / herb_seed_*.js classProps. */
export const SEED_CATALOG = {
  seed_spinach: seedDef({
    seedId: 'seed_spinach',
    label: 'Spinach Seed',
    cropId: 'spinach',
    cropLabel: 'Spinach',
    produces: 12,
    grow1H: 0.5,
    grow2H: 0.25,
    gardenType: 'default',
  }),
  seed_onion: seedDef({
    seedId: 'seed_onion',
    label: 'Onion Seed',
    cropId: 'onion',
    cropLabel: 'Onion',
    produces: 12,
    grow1H: 1,
    grow2H: 0.5,
    gardenType: 'default',
  }),
  seed_tomato: seedDef({
    seedId: 'seed_tomato',
    label: 'Tomato Seed',
    cropId: 'tomato',
    cropLabel: 'Tomato',
    produces: 14,
    grow1H: 2.5,
    grow2H: 2.5,
    gardenType: 'default',
  }),
  seed_carrot: seedDef({
    seedId: 'seed_carrot',
    label: 'Carrot Seed',
    cropId: 'carrot',
    cropLabel: 'Carrot',
    produces: 14,
    grow1H: 3.5,
    grow2H: 3.5,
    gardenType: 'default',
  }),
  seed_corn: seedDef({
    seedId: 'seed_corn',
    label: 'Corn Seed',
    cropId: 'corn',
    cropLabel: 'Corn',
    produces: 12,
    grow1H: 3,
    grow2H: 3,
    gardenType: 'default',
  }),
  seed_potato: seedDef({
    seedId: 'seed_potato',
    label: 'Potato Seed',
    cropId: 'potato',
    cropLabel: 'Potato',
    produces: 18,
    grow1H: 6,
    grow2H: 5.5,
    gardenType: 'default',
  }),
  seed_rice: seedDef({
    seedId: 'seed_rice',
    label: 'Rice Seed',
    cropId: 'rice',
    cropLabel: 'Rice',
    produces: 12,
    grow1H: 0.75,
    grow2H: 0.5,
    gardenType: 'default',
  }),
  seed_cucumber: seedDef({
    seedId: 'seed_cucumber',
    label: 'Cucumber Seed',
    cropId: 'cucumber',
    cropLabel: 'Cucumber',
    produces: 17,
    grow1H: 1.5,
    grow2H: 1.5,
    gardenType: 'default',
  }),
  seed_parsnip: seedDef({
    seedId: 'seed_parsnip',
    label: 'Parsnip Seed',
    cropId: 'parsnip',
    cropLabel: 'Parsnip',
    produces: 12,
    grow1H: 2.5,
    grow2H: 2.5,
    gardenType: 'default',
  }),
  seed_broccoli: seedDef({
    seedId: 'seed_broccoli',
    label: 'Broccoli Seed',
    cropId: 'broccoli',
    cropLabel: 'Broccoli',
    produces: 16,
    grow1H: 3.5,
    grow2H: 3.5,
    gardenType: 'default',
  }),
  seed_zucchini: seedDef({
    seedId: 'seed_zucchini',
    label: 'Zucchini Seed',
    cropId: 'zucchini',
    cropLabel: 'Zucchini',
    produces: 23,
    grow1H: 4,
    grow2H: 4,
    gardenType: 'default',
  }),
  seed_cabbage: seedDef({
    seedId: 'seed_cabbage',
    label: 'Cabbage Seed',
    cropId: 'cabbage',
    cropLabel: 'Cabbage',
    produces: 14,
    grow1H: 4.5,
    grow2H: 4.5,
    gardenType: 'default',
  }),
  // Herbs (herbalism gardens — GSJS herb_seed_*)
  herb_seed_purple_flower: seedDef({
    seedId: 'herb_seed_purple_flower',
    label: 'Purple Flower Seed',
    cropId: 'purple_flower',
    cropLabel: 'Purple Flower',
    produces: 3,
    grow1H: 0.5,
    grow2H: 0.5,
    gardenType: 'herb',
  }),
  herb_seed_rubeweed: seedDef({
    seedId: 'herb_seed_rubeweed',
    label: 'Rubeweed Seed',
    cropId: 'rubeweed',
    cropLabel: 'Rubeweed',
    produces: 1,
    grow1H: 2,
    grow2H: 2,
    gardenType: 'herb',
  }),
  herb_seed_rookswort: seedDef({
    seedId: 'herb_seed_rookswort',
    label: 'Rookswort Seed',
    cropId: 'rookswort',
    cropLabel: 'Rookswort',
    produces: 1,
    grow1H: 2.5,
    grow2H: 2.5,
    gardenType: 'herb',
  }),
  herb_seed_hairball_flower: seedDef({
    seedId: 'herb_seed_hairball_flower',
    label: 'Hairball Flower Seed',
    cropId: 'hairball_flower',
    cropLabel: 'Hairball Flower',
    produces: 1,
    grow1H: 2.25,
    grow2H: 2.25,
    gardenType: 'herb',
  }),
  herb_seed_silvertongue: seedDef({
    seedId: 'herb_seed_silvertongue',
    label: 'Silvertongue Seed',
    cropId: 'silvertongue',
    cropLabel: 'Silvertongue',
    produces: 3,
    grow1H: 3.5,
    grow2H: 3.5,
    gardenType: 'herb',
  }),
  // Dust Trap drop-table herbs (item-transforms.js shucks them back into seeds).
  herb_seed_gandlevery: seedDef({
    seedId: 'herb_seed_gandlevery',
    label: 'Gandlevery Seed',
    cropId: 'gandlevery',
    cropLabel: 'Gandlevery',
    produces: 1,
    grow1H: 0.75,
    grow2H: 0.75,
    gardenType: 'herb',
  }),
  herb_seed_yellow_crumb_flower: seedDef({
    seedId: 'herb_seed_yellow_crumb_flower',
    label: 'Yellow Crumb Flower Seed',
    cropId: 'yellow_crumb_flower',
    cropLabel: 'Yellow Crumb Flower',
    produces: 3,
    grow1H: 4.5,
    grow2H: 4.5,
    gardenType: 'herb',
  }),
  // Gardening Goods / Gardening Tools vendors (catalog_stores.js stores 6, 12).
  seed_pumpkin: seedDef({
    seedId: 'seed_pumpkin',
    label: 'Pumpkin Seed',
    cropId: 'pumpkin',
    cropLabel: 'Pumpkin',
    produces: 1,
    grow1H: 3,
    grow2H: 3,
    gardenType: 'default',
  }),
};

/** Tools used by original garden_action (watering_can / hoe). */
export const GARDEN_TOOLS = {
  watering_can: {
    classTsid: 'watering_can',
    label: 'Watering Can',
    // G318: items/watering_can.js 8.
    desc: 'A stainless-steel 5-gallon watering can. It can be used to water plants, trees, and crops.',
    isTool: true,
  },
  hoe: {
    classTsid: 'hoe',
    label: 'Hoe',
    // G318: items/hoe.js 8.
    desc: 'A garden-variety hoe. It can be used to tend weedy patches.',
    isTool: true,
  },
};

/**
 * Legacy flat costs, used only when a caller passes no learned-skill list
 * (older tests and helpers). Game paths pass `learned` and get the exact
 * Croppery / Herbalism skill packages below.
 */
export const GARDEN_COSTS = {
  water: 2,
  plant: 2,
  harvest: 3,
  clear: 2,
};

/** include/garden.js: which skill package each garden type runs. */
export const GARDEN_SKILL_PACKAGES = Object.freeze({
  default: Object.freeze({
    skill: 'croppery_1',
    plant: 'croppery_plant',
    water: 'croppery_water',
    harvest: 'croppery_harvest',
    clear: 'croppery_clear',
    fertilize: 'croppery_fertilize',
  }),
  herb: Object.freeze({
    skill: 'herbalism_1',
    plant: 'herbalism_plant',
    water: 'herbalism_water',
    harvest: 'herbalism_harvest',
    clear: 'herbalism_clear',
    fertilize: 'herbalism_fertilize',
  }),
});

/**
 * garden_new.js `responses` (406-633): every plot talkback pool, verbatim.
 * item.js chooseResponse picks one line at random (choose_one); sendResponse
 * shows it in a 3,500 ms bubble over the plot with the action's slugs.
 */
export const GARDEN_TALKBACKS = Object.freeze({
  broken_hoe: Object.freeze([
    "That's one broken down hoe.",
    "Woah! You've cracked your hoe.",
    "Hoe no.",
  ]),
  broken_watering_can: Object.freeze([
    "I think you've cracked your can.",
    "Hey, your spout is futzed.",
    "Watering can? Watering can't, more like.",
  ]),
  crop_clear: Object.freeze([
    "Yeeaaah...",
    "Always feels better when a friend does it.",
    "Good scritchings.",
    "Mmmm. Scratchy.",
    "All clean!",
    "Better.",
    "Nice. And clean.",
    "Feels nicererer.",
  ]),
  crop_clear_drop_large: Object.freeze([
    "It's dangerous to go alone! Take this.",
    "Hey, look what I found in my soil.",
    "Hoe-ly gift unearthing, Glitchling!",
    "Because you unurthed it.",
  ]),
  crop_clear_drop_small: Object.freeze([
    "Hoe hoe hoe! You hoed up a thing!",
    "You look like you could use this. What is it?",
    "Ta dah! It is a THING! For YOU!",
    "Little thing for you. For thanks.",
  ]),
  crop_fertilize: Object.freeze([
    "Nutrientized!",
    "Woo! Batstuff!",
    "Smelly.",
    "NNNNNGGGG! I am growing Very Hard!",
    "Look at me! I'm GROWING!",
    "Wheeeeee!",
  ]),
  crop_harvest: Object.freeze([
    "Here! Fruits... no, um, cropses of your labour.",
    "Those'll make your hair curly.",
    "I made these! Just for you.",
    "I made you eaty stuff.",
    "Look! Foodstuffs!",
    "Happy Cropday!",
    "Look, seeds turned all into these!",
    "These will put hair on your chest. Maybe. Maybe just upper arms.",
    "Oh croppy day!",
    "Noms.",
  ]),
  crop_harvest_2x: Object.freeze([
    "A little extra…",
    "You got lucky!",
    "Oooh, big cropsies!",
    "Dedicated crop-planters deserve happy croppy rewards.",
  ]),
  crop_harvest_3x: Object.freeze([
    "I didn't think I had it in me!",
    "Bumper cropsies!",
    "Maxi-sized croppables!",
    "Croppabanzai!",
  ]),
  crop_harvest_4x: Object.freeze([
    "You gonna eat all those?",
    "Super-ooper-doooper cropsies!",
    "Supersized croppsicle joy!",
    "Croppabonanza!",
  ]),
  crop_harvest_drop: Object.freeze([
    "You'll never get me lucky charms.",
    "Mmmm, tasty rainbows!",
    "Pyew!  Rainbow!  Pyew pyew!",
  ]),
  crop_harvest_na_failed: Object.freeze([
    "No. I like these. You can't have them.",
    "Say please.",
    "You mis-picked. You picked nothin'. Try harder, picky-picker.",
  ]),
  crop_plant: Object.freeze([
    "Consider me seeded.",
    "Good planting!",
    "That tickles!",
    "I am super-seedy!",
    "Yay!",
    "Nom nom nom nom nom.",
    "Mmm. Seedy.",
    "Ohhhhh. I will GROW this!",
    "Hee! Tickly in my seed-tumkin!",
    "Ah. Planting the seeds of tomorrow, today.",
  ]),
  crop_plant_drop_large: Object.freeze([
    "I don't have room for this too. You take this.",
    "Hey, look what I found in my soil! Crazy!",
    "Seeds need room to grow. This too big. You take.",
    "You have this.",
  ]),
  crop_plant_drop_small: Object.freeze([
    "I don't want this anymore. You have!",
    "You look like Glitchling that could make use of this.",
    "I found a thing!",
    "Oooh, goodies. For you!",
  ]),
  crop_water: Object.freeze([
    "Wet!",
    "I'm Wet!",
    "You wet me.",
    "Oh I'm all wet.",
    "Splosh.",
    "Wetted.",
    "Oh!",
    "I am wet!",
    "Ooh! Wet!",
    "Jeepers, that's moist.",
  ]),
  crop_water_drop_large: Object.freeze([
    "Oooh, have that special card, do you? Here, have this too.",
    "Pizzazzy watering! I give you treat.",
    "This washed to surface. Want it?",
    "Water dislodged thing. Don't want it.",
  ]),
  crop_water_drop_small: Object.freeze([
    "Good things come to those who water.",
    "For your trouble, little cloud.",
    "Look! I found you this!",
    "Found thing for you! It is a bit damp.",
  ]),
  crop_water_na_failed: Object.freeze([
    "Oh. Water everywhere. Everywhere but on me. Try again.",
    "You missed.",
    "Aim better! I am not wet!",
  ]),
  herb_clear: Object.freeze([
    "Smooth.",
    "Fresh.",
    "I feel like a new plot!",
    "Plant me up!",
    "I'm ready.",
    "Left a bit? Ahhh.",
    "Nice work, hoe-meister.",
    "Ahhh, all hoed up.",
  ]),
  herb_clear_drop: Object.freeze([
    "Take this for your trouble. And get shucking.",
    "You de-soiled this with your red hot hoeing!",
    "*COUGH*. Woah! You dislodged this!",
    "What the…?!? Oh, just take it.",
  ]),
  herb_fertilize: Object.freeze([
    "Mmm, smells like nutrients.",
    "Heady. Strong. POWER FILLED.",
    "Stand back, I'm growing.",
    "AlakaZAM.",
    "I feel… mighty.",
    "Guano? Oooh, I'm getting angry. You'll like me when I'm angry.",
  ]),
  herb_harvest: Object.freeze([
    "Herbs!",
    "Erbs!",
    "Bitter to the tongue, sweet to the mind.",
    "Be wise.",
    "Be happy.",
    "Just say yes.",
    "Here's your herbs.",
    "'Ere's your 'erbs.",
    "That *ahem* stuff you wanted.",
    "It's herb o'clock. Woo.",
  ]),
  herb_harvest_2x: Object.freeze([
    "Herbal bonus.",
    "More! More herbs!",
    "POW! Herb it up!",
    "Herb THIS.",
  ]),
  herb_harvest_3x: Object.freeze([
    "DAYAM!",
    "Are you ready? It's the Motherlode of herbs. The motherbalode!",
    "Herbs! All the herbs!",
    "High time for heavy herbal bonus? HELL YEAH.",
  ]),
  herb_harvest_na_failed: Object.freeze([
    "Nooooo. My precious! Cannot take my precious herbs. Mineses.",
    "Hoe no. Hoe no no no.",
    "The roots run deep on this one.",
  ]),
  herb_plant: Object.freeze([
    "Wahey!",
    "Wow. Planty.",
    "Hot seed action.",
    "Ahhh.",
    "*Gulp*",
    "Yowzers.",
    "Seedy.",
    "I like it seedy.",
    "Munch munch munch.",
    "That's one big seed.",
  ]),
  herb_plant_drop: Object.freeze([
    "Hey, look what I found in my soil.",
    "Yowza! How'd THAT get there?",
    "Take this. Might want to wipe it off first.",
    "Shhh. Take this. Say nothing.",
  ]),
  herb_water: Object.freeze([
    "Mmm... electrolytes.",
    "Niiiiiiice.",
    "Ahh.",
    "Cool.",
    "Good. Mmmm.",
    "Spoosh.",
    "Ahhhhhh.",
    "I like it wet.",
    "Blublublub.",
    "Right on.",
  ]),
  herb_water_drop: Object.freeze([
    "This bubbled up. Have it.",
    "*Burrrrrrp*",
    "*Cough* Oh! Will you look at that?",
    "I don't want to get this wet. Take it.",
  ]),
  herb_water_na_failed: Object.freeze([
    "Dry as a bone.",
    "Dry, friend. Try again.",
    "Somehow, you missed. I'm as mystified as you.",
  ]),
});

/** garden_new.js `*_harvest_na_failed` talkbacks (75% no-skill success roll). */
export const GARDEN_HARVEST_FAILED_LINES = Object.freeze({
  default: GARDEN_TALKBACKS.crop_harvest_na_failed,
  herb: GARDEN_TALKBACKS.herb_harvest_na_failed,
});

/** item.js sendResponse: sendBubble(choice, 3500, pc, slugs). */
export const GARDEN_TALKBACK_MS = 3500;

/**
 * include/garden.js talkback_key for a finished (or failed) plot action.
 * The prefix is crop_/herb_ only with Croppery I / Herbalism I for water and
 * plant; hoeing (args.action 'hoe', never 'clear') and picking always talk.
 * Fertilizing sets talkback_key = null, so it never talks. The harvest suffix
 * follows the player's upgrades and Croppery III, not the roll itself.
 * @param {'default'|'herb'|string} gardenType
 * @param {'plant'|'water'|'harvest'|'clear'|'fertilize'} action
 * @param {{ learned?: string[], upgrades?: string[], gotDrop?: boolean, failed?: boolean }} [opts]
 * @returns {string|null}
 */
export function gardenTalkbackKey(gardenType, action, opts = {}) {
  const herb = gardenType === 'herb';
  const learned = Array.isArray(opts.learned) ? opts.learned : [];
  const upgrades = Array.isArray(opts.upgrades) ? opts.upgrades : [];
  const has = (id) => upgrades.includes(id);
  if (action === 'fertilize') return null;
  const skilled = learned.includes(herb ? 'herbalism_1' : 'croppery_1');
  if (!skilled && (action === 'water' || action === 'plant')) return null;
  let key = `${herb ? 'herb' : 'crop'}_${action}`;
  if (opts.failed) return action === 'water' || action === 'harvest' ? `${key}_na_failed` : null;
  if (action === 'water' || action === 'clear') {
    if (opts.gotDrop) {
      if (herb) key += '_drop';
      else if (has('croppery_growing_drop_1')) key += '_drop_small';
      else if (has('croppery_growing_drop_2')) key += '_drop_large';
    }
  } else if (action === 'plant') {
    if (opts.gotDrop) key += herb ? '_drop' : '_drop_small';
  } else if (action === 'harvest') {
    if (opts.gotDrop && !herb) key += '_drop';
    else if (herb) {
      if (has('herbalism_super_harvest_2')) key += '_3x';
      else if (has('herbalism_super_harvest_1')) key += '_2x';
    } else if (has('croppery_super_harvest_2')) key += '_4x';
    else if (has('croppery_super_harvest_1')) key += '_3x';
    else if (learned.includes('croppery_3')) key += '_2x';
  }
  return GARDEN_TALKBACKS[key] ? key : null;
}

/**
 * The plot's speech for one action: a random line from the pool plus the
 * skill package slugs (energy spent, mood and iMG gained). Failures carry no
 * slugs (runSkillPackage returns before costs on a success-rate miss).
 * @returns {{ key: string, text: string, durationMs: number, slugs: { xp?: number, mood?: number, energy?: number }|null, failed?: boolean }|null}
 */
export function gardenTalkback(key, { rng, slugs = null, failed = false } = {}) {
  const pool = key ? GARDEN_TALKBACKS[key] : null;
  if (!pool?.length) return null;
  const text = pool[Math.floor((rng || Math.random)() * pool.length) % pool.length];
  let clean = null;
  if (slugs) {
    clean = {};
    for (const k of ['xp', 'mood', 'energy']) {
      const n = Math.round(Math.abs(Number(slugs[k]) || 0));
      if (n) clean[k] = n;
    }
    if (!Object.keys(clean).length) clean = null;
  }
  return { key, text, durationMs: GARDEN_TALKBACK_MS, slugs: clean, ...(failed ? { failed: true } : {}) };
}

function actionTalkback(garden, action, opts, slugs, extra = {}) {
  const key = gardenTalkbackKey(garden?.gardenType, action, {
    learned: opts.learned,
    upgrades: opts.upgrades,
    ...extra,
  });
  const talk = gardenTalkback(key, { rng: opts.talkRng, slugs, failed: !!extra.failed });
  if (talk) talk.speaker = garden?.gardenType === 'herb' ? 'Herb Garden plot' : 'Crop Garden plot';
  return talk;
}

/** include/garden.js water failure: package energy plus a flat 3 mood. */
export const GARDEN_WATER_FAIL_MOOD = 3;
export const GARDEN_WATER_FAILED_LINE = 'Oops. Somehow you failed at watering that. Try again?';

export const GARDEN_HOEING_UPGRADE = 'hoeing_more_img_more_wear';
export const GARDEN_HOEING_TABLE = Object.freeze([
  Object.freeze({ skill: 'croppery_3', xp: 8, wear: 5 }),
  Object.freeze({ skill: 'croppery_2', xp: 6, wear: 4 }),
  Object.freeze({ skill: 'croppery_1', xp: 4, wear: 3 }),
  Object.freeze({ skill: null, xp: 3, wear: 1.5 }),
]);

/**
 * The two Hoe verbs of the same card (hoe.js 70-126, high_class_hoe.js 48-126): in the pack, one at
 * a time, and only with the card. pc.aggressive_off there is pc.aggressiveOff here, read by
 * include/garden.js 244 and patch.js / patch_dark.js 412.
 */
export const AGGRESSIVE_HOEING_VERBS = Object.freeze({
  off: Object.freeze({
    id: 'aggressive_hoeing_off',
    label: 'Aggressive hoeing off',
    tooltip: 'Wear hoe down slower but lose the iMG bonus',
    line: 'You are now hoeing gently, wearing it down less but losing the iMG bonus.',
  }),
  on: Object.freeze({
    id: 'aggressive_hoeing_on',
    label: 'Aggressive hoeing on',
    tooltip: 'Wear hoe down faster and gain more iMG',
    line: 'You are now wearing the hoe down faster and gaining a bigger iMG bonus. Hoe, hoe, hoe!',
  }),
});

/** The verb the pack card offers: none without the card, else the one that flips the setting. */
export function aggressiveHoeingVerb(pc) {
  if (!Array.isArray(pc?.imaginationUpgrades) || !pc.imaginationUpgrades.includes(GARDEN_HOEING_UPGRADE)) return null;
  return pc.aggressiveOff ? AGGRESSIVE_HOEING_VERBS.on : AGGRESSIVE_HOEING_VERBS.off;
}

/** Runs one of the verbs. Returns its line, or null when the card or the setting doesn't offer it. */
export function runAggressiveHoeingVerb(pc, verbId) {
  const verb = aggressiveHoeingVerb(pc);
  if (!verb || verb.id !== verbId) return null;
  pc.aggressiveOff = verb === AGGRESSIVE_HOEING_VERBS.off;
  return verb.line;
}

/**
 * Costs and rewards for one garden action. With a `learned` array this is the
 * exact source package row (no_skill or Croppery/Herbalism 1–3): energy,
 * mood, xp, tool wear, success rate, super-harvest multiplier/chance, and the
 * source rule that harvesting without Croppery I / Herbalism I yields half
 * (rounded). Without `learned` it returns the legacy flat profile.
 * @param {'default'|'herb'|string} gardenType
 * @param {'plant'|'water'|'harvest'|'clear'} action
 * @param {string[]} [learned]
 * @param {string[]} [upgrades]
 * @param {{ aggressiveOff?: boolean }} [setting] the player's Aggressive Hoeing switch (pc.aggressiveOff)
 */
export function gardenActionProfile(gardenType, action, learned, upgrades = [], { aggressiveOff = false } = {}) {
  const type = gardenType === 'herb' ? 'herb' : 'default';
  if (!Array.isArray(learned)) {
    return {
      legacy: true,
      gardenType: type,
      action,
      skill: null,
      rank: null,
      energy: GARDEN_COSTS[action] || 0,
      mood: action === 'harvest' ? 2 : action === 'water' ? 1 : 0,
      xp: action === 'harvest' ? 2 : 0,
      toolWear: 1,
      successRate: 100,
      bonusMultiplier: 0,
      bonusChance: 0,
      halfHarvest: false,
    };
  }
  const packages = GARDEN_SKILL_PACKAGES[type];
  const details = skillPackageDetails(packages[action], learned, upgrades) || {};
  let xp = Number(details.xp_bonus) || 0;
  let toolWear = Number(details.tool_wear) || 1;
  // include/garden.js clear: Aggressive Hoeing overrides xp_bonus and
  // multiplies Hoe wear by the player's Croppery rank (herb gardens too), unless switched off (garden.js 244).
  if (action === 'clear' && !aggressiveOff && Array.isArray(upgrades) && upgrades.includes(GARDEN_HOEING_UPGRADE)) {
    const row = GARDEN_HOEING_TABLE.find((r) => r.skill === null || learned.includes(r.skill));
    xp = row.xp;
    toolWear *= row.wear;
  }
  return {
    legacy: false,
    gardenType: type,
    action,
    package: packages[action],
    skill: details.skill === 'no_skill' ? null : details.skill || null,
    rank: Number.isFinite(details.rank) ? Math.max(0, details.rank) : 0,
    energy: Number(details.energy_cost) || 0,
    mood: Number(details.mood_bonus) || 0,
    xp,
    toolWear,
    successRate: details.success_rate ?? 100,
    bonusMultiplier: Number(details.bonus_multiplier) || 0,
    bonusChance: Number(details.bonus_chance) || 0,
    halfHarvest: action === 'harvest' && !learned.includes(packages.skill),
  };
}

/**
 * A tool that can't take this action's wear (inc_skill_packages.js 169: isWorking(wear x multiplier),
 * error_tool_broken) answers with the plot's own talkback (include/garden.js 218, 311). A tool that
 * is worn but not broken gets a plain line too (the remake's, report 121): Aggressive Hoeing can ask for
 * more condition than a hoe has left, and the talkback alone reads as if the hoe were broken.
 */
function gardenToolRefusal(toolId, toolCheck, opts) {
  const speech = gardenTalkback(HOE_TOOLS.includes(toolId) ? 'broken_hoe' : 'broken_watering_can', { rng: opts.talkRng, failed: true });
  const { condition, wear } = toolCheck;
  if (condition?.broken !== false) return { ok: false, reason: 'broken_tool', msgs: [toolCheck.msg], toolCheck, speech };
  return {
    ok: false,
    reason: 'broken_tool',
    msgs: [`This ${condition.label} needs ${wear} condition for that and only has ${condition.remaining}. Repair it with a Tinkertool.`],
    toolCheck,
    speech,
    toastWithSpeech: true,
  };
}

function rollSucceeds(profile, opts) {
  if (opts.maxLuck) return true;
  const rate = Number(profile.successRate);
  if (!Number.isFinite(rate) || rate >= 100) return true;
  return (opts.rng || Math.random)() < rate / 100;
}

/** Applies the package's mood and iMG; returns what was actually added (the slugs). */
function applyGardenRewards(pc, profile) {
  const got = { mood: 0, xp: 0 };
  if (profile.legacy) return got;
  // G259: mood_bonus is metabolics_add_mood (inc_skill_packages.js 524), refused while dead.
  if (profile.mood && pc.mood != null) got.mood = gainMetabolic(pc, 'mood', profile.mood);
  // inc_skill_packages.js 532: xp_bonus takes the mood bonus (after the mood gain).
  if (profile.xp) got.xp = grantMoodXp(pc, profile.xp);
  return got;
}

/**
 * Register seed + crop/herb items + garden tools on ITEM_CATALOG.
 */
export function ensureGardenItems() {
  for (const seed of Object.values(SEED_CATALOG)) {
    const bed = seed.gardenType === 'herb' ? 'herb garden' : 'crop garden';
    ensureItem(seed.seedId, {
      label: seed.label,
      desc: `Plant in a ${bed} to grow ${seed.cropLabel}.`,
    });
    ensureItem(seed.cropId, {
      label: seed.cropLabel,
      desc: `Harvested from a ${bed}.`,
    });
  }
  for (const tool of Object.values(GARDEN_TOOLS)) {
    ensureItem(tool.classTsid, {
      label: tool.label,
      desc: tool.desc,
      isTool: true,
    });
  }
}

/**
 * Starter crop seeds for demo.
 * @returns {Record<string, number>}
 */
export function starterGardenSeeds() {
  return {
    seed_spinach: 6,
    seed_onion: 4,
    seed_carrot: 4,
    seed_tomato: 3,
    seed_corn: 2,
    seed_potato: 2,
  };
}

/**
 * Starter herb seeds for herb garden demo.
 * @returns {Record<string, number>}
 */
export function starterHerbSeeds() {
  return {
    herb_seed_purple_flower: 5,
    herb_seed_rubeweed: 3,
    herb_seed_rookswort: 3,
    herb_seed_hairball_flower: 2,
    herb_seed_silvertongue: 2,
  };
}

/**
 * Watering can + hoe (original tool gates).
 * @returns {Record<string, number>}
 */
export function starterGardenTools() {
  return {
    watering_can: 1,
    hoe: 1,
  };
}

/** @param {import('./inventory.js').Inventory} inv */
export function hasWateringCan(inv) {
  return WATERING_CAN_TOOLS.some((id) => countItem(inv, id) >= 1);
}

/** @param {import('./inventory.js').Inventory} inv */
export function hasHoe(inv) {
  return HOE_TOOLS.some((id) => countItem(inv, id) >= 1);
}

/**
 * Vendor offers for gardening goods (currants).
 * @returns {{ classTsid: string, label: string, buyPrice: number, sellPrice: number }[]}
 */
export function gardenVendorOffers() {
  ensureGardenItems();
  const offers = [];
  for (const seed of Object.values(SEED_CATALOG)) {
    const herb = seed.gardenType === 'herb';
    offers.push({
      classTsid: seed.seedId,
      label: seed.label,
      buyPrice: herb ? 18 : 12,
      sellPrice: herb ? 6 : 4,
    });
  }
  offers.push(
    { classTsid: 'watering_can', label: 'Watering Can', buyPrice: 80, sellPrice: 25 },
    { classTsid: 'hoe', label: 'Hoe', buyPrice: 70, sellPrice: 20 }
  );
  // Sell harvested produce
  for (const seed of Object.values(SEED_CATALOG)) {
    offers.push({
      classTsid: seed.cropId,
      label: seed.cropLabel,
      buyPrice: seed.gardenType === 'herb' ? 35 : 14,
      sellPrice: seed.gardenType === 'herb' ? 12 : 5,
    });
  }
  return offers;
}

/**
 * Plot key "c-r" (1-based) matching GSJS plotIDToKey style.
 * @param {number} col 1-based
 * @param {number} row 1-based
 */
export function plotKey(col, row) {
  return `${col}-${row}`;
}

/**
 * @param {string} key
 * @returns {{ col: number, row: number }|null}
 */
export function parsePlotKey(key) {
  const m = String(key).match(/^(\d+)-(\d+)$/);
  if (!m) return null;
  return { col: Number(m[1]), row: Number(m[2]) };
}

/**
 * @returns {{
 *   state: PlotState,
 *   seed: string|null,
 *   wet: boolean,
 *   stageStartedAt: number,
 *   growModifier: number,
 * }}
 */
export function createEmptyPlot(now = Date.now()) {
  return {
    state: 'clean',
    seed: null,
    wet: false,
    wetAt: null,
    stageStartedAt: now,
    growthMs: 0,
    growModifier: 1,
    // pace, wetPace: the clock the crop and the watering run on (sowPlot, wetPlot; LEGACY_GARDEN).
  };
}

/**
 * @param {{ cols?: number, rows?: number, gardenType?: string, now?: number }} [opts]
 */
/**
 * The three Herb Gardens streets, where every planter box was an herb garden: Tiny Speck's blog
 * of 2011-08-15 ("Beta livin'": herb seeds go in "special planter boxes located in the community
 * gardens and living quarters of Shimla Mirch, Chakra Phool and Jethimadh"), and player footage of
 * Jethimadh Herb Gardens (nNe9qJWrcwI, reference only) shows herbs in its beds. Each garden's own
 * garden_type was not archived (the location XML keeps only the label "Garden"). Report 188.
 */
export const HERB_GARDEN_STREETS = Object.freeze(['GA95U14319524O9', 'GA97L62229522GS', 'GA99U5PI39524GN']);

const tsidBody = (tsid) => String(tsid || '').slice(1);

/**
 * A street's bed at placement index 0 or 1: its key (where the street's state and the shared plot
 * ids keep it), its kind and its width. On the three Herb Gardens streets every bed is an herb bed
 * (first keyed herb2, second herb); everywhere else beds are 4-wide crop beds (#1500: removed the
 * starter herb bed on Hechey Track so herb beds exist only on the three Herb Gardens streets).
 * @returns {{ bed: string, gardenType: 'default'|'herb', cols: number }}
 */
export function streetGardenBed(tsid, index) {
  const herbStreet = HERB_GARDEN_STREETS.some((t) => tsidBody(t) === tsidBody(tsid));
  if (herbStreet) return index === 0 ? { bed: 'herb2', gardenType: 'herb', cols: 4 } : { bed: 'herb', gardenType: 'herb', cols: 3 };
  return { bed: index === 0 ? 'default' : `default${index + 1}`, gardenType: 'default', cols: 4 };
}

/**
 * A street bed's key: default, herb, or herb2..herb9 (a Herb Gardens street's other herb beds: its
 * second planned bed before report #252, now one per planter box, street-ecology.js streetGardenBoxBeds),
 * or default2..default12 (G940: a street's other crop beds, every Garden its location file names).
 */
export const BED_KEY_RE = /^(default(?:[2-9]|1[0-2])?|herb[2-9]?)$/;

/** A bed key's kind: herb2..herb9 are herb beds, default2..default12 crop beds. */
export function bedKind(bed) {
  return /^herb[2-9]?$/.test(String(bed || '')) ? 'herb' : 'default';
}

/**
 * G940 (report #469): a street's beds from its plan's garden points (street-ecology.js
 * gardenPlacementRequest; the measured beds lead the group, population.gardenBeds), in order:
 * [{ bed, gardenType, cols, rows, x, y, style? }], x, y the bed's foot (game.js spawnGarden's origin).
 * - A measured bed is the size, kind and bed art its snap shows, standing where it shows it.
 * - A planned bed on a street whose 2012 gardens were crop gardens (garden-beds.js
 *   isCropGardenStreet: measured, or on Zog's 2012 list) is a crop bed, 4 by 2.
 * - Elsewhere (Hechey Track's starter crop bed, a feature-built row) streetGardenBed gives a 4 by 2
 *   crop bed (herb beds exist only on the three Herb Gardens streets, #1500).
 * Keys: the crop bed that holds the old four-by-two crop bed's plots (the first one at least 4 by 2,
 * else the first crop bed) keeps `default`, so a street's saved plots stay with it (spawnGarden
 * fitGardenToBed), the others default2, default3... left to right; herb beds the same with herb.
 * @param {string} tsid
 * @param {{ x: number, y: number }[]} points placement('gardens')
 * @param {{ gardenBeds?: any[] }} [population]
 */
export function streetGardenBeds(tsid, points, population = {}) {
  // #1500: a street may keep an empty planner slot so nothing planned after it moves (gardenSlots);
  // lay out at most population.gardens beds when given.
  const used = Number.isFinite(population?.gardens) ? (points || []).slice(0, population.gardens) : (points || []);
  const measured = (population?.gardenBeds || []).slice(0, used.length);
  const crop2012 = measured.length > 0 || isCropGardenStreet(tsid);
  const beds = used.map((p, index) => {
    const m = measured[index];
    if (m) return { gardenType: m.gardenType, cols: m.cols, rows: m.rows, x: m.x, y: m.y, style: m.style };
    if (crop2012 || index >= 2) return { gardenType: 'default', cols: 4, rows: 2, x: p.x, y: p.y + 2 };
    const legacy = streetGardenBed(tsid, index);
    return { bed: legacy.bed, gardenType: legacy.gardenType, cols: legacy.cols, rows: 2, x: p.x, y: p.y + 2 };
  });
  const taken = new Set(beds.map((b) => b.bed).filter(Boolean));
  for (const [kind, first, fits] of [['default', 'default', [4, 2]], ['herb', 'herb', [3, 2]]]) {
    const open = beds.filter((b) => !b.bed && b.gardenType === kind);
    if (!open.length) continue;
    if (!taken.has(first)) {
      const pick = open.find((b) => b.cols >= fits[0] && b.rows >= fits[1]) || open[0];
      pick.bed = first;
      taken.add(first);
    }
    let n = 2;
    for (const b of open) {
      if (b.bed) continue;
      while (taken.has(`${first}${n}`)) n += 1;
      b.bed = `${first}${n}`;
      taken.add(b.bed);
    }
  }
  return beds.map(({ bed, gardenType, cols, rows, x, y, style }) => ({ bed, gardenType, cols, rows, x, y, ...(style ? { style } : {}) }));
}

/**
 * G940 (report #469): a solo save's beds a street no longer has (the made-up herb bed on the 2012
 * crop-garden streets, gone since the beds follow the 2012 snaps) are harvested into the pack, once:
 * every plot with seeds, shoots or a crop pays its crop's full produces_count (the multiplayer
 * payout's rule, groddle-afternoon-site GardenPayout.php, Austin 2026-11-07), and the bed leaves the
 * street's state. Online the realtime server mails them (gardens_payout.go). Mutates `gardens`
 * (a street's state gardens: { [bed key]: garden }); `keep` is the street's bed keys now.
 * @returns {{ items: Record<string, number>, beds: string[] }}
 */
export function harvestLostBeds(gardens, keep) {
  const items = {};
  const beds = [];
  if (!gardens || typeof gardens !== 'object') return { items, beds };
  for (const key of Object.keys(gardens)) {
    if (keep.has(key) || !BED_KEY_RE.test(key)) continue;
    for (const plot of Object.values(gardens[key]?.plots || {})) {
      const seed = SEED_CATALOG[plot?.seed];
      if (!seed || !(plot.state === 'seeds' || plot.state === 'shoots' || plot.state === 'crop') || !(seed.produces > 0)) continue;
      items[seed.cropId] = (items[seed.cropId] || 0) + seed.produces;
    }
    delete gardens[key];
    beds.push(key);
  }
  return { items, beds };
}

/**
 * What one plot of an apartment balcony's garden gives back when the apartment is given up (ours;
 * Glitch's pols_reset just reset a place's gardens, inc_pols.js 792-854): an unripe plot (seeds or
 * shoots) its seed, one as planted; a ripe one what a plain hand harvest picks, with no skill
 * (harvestPlot without Croppery I / Herbalism I: half, rounded; no Super Harvest). Never more than
 * tending it would have given, so buying, planting and giving up grows nothing. { classTsid, count }
 * or null.
 */
export function plotGivenBack(plot, gardenType = 'default') {
  const seed = SEED_CATALOG[plot?.seed];
  if (!seed) return null;
  if (plot.state === 'seeds' || plot.state === 'shoots') return { classTsid: plot.seed, count: 1 };
  if (plot.state !== 'crop' || !(seed.produces > 0)) return null;
  const profile = gardenActionProfile(gardenType, 'harvest', []);
  return { classTsid: seed.cropId, count: profile.halfHarvest ? Math.round(seed.produces / 2) : seed.produces };
}

/**
 * Report #252: a saved street bed laid out again at another size (the Herb Gardens beds moved into
 * their planter boxes: herb2 from four plots by two to a 3x4 box). New plots come in empty; a plot
 * past the new size goes only when it is bare (clean, nothing sown), and one holding anything keeps
 * the bed big enough for it, so no seed, shoot or crop is ever lost. Mutates; true when it changed.
 */
export function fitGardenToBed(garden, cols, rows, now = Date.now()) {
  if (!garden?.plots || !(cols >= 1) || !(rows >= 1)) return false;
  if (garden.cols === cols && garden.rows === rows) return false;
  let wantCols = cols;
  let wantRows = rows;
  for (const [key, plot] of Object.entries(garden.plots)) {
    const [c, r] = key.split('-').map(Number);
    if ((c > cols || r > rows) && plot && (plot.state !== 'clean' || plot.seed)) {
      wantCols = Math.max(wantCols, c);
      wantRows = Math.max(wantRows, r);
    }
  }
  for (const key of Object.keys(garden.plots)) {
    const [c, r] = key.split('-').map(Number);
    if (c > wantCols || r > wantRows) delete garden.plots[key];
  }
  for (let r = 1; r <= wantRows; r++) {
    for (let c = 1; c <= wantCols; c++) garden.plots[plotKey(c, r)] ||= createEmptyPlot(now);
  }
  garden.cols = wantCols;
  garden.rows = wantRows;
  return true;
}

export function createGarden(opts = {}) {
  ensureGardenItems();
  const cols = Math.max(1, opts.cols || 4);
  const rows = Math.max(1, opts.rows || 2);
  const now = opts.now ?? Date.now();
  /** @type {Record<string, ReturnType<typeof createEmptyPlot>>} */
  const plots = {};
  for (let r = 1; r <= rows; r++) {
    for (let c = 1; c <= cols; c++) {
      plots[plotKey(c, r)] = createEmptyPlot(now);
    }
  }
  const gardenType = opts.gardenType === 'herb' ? 'herb' : 'default';
  return {
    classId: 'garden_new',
    label: gardenType === 'herb' ? 'Herb Garden' : 'Crop Garden',
    gardenType,
    // The street's key for this bed (streetGardenBed); a home bed has none.
    ...(opts.bed && opts.bed !== gardenType ? { bed: opts.bed } : {}),
    cols,
    rows,
    plots,
    source: 'GSJS garden_new + include/garden.js (simplified)',
  };
}

/**
 * @param {ReturnType<typeof createGarden>} garden
 * @param {string} key
 */
export function getPlot(garden, key) {
  return garden?.plots?.[key] || null;
}

/**
 * Bring every plot to now, continuously (G561): each stage ends when its time is up, not
 * when a tick notices, so a plot watered hours ago (a closed browser, an away owner) goes
 * through every stage its watering covered, seeds to shoots to a crop, and a dry plot stops
 * where the watering ran out with that stage's growth banked. The original's events did
 * this on the server (include/garden.js pushEvent/stateChanged: grow1, grow2 and dry each
 * fire at their own time), and the site grows an owner's stored plots the same way
 * (groddle-afternoon-site src/HomeTending.php tickPlot), as does the realtime server for
 * the shared public gardens (gardens.go advance).
 * @param {ReturnType<typeof createGarden>} garden
 * @param {number} [now]
 * @returns {string[]} plot keys that changed stage or dried
 */
export function tickGarden(garden, now = Date.now()) {
  if (!garden?.plots) return [];
  const changed = [];
  // #1045: walked in place (every garden on the street, every frame): no entries list.
  const plots = garden.plots;
  for (const key in plots) {
    if (Object.hasOwn(plots, key) && tickPlot(plots[key], now)) changed.push(key);
  }
  return changed;
}

/** tickGarden for one plot; true when it changed. At most seeds to shoots, shoots to crop, then dry. */
function tickPlot(plot, now) {
  let changed = false;
  for (let step = 0; step < 3 && plot?.wet; step++) {
    if (typeof plot.wetAt !== 'number') plot.wetAt = now;
    const dryAt = plot.wetAt + plotWaterMs(plot);
    const at = Math.min(now, dryAt);
    const seed = SEED_CATALOG[plot.seed];
    if (seed && (plot.state === 'seeds' || plot.state === 'shoots')) {
      const need = plotStageMs(plot);
      const started = typeof plot.stageStartedAt === 'number' ? plot.stageStartedAt : at;
      const banked = Math.max(0, Number(plot.growthMs) || 0);
      const doneAt = started + Math.max(0, need - banked);
      if (doneAt <= at) {
        // The next stage starts when this one ended, so the time past it carries on.
        plot.state = plot.state === 'seeds' ? 'shoots' : 'crop';
        startStage(plot, doneAt);
        // include/garden.js 1043-1054: crop_time is set once, when the crop ripens. Watering a ripe
        // crop or that watering drying restarts stageStartedAt, never this (#550, homePlotHeld).
        if (plot.state === 'crop') plot.ripeAt = doneAt;
        changed = true;
        continue;
      }
    }
    if (now >= dryAt) {
      dryPlot(plot, dryAt);
      changed = true;
    }
    break;
  }
  return changed;
}

/**
 * Seasonal seeds (seed_base getDescExtras: "This item is seasonal. It can
 * only be grown during the appropriate holidays."): each seed's list of the
 * seasons it plants in. Pumpkin Seeds plant during Zilloween (seed_pumpkin.js,
 * common.js isZilloween) and, by Austin's ruling of 2026-11-22, during Pot Luck
 * Day too (G982, the remake's own rule: inventions register pot-luck-pumpkin-seeds).
 * Every season check (planting, the Plant menu, a seed dropped on a plot, the
 * Lament verb, master gardens, the season cards) reads this one table.
 * js/features/seasons-feature.js installs the season test; until it does every
 * seed is in season.
 */
export const SEASONAL_SEEDS = Object.freeze({ seed_pumpkin: Object.freeze(['zilloween', 'pot_luck_day']) });
let seasonalSeedCheck = () => true;

/** @param {(seedId: string, season: string) => boolean} fn */
export function setSeasonalSeedCheck(fn) {
  seasonalSeedCheck = typeof fn === 'function' ? fn : () => true;
}

/** The seasons a seed plants in ([] for a seed that plants all year). */
export function seedSeasons(seedId) {
  return SEASONAL_SEEDS[seedId] || [];
}

/** Whether a seed may be planted today: it has no seasons, or one of them is on. */
export function seedInSeason(seedId) {
  const seasons = seedSeasons(seedId);
  return !seasons.length || seasons.some((season) => seasonalSeedCheck(seedId, season) !== false);
}

/**
 * PURE: the one line that says when a seasonal seed grows ("Pumpkins grow only during Zilloween
 * and Pot Luck Day."), for the Plant menu, the refusals and the season cards; '' for any other seed.
 */
export function seedSeasonLine(seedId) {
  const seasons = seedSeasons(seedId);
  if (!seasons.length) return '';
  const seed = SEED_CATALOG[seedId];
  const crop = ITEM_CATALOG[seed?.cropId]?.namePlural || (seed?.cropLabel ? `${seed.cropLabel}s` : ITEM_CATALOG[seedId]?.namePlural || 'These');
  const names = seasons.map((id) => SEASONS[id]?.label || id);
  const said = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
  return `${crop} grow only during ${said}.`;
}

/**
 * Seeds in pack that match this garden type (crop vs herb).
 * @param {import('./inventory.js').Inventory} inv
 * @param {'default'|'herb'|string} [gardenType='default']
 * @returns {SeedDef[]}
 */
export function listPlantableSeeds(inv, gardenType = 'default') {
  ensureGardenItems();
  return Object.values(SEED_CATALOG).filter(
    (s) => seedFitsGarden(s, gardenType) && countItem(inv, s.seedId) > 0 && seedInSeason(s.seedId)
  );
}

/**
 * First seed the player has that can be planted in this garden type.
 * @param {import('./inventory.js').Inventory} inv
 * @param {string} [preferSeedId]
 * @param {'default'|'herb'|string} [gardenType]
 */
export function pickSeedToPlant(inv, preferSeedId, gardenType = 'default') {
  const want = gardenType === 'herb' ? 'herb' : 'default';
  if (
    preferSeedId &&
    SEED_CATALOG[preferSeedId] &&
    seedFitsGarden(SEED_CATALOG[preferSeedId], want) &&
    countItem(inv, preferSeedId) > 0 &&
    seedInSeason(preferSeedId)
  ) {
    return SEED_CATALOG[preferSeedId];
  }
  return listPlantableSeeds(inv, want)[0] || null;
}

/** #197: the seed menu's question (InteractionMenuController.as startGardenPlotMenu 1531-1556). */
export const PLANT_PICK_TITLE = 'What would you like to plant?';

/** A seed's plural for a tip ("Plant Spinach Seeds"). */
function seedPlural(seed) {
  return ITEM_CATALOG[seed.seedId]?.namePlural || `${seed.label}s`;
}

/**
 * PURE (#197): the seeds a plot's Plant can ask about, as the verb menu's picture choices
 * ({ classTsid, label, have }), sorted by name as the original's seed menu was
 * (InteractionMenuController.as 1547-1552, sortArrayOfItems: label, case-insensitive). A seed out of
 * season comes with `disabled` and its `reason` (seedSeasonLine) instead of being left out.
 */
export function plantSeedChoices(inv, gardenType = 'default') {
  ensureGardenItems();
  // Austin 2026-11-22: a seed out of season stays in the menu, greyed, with the line saying when it grows.
  return Object.values(SEED_CATALOG)
    .filter((s) => seedFitsGarden(s, gardenType) && countItem(inv, s.seedId) > 0)
    .map((s) => {
      const choice = { classTsid: s.seedId, label: s.label, have: countItem(inv, s.seedId) };
      return seedInSeason(s.seedId) ? choice : { ...choice, disabled: true, reason: seedSeasonLine(s.seedId) };
    })
    .sort((a, b) => a.label.toLowerCase().localeCompare(b.label.toLowerCase()));
}

/** PURE (#197): why a named seed can't go in this bed now, or null when it can. */
export function chosenSeedRefusal(inv, seedId, gardenType = 'default') {
  ensureGardenItems();
  const seed = SEED_CATALOG[seedId];
  const herb = gardenType === 'herb';
  if (!seed) return { reason: 'wrong_garden', msg: "This can't be planted here." };
  if (!seedFitsGarden(seed, gardenType)) {
    return { reason: 'wrong_garden', msg: herb ? 'Only herb seeds go in an herb garden.' : 'Only crop seeds go in a crop garden.' };
  }
  if (countItem(inv, seedId) < 1) return { reason: 'seed', msg: `You don't have any ${seedPlural(seed)}.` };
  if (!seedInSeason(seedId)) return { reason: 'season', msg: seedSeasonLine(seedId) };
  return null;
}

/**
 * PURE (#197): what a plot says to a seed dragged over it (GardenPlotView.as dragOver 166-176,
 * handleDrop 211-215): a seed of the bed's kind on a clean plot plants (ok), on any other plot
 * "Clear the plot first!", and any other seed "This can't be planted here". A seasonal seed out of
 * season says when it grows (seedSeasonLine).
 */
export function seedDropCheck(plot, seedId, gardenType = 'default') {
  ensureGardenItems();
  const seed = SEED_CATALOG[seedId];
  if (!seed || !seedFitsGarden(seed, gardenType)) return { ok: false, tip: "This can't be planted here" };
  if (plot?.state !== 'clean') return { ok: false, tip: 'Clear the plot first!' };
  if (!seedInSeason(seedId)) return { ok: false, tip: seedSeasonLine(seedId) };
  return { ok: true, tip: `Plant ${seedPlural(seed)}` };
}

/**
 * @param {SeedDef} seed
 * @param {'default'|'herb'|string} gardenType
 */
export function seedFitsGarden(seed, gardenType) {
  if (!seed) return false;
  const want = gardenType === 'herb' ? 'herb' : 'default';
  // seed_pumpkin.js 134-140 tags it both seed and herb_seed, so it plants in either bed
  // (GardenView.as 500 lists herb_seed items for an herb bed; potion_garden_plant.js 666).
  return seed.gardenType === want || seed.seedId === 'seed_pumpkin';
}

function spendEnergy(pc, cost) {
  if ((pc.energy || 0) <= cost) {
    // include/garden.js 138, 264, 348, 463: the source's line for every plot action.
    return { ok: false, reason: 'energy', msgs: ["You're too tired to do that."] };
  }
  // G289: metabolics_lose_energy, nothing lost while dead (inc_metabolics.js 108-122).
  loseEnergy(pc, cost);
  return { ok: true, energy: -cost };
}

/**
 * Plant a seed in a clean plot.
 * @param {ReturnType<typeof createGarden>} garden
 * @param {string} key
 * @param {import('./inventory.js').Inventory} inv
 * @param {object} pc
 * @param {string} [seedId]
 * @param {{ now?: number }} [opts]
 */
export function plantPlot(garden, key, inv, pc, seedId, opts = {}) {
  ensureGardenItems();
  const plot = getPlot(garden, key);
  if (!plot) return { ok: false, reason: 'plot', msgs: ['No such plot.'] };
  if (plot.state !== 'clean') {
    // include/garden.js 441-446.
    return { ok: false, reason: 'state', msgs: ['Oops. You need to clean that plot first.'] };
  }
  const gType = garden.gardenType || 'default';
  // #197: a seed chosen by name (the Plant menu's choice, a seed dropped on the plot) is that seed
  // or nothing, never another one (include/garden.js 339-342 checks pc.items_has(args.seed)).
  if (opts.exactSeed && seedId) {
    const why = chosenSeedRefusal(inv, seedId, gType);
    if (why) return { ok: false, reason: why.reason, msgs: [why.msg] };
  }
  const seed = pickSeedToPlant(inv, seedId, gType);
  const outOfSeason = seed ? null : Object.keys(SEASONAL_SEEDS).find((id) => countItem(inv, id) > 0 && seedFitsGarden(SEED_CATALOG[id], gType) && !seedInSeason(id));
  if (outOfSeason) return { ok: false, reason: 'season', msgs: [seedSeasonLine(outOfSeason)] };
  if (!seed) {
    return {
      ok: false,
      reason: 'seed',
      msgs: [
        gType === 'herb'
          ? 'You need herb seeds for this garden.'
          : 'You need crop seeds in your pack.',
      ],
    };
  }
  if (!seedFitsGarden(seed, gType)) {
    return {
      ok: false,
      reason: 'wrong_garden',
      msgs: [
        gType === 'herb'
          ? 'Only herb seeds go in an herb garden.'
          : 'Only crop seeds go in a crop garden.',
      ],
    };
  }
  const profile = gardenActionProfile(gType, 'plant', opts.learned, opts.upgrades);
  const cost = profile.energy;
  // G970: the seed is taken before the energy and handed back if the energy is short, so nothing
  // refunds energy by hand (a refund of the full cost gave energy to the dead, who spent none).
  if (!removeItem(inv, seed.seedId, 1)) return { ok: false, reason: 'seed', msgs: ['Not enough seeds.'] };
  const er = spendEnergy(pc, cost);
  if (!er.ok) {
    addItem(inv, seed.seedId, 1);
    return er;
  }
  const got = applyGardenRewards(pc, profile);
  const now = opts.now ?? Date.now();
  // Growth Spurt / Speedy Herbs cards: crop or herb plots grow 10/20% faster
  // (include/garden.js 361-378 plot grow_modifier, set at planting).
  // sowPlot also clears the fertilizer mark: a plot picked by hand after a Dung-Kicker pour
  // kept it in older saves.
  sowPlot(plot, seed.seedId, now, 1 - gardenGrowModifier(
    seed.gardenType === 'herb' ? 'herb' : 'default',
    opts.upgrades || pc?.imaginationUpgrades || []
  ));
  // A plot still wet from before starts growing at once (include/garden.js plant).
  return {
    ok: true,
    reason: 'planted',
    plotKey: key,
    seedId: seed.seedId,
    cropId: seed.cropId,
    profile,
    // include/garden.js 410: the seed's name_plural.
    msgs: [`You planted some ${seedPlural(seed)}.`],
    speech: actionTalkback(garden, 'plant', opts, { energy: cost, ...got }),
    effects: profile.legacy
      ? { energy: -cost }
      : { energy: -cost, mood: profile.mood, xp: profile.xp },
  };
}

/**
 * G537: any dry plot takes water, empty, growing or picked alike. include/garden.js's water
 * action never looks at the plot's state; the client watered a dry plot whatever it held
 * (GardenView.doesPlotNeedWater, GardenPlotView.handleDrop: water_time < max) and drew the
 * wet soil under it (GardenPlotView.buildPlot 'wet'/'dry'). A wet empty plot starts a seed
 * growing at once.
 */
export function plotNeedsWater(plot, now = Date.now()) {
  if (!plot) return false;
  if (!plot.wet) return true;
  // GardenView.as 540-543 and master_garden.js 1185-1196: a plot takes water again once it has
  // lost garden_water_threshold (config_prod.js 41: one hour) of its watering; never
  // when a new watering would leave it less than it has. #1093: the same on a shared street bed
  // (the realtime server's gardens.go water) and a neighbour's bed (the site's HomeTending.php
  // refuse), as Glitch's public gardens were: one rule, rewaterMs in both their data files.
  return plotWaterLeftMs(plot, now) < Math.min(plotWaterMs(plot), GARDEN_WATER_MS) - GARDEN_HOUR_MS;
}

/** Whether any plot in the garden takes water (potion_garden_water.js getValidTargets). */
export function gardenNeedsWater(garden, now = Date.now()) {
  return Object.values(garden?.plots || {}).some((plot) => plotNeedsWater(plot, now, garden));
}

/**
 * GardenManager.as sendAction 109-113: a garden act while the last one is still going (the client
 * locked garden actions until the server answered) is refused with this feed line and CLICK_FAILURE
 * (#1093: a click during the plant bar, a second seed while the first is still asked).
 */
export const GARDEN_SLOW_DOWN_LINE = 'Slow down! Gardening is a leisure activity.';

/** potion_garden_water.js onPour, when no plot is dry. */
export const GARDEN_NO_DRY_PLOTS_LINE = "Oops, there aren't any dry plots here.";

/**
 * Water a plot (sets wet so growth can advance).
 * Requires watering_can unless opts.requireTool === false.
 * @param {ReturnType<typeof createGarden>} garden
 * @param {string} key
 * @param {object} pc
 * @param {{ now?: number, inv?: import('./inventory.js').Inventory, requireTool?: boolean }} [opts]
 */
export function waterPlot(garden, key, pc, opts = {}) {
  const plot = getPlot(garden, key);
  if (!plot) return { ok: false, reason: 'plot', msgs: ['No such plot.'] };
  if (!plotNeedsWater(plot, opts.now ?? Date.now(), garden)) {
    return { ok: false, reason: 'wet', msgs: ['That plot is already wet.'] };
  }
  const requireTool = opts.requireTool !== false;
  if (requireTool && opts.inv && !hasWateringCan(opts.inv)) {
    return {
      ok: false,
      reason: 'tool',
      msgs: ['You need a Watering Can to water plots.'],
      speech: gardenTalkback('broken_watering_can', { rng: opts.talkRng, failed: true }),
    };
  }
  const profile = gardenActionProfile(garden.gardenType, 'water', opts.learned, opts.upgrades);
  // include/garden.js:125-130: a working Irrigator 9000 first, then a Watering Can.
  const can = opts.inv ? firstWorkingTool(opts.toolState, opts.inv, WATERING_CAN_TOOLS, profile.toolWear) : null;
  const toolId = can ? can.tool || can.fallback : null;
  if (requireTool && toolId && opts.toolState) {
    const toolCheck = canUseTool(opts.toolState, toolId, profile.toolWear);
    if (!toolCheck.ok) return gardenToolRefusal(toolId, toolCheck, opts);
  }
  const cost = profile.energy;
  const er = spendEnergy(pc, cost);
  if (!er.ok) return er;
  if (!rollSucceeds(profile, opts)) {
    // Source: a failed water still costs the package energy plus 3 mood
    // (include/garden.js 215 metabolics_lose_mood(3); G300: nothing while dead).
    const moodLost = pc.mood != null ? loseMood(pc, GARDEN_WATER_FAIL_MOOD) : 0;
    return {
      ok: false,
      reason: 'failed',
      plotKey: key,
      profile,
      msgs: [`${GARDEN_WATER_FAILED_LINE} (−${cost} energy, −${moodLost} mood)`],
      speech: actionTalkback(garden, 'water', opts, null, { failed: true }),
      effects: { energy: -cost, mood: -moodLost },
    };
  }
  const got = applyGardenRewards(pc, profile);
  const now = opts.now ?? Date.now();
  wetPlot(plot, now);
  const toolUse = requireTool && toolId && opts.toolState
    ? useToolCondition(opts.toolState, toolId, profile.toolWear)
    : null;
  return {
    ok: true,
    reason: 'watered',
    plotKey: key,
    profile,
    msgs: ['You watered a plot.', ...(toolUse?.broke ? [toolUse.msg] : [])],
    speech: actionTalkback(garden, 'water', opts, { energy: cost, ...got }),
    effects: profile.legacy
      ? { energy: -cost, mood: 1 }
      : { energy: -cost, mood: profile.mood, xp: profile.xp },
    toolUse,
  };
}

/**
 * Harvest a ripe crop plot → dirty + add produce to pack.
 */
export function harvestPlot(garden, key, inv, pc, opts = {}) {
  ensureGardenItems();
  const plot = getPlot(garden, key);
  if (!plot) return { ok: false, reason: 'plot', msgs: ['No such plot.'] };
  if (plot.state !== 'crop' || !plot.seed) {
    // include/garden.js 597-605.
    return { ok: false, reason: 'state', msgs: ['Oops. There is nothing there to pick.'] };
  }
  const seed = SEED_CATALOG[plot.seed];
  if (!seed) {
    return { ok: false, reason: 'seed', msgs: ['Unknown crop.'] };
  }
  const profile = gardenActionProfile(garden.gardenType, 'harvest', opts.learned, opts.upgrades);
  const cost = profile.energy;
  if ((pc.energy || 0) <= cost) {
    // include/garden.js 461-465.
    return { ok: false, reason: 'energy', msgs: ["You're too tired to do that."] };
  }
  const rng = opts.rng || Math.random;
  if (!rollSucceeds(profile, opts)) {
    // Source: a failed pick costs nothing and leaves the crop in the ground.
    const lines = GARDEN_HARVEST_FAILED_LINES[profile.gardenType];
    const line = lines[Math.floor(rng() * lines.length) % lines.length];
    return {
      ok: false,
      reason: 'failed',
      plotKey: key,
      profile,
      msgs: [line],
      // The pick always talks (talkback_key is set for 'pick' at every rank).
      speech: {
        key: `${profile.gardenType === 'herb' ? 'herb' : 'crop'}_harvest_na_failed`,
        speaker: profile.gardenType === 'herb' ? 'Herb Garden plot' : 'Crop Garden plot',
        text: line,
        durationMs: GARDEN_TALKBACK_MS,
        slugs: null,
        failed: true,
      },
    };
  }
  loseEnergy(pc, cost); // G289 loss gate
  // Players without Croppery I / Herbalism I receive half (rounded).
  const n = profile.halfHarvest ? Math.round(seed.produces / 2) : seed.produces;
  let bonus = 0;
  if (
    profile.bonusMultiplier &&
    profile.bonusChance &&
    (opts.maxLuck || rng() < profile.bonusChance)
  ) {
    bonus = n * (profile.bonusMultiplier - 1);
  }
  addItem(inv, seed.cropId, n + bonus);
  let got = { mood: 2, xp: 2 };
  if (profile.legacy) {
    if (pc.mood != null) {
      got.mood = gainMetabolic(pc, 'mood', 2);
    }
    got.xp = grantMoodXp(pc, 2);
  } else {
    got = applyGardenRewards(pc, profile);
  }
  const now = opts.now ?? Date.now();
  plot.state = 'dirty';
  plot.seed = null;
  // include/garden.js 553: picking ends the fertilizer with the crop (and 551, the planter's claim).
  plot.fertilized = false;
  plot.guanoAt = null;
  delete plot.planter;
  delete plot.ripeAt;
  startStage(plot, now);
  return {
    ok: true,
    reason: 'harvested',

    plotKey: key,
    cropId: seed.cropId,
    count: n + bonus,
    baseCount: n,
    bonusCount: bonus,
    superHarvest: bonus > 0,
    profile,
    msgs: [pickedLine(seed, n)],
    // G953 (#436): the bonus is its own line, beside the pick's (include/garden.js 486-505).
    superLine: bonus ? superHarvestLine(seed, bonus) : null,
    speech: actionTalkback(garden, 'harvest', opts, { energy: cost, ...got }),
    effects: {
      energy: -cost,
      mood: profile.legacy ? 2 : profile.mood,
      xp: profile.legacy ? 2 : profile.xp,
      // The whole pick reaches the pack; superItems is the Super Harvest's share of it, which the
      // pick's own activity line leaves to the super line (content.js finalizeMsgs).
      items: { [seed.cropId]: n + bonus },
      ...(bonus ? { superItems: { [seed.cropId]: bonus } } : {}),
    },
  };
}

/**
 * The crops' name_plural (glitch-GameServerJS items/<crop>.js 6) where it is not the label plus s.
 */
export const CROP_PLURALS = Object.freeze({
  spinach: 'Spinach',
  tomato: 'Tomatoes',
  corn: 'Corn',
  potato: 'Potatoes',
  rice: 'Rice',
  broccoli: 'Broccoli',
  rubeweed: 'Sprigs of Rubeweed',
  rookswort: 'Sprigs of Rookswort',
  silvertongue: 'Sprigs of Silvertongue',
  gandlevery: 'Sprigs of Gandlevery',
});

/**
 * The Super Harvest line (G900 #426, G953 #436): the extra items only, as Glitch said it ("Super
 * Harvest! " and the item_give effect, include/garden.js 486-498: bonus_items = num *
 * (bonus_multiplier - 1)), floated and logged on its own while the pick's line counts num, so the
 * two add up to the pack's gain. G900's "+6 more" sat beside a log line of +9 (the whole pick).
 */
export function superHarvestLine(seed, bonus) {
  return superHarvestWords(bonus, seed.cropLabel, CROP_PLURALS[seed.cropId] || `${seed.cropLabel}s`);
}

/** include/garden.js 518-522: "You picked some Potatoes." (more than one) or "You picked an Onion." */

export function pickedLine(seed, n) {
  if (n > 1) return `You picked some ${CROP_PLURALS[seed.cropId] || `${seed.cropLabel}s`}.`;
  return `You picked ${/^[aeiou]/i.test(seed.cropLabel) ? 'an' : 'a'} ${seed.cropLabel}.`;
}

/**
 * Clear a dirty plot → clean (hoe).
 * Requires hoe unless opts.requireTool === false.
 * @param {ReturnType<typeof createGarden>} garden
 * @param {string} key
 * @param {object} pc
 * @param {{ now?: number, inv?: import('./inventory.js').Inventory, requireTool?: boolean }} [opts]
 */
export function clearPlot(garden, key, pc, opts = {}) {
  const plot = getPlot(garden, key);
  if (!plot) return { ok: false, reason: 'plot', msgs: ['No such plot.'] };
  if (plot.state !== 'dirty') {
    // include/garden.js 331-336.
    return { ok: false, reason: 'state', msgs: ["Oops. Don't need no hoeing."] };
  }
  const requireTool = opts.requireTool !== false;
  if (requireTool && opts.inv && !hasHoe(opts.inv)) {
    return {
      ok: false,
      reason: 'tool',
      msgs: ['You need a Hoe to clear dirty plots.'],
      speech: gardenTalkback('broken_hoe', { rng: opts.talkRng, failed: true }),
    };
  }
  const profile = gardenActionProfile(garden.gardenType, 'clear', opts.learned, opts.upgrades, { aggressiveOff: pc?.aggressiveOff === true });
  // include/garden.js:233-238: a working High-Class Hoe first, then a Hoe.
  const hoe = opts.inv ? firstWorkingTool(opts.toolState, opts.inv, HOE_TOOLS, profile.toolWear) : null;
  const toolId = hoe ? hoe.tool || hoe.fallback : null;
  if (requireTool && toolId && opts.toolState) {
    const toolCheck = canUseTool(opts.toolState, toolId, profile.toolWear);
    if (!toolCheck.ok) return gardenToolRefusal(toolId, toolCheck, opts);
  }
  const cost = profile.energy;
  const er = spendEnergy(pc, cost);
  if (!er.ok) return er;
  const got = applyGardenRewards(pc, profile);
  const now = opts.now ?? Date.now();
  plot.state = 'clean';
  plot.seed = null;
  startStage(plot, now);
  const toolUse = requireTool && toolId && opts.toolState
    ? useToolCondition(opts.toolState, toolId, profile.toolWear)
    : null;
  return {
    ok: true,
    reason: 'cleared',
    plotKey: key,
    profile,
    // include/garden.js 279.
    msgs: ['You cleaned a plot.', ...(toolUse?.broke ? [toolUse.msg] : [])],
    speech: actionTalkback(garden, 'clear', opts, { energy: cost, ...got }),
    effects: profile.legacy
      ? { energy: -cost }
      : { energy: -cost, mood: profile.mood, xp: profile.xp },
    toolUse,
  };
}

/**
 * Best default action for a plot (for one-click tend helpers).
 * @param {ReturnType<typeof createEmptyPlot>} plot
 * @param {import('./inventory.js').Inventory} inv
 * @param {'default'|'herb'|string} [gardenType]
 */
export function suggestedPlotAction(plot, inv, gardenType = 'default') {
  if (!plot) return null;
  if (plot.state === 'dirty') return 'clear';
  if (plot.state === 'clean') {
    return listPlantableSeeds(inv, gardenType).length ? 'plant' : null;
  }
  if (plot.state === 'crop') return 'harvest';
  if ((plot.state === 'seeds' || plot.state === 'shoots') && !plot.wet) return 'water';
  return null;
}

/**
 * Run suggested action on a plot.
 * Passes inv into water/clear for tool checks.
 */
export function tendPlot(garden, key, inv, pc, opts = {}) {
  const plot = getPlot(garden, key);
  const gType = garden?.gardenType || 'default';
  const action = suggestedPlotAction(plot, inv, gType);
  if (!action) {
    return { ok: false, reason: 'noop', msgs: ['Nothing to do on that plot right now.'] };
  }
  const toolOpts = { ...opts, inv };
  if (action === 'plant') return plantPlot(garden, key, inv, pc, opts.seedId, toolOpts);
  if (action === 'water') return waterPlot(garden, key, pc, toolOpts);
  if (action === 'harvest') return harvestPlot(garden, key, inv, pc, toolOpts);
  if (action === 'clear') return clearPlot(garden, key, pc, toolOpts);
  return { ok: false, reason: 'unknown', msgs: ['Unknown garden action.'] };
}

/** GardenManager.as 36-37 / #2239 (Austin 2027-01-02): what fertilizes; any non-dry (> 0%) plot takes Guano (as GSJS include/garden.js). */
export const GARDEN_FERTILIZER = 'guano';
export const GARDEN_FERTILIZE_PERC = 0;

/** croppery_fertilize / herbalism_fertilize: a 2 second action (catalog_skill_packages.js). */
export const GARDEN_FERTILIZE_MS = 2000;

/** include/garden.js 648, 664, 675; GardenPlotView.as 154-165 (the tip while a Guano is dragged). #2036: name 1 Guano clearly. */
export const FERTILIZE_TEXT = Object.freeze({
  done: 'You fertilized a plot with 1 Guano.',
  noGuano: "Oops. You don't have any guano!",
  nothing: 'Oops. There is nothing there to fertilize.',
  tipOk: 'Fertilize this plot (1 Guano)',
  tipFull: "This plot doesn't need more fertilizer",
  tipDry: 'You need to water it first!',
  tipMore: 'You need to water it more first!',
  tipNo: "You can't fertilize this!",
});

/** water_time / max_water_time: how much of the watering is left, 0 on a dry plot. */
export function plotWaterFraction(plot, now = Date.now()) {
  if (!plot?.wet) return 0;
  const wetAt = typeof plot.wetAt === 'number' ? plot.wetAt : now;
  return Math.max(0, Math.min(1, 1 - (now - wetAt) / plotWaterMs(plot)));
}

/** How long until a wet plot dries, in ms (0 on a dry plot). */
export function plotWaterLeftMs(plot, now = Date.now()) {
  if (!plot?.wet) return 0;
  const wetAt = typeof plot.wetAt === 'number' ? plot.wetAt : now;
  return Math.max(0, wetAt + plotWaterMs(plot) - now);
}

/**
 * GardenPlotView.as 152-168 and 217-222: whether a plot takes Guano now, and the tip that says so.
 * Fertilized first, then seeds or shoots, then at least 80% watered.
 * @returns {{ ok: boolean, tip: string }}
 */
export function fertilizeCheck(plot, now = Date.now()) {
  if (plot?.fertilized) return { ok: false, tip: FERTILIZE_TEXT.tipFull };
  if (plot?.state !== 'seeds' && plot?.state !== 'shoots') return { ok: false, tip: FERTILIZE_TEXT.tipNo };
  const left = plotWaterFraction(plot, now);
  if (left <= 0) return { ok: false, tip: FERTILIZE_TEXT.tipDry };
  if (GARDEN_FERTILIZE_PERC > 0 && left < GARDEN_FERTILIZE_PERC) return { ok: false, tip: FERTILIZE_TEXT.tipMore };
  return { ok: true, tip: FERTILIZE_TEXT.tipOk };
}

/**
 * G1305: why a plot click did nothing. GardenView.as 509-512 says the seeds line; the tool lines are
 * the red tips Glitch's plot card showed under the pointer (GardenPlotDetails.as 127-129, 166-168),
 * which the remake has no card for, so the click says them.
 */
export const PLOT_CLICK_LINES = Object.freeze({
  noSeeds: "You don't have any seeds to plant!",
  noHoe: 'You need a Hoe!',
  noCan: 'Get a Watering Can!',
});

/**
 * PURE (G1305, #695, Austin 2026-11-25): what one click (or tap, or Enter while tending) on a plot
 * does, as Glitch's GardenView.as onPlotClick 476-528 chose it. In its order:
 * 1. ripe (harvestable): harvest. Another player's crop in its planter's minute is refused by the
 *    verb path (G368, GardenView.as 481-486), so it is a harvest here too.
 * 2. dirty (mature_level 4): clear, when a Hoe is in the pack (HOE_TOOLS), else nothing.
 * 3. a depleted garden's empty plot (mature_level 5): nothing.
 * 4. empty and wet (mature_level 0, water_time > 0): plant, which asks what to plant (the seed
 *    menu, 500-505), when seeds of the bed's kind are in the pack, else the no-seeds line.
 * 5. needs water (doesPlotNeedWater 540-543, js/garden.js plotNeedsWater): water, when a Watering
 *    Can is in the pack (WATER_TOOLS), else nothing. An empty dry plot lands here.
 * 6. seeds or shoots, not fertilized, Guano in the pack, 80% watered: fertilize.
 * 7. otherwise nothing (CLICK_FAILURE).
 * Glitch asked only for the tool in the pack (hasItemsFromList): a worn one is the verb's refusal.
 * I1382: on a growing plot that is still wet the click opens the plot's menu instead (plotClickOpensMenu).
 * @returns {{ action: 'harvest'|'clear'|'plant'|'water'|'fertilize'|null, line: string }}
 */
export function plotClickAction(plot, inv, { garden = null, gardenType = garden?.gardenType || 'default', now = Date.now() } = {}) {
  const none = (line = '') => ({ action: null, line });
  if (!plot) return none();
  if (plot.state === 'crop') return { action: 'harvest', line: '' };
  if (plot.state === 'dirty') return hasHoe(inv) ? { action: 'clear', line: '' } : none(PLOT_CLICK_LINES.noHoe);
  if (plot.state === 'clean' && garden?.depleted) return none();
  if (plot.state === 'clean' && plotWaterLeftMs(plot, now) > 0) {
    return plantSeedChoices(inv, gardenType).length ? { action: 'plant', line: '' } : none(PLOT_CLICK_LINES.noSeeds);
  }
  if ((plot.state === 'clean' || plot.state === 'seeds' || plot.state === 'shoots') && plotNeedsWater(plot, now, garden)) {
    return hasWateringCan(inv) ? { action: 'water', line: '' } : none(PLOT_CLICK_LINES.noCan);
  }
  if ((plot.state === 'seeds' || plot.state === 'shoots') && countItem(inv, GARDEN_FERTILIZER) > 0 && fertilizeCheck(plot, now).ok) {
    return { action: 'fertilize', line: '' };
  }
  return none();
}

/**
 * I1382 (Austin 2026-12-31): a growing plot with any water left opens its menu on a click, whatever
 * plotClickAction would have done, so a click never tops up a plot that is still wet. Glitch poured as
 * soon as an hour of the watering was gone (GardenView.as 540-543); that is still when the menu offers
 * Water. A fully dry plot is watered by the click, as ever.
 */
export function plotClickOpensMenu(plot, now = Date.now()) {
  return (plot?.state === 'seeds' || plot?.state === 'shoots') && plotWaterLeftMs(plot, now) > 0;
}

/**
 * include/garden.js 625-639 on one plot: seeds go straight to shoots (not marked fertilized, so
 * the shoots can take Guano of their own); shoots keep a tenth of what is left of their second
 * grow and are marked fertilized. Dung-Kicker Drops does the same (master_garden.js).
 */
export function applyFertilizer(plot, seed, now = Date.now()) {
  if (plot.state === 'seeds') {
    plot.state = 'shoots';
    startStage(plot, now);
  } else if (plot.state === 'shoots') {
    const need = plotStageMs(plot, 'shoots');
    const left = Math.max(0, need - stageElapsedMs(plot, now));
    plot.stageStartedAt = now - (need - 0.1 * left);
    plot.growthMs = 0;
    plot.fertilized = true;
  }
}

/**
 * Guano on one plot by hand: include/garden.js 609-669, with the client's checks
 * (GardenPlotView.as handleDrop, GardenView.as onPlotClick). One Guano, no energy, no mood, no iMG
 * (the packages have none), no talkback (talkback_key = null).
 * guanoAt marks the hand's act: a seeds plot going to shoots looks like growth otherwise
 * (js/neighbours-mp.js tendAct).
 */
export function fertilizePlot(garden, key, inv, opts = {}) {
  const plot = getPlot(garden, key);
  if (!plot) return { ok: false, reason: 'plot', msgs: ['No such plot.'] };
  const seed = plot.seed ? SEED_CATALOG[plot.seed] : null;
  if (!seed || plot.fertilized || (plot.state !== 'seeds' && plot.state !== 'shoots')) {
    return { ok: false, reason: 'state', msgs: [FERTILIZE_TEXT.nothing] };
  }
  const now = opts.now ?? Date.now();
  const check = fertilizeCheck(plot, now);
  if (!check.ok) return { ok: false, reason: 'water', msgs: [check.tip] };
  if (countItem(inv, GARDEN_FERTILIZER) < 1 || !removeItem(inv, GARDEN_FERTILIZER, 1)) {
    return { ok: false, reason: 'guano', msgs: [FERTILIZE_TEXT.noGuano] };
  }
  applyFertilizer(plot, seed, now);
  plot.guanoAt = now;
  return {
    ok: true,
    reason: 'fertilized',
    plotKey: key,
    seedId: plot.seed,
    profile: gardenActionProfile(garden.gardenType, 'fertilize', opts.learned, opts.upgrades),
    msgs: [FERTILIZE_TEXT.done],
    speech: null,
    effects: { energy: 0, mood: 0, xp: 0 },
  };
}

/**
 * The plots Water all would water right now and what it would spend: every dry plot in the
 * order waterAllPlots goes, each at the water package's energy, stopping where energy runs out
 * (include/master_garden.js 113-124: the bed-wide water checks energy against energy_cost
 * before each plot and stops with "You're too tired to do that."). A failed roll costs the
 * same energy as a watered plot (include/garden.js 215), so the sum is what waterAllPlots spends.
 * @returns {{ keys: string[], dry: number, cost: number, energy: number }}
 */
export function waterAllPlan(garden, pc, opts = {}) {
  const now = opts.now ?? Date.now();
  const cost = gardenActionProfile(garden?.gardenType, 'water', opts.learned, opts.upgrades).energy;
  let left = Number(pc?.energy) || 0;
  const keys = [];
  let dry = 0;
  for (const key of Object.keys(garden?.plots || {})) {
    if (!plotNeedsWater(garden.plots[key], now, garden)) continue;
    dry += 1;
    if (left <= cost) continue;
    left -= cost;
    keys.push(key);
  }
  return { keys, dry, cost, energy: cost * keys.length };
}

/** potion_garden_water.js 543-544 canPour: the bed-wide water greyed when energy can't cover it. */
export const GARDEN_WATER_ALL_TIRED_LINE = "You don't have enough energy to do that!";

/**
 * Water every dry plot in the bed with the can: the remake's own Water all (Glitch's beds had only
 * tend, remove and upgrade, garden_new.js 54-143, and the can watered one plot at a time; bulk
 * tending was Master Gardener's potions). Modelled on potion_garden_water; kept by Austin 2026-11-28.
 * G537: empty and picked plots too, as master_garden.js potionTendGarden waters every plot;
 * with nothing dry it refuses before any energy is spent (onPour's line).
 * @param {ReturnType<typeof createGarden>} garden
 * @param {object} pc
 * @param {{ now?: number, inv?: import('./inventory.js').Inventory, requireTool?: boolean }} [opts]
 */
export function waterAllPlots(garden, pc, opts = {}) {
  if (!gardenNeedsWater(garden, opts.now ?? Date.now())) {
    return { ok: false, watered: 0, reason: 'none', msgs: [GARDEN_NO_DRY_PLOTS_LINE] };
  }
  const requireTool = opts.requireTool !== false;
  if (requireTool && opts.inv && !hasWateringCan(opts.inv)) {
    return {
      ok: false,
      watered: 0,
      reason: 'tool',
      msgs: ['You need a Watering Can to water plots.'],
    };
  }
  let n = 0;
  let spent = 0;
  let failed = 0;
  const msgs = [];
  for (const key of Object.keys(garden.plots || {})) {
    const r = waterPlot(garden, key, pc, opts);
    if (r.ok) {
      n += 1;
      spent += -(r.effects?.energy || 0);
      if (r.msgs?.[0]) msgs.push(r.msgs[0]);
    } else if (r.reason === 'failed') {
      failed += 1;
      spent += -(r.effects?.energy || 0);
    } else if (r.reason === 'energy') {
      return {
        ok: n > 0,
        watered: n,
        reason: n > 0 ? 'partial' : 'energy',
        msgs: n > 0 ? [`Watered ${n} plot(s) before running out of energy.`] : r.msgs,
      };
    } else if (r.reason === 'tool' || r.reason === 'broken_tool') {
      return {
        ok: n > 0,
        watered: n,
        reason: n > 0 ? 'partial' : r.reason,
        msgs: n > 0 ? [`Watered ${n} plot(s) before the Watering Can gave out.`, ...(r.msgs || [])] : r.msgs,
      };
    }
  }
  if (!n && failed) {
    return { ok: false, watered: 0, failed, reason: 'failed', msgs: [GARDEN_WATER_FAILED_LINE] };
  }
  if (!n) return { ok: false, watered: 0, reason: 'none', msgs: [GARDEN_NO_DRY_PLOTS_LINE] };
  return {
    ok: true,
    watered: n,
    failed,
    msgs: [
      `You watered ${n} plot(s).`,
      ...(failed ? [`${failed} plot(s) stayed dry. ${GARDEN_WATER_FAILED_LINE}`] : []),
    ],
    effects: { energy: -spent },
  };
}

/**
 * A wait in plain words: "under a minute", "4 min", "1 h 9 min". Minutes round up, so a
 * crop is never said to be ready before it is.
 */
export function gardenWaitLabel(ms) {
  const left = Math.max(0, Number(ms) || 0);
  if (left < 60_000) return 'under a minute';
  const mins = Math.ceil(left / 60_000);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/**
 * Growing time left until the plot is a crop, in ms: the rest of this stage and, for seeds, the
 * shoots after it. Time only passes while wet (getPlotStatus grow_time, include/garden.js 1166-1174).
 */
export function plotRipeInMs(plot, now = Date.now()) {
  if (!plot || (plot.state !== 'seeds' && plot.state !== 'shoots')) return 0;
  const left = Math.max(0, plotStageMs(plot) - stageElapsedMs(plot, now));
  return left + (plot.state === 'seeds' ? plotStageMs(plot, 'shoots') : 0);
}

/**
 * Human-readable plot status for UI. A growing plot says how long is left: the original drew a
 * growth bar and a water bar over the plot (GardenPlotDetails.as 83-96); the words say the same.
 * @param {ReturnType<typeof createEmptyPlot>} plot
 */
export function plotStatusLabel(plot, now = Date.now()) {
  if (!plot) return '—';
  const seed = plot.seed ? SEED_CATALOG[plot.seed] : null;
  const crop = seed?.cropLabel || '';
  const growing = (stage) => {
    if (!seed) return `${crop} ${stage}${plot.wet ? ' · wet' : ' · needs water'}`;
    const ripeIn = plotRipeInMs(plot, now);
    if (!plot.wet) return `${crop} ${stage} · needs water · ${gardenWaitLabel(ripeIn)} of growing left`;
    const waterLeft = plotWaterLeftMs(plot, now);
    // The water runs out first: say when, so the gardener knows to come back with the can.
    return waterLeft < ripeIn
      ? `${crop} ${stage} · wet · ready in ${gardenWaitLabel(ripeIn)} · dries in ${gardenWaitLabel(waterLeft)}`
      : `${crop} ${stage} · wet · ready in ${gardenWaitLabel(ripeIn)}`;
  };
  switch (plot.state) {
    case 'clean':
      return 'Clean · ready to plant';
    case 'seeds':
      return growing('seeds');
    case 'shoots':
      return growing('shoots');
    case 'crop':
      return `${crop} ready to harvest!`;
    case 'dirty':
      return 'Dirty · clear to plant';
    default:
      return plot.state;
  }
}

/**
 * Progress 0–1 for current grow stage (UI bar).
 */
export function plotGrowProgress(plot, now = Date.now()) {
  if (!plot || (plot.state !== 'seeds' && plot.state !== 'shoots')) return 0;
  const seed = SEED_CATALOG[plot.seed];
  if (!seed) return 0;
  const need = plotStageMs(plot);
  if (need <= 0) return 1;
  return Math.min(1, Math.max(0, stageElapsedMs(plot, now) / need));
}

/**
 * Ordered plot keys row-major.
 * @param {ReturnType<typeof createGarden>} garden
 */
export function listPlotKeys(garden) {
  const keys = [];
  for (let r = 1; r <= garden.rows; r++) {
    for (let c = 1; c <= garden.cols; c++) {
      keys.push(plotKey(c, r));
    }
  }
  return keys;
}

export function seedIcon(seedId) {
  return itemIcon(seedId);
}

export function cropIcon(cropId) {
  return itemIcon(cropId);
}
