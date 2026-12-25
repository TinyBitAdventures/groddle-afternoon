/**
 * Hall Monitor, the Group Hall tour (ours; Austin 2026-12-19, Explainer dec-19-quests-for-finished-features
 * call 2, A): js/hall-tour-quest.js and features/hall-tour-feature.js. Online only; each step counted only
 * from what the realtime server or the site confirmed, in a hall your own group owns; rewards once.
 * Run: node --test tests/hall-tour-quest.test.js
 */
import { before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  HALL_TOUR_ACTS,
  HALL_TOUR_DEF,
  HALL_TOUR_EVENTS,
  HALL_TOUR_QUEST,
  actSteps,
  hallTourToOffer,
  ownHallJob,
  placeCounts,
  stepOpen,
  tourPlace,
  withHallTourQuest,
} from '../public/js/hall-tour-quest.js?v=090a4f31';
import { hallTourFeature, resetHallTour } from '../public/js/features/hall-tour-feature.js?v=48c5a0d0';
// The hashed URLs the quest modules share their catalog through (as tests/crafty-bot-polish-dec19.test.js).
import { getQuestCatalog, loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=4c2e9681';
import { createQuestState } from '../public/js/quests.js?v=7316c8df';
import { acceptOffer, classifyQuests, routeQuestEvent, turnInQuest } from '../public/js/quest-offers.js?v=b6e84ee8';
import { questOpensAt } from '../public/js/quest-schedule.js?v=952459e0';
import { OPEN_HALL_STREETS, setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const read = (p) => readFileSync(join(PUBLIC, p), 'utf8');

const LATER = Date.UTC(2027, 5, 1);
const GROUPS = [{ id: 12, name: 'Ada\'s Pals', hall: { job: '692' } }];
const OPEN = ['692', '697'];

before(async () => {
  await loadContentCatalogsFromDir(join(PUBLIC, 'assets/content'));
  // Until the lead registers it in js/content-catalogs.js (withHallTourQuest): merged here for the quest engine.
  const cat = getQuestCatalog();
  if (!cat[HALL_TOUR_QUEST]) Object.assign(cat, withHallTourQuest({}));
});

describe('the quest', () => {
  it('is ours, custom (the familiar never offers it), not repeatable, five flags', () => {
    const cat = getQuestCatalog();
    const def = cat[HALL_TOUR_QUEST];
    assert.equal(def.title, 'Hall Monitor');
    assert.equal(def.custom, true);
    assert.equal(def.ours, true);
    assert.equal(def.isRepeatable, false);
    assert.deepEqual(def.requirements.map((r) => r.name), Object.values(HALL_TOUR_EVENTS));
    assert.ok(def.requirements.every((r) => r.type === 'flag' && r.num === 1));
    assert.ok(classifyQuests(cat).custom.some((r) => r.classTsid === HALL_TOUR_QUEST));
    assert.equal(withHallTourQuest(cat), cat, 'merging twice changes nothing');
    const mine = withHallTourQuest({ other: { title: 'x' } });
    assert.equal(mine.other.title, 'x');
    assert.notEqual(mine[HALL_TOUR_QUEST], HALL_TOUR_DEF, 'a copy, not the frozen def');
  });

  it('words: no em or en dashes; modest rewards, no currants or items', () => {
    const d = HALL_TOUR_DEF;
    const text = [d.title, d.desc, d.offer, d.completion, d.acceptLabel, ...d.requirements.map((r) => r.desc)].join(' ');
    assert.doesNotMatch(text, /[–—]/);
    assert.ok(!d.rewards.currants && !d.rewards.items, 'the site credits currants and items only for its economy table');
    assert.ok(d.rewards.xp <= 150 && d.rewards.mood <= 30 && d.rewards.energy <= 30);
    assert.equal(d.rewards.favor[0].giant, 'friendly');
  });
});

describe('the offer', () => {
  it('online only, to a member of a group whose hall has its rooms open, once', () => {
    const qs = createQuestState();
    const ok = { online: true, groups: GROUPS, openJobs: OPEN, now: LATER };
    assert.equal(hallTourToOffer(qs, { ...ok, online: false }), null, 'solo: never');
    assert.equal(hallTourToOffer(qs, { ...ok, groups: null }), null, 'before the groups list');
    assert.equal(hallTourToOffer(qs, { ...ok, groups: [] }), null, 'in no group (an invitation is not a membership: the site lists only groups joined)');
    assert.equal(hallTourToOffer(qs, { ...ok, groups: [{ id: 3, name: 'No hall' }] }), null, 'no hall');
    assert.equal(hallTourToOffer(qs, { ...ok, openJobs: ['697'] }), null, 'a hall whose rooms are not open');
    assert.equal(hallTourToOffer(qs, ok), HALL_TOUR_QUEST);
    assert.equal(acceptOffer(qs, HALL_TOUR_QUEST, { inv: {} }).ok, true);
    assert.equal(hallTourToOffer(qs, ok), null, 'not while it runs');
    delete qs.active[HALL_TOUR_QUEST];
    qs.completed.push(HALL_TOUR_QUEST);
    assert.equal(hallTourToOffer(qs, ok), null, 'never once done');
  });

  it('waits for its date once the lead schedules it (js/quest-schedule.js)', () => {
    const qs = createQuestState();
    const opens = questOpensAt(HALL_TOUR_QUEST);
    if (!opens) return; // not scheduled yet: opens as it ships
    assert.equal(hallTourToOffer(qs, { online: true, groups: GROUPS, openJobs: OPEN, now: opens - 1 }), null);
    assert.equal(hallTourToOffer(qs, { online: true, groups: GROUPS, openJobs: OPEN, now: opens }), HALL_TOUR_QUEST);
  });

  it('ownHallJob reads the site\'s groups list', () => {
    assert.equal(ownHallJob(GROUPS, OPEN), '692');
    assert.equal(ownHallJob([{ id: 1, hall: null }, ...GROUPS], OPEN), '692');
    assert.equal(ownHallJob('nope', OPEN), '');
  });
});

describe('what counts', () => {
  it('tourPlace names the three rooms', () => {
    assert.deepEqual(tourPlace('HALLCLUB_692'), { step: 'room', job: '692' });
    assert.deepEqual(tourPlace('GHALLROOM00692'), { step: 'machines', job: '692' });
    assert.deepEqual(tourPlace('LHALLROOM00697'), { step: 'machines', job: '697' });
    assert.deepEqual(tourPlace('HALLLIB_692'), { step: 'books', job: '692' });
    for (const t of ['', 'GA51318ODPB2UF7', 'HALLCLUB_', 'HALL_GA5', 'GHALLROOM692', 'HOME_7']) assert.equal(tourPlace(t), null, t);
  });

  it('a room counts online only once the server took the join, and only in your group\'s hall', () => {
    const base = { tsid: 'HALLCLUB_692', online: true, ownerGroup: 12, myGroupIds: [12] };
    assert.equal(placeCounts({ ...base, confirmed: '' }), null, 'the join not taken yet');
    assert.equal(placeCounts({ ...base, confirmed: 'GLI32N0F1UD114O' }), null, 'the server still has you on the lot');
    assert.equal(placeCounts({ ...base, confirmed: 'HALLCLUB_697' }), null, 'another hall');
    assert.equal(placeCounts({ ...base, confirmed: 'HALLCLUB_692' }), 'room');
    assert.equal(placeCounts({ ...base, confirmed: 'HALLCLUB_692', myGroupIds: [5] }), null, 'an open house visitor');
    assert.equal(placeCounts({ ...base, confirmed: 'HALLCLUB_692', myGroupIds: null }), null, 'before the groups list');
    assert.equal(placeCounts({ ...base, confirmed: 'HALLCLUB_692', ownerGroup: 0 }), null, 'no owner known');
    assert.equal(placeCounts({ ...base, online: false, confirmed: 'HALLCLUB_692' }), null, 'solo counts nothing');
    assert.equal(placeCounts({ ...base, online: false, demo: true }), 'room', 'the solo hall demo (QA)');
  });

  it('acts count in your group only', () => {
    assert.deepEqual(actSteps('board', { group: 12, myGroupIds: [12] }), ['board']);
    assert.deepEqual(actSteps('cabinet', { group: 12, myGroupIds: [12] }), ['lend']);
    assert.deepEqual(actSteps('read', { group: 12, myGroupIds: [12] }), ['books', 'lend']);
    assert.deepEqual(actSteps('cabinet', { group: 4, myGroupIds: [12] }), []);
    assert.deepEqual(actSteps('cabinet', { group: 0, myGroupIds: [12] }), []);
    assert.deepEqual(actSteps('dance', { group: 12, myGroupIds: [12] }), []);
    for (const steps of Object.values(HALL_TOUR_ACTS)) for (const s of steps) assert.ok(HALL_TOUR_EVENTS[s], s);
  });
});

/** A made-up online engine: the realtime client, the site's groups list, the quest engine behind achievement. */
function fakeEngine({ street = '', confirmed = '', groups = [12], owner = 12 } = {}) {
  const qs = createQuestState();
  const cl = { state: 'online', street: confirmed };
  const data = {};
  const engine = {
    mode: 'multiplayer',
    started: true,
    questState: qs,
    inv: {},
    pc: { xp: 0, imagination: 0, mood: 10, energy: 10, giantFavor: { friendly: 0 } },
    streetTsid: street,
    completable: [],
    offers: [],
    param: () => null,
    setData: (k, v) => { data[k] = v; },
    data,
    query(hook) {
      if (hook === 'realtimeClient') return cl;
      if (hook === 'myGroupIds') return groups;
      if (hook === 'myGroupList') return groups.map((id) => ({ id, name: 'G', hall: { job: '692' } }));
      if (hook === 'groupHallOwner') return { owned: true, group: { id: owner, name: 'G' } };
      return null;
    },
    achievement(name, n) {
      const r = routeQuestEvent(qs, name, n, { inv: {} });
      engine.completable.push(...r.completable);
    },
    offerQuestDialogue(o) { engine.offers.push(o); },
    questDialogueOpen: () => false,
    questOffersHeld: () => false,
  };
  return { engine, cl };
}

describe('the feature', () => {
  beforeEach(() => {
    resetHallTour();
    setHallFeatures(true);
  });

  it('the hall work is on in these tests (OPEN_HALL_STREETS holds 692)', () => {
    assert.ok(OPEN_HALL_STREETS.includes('692'));
  });

  it('counts the rooms only after the server took the join, then turns in once', () => {
    const { engine, cl } = fakeEngine({ street: 'HALLCLUB_692' });
    assert.equal(acceptOffer(engine.questState, HALL_TOUR_QUEST, { inv: {} }).ok, true);
    hallTourFeature.onTick(16, 0, engine);
    assert.equal(stepOpen(engine.questState, 'room'), true, 'not yet: the server has not answered the join');
    cl.street = 'HALLCLUB_692';
    hallTourFeature.onTick(16, 0, engine);
    assert.equal(stepOpen(engine.questState, 'room'), false);
    engine.streetTsid = 'GHALLROOM00692';
    cl.street = 'GHALLROOM00692';
    hallTourFeature.onTick(16, 0, engine);
    assert.equal(stepOpen(engine.questState, 'machines'), false);
    // The acts the hall features pass after the server or the site confirmed them.
    assert.equal(hallTourFeature.hallTourDid('bookcase', { job: '692' }, engine), null, 'no opinion: query goes on');
    hallTourFeature.hallTourDid('board', { group: 12 }, engine);
    assert.equal(engine.completable.length, 0);
    hallTourFeature.hallTourDid('cabinet', { group: 12 }, engine);
    assert.equal(engine.completable[0]?.classTsid, HALL_TOUR_QUEST);
    assert.equal(engine.completable[0].turnIn, 'auto');
    const pc = engine.pc;
    assert.equal(turnInQuest(engine.questState, HALL_TOUR_QUEST, pc, { inv: {} }).ok, true);
    assert.equal(pc.xp, 150);
    assert.equal(pc.giantFavor.friendly, 10);
    assert.equal(turnInQuest(engine.questState, HALL_TOUR_QUEST, pc, { inv: {} }).ok, false, 'paid once');
    assert.equal(acceptOffer(engine.questState, HALL_TOUR_QUEST, { inv: {} }).reason, 'already_completed');
    hallTourFeature.hallTourDid('cabinet', { group: 12 }, engine);
    assert.equal(pc.xp, 150);
  });

  it('another group\'s hall (an open house) counts nothing; nothing counts before the quest is taken', () => {
    const { engine } = fakeEngine({ street: 'HALLCLUB_692', confirmed: 'HALLCLUB_692', owner: 99 });
    hallTourFeature.onTick(16, 0, engine);
    hallTourFeature.hallTourDid('cabinet', { group: 12 }, engine);
    assert.deepEqual(engine.questState.active[HALL_TOUR_QUEST], undefined);
    acceptOffer(engine.questState, HALL_TOUR_QUEST, { inv: {} });
    hallTourFeature.onTick(16, 0, engine);
    assert.equal(stepOpen(engine.questState, 'room'), true, 'the hall is group 99\'s');
    hallTourFeature.hallTourDid('board', { group: 99 }, engine);
    hallTourFeature.hallTourDid('cabinet', { job: '692' }, engine);
    assert.equal(stepOpen(engine.questState, 'board'), true);
    assert.equal(stepOpen(engine.questState, 'lend'), true);
  });

  it('solo (not the hall demo) counts nothing and offers nothing', () => {
    const { engine } = fakeEngine({ street: 'HALLCLUB_692', confirmed: 'HALLCLUB_692' });
    engine.mode = 'solo';
    acceptOffer(engine.questState, HALL_TOUR_QUEST, { inv: {} });
    hallTourFeature.onTick(16, 0, engine);
    hallTourFeature.hallTourDid('cabinet', { group: 12 }, engine);
    assert.equal(stepOpen(engine.questState, 'room'), true);
    assert.equal(stepOpen(engine.questState, 'lend'), true);
  });

  it('with the hall work off (the kill switch) nothing runs', () => {
    setHallFeatures(false);
    const { engine } = fakeEngine({ street: 'HALLCLUB_692', confirmed: 'HALLCLUB_692' });
    acceptOffer(engine.questState, HALL_TOUR_QUEST, { inv: {} });
    hallTourFeature.onTick(16, 0, engine);
    assert.equal(stepOpen(engine.questState, 'room'), true);
  });

  it('the Magic Rock offers it online (its first ask waits a quiet moment)', () => {
    const { engine } = fakeEngine({ street: 'GA51318ODPB2UF7' });
    hallTourFeature.onTick(16, 0, engine);
    assert.equal(engine.offers.length, 0, 'not at once');
    const src = read('js/features/hall-tour-feature.js');
    assert.match(src, /kicker: 'Magic Rock'/);
    assert.match(src, /engine\.param\?\.\('questoffer'\) === 'off'/);
  });
});

describe('the hooks in the hall features', () => {
  it('each confirmed act passes hallTourDid, after the server or the site answered', () => {
    const goals = read('js/features/hall-goals-feature.js');
    assert.match(goals, /mountNoteView\(c, [\s\S]*?engine\.query\?\.\('hallTourDid', 'board', \{ group: groupId \}, engine\);\n  publish\(engine\);\n  return true;/);
    const books = read('js/features/hall-books-feature.js');
    assert.match(books, /data = await siteAccount\(engine\)\.hallLibrary\(job\);[\s\S]*?engine\.query\?\.\('hallTourDid', 'bookcase', \{ job \}, engine\);/);
    assert.match(books, /await siteAccount\(engine\)\.hallBook\(key\);[\s\S]{0,400}?'hallTourDid', 'read'/);
    assert.match(books, /out\?\.status !== 'shelved'[\s\S]*?'hallTourDid', 'shelve'/);
    const lib = read('js/features/hall-library-feature.js');
    assert.match(lib, /hallBook\(key\)[\s\S]{0,400}?'hallTourDid', 'read'/);
    assert.match(lib, /out\?\.status !== 'shelved'[\s\S]*?'hallTourDid', 'shelve'/);
    const social = read('js/features/group-hall-social-feature.js');
    assert.match(social, /function cabinetMoved\(engine, msg\) \{\n  if \(msg\?\.status !== 'settled'\) \{[\s\S]*?'hallTourDid', 'cabinet', \{ group: room\?\.group \}/);
    assert.match(social, /await siteApi\(\)\.stock\(gid, uid[\s\S]{0,400}?'hallTourDid', 'stock', \{ group: gid \}/);
  });
});
