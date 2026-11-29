/**
 * New Day "Yesterday" recap (systems audit 2026-11-29, A-player-modules.md): Glitch's New Day screen
 * looked back at the day just ended (players/player.js doNewDay 908-971 from inc_daily_history.js;
 * client NewDayView.as 296-430): "Yesterday, you gained 37,338 imagination and spent 6,052 energy"
 * (" - and reached Level N"), then a box each for new skills, collections complete, new badges and
 * quests finished. Players' snaps: refs.db 36826, 36832, 36850, 36882 (reelasitgets), 35954 (emdot).
 * The remake's screen had none of it, and the day's figures were not kept anywhere.
 * Run: node --test tests/new-day-yesterday.test.js
 */
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DAILY_HISTORY_DAYS,
  createDailyHistory,
  dailyIncrement,
  dailyPush,
  newDayElements,
  newDayRecap,
  newDayYesterdayLine,
  normalizeDailyHistory,
  resetDailyHistory,
  sampleDelta,
} from '../public/js/daily-history.js?v=cee053ed';
import {
  _dailyHistoryForTest,
  _resetDailyHistoryForTest,
  dailyHistoryFeature,
  sampleDailyHistory,
} from '../public/js/features/daily-history-feature.js?v=e6250f7c';
import { getGameDayKey } from '../public/js/game-day.js?v=57fecfcb';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('the day\'s record (inc_daily_history.js)', () => {
  it('counts and lists into a day, and keeps only the newest days', () => {
    const h = createDailyHistory();
    dailyIncrement(h, '27-01-21', 'imagination', 37000);
    dailyIncrement(h, '27-01-21', 'imagination', 338);
    dailyIncrement(h, '27-01-21', 'energy_consumed', 6052);
    dailyIncrement(h, '27-01-21', 'energy_consumed', -5); // only gains count
    dailyPush(h, '27-01-21', 'achievements', 'gardener');
    assert.deepEqual(h.days['27-01-21'], { imagination: 37338, energy_consumed: 6052, achievements: ['gardener'] });
    for (const d of ['27-01-22', '27-01-23', '27-01-24']) dailyIncrement(h, d, 'imagination', 1);
    assert.equal(Object.keys(h.days).length, DAILY_HISTORY_DAYS);
    assert.ok(!h.days['27-01-21'], 'the oldest day goes');
    assert.deepEqual(normalizeDailyHistory({ days: { a: { imagination: '5', junk: 1, quests_completed: ['q', 3] } } }), { days: { a: { imagination: 5, quests_completed: ['q'] } } });
  });

  it("reads the day just ended as doNewDay did, collections apart from badges, and empties the record", () => {
    const h = createDailyHistory();
    const k = '27-01-21';
    dailyIncrement(h, k, 'imagination', 12924);
    dailyIncrement(h, k, 'energy_consumed', 5834);
    dailyIncrement(h, k, 'level_up', 1);
    for (const b of ['b1', 'collection_spices', 'b2', 'b3', 'b4', 'b5']) dailyPush(h, k, 'achievements', b);
    for (const q of ['q1', 'q2', 'q3']) dailyPush(h, k, 'quests_completed', q);
    const recap = newDayRecap(h, k, { level: 29, isCollection: (id) => id.startsWith('collection_') });
    assert.deepEqual(recap, { dayKey: k, imagination: 12924, energy: 5834, newLevel: 29, quests: ['q1', 'q2', 'q3'], skills: [], badges: ['b1', 'b2', 'b3', 'b4', 'b5'], collections: ['collection_spices'] });
    // emdot's snap (refs.db 35954), with imagination for xp and no long dash in the game's words.
    assert.equal(newDayYesterdayLine(recap), 'Yesterday, you gained 12,924 imagination and spent 5,834 energy, and reached Level 29');
    assert.deepEqual(newDayElements(recap).map((e) => e.lines), [['1 collection', 'complete'], ['5 new', 'badges'], ['3 quests', 'finished']]);
    assert.equal(newDayRecap(h, 'other'), null);
    resetDailyHistory(h);
    assert.deepEqual(h.days, {});
  });

  it("words each box as NewDayView's buildElements did", () => {
    const one = { imagination: 10, energy: 136, newLevel: 0, skills: ['s'], collections: ['c'], badges: ['b'], quests: ['q'] };
    assert.equal(newDayYesterdayLine(one), 'Yesterday, you gained 10 imagination and spent 136 energy');
    assert.deepEqual(newDayElements(one).map((e) => [e.kind, ...e.lines]), [
      ['skills', '1 new', 'skill'],
      ['collections', '1 collection', 'complete'],
      ['badges', '1 new', 'badge'],
      ['quests', '1 quest', 'finished'],
    ]);
    const two = { ...one, skills: ['a', 'b'], collections: ['a', 'b'], badges: ['a', 'b'], quests: ['a', 'b'] };
    assert.deepEqual(newDayElements(two).map((e) => e.lines.join(' ')), ['2 new skills', '2 collections complete', '2 new badges', '2 quests finished']);
  });

  it('sees energy spent, imagination gained, a level and new list entries between two looks', () => {
    const a = { energy: 100, imagination: 50, level: 3, quests: ['q1'], skills: [], badges: ['b1'] };
    const b = { energy: 88, imagination: 70, level: 4, quests: ['q1', 'q2'], skills: ['s1'], badges: ['b1'] };
    assert.deepEqual(sampleDelta(a, b), { energy: 12, imagination: 20, levels: 1, quests: ['q2'], skills: ['s1'], badges: [] });
    assert.deepEqual(sampleDelta(b, { ...b, energy: 200, imagination: 10 }), { energy: 0, imagination: 0, levels: 0, quests: [], skills: [], badges: [] }, 'a refill or a spend is not counted');
    assert.equal(sampleDelta(null, b).energy, 0, 'the first look counts nothing');
  });
});

describe('the record kept in the save (features/daily-history-feature.js)', () => {
  beforeEach(() => _resetDailyHistoryForTest());

  function fakeEngine() {
    const pc = { energy: 100, imagination: 1000, xp: 1000 };
    return { pc, started: true, questState: { completed: [] }, learnedSkills: [], badgesUnlocked: [], setData() {}, param: () => null };
  }

  it('records the play between looks into the day under way, and gives it to the New Day screen once', () => {
    const e = fakeEngine();
    sampleDailyHistory(e); // baseline
    e.pc.energy -= 30;
    e.pc.imagination += 250; // pc.xp stays: no level crossed here
    e.questState.completed.push('learn_cooking');
    e.badgesUnlocked.push('gardener');
    sampleDailyHistory(e);
    const day = _dailyHistoryForTest().days[getGameDayKey()];
    assert.deepEqual(day, { imagination: 250, energy_consumed: 30, quests_completed: ['learn_cooking'], achievements: ['gardener'] });
    // Saved and loaded again.
    const slice = JSON.parse(JSON.stringify(dailyHistoryFeature.save()));
    dailyHistoryFeature.restore(slice, e);
    const recap = dailyHistoryFeature.newDayRecap(e, { level: 7 });
    assert.equal(recap.imagination, 250);
    assert.equal(recap.energy, 30);
    assert.deepEqual(recap.quests, ['learn_cooking']);
    assert.equal(recap.newLevel, 0, 'no level reached');
    assert.equal(dailyHistoryFeature.newDayRecap(e, {}), null, 'emptied once read');
  });

  it('a save loaded in place (a new pc) starts the looks over instead of counting the jump', () => {
    const e = fakeEngine();
    sampleDailyHistory(e);
    e.pc = { energy: 1, imagination: 999999, xp: 999999 };
    sampleDailyHistory(e);
    assert.deepEqual(_dailyHistoryForTest().days, {});
  });
});

describe('the New Day screen draws it (NewDayView.as 296-430)', () => {
  it('game.js reads the recap before the refill and fills the line and boxes', () => {
    const game = read('public/game.js');
    const recapAt = game.indexOf("features.query('newDayRecap', engine");
    const refillAt = game.indexOf('applyNewDayRefill(pc, { energyMax: energyCap()');
    assert.ok(recapAt > 0 && refillAt > recapAt, 'read before the refill (energy spent is the day before)');
    assert.match(game, /fillNewDayRecap\(el, recap, \{ name: newDayRecapName, icon: newDayRecapIcon \}\)/);
    assert.match(game, /get badgesUnlocked\(\) \{\s*return achieveState\.unlocked/);
    const html = read('public/play/index.html');
    assert.match(html, /<p class="new-day-yesterday" data-nd-yesterday hidden><\/p>\s*<div class="new-day-elements" data-nd-elements hidden><\/div>\s*<button type="button" class="new-day-btn" data-nd-ok>/);
    assert.match(read('public/js/features/index.js'), /FEATURES\.push\(dailyHistoryFeature\)/);
  });

  it('the Hi leaderboard is refreshed at the new day online, as the new_day message carried it (player.js 923-925)', () => {
    const f = read('public/js/features/hi-signs-feature.js');
    const onNewDay = f.slice(f.indexOf('  onNewDay(now, engine) {'), f.indexOf('  onTick(dtMs'));
    assert.match(onNewDay, /if \(ensureMp\(engine\)\) mpc\?\.send\('hi_board'\);/);
  });
});
