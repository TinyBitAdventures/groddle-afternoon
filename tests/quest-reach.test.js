/**
 * Quests that need a street no open road reaches (Austin, 2026-11-03; js/quest-reach.js).
 * A fresh world keeps every street project's road closed (feedback: street projects stay
 * closed), so "To Xalanga, And Beyond" asked for a teleport point nobody could reach (Austin then
 * opened Hazy Gate 3, job 524, from the start: tools/street-jobs-built-from-start.json). Such a
 * quest is not offered until a road leads there, and one already accepted shows On hold in the
 * Quests list, keeps its progress, leaves the tracker and pins, and comes back by itself when
 * the road opens (solo: the player's projects; online: the shared world's, project_built).
 * The same evening the Map's way to Hazy Gate 3 went through Level 2 West's Yellow-Teal Square
 * Key door, a key nothing gives: such doors are no way (signpost-graph `sealed`), so a fresh world
 * reached 86 streets, not 238, and Xalanga was held again; Neva Neva and Ajaya Bliss are behind Door
 * Key 9 doors. Austin then opened the one walkable way from the start (jobs 206 Konemaen Jaunt, 201
 * Simo Steer, 240 Kala Close: the subway to Onto Parada, then on to Yellow Yawning; Viscid Pud's post
 * to Pandhal Pegs is out of a jump's reach), so a fresh world reaches 239 streets, Xalanga with them.
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { loadContentCatalogsFromDir, resetContentCatalogs, getQuestCatalog } from '../public/js/content-catalogs.js?v=f7887cfb';
import { createQuestState } from '../public/js/quests.js?v=b96bfb8f';
import { acceptOffer, pendingQuestOffers, setQuestHeldCheck } from '../public/js/quest-offers.js?v=94ec055b';
import { SUBWAY_STREETS, closedStreets, initializeStreetJobs, normalizeStreetJobState } from '../public/js/street-jobs.js?v=a45bfb57';
import { applyWorld } from '../public/js/street-jobs-mp.js?v=3a233956';
import { routeGraph } from '../public/js/map-routes.js?v=e17118ab';
import { TELEPORTERS } from '../public/js/hidden-floors.js?v=75f21460';
import { WINTRY_PORTAL_TELEPORTERS } from '../public/js/wintry-portal.js?v=1437deda';
import { holdNote, placeIndex, questHold, questPlaceNeeds } from '../public/js/quest-reach.js?v=e765d936';
import { fewestClosures, reachableStreets, streetGraph } from '../public/js/street-graph.js?v=f8e1e050';
import { streetJobsFeature } from '../public/js/features/street-jobs-feature.js?v=f8055674';
import { MODEL_HOMES } from '../public/js/model-home.js?v=2721a098';

const root = join(import.meta.dirname, '..');
const PUB = join(root, 'public');
const read = (rel) => readFileSync(join(PUB, rel), 'utf8');
const json = (rel) => JSON.parse(read(rel));
const catalog = json('assets/content/street-jobs.json');
const index = json('assets/streets/index.json');
const HOME = index.default;
const XALANGA = 'teleportation_teleport_to_region';
const NEVA = 'sparkly_of_interest_1'; // Well, I Neva!: Arrive at Neva Neva
const PURPLE = 'purple_journey_north'; // A Purple Journey North: Munch a Purple Flower in Aranna
const G = (t) => String(t || '').replace(/^L/, 'G');

const graph = routeGraph(json('assets/content/signpost-graph.json')).graph;
const free = {};
for (const a of SUBWAY_STREETS) for (const b of SUBWAY_STREETS) if (a !== b) (free[a] ||= []).push(b);
for (const t of [...TELEPORTERS, ...WINTRY_PORTAL_TELEPORTERS]) (free[G(t.from)] ||= []).push(G(t.to));
const boards = {};
for (const job of Object.values(catalog.jobs)) if (job.kind === 'street') (boards[job.street] ||= []).push(...job.connecting.map(G));
const idx = placeIndex(index);
const opts = { exemptFrom: [HOME] };

function freshJobs() {
  const state = normalizeStreetJobState({});
  initializeStreetJobs(state, [HOME]);
  return state;
}
function world(state) {
  const shut = new Set(closedStreets(state, catalog, opts));
  const starts = [HOME, ...state.grandfathered];
  return { shut, starts, reach: reachableStreets(streetGraph(graph, { closed: shut }), { free, starts }) };
}
const holdIn = (state, id) => questHold(getQuestCatalog()[id], world(state).reach, idx);
/** The street projects the hold's chain builds, by job id. */
function chainJobs(state, id) {
  const w = world(state);
  const hold = questHold(getQuestCatalog()[id], w.reach, idx);
  return fewestClosures(streetGraph(graph, { closed: w.shut }), { free, starts: w.starts, targets: hold.streets, boards })
    .map(({ street }) => Object.keys(catalog.jobs).find((j) => catalog.jobs[j].kind === 'street' && catalog.jobs[j].street === street));
}

before(async () => {
  resetContentCatalogs();
  await loadContentCatalogsFromDir(join(PUB, 'assets/content'));
});

describe('which quests wait for a road on a fresh world', () => {
  it('a fresh world reaches 261 streets and the model homes: every door counts now that Dust Traps give every key (Level 2 West into Oppidan Avenue), Louise Pasture\'s door to its villa (G371), Marylpole Mount\'s QUARTER signpost to both blocks (G1186) and Doon Way\'s signpost to its four treehouse blocks and every model home by its sign but Aranna\'s two and Nottis\'s three (I441, I1315)', () => {
    const w = world(freshJobs());
    // The two Aranna homes wait for Vaaka Kala's road, a street project's, as all of Aranna does (built long since on the live server).
    const open = MODEL_HOMES.filter((h) => h.hubId !== '101' && h.hubId !== '137'); // and Snullin Ballin's, in Nottis
    assert.equal(MODEL_HOMES.length - open.length, 6);
    assert.equal(w.reach.size, 261 + open.length); // + Pasha's Place Treehouses' tall 3100 block (2027-01-01) // + Gregarious Towers' floor 4 (2026-12-31), + Alakol Estates' 1200 and 2200 blocks (2026-12-29) and Tii Street & Doon Way Treehouses' 1400 blocks (2026-12-30), below
    for (const h of MODEL_HOMES) assert.equal(w.reach.has(h.tsid), open.includes(h), `${h.label}, by ${h.way.label}'s sign`);
    // Lane treeq (2026-12-08): Pasha's Place and Tii Street Treehouses by their streets' signposts; Fairgower Lane's waits
    // with Fairgower Lane, a street project's street that stays closed on a fresh world.
    assert.equal(w.reach.has('GTRPP1100BLOCK1') && w.reach.has('GTRTS1100BLOCK1'), true);
    assert.equal(w.reach.has('GTRTS1200BLOCK1') && w.reach.has('GTRTS1300BLOCK1') && w.reach.has('GTRTS1400BLOCK1'), true, "Tii Street's 1200, 1300 (#1687) and 1400 (W316) blocks");
    assert.equal(w.reach.has('GCR103UREMK11MT') || w.reach.has('GTRFL1100BLOCK1'), false);
    assert.equal(w.reach.has('GTRDW1100BLOCK1'), true, 'Doon Way Treehouses, by Doon Way\'s signpost (treetop1206)');
    assert.equal(w.reach.has('GTRDW1200BLOCK1') && w.reach.has('GTRDW1300BLOCK1') && w.reach.has('GTRDW1400BLOCK1'), true, 'its 1200, 1300 (treemore) and 1400 (dec-30-evening-check) blocks');
    assert.equal(w.reach.has('GQRMM1100BLOCK1'), true, 'the Quarter\'s 1100 block, by the QUARTER signpost');
    assert.equal(w.reach.has('GQRMM1200BLOCK1'), true, 'and its 1200 block');
    assert.equal(w.reach.has('GQRAM1200BLOCK1') && w.reach.has('GQRAM2200BLOCK1'), true, "Alakol Estates' 1200 and 2200 blocks");
    assert.equal(w.reach.has('GCRDGMREPJ02ORK'), true, 'Louise Pasture Villa, by its door on Louise Pasture');
    const level2 = 'GHH1011JSO11ORS';
    const oppidan = 'GDOHDJ84BST2UI2';
    assert.deepEqual(json('assets/content/signpost-graph.json').sealed, {});
    assert.equal(json('assets/content/signpost-graph.json').doorKeys[`${level2}>${oppidan}`], 7, 'the Yellow-Teal Square Key');
    assert.equal(graph[level2].includes(oppidan), true);
    assert.equal(w.reach.has(oppidan), true);
    assert.deepEqual([...w.reach].filter((t) => index.streets[t].hubId === '95').map((t) => index.streets[t].label).sort(), ['Hazy Gate 3', 'Languid Line S'], 'Xalanga, by Hazy Gate 3');
  });

  it('names the six whose streets no open road reaches; each opens once its projects are built', () => {
    const state = freshJobs();
    const held = Object.keys(getQuestCatalog()).filter((id) => holdIn(state, id)).sort();
    // Tend to Your Community counts its eight streets by id now (location.js 546-551), all behind projects.
    assert.deepEqual(held, [PURPLE, 'sparkly_of_interest_1', 'sparkly_of_interest_2', 'sparkly_of_interest_3', 'sparkly_of_interest_4', 'tend_to_your_community']);
    // Explore The Seams waited for Oppidan Avenue, which Level 2 West's Key 7 door reaches now.
    assert.equal(holdIn(state, 'explore_the_seams'), null);
    // Neva Neva and Ajaya Bliss are behind Door Key 9 doors (Nawiwa Wend, Subarna Spells), on streets still to be built.
    for (const id of [PURPLE, 'sparkly_of_interest_1', 'sparkly_of_interest_2', 'sparkly_of_interest_3', 'sparkly_of_interest_4', 'tend_to_your_community']) {
      const jobs = chainJobs(state, id);
      assert.ok(jobs.length > 0 && jobs.every(Boolean), id);
      const built = freshJobs();
      applyWorld(built, catalog, { built: Object.fromEntries(jobs.map((j) => [j, { at: 5 }])) });
      assert.equal(holdIn(built, id), null, `${id} opens once its ${jobs.length} projects stand`);
    }
  });

  it('To Xalanga, And Beyond: not held on a fresh world; the way is the subway to Onto Parada and the three roads opened from the start', () => {
    const needs = questPlaceNeeds(getQuestCatalog()[XALANGA], idx);
    assert.deepEqual(needs.map((n) => n.name), ['teleportation_point_in_xalanga', 'teleport_to_xalanga']);
    assert.equal(needs[0].streets.length, 40);
    assert.equal(holdIn(freshJobs(), XALANGA), null, 'not held on a fresh world');
    assert.deepEqual(Object.keys(catalog.jobs).filter((id) => catalog.jobs[id].builtFromStart), ['201', '206', '240', '524']);
    for (const id of ['201', '206', '240', '524']) assert.match(catalog.jobs[id].builtFromStart, /^Austin 2026-11-03/);
    const w = world(freshJobs());
    for (const label of ['Onto Parada', 'Konemaen Jaunt', 'Simo Steer', 'Kala Close', 'Shinso Ello', 'Yellow Yawning', 'Hazy Gate 3']) {
      const t = Object.keys(index.streets).find((k) => index.streets[k].label === label);
      assert.ok(w.reach.has(t) && !w.shut.has(t), `${label} is open and reached`);
    }
    // Without the three roads only Level 2 West's Key 7 door is left; with that door gone too it is held.
    const none = freshJobs();
    const shutAlso = new Set([...closedStreets(none, catalog, opts), ...['201', '206', '240'].map((id) => catalog.jobs[id].street)]);
    assert.equal(questHold(getQuestCatalog()[XALANGA], reachableStreets(streetGraph(graph, { closed: shutAlso }), { free, starts: [HOME] }), idx), null, 'the door still gets there');
    const noDoor = { ...graph, GHH1011JSO11ORS: graph.GHH1011JSO11ORS.filter((t) => t !== 'GDOHDJ84BST2UI2') };
    assert.ok(questHold(getQuestCatalog()[XALANGA], reachableStreets(streetGraph(noDoor, { closed: shutAlso }), { free, starts: [HOME] }), idx), 'held without them');
  });

  it('a quest that can happen anywhere, or on a street you reach, never waits', () => {
    const state = freshJobs();
    for (const id of ['croppery_harvest_and_sell_at_auction', 'herbalism_harvest_shuck_and_plant_herbs', 'jump_in_hole', 'meditativearts_maintain_energy_in_wintry_place']) {
      assert.equal(holdIn(state, id), null, id);
    }
  });

  it('each chain starts at a board you can stand at now, never one behind a closure', () => {
    const state = freshJobs();
    const w = world(state);
    for (const id of [PURPLE, 'sparkly_of_interest_1', 'sparkly_of_interest_2', 'sparkly_of_interest_3', 'sparkly_of_interest_4']) {
      const hold = holdIn(state, id);
      const chain = fewestClosures(streetGraph(graph, { closed: w.shut }), { free, starts: w.starts, targets: hold.streets, boards });
      assert.ok(w.reach.has(chain[0].board), `${id}: the first board is reachable now`);
      for (const step of chain) assert.ok(boards[step.street].includes(step.board), `${id}: built at its own board`);
    }
  });

  it('says why in plain words', () => {
    assert.equal(holdNote({ place: 'Xalanga' }, { building: 'Footlands Heath', board: 'Elysian Slope' }),
      'On hold: waiting for the road to Xalanga to be built. Start with Footlands Heath, at the project board on Elysian Slope.');
    assert.equal(holdNote({ place: 'Neva Neva' }), 'On hold: waiting for the road to Neva Neva to be built.');
    assert.doesNotMatch(holdNote({ place: 'X' }, { building: 'Y', board: 'Z' }), /—/);
  });
});

describe('offers wait, accepted quests hold and resume', () => {
  it('the familiar and NPCs do not offer a held quest, and do once it is reachable', () => {
    const qs = createQuestState();
    const ctx = { level: 20, xp: 50000, skills: ['teleportation_1'], learned: ['teleportation_1'], inv: {}, achievements: [], buffs: [], now: 10 };
    const offered = () => pendingQuestOffers(qs, { level: 20, xp: 50000 }, ctx).some((r) => r.classTsid === XALANGA);
    const state = freshJobs();
    setQuestHeldCheck((id) => Boolean(holdIn(state, id)));
    try {
      assert.equal(offered(), true, 'Teleportation I offers it on a fresh world: Xalanga is reachable');
      // Where it would wait (a check that holds it), it is not offered.
      setQuestHeldCheck((id) => id === XALANGA);
      assert.equal(offered(), false);
      assert.equal(pendingQuestOffers(qs, { level: 20, xp: 50000 }, { ...ctx, questHeld: () => false }).some((r) => r.classTsid === XALANGA), true, 'a caller can answer itself');
      // NPC offers (npcQuestOffers) go through the same eligibleTrigger, so they ask the same check.
      const src = read('js/quest-offers.js');
      const at = src.indexOf('function eligibleTrigger(');
      assert.ok(src.indexOf('if ((ctx.questHeld || questHeldCheck)?.(def.classTsid)) return null;', at) > at);
      assert.ok(src.indexOf('eligibleTrigger(def, questState, pc, npcCtx, { npc: true })') > 0);
    } finally {
      setQuestHeldCheck(null);
    }
  });

  it('an accepted quest is held on load with its progress, and resumes when its road opens', () => {
    const qs = createQuestState();
    assert.equal(acceptOffer(qs, PURPLE, { inv: {}, now: 1 }).ok, true);
    qs.active[PURPLE].progress.purple_journey_munch = 1;
    const saved = JSON.parse(JSON.stringify(qs));
    const state = normalizeStreetJobState(JSON.parse(JSON.stringify(freshJobs())));
    assert.ok(holdIn(state, PURPLE), 'held on load');
    assert.deepEqual(qs, saved, 'nothing about the quest changes');
    applyWorld(state, catalog, { built: Object.fromEntries(chainJobs(state, PURPLE).map((j) => [j, { at: 9 }])) });
    assert.equal(holdIn(state, PURPLE), null, 'resumes');
    assert.equal(qs.active[PURPLE].progress.purple_journey_munch, 1, 'progress kept');
  });

  it('a street you have stood on counts (grandfathered, ticket 50): an old character is not held', () => {
    const state = freshJobs();
    state.grandfathered.push(Object.keys(index.streets).find((t) => index.streets[t].label === 'Neva Neva'));
    assert.equal(holdIn(state, NEVA), null);
  });
});

describe('the game asks the street projects (no stored flag)', () => {
  it('street-jobs-feature answers questHold from the roads as they stand, cached by the roads', async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(read(String(url).split('?')[0])) });
    try {
      const engine = { mode: 'solo', streetTsid: HOME, param: () => null, setData() {}, save() {}, updateHud() {} };
      streetJobsFeature.init(engine);
      streetJobsFeature.restore({}, engine);
      let hold = null;
      for (let i = 0; i < 200 && !hold; i += 1) {
        hold = streetJobsFeature.questHold(PURPLE, engine);
        if (!hold) await new Promise((r) => setTimeout(r, 10));
      }
      assert.ok(hold, 'held on a fresh world');
      assert.equal(hold.place, 'Aranna');
      assert.match(hold.note, /^On hold: waiting for the road to Aranna to be built\. Start with .+, at the project board on .+\.$/);
      assert.equal(streetJobsFeature.questHold(PURPLE, engine), hold, 'cached while the roads stand');
      assert.equal(streetJobsFeature.questHold(XALANGA, engine), null, 'Xalanga is reachable');
      assert.equal(streetJobsFeature.questHold('croppery_harvest_and_sell_at_auction', engine), null);
      assert.match(streetJobsFeature.questHold(NEVA, engine).note, /^On hold: waiting for the road to Neva Neva to be built\. Start with .+, at the project board on .+\.$/, 'its Door Key 9 door stands on a street still to be built');
      // The save keeps no hold: the slice is the street projects' own.
      assert.equal(JSON.stringify(streetJobsFeature.save()).includes('hold'), false);
      // A road opens (a saved world where the chain stands): the hold goes, on load.
      const built = freshJobs();
      applyWorld(built, catalog, { built: Object.fromEntries(chainJobs(built, PURPLE).map((j) => [j, { at: 7 }])) });
      streetJobsFeature.restore(built, engine);
      assert.equal(streetJobsFeature.questHold(PURPLE, engine), null);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it('game.js shows the note on the card, and keeps held quests off the tracker and the pins', () => {
    const game = read('game.js');
    assert.match(game, /const hold = p\.active \? questHoldOf\(p\.def\.classTsid\) : null;/);
    assert.match(game, /note\.className = 'q-hold';\n\s+note\.textContent = hold\.note;/);
    assert.match(game, /\.filter\(\(row\) => !holds\.includes\(row\.classTsid\)\)\.slice\(0, 2\)/);
    assert.match(game, /if \(!p\?\.active \|\| questHoldOf\(classTsid\)\) return null;/);
    const sheet = read('js/ui/quest-sheet.js');
    assert.match(sheet, /h\.textContent = `On hold: waiting for the road to \$\{card\.dataset\.questHold\}`;/);
    assert.match(read('style.css'), /\[data-ui="modern"\] #quest \.qc-step\.qc-hold/);
    assert.match(read('css/classic.css'), /\.qc-head \.qc-step\.qc-hold/);
    assert.match(read('js/features/quest-offers-feature.js'), /setQuestHeldCheck\(\(id\) => Boolean\(engine\.query\?\.\('questHold', id, engine\)\)\);/);
  });
});
