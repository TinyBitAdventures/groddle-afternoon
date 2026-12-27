/**
 * Released animals on the Quarter's lot blocks and the Treehouse blocks (#1258), the same for everyone online (idea I378 from report
 * #1043, Austin 2026-12-06). Pure rules for features/quarter-pets-mp-feature.js; the realtime server
 * keeps the animals (groddle-afternoon-server home_pets.go).
 *
 * In Glitch a released Piggy was one item on the location, seen by every player there and kept while
 * its owner was offline (GameServerJS items/hogtied_piggy.js 197 apiNewItem('npc_piggy'), 217
 * apiPutItemIntoPosition). In the remake the animals you release, hatch or grow on a street live in
 * your save (features/animal-husbandry-feature.js, slot `animals`), so on a lot block, shared by many
 * owners, nobody else saw them. A home street was already shared (yard-verbs-mp-feature: visitors
 * see the owner's stored save through the site).
 *
 * - Your page sends the realtime server all of your animals on each lot block (`pets_put`, which
 *   replaces your set there): at every connect, for every lot block (none there clears it), and on the block whenever one arrives, leaves or is named. Sending the same set
 *   again changes nothing, so the save's animals reach the store at the first connect after the
 *   update and are never doubled; your save stays where your game keeps them.
 * - Everyone on the block is sent every owner's animals; each page draws them on their own walk
 *   (js/yard-wander.js: from the id, class and spot, the walk your own page draws), so they stand in
 *   the same places for everyone, also while you are offline.
 * - What a visitor may do (GameServerJS): pet and nibble a Piggy, massage and milk a Butterfly,
 *   squeeze a Chicken (no owner check in npc_piggy.js verbs.pet / nibble, npc_butterfly.js massage /
 *   milk, npc_chicken.js squeeze), each limited a day per player (inc_skill_packages.js 681-718,
 *   package_intervals[class][day][pc]; npc_piggy.js:1744 petters[pc.tsid]) and paying the player
 *   who did it (pc.createItemFromSource). The visitor's page runs the game's own verb on its copy,
 *   which keeps that player's uses today (this feature's slice), so the daily limits are each
 *   player's. Set free is the owner's (npc_chicken.js:382, npc_butterfly.js:343).
 * - Ours: feed, incubate, naming and capture stay the owner's (the source let a visitor feed,
 *   incubate, capture once in 42 game days, npc_piggy.js 384, and name a never-named animal,
 *   include/animal_naming.js:12-18), and a visitor's pet does not move the owner's animal's mood:
 *   the animal's own state lives in the owner's save, out of a visitor's reach (tools/inventions).
 */

import { createAnimalState, resetAnimalDay } from './animals.js?v=d510355f';
import { allowedVerbs } from './yard-verbs-mp.js?v=29db9d84';
import { rowFloor } from './animal-husbandry.js?v=5d7adacf';
import { OBJECT_NAME_MAX, validObjectName } from './object-names.js?v=7bf96d88';
import { QUARTER_BLOCKS, homeKind, isModelStreet, isQuarterTsid } from './quarter.js?v=72591866';
import { TREEHOUSE_BLOCKS, treehouseBlockOf } from './treehouse.js?v=9d4f4d35';

export const PETS_MP_ID = 'quarter-pets-mp';
export const PET_CLASSES = Object.freeze(['npc_piggy', 'npc_chicken', 'npc_butterfly']);
/** The server's caps (home_pets.go petsPerOwner, petIDRe, petNameRe). */
export const PETS_PER_OWNER = 40;
const PET_ID_RE = /^a\d{1,6}$/;
/** Unified NFC Unicode object naming rule (js/object-names.js, home_pets.go). */
function cleanPetName(raw) {
  return validObjectName(raw, OBJECT_NAME_MAX);
}
/** The labels a visitor reads (animal-husbandry NAMEABLE_ANIMALS). */
export const PET_LABELS = Object.freeze({ npc_piggy: 'Piggy', npc_chicken: 'Chicken', npc_butterfly: 'Butterfly' });

export const PETS_TEXT = Object.freeze({
  // Ours: a visitor's menu leaves the owner's verbs off; one run anyway says whose it is.
  notYours: (name) => `That one belongs to ${name || 'someone else'}.`,
});

/**
 * #1258: every kind of block whose animals are shared, in one list (the kinds of tools/build-realtime-quarters.mjs
 * the realtime server keeps animals on, home_pets.go: all but an apartment floor). `blockOf` gives a street's
 * block as a G tsid, else ''. A Quarter lot block (never an apartment floor, which has no lots) and a Treehouse
 * block (round 2's one street, the old Doon Way Treehouses, is its 1100 block). A new kind of block goes here;
 * tests/treehouse-pets-1258.test.js fails on a kind the server's list has that this does not. A street of model
 * homes (own-a-model-home) keeps the animals outside its doors as a lot block does, and is no kind until one is open.
 */
export const PET_BLOCK_KINDS = Object.freeze([
  Object.freeze({
    kind: 'lot',
    blocks: Object.freeze(QUARTER_BLOCKS.filter((b) => !isModelStreet(b.tsid)).map((b) => b.tsid)),
    blockOf: (tsid) => (isQuarterTsid(tsid) && homeKind(tsid) === 'lot' ? `G${String(tsid).slice(1)}` : ''),
  }),
  Object.freeze({
    kind: 'treehouse',
    blocks: Object.freeze(TREEHOUSE_BLOCKS.map((b) => b.tsid)),
    blockOf: (tsid) => {
      const b = treehouseBlockOf(tsid);
      return b ? `G${String(b.tsid).slice(1)}` : '';
    },
  }),
  Object.freeze({
    kind: 'model',
    blocks: Object.freeze(QUARTER_BLOCKS.filter((b) => isModelStreet(b.tsid)).map((b) => b.tsid)),
    blockOf: (tsid) => (isQuarterTsid(tsid) && isModelStreet(tsid) ? `G${String(tsid).slice(1)}` : ''),
  }),
].filter((k) => k.blocks.length));

/** A block whose animals are shared (PET_BLOCK_KINDS, either tsid prefix): its G tsid, else ''. */
export function petBlockOf(tsid) {
  for (const k of PET_BLOCK_KINDS) {
    const block = k.blockOf(tsid);
    if (block) return block;
  }
  return '';
}

/**
 * Your animals in a street's husbandry slot as the server keeps them: the ground floor's, known ids
 * and classes, by id, at most PETS_PER_OWNER (the server keeps no more).
 */
export function ownPetRows(slot) {
  const rows = [];
  const seen = new Set();
  for (const a of Array.isArray(slot?.animals) ? slot.animals : []) {
    const id = String(a?.id || '');
    if (!PET_ID_RE.test(id) || seen.has(id) || !PET_CLASSES.includes(a?.classId) || rowFloor(a) !== 0) continue;
    const x = Number(a.x);
    if (!Number.isFinite(x)) continue;
    const homeX = Number.isFinite(Number(a.homeX)) ? Number(a.homeX) : x;
    const name = cleanPetName(a.state?.userName);
    seen.add(id);
    rows.push({ id, class: a.classId, x: Math.round(x), homeX: Math.round(homeX), ...(name ? { name } : {}) });
  }
  rows.sort((p, q) => (p.id.length - q.id.length) || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0));
  return rows.slice(0, PETS_PER_OWNER);
}

/**
 * What tells a set apart: ids, classes, spots (homeX) and names. Not x: the owner's page moves x
 * every frame as the animal walks, and every page draws the walk from homeX anyway.
 */
export function petRowsKey(rows) {
  return (rows || []).map((r) => `${r.id}:${r.class}:${r.homeX}:${r.name || ''}`).join('|');
}

/** Every block whose animals are shared (G tsids; apartment floors are not lots), of every kind. */
export const LOT_BLOCKS = Object.freeze([...new Set(PET_BLOCK_KINDS.flatMap((k) => k.blocks.map((t) => petBlockOf(t)).filter(Boolean)))]);

/**
 * The puts a connect sends: every lot block, each with your animals there or none ([] clears what
 * the store kept from before: set free since, or a save that no longer has them), so the store
 * always ends up as your save has it. `own`: Map block -> rows; `sent`: { block: key } (a block
 * told before that is no longer a lot block is cleared too).
 */
export function connectPuts(own, sent = {}) {
  const out = [];
  const blocks = new Set([...LOT_BLOCKS, ...own.keys(), ...Object.keys(sent || {})]);
  for (const street of [...blocks].sort()) {
    if (!petBlockOf(street)) continue;
    out.push({ street, rows: own.get(street) || [] });
  }
  return out;
}

/** The server's answer: what `sent` records for that block (a cleared block leaves it). */
export function ackSent(sent, street, rows) {
  const next = { ...(sent || {}) };
  if (rows.length) next[street] = petRowsKey(rows);
  else delete next[street];
  return next;
}

/** Another owner's rows as the server sent them, cleaned the way the server cleans them. */
export function otherOwners(msg, myId) {
  const out = [];
  for (const o of Array.isArray(msg?.owners) ? msg.owners : []) {
    const id = Number(o?.id);
    if (!Number.isInteger(id) || id <= 0 || id === Number(myId)) continue;
    const rows = [];
    for (const r of Array.isArray(o.rows) ? o.rows : []) {
      if (!PET_ID_RE.test(String(r?.id || '')) || !PET_CLASSES.includes(r?.class) || !Number.isFinite(Number(r?.x))) continue;
      rows.push({ id: r.id, classId: r.class, x: Number(r.x), homeX: Number.isFinite(Number(r.homeX)) ? Number(r.homeX) : Number(r.x), name: cleanPetName(r.name) });
    }
    out.push({ id, name: String(o.name || ''), rows });
  }
  return out;
}

/** The key a copy goes by: owner and id ("7:a3"); ids are each owner's own. */
export function copyKey(owner, id) {
  return `${owner}:${id}`;
}

/**
 * A visitor's copy of someone else's animal: the game's animal state with this player's uses today
 * (kept in `kept` by copyKey; another game day starts them fresh, resetAnimalDay).
 */
export function copyState(kept, key, classId, name, today) {
  let state = kept?.[key];
  if (!state || typeof state !== 'object' || state.classId !== classId) {
    state = createAnimalState(classId, name ? { userName: name } : {});
    state.classId = classId;
    state.careDay = today;
  }
  if (state.careDay !== today) {
    resetAnimalDay(classId, state);
    state.careDay = today;
  }
  if (name) state.userName = name;
  else delete state.userName;
  return state;
}

/** The slice's copies worth keeping: today's only (yesterday's uses no longer count). */
export function keptCopies(copies, today) {
  const out = {};
  for (const [key, state] of Object.entries(copies || {})) {
    if (state && typeof state === 'object' && state.careDay === today) out[key] = state;
  }
  return out;
}

/** A visitor's verbs on someone else's animal: the care verbs and a look (the owner's are left off). */
export function visitorVerbs(classId) {
  return allowedVerbs('animal', classId);
}

/** True when a verb on someone else's animal is the visitor's to run. */
export function visitorMay(classId, verbId) {
  return visitorVerbs(classId).includes(String(verbId || '').split(':')[0]);
}

/** The verbs the server relays to the block (the look is nobody else's business). */
export function relayedVerb(classId, verbId) {
  const base = String(verbId || '').split(':')[0];
  return base !== 'talk_to' && visitorMay(classId, base) ? base : '';
}
