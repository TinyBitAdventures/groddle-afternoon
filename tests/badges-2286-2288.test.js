/**
 * #2286 (Feat counter badges uncapped past 11 across rotating/reopened runs) and
 * #2288 (Hi and Mighty / Social Butterfly daily progress & reliable grant on reconnect).
 * Run: node --test tests/badges-2286-2288.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { join } from 'node:path';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=e2cbf61d';
import {
  achievementConditionText,
  applyAchievementProgress,
  browseAchievementLog,
  createAchievementState,
  getAchievementProgress,
  isPlayerWords,
  unlockAchievement,
} from '../public/js/achievements.js?v=4b58b446';
import { badgeToGo } from '../public/js/badge-sort.js?v=b55678c7';
import {
  FEAT_BY_ID,
  GAME_WEEK_MS,
  incrementFeat,
  normalizeSoloFeatState,
} from '../public/js/solo-feats.js?v=c0bd6509';
import { soloFeatsFeature } from '../public/js/features/solo-feats-feature.js?v=13d43bfe';
import { hiSignsFeature } from '../public/js/features/hi-signs-feature.js?v=132e3f5c';
import { GAME_DAY_MS, GAME_EPOCH_MS } from '../public/js/game-day.js?v=fbd5cf0d';

const PUBLIC = join(import.meta.dirname, '..', 'public');

function fakeClient() {
  const listeners = new Map();
  return {
    sent: [],
    connected: true,
    state: 'open',
    me: { id: 1 },
    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
      return () => listeners.get(type).delete(fn);
    },
    send(kind, payload) {
      this.sent.push({ kind, ...payload });
      return true;
    },
    deliver(msg) {
      for (const fn of listeners.get(`msg:${msg.t}`) || []) fn(msg);
    },
  };
}

before(() => loadContentCatalogsFromDir(join(PUBLIC, 'assets/content')));

describe('#2286 solo Feats increment feats:contributed once per reopened run', () => {
  it('increments feats:contributed across 18 weekly runs while keeping epics first-ever', () => {
    const state = normalizeSoloFeatState({ openedAt: 1000 });
    const ach = createAchievementState();
    let t = 2000;
    let epicCount = 0;
    let quickGrants = 0;
    for (let run = 0; run < 18; run += 1) {
      const first = incrementFeat(state, 'qurazy_quoin_collecting', 1, {}, t);
      assert.equal(first.counted, true);
      assert.ok(first.counters.some((c) => c.counter === 'feats:contributed' && c.amount === 1), `run ${run} first must count feats:contributed`);
      for (const c of first.counters) {
        if (c.counter === 'epics_contributed:2') epicCount += c.amount;
        applyAchievementProgress(ach, c.counter, c.amount);
      }
      if (first.grants.includes('quick_on_your_feat')) quickGrants += 1;
      // Second increment in the same run must not double-count feats:contributed.
      const rest = incrementFeat(state, 'qurazy_quoin_collecting', FEAT_BY_ID.qurazy_quoin_collecting.goal - 1, {}, t + 1000);
      assert.equal(rest.completed, true);
      assert.ok(!rest.counters.some((c) => c.counter === 'feats:contributed'));
      t += 1000 + GAME_WEEK_MS + 1000;
    }
    assert.equal(epicCount, 1, 'epics_contributed stays gated to first ever');
    assert.equal(quickGrants, 1, 'quick_on_your_feat stays gated to first ever in solo');
    assert.ok(ach.unlocked.includes('feater_of_glory'), '17+ runs unlocks Feater of Glory');
  });

  it('skips feats:contributed on first-ever makeup_feat_redux and counts it on reopened runs', () => {
    const state = normalizeSoloFeatState({ openedAt: 1000 });
    const first = incrementFeat(state, 'makeup_feat_redux', FEAT_BY_ID.makeup_feat_redux.goal, {}, 2000);
    assert.ok(!first.counters.some((c) => c.counter === 'feats:contributed'), 'first-ever left to game.js chain');
    const second = incrementFeat(state, 'makeup_feat_redux', 1, {}, 2000 + GAME_WEEK_MS);
    assert.deepEqual(second.counters, [{ counter: 'feats:contributed', amount: 1 }]);
    const secondMore = incrementFeat(state, 'makeup_feat_redux', 1, {}, 2000 + GAME_WEEK_MS + 1000);
    assert.deepEqual(secondMore.counters, []);
  });
});

describe('#2286 multiplayer owed feat_run_first counts per-run feats:contributed', () => {
  it('applies counters and grants once per run id, acks, and allows >11 runs', async () => {
    const client = fakeClient();
    const ach = createAchievementState();
    const granted = [];
    const lines = [];
    const engine = {
      mode: 'multiplayer',
      started: true,
      inv: {},
      pc: { currants: 0, mood: 10, energy: 10, xp: 0, giantFavor: {} },
      player: { x: 0, y: 0 },
      streetTsid: 'GA5101HF7F429V5',
      questState: { completed: [] },
      quoinState: { qurazyFound: 0 },
      hasBuff: () => false,
      inScene: () => false,
      param: () => null,
      query: (n) => (n === 'realtimeClient' ? client : null),
      achievement: (c, n) => applyAchievementProgress(ach, c, n),
      grantAchievement: (id) => { granted.push(id); return true; },
      award() {},
      refreshPack() {},
      playSound() {},
      updateHud() {},
      save() {},
      setData() {},
      pushActivity: (l) => lines.push(String(l)),
      toast: (l) => lines.push(String(l)),
    };
    soloFeatsFeature.init(engine);
    soloFeatsFeature.restore({}, engine);
    soloFeatsFeature.onStreetEnter({ tsid: engine.streetTsid }, engine);

    const t = Date.now();
    client.deliver({ t: 'feat_state', now: t, run: 6460, feat: 'animal_love', start: t - 600_000, end: t + 3600_000, total: 3, goal: 150, bonus: 300, super: 450, count: 1, mine: 3, place: 1, top: [] });

    const msg1 = {
      t: 'feat_run_first',
      id: 'feat-f-4zg-8-1',
      feat: 'animal_love',
      run: 6460,
      counters: [{ counter: 'feats:contributed', n: 1 }],
      grants: ['quick_on_your_feat'],
      remaining: 147,
    };
    client.deliver(msg1);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(getAchievementProgress(ach, 'feater_of_glory').conditions[0].current, 1);
    assert.deepEqual(granted, ['quick_on_your_feat']);
    assert.ok(lines.some((l) => /Heebo's Happy Accident/.test(l) && /147/.test(l)));
    assert.ok(client.sent.some((m) => m.kind === 'feat_ack' && m.id === 'feat-f-4zg-8-1'));

    // Duplicate delivery of same run id: does not double-count or re-toast, still acks.
    lines.length = 0;
    client.sent.length = 0;
    client.deliver(msg1);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(getAchievementProgress(ach, 'feater_of_glory').conditions[0].current, 1);
    assert.deepEqual(lines, []);
    assert.ok(client.sent.some((m) => m.kind === 'feat_ack' && m.id === 'feat-f-4zg-8-1'));

    // Owed delivery from an earlier run still counts feats:contributed & acks, without showing stale run toast.
    lines.length = 0;
    client.sent.length = 0;
    client.deliver({
      t: 'feat_run_first',
      id: 'feat-f-4z5-8-1',
      feat: 'animal_love',
      run: 6449,
      counters: [{ counter: 'feats:contributed', n: 1 }],
      grants: [],
      remaining: 100,
    });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(getAchievementProgress(ach, 'feater_of_glory').conditions[0].current, 2);
    assert.deepEqual(lines, []);
    assert.ok(client.sent.some((m) => m.kind === 'feat_ack' && m.id === 'feat-f-4z5-8-1'));

    // 15 more distinct runs unlock Feater of Glory (17 total).
    for (let i = 0; i < 15; i += 1) {
      const runNum = 6470 + i;
      client.deliver({
        t: 'feat_run_first',
        id: `feat-f-${runNum.toString(36)}-8-1`,
        feat: 'animal_love',
        run: runNum,
        counters: [{ counter: 'feats:contributed', n: 1 }],
        grants: [],
        remaining: 149,
      });
    }
    await new Promise((r) => setTimeout(r, 30));
    assert.ok(ach.unlocked.includes('feater_of_glory'));
  });
});

describe('#2288 hi-signs-feature tracks daily counts and grants on hi_state', () => {
  it('updates daily from hi_state/hi_said/hi_bonus, grants on hi_state, and resets on new day', () => {
    hiSignsFeature._reset();
    // Solo mode returns null for hiDailyCounts.
    assert.equal(hiSignsFeature.hiDailyCounts(), null);

    const client = fakeClient();
    const granted = [];
    const engine = {
      mode: 'multiplayer',
      started: true,
      pc: { mood: 50, moodMax: 100 },
      player: { x: 100, y: 100 },
      query: (n) => (n === 'realtimeClient' ? client : null),
      achievement() {},
      grantAchievement: (id) => { granted.push(id); return true; },
      pushActivity() {},
      playSound() {},
      floatText() {},
      updateHud() {},
      save() {},
      setData() {},
    };
    hiSignsFeature._attachMp(engine, client);

    const day0 = 1000;
    const nowDay0 = GAME_EPOCH_MS + day0 * GAME_DAY_MS + 1000;
    client.deliver({
      t: 'hi_state',
      day: day0,
      variant: 'bats',
      butler: 'stars',
      board: { bats: 1 },
      yesterday: {},
      held: 0,
      daily: { saidHi: 12, jackpot: 5 },
      grant: ['hi_and_mighty'],
    });
    assert.deepEqual(hiSignsFeature.hiDailyCounts(nowDay0), { saidHi: 12, jackpot: 5 });
    assert.deepEqual(granted, ['hi_and_mighty']);

    client.deliver({
      t: 'hi_said',
      variant: 'bats',
      random: false,
      target: { id: 2, name: 'Bo' },
      infected: false,
      bonus: false,
      mood: 5,
      counters: [],
      grant: [],
      daily: { saidHi: 13, jackpot: 5 },
    });
    assert.deepEqual(hiSignsFeature.hiDailyCounts(nowDay0), { saidHi: 13, jackpot: 5 });

    client.deliver({
      t: 'hi_bonus',
      variant: 'bats',
      color: '#353535',
      other: { id: 2, name: 'Bo' },
      mood: 10,
      counters: [['hi_jackpot:2', 1]],
      grant: [],
      daily: { saidHi: 13, jackpot: 6 },
    });
    assert.deepEqual(hiSignsFeature.hiDailyCounts(nowDay0), { saidHi: 13, jackpot: 6 });

    // Game day rolls over -> resets daily counts cleanly.
    const nowDay1 = GAME_EPOCH_MS + (day0 + 1) * GAME_DAY_MS + 1000;
    assert.deepEqual(hiSignsFeature.hiDailyCounts(nowDay1), { saidHi: 0, jackpot: 0 });

    // Explicit onNewDay also resets daily counts.
    client.deliver({ t: 'hi_state', day: day0 + 1, variant: '', butler: 'stars', board: {}, yesterday: {}, held: 0, daily: { saidHi: 4, jackpot: 2 } });
    assert.deepEqual(hiSignsFeature.hiDailyCounts(nowDay1), { saidHi: 4, jackpot: 2 });
    hiSignsFeature.onNewDay(nowDay1 + GAME_DAY_MS, engine);
    assert.deepEqual(hiSignsFeature.hiDailyCounts(nowDay1 + GAME_DAY_MS), { saidHi: 0, jackpot: 0 });

    hiSignsFeature._reset();
  });
});

describe('#2288 achievements.js surfaces daily progress for Hi and Mighty & Social Butterfly', () => {
  it('shows progress rows, labels, and to-go counts while locked, and omits them when unlocked or solo', () => {
    const state = createAchievementState();

    // Without hiDaily (solo / default): existing behavior preserved.
    const soloRows = browseAchievementLog(state);
    const soloMighty = soloRows.find((r) => r.def.classTsid === 'hi_and_mighty');
    assert.equal(soloMighty.status, 'locked');
    assert.deepEqual(soloMighty.conditions, []);

    // With hiDaily at 0: shows 0/17 and 0/53 as locked (Not started).
    const zeroRows = browseAchievementLog(state, { hiDaily: { saidHi: 0, jackpot: 0 } });
    const zMighty = zeroRows.find((r) => r.def.classTsid === 'hi_and_mighty');
    const zButterfly = zeroRows.find((r) => r.def.classTsid === 'social_butterfly');
    assert.equal(zMighty.status, 'locked');
    assert.equal(zButterfly.status, 'locked');
    assert.equal(achievementConditionText(zMighty.conditions[0]), 'Mega-His today: 0 / 17');
    assert.equal(achievementConditionText(zButterfly.conditions[0]), 'Players greeted today: 0 / 53');
    assert.equal(badgeToGo(zMighty), '');
    assert.equal(badgeToGo(zButterfly), '');

    // With hiDaily > 0: status becomes 'progress', to-go text works, player words clean.
    const progRows = browseAchievementLog(state, { status: 'progress', hiDaily: { saidHi: 20, jackpot: 9 } });
    const pMighty = progRows.find((r) => r.def.classTsid === 'hi_and_mighty');
    const pButterfly = progRows.find((r) => r.def.classTsid === 'social_butterfly');
    assert.ok(pMighty && pButterfly, 'both appear under In Progress filter');
    assert.equal(achievementConditionText(pMighty.conditions[0]), 'Mega-His today: 9 / 17');
    assert.equal(achievementConditionText(pButterfly.conditions[0]), 'Players greeted today: 20 / 53');
    assert.equal(badgeToGo(pMighty), '8 to go');
    assert.equal(badgeToGo(pButterfly), '33 to go');
    assert.ok(isPlayerWords('Mega-His today'));
    assert.ok(isPlayerWords('Players greeted today'));

    // Once unlocked, synthetic daily condition is omitted.
    unlockAchievement(state, 'hi_and_mighty');
    const afterUnlock = browseAchievementLog(state, { hiDaily: { saidHi: 20, jackpot: 0 } });
    const uMighty = afterUnlock.find((r) => r.def.classTsid === 'hi_and_mighty');
    assert.equal(uMighty.status, 'unlocked');
    assert.deepEqual(uMighty.conditions, []);
  });
});
