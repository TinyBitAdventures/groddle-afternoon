/**
 * I1575 and I1668: a reload inside A Summer's Day ends the visit and never loses the memory, and a Street Spirit with
 * nothing else to say calls you over for it (items/street_spirit.js onPlayerCollision 565-575).
 * Run: node --test tests/spirit-calls-i1668.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, it, mock, afterEach } from 'node:test';
import { createQuestState } from '../public/js/quests.js?v=b96bfb8f';
import { normalizeQuestSnapshot } from '../public/js/player-save.js?v=b858e4e9';
import {
  SPIRIT_MEMORY, SUMMERS_DAY_FIRST_OFFER_COOLDOWN_MS as FOUR_HOURS, SUMMERS_DAY_QUEST_ID as PART1, SUMMERS_DAY_REPEAT_COOLDOWN_MS as HOUR, SUMMERS_DAY_REPEAT_QUEST_ID as PART2,
  canOfferSummersDay, createSummersDayRun, ensureSummersDayStory, failInterruptedSummersDay, finishSummersDay, markSummersDayOffered, noteSpiritMemoryNo, spiritMemoryLine,
} from '../public/js/summers-day.js?v=4c76cff7';
import { resetConversationRecord } from '../public/js/conversations.js?v=8b5536cc';
import { TALK_ORDER } from '../public/js/street-spirit-talks.js?v=080cb1a2';
import { streetSpiritsFeature as feature } from '../public/js/features/street-spirits-feature.js?v=76e0f67f';

const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
const T = 1_900_000_000_000;
const reload = (qs) => normalizeQuestSnapshot(JSON.parse(JSON.stringify(qs)));

describe('I1575: a reload inside A Summer\'s Day', () => {
  it('part one goes back to be offered after its wait and not before, over any number of loads', () => {
    let qs = createQuestState();
    markSummersDayOffered(qs, T);
    qs.active[PART1] = { classTsid: PART1, progress: {}, startedAt: T };
    qs = reload(qs);
    assert.deepEqual(failInterruptedSummersDay(qs, T + 1000), [PART1]);
    assert.equal(qs.active[PART1], undefined);
    qs = reload(reload(qs));
    assert.deepEqual(failInterruptedSummersDay(qs, T + 2000), [], 'nothing open, nothing to let go');
    assert.equal(canOfferSummersDay(qs, { now: T + FOUR_HOURS - 1 }).reason, 'cooldown');
    assert.equal(canOfferSummersDay(qs, { now: T + FOUR_HOURS }).ok, true);
  });

  it('a player already stuck (an old save with no times) is offered it at once', () => {
    const qs = reload({ active: { [PART1]: { progress: {}, startedAt: 5 } }, completed: [] });
    failInterruptedSummersDay(qs, T);
    assert.equal(canOfferSummersDay(qs, { now: T }).ok, true);
  });

  it('the repeat waits its hour from the load, also after another load', () => {
    let qs = createQuestState();
    qs.completed.push(PART1);
    qs.active[PART2] = { classTsid: PART2, progress: {}, startedAt: T };
    qs.active.other = { classTsid: 'other', progress: { a: 1 }, startedAt: T };
    assert.deepEqual(failInterruptedSummersDay(qs, T), [PART2]);
    assert.ok(qs.active.other, 'no other quest is touched');
    qs = reload(qs);
    assert.equal(canOfferSummersDay(qs, { repeat: true, now: T + HOUR - 1 }).reason, 'cooldown');
    assert.equal(canOfferSummersDay(qs, { repeat: true, now: T + HOUR }).ok, true);
  });

  it('the five Qurazy Quoins stay until collected, and one collected stays collected', () => {
    let qs = createQuestState();
    const run = createSummersDayRun({ now: T, sourceLocation: { tsid: 'GHOME', x: 1, y: 2 } });
    run.stage = 'bonus';
    assert.equal(finishSummersDay(run, qs, T).ok, true);
    qs = reload(qs);
    assert.deepEqual([ensureSummersDayStory(qs).pendingQurazies, ensureSummersDayStory(qs).qurazyStreetTsid], [5, 'GHOME']);
    ensureSummersDayStory(qs).pendingQurazies -= 2; // game.js, as each is collected
    qs = reload(qs);
    assert.equal(ensureSummersDayStory(qs).pendingQurazies, 3);
    assert.equal(finishSummersDay(run, qs, T).ok, false, 'a finished visit pays once');
  });

  it('the game lets it go when a save is loaded', () => {
    assert.match(game, /failInterruptedWinterWalk\(questState, Date\.now\(\)\);\s*failInterruptedSummersDay\(questState, Date\.now\(\)\);/);
  });
});

describe('I1668: the Street Spirit calls you over', () => {
  let engine;
  const spiritAt = (classId) => ({ classId, label: 'Street Spirit', state: { vendorKey: 'store' }, sprite: { x: 1000, y: 0, destroyed: false } });
  const STORIES = Object.values(TALK_ORDER).flat().join(',');
  /** `kind`: ix has no stories of its own; the others have told theirs, unless `on.untold`. */
  function page(kind, on) {
    const said = [];
    const data = {};
    const offers = [];
    return {
      PIXI: {}, said, data, offers, on, questState: createQuestState(), pc: { level: 5 }, inv: {}, street: { hubId: '58' }, streetTsid: 'GX', player: { x: 0, y: 0 },
      interactables: [spiritAt('street_spirit_groceries')], param: (k) => ({ spiritdemo: kind, spiritlore: on.untold ? 'facts_of_the_giants_4' : STORIES, spiritconvo: on.untold ? 'dev' : '' })[k] || '', setData: (k, v) => { data[k] = v; }, say: (t, line, ms) => said.push([line, ms]), save() { this.saves = (this.saves || 0) + 1; },
      query: (hook) => (hook === 'spiritLonelyHere' ? on.lonely || null : hook === 'spiritHasJobs' || hook === 'spiritOfferJobs' ? on.jobs || null : null),
      busy: () => false, questOffersHeld: () => Boolean(on.held), questDialogueOpen: () => false,
      canOfferStoryQuest: (id) => id === PART1 && canOfferSummersDay(engine.questState, { now: Date.now() }).ok,
      openStoryQuestOffer: (id, opts) => { offers.push([id, opts]); return true; },
    };
  }
  const enter = () => {
    feature.onStreetClear(engine);
    engine.player.x = 0;
    // Node has no pictures to load; who the Spirit is, and what it says, is settled before its art.
    try { feature.onStreetEnter({}, engine); } catch (e) { assert.match(String(e), /Texture|ImageSource/); }
  };
  const walkUp = () => { engine.player.x = 0; feature.onTick(16, 0, engine); engine.player.x = 1000; feature.onTick(16, 0, engine); };
  const talk = () => feature.runVerbOverride(engine.interactables[0], 'talk_to', engine);
  function start(kind = 'ix', on = {}) {
    resetConversationRecord();
    engine = page(kind, on);
    feature.init(engine);
    engine.questState.story = {};
    enter();
  }
  beforeEach(() => mock.timers.enable({ apis: ['Date'], now: T }));
  afterEach(() => mock.timers.reset());

  it('once on each visit to a street, for five seconds, with your name', () => {
    start();
    walkUp();
    walkUp();
    assert.deepEqual(engine.said, [['Hark there, friend. I have something which I think you should contemplate. Come talk to me …', 5000]]);
    enter();
    walkUp();
    assert.equal(engine.said.length, 2);
  });

  it('not under level 5, for a lonely Spirit, one with a project, during a Rook attack, or once the memory is done', () => {
    for (const set of [(e) => { e.pc.level = 4; }, (e) => { e.on.lonely = true; }, (e) => { e.on.jobs = true; }, (e) => { e.on.held = true; }, (e) => { e.questState.completed.push(PART1); }]) {
      start();
      set(engine);
      walkUp();
      assert.deepEqual(engine.said, []);
      talk();
      assert.deepEqual(engine.offers, []);
    }
  });

  it('talking opens the memory\'s card; a no is answered, keeps it quiet four hours and changes the next call', () => {
    start();
    walkUp();
    assert.equal(talk(), true);
    const [id, opts] = engine.offers[0];
    assert.deepEqual([id, opts.kicker, opts.acceptLabel, opts.declineLabel], [PART1, 'Street Spirit', "Ok, I'll do it!", 'Not right now']);
    opts.onDecline();
    assert.equal(engine.said.at(-1)[0], SPIRIT_MEMORY.notNow);
    assert.ok(engine.saves > 0);
    engine.questState = reload(engine.questState);
    assert.equal(canOfferSummersDay(engine.questState, { now: T }).ok, true, 'the quest log keeps its card');
    mock.timers.setTime(T + FOUR_HOURS - 1);
    enter();
    walkUp();
    assert.equal(engine.said.length, 2, 'quiet');
    assert.equal(talk(), null, 'and it talks as ever');
    mock.timers.setTime(T + FOUR_HOURS);
    enter();
    walkUp();
    assert.match(engine.said.at(-1)[0], /^Well then friend, I don’t mean to bother you/);
  });

  it('saying yes, or finishing, clears the no; the words have no dashes', () => {
    const qs = createQuestState();
    noteSpiritMemoryNo(qs, T);
    assert.equal(spiritMemoryLine(qs, { level: 9, now: T + 1 }), '');
    markSummersDayOffered(qs, T);
    assert.match(spiritMemoryLine(qs, { level: 9, name: '$&', now: T + 1 }), /^Hark there, \$&\./);
    for (const line of [SPIRIT_MEMORY.call, SPIRIT_MEMORY.callAgain, SPIRIT_MEMORY.notNow]) assert.doesNotMatch(line, /[—–]|glitch/i);
  });

  it('every kind of Street Spirit does it, once its own stories have nothing for you', () => {
    start('groddle', { untold: true });
    mock.timers.tick(5 * 60_000); // a story waits for you to have been on the street a while
    walkUp();
    assert.equal(engine.said.length, 1);
    assert.doesNotMatch(engine.said[0][0], /^Hark there/, 'its own story first');
    for (const kind of ['groddle', 'firebog', 'zutto', 'ix', '']) {
      start(kind);
      walkUp();
      assert.equal(engine.said.length, 1, kind);
      assert.match(engine.said[0][0], /^Hark there/, kind);
    }
  });

  it('the card\'s Not right now reaches the Spirit', () => {
    assert.match(game, /function openQuestDialogue\(classTsid, \{[^}]*onDecline = null \} = \{\}\)/);
    assert.match(game, /declineLabel,\n    onCancel: onDecline,\n  \};/);
  });
});
