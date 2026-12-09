/**
 * #1120: a returning contributor's Play Cube "Join the Club" counted toward Questing and Contesting (the server
 * answered feat_counted n=1) and the player was told nothing. The server sent feat_first once ever per Feat
 * (feats.go m.st.Ever), and Feats repeat every 11 days, so a player who put into the last Questing run heard
 * nothing all this run. inc_feats.js 53-84 says the vog_text on the first contribution, and in Glitch each Feat ran
 * once. Now the server sends feat_run_first on a player's first count of each run (feats_run_first_test.go), and
 * the game shows the vog_text for it, with no badge again. Failed on main 8697a88294b (no line).
 * Run: node --test tests/feat-run-first-1120.test.js
 */
import assert from 'node:assert/strict';
import { describe, it, before } from 'node:test';
import { join } from 'node:path';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=27c8c590';
import { createQuestState, assignQuest, completeQuest } from '../public/js/quests.js?v=28ea3a78';
import { acceptOffer, turnInQuest } from '../public/js/quest-offers.js?v=7f2d4062';
import { soloFeatsFeature } from '../public/js/features/solo-feats-feature.js?v=83eefcd8';

const PUBLIC = join(import.meta.dirname, '..', 'public');

function fakeClient() {
  const listeners = new Map();
  return {
    sent: [], connected: true, state: 'open',
    on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
    send(kind, payload) { this.sent.push({ kind, ...payload }); return true; },
    deliver(msg) { for (const fn of listeners.get(`msg:${msg.t}`) || []) fn(msg); },
  };
}

describe('#1120 a counted quest on a repeat Questing run', () => {
  before(() => loadContentCatalogsFromDir(join(PUBLIC, 'assets/content')));

  it('tells the player the quest counted toward the Feat', () => {
    const qs = createQuestState();
    assignQuest(qs, 'join_club', { ignorePrereq: true });
    completeQuest(qs, 'join_club', null, Date.now() - 3 * 3600_000);
    const client = fakeClient();
    const lines = [];
    const engine = {
      mode: 'multiplayer', started: true, inv: {}, pc: { currants: 0, mood: 10, energy: 10, xp: 0, giantFavor: {} },
      player: { x: 0, y: 0 }, streetTsid: 'GA5101HF7F429V5', questState: qs, quoinState: { qurazyFound: 0 },
      hasBuff: () => false, inScene: () => false, param: () => null,
      query: (n) => (n === 'realtimeClient' ? client : null),
      achievement() {}, grantAchievement: () => true, award() {}, refreshPack() {}, playSound() {}, updateHud() {}, save() {}, setData() {},
      pushActivity: (l) => lines.push(String(l)), toast: (l) => lines.push(String(l)),
    };
    soloFeatsFeature.init(engine);
    soloFeatsFeature.restore({}, engine);
    soloFeatsFeature.onStreetEnter({ tsid: engine.streetTsid }, engine);
    const t = Date.now();
    // Run 6460 as live: goal 280, this player already has 3 this run (mine 3).
    client.deliver({ t: 'feat_state', now: t, run: 6460, feat: 'reminscequests', start: t - 22 * 3600_000, end: t + 3_600_000, total: 230, goal: 280, bonus: 560, super: 840, basis: 56, tier: 0, count: 37, mine: 3, place: 20, top: [] });
    let now = 1000;
    soloFeatsFeature.onTick(16, now, engine);
    assert.ok(acceptOffer(qs, 'join_club_reminisce', {}).ok);
    qs.active.join_club_reminisce.progress = { solved_puzzle: 1, instance_exit_via_signpost: 1 };
    assert.ok(turnInQuest(qs, 'join_club_reminisce', engine.pc, {}).ok);
    now += 1000; soloFeatsFeature.onTick(16, now, engine);
    const add = client.sent.find((m) => m.kind === 'feat_add');
    assert.equal(add?.feat, 'reminscequests', 'the client reports it (it does)');
    lines.length = 0;
    // The server counts it: no feat_first (this player is in Ever from run 6449), but this run's first count is told.
    client.deliver({ t: 'feat_run_first', feat: 'reminscequests', run: 6460, remaining: 49 });
    client.deliver({ t: 'feat_counted', feat: 'reminscequests', run: 6460, n: 1, total: 231, mine: 4, place: 20, id: add.id, done: 1, want: 1 });
    assert.ok(lines.some((l) => /Questing and Contesting/.test(l) && /49/.test(l)), `nothing told the player; lines: ${JSON.stringify(lines)}`);
    // Past the goal the vog_text is not said (inc_feats.js 76-79), and another run's line is not this one's.
    lines.length = 0;
    client.deliver({ t: 'feat_run_first', feat: 'reminscequests', run: 6460, remaining: -1 });
    client.deliver({ t: 'feat_run_first', feat: 'reminscequests', run: 6449, remaining: 10 });
    assert.deepEqual(lines, []);
  });
});
