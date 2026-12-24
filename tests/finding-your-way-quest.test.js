/**
 * Finding Your Way (ours; Austin 2026-12-19, Explainer dec-19-quests-for-finished-features call 1, A, held until
 * the Resource Finder left the Testers' Lab): a quest the Magic Rock offers on the streets, teaching the Map's
 * Find (js/finding-your-way-quest.js, features/finding-your-way-feature.js, hooks in features/finder-feature.js).
 * Run: node --test tests/finding-your-way-quest.test.js
 */
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FINDING_YOUR_WAY_DEF,
  FINDING_YOUR_WAY_EVENTS,
  FINDING_YOUR_WAY_QUEST,
  FYW_ORDER,
  emptyTrack,
  eventUsesThing,
  findingYourWayAct,
  findingYourWayArrive,
  findingYourWayGather,
  findingYourWayToOffer,
  normalizeTrack,
  stepReady,
  withFindingYourWayQuest,
} from '../public/js/finding-your-way-quest.js?v=b27acff8';
import {
  findingYourWayFeature as feature,
  findingYourWayTrack,
  resetFindingYourWay,
} from '../public/js/features/finding-your-way-feature.js?v=76b0cf2e';
import { QUEST_SCHEDULE, questOpensAt } from '../public/js/quest-schedule.js?v=952459e0';
// The hashed URL quest-offers.js reads its catalog through (as tests/make-it-yours-quest.test.js).
import { getQuestCatalog, loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=c3bb4858';
import { createQuestState } from '../public/js/quests.js?v=24aee4df';
import { acceptOffer, classifyQuests, routeQuestEvent, turnInQuest } from '../public/js/quest-offers.js?v=e216de28';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const FINDER = readFileSync(join(PUBLIC, 'js/features/finder-feature.js'), 'utf8');
const FEATURE = readFileSync(join(PUBLIC, 'js/features/finding-your-way-feature.js'), 'utf8');

const Q = FINDING_YOUR_WAY_QUEST;
const E = FINDING_YOUR_WAY_EVENTS;
const OPEN_NOW = questOpensAt(Q) + 1;
// Two real streets: one with Metal Rocks, and another (finder.json rock_metal_1).
const ROCKS = 'GA510OD56BH2CBJ';
const OTHER = 'GA51AB6PCBH2A2V';
const START = 'GA5809MJM7T2N18';

before(async () => {
  await loadContentCatalogsFromDir(join(PUBLIC, 'assets/content'));
  // Until js/content-catalogs.js registers it (the lead's line), put it in the loaded catalog the same way.
  const cat = getQuestCatalog();
  if (!cat[Q]) cat[Q] = JSON.parse(JSON.stringify(FINDING_YOUR_WAY_DEF));
});

const running = () => {
  const qs = createQuestState();
  assert.equal(acceptOffer(qs, Q, { inv: {} }).ok, true);
  return qs;
};
/** Count steps as the feature does (engine.achievement routed to the quest). */
const apply = (qs, steps) => {
  for (const key of steps) routeQuestEvent(qs, E[key], 1, { inv: {} });
};
const done = (qs) => FYW_ORDER.filter((k) => Number(qs.active?.[Q]?.progress?.[E[k]]) >= 1);

describe('the quest', () => {
  it('is ours and custom (the familiar path never offers it), not repeatable, five flags in order', () => {
    const def = FINDING_YOUR_WAY_DEF;
    assert.equal(def.classTsid, Q);
    assert.equal(def.ours, true);
    assert.equal(def.custom, true);
    assert.equal(def.isRepeatable, false);
    assert.deepEqual(def.requirements.map((r) => r.name), FYW_ORDER.map((k) => E[k]));
    for (const r of def.requirements) assert.equal(r.type, 'flag');
    assert.ok(classifyQuests(getQuestCatalog()).custom.some((r) => r.classTsid === Q));
  });

  it('words plain, no dashes; Glitch\'s tutorial_reinforcement rewards, no currants or items', () => {
    const def = FINDING_YOUR_WAY_DEF;
    const text = [def.title, def.desc, def.offer, def.completion, def.acceptLabel, ...def.requirements.map((r) => r.desc)].join(' ');
    assert.doesNotMatch(text, /[–—]/);
    assert.doesNotMatch(text.replace(/<split[^>]*>/g, ''), / - /);
    assert.match(def.offer, /Find/);
    assert.match(def.offer, /Set as Destination/);
    assert.match(def.offer, /Teleport Here/);
    assert.deepEqual({ ...def.rewards }, { xp: 150, mood: 30, energy: 20 });
  });

  it('merges into a catalog once', () => {
    const once = withFindingYourWayQuest({ other: { title: 'x' } });
    assert.equal(once[Q].title, 'Finding Your Way');
    assert.equal(withFindingYourWayQuest(once), once);
  });

  it('opens on 2027-01-25 at 20:00 UTC, two weeks after A Day\'s Work', () => {
    assert.equal(QUEST_SCHEDULE[Q], '2027-01-25');
    assert.equal(questOpensAt(Q), Date.UTC(2027, 0, 25, 20, 0, 0));
    assert.equal(questOpensAt(Q) - questOpensAt('daily_mechanics'), 14 * 86_400_000);
  });
});

describe('the offer', () => {
  it('on an open street only, once its date has come, never while taken or done', () => {
    const qs = createQuestState();
    assert.equal(findingYourWayToOffer(qs, { onStreet: true, now: OPEN_NOW }), Q);
    assert.equal(findingYourWayToOffer(qs, { onStreet: false, now: OPEN_NOW }), null);
    assert.equal(findingYourWayToOffer(qs, { onStreet: true, now: OPEN_NOW - 2 }), null, 'before its date');
    acceptOffer(qs, Q, { inv: {} });
    assert.equal(findingYourWayToOffer(qs, { onStreet: true, now: OPEN_NOW }), null, 'while it runs');
  });
});

describe('the steps, in order, each only after the game did it', () => {
  it('nothing counts before the quest is taken', () => {
    const qs = createQuestState();
    assert.deepEqual(findingYourWayAct(qs, emptyTrack(), 'search', { thingId: 'rock_metal_1' }).steps, []);
  });

  it('search, pick, route, arrive, gather', () => {
    const qs = running();
    let t = emptyTrack();
    // A pick or a route before a search counts nothing.
    let r = findingYourWayAct(qs, t, 'pick', { thingId: 'rock_metal_1', tsid: ROCKS });
    assert.deepEqual(r.steps, []);
    r = findingYourWayAct(qs, r.track, 'search', { thingId: 'rock_metal_1' });
    assert.deepEqual(r.steps, ['search']);
    apply(qs, r.steps);
    // A route before a pick counts nothing; a pick for another thing counts nothing.
    assert.deepEqual(findingYourWayAct(qs, r.track, 'route', { thingId: 'rock_metal_1', tsid: ROCKS }).steps, []);
    assert.deepEqual(findingYourWayAct(qs, r.track, 'pick', { thingId: 'rock_beryl_1', tsid: ROCKS }).steps, []);
    r = findingYourWayAct(qs, r.track, 'pick', { thingId: 'rock_metal_1', tsid: ROCKS });
    assert.deepEqual(r.steps, ['pick']);
    apply(qs, r.steps);
    // A route to a street other than the one picked counts nothing.
    assert.deepEqual(findingYourWayAct(qs, r.track, 'route', { thingId: 'rock_metal_1', tsid: OTHER }).steps, []);
    r = findingYourWayAct(qs, r.track, 'route', { thingId: 'rock_metal_1', tsid: ROCKS });
    assert.deepEqual(r.steps, ['go']);
    apply(qs, r.steps);
    t = r.track;
    // Standing somewhere else is not arriving; the street the route set is (an L id is the same street).
    assert.deepEqual(findingYourWayArrive(qs, t, START).steps, []);
    // Harvesting before arriving counts nothing.
    assert.deepEqual(findingYourWayGather(qs, t, 'rock_metal_1:mine', ROCKS), []);
    r = findingYourWayArrive(qs, t, `L${ROCKS.slice(1)}`);
    assert.deepEqual(r.steps, ['arrive']);
    apply(qs, r.steps);
    t = r.track;
    // Another thing, or the right thing on another street, is not it.
    assert.deepEqual(findingYourWayGather(qs, t, 'rock_beryl_1:mine', ROCKS), []);
    assert.deepEqual(findingYourWayGather(qs, t, 'rock_metal_1:mine', OTHER), []);
    const g = findingYourWayGather(qs, t, 'nodes_mined:metal_rock', ROCKS);
    assert.deepEqual(g, ['gather']);
    const res = routeQuestEvent(qs, E.gather, 1, { inv: {} });
    assert.equal(res.completable[0]?.classTsid, Q);
    assert.equal(res.completable[0].turnIn, 'auto');
  });

  it('the Nearest button picks and routes at once; Teleport Here counts as going', () => {
    const qs = running();
    let r = findingYourWayAct(qs, emptyTrack(), 'search', { thingId: 'npc_piggy' });
    apply(qs, r.steps);
    const p = findingYourWayAct(qs, r.track, 'pick', { thingId: 'npc_piggy', tsid: ROCKS });
    apply(qs, p.steps);
    r = findingYourWayAct(qs, p.track, 'teleport', { thingId: 'npc_piggy', tsid: ROCKS });
    assert.deepEqual(r.steps, ['go']);
    assert.deepEqual(done(qs), ['search', 'pick']);
  });

  it('a step already set counts once; a new search keeps the streets already set', () => {
    const qs = running();
    let r = findingYourWayAct(qs, emptyTrack(), 'search', { thingId: 'rock_metal_1' });
    apply(qs, r.steps);
    r = findingYourWayAct(qs, r.track, 'search', { thingId: 'rock_metal_1' });
    assert.deepEqual(r.steps, [], 'search again: already set');
    r = findingYourWayAct(qs, r.track, 'pick', { thingId: 'rock_metal_1', tsid: ROCKS });
    apply(qs, r.steps);
    r = findingYourWayAct(qs, r.track, 'route', { thingId: 'rock_metal_1', tsid: ROCKS });
    apply(qs, r.steps);
    r = findingYourWayAct(qs, r.track, 'search', { thingId: 'trant_bean' });
    assert.deepEqual(r.track.targets, [{ thing: 'rock_metal_1', tsid: ROCKS }]);
    const a = findingYourWayArrive(qs, r.track, ROCKS);
    assert.deepEqual(a.steps, ['arrive']);
    assert.equal(a.track.at.thing, 'rock_metal_1', 'there, it is still the rock you went for');
  });

  it('stepReady follows the order', () => {
    const qs = running();
    assert.equal(stepReady(qs, 'search'), true);
    assert.equal(stepReady(qs, 'pick'), false);
    assert.equal(stepReady(qs, 'gather'), false);
    assert.equal(stepReady(qs, 'nope'), false);
  });
});

describe('what using a thing means', () => {
  it('the Finder\'s own harvest events, a donation at that Giant\'s shrine, a vendor sale', () => {
    assert.equal(eventUsesThing('rock_metal_1', 'rock_metal_2:mine'), true);
    assert.equal(eventUsesThing('trant_bean', 'trants_harvested:trant_bean'), true);
    assert.equal(eventUsesThing('npc_chicken', 'npc_chicken:squeeze'), true);
    assert.equal(eventUsesThing('community_garden', 'garden_harvest:onion'), true);
    assert.equal(eventUsesThing('shrine_ti', 'shrines_donated:ti'), true);
    assert.equal(eventUsesThing('shrine_ti', 'shrines_donated:lem'), false);
    assert.equal(eventUsesThing('vendor_hardware', 'vendor_bought:hatchet'), true);
    assert.equal(eventUsesThing('vendor_hardware', 'vendor_sold:hatchet'), true);
    assert.equal(eventUsesThing('trant_bean', 'trants_harvested:trant_fruit'), false);
    assert.equal(eventUsesThing('rock_metal_1', 'map_destination_reached'), false);
    assert.equal(eventUsesThing('', 'rock_metal_1:mine'), false);
  });

  it('a saved way is made safe', () => {
    const t = normalizeTrack({ thing: 'rock_metal_1', picked: 'LA510OD56BH2CBJ', targets: [{ thing: 'x', tsid: '<b>' }, { thing: 'rock_metal_1', tsid: ROCKS }, 'junk'], at: { thing: 'Bad Id', tsid: ROCKS } });
    assert.deepEqual(t, { thing: 'rock_metal_1', picked: ROCKS, targets: [{ thing: 'rock_metal_1', tsid: ROCKS }], at: null });
    assert.deepEqual(normalizeTrack('nope'), emptyTrack());
  });
});

/** A small engine: the street, the quest state, the quest card, and achievement routed to the quest. */
function fakeEngine({ qs = createQuestState(), street = START, params = {} } = {}) {
  const eng = {
    mode: 'solo',
    started: true,
    questState: qs,
    streetTsid: street,
    seen: [],
    cards: [],
    dialogOpen: false,
    held: false,
    home: null,
    scene: false,
    param: (k) => params[k] ?? null,
    inScene: () => eng.scene,
    homeContext: () => eng.home,
    questOffersHeld: () => eng.held,
    questDialogueOpen: () => eng.dialogOpen,
    offerQuestDialogue: (card) => { eng.cards.push(card); eng.dialogOpen = true; },
    achievement: (name, n) => { eng.seen.push(name); routeQuestEvent(qs, name, n, { inv: {} }); },
    save() {},
    setData() {},
    pushActivity() {},
    updateHud() {},
    playSound() {},
  };
  return eng;
}

describe('the feature', () => {
  let realNow;
  let clock = 0;
  before(() => { realNow = performance.now; performance.now = () => clock; });
  after(() => { performance.now = realNow; });
  beforeEach(() => { resetFindingYourWay(); clock = 1_000_000; });
  const tick = (eng, ms = 300) => { clock += ms; feature.onTick(ms, Date.now(), eng); };

  it('the Magic Rock offers it on a quiet street after 20 s, with the quest card; accept takes it', (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: OPEN_NOW });
    const eng = fakeEngine();
    feature.init(eng);
    tick(eng);
    assert.equal(eng.cards.length, 0, 'not at once');
    tick(eng, 21_000);
    tick(eng);
    assert.equal(eng.cards.length, 1);
    assert.equal(eng.cards[0].kicker, 'Magic Rock');
    assert.equal(eng.cards[0].title, 'Finding Your Way');
    eng.cards[0].onAccept();
    assert.ok(eng.questState.active[Q]);
  });

  it('a card that waits behind another (held, an award) still takes its yes when it shows', (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: OPEN_NOW });
    const eng = fakeEngine({ params: { questdemo: Q } });
    eng.offerQuestDialogue = (card) => { eng.cards.push(card); }; // held: not up yet
    feature.init(eng);
    tick(eng); tick(eng, 25_000); tick(eng);
    assert.equal(eng.cards.length, 1);
    tick(eng, 5_000); tick(eng);
    assert.equal(eng.cards.length, 1, 'not asked twice while it waits');
    eng.dialogOpen = true;
    tick(eng);
    eng.cards[0].onAccept();
    assert.ok(eng.questState.active[Q], 'taken');
  });

  it('no offer in a home, a scene, on Gentle Island, during the tutorial, or with questoffer=off', (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: OPEN_NOW });
    const cases = [
      (e) => { e.home = { inHome: true, owned: true }; },
      (e) => { e.scene = true; },
      (e) => { e.streetTsid = 'GA952QGCH3D31E2'; },
      (e) => { e.held = true; },
      (e) => { e.streetTsid = 'NEWXP_CLOUDS'; },
    ];
    for (const set of cases) {
      resetFindingYourWay();
      const eng = fakeEngine();
      set(eng);
      feature.init(eng);
      tick(eng); tick(eng, 25_000); tick(eng);
      assert.equal(eng.cards.length, 0);
    }
    resetFindingYourWay();
    const off = fakeEngine({ params: { questoffer: 'off' } });
    feature.init(off);
    tick(off); tick(off, 25_000); tick(off);
    assert.equal(off.cards.length, 0);
  });

  it('a whole run through the hooks: the Find, the street, the harvest; it pays once', () => {
    const qs = running();
    const eng = fakeEngine({ qs });
    feature.init(eng);
    // Not running acts are ignored and answer null.
    assert.equal(feature.findingYourWayDid('search', { thingId: 'rock_metal_1' }, eng), null);
    feature.findingYourWayDid('pick', { thingId: 'rock_metal_1', tsid: ROCKS }, eng);
    feature.findingYourWayDid('route', { thingId: 'rock_metal_1', tsid: ROCKS }, eng);
    assert.deepEqual(eng.seen, [E.search, E.pick, E.go]);
    // A harvest on the way counts nothing.
    feature.onEvent('rock_metal_1:mine', 1, eng);
    tick(eng);
    assert.deepEqual(done(qs), ['search', 'pick', 'go']);
    // The way survives a reload (the feature's save slice).
    const slice = JSON.parse(JSON.stringify(feature.save()));
    resetFindingYourWay();
    feature.restore(slice, eng);
    assert.deepEqual(findingYourWayTrack().targets, [{ thing: 'rock_metal_1', tsid: ROCKS }]);
    eng.streetTsid = ROCKS;
    tick(eng);
    assert.deepEqual(done(qs), ['search', 'pick', 'go', 'arrive']);
    feature.onEvent('trants_harvested:trant_bean', 1, eng);
    assert.equal(done(qs).length, 4, 'not the thing you came for');
    feature.onEvent('nodes_mined:metal_rock', 1, eng);
    assert.deepEqual(eng.seen, [E.search, E.pick, E.go, E.arrive, E.gather]);
    const pc = { xp: 0, imagination: 0, mood: 10, energy: 10, giantFavor: {} };
    assert.equal(turnInQuest(qs, Q, pc, { inv: {} }).ok, true);
    assert.equal(pc.xp, 150);
    assert.equal(turnInQuest(qs, Q, pc, { inv: {} }).ok, false, 'a second turn-in pays nothing');
    assert.equal(acceptOffer(qs, Q, { inv: {} }).reason, 'already_completed');
    feature.onEvent('nodes_mined:metal_rock', 1, eng);
    assert.equal(eng.seen.length, 5, 'nothing after it is done');
    tick(eng);
    assert.deepEqual(findingYourWayTrack(), emptyTrack(), 'a finished quest forgets its way');
  });

  it('its QA levers are the QA gate\'s; it answers null so no other feature is hidden', () => {
    assert.match(FEATURE, /qaHandlesAllowed\(\)/);
    assert.match(FEATURE, /engine\.param\?\.\('questoffer'\) === 'off'/);
    assert.match(FEATURE, /findingYourWayDid\(act, info = \{\}, engine\) \{[\s\S]{0,400}return null;\s*\},/);
  });
});

describe('the hooks in finder-feature (counted only after the Find did it)', () => {
  it('a thing chosen, a row, a pin or Nearest picked, a route or stop the Map took, a teleport that launched', () => {
    assert.match(FINDER, /function selectFinderThing\(engine, thingId\) \{[\s\S]{0,900}engine\.query\?\.\('findingYourWayDid', 'search', \{ thingId \}, engine\);/);
    assert.match(FINDER, /pickedTsid = isPicked \? null : row\.tsid;[\s\S]{0,200}if \(pickedTsid\) engine\.query\?\.\('findingYourWayDid', 'pick', \{ thingId: th\.id, tsid: pickedTsid \}, engine\);/);
    assert.match(FINDER, /pickedTsid = row\.tsid;[\s\S]{0,120}engine\.query\?\.\('findingYourWayDid', 'pick', \{ thingId: ranked\.thing\.id, tsid: row\.tsid \}, engine\);/);
    assert.match(FINDER, /pickedTsid = ranked\.nearest\.tsid;[\s\S]{0,200}engine\.query\?\.\('findingYourWayDid', 'pick', \{ thingId: th\.id, tsid: pickedTsid \}, engine\);\s*setDestinationForRow/);
    assert.match(FINDER, /const res = engine\.query\?\.\('mapRoute', 'set',[^\n]*\n[^\n]*\n\s*if \(res\?\.ok === true && !isBoard\) engine\.query\?\.\('findingYourWayDid', 'route', \{ thingId: thing\.id, tsid: destTsid \}, engine\);/);
    assert.match(FINDER, /const res = engine\.query\?\.\('mapRoute', 'addStop',[\s\S]{0,300}if \(res\?\.ok === true && !isBoard\) engine\.query\?\.\('findingYourWayDid', 'route'/);
    assert.match(FINDER, /if \(engine\.query\?\.\('mapTeleport', 'go', mapStreetOf\(row\), engine\) === true\) engine\.query\?\.\('findingYourWayDid', 'teleport', \{ thingId: th\.id, tsid: row\.tsid \}, engine\);/);
  });
});
