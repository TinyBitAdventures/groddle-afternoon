/**
 * I1243 (Austin 2026-12-31): a first contribution made after a Feat's minimum goal is met says it counts, where
 * the game said nothing (the server's remaining is -1 past the goal, inc_feats.js 76-79).
 * Run: node --test tests/feat-past-goal-i1243.test.js
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { pastGoalLine } from '../public/js/feats-mp.js?v=67ad32a9';
import { soloFeatsFeature } from '../public/js/features/solo-feats-feature.js?v=b41fed51';

const FEAT = 'reminscequests';
const run = (total) => ({ run: 7, feat: FEAT, total, goal: 280, bonus: 560, super: 840 });

it('names the next goal and how far it is, and place once every goal is met', () => {
  assert.equal(pastGoalLine(FEAT, run(300)), 'Your help counts toward the Feat "Questing and Contesting"! The minimum goal is met, and yours goes toward the bonus goal: 260 more to go.');
  assert.match(pastGoalLine(FEAT, run(600)), /The bonus goal is met, and yours goes toward the supermegabonus goal: 240 more to go\.$/);
  assert.match(pastGoalLine(FEAT, run(900)), /Every goal is met, and yours still counts toward your place\.$/);
  // A total a moment behind the server's never says the goal is not met.
  assert.match(pastGoalLine(FEAT, run(270)), /The minimum goal is met, and yours goes toward the bonus goal\.$/);
  assert.equal(pastGoalLine(FEAT, null), '');
  assert.equal(pastGoalLine('animal_love', run(300)), '');
  for (const t of [270, 300, 600, 900]) assert.doesNotMatch(pastGoalLine(FEAT, run(t)), /[\u2013\u2014]/);
});

it('is told on feat_run_first and on feat_first, once, and never for another run', async () => {
  const listeners = new Map();
  const client = {
    sent: [], connected: true, state: 'open',
    on(type, fn) { listeners.set(type, [...(listeners.get(type) || []), fn]); return () => {}; },
    send(kind, p) { this.sent.push({ kind, ...p }); return true; },
    deliver(msg) { for (const fn of listeners.get(`msg:${msg.t}`) || []) fn(msg); },
  };
  const toasts = [];
  const engine = {
    mode: 'multiplayer', started: true, inv: {}, pc: { currants: 0, mood: 10, energy: 10, xp: 0, giantFavor: {} },
    player: { x: 0, y: 0 }, streetTsid: 'GA5101HF7F429V5', quoinState: { qurazyFound: 0 },
    hasBuff: () => false, inScene: () => false, param: () => null,
    query: (n) => (n === 'realtimeClient' ? client : null),
    achievement() {}, grantAchievement: () => true, award() {}, refreshPack() {}, playSound() {}, updateHud() {}, save() {}, setData() {},
    pushActivity() {}, toast: (l) => toasts.push(String(l)),
  };
  soloFeatsFeature.init(engine);
  soloFeatsFeature.restore({}, engine);
  soloFeatsFeature.onStreetEnter({ tsid: engine.streetTsid }, engine);
  const t = Date.now();
  client.deliver({ t: 'feat_state', now: t, run: 7, feat: FEAT, start: t - 3600_000, end: t + 3600_000, total: 300, goal: 280, bonus: 560, super: 840, count: 9, mine: 0, place: 0, top: [] });
  toasts.length = 0;
  client.deliver({ t: 'feat_run_first', feat: FEAT, run: 7, remaining: -1 });
  assert.equal(toasts.length, 1);
  assert.match(toasts[0], /260 more to go/);
  client.deliver({ t: 'feat_run_first', feat: FEAT, run: 6, remaining: -1 });
  assert.equal(toasts.length, 1, 'another run');
  const first = { t: 'feat_first', id: 'feat-f-3-9', feat: FEAT, run: 7, remaining: -1, counters: [], grants: [] };
  client.deliver(first);
  assert.equal(toasts.length, 2);
  await new Promise((r) => setTimeout(r, 20));
  client.deliver(first);
  assert.equal(toasts.length, 2, 'the same delivery again says nothing');
  // One that arrives after its run is over keeps its badges and says nothing about today's goals.
  client.deliver({ ...first, id: 'feat-f-4-9', run: 6 });
  assert.equal(toasts.length, 2);
});
