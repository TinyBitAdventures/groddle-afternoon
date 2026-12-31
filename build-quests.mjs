#!/usr/bin/env node
/**
 * Rebuild assets/content/quests.json from Tiny Speck's glitch-GameServerJS
 * (CC0) with the fields the quest-offer engine needs.
 *
 *   node build-quests.mjs            (from ~/Documents/glitch-audit/spike)
 *   node build-quests.mjs --check    (exit 1 when quests.json or meta.json is stale)
 *
 * Supersedes the quest half of ../scripts/extract-gsjs-content.mjs: if that
 * script is re-run, run this one afterwards. Every field the older extractor
 * produced is kept with the same meaning (classTsid, title, desc, offer,
 * completion, requirements[{id,type,name,num,classId,desc}], rewards,
 * prereqQuests, isJob, autoComplete), so requirement `name` keys used as
 * progress keys in saves and game.js stay identical.
 *
 * Added per quest:
 *   isRepeatable, isEmergency, isMultiplayer, hideQuestlog, familiarTurnin,
 *   silentComplete, showAlert, acceptLabel, declineLabel,
 *   prerequisites[{condition,value,not}]  (GSJS npc_quests.js gate list)
 *   endNpcs[], locations[], instanced, needsStart (has onStarted),
 *   movesOnStart (onStarted moves you: questInstanceLocation,
 *     instances_create_delayed or teleportToLocationDelayed; #83's offer note)
 *   movesOnAccept (onAccepted does the same: the NPC offers whose accept moves
 *     you, quest.js onAccept 68; Gwendolyn's Task, Juju Bandits, the Rook hall)
 *   timer {buff, durationSec}  (onStarted buffs_apply time limit)
 *   giveItems[{classTsid,count}]  (doProvided: createItemFromFamiliar on accept)
 *   chainOffers[]  (quests offered from this quest's completion code)
 *   offerTriggers[] (where the original offered it; see TRIGGER TYPES below)
 *   solo, soloReason, custom, prereqProxy
 *   requirements[].recipeId/outputClass/tool/recipeName/remove/conditional
 *
 * TRIGGER TYPES (offerTriggers[].type):
 *   level        quests_level_map (inc_quests.js quests_give_level_do)
 *   xp           xp threshold in inc_stats.js stats_add_xp
 *   skill        skills_get_quest_map + inc_skills.js intro quests
 *   quest        quests_offer() from another quest's completion code
 *   npc          setAvailableQuests() on an NPC (talk-to offer, getAvailableQuests)
 *   achievement  quests_offer() in an achievement's onComplete / quests_login
 *   region       entering a region (savanna.js)
 *   event        named special hook (death, shrine_donation, emblems, streets_visited, item_use, ...)
 *   prerequisites  no giver survives in the dump; the quest's own `prerequisites`
 *                  list is the gate, delivered by the familiar (inferred: true)
 *   inferred     the remake's stand-in for a quest with no giver and no conditions
 *                in GSJS (inferred: true; tools/quest-gates/table.mjs STAND_INS, R18)
 *
 * Every gate that is not GSJS's own has a row in tools/quest-gates/table.mjs
 * (tests/quest-gates-gsjs.test.js).
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { decodeDataText } from './tools/data-text.mjs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { QUEST_ROOMS, OFFER_OVERRIDES, isBuiltRoom } from './public/js/quest-rooms/catalog.js';
import { OFFER_NEEDS, SPECIAL_TRIGGERS, STAND_INS } from './tools/quest-gates/table.mjs';

const CHECK = process.argv.includes('--check');

const ROOT = dirname(fileURLToPath(import.meta.url));
const GS = join(ROOT, '../glitch-GameServerJS');
const CONTENT = join(ROOT, 'public/assets/content');

const read = (p) => readFileSync(join(GS, p), 'utf8');
const stripLineComments = (src) =>
  src.split('\n').filter((line) => !/^\s*\/\//.test(line)).map((line) => line.replace(/\s\/\/.*$/, '')).join('\n');

/* ------------------------------------------------------------------ */
/* Recipes (GSJS catalog_recipes.js, cross-checked with remake recipes) */
/* ------------------------------------------------------------------ */
function loadGsjsRecipes() {
  const ctx = { recipes: {} };
  vm.runInNewContext(read('items/catalog_recipes.js'), ctx, { timeout: 5000 });
  for (const [key, fn] of Object.entries(ctx)) {
    if (typeof fn === 'function' && key.startsWith('set_catalog_recipes')) fn.call(ctx);
  }
  return ctx.recipes;
}
const GSJS_RECIPES = loadGsjsRecipes();
const REMAKE_RECIPES = JSON.parse(readFileSync(join(CONTENT, 'recipes.json'), 'utf8'));
const REMAKE_RECIPE_BY_ID = new Map(
  Object.entries(REMAKE_RECIPES).map(([key, r]) => [String(r.id), { key, ...r }])
);

/* ------------------------------------------------------------------ */
/* Offer sources                                                        */
/* ------------------------------------------------------------------ */
const triggers = new Map(); // quest -> trigger[]
const addTrigger = (quest, trigger) => {
  if (!quest) return;
  if (!triggers.has(quest)) triggers.set(quest, []);
  const list = triggers.get(quest);
  const sig = JSON.stringify(trigger);
  if (!list.some((t) => JSON.stringify(t) === sig)) list.push(trigger);
};

// quests_level_map (players/inc_quests.js). The original loop only scanned
// levels 2..30, so the level-40 entry never fired; it is kept, flagged.
{
  const src = read('players/inc_quests.js');
  const body = src.slice(src.indexOf('function quests_level_map'), src.indexOf('function quests_give_level_do'));
  for (const m of stripLineComments(body).matchAll(/(\d+)\s*:\s*'([a-z0-9_]+)'/g)) {
    const level = Number(m[1]);
    addTrigger(m[2], level > 30 ? { type: 'level', level, note: 'source loop stops at level 30' } : { type: 'level', level });
  }
  // quests_login achievement offers
  for (const m of src.matchAll(/achievements_has\('([a-z0-9_]+)'\)\) this\.quests_offer\('([a-z0-9_]+)'\)/g)) {
    addTrigger(m[2], { type: 'achievement', achievement: m[1] });
  }
  if (/locations_count >= 302[\s\S]{0,60}phantom_glitch/.test(src)) {
    addTrigger('phantom_glitch', { type: 'event', event: 'streets_visited', count: 302 });
  }
}
// xp thresholds (players/inc_stats.js)
{
  const src = read('players/inc_stats.js');
  for (const m of src.matchAll(/this\.stats\.xp >= (\d+) && this\.getQuestStatus\('([a-z0-9_]+)'\) == 'none'\) \{\s*this\.quests_offer/g)) {
    addTrigger(m[2], { type: 'xp', xp: Number(m[1]) });
  }
  if (/join_club/.test(src)) addTrigger('join_club', { type: 'npc', npc: 'bag_butler', xp: 30128 });
}
// skill map + intro skill quests
{
  const src = read('inc_data_skills.js');
  const fnSrc = src.slice(src.indexOf('function skills_get_quest_map'));
  const map = vm.runInNewContext(`(${fnSrc.slice(0, fnSrc.indexOf('\n}') + 2)})()`, {});
  for (const [skill, quest] of Object.entries(map)) addTrigger(quest, { type: 'skill', skill });
  const skills = read('players/inc_skills.js');
  for (const m of skills.matchAll(/id == '([a-z0-9_]+)'\)\{\s*this\.quests_offer\('([a-z0-9_]+)', true\)/g)) {
    addTrigger(m[2], { type: 'skill', skill: m[1], force: true });
  }
}
// NPC quest givers
const NPC_GIVERS = {};
for (const file of readdirSync(join(GS, 'items'))) {
  if (!file.endsWith('.js')) continue;
  const src = stripLineComments(readFileSync(join(GS, 'items', file), 'utf8'));
  const npc = file.replace(/\.js$/, '');
  const lists = [
    ...src.matchAll(/setAvailableQuests\(\[([^\]]*)\]/g),
    ...src.matchAll(/var available_quests = \[([^\]]*)\]/g),
  ];
  for (const m of lists) {
    for (const q of m[1].matchAll(/'([a-z0-9_]+)'/g)) {
      addTrigger(q[1], { type: 'npc', npc });
      (NPC_GIVERS[npc] ||= new Set()).add(q[1]);
    }
  }
}
// Achievement completion offers
for (const file of readdirSync(join(GS, 'achievements'))) {
  if (!file.endsWith('.js')) continue;
  const src = stripLineComments(readFileSync(join(GS, 'achievements', file), 'utf8'));
  for (const m of src.matchAll(/quests_offer\('([a-z0-9_]+)'/g)) {
    addTrigger(m[1], { type: 'achievement', achievement: file.replace(/\.js$/, '') });
  }
}
// Named special hooks found by reading the call sites (tools/quest-gates/table.mjs, each with its line).
for (const [q, { triggers: list }] of Object.entries(SPECIAL_TRIGGERS)) for (const t of list) addTrigger(q, t);

// Requirements the remake implements as the quest text describes, where the
// source only checked a looser counter. Each row says why.
const REQUIREMENT_OVERRIDES = {
  // Cold Comfort (6d318f972c): the counter counts seconds (focusing_orb.js 831, 980), as the quest's own
  // words say ("for a full minute"); the source line read "Replenish 60 energy".
  meditativearts_maintain_energy_in_wintry_place: [{ id: 'r219', type: 'counter', name: 'wintry_place_meditation', num: 60, classId: 'focusing_orb', desc: 'Meditate for 60 seconds in Wintry Place without leaving' }],
  // meditativearts_meditation_station keeps the source's r470, meditation_time 60, counted anywhere
  // (focusing_orb.js 845; #856, Austin 2026-12-02: the same-street, 11-day rule is retired).
  // soilappreciation_1 keeps the source's one "Do it all!" flag: its practice street is rebuilt
  // (G682, js/practice-streets.js), so the flag is set at the exit as in skillquest_sa.js.
  // Ticket 88: the source counter is VERB:very_stinky_cheese:poke, but notifyVerb counts the item's class
  // (items/item.js 726: 'VERB:'+class_tsid+':'+verb), cheese_very_stinky, so the source line never moved.
  // The class the requirement itself names is the one counted. r390 is the source's own.
  find_shiny_intrinsic_object: [
    { id: 'r375', type: 'counter', name: 'VERB:cheese_very_stinky:poke', num: 3, classId: 'cheese_very_stinky', desc: 'Poke 3 Very Stinky Cheese' },
    { id: 'r390', type: 'item', name: 'r390', num: 3, classId: 'small_worthless', desc: 'Retrieved 3 Small shiny object with no intrinsic value', remove: true },
  ],
  // #1351 (idea I498): Tiny Speck wrote the 7 camera quests' text and rewards without requirements;
  // Groddle supplies the snap-subject flag requirements (js/snap-subjects.js, features/snaps-feature.js).
  say_cheese: [
    { id: 'r_snap_self', type: 'flag', name: 'snap_self', num: 1, desc: 'Take a snapshot of yourself' },
  ],
  questswhere_the_heart_isjs: [
    { id: 'r_snap_home_interior', type: 'flag', name: 'snap_home_interior', num: 1, desc: 'Take a snapshot of your home interior' },
  ],
  snappy_explorer: [
    { id: 'r_snap_aranna', type: 'flag', name: 'snap_hub_aranna', num: 1, desc: 'Take a snapshot in Aranna' },
    { id: 'r_snap_cauda', type: 'flag', name: 'snap_hub_cauda', num: 1, desc: 'Take a snapshot in Cauda' },
    { id: 'r_snap_uralia', type: 'flag', name: 'snap_hub_uralia', num: 1, desc: 'Take a snapshot in Uralia' },
  ],
  animal_qrazy: [
    { id: 'r_snap_animal_qrazy', type: 'flag', name: 'snap_animal_qrazy', num: 1, desc: 'Snap 2 Chickens, 3 Piggies, and 2 Butterflies in one photo' },
  ],
  omg_bacon: [
    { id: 'r_snap_omg_bacon', type: 'flag', name: 'snap_omg_bacon', num: 1, classId: 'npc_piggy', desc: 'Snap a Piggy, a Hog-Tied Piggy, and a Piglet in one photo. You can carry the Hog-Tied Piggy if you are in the photo too' },
  ],
  wierd_n_wild: [
    { id: 'r_snap_fox', type: 'flag', name: 'snap_subject_npc_fox', num: 1, classId: 'npc_fox', desc: 'Take a snapshot of a Fox' },
    { id: 'r_snap_sloth', type: 'flag', name: 'snap_subject_npc_sloth', num: 1, classId: 'npc_sloth', desc: 'Take a snapshot of a Sloth' },
    { id: 'r_snap_yoga_frog', type: 'flag', name: 'snap_subject_npc_yoga_frog', num: 1, classId: 'npc_yoga_frog', desc: 'Take a snapshot of an AFLC Frog' },
  ],
  dead_head: [
    { id: 'r_snap_dead_naraka', type: 'flag', name: 'snap_dead_naraka', num: 1, desc: 'Take a snapshot of yourself dead in Naraka' },
  ],
};

// Requirement lines whose GSJS `desc` is a raw key, not words: the quest log showed "black_pepper_made"
// and "Gift_5_neighbors". Each row is [source desc, words]; the build fails when the source changes.
// The words follow the other make and counter lines ("Make a Fertilidust Lite") and the quest's own desc.
const REQUIREMENT_TEXT = {
  umbra_black_white: {
    r478: ['black_pepper_made', 'Make a mound of Black Pepper'],
    r479: ['white_gas_made', 'Make a vial of White Gas'],
    r480: ['licorice_made', 'Make a piece of Licorice'],
  },
  neighbor_gifts: {
    r371: ['Gift_5_neighbors', 'Leave gifts with the butlers of 5 neighbors'],
  },
  // Focus Pocus: the flag needs 24 gained in one focus (focusing_orb.js 822-836), as the quest's desc
  // says ("in one try"); the source step left that out and reads as if focuses add up.
  focusedmeditation_get_mood_or_energy: {
    r160: ['Focus your meditation to gain 24 mood or energy', 'Focus your meditation to gain 24 mood or energy in a single focus'],
  },
  // #671: the quest editor's own placeholders ("Toggle flag <name>", "Increment counter <name> to <n>"),
  // which Tiny Speck never replaced. The grind line takes Another Simple Sample's wording
  // (sparkly_of_interest_4.js 32); the rest take the quest's desc, or what sets the flag: A Summer's Day
  // and the Winter Walk set `leave` as the memory ends (blue_and_white_part1.js 53-60, winter_walk.js 65-73).
  sparkly_of_interest_2: {
    r496: ['Toggle flag grind_100_chunks_of_sparkly_in_neva_neva', 'Grind 100 chunks of sparkly while in Neva Neva'],
  },
  butler_zombies: {
    r434: ['Increment counter butlers_zombied to 31', 'Say "zombie" to 31 butlers in one game day'],
  },
  blue_and_white_part1: { r363: ['Toggle flag leave', 'Stay until the summer\'s day ends'] },
  blue_and_white_part2: { r364: ['Toggle flag leave', 'Stay until the summer\'s day ends'] },
  winter_walk: { r512: ['Toggle flag leave', 'Stay until the winter walk ends'] },
  winter_walk_part2: { r513: ['Toggle flag leave', 'Stay until the winter walk ends'] },
  // an_autumn_day.js 66-76: the flag is set as the day's memory ends.
  an_autumn_day: { r536: ['toggle flag leave', 'Stay until the autumn day ends'] },
  an_autumn_day_part2: { r537: ['toggle flag leave', 'Stay until the autumn day ends'] },
};

// #671: a quest `desc` left as a placeholder ("Blah blah, part 1", "part 2", nothing) on the hidden
// seasonal memories, which the encyclopedia shows. [exact source desc, words from the quest's offer]
// (blue_and_white_part1.js 3, winter_walk.js 3, an_autumn_day.js 3); the build fails when the source changes.
const QUEST_DESC = {
  blue_and_white_part1: ['Blah blah, part 1', 'Visit a memory of a summer\'s day shared by all the Giants.'],
  blue_and_white_part2: ['Blah blah, part 2', 'Visit the summer\'s day memory again.'],
  winter_walk: ['', 'Walk through a cold, snow-covered memory and see what is special about its icicles.'],
  winter_walk_part2: ['part 2', 'Take the winter walk again.'],
  an_autumn_day: ['', 'Try something new on an autumn day, where your choices shape what happens.'],
  an_autumn_day_part2: ['', 'Reminisce An Autumn Day again.'],
};

// #1351: Weird n' Wild has an empty completion string in GSJS; provide a short Magic Rock wrap-up.
const QUEST_COMPLETION = {
  wierd_n_wild: ['', 'Now that is a wild gallery! <split butt_txt="Worth the trip!" />You have an eye for the stranger side of Ur, kid. Take this for your trouble!'],
};

// #671 (R53): flags the remake counts to the number their own words give, so the row reads (n/100).
// GSJS never set these flags: nothing in it mines or grinds toward them (the Callopee chain was not
// shipped), so the counting is the remake's (quest-offers.js COUNTER_ROUTES, mining in game.js,
// grinding in makingUnitQuestEvents). As 0/1 flags with a hidden sum the row stood still for the
// first 99 chunks (#671). { id: [source flag name, count] }; the build fails when the source changes.
const REQUIREMENT_COUNTS = {
  sparkly_of_interest_2: { r495: ['mine_100_sparkly_while_in_neva_neva', 100], r496: ['grind_100_chunks_of_sparkly_in_neva_neva', 100] },
  sparkly_of_interest_4: { r482: ['mine_100_sparkly_in_ajaya_bliss', 100], r499: ['grind_100_chunks_of_sparkly_in_ajaya_bliss', 100] },
};

// Quest text that sends the player somewhere the archive puts nothing. Each row is a list of exact
// [from, to] swaps on desc, offer and completion, applied to the GSJS text; the build fails when a
// `from` is no longer in the source. Deviation from GSJS, recorded here and in the commit.
//
// Meet the Merchants (vendor_ping_pong_part1-4): the chain's street names date from 2010 (in 2012 it
// was granted only by the admin /testquest, main.js 2358-2371). The archived location objects stand
// its vendors elsewhere (street-ecology.json `vendors`, js/vendor-npcs.js), and the remake follows the
// archive: Northwest Passage's own vendor is the Kitchen Tools street spirit (inc_data_mapextras_prod.js
// 1563), "Ti Street" is on no map, and the Thicket has no vendor. Each part now names the nearest
// archived stand of its vendor from Groddle Forest (Austin 2026-10-31). Part 4's Uncle Friendly stands
// in his Emporium, whose door is on Guillermo Gamera Way, as its text says.
//
// Teleportation Tokens (#798, Austin's report G667): a paid web currency the remake does not have
// (js/teleportation.js has no token path), so text that promises more teleports with tokens drops
// that clause, as the rows above reword Glitch text about places the remake lacks.
const TEXT_OVERRIDES = {
  // Meditation Station departs from Glitch's own text on purpose (Austin 2026-12-02, card meditext): its
  // card and offer asked for one street on 11 game days, but the quest's one requirement (r470,
  // meditation_time 60) counts 60 seconds of meditating anywhere, and the old words misled a player (#856).
  meditativearts_meditation_station: [
    ['Visit the same street at least once every 6 game days and meditate for 60 seconds. Do so on 11 game days.', 'Meditate for 60 seconds, anywhere you like.'],
    ['but pick one and meditate there for the next 11 game days and then we’ll talk <b>real</b> enlightenment.', 'and any of them will do. Meditate for 60 seconds, wherever you like, and then we’ll talk <b>real</b> enlightenment.'],
  ],
  teleportation_rescue_pig: [
    ['whenever the mood takes you - well, a few times a day for free, and more with tokens - just open the map', 'whenever the mood takes you, just open the map'],
  ],
  vendor_ping_pong_part1: [
    ['Visit the <b>Gardening Vendor</b> in <b>Northwest Passage</b>.', 'Visit the <b>Gardening Vendor</b> in <b>Middle Arbor</b>, here in Groddle Forest.'],
    ['head over to the <b>Gardening Vendor</b> in <b>Northwest Passage</b>.', 'head over to the <b>Gardening Vendor</b> in <b>Middle Arbor</b>, here in Groddle Forest.'],
  ],
  vendor_ping_pong_part2: [
    ['to the <b>Tool Vendor</b> on <b>Ti Street</b> in Groddle.', 'to the <b>Tool Vendor</b> in <b>Cebarkul</b>, in Uralia.'],
    ['I have a friend who sells tools over in <b>Groddle</b>, on <b>Ti Street</b>.', 'I have a friend who sells tools over in <b>Uralia</b>, in <b>Cebarkul</b>.'],
  ],
  vendor_ping_pong_part3: [
    ['to the <b>Cooking Vendor</b> who works in the <b>Thicket</b> in Groddle Forest.', 'to the <b>Cooking Vendor</b> who works in <b>Level 2 East</b>, in the Ilmenskie Caverns.'],
    ['He lives in the <b>Thicket</b> here in Groddle Forest.', 'He works down in <b>Level 2 East</b>, in the Ilmenskie Caverns.'],
    ['The <b>Cooking Vendor</b> in the <b>Thicket</b> will pay you back.', 'The <b>Cooking Vendor</b> in <b>Level 2 East</b> will pay you back.'],
  ],
  // #1351: GSJS links Uralia to Cauda's hub 120 in both desc and offer (Uralia is hub 51).
  snappy_explorer: [
    ['<a href="event:location|120">Uralia</a>', '<a href="event:location|51">Uralia</a>'],
    ['<a href="event:location|120">Uralia</a>', '<a href="event:location|51">Uralia</a>'],
  ],
  // Aranna Scramble (rannacramble): GSJS only wired three requirements (11 butterflies milked,
  // 7 piggies nibbled, 17 trees watered) with no timer, while its text still asks for 23 chickens,
  // Super Harvests, 3 seasoned eggs, tree petting, and a 1 game day limit.
  rannacramble: [
    [
      'Nibble from 7 piggies, milk 11 Butterflies, pet and water 17 trees, squeeze 23 chickens, get at least 1 Super Harvest from them, and incubate 3 seasoned eggs in a game day.',
      'Nibble meat from 7 piggies, milk 11 Butterflies, and water 17 trees.',
    ],
    [
      'Are you game? Good. You have 1 game day to complete this task.',
      'Are you game? Good.',
    ],
  ],
};


/* ------------------------------------------------------------------ */
/* Solo classification                                                  */
/* ------------------------------------------------------------------ */
// Quests the remake already runs through a dedicated module in game.js.
const CUSTOM = new Set([
  // newxp-feature.js (Gentle Island tutorial) drives these; the Magic Rock never offers them.
  // ezcooking_1 is not here: its practice street is a quest room (G682, js/quest-rooms/ez-cookin.js),
  // offered when EZ Cooking I is learnt outside the tutorial (inc_skills.js 1491-1504).
  'animalkinship_1', 'lightgreenthumb_1', 'buy_two_bags', 'leave_gentle_island',
  'blue_and_white_part1', 'blue_and_white_part2', // summers-day.js
  'winter_walk', 'winter_walk_part2', // winter-walk.js
  'greedy_street_spirit', 'greedy_street_spirit_reminisce', // greedy-street-spirit.js
  'de_embiggenify', 'de_embiggenify_part2', // de-embiggenify.js
  'card_carrying_qualification', // legalize-it.js
  'phantom_glitch', 'remember_ghosts_1', // ghost-quest.js
  'teleportation_rescue_pig', // ilmenskie-quest.js
  'rook_egg_smash', // rook-woods.js
  'rook_hall_start', 'rook_hall', // rook-museum.js
  'letter_block_2', // four-letter-quest.js
  'hogtie_piggy', // hog-haul.js (solo rival stand-in)
]);
// Tutorial quests that the original hands out finished (magic_rock.js
// quests_give_finished) or runs in newxp instances. Prereqs on them are
// satisfied by the skill they introduce, and by the tool they hand out where
// there is one: learnt outside newxp the original offers the tutorial quest
// itself (inc_skills.js 1491-1504, quests_offer(..., true)), whose practice
// street gives the tool (skillquest_lgt_v2.js items_added watering_can), and
// only its completion offers the next quest (lightgreenthumb_1.js
// onComplete_custom; quests_offer checks prereq_quests, inc_quests.js
// 586-593). The remake has no route to the Animal Kinship and Light Green Thumb
// practice quests after newxp, so the next quest waits until the player holds
// the tool its offer names ("Now that you have a Watering Can",
// lightgreenthumb_water_trees.js 3). EZ Cookin' and Soil Appreciation have their
// rooms (G682); their proxies stay for players who learnt the skill before.
const PREREQ_PROXY = {
  animalkinship_1: { skill: 'animalkinship_1' },
  ezcooking_1: { skill: 'ezcooking_1', item: 'knife_and_board' },
  lightgreenthumb_1: { skill: 'light_green_thumb_1', item: 'watering_can' },
  soilappreciation_1: { skill: 'soil_appreciation_1', item: 'shovel' },
};
const EXCLUDE = {
  // The 2011 Magic Rock tutorial chain: nothing in the final source starts learn_first_skill, and only it
  // starts tutorial_reinforcement (Gentle Island's own quests are CUSTOM above).
  learn_first_skill: 'removed_feature', tutorial_reinforcement: 'removed_feature',
  // A firefly offers it (npc_firefly.js); its room, the Fireflex 3000 Lab (LM113UBSS8P18ET, hub 61), is not built.
  firefly_whistle: 'instance_unbuilt',
  // test / placeholder / seasonal
  cal_test_1: 'removed_or_test', jason_test_quest: 'removed_or_test', chris_test: 'removed_or_test',
  missing: 'removed_or_test', glitchmas2010: 'removed_or_test', get_first_tool: 'removed_or_test',
  potionmaking_make_and_use_essence_of_hole_potion: 'removed_or_test',
  // no requirements in the dump, so nothing can ever complete them
  animal_friend: 'incomplete_in_source', daily_mechanics: 'incomplete_in_source', homelier_sweet_home: 'incomplete_in_source',
  slice_of_pie: 'incomplete_in_source',
  // counter never incremented anywhere in GSJS
  gardening_plant_5_seed_types: 'broken_in_source',
  // gates that cannot be met
  pied_pepper: 'unreachable_in_source', zero_mood: 'unreachable_in_source', you_croaked: 'unreachable_in_source',
  // Manor Mystery was never finished (lane juju): nothing calls quests_offer('manor_mystery') or names it
  // in setAvailableQuests, and the Manor's events only set pc.mmquest_flag1/2 (LA9H1V6OGRU2FSB.xml
  // check_req, set_flag); nothing archived sets mmquest_flag3, so the Basement's `complete` event
  // (LA9EBPF8M2031HB.xml) never runs, and even then it sets the plain property pc.quest_manor_mystery_done
  // rather than quests_set_flag (inc_quests.js:149), the only way the r468 flag requirement fills
  // (quest.js set_flag 615-627). The end NPC, npc_juju_black, has no talk_to (debug and give_cubimal only),
  // and no archived street holds one. Its upper floors (LDOBRJIEU2V2Q2G, LDOBRKREU2V2F9B, LHF9DOUO7K03OUA)
  // were never archived. The inferred Hauki Seeks offer below stays for a phase 2 build.
  manor_mystery: 'unreachable_in_source',
  // Chasing Hubba Dubba Hugs: no file offers it and nothing sets hugs_tremit / hugs_patomi / hugs_krios
  // (quests/orld_ugs_esara.js 18-50; its apply_test only switches the requirements off away from
  // those streets). A save that holds it lets it go (js/retired-quests.js).
  orld_ugs_esara: 'unreachable_in_source',
  // needs real other players (no local-companion stand-in exists)
  kindly_randomness: 'needs_other_players', grub_giver: 'needs_other_players', neighbor_gifts: 'needs_other_players',
  // help_mine (I Me Mine) left this list with G207: the local companions work rocks you can help
  // (features/help-mine-feature.js).
  butler_zombies: 'needs_other_players', good_neighbor: 'needs_other_players',
  water_neighbor_garden: 'needs_other_players', herbalism_plant_seeds_in_someones_garden: 'needs_other_players',
  transcendentalradiation_radiate_to_five_people: 'needs_other_players', teleportation_teleport_with_followers: 'needs_other_players',
  teleportation_make_and_hand_out_tp_scripts: 'needs_other_players', distilling_make_and_distribute_hooch: 'needs_other_players',
  // G451, Austin 2026-11-07: emptying a bog takes other players (peat_1.js 142-160); online only, js/quests-mp.js.
  bogspecialization_harvest_full_peat_bog_in_time_period: 'needs_other_players',
  croppery_harvest_and_sell_at_auction: 'needs_other_players', soilappreciation_help_digging: 'needs_other_players',
  play_musicblocks: 'needs_other_players', watering_time: 'needs_other_players',
  // bespoke instanced locations the remake has not built
  an_autumn_day: 'instance_unbuilt', an_autumn_day_part2: 'instance_unbuilt', btc_room_3: 'instance_unbuilt',
  btc_room_3_reminisce: 'instance_unbuilt', eyeballery_identify_object: 'instance_unbuilt', fuelmaking_refuel_robot: 'instance_unbuilt',
  help_juju_bandits: 'instance_unbuilt', help_juju_bandits_2: 'instance_unbuilt', high_jump: 'instance_unbuilt',
  join_club: 'instance_unbuilt', join_club_reminisce: 'instance_unbuilt', last_pilgrimage_of_esquibeth: 'instance_unbuilt',
  last_pilgrimage_of_esquibeth_reminisce: 'instance_unbuilt', le_miserable: 'instance_unbuilt', le_miserable_part_2: 'instance_unbuilt',
  le_miserable_reminisce: 'instance_unbuilt', letter_block_1: 'instance_unbuilt', letter_block_3: 'instance_unbuilt',
  mental_block: 'instance_unbuilt', mental_block_2: 'instance_unbuilt', mental_block_rem: 'instance_unbuilt',
  picto_pattern: 'instance_unbuilt', puzzle_level_color_blockage: 'instance_unbuilt', puzzle_level_color_blockage_rem: 'instance_unbuilt',
  puzzle_level_light_perspective: 'instance_unbuilt', puzzle_level_light_perspective_rem: 'instance_unbuilt',
  radiant_glare: 'instance_unbuilt', radiant_glare_rem: 'instance_unbuilt', rube_spy: 'instance_unbuilt',
  stale_but_necessary: 'instance_unbuilt', where_the_blue_grew: 'instance_unbuilt', numismatic_hustle: 'instance_unbuilt',
  // features or givers the remake does not have
};

/* ------------------------------------------------------------------ */
/* Per-quest extraction                                                 */
/* ------------------------------------------------------------------ */
function normalizeRewards(rewards) {
  if (!rewards || typeof rewards !== 'object') return {};
  const out = {};
  if (rewards.xp != null) out.xp = Number(rewards.xp) || 0;
  if (rewards.currants != null) out.currants = Number(rewards.currants) || 0;
  if (rewards.energy != null) out.energy = Number(rewards.energy) || 0;
  if (rewards.mood != null) out.mood = Number(rewards.mood) || 0;
  if (rewards.favor) out.favor = rewards.favor;
  if (rewards.recipes) out.recipes = rewards.recipes;
  if (rewards.items) out.items = rewards.items;
  return out;
}

function normalizeRequirement(id, r) {
  const row = {
    id,
    type: r.type || 'counter',
    name: r.name || r.label || id,
    num: Number(r.num ?? r.value ?? 1) || 1,
    classId: r.class_id || r.classId || undefined,
    group: r.group || undefined,
    desc: r.desc || r.label || r.name || id,
  };
  if (r.remove) row.remove = true;
  if (typeof r.apply_test === 'function') row.conditional = true;
  if (row.type === 'make') {
    row.recipeId = String(r.recipe_id);
    const gs = GSJS_RECIPES[row.recipeId];
    const remake = REMAKE_RECIPE_BY_ID.get(row.recipeId);
    if (gs) {
      row.recipeName = gs.name;
      row.tool = gs.tool || undefined;
      row.outputClass = gs.outputs?.[0]?.[0] || undefined;
    }
    if (remake) row.recipeKey = remake.key;
  }
  return row;
}

function fnSource(ctx, name) {
  return typeof ctx[name] === 'function' ? String(ctx[name]) : '';
}

/**
 * #83: does accepting move you? onStarted sends you into an instance
 * (quest_scripting.js questInstanceLocation, inc_instances.js
 * instances_create_delayed) or teleports you (teleportToLocationDelayed).
 */
function questMovesOnStart(started) {
  return /\b(questInstanceLocation|teleportToLocationDelayed)\(|callback:\s*'instances_create_delayed'/.test(stripLineComments(String(started || '')));
}

/**
 * #83 follow-up: an NPC's offer has no "start" step. Accepting it runs the
 * quest's onAccepted (quest.js onAccept 59-76, from the conversation's accept
 * choice), and some of those move you the same ways: Gwendolyn's Task and its
 * parts send instances_create_delayed (tower_quest.js 38-42), Help the Juju
 * Bandits and It's Educational II call questInstanceLocation.
 */
const questMovesOnAccept = questMovesOnStart;

function extractQuest(classTsid, ctx, buffs) {
  const isJob = !!ctx.is_job || ctx.performance_rewards !== undefined;
  const reqs = Object.entries(ctx.requirements || {}).map(([id, r]) => normalizeRequirement(id, r));
  for (const [id, [from, to]] of Object.entries(REQUIREMENT_TEXT[classTsid] || {})) {
    const req = reqs.find((row) => row.id === id);
    if (!req || req.desc !== from) throw new Error(`REQUIREMENT_TEXT ${classTsid} ${id}: "${from}" is not its desc any more`);
    req.desc = to;
  }
  for (const [id, [name, num]] of Object.entries(REQUIREMENT_COUNTS[classTsid] || {})) {
    const req = reqs.find((row) => row.id === id);
    if (!req || req.type !== 'flag' || req.name !== name) throw new Error(`REQUIREMENT_COUNTS ${classTsid} ${id}: no flag "${name}" any more`);
    req.type = 'counter';
    req.num = num;
  }
  const started = fnSource(ctx, 'onStarted');
  const timerBuff = started.match(/buffs_apply\('([a-z0-9_]+)'\)/)?.[1];
  const timer = timerBuff && buffs[timerBuff]?.isTimer
    ? { buff: timerBuff, durationSec: Number(buffs[timerBuff].duration) || 0 }
    : undefined;
  const provided = fnSource(ctx, 'doProvided');
  const giveItems = [...provided.matchAll(/createItemFromFamiliar\('([a-z0-9_]+)',\s*(\d+)\)/g)]
    .map((m) => ({ classTsid: m[1], count: Number(m[2]) }));
  const completeSrc = stripLineComments(fnSource(ctx, 'onComplete_custom') + '\n' + fnSource(ctx, 'onComplete'));
  const chainOffers = [
    ...completeSrc.matchAll(/quests_offer\('([a-z0-9_]+)'/g),
    ...completeSrc.matchAll(/apiSetTimerX\('quests_offer',\s*[^,]+,\s*'([a-z0-9_]+)'\)/g),
  ].map((m) => m[1]);
  const prerequisites = (ctx.prerequisites || []).map((p) => ({
    condition: p.condition,
    value: typeof p.value === 'function' ? 'custom' : p.value,
    not: Number(p.not) ? 1 : 0,
  }));
  const locations = Object.keys(ctx.locations || {});
  return {
    classTsid,
    title: String(ctx.title || classTsid),
    desc: String(ctx.desc || ''),
    offer: String(ctx.offer || ''),
    completion: String(ctx.completion || ''),
    requirements: reqs,
    rewards: normalizeRewards(ctx.rewards),
    prereqQuests: Array.isArray(ctx.prereq_quests) ? ctx.prereq_quests : [],
    isJob,
    autoComplete: !!ctx.auto_complete,
    isRepeatable: !!ctx.is_repeatable,
    isEmergency: !!ctx.is_emergency,
    isMultiplayer: !!ctx.is_multiplayer,
    hideQuestlog: !!ctx.hide_questlog,
    familiarTurnin: !!ctx.familiar_turnin,
    silentComplete: !!ctx.silent_complete,
    showAlert: !!ctx.show_alert,
    acceptLabel: ctx.button_accept && ctx.button_accept !== "Ok, I'll do it!" ? String(ctx.button_accept) : undefined,
    declineLabel: ctx.button_decline && ctx.button_decline !== 'Not right now' ? String(ctx.button_decline) : undefined,
    prerequisites,
    endNpcs: Array.isArray(ctx.end_npcs) ? ctx.end_npcs : [],
    locations,
    instanced: locations.length > 0,
    needsStart: !!started,
    movesOnStart: questMovesOnStart(started) || undefined,
    movesOnAccept: questMovesOnAccept(fnSource(ctx, 'onAccepted')) || undefined,
    hasCanOffer: typeof ctx.canOffer === 'function',
    timer,
    giveItems: giveItems.length ? giveItems : undefined,
    chainOffers: chainOffers.length ? [...new Set(chainOffers)] : undefined,
  };
}

const buffs = JSON.parse(readFileSync(join(CONTENT, 'buffs.json'), 'utf8'));
const catalog = {};
const skips = [];
const files = readdirSync(join(GS, 'quests')).filter((f) => f.endsWith('.js') && f !== 'quest.js' && f !== 'quest_scripting.js');
for (const file of files) {
  const classTsid = file.replace(/\.js$/, '');
  const ctx = {};
  try {
    vm.runInNewContext(readFileSync(join(GS, 'quests', file), 'utf8'), ctx, { timeout: 2000 });
  } catch (e) {
    skips.push({ file, reason: String(e.message || e) });
    continue;
  }
  if (!ctx.title) {
    skips.push({ file, reason: 'no_title' });
    continue;
  }
  catalog[classTsid] = extractQuest(classTsid, ctx, buffs);
  if (REQUIREMENT_OVERRIDES[classTsid]) catalog[classTsid].requirements = REQUIREMENT_OVERRIDES[classTsid].map((r) => ({ ...r }));
  if (QUEST_DESC[classTsid]) {
    const [from, to] = QUEST_DESC[classTsid];
    if (catalog[classTsid].desc !== from) throw new Error(`QUEST_DESC ${classTsid}: "${from}" is not its desc any more`);
    catalog[classTsid].desc = to;
  }
  if (QUEST_COMPLETION[classTsid]) {
    const [from, to] = QUEST_COMPLETION[classTsid];
    if (catalog[classTsid].completion !== from) throw new Error(`QUEST_COMPLETION ${classTsid}: "${from}" is not its completion any more`);
    catalog[classTsid].completion = to;
  }
  for (const [from, to] of TEXT_OVERRIDES[classTsid] || []) {
    const def = catalog[classTsid];
    const key = ['desc', 'offer', 'completion'].find((k) => String(def[k] || '').includes(from));
    if (!key) throw new Error(`TEXT_OVERRIDES ${classTsid}: "${from}" is not in its text any more`);
    def[key] = def[key].split(from).join(to);
  }
}

// chain triggers from completion code
for (const def of Object.values(catalog)) {
  for (const next of def.chainOffers || []) addTrigger(next, { type: 'quest', quest: def.classTsid });
}

for (const def of Object.values(catalog)) {
  const id = def.classTsid;
  let list = triggers.get(id) ? [...triggers.get(id)] : [];
  // R18: the giver is lost and the file has no conditions; the stand-in is the remake's own
  // (tools/quest-gates/table.mjs says what GSJS holds and the register row).
  if (!list.length && STAND_INS[id]) {
    const { gate, why } = STAND_INS[id];
    list = [{ type: 'inferred', inferred: true, ...gate, why }];
  }
  if (!list.length && def.prerequisites.length && !def.isJob) {
    list = [{ type: 'prerequisites', inferred: true }];
  }
  // A follow-up whose giver is lost: offer it once its prereq quest is done.
  if (!list.length && def.prereqQuests.length && !def.isJob) {
    list = def.prereqQuests.map((quest) => ({ type: 'quest', quest, inferred: true }));
  }
  def.offerTriggers = list;
  // Austin 2026-11-30: a quest offered by a gate of ours waits for what its steps need (table.mjs OFFER_NEEDS).
  if (OFFER_NEEDS[id]?.needs.length) def.offerNeeds = OFFER_NEEDS[id].needs.map((n) => [...n.any]);
  if (PREREQ_PROXY[id]) def.prereqProxy = PREREQ_PROXY[id];
  // Rebuilt instance rooms (public/js/quest-rooms/catalog.js): solo once built,
  // with offer sources the remake cannot reproduce swapped for familiar ones.
  const room = QUEST_ROOMS[id];
  const builtRoom = room && isBuiltRoom(room);
  if (builtRoom) {
    def.instanceRoom = room;
    const o = OFFER_OVERRIDES[id];
    if (o?.offerTriggers) def.offerTriggers = list = o.offerTriggers.map((t) => ({ ...t, override: true }));
    if (o?.prereqQuests) def.prereqQuests = [...o.prereqQuests];
    // Overrides replace custom_code gates; replacePrerequisites drops every
    // source gate (quests_offer never checks prerequisites for trigger offers).
    if (o?.prerequisites) {
      const kept = o.replacePrerequisites ? [] : def.prerequisites.filter((p) => p.condition !== 'custom_code');
      def.prerequisites = [...kept, ...o.prerequisites];
    }
    if (o?.why) def.offerNote = o.why;
    for (const req of def.requirements) if (req.type === 'flag' || req.type === 'counter') req.route = 'quest-instances';
  }

  let reason = null;
  if (def.isJob) reason = 'job';
  else if (CUSTOM.has(id)) reason = null;
  else if (builtRoom) reason = null;
  else if (EXCLUDE[id]) reason = EXCLUDE[id];
  else if (def.isMultiplayer) reason = 'multiplayer';
  else if (!list.length) reason = 'no_offer_source';
  def.solo = reason === null;
  def.soloReason = reason || undefined;
  if (CUSTOM.has(id)) def.custom = true;
}

// G955 (#472): GSJS htmlText entities as characters (tools/data-text.mjs).
const questsPath = join(CONTENT, 'quests.json');
const questsText = JSON.stringify(decodeDataText(catalog), null, 1) + '\n';
const metaPath = join(CONTENT, 'meta.json');
const metaBefore = readFileSync(metaPath, 'utf8');
const meta = JSON.parse(metaBefore);
meta.counts.quests = { input: files.length, output: Object.keys(catalog).length, skips: skips.length };
meta.skips.quests = skips;
meta.questsBuiltBy = 'spike/build-quests.mjs';
const metaText = JSON.stringify(meta, null, 2) + '\n';
if (CHECK) {
  const stale = [[questsPath, questsText], [metaPath, metaText]]
    .filter(([path, text]) => (path === metaPath ? metaBefore : readFileSync(path, 'utf8')) !== text)
    .map(([path]) => path.slice(ROOT.length + 1));
  if (stale.length) {
    console.error(`build-quests --check: stale ${stale.join(', ')}; run node build-quests.mjs`);
    process.exit(1);
  }
  console.log('build-quests --check: quests.json and meta.json are current');
  process.exit(0);
}
writeFileSync(questsPath, questsText);
writeFileSync(metaPath, metaText);

const tally = {};
for (const d of Object.values(catalog)) {
  const k = d.solo ? (d.custom ? 'solo:custom' : 'solo') : `excluded:${d.soloReason}`;
  tally[k] = (tally[k] || 0) + 1;
}
console.log(`quests.json: ${Object.keys(catalog).length} quests (${skips.length} skipped)`);
console.log(tally);
