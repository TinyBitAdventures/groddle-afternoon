/**
 * Shared street objects in multiplayer (phase 4): the rules the client needs
 * to talk to groddle-afternoon-server/objects.go about rocks, resource nodes and trees.
 * Pure: no DOM, no Pixi, no engine (tests/street-objects.test.js).
 *
 * The server owns what is contested between players: how many chunks a rock
 * has left (and how many a swing takes), how many uses a Peat Bog, Dirt Pile,
 * Barnacle, Ice Nubbin, Jellisac or Paper Tree has, how much fruit a tree
 * holds and whether it has been petted and watered, and when each comes back.
 * Each player's own limits (harvests per game day, digs per day), tools,
 * energy, skills and rewards stay on the client, as in solo.
 *
 * Ids are the client's own: rock:<i> (game.js spawnMineRocks index), tree:<i>
 * (game.js spawnTrees index) and node:<class>:<n> (resource-nodes-feature
 * resourceSpawnPlan key). tools/build-realtime-objects.mjs lays every street
 * out the same way for the server.
 *
 * Wire (groddle-afternoon-server/objects.go header):
 *   send  obj_act { req, id, verb, perks?, skill? }
 *   recv  obj_ok  { req, id, verb, before, obj, chunks?, roll? }
 *         obj_no  { req, id, verb, code, message, obj? }
 *         objs    { street, snap?, none?, objs: [state] }
 * A state is { id, chunks, mega, in } (rock), { id, units, in, petted?,
 * watered?, reset?, diggers?, sprung? } (node; sprung: a Dust Trap down that long, ms), { id, fruit, cap, health, maturity, petted,
 * watered, poison?, dead?, by? } (tree), { id, maturity, count, pets?, waters?, petted?,
 * watered?, poison?, dead?, by? } (a Wood Tree) or { id, mood, hunger, petted, daily,
 * croak, in } (pig: a street Piggy, objects_pigs.go); `in`, `reset` and
 * `poison` are ms from when it was sent.
 *
 * G334: a street tree's Tree Poison and death are the server's (poison: ms
 * to its death, by: who poured it; dead: it died for everyone), and so are
 * a street Piggy's mood, hunger and twice-daily clock. G329: a Dirt Pile
 * keeps a dig crew (diggers) as a rock keeps miners.
 */

import { MEGA_ROCK_LINE, ROCK_CATALOG, findWorkingPick, miningProfile, miningToolWear } from './mining.js?v=537631a3';
import { MINING_EXPERT_UPGRADES } from './imagination-effects.js?v=97efb054';
import { TRANT_META, canHarvestTrant, fruitCapacityAt, resolveArborologyPackage } from './trants.js?v=b9577da7';
import { highestLightGreenThumbRank, quoteTrantCare } from './trant-care.js?v=f55d7f0f';
import { RESOURCE_NODE_ALIASES, RESOURCE_NODE_CATALOG, resolveResourceSkillPackage } from './resource-nodes.js?v=8a3b37cb';
import { highestAnimalKinshipRank } from './animal-kinship.js?v=f3c1b67b';
import { applyAnimalName, applyCreatureState, clockOffset, pathFrom } from './street-creatures.js?v=8161c791';
import { GAME_DAY_MS, GAME_EPOCH_MS } from './game-day.js?v=7985047b';
import { OBJECT_NAME_MAX, sanitizeObjectName } from './object-names.js?v=7bf96d88';

/** The resource-node classes whose stock is shared (the "N uses left, then regrows" nodes). */
/**
 * Pocket Salmon (npc_salmon) are shared too since slice 3 of research/plans/street-animals-shared.md:
 * the one npc_salmon item swam for everyone and a pocketed one was gone for everyone until the
 * spawner put another in the water 10 s later (npc_salmon.js verbs.pocket apiDelete; spawner.js
 * spawn_interval), so the server keeps whether each is there; where it swims is one path from the
 * server's clock (js/salmon-swim.js).
 */
/**
 * Dust Traps too (G946, report #700, Austin's ruling 2026-11-26: as Glitch): items/dust_trap.js was
 * one item on the street, so whoever walked into it first sprang it (doPlayerResponse: this.ready,
 * then this.ready = false) and it stayed down for everyone, setAndBroadcastState('smackDown' /
 * 'down' / 'up', 'idle' at makeReady), for 2 x the time it had stood ready, 3 min to 1 h. The server
 * decides who sprang it and when it is back (objects_dust_trap.go); the drop and the remnant are the
 * player's own roll, as in solo. Walked into, not chosen from a menu: features/street-objects-feature.js
 * sharedTrapTrigger asks for it.
 */
/**
 * Fireflies too (#930): npc_firefly was one item on the street, so everyone there saw it, and the one a
 * player's open jar drew in (firefly_jar.js addFirefly 237-262) was gone for everyone until the spawner
 * put another out 10 s later (spawner.js spawn_interval). The server keeps whether each is there; a
 * jar's catch asks it first (features/street-objects-feature.js sharedFireflyCatch, the verb "catch",
 * which no menu shows: SERVER_NODE_VERBS). Fireflies let out of a jar are the street's too, the
 * server's own list (objects_fireflies.go; sharedFireflyOut).
 */
export const SHARED_NODE_CLASSES = Object.freeze(['mortar_barnacle', 'ice_knob', 'jellisac', 'dirt_pile', 'peat_1', 'paper_tree', 'npc_salmon', 'dust_trap', 'npc_firefly']);

/** Verbs the server takes on a shared node that are no verb of the node's own (no menu, no rules row). */
export const SERVER_NODE_VERBS = Object.freeze({ npc_firefly: Object.freeze(['catch']) });

/** The verbs that change shared state, per kind. Everything else stays local. */
export const SHARED_VERBS = Object.freeze({
  rock: Object.freeze(['mine']),
  tree: Object.freeze(['harvest', 'pet', 'water']),
  pig: Object.freeze(['pet', 'nibble', 'feed']),
});

/** tree-death-feature's pour verbs, and the word the server knows each by (objects.go pour). */
export const POUR_VERBS = Object.freeze({ 'treepoison:poison': 'poison', 'treepoison:antidote': 'antidote' });

/** Plain copy for the moments the source has no line for. */
export const COPY = Object.freeze({
  // The server's refusal when the player stands too far from the object (objects.go handleAct).
  far: 'You need to be closer.',
  connecting: 'The street is still connecting. Try again in a moment.',
  timeout: 'The street did not answer. Try again.',
  busy: 'Hold on, still asking the street.',
  mega: MEGA_ROCK_LINE.text, // include/mining.js:174 onMegaRoxx
});

/**
 * #476 (R3): the shared objects with a verb still waiting on the server's answer (`pending`: the
 * feature's requests, { id, silent }). A silent word (a Piggy ate food only this player saw) waits
 * on nothing the player chose.
 */
export function waitingIds(pending) {
  const out = new Set();
  for (const p of pending || []) {
    if (p && !p.silent && p.id) out.add(String(p.id));
  }
  return out;
}

/**
 * #476 (R3): the verb menu of an object waiting on the server's answer. Its rows the server decides
 * (`isShared(row)`) show greyed with the busy line until the answer lands, so a tree just watered
 * never offers Water again from a mark the answer has not set yet (Glitch built each menu on the
 * server: trant_fruit.js verbs.water conditions read the tree's own waterings). A new list, or null
 * when no row changed.
 */
export function greyWaitingVerbs(verbs, isShared) {
  if (!Array.isArray(verbs) || typeof isShared !== 'function') return null;
  let changed = false;
  const out = verbs.map((v) => {
    if (!v || v.enabled === false || !isShared(v)) return v;
    changed = true;
    // #586: marked as waiting (not refused), so the menu holds Act's presses until the answer.
    return { ...v, enabled: false, reason: COPY.busy, waiting: true };
  });
  return changed ? out : null;
}

/**
 * How far from a rock, tree or resource node the realtime server still takes
 * a verb on it (objects.go objReachX / objReachY: about a screen, measured
 * from the player's feet to the object's spot). The server checks when the
 * verb lands, after the swing; the game checks the same box before the swing
 * starts (features/street-objects-feature.js verbOutOfReach), so a verb that
 * starts also lands (player report 33: Scraping and Digging played, then
 * "You need to be closer."). The source checked once, at the start (main.js
 * doVerb 2939-2960: 300 px, or the verb's proximity_override), and the client
 * walked the avatar over (TSFrontController.as moveCloserForVerbOrAction 438-452).
 */
export const OBJECT_REACH = Object.freeze({ x: 700, y: 500 });

/** PURE: feet (px, py) are within the server's reach of an object whose spot is (x, y). */
export function inObjectReach(px, py, x, y) {
  return Math.abs(px - x) <= OBJECT_REACH.x && Math.abs(py - y) <= OBJECT_REACH.y;
}

/**
 * game.js spawnTrees: a placed tree's starting maturity and health by its
 * index on the street (full-plant art at 10 and 7).
 */
export function freshTreePlan(index) {
  const i = Math.max(0, Math.floor(Number(index) || 0));
  return { maturity: i % 2 === 0 ? 10 : 7, health: 7 + (i % 3) };
}

export function rockId(index) {
  return `rock:${index}`;
}
export function treeId(index) {
  return `tree:${index}`;
}
export function nodeId(key) {
  return `node:${key}`;
}
export function pigId(index) {
  return `pig:${index}`;
}

/**
 * A street Piggy's spawn index (game.js spawnPiggies animalKey
 * `<street>:npc_piggy:<i>`) on this street, or -1 (a released or raised
 * Piggy, the husbandry feature's, is each player's own).
 */
export function streetPigIndex(target, streetTsid) {
  if (target?.classId !== 'npc_piggy' || target.featureId || target.husbandryAnimal) return -1;
  const m = /^(.+):npc_piggy:(\d{1,2})$/.exec(String(target.animalKey || ''));
  return m && m[1] === String(streetTsid || '') ? Number(m[2]) : -1;
}

/** The kind an id names ('rock' | 'tree' | 'node' | 'pig' | 'chicken' | 'butterfly' | 'batterfly'), or ''. */
export function idKind(id) {
  const m = /^(rock|tree|node|pig|chicken|butterfly|batterfly|kitty|crab|dragon):/.exec(String(id || ''));
  return m ? m[1] : '';
}

function resourceClass(classTsid) {
  return RESOURCE_NODE_ALIASES[classTsid]?.classTsid || classTsid;
}

/** Whether a resource-node verb changes shared state. */
export function sharedNodeVerb(classTsid, verbId) {
  const id = resourceClass(classTsid);
  if (!SHARED_NODE_CLASSES.includes(id)) return false;
  return RESOURCE_NODE_CATALOG[id].verbs.some((v) => v.id === verbId && !v.auto);
}

/**
 * Words the server takes from the client about the player's own buffs and
 * cards, only the ones that change what the server decides:
 *   rock mine: luck (max_luck, include/mining.js:295), expert (Mining Expert
 *   for this rock, :310-325), whisperer (Rock Whisperer, :418 respawn);
 *   paper harvest: paper8 (gardening_harvest_paper, paper_tree.js).
 */
export function rockPerks(classTsid, { upgrades = [], buffs = [] } = {}) {
  const owned = new Set(upgrades || []);
  const out = [];
  if ((buffs || []).includes('max_luck')) out.push('luck');
  const expert = MINING_EXPERT_UPGRADES[classTsid];
  if (expert && owned.has(expert)) out.push('expert');
  if (owned.has('mining_high_capacity_rock')) out.push('whisperer');
  return out;
}

export function nodePerks(classTsid, verbId, { upgrades = [], buffs = [] } = {}) {
  if (resourceClass(classTsid) === 'paper_tree' && verbId === 'harvest' && (upgrades || []).includes('gardening_harvest_paper')) return ['paper8'];
  // A Dirt Pile's Loam drop the server rolls: Rubeweed x1.25 (inc_skill_packages.js 538-541).
  if (resourceClass(classTsid) === 'dirt_pile' && verbId === 'dig' && (buffs || []).includes('rubeweed')) return ['rube'];
  return [];
}

/** The skill rank word the server reads a tree verb's numbers from. */
export function treeSkill(verbId, learned = []) {
  if (verbId === 'harvest') return resolveArborologyPackage(learned).skillId || 'no_skill';
  return highestLightGreenThumbRank(learned);
}

/** The Animal Kinship rank word for a Piggy's pet and nibble rolls (js/animal-kinship.js packages). */
export function pigSkill(learned = []) {
  const rank = highestAnimalKinshipRank(learned);
  return rank > 0 ? `animalkinship_${rank}` : 'no_skill';
}

/** The dig_dirt_pile skill the server reads a dig's drop chance and yield from. */
export function digSkill(learned = [], upgrades = []) {
  return resolveResourceSkillPackage('dig_dirt_pile', learned, upgrades)?.skill || 'no_skill';
}

/**
 * Local checks before asking the server, so the street never loses a use to a
 * swing the player's own pack, skills or energy would refuse (those refusals
 * then come from the local rules, as in solo). Mirrors mining.js mineRock,
 * content.js trant harvest and trant-care.js quoteTrantCare.
 */
export function rockReady(rock, { inv, pc, learned = [], toolState = null } = {}) {
  if (!rock) return false;
  // A Metal Rock takes only a Fancy Pick (rock_metal_1.js conditions 198-202).
  const pick = findWorkingPick(inv || {}, toolState, miningToolWear(learned), { rockType: rock.rockType || ROCK_CATALOG[rock.classTsid]?.rockType });
  if (!pick) return false;
  const profile = miningProfile(learned, pick);
  if (!profile) return false;
  return (Number(pc?.energy) || 0) > profile.energy;
}

export function treeReady(state, classId, verbId, { inv, pc, learned = [], tools = null } = {}) {
  if (!state || !TRANT_META[classId]) return false;
  if (verbId === 'harvest') {
    const arbor = resolveArborologyPackage(learned);
    // inc_skill_packages.js 177-178: refused at energy <= cost.
    if ((Number(pc?.energy) || 0) <= arbor.energyCost) return false;
    // Fruit is the server's call (it may have more than this copy shows); the
    // player's own harvests today are local.
    return canHarvestTrant({ ...state, fruitCount: Math.max(1, Number(state.fruitCount) || 0) }, arbor).ok;
  }
  if (verbId !== 'pet' && verbId !== 'water') return false;
  // The tree's flag is the server's call too.
  const quote = quoteTrantCare({ ...state, petted: false, watered: false }, classId, verbId, { pc, inv, tools, learned });
  return quote.ok === true;
}

// ---------------------------------------------------------------------------
// Fresh state and server state on the local objects
// ---------------------------------------------------------------------------

/** Remaining ms in a state's `in`/`reset`, as a local deadline (0: none). */
function deadline(ms, now) {
  const n = Number(ms);
  return Number.isFinite(n) && n > 0 ? now + n : 0;
}

/** A rock as nobody has touched it (mining.js createMineRock). */
export function freshenRock(rock) {
  const def = ROCK_CATALOG[rock?.classTsid];
  if (!rock || !def) return rock;
  rock.chunksMax = def.chunksMax;
  rock.chunksRemaining = def.chunksMax;
  rock.depleted = false;
  rock.respawnAt = 0;
  rock.respawnChunks = 0;
  rock.mega = false;
  return rock;
}

export function applyRockState(rock, s, now = Date.now()) {
  if (!rock || !s) return rock;
  const chunks = Math.max(0, Math.floor(Number(s.chunks) || 0));
  rock.chunksRemaining = chunks;
  rock.depleted = chunks <= 0;
  rock.respawnAt = rock.depleted ? deadline(s.in, now) || now + 1000 : 0;
  // The server rolls the mega respawn; locally a respawn is always plain until it says.
  rock.respawnChunks = 0;
  rock.mega = s.mega === true;
  return rock;
}

/** A resource node's shared fields as nobody has touched it (resource-nodes.js createResourceNode). */
export function freshenNode(node) {
  const def = RESOURCE_NODE_CATALOG[resourceClass(node?.classTsid)];
  if (!node || !def) return node;
  node.units = def.stock.initial;
  node.regrowAt = 0;
  if (def.stock.model === 'respawn') {
    node.depleted = false;
    node.respawnAt = 0;
  }
  if (def.classTsid === 'paper_tree') {
    node.petted = false;
    node.watered = false;
    node.needsResetAt = 0;
  }
  if (def.classTsid === 'dust_trap') node.triggeredAt = 0;
  return node;
}

export function applyNodeState(node, s, now = Date.now()) {
  const def = RESOURCE_NODE_CATALOG[resourceClass(node?.classTsid)];
  if (!node || !s || !def) return node;
  node.units = Math.max(def.stock.min, Math.min(def.stock.max, Math.floor(Number(s.units) || 0)));
  node.regrowAt = node.units < def.stock.max ? deadline(s.in, now) : 0;
  if (def.stock.model === 'respawn') {
    // A pocketed Salmon: gone until the server's respawn.
    node.depleted = node.units < 1;
    node.respawnAt = node.depleted ? deadline(s.in, now) || now + (def.respawnMs || 10000) : 0;
    node.regrowAt = 0;
  }
  if (def.classTsid === 'dust_trap') {
    // G946: down for everyone; `sprung` is how long ago it went down (its smackDown, then down, then up).
    const sprung = Number(s.sprung);
    node.triggeredAt = node.depleted ? now - (Number.isFinite(sprung) && sprung > 0 ? sprung : 0) : 0;
  }
  if (def.classTsid === 'paper_tree') {
    node.petted = s.petted === true;
    node.watered = s.watered === true;
    node.needsResetAt = deadline(s.reset, now);
    node.regrowAt = 0;
  }
  return node;
}

/**
 * A tree's poison and death as the server has them (objects.go pour, killTree):
 * poisonEndsAt is js/tree-poison.js isPoisoned's field; sharedDead / sharedDeadBy
 * tell tree-death-feature the tree died for everyone (and whose Planks they are).
 */
export function applyTreeDeath(state, s, now = Date.now()) {
  if (!state || !s) return state;
  const poison = Number(s.poison);
  if (s.dead === true) {
    state.sharedDead = true;
    state.sharedDeadBy = Math.max(0, Math.floor(Number(s.by) || 0));
  } else if (Number.isFinite(poison) && poison > 0) {
    if (!(Number(state.poisonedAt) > 0)) state.poisonedAt = now;
    state.poisonEndsAt = now + poison;
    state.poisonBy = Math.max(0, Math.floor(Number(s.by) || 0));
  } else {
    clearTreeDeath(state);
  }
  return state;
}

/** No poison, not dead (a cure, or a tree nobody has touched). */
function clearTreeDeath(state) {
  delete state.poisonedAt;
  delete state.poisonEndsAt;
  delete state.poisonBubble;
  delete state.poisonBy;
  delete state.sharedDead;
  delete state.sharedDeadBy;
}

/** A tree's shared fields as nobody has touched it (game.js spawnTrees + trants.js createTrantState). */
export function freshenTree(state, classId, index) {
  if (!state || !TRANT_META[classId]) return state;
  clearTreeDeath(state);
  const { maturity, health } = freshTreePlan(index);
  state.maturity = maturity;
  state.health = health;
  state.fruitCapacity = fruitCapacityAt(classId, maturity, health);
  state.fruitCount = state.fruitCapacity;
  state.petted = false;
  state.watered = false;
  state.tendOpenAt = 0;
  return state;
}

/**
 * A Wood Tree as the server has it (groddle-afternoon-server objects.go chopWood, tendWood):
 * the shared maturity and harvest_count, and its care (pets, waters: petted_count /
 * watered_count toward the next maturity; petted, watered: been_petted / been_watered).
 * harvestedToday and the 5-minute care clocks (petAt, waterAt) stay the player's own (the
 * source's per-player intervals[today], pet_intervals and water_intervals).
 */
export function applyWoodState(state, s, now = Date.now()) {
  if (!state || !s) return state;
  const whole = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || 0)));
  state.maturity = whole(s.maturity, 0, 6);
  state.harvestCount = whole(s.count, 0, 1);
  state.carePets = whole(s.pets, 0, 99);
  state.careWaters = whole(s.waters, 0, 99);
  state.petted = s.petted === true;
  state.watered = s.watered === true;
  // When the marks clear is the server's; a stand-in keeps js/woodcutting.js from reading them as an old save's.
  state.needsResetAt = state.petted && state.watered ? Math.max(1, Number(state.needsResetAt) || 0) : 0;
  applyTreeDeath(state, s, now);
  return state;
}

/** A Wood Tree nobody has touched on the server: maturity 6 (js/woodcutting.js ensureWoodTreeState). */
export function freshenWood(state) {
  if (!state) return state;
  clearTreeDeath(state);
  state.maturity = 6;
  state.harvestCount = 0;
  state.carePets = 0;
  state.careWaters = 0;
  state.petted = false;
  state.watered = false;
  state.needsResetAt = 0;
  return state;
}

export function applyTreeState(state, s, now = Date.now()) {
  if (!state || !s) return state;
  const whole = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || 0)));
  state.maturity = whole(s.maturity, 0, 10);
  state.health = whole(s.health, 0, 10);
  state.fruitCapacity = whole(s.cap, 0, 100000);
  state.fruitCount = whole(s.fruit, 0, state.fruitCapacity);
  state.petted = s.petted === true;
  state.watered = s.watered === true;
  state.tendOpenAt = deadline(s.reset, now); // trees.go tendEnd; none from an older server: its game day
  applyTreeDeath(state, s, now);
  return state;
}

/**
 * A street Piggy as the server has it (objects_pigs.go): js/animal-mood.js's
 * mood, hunger, isDaily, hasBeenPetted, croaking and the next tick (hungerAt).
 * The player's own Animal Kinship counters on the state stay as they are.
 */
/**
 * A street Piggy's state from the server. Its name is everyone's (objects_pigs.go namePig,
 * items/include/animal_naming.js): userName, namer and namedOn in the shape js/animal-husbandry.js
 * canNameAnimal reads, the namer 'player' when it is this player (me, the realtime id) so the
 * naming rules need no change, else 'p<id>'. No name from the server: none here either.
 */
export function applyPigState(state, s, now = Date.now(), { me = 0 } = {}) {
  if (!state || !s) return state;
  applyAnimalName(state, s, now, me);
  // G605: a capture or a Potion of Animal Youth took it off the street for everyone, until the next game day.
  if (s.gone === true) state.sharedGone = true;
  else delete state.sharedGone;
  const whole = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || 0)));
  state.mood = whole(s.mood, 0, 2);
  state.hunger = whole(s.hunger, 0, 10);
  state.isDaily = s.daily === true ? 1 : 0;
  state.hasBeenPetted = s.petted === true ? 1 : 0;
  state.croaking = s.croak === true && state.hunger === 10;
  const due = deadline(s.in, now);
  if (due) state.hungerAt = due;
  state.moodVersion = 1;
  return state;
}

// ---------------------------------------------------------------------------
// The street's server copy
// ---------------------------------------------------------------------------

/**
 * What the server has said about the street the player stands on: a map of
 * id -> { state, at } (at: local receive time), whether a full snapshot has
 * come (until then nothing is reconciled), and whether the server shares
 * this street at all (none: it has no layout for it, so everything stays local).
 */
export function createStreetCopy() {
  // creatures: the server shares this street's animals (js/street-creatures.js), animals: which ids;
  // offset: the server's clock minus ours, from the least delayed of the recent objs frames' "now"
  // (clock: those frames, js/street-creatures.js clockOffset).
  // pigTrips: the server walks street Piggies to food too (their state's "trip"); homes: each
  // Piggy's spot and walk ({"pig:0":[x, range]}) and trunks: the street's tree x, the numbers the
  // server walks it from (js/street-creatures.js piggyAt), so no page's planner can disagree.
  // guano: the server keeps the Batterflies' hourly Guano, where each fell, for everyone, its
  // clocks running since this Unix ms (objects_guano.go); 0: each page's own clock, as before.
  // flies: the server keeps the street's Fireflies let out of a jar (#930, objects_fireflies.go).
  return { street: '', snap: false, none: false, objs: new Map(), version: 0, creatures: false, pigPaths: false, pigTrips: false, guano: 0, homes: {}, trunks: null, animals: new Set(), spots: {}, offset: 0, clock: [], harvested: {}, harvestDay: -1, used: {}, usedDay: -1, flies: false };
}

/** Take one objs message; returns the ids it changed, or null when it is for another street. */
export function takeObjs(copy, msg, now = Date.now()) {
  const street = String(msg?.street || '');
  if (!street) return null;
  if (msg.snap) {
    copy.street = street;
    copy.snap = true;
    copy.none = msg.none === true;
    copy.objs.clear();
    copy.version += 1;
    copy.creatures = msg.creatures === true;
    // G334: this server keeps street Piggies' paths (objects_pigs.go); an older one leaves them to each page.
    copy.pigPaths = msg.pigpaths === true;
    // Slice 1 of research/plans/street-animals-shared.md: its walks to food are the server's too.
    copy.pigTrips = msg.pigtrips === true;
    // The Batterflies' hourly Guano is the server's (objects_guano.go); a server from before says nothing.
    copy.guano = Number.isFinite(Number(msg.guano)) && Number(msg.guano) > 0 ? Number(msg.guano) : 0;
    copy.homes = msg.homes && typeof msg.homes === 'object' ? msg.homes : {};
    // #930: this server keeps the Fireflies let out of a jar here (objects_fireflies.go "flies").
    copy.flies = Array.isArray(msg.flies);
    copy.trunks = Array.isArray(msg.trunks) ? msg.trunks.map(Number).filter(Number.isFinite) : null;
    copy.animals = new Set(Array.isArray(msg.animals) ? msg.animals.filter((id) => typeof id === 'string') : []);
    // A Batterfly's, a walker's, and every rock's, tree's and node's place, the same for everyone
    // ({"batterfly:0":[x,y]}, {"rock:2":[x,y]}: snapshotPlace).
    copy.spots = msg.spots && typeof msg.spots === 'object' ? msg.spots : {};
    // This player's harvests of the street's trees today (objects_harvests.go), for the menu's padlock.
    copy.harvested = {};
    copy.harvestDay = Number.isInteger(msg.harvestDay) ? msg.harvestDay : -1;
    for (const [id, n] of Object.entries(msg.harvested && typeof msg.harvested === 'object' ? msg.harvested : {})) {
      if (idKind(id) === 'tree' && Number.isInteger(n) && n > 0) copy.harvested[id] = Math.min(n, 100);
    }
    // And their squeezes, massages, milkings and nibbles of its animals today (objects_creatures.go usesSnapshot).
    copy.used = {};
    copy.usedDay = Number.isInteger(msg.usedDay) ? msg.usedDay : -1;
    for (const [id, verbs] of Object.entries(msg.used && typeof msg.used === 'object' ? msg.used : {})) {
      for (const [verb, n] of Object.entries(verbs && typeof verbs === 'object' ? verbs : {})) noteUses(copy, id, verb, n);
    }
  } else if (street !== copy.street || !copy.snap) {
    return null;
  }
  if (Number.isFinite(Number(msg.now)) && Number(msg.now) > 0) copy.offset = clockOffset(copy.clock ||= [], Number(msg.now), now);
  const ids = [];
  for (const s of Array.isArray(msg.objs) ? msg.objs : []) {
    if (!s || typeof s.id !== 'string' || !idKind(s.id)) continue;
    copy.objs.set(s.id, { state: s, at: now, off: copy.offset, srv: Number(msg.now) > 0 ? Number(msg.now) : 0 });
    ids.push(s.id);
  }
  return ids;
}

/**
 * R43 (#587): where an online page draws a rock, a street tree (a Wood Tree too) or a resource node:
 * the snapshot's spot for its id (objects.go placedBySnapshot), as the server checks reach from it.
 * Each page planned these itself and named them by plan index, so a planner input only the page had
 * (Indri Slope's Qurazy marker moved the salmon the planner reseats from behind front art) named
 * another spot and the server refused Pocket as far while the player stood on the fish. Glitch drew
 * the location's items where the server said. Returns where the thing stands as the page holds it
 * ({ x, y }: a rock's root and a tree's sprite on the server's y, a node's spot 2 px above it, the
 * foot drop tools/build-realtime-objects.mjs adds), or null (an older server, another kind, no spot).
 */
export function snapshotPlace(copy, id, kind) {
  if (!copy?.snap || copy.none || !['rock', 'tree', 'wood', 'node'].includes(kind)) return null;
  const spot = copy.spots?.[id];
  if (!Array.isArray(spot) || spot.length < 2) return null;
  const x = Number(spot[0]);
  const y = Number(spot[1]);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y: kind === 'node' ? y - 2 : y };
}

/**
 * The Guano each of the street's Batterflies dropped, as the server has it: by Batterfly, its piles
 * [x, count, path clock] where each fell ({"batterfly:0": [[2210.5, 2, 1731300400000]]}; lane flyk,
 * objects_guano.go dropGuano: where it was flying), a Batterfly with none left out; or null when
 * this server does not share it. A server from before the piles names only a count: one pile under
 * the Batterfly's spot (the snapshot's "spots"), path clock 0.
 */
export function guanoPiles(copy) {
  if (!copy?.snap || copy.none || !(copy.guano > 0)) return null;
  const out = {};
  for (const [id, row] of copy.objs) {
    const n = Math.floor(Number(row?.state?.guano) || 0);
    if (idKind(id) !== 'batterfly' || n <= 0) continue;
    const rows = Array.isArray(row.state.piles)
      ? row.state.piles
        .filter((p) => Array.isArray(p) && Number.isFinite(Number(p[0])) && Number(p[1]) >= 1)
        .map((p) => [Number(p[0]), Math.floor(Number(p[1])), Math.max(0, Number(p[2]) || 0)])
      : [];
    const spotX = Number(copy.spots?.[id]?.[0]);
    out[id] = rows.length ? rows : [[Number.isFinite(spotX) ? spotX : NaN, n, 0]];
  }
  return out;
}

/** Take a single object's state (an obj_ok / obj_no answer). */
export function takeObj(copy, s, now = Date.now(), serverNow = 0) {
  if (!s || typeof s.id !== 'string' || !idKind(s.id) || !copy.snap) return false;
  const srv = Number(serverNow) > 0 ? Number(serverNow) : 0;
  if (srv > 0) copy.offset = clockOffset(copy.clock ||= [], srv, now);
  copy.objs.set(s.id, { state: s, at: now, off: copy.offset, srv });
  return true;
}

/**
 * The state to show for an id: the server's (with its timers counted from
 * when it arrived) or null for fresh.
 */
export function stateFor(copy, id, now = Date.now()) {
  const row = copy.objs.get(id);
  if (!row) return null;
  const s = { ...row.state };
  const gone = Math.max(0, now - row.at);
  if (Number(s.in) > 0) s.in = Math.max(1, s.in - gone);
  if (Number(s.reset) > 0) s.reset = Math.max(1, s.reset - gone);
  if (Number(s.poison) > 0) s.poison = Math.max(1, s.poison - gone);
  if (Number(s.going) > 0) s.going = Math.max(0, s.going - gone); // W147: a Chicken or Butterfly leaving (objects_life.go)
  // A Dust Trap's time down grows (objects_dust_trap.go).
  if (Number(s.sprung) > 0) s.sprung = Number(s.sprung) + gone;
  // A Piggy's name: how long ago it was given, which grows (objects_pigs.go namePig).
  if (s.name && Number.isFinite(Number(s.named))) s.named = Math.max(0, Number(s.named)) + gone;
  return s;
}

/** Apply the server copy (or fresh) to one local shared object. */
export function reconcile(obj, copy, now = Date.now()) {
  if (!obj?.id) return false;
  const s = stateFor(copy, obj.id, now);
  if (obj.kind === 'rock') {
    if (s) applyRockState(obj.rock, s, now);
    else freshenRock(obj.rock);
  } else if (obj.kind === 'node') {
    if (s) applyNodeState(obj.node, s, now);
    else freshenNode(obj.node);
  } else if (obj.kind === 'tree') {
    if (s) applyTreeState(obj.state, s, now);
    else freshenTree(obj.state, obj.classId, obj.index);
  } else if (obj.kind === 'wood') {
    if (s) applyWoodState(obj.state, s, now);
    else freshenWood(obj.state);
  } else if (obj.kind === 'pig') {
    // The server lists every Piggy of a street it has; one it does not list keeps the local rules.
    if (!s) return false;
    applyPigState(obj.state, s, now, { me: obj.me });
    if (copy.pigPaths && obj.target) {
      const row = copy.objs.get(obj.id);
      obj.target.sharedPath = pathFrom(s, row?.at ?? now, row?.off ?? copy.offset, row?.srv);
    }
  } else if (obj.kind === 'chicken' || obj.kind === 'butterfly' || obj.kind === 'batterfly' || obj.kind === 'kitty' || obj.kind === 'crab' || obj.kind === 'dragon') {
    // An animal the server does not list is fresh: on its path from the start, nobody's egg.
    applyCreatureState(obj.classId, obj.state, s, { me: obj.me, now });
    const row = copy.objs.get(obj.id);
    if (obj.target) obj.target.sharedPath = pathFrom(s, row?.at ?? now, row?.off ?? copy.offset, row?.srv);
  } else return false;
  return true;
}

/** Verbs whose obj_act carries `at` (the path clock where this screen stopped the animal). */
const AT_VERBS = new Set([
  'wait', 'squeeze', 'massage', 'milk', 'incubate', 'feed', 'pet', 'nibble',
  'dress', 'name', 'flatter', 'hug', 'insult', 'pinch',
]);

/** An obj_act message, validated the way the server will. */
export function actMessage({ req, id, verb, perks = [], skill = '', on = '', c = '', n = 0, at = 0, name = '', k = null, x = null }) {
  const msg = { req: Math.max(1, Math.floor(Number(req) || 1)), id: String(id || ''), verb: String(verb || '') };
  const words = (perks || []).filter((p) => /^[a-z0-9_]{1,24}$/.test(p)).slice(0, 8);
  if (words.length) msg.perks = words;
  if (skill && /^[a-z0-9_]{1,32}$/.test(skill)) msg.skill = skill;
  if (on && /^tree:\d{1,2}$/.test(on)) msg.on = on;
  // G335 slice 5: a feed names the food and how many, so the server can take them through the ledger.
  if (c && /^[a-z0-9_]{1,64}$/.test(c)) {
    msg.c = c;
    msg.n = Math.max(1, Math.min(9999, Math.floor(Number(n) || 1)));
  }
  // A wait or animal verb: the path's clock (server ms minus lag) where this player's screen stopped the animal.
  // A name for a street animal (objects_pigs.go nameAnimal): unified NFC Unicode rule
  // (js/object-names.js sanitizeObjectName); the server checks again.
  if (verb === 'name') msg.name = sanitizeObjectName(name || '', { max: OBJECT_NAME_MAX }).name;
  // G605: the Potion of Animal Youth poured, its place among the player's bottles (objects_uses.go copyOf).
  if (verb === 'youth' && Number.isInteger(k) && k >= 0 && k <= 255) msg.k = k;
  if (AT_VERBS.has(verb) && Number.isSafeInteger(Math.round(Number(at))) && Number(at) > 0) msg.at = Math.round(Number(at));
  // A pickup of a Batterfly's Guano names the pile by where it lies (objects_guano.go pickGuano).
  if (verb === 'pickup' && x != null && Number.isFinite(Number(x))) msg.x = Number(x);
  return msg;
}

/** The game day a time falls in (js/game-day.js; the server's objects.go today). */
export function gameDayIndex(now = Date.now()) {
  return Math.floor((Number(now) - GAME_EPOCH_MS) / GAME_DAY_MS);
}

/**
 * Austin 2026-12-07 (objects_harvests.go): the server counts each player's harvests of each street
 * tree a game day. Its count for this player from the street's snapshot, while that day lasts (0
 * after it, or with a server from before).
 */
export function harvestedToday(copy, id, now = Date.now()) {
  if (!copy || copy.harvestDay !== gameDayIndex(now)) return 0;
  return Math.max(0, Math.floor(Number(copy.harvested?.[id]) || 0));
}

/** The animals whose verbs have each player's limit a game day (js/animal-kinship.js). */
const USED_KINDS = new Set(['chicken', 'butterfly', 'pig']);

/** #1721: the server's count of this player's uses of one animal's verb today, kept on the street copy. */
export function noteUses(copy, id, verb, n) {
  if (!copy || !USED_KINDS.has(idKind(id)) || !/^[a-z]{1,16}$/.test(String(verb)) || !Number.isInteger(n) || n < 1) return;
  (copy.used[id] ||= {})[verb] = Math.min(n, 100);
}

/** The server's word in an answer ("uses" on obj_ok and on a daily_limit obj_no), for today. */
export function noteAnswerUses(copy, msg, now = Date.now()) {
  if (!copy || !Number.isInteger(msg?.uses)) return;
  const today = gameDayIndex(now);
  if (copy.usedDay !== today) {
    copy.used = {};
    copy.usedDay = today;
  }
  noteUses(copy, String(msg.id || ''), msg.verb, msg.uses);
}

/** This player's uses of one animal today as the server counted them ({ squeeze: 4 }), {} after that day. */
export function usedToday(copy, id, now = Date.now()) {
  return (copy && copy.usedDay === gameDayIndex(now) && copy.used?.[id]) || {};
}

/** A tree's harvests today on this page: never fewer than the server counted (another device, a reload). */
export function applyHarvestedToday(state, n) {
  if (!state) return state;
  const server = Math.max(0, Math.floor(Number(n) || 0));
  if (server > (Number(state.harvestsToday) || 0)) state.harvestsToday = server;
  return state;
}

/**
 * A street tree's harvest paid at once (street-objects-feature): what the page did, measured around
 * its own run of the verb. fruit: the class; got: what reached the pack (the tree's yield and any
 * Super Harvest bonus); base: what came off the tree; uses: the tree's harvests today before.
 */
export function optimisticHarvest(fruit, before, after) {
  const got = Math.max(0, (Number(after.inv) || 0) - (Number(before.inv) || 0));
  const base = Math.max(0, (Number(before.fruit) || 0) - (Number(after.fruit) || 0));
  const landed = (Number(after.uses) || 0) > (Number(before.uses) || 0);
  return { fruit, got, base, uses: Math.max(0, Number(before.uses) || 0), landed };
}

/**
 * The server's answer to a harvest paid at once. Refused (over the day's limit, or the tree was
 * already bare): everything the harvest put in the pack goes back, as much of it as is still there
 * (never below zero; `kept` is what was already gone), and the tree's count today becomes the
 * server's ("harvests"), else the one before. Granted: the server may have had less on the tree than
 * this page showed (another player's harvest on the way): the difference goes back the same way, and
 * the count is at least the server's.
 */
export function harvestAnswer(rec, msg, ok, inPack) {
  const have = Math.max(0, Math.floor(Number(inPack) || 0));
  const server = Number.isInteger(msg?.harvests) ? Math.max(0, msg.harvests) : null;
  let back = 0;
  let uses;
  if (!ok) {
    back = rec.got;
    uses = server ?? rec.uses;
  } else {
    const take = Number.isInteger(msg?.take) ? Math.max(0, msg.take) : rec.base;
    back = Math.max(0, rec.base - take);
    uses = Math.max(rec.uses + 1, server ?? 0);
  }
  const take = Math.min(back, have);
  return { take, kept: back - take, uses };
}
