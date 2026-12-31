/**
 * Regression tests for Dec 30 chat bug fixes (quests + subway):
 * 1. "The World Through Ur Eyes" pre-quest TP script gives must not poison credit
 * 2. acceptOffer restarting a repeatable quest must keep it in questState.completed
 * 3. Subway stations in Map Find (finder.json) and Map street search (offMapStreet)
 * 4. Aranna Scramble (rannacramble) quest copy matches its 3 real requirements (no em/en dashes)
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { loadContentCatalogsFromDir, getQuestCatalog } from '../public/js/content-catalogs.js?v=4993c844';
import { createQuestState, listQuestLog } from '../public/js/quests.js?v=e4b82ce2';
import {
  acceptOffer,
  ensureQuestOfferState,
  npcQuestOffers,
  questStatus,
  releaseFailedQuest,
  routeQuestEvent,
  turnInQuest,
} from '../public/js/quest-offers.js?v=ec5f0ce4';
import { questOffersFeature } from '../public/js/features/quest-offers-feature.js?v=a6746f93';
import { SUBWAY_LINE } from '../public/js/subway-line.js?v=d74b3ee0';
import {
  listHubsFromIndex,
  mapSearchStreets,
  offMapStreet,
  pickMapSpot,
  subwayStationMapStreet,
} from '../public/js/map-graph.js?v=241f5540';
import { searchFinder } from '../public/js/finder.js?v=70fd6930';

const ROOT = join(import.meta.dirname, '..');
const PUB = join(ROOT, 'public');
const readJson = (rel) => JSON.parse(readFileSync(join(PUB, rel), 'utf8'));

before(async () => {
  await loadContentCatalogsFromDir(join(PUB, 'assets/content'));
});

let featureImportSeq = 0;
async function freshQuestsMpFeature() {
  featureImportSeq += 1;
  const mod = await import(`../public/js/features/quests-mp-feature.js?v=dec30-test-${featureImportSeq}`);
  return mod.questsMpFeature;
}

function fakeMpEngine(feature, seed = undefined) {
  const listeners = new Map();
  const client = {
    me: { id: 1, name: 'Ada' },
    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    send() { return true; },
  };
  const engine = {
    mode: 'multiplayer',
    started: true,
    inv: {},
    pc: { xp: 0, level: 20, currants: 0, mood: 10, energy: 10, giantFavor: {} },
    questState: createQuestState(),
    learnedSkills: [],
    unlockedAchievements: [],
    streetTsid: 'LA5101HF7F429V',
    street: { label: 'Somewhere', hubId: '' },
    inScene: () => false,
    activeBuffIds: () => [],
    query(name, ...args) {
      if (name === 'realtimeClient') return client;
      if (name === 'questsMpContext') return feature.questsMpContext(...args);
      return null;
    },
    achievement(counter, amount = 1, detail) {
      questOffersFeature.onEvent(counter, amount, engine);
      feature.onEvent(counter, amount, engine, detail);
    },
    award() {},
    pushActivity() {},
    playSound() {},
    refreshPack() {},
    updateHud() {},
    save() {},
    toast() {},
    setData() {},
    param: () => null,
    busy: () => true,
  };
  feature.restore(seed, engine);
  feature.onTick(16, Date.now(), engine);
  return engine;
}

describe('1. "The World Through Ur Eyes" pre-quest TP script poisoning', () => {
  const TP_QUEST = 'teleportation_make_and_hand_out_tp_scripts';

  it('does not poison credit when giving TP scripts before accepting the quest, and deduplicates per receiver while active', async () => {
    const feature = await freshQuestsMpFeature();
    const engine = fakeMpEngine(feature);

    // Give scripts before accepting the quest
    engine.achievement('items_given:teleportation_script', 1, { to: 7 });
    engine.achievement('items_given:teleportation_script_imbued', 1, { to: 8 });

    assert.equal(acceptOffer(engine.questState, TP_QUEST, {}).ok, true);

    // Giving to player 7 during the quest must count once, not be blocked by pre-quest give
    engine.achievement('items_given:teleportation_script', 1, { to: 7 });
    assert.equal(engine.questState.active[TP_QUEST].progress.give_teleportation_script, 1);

    // Giving again to player 7 (plain or imbued) during the same active run must not double-count
    engine.achievement('items_given:teleportation_script', 1, { to: 7 });
    engine.achievement('items_given:teleportation_script_imbued', 1, { to: 7 });
    assert.equal(engine.questState.active[TP_QUEST].progress.give_teleportation_script, 1);

    // Giving to players 8 and 9 finishes the requirement (3/3)
    engine.achievement('items_given:teleportation_script_imbued', 1, { to: 8 });
    engine.achievement('items_given:teleportation_script', 1, { to: 9 });
    assert.equal(engine.questState.active[TP_QUEST].progress.give_teleportation_script, 3);
  });

  it('also heals saves that already recorded pre-quest scriptsGiven before this fix', async () => {
    const feature = await freshQuestsMpFeature();
    const engine = fakeMpEngine(feature, { scriptsGiven: ['7', '8'] });

    assert.equal(acceptOffer(engine.questState, TP_QUEST, {}).ok, true);
    engine.achievement('items_given:teleportation_script', 1, { to: 7 });
    assert.equal(engine.questState.active[TP_QUEST].progress.give_teleportation_script, 1);
  });
});

describe('2. acceptOffer preserves questState.completed on repeatable quests', () => {
  it('keeps repeatable quest in completed across accept, mid-run save, failed release, and repeat turn-in', () => {
    const qs = createQuestState();
    qs.completed.push('de_embiggenify_part2', 'find_shiny_intrinsic_object');
    qs.doneAt = { find_shiny_intrinsic_object: 1000 };

    const accepted = acceptOffer(qs, 'find_shiny_intrinsic_object', { now: 2000 });
    assert.equal(accepted.ok, true);
    assert.equal(accepted.reason, 'repeat');
    assert.ok(qs.completed.includes('find_shiny_intrinsic_object'), 'completed stays intact while repeat is active');
    assert.equal(qs.completed.length, 2);
    assert.equal(questStatus(qs, 'find_shiny_intrinsic_object'), 'active');
    assert.equal(ensureQuestOfferState(qs).repeats.find_shiny_intrinsic_object, 1);

    // Calling acceptOffer again while active returns already_active without losing completed or inflating repeats
    const dup = acceptOffer(qs, 'find_shiny_intrinsic_object', { now: 2500 });
    assert.equal(dup.ok, false);
    assert.equal(dup.reason, 'already_active');
    assert.equal(qs.completed.length, 2);
    assert.equal(ensureQuestOfferState(qs).repeats.find_shiny_intrinsic_object, 1);

    // Quest log lists the running repeat once, as active
    const rows = listQuestLog(qs).filter((r) => r.def.classTsid === 'find_shiny_intrinsic_object');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].status, 'active');

    // Completing the repeat updates doneAt without duplicating completed
    const inv = { small_worthless: 3 };
    routeQuestEvent(qs, 'cheese_very_stinky:poke', 3, { inv });
    const done = turnInQuest(qs, 'find_shiny_intrinsic_object', { xp: 0, currants: 0, energy: 50, mood: 50, giantFavor: {} }, { inv, now: 5000 });
    assert.equal(done.ok, true);
    assert.equal(qs.completed.filter((id) => id === 'find_shiny_intrinsic_object').length, 1);
    assert.ok(qs.doneAt.find_shiny_intrinsic_object > 1000, 'doneAt advanced on repeat turn-in');
    assert.equal(questStatus(qs, 'find_shiny_intrinsic_object'), 'done');
  });

  it('keeps permanent completed total intact when a reminisce repeat fails and is released back to its giver', () => {
    const qs = {
      active: {},
      completed: ['blue_and_white_part1', 'winter_walk', 'blue_and_white_part2', 'winter_walk_part2', 'an_autumn_day', 'an_autumn_day_part2'],
    };
    const beforeCount = qs.completed.length;
    const ctx = { level: 60, customPrereq: () => true, includeCustom: true, now: 10_000 };

    assert.equal(acceptOffer(qs, 'an_autumn_day_part2', ctx).ok, true);
    assert.equal(qs.completed.length, beforeCount);
    assert.equal(questStatus(qs, 'an_autumn_day_part2'), 'active');

    ensureQuestOfferState(qs).failed.an_autumn_day_part2 = 11_000;
    assert.equal(releaseFailedQuest(qs, 'an_autumn_day_part2', 11_000), true);
    assert.equal(qs.completed.length, beforeCount, 'permanent quest total never drops on abandon/fail');
    assert.ok(qs.completed.includes('an_autumn_day_part2'));
    assert.equal(questStatus(qs, 'an_autumn_day_part2'), 'done');

    // Street spirit still offers the repeat again
    const offered = npcQuestOffers(qs, 'street_spirit_groddle', { level: 60 }, ctx).offered.map((c) => c.classTsid);
    assert.ok(offered.includes('an_autumn_day_part2'));
  });
});

describe('3. Subway stations in Map Find and Map street search', () => {
  const finder = readJson('assets/content/finder.json');
  const streetIndex = readJson('assets/streets/index.json');
  const mapIndex = readJson('assets/maps/index.json');
  const mapPlaces = readJson('assets/content/map-places.json');

  it('ships Subway Station in finder.json with all 12 surface streets and a verified icon', () => {
    const thing = finder.things.find((t) => t.id === 'subway_station');
    assert.ok(thing, 'subway_station present in finder.json');
    assert.equal(thing.name, 'Subway Station');
    assert.equal(thing.streets.length, 12);
    assert.ok(existsSync(join(PUB, thing.icon)), `icon exists: ${thing.icon}`);

    const expectedSurface = new Set(SUBWAY_LINE.stations.map((s) => s.surfaceStreetTsid));
    const actualSurface = new Set(thing.streets.map(([tsid]) => tsid));
    assert.deepEqual(actualSurface, expectedSurface);

    for (const q of ['subway', 'subway station', 'train', 'transit']) {
      const { hits } = searchFinder(finder, q);
      assert.ok(hits.some((h) => h.id === 'subway_station'), `searchFinder("${q}") finds subway_station`);
    }
  });

  it('maps all 12 underground subway station TSIDs via offMapStreet and lists them in mapSearchStreets', () => {
    for (const st of SUBWAY_LINE.stations) {
      const want = { tsid: st.surfaceStreetTsid, hubId: String(st.surfaceHubId) };
      assert.deepEqual(subwayStationMapStreet(st.streetTsid), want, st.label);
      assert.deepEqual(subwayStationMapStreet(st.tsid), want, `${st.label} (L-tsid)`);
      assert.deepEqual(offMapStreet(st.streetTsid), want, `offMapStreet(${st.streetTsid})`);
      assert.deepEqual(offMapStreet(st.tsid), want, `offMapStreet(${st.tsid})`);
    }

    const hubs = listHubsFromIndex(mapIndex);
    const rows = mapSearchStreets(streetIndex.streets, hubs, { drawn: mapPlaces.drawn });
    const gfj = rows.find((r) => r.label === 'GFJ Subway Station');
    assert.deepEqual(gfj, { value: 'street:56:GCRC6VC9MAO1Q7F', label: 'GFJ Subway Station', hint: 'Groddle Forest' });

    for (const st of SUBWAY_LINE.stations) {
      const row = rows.find((r) => r.value === `street:${st.surfaceHubId}:${st.streetTsid}`);
      assert.ok(row, `mapSearchStreets includes ${st.label}`);
      assert.match(row.label, /Subway Station/i);
    }

    // pickMapSpot stands a player inside a subway station on its drawn surface street
    const gfjStation = SUBWAY_LINE.stations[0];
    const spot = pickMapSpot(
      [{ tsid: gfjStation.streetTsid, hubId: gfjStation.hubId }],
      (h) => Boolean(mapPlaces.drawn[h]),
      (h, t) => Boolean(mapPlaces.drawn[h]?.includes(t)),
    );
    assert.deepEqual(spot, { tsid: gfjStation.surfaceStreetTsid, hubId: '56', onMap: true });
  });
});

describe('4. Aranna Scramble (rannacramble) copy matches real requirements', () => {
  it('describes only the 3 tracked requirements without unimplemented tasks, timer claims, or em/en dashes', () => {
    const q = getQuestCatalog().rannacramble;
    assert.ok(q, 'rannacramble in quest catalog');
    assert.deepEqual(
      q.requirements.map((r) => [r.name, r.num]),
      [
        ['butterflies_milked', 11],
        ['meats_collected_from_pigs', 7],
        ['trees_watered', 17],
      ],
    );
    assert.equal(q.timer, undefined);

    for (const field of ['desc', 'offer', 'completion']) {
      assert.doesNotMatch(q[field], /[—–]/, `${field} has no em/en dashes`);
      assert.doesNotMatch(q[field], /chicken|super harvest|incubat|seasoned egg|game day/i, `${field} has no phantom tasks or timer`);
    }
    assert.match(q.desc, /<a href="event:location\|101">Aranna<\/a>/);
    assert.match(q.desc, /7 piggies/i);
    assert.match(q.desc, /11 Butterflies/i);
    assert.match(q.desc, /water 17 trees/i);
  });
});
