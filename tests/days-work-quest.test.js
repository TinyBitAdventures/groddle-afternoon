/**
 * A Day's Work (GSJS quests/daily_mechanics.js): Tiny Speck's quest of four things in one game day, with the
 * steps they never wrote (js/days-work-quest.js, js/features/days-work-feature.js), and Animal Friend, which has
 * no date until its rule is chosen (js/quest-schedule.js).
 * Run: node --test tests/days-work-quest.test.js
 */
import { before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getQuestCatalog, loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=b2490427';
import { createQuestState, parseQuestConversation } from '../public/js/quests.js?v=03fefc2b';
import { acceptOffer, normalizeQuestOfferState, pendingQuestOffers, routeQuestEvent, turnInQuest } from '../public/js/quest-offers.js?v=667458dd';
import { QUEST_SCHEDULE, questOpensAt, questScheduledOpen } from '../public/js/quest-schedule.js?v=91b002a5';
import { GAME_DAY_MS, getGameDayKey } from '../public/js/game-day.js?v=7985047b';
import { collectQuoin, createQuoinState, resetQuoinDay } from '../public/js/quoins.js?v=b62bc1e6';
import { applyQuoinRow, collectEveryKind, quoinIgnored } from '../public/js/quoin-focus.js?v=918205c0';
import { UNSHIPPED_QUESTS } from '../tools/encyclopedia/unshipped-quests.mjs';
import { sitePath, HAS_SITE } from '../tools/repos.mjs';
import {
  DAYS_WORK_EVENTS,
  DAYS_WORK_LEVEL,
  DAYS_WORK_QUEST as Q,
  DAYS_WORK_STEPS,
  atQuoinLimit,
  daysWorkLog,
  daysWorkToOffer,
  hadQuoins,
  quoinLimitReached,
  rollWorkDay,
  stepOpen,
  stepsDone,
  takenToday,
  withDaysWorkQuest,
} from '../public/js/days-work-quest.js?v=81795a51';
import { daysWorkFeature as feature, resetDaysWork } from '../public/js/features/days-work-feature.js?v=eb208905';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = join(ROOT, 'public/assets/content');
const GSJS = join(ROOT, '..', 'glitch-GameServerJS/quests');
const src = (f) => readFileSync(join(ROOT, 'public/js', f), 'utf8');
const TODAY = getGameDayKey();
const TOMORROW = getGameDayKey(Date.now() + GAME_DAY_MS);
const UNDER = { collectedToday: 40, dailyLimit: 100 };
const FULL = { collectedToday: 100, dailyLimit: 100 };

before(async () => {
  await loadContentCatalogsFromDir(CONTENT);
});

/** The quest taken today, with nothing done. */
function running(quoins = UNDER, day = TODAY) {
  const qs = createQuestState();
  assert.equal(acceptOffer(qs, Q, { inv: {} }).ok, true);
  rollWorkDay(qs, day, { quoins, taken: true });
  return qs;
}
const did = (qs, key, ctx = {}) => routeQuestEvent(qs, DAYS_WORK_EVENTS[key], 1, { inv: {}, ...ctx });

describe('the schedule', () => {
  it('A Day\'s Work opens on January 11, 2027; Animal Friend has no date', () => {
    assert.equal(QUEST_SCHEDULE[Q], '2027-01-11');
    assert.equal(questOpensAt(Q), Date.UTC(2027, 0, 11, 20, 0, 0));
    assert.equal(Object.hasOwn(QUEST_SCHEDULE, 'animal_friend'), false);
    assert.ok(!Object.values(QUEST_SCHEDULE).includes('2027-01-18'));
  });

  it('and nothing offers Animal Friend, date or not', () => {
    const def = getQuestCatalog().animal_friend;
    assert.equal(def.solo, false);
    assert.deepEqual(def.requirements, []);
    const qs = createQuestState();
    const rows = pendingQuestOffers(qs, { level: 60, xp: 1e9 }, { includeCustom: true, scheduleNow: Date.UTC(2030, 0, 1) });
    assert.ok(!rows.some((r) => r.classTsid === 'animal_friend'));
    assert.equal(UNSHIPPED_QUESTS.animal_friend.status, 'unbuilt_original');
  });
});

describe('the quest', () => {
  it('keeps Tiny Speck\'s title, words, level and rewards', () => {
    const def = getQuestCatalog()[Q];
    const raw = JSON.parse(readFileSync(join(CONTENT, 'quests.json'), 'utf8'))[Q];
    for (const k of ['title', 'desc', 'offer', 'completion', 'rewards', 'prerequisites']) assert.deepEqual(def[k], raw[k], k);
    assert.equal(def.title, "A Day's Work");
    assert.deepEqual(def.rewards, { xp: 400, currants: 250, energy: 50, mood: 50 });
    if (existsSync(GSJS)) {
      const gs = readFileSync(join(GSJS, 'daily_mechanics.js'), 'utf8');
      assert.match(gs, /"condition":\s*"over_level",\s*"value":\s*4/);
      assert.match(gs, /"xp"\s*: 400,\s*"currants"\s*: 250,\s*"mood"\s*: 50,\s*"energy"\s*: 50/);
      assert.equal(DAYS_WORK_LEVEL, 5);
    }
    assert.equal(parseQuestConversation(def.offer).length, 5);
  });

  it('adds four steps, once, and leaves quests.json as it was', () => {
    const def = getQuestCatalog()[Q];
    assert.deepEqual(def.requirements.map((r) => r.name), DAYS_WORK_STEPS.map((k) => DAYS_WORK_EVENTS[k]));
    assert.equal(def.solo && def.custom, true);
    assert.equal(def.soloReason, undefined);
    const base = { other: {}, [Q]: { classTsid: Q, title: 'x', requirements: [], solo: false, soloReason: 'incomplete_in_source' } };
    const once = withDaysWorkQuest(base);
    assert.equal(once[Q].requirements.length, 4);
    assert.equal(base[Q].requirements.length, 0);
    assert.equal(withDaysWorkQuest(once), once);
    const none = { other: {} };
    assert.equal(withDaysWorkQuest(none), none);
  });

  it('says it in plain words', () => {
    const ours = [getQuestCatalog()[Q].acceptLabel, ...getQuestCatalog()[Q].requirements.map((r) => r.desc),
      ...daysWorkLog({ quoins: UNDER, taken: true, msLeft: 9e6 }), ...daysWorkLog({ had: true, msLeft: 5e5 })].join(' ');
    assert.doesNotMatch(ours, /[–—]/);
    assert.match(ours, /Quoins today: 40 of 100\./);
    assert.match(ours, /in 2 h 30 min\./);
    assert.deepEqual(daysWorkLog({ done: ['quoins'], quoins: FULL, msLeft: 60_000 }), ['All four start over with the new game day, in 1 min.']);
  });

  it('the site credits its currants once', { skip: !HAS_SITE && 'no site checkout' }, () => {
    const eco = JSON.parse(readFileSync(sitePath('data', 'economy.json'), 'utf8'));
    assert.deepEqual(eco.credits.quests[Q], { c: 250 });
    assert.equal(eco.credits.quests.animal_friend, undefined);
  });
});

describe('the offer', () => {
  const now = questOpensAt(Q) + 1;
  const ok = { onStreet: true, level: 5, hasHome: true, hasIcon: true, now };

  it('on a street, at level 5, from its date, to who can do all four', () => {
    const qs = createQuestState();
    assert.equal(daysWorkToOffer(qs, ok), true);
    assert.equal(daysWorkToOffer(qs, { ...ok, onStreet: false }), false);
    assert.equal(daysWorkToOffer(qs, { ...ok, level: 4 }), false);
    assert.equal(daysWorkToOffer(qs, { ...ok, now: now - 2 }), false);
    assert.equal(daysWorkToOffer(qs, { ...ok, hasHome: false }), false, 'no Magic Rock of their own');
    assert.equal(daysWorkToOffer(qs, { ...ok, hasIcon: false }), false, 'alone, with no Icon');
    assert.equal(daysWorkToOffer(qs, { ...ok, hasIcon: false, online: true }), true, 'online there are other homes');
    assert.equal(questScheduledOpen(Q, now), true);
  });

  it('never twice', () => {
    const qs = running();
    assert.equal(daysWorkToOffer(qs, ok), false);
    delete qs.active[Q];
    qs.completed.push(Q);
    assert.equal(daysWorkToOffer(qs, ok), false);
    assert.equal(acceptOffer(qs, Q, { inv: {} }).ok, false);
  });
});

describe('the day\'s count', () => {
  it('any order, each once, and the fourth completes it for its rewards, once', () => {
    const qs = running();
    did(qs, 'icon'); did(qs, 'rock'); did(qs, 'rock');
    assert.deepEqual(stepsDone(qs, TODAY), ['rock', 'icon']);
    assert.equal(stepOpen(qs, 'rock', TODAY), false);
    assert.equal(stepOpen(qs, 'nonsense', TODAY), false);
    assert.equal(turnInQuest(qs, Q, { currants: 0 }, { inv: {} }).ok, false);
    did(qs, 'quoins');
    const last = did(qs, 'redeal');
    assert.deepEqual(last.completable.map((r) => r.classTsid), [Q]);
    const pc = { currants: 0, xp: 0, imagination: 0, energy: 10, mood: 10, energyMax: 100, moodMax: 100 };
    assert.equal(turnInQuest(qs, Q, pc, { inv: {} }).ok, true);
    assert.equal(pc.currants, 250);
    assert.equal(turnInQuest(qs, Q, pc, { inv: {} }).ok, false);
    assert.equal(pc.currants, 250);
  });

  it('is kept by a reload the same game day, and cleared by the next one', () => {
    let qs = running();
    did(qs, 'rock'); did(qs, 'redeal');
    qs = JSON.parse(JSON.stringify(qs));
    qs.offers = normalizeQuestOfferState(qs.offers);
    assert.equal(rollWorkDay(qs, TODAY, { quoins: UNDER }), false);
    assert.deepEqual(stepsDone(qs, TODAY), ['rock', 'redeal']);
    assert.equal(takenToday(qs, TODAY), true);
    assert.notEqual(TODAY, TOMORROW);
    assert.deepEqual(stepsDone(qs, TOMORROW), [], 'not tomorrow\'s, even before the day is rolled');
    assert.equal(rollWorkDay(qs, TOMORROW, { quoins: UNDER }), true);
    assert.deepEqual(stepsDone(qs, TOMORROW), []);
    assert.equal(takenToday(qs, TOMORROW), false);
    assert.equal(rollWorkDay(qs, TOMORROW, { quoins: UNDER }), false);
    assert.equal(rollWorkDay(createQuestState(), TODAY), false, 'not without the quest');
  });
});

describe('the quoin limit', () => {
  it('is the player\'s own, raised by the upgrades', () => {
    for (const [cards, limit] of [[[], 100], [['daily_quoin_limit_1'], 110], [['daily_quoin_limit_1', 'daily_quoin_limit_5'], 150]]) {
      const quoins = createQuoinState();
      resetQuoinDay(quoins, cards);
      const pc = { level: 5, currants: 0 };
      const qs = running(quoins);
      for (let i = 1; i < limit; i += 1) collectQuoin(quoins, 'currants', pc, { amount: 1 });
      assert.equal(quoinLimitReached(qs, quoins, TODAY), false, `${limit}: one short`);
      assert.equal(collectQuoin(quoins, 'currants', pc, { amount: 1 }).hitLimit, true);
      assert.equal(quoinLimitReached(qs, quoins, TODAY), true, String(limit));
    }
  });

  it('a Qurazy quoin, or one that never counts toward it, does not count here', () => {
    const quoins = createQuoinState({ collectedToday: 99 });
    const qs = running(quoins);
    collectQuoin(quoins, 'qurazy', { level: 5 }, {});
    collectQuoin(quoins, 'currants', { currants: 0 }, { amount: 1, uncounted: true });
    assert.equal(quoinLimitReached(qs, quoins, TODAY), false);
  });

  it('with Quoin Focus, only the quoins you take count', () => {
    const focus = applyQuoinRow(collectEveryKind(), 'mood', 'ignore');
    const quoins = createQuoinState({ collectedToday: 98 });
    const qs = running(quoins);
    const touch = (type) => { if (!quoinIgnored(focus, { typeId: type }, { owned: true })) collectQuoin(quoins, type, { currants: 0, mood: 1, energy: 1 }, { amount: 1 }); };
    touch('mood'); touch('mood'); touch('currants');
    assert.equal(quoins.collectedToday, 99);
    assert.equal(quoinLimitReached(qs, quoins, TODAY), false);
    touch('currants');
    assert.equal(quoinLimitReached(qs, quoins, TODAY), true);
  });

  it('reached before the quest was taken does not count that day, unless the limit goes up and is reached again', () => {
    const qs = running(FULL);
    assert.equal(atQuoinLimit(FULL), true);
    assert.equal(hadQuoins(qs, TODAY), true);
    assert.equal(quoinLimitReached(qs, FULL, TODAY), false);
    assert.equal(quoinLimitReached(qs, { collectedToday: 100, dailyLimit: 150 }, TODAY), false);
    assert.equal(hadQuoins(qs, TODAY), false);
    assert.equal(quoinLimitReached(qs, { collectedToday: 150, dailyLimit: 150 }, TODAY), true);
  });

  it('yesterday\'s full count, not turned yet, is never today\'s', () => {
    const qs = running(FULL);
    rollWorkDay(qs, TOMORROW, { quoins: FULL });
    assert.equal(quoinLimitReached(qs, FULL, TOMORROW), false);
    // Saved like that and read back.
    qs.offers = normalizeQuestOfferState(JSON.parse(JSON.stringify(qs.offers)));
    assert.equal(quoinLimitReached(qs, FULL, TOMORROW), false);
    assert.equal(quoinLimitReached(qs, { collectedToday: 0, dailyLimit: 100 }, TOMORROW), false);
    assert.equal(quoinLimitReached(qs, FULL, TOMORROW), true, 'after the day turned, a new full count is');
  });
});

describe('the feature', () => {
  let engine;
  const settle = () => new Promise((r) => { setTimeout(r, 0); });
  const tick = async () => { await new Promise((r) => { setTimeout(r, 260); }); feature.onTick(16, 0, engine); };
  beforeEach(() => {
    resetDaysWork();
    engine = {
      started: true, questState: running(), quoinState: createQuoinState({ collectedToday: 5 }), inv: {}, pc: { level: 9 }, streetTsid: 'LA1234567', lines: [], saves: 0,
      param: () => null,
      pushActivity: (l) => engine.lines.push(l),
      save: () => { engine.saves += 1; },
      setData: (k, v) => { engine.data = v; },
      achievement: (ev, n) => {
        const r = routeQuestEvent(engine.questState, ev, n, { inv: engine.inv });
        for (const row of r.completable) engine.finished = turnInQuest(engine.questState, row.classTsid, null, { inv: {} });
      },
    };
    feature.init(engine);
  });

  it('counts what the game tells it, says so, and finishes at the fourth', async () => {
    assert.equal(feature.daysWorkDid('rock', engine), null, 'never an answer that hides another feature\'s');
    feature.daysWorkDid('rock', engine);
    feature.daysWorkDid('icon', engine);
    await settle();
    assert.deepEqual(engine.lines, ["A Day's Work: 1 of 4 done today.", "A Day's Work: 2 of 4 done today."]);
    await tick();
    assert.equal(engine.data, 'active:rock+icon');
    assert.deepEqual(feature.questLogLines(Q, engine).slice(0, 1), ['Quoins today: 5 of 100.']);
    assert.equal(feature.questLogLines('make_it_yours', engine), null);
    engine.quoinState.collectedToday = 100;
    await tick();
    assert.equal(engine.lines.length, 3);
    feature.daysWorkDid('redeal', engine);
    await settle();
    assert.equal(engine.finished.ok, true);
    assert.equal(engine.lines.at(-1), "A Day's Work: 4 of 4 done today.");
    feature.daysWorkDid('redeal', engine);
    await settle();
    assert.equal(engine.lines.length, 4);
  });

  it('counts nothing without the quest', async () => {
    engine.questState = createQuestState();
    feature.daysWorkDid('rock', engine);
    engine.quoinState.collectedToday = 100;
    await tick();
    await settle();
    assert.equal(engine.lines.length, 0);
    assert.equal(engine.saves, 0);
  });

  it('starts over with the game day, saying so only when something was done', async () => {
    engine.questState.offers.distinct[Q].day = ['1-01-01'];
    await tick();
    assert.equal(engine.lines.length, 0);
    engine.questState.active[Q].progress[DAYS_WORK_EVENTS.rock] = 1;
    engine.questState.offers.distinct[Q].day = ['1-01-01'];
    await tick();
    assert.deepEqual(engine.lines, ["A new game day. A Day's Work starts over."]);
    assert.deepEqual(stepsDone(engine.questState, TODAY), []);
  });
});

describe('where the game tells it', () => {
  it('the rock\'s hand-over, the free re-deal and Reflect, and nothing beside them', () => {
    const calls = (f) => [...src(f).matchAll(/^.*daysWorkDid', '(\w+)'.*$/gm)].map((m) => m[1]);
    assert.deepEqual(calls('features/homes-feature.js'), ['rock']);
    assert.deepEqual(calls('features/imagination-feature.js'), ['redeal']);
    assert.deepEqual(calls('features/giant-icons-feature.js'), ['icon', 'icon']);
    const free = src('features/imagination-feature.js').match(/function freeRedeal\([\s\S]*?\n}\n/)[0];
    assert.match(free, /daysWorkDid', 'redeal'/, 'not where a Reshuffle Card deals');
    assert.ok(free.indexOf("if (!result.ok)") < free.indexOf('daysWorkDid'));
    assert.match(src('features/homes-feature.js').match(/function handOverImg\([\s\S]*?\n}\n/)[0], /daysWorkDid', 'rock'/);
    for (const line of src('features/giant-icons-feature.js').split('\n').filter((l) => l.includes('daysWorkDid'))) assert.match(line, /if \(verbId === 'reflect'\)/);
  });
});
