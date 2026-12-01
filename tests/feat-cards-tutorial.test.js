/**
 * Feat cards wait for the tutorial's end. A review of R58 (#771) saw "Feat First" and "Quick on Your
 * Feat" pop during the tutorial while its quest offers and the festival card were held.
 * Glitch: players/inc_feats.js feats_increment 42-43 counted nothing before has_blown_conch (the
 * Conch blown after The Last Pilgrimage of Esquibeth, items/conch.js 439, 529), so no Feat line or
 * Feat badge ever came during the intro. The remake opens the Feats to every save, so a contribution
 * in the tutorial is counted at once and its cards are shown once the tutorial has ended, never lost.
 * Run: node --test tests/feat-cards-tutorial.test.js
 */
import assert from 'node:assert/strict';
import { describe, it, afterEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { HELD_MAX, createSoloFeatState, holdFeatNotice, incrementFeat, normalizeSoloFeatState, vogTextFor } from '../public/js/solo-feats.js?v=a4799e40';
import { soloFeatsFeature } from '../public/js/features/solo-feats-feature.js?v=d6d9ffbc';
import { __newxpTest, newxpFeature } from '../public/js/features/newxp-feature.js?v=7d1243c2';
import { normalizeNewxpSave } from '../public/js/newxp.js?v=7f32e92c';
import { createFeatureHost } from '../public/js/feature-host.js?v=b695918d';
import { FEATURES } from '../public/js/features/index.js?v=e96356d9';

const ROOT = join(import.meta.dirname, '..');
const host = createFeatureHost(FEATURES);

function fakeEngine(extra = {}) {
  const calls = { achievement: [], grant: [], award: [], activity: [], toast: [], data: {} };
  return {
    started: true,
    inv: {},
    player: { x: 100, y: 500 },
    streetTsid: 'GLI32G3NUTD100I',
    questState: { completed: [] },
    quoinState: { qurazyFound: 0 },
    hasBuff: () => false,
    inScene: () => false,
    param: () => null,
    achievement: (counter, amount) => calls.achievement.push([counter, amount]),
    grantAchievement: (id) => { calls.grant.push(id); return true; },
    award: (payload) => calls.award.push(payload),
    pushActivity: (line) => calls.activity.push(line),
    toast: (line) => calls.toast.push(line),
    refreshPack() {},
    playSound() {},
    updateHud() {},
    save() {},
    setData: (k, v) => { calls.data[k] = String(v); },
    calls,
    ...extra,
  };
}

/** A fake realtime client (as tests/g345-mp.test.js): records sends, delivers server messages. */
function fakeClient() {
  const listeners = new Map();
  return {
    state: 'online',
    me: { id: 7, name: 'Ada' },
    sent: [],
    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
      return () => listeners.get(type).delete(fn);
    },
    send(kind, payload) { this.sent.push({ kind, ...payload }); return true; },
    deliver(msg) { for (const fn of listeners.get(`msg:${msg.t}`) || []) fn(msg); },
    emit(type) { for (const fn of listeners.get(type) || []) fn(); },
  };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('Feat cards during the tutorial', () => {
  afterEach(() => {
    __newxpTest.save = normalizeNewxpSave({ status: 'off' });
  });

  it('the tutorial holds Feat cards from its start to its end, as it holds quest offers', () => {
    const engine = { streetTsid: 'GLI32G3NUTD100I' };
    __newxpTest.save = normalizeNewxpSave({ status: 'active', stage: 'skill' });
    assert.equal(newxpFeature.holdFeatCards(engine), true);
    assert.equal(host.held('holdFeatCards', engine), true, 'features.held asks every feature');
    __newxpTest.save = normalizeNewxpSave({ status: 'done', stage: 'done' });
    assert.equal(newxpFeature.holdFeatCards(engine), null);
    assert.equal(host.held('holdFeatCards', engine), false);
    __newxpTest.save = normalizeNewxpSave({ status: 'skipped' });
    assert.equal(host.held('holdFeatCards', engine), false);
    // game.js asks the composed hold.
    const game = readFileSync(join(ROOT, 'public/game.js'), 'utf8');
    assert.match(game, /featCardsHeld: \(\) => features\.held\('holdFeatCards', engine\)/);
  });

  it('solo: a pet in the tutorial counts at once; Feat First, Quick on Your Feat and the line wait for the end', () => {
    let held = true;
    const engine = fakeEngine({ featCardsHeld: () => held });
    soloFeatsFeature.restore(undefined, engine);
    soloFeatsFeature.onEvent('npc_piggy:pet', 1, engine);
    // Counted: the Feat's progress moved.
    assert.equal(soloFeatsFeature.save().progress.animal_love.value, 1);
    // Nothing shown: no badge counters, no grants, no vog line, no award.
    assert.deepEqual(engine.calls.achievement, []);
    assert.deepEqual(engine.calls.grant, []);
    assert.deepEqual(engine.calls.toast, []);
    assert.deepEqual(engine.calls.award, []);
    // Saved with the slice: a reload before the end loses nothing.
    const slice = JSON.parse(JSON.stringify(soloFeatsFeature.save()));
    assert.equal(slice.held.length, 1);
    soloFeatsFeature.restore(slice, engine);
    soloFeatsFeature.onTick(16, Date.now(), engine);
    assert.deepEqual(engine.calls.achievement, [], 'still held while the tutorial runs');
    // The tutorial ends: the cards come, once.
    held = false;
    soloFeatsFeature.onTick(16, Date.now(), engine);
    assert.ok(engine.calls.achievement.some(([c]) => c === 'feats:contributed'), 'Feat First (feats:contributed 1)');
    assert.ok(engine.calls.grant.includes('quick_on_your_feat'));
    assert.ok(engine.calls.toast.includes(vogTextFor('animal_love', 49)), 'the Feat\'s line');
    assert.equal(soloFeatsFeature.save().held.length, 0);
    const n = engine.calls.achievement.length;
    soloFeatsFeature.onTick(16, Date.now(), engine);
    assert.equal(engine.calls.achievement.length, n, 'shown once');
    // After the tutorial, a contribution shows as before.
    soloFeatsFeature.onEvent('npc_piggy:pet', 1, engine);
    assert.ok(engine.calls.grant.length > 1, 'down_to_the_wire on the next contribution, straight away');
  });

  it('solo: a Feat completed in the tutorial gives its rock and Feat Completed! after it', () => {
    let held = true;
    const engine = fakeEngine({ featCardsHeld: () => held });
    soloFeatsFeature.restore(undefined, engine);
    for (let i = 0; i < 50; i += 1) soloFeatsFeature.onEvent('npc_piggy:pet', 1, engine);
    assert.equal(engine.inv.petrified_rock_small, undefined);
    assert.equal(engine.calls.award.length, 0);
    held = false;
    soloFeatsFeature.onTick(16, Date.now(), engine);
    assert.equal(engine.inv.petrified_rock_small, 1);
    assert.equal(engine.calls.award.length, 1);
    assert.equal(engine.calls.award[0].title, 'Feat Completed!');
  });

  it('the held list is small and never drops a rock or a badge', () => {
    const state = createSoloFeatState();
    const res = incrementFeat(state, 'animal_love', 1, {}, Date.now());
    holdFeatNotice(state, res);
    for (let i = 0; i < HELD_MAX + 10; i += 1) holdFeatNotice(state, { counted: true, featId: 'animal_love', amount: 1, value: 2, goal: 150, counters: [], grants: [] });
    assert.equal(state.held.length, HELD_MAX);
    assert.ok(state.held[0].counters.some((c) => c.counter === 'feats:contributed'), 'the badge row is kept');
    assert.deepEqual(normalizeSoloFeatState({ held: [{ featId: 'nope' }, 5, null] }).held, []);
    assert.deepEqual(createSoloFeatState().held, []);
  });

  it('multiplayer: feat_first waits unacked through the tutorial, then is applied and acked', async () => {
    let held = true;
    const client = fakeClient();
    const engine = fakeEngine({
      mode: 'multiplayer',
      pc: { currants: 100, mood: 10, energy: 10, xp: 0, giantFavor: {} },
      query: (name) => (name === 'realtimeClient' ? client : null),
      featCardsHeld: () => held,
    });
    soloFeatsFeature.init(engine);
    soloFeatsFeature.restore({ applied: [], rewarded: [] }, engine);
    soloFeatsFeature.onStreetEnter({ tsid: engine.streetTsid }, engine);
    const first = { t: 'feat_first', id: 'feat-f-8-7', feat: 'animal_love', run: 5348, counters: [{ counter: 'feats:contributed', n: 1 }], grants: ['quick_on_your_feat'], remaining: 149 };
    client.deliver(first);
    await tick();
    assert.deepEqual(engine.calls.achievement, []);
    assert.deepEqual(engine.calls.grant, []);
    assert.equal(client.sent.filter((m) => m.kind === 'feat_ack').length, 0, 'unacked: the server sends it again on a reload');
    held = false;
    soloFeatsFeature.onTick(16, Date.now(), engine);
    await tick();
    await tick();
    assert.deepEqual(engine.calls.achievement, [['feats:contributed', 1]]);
    assert.deepEqual(engine.calls.grant, ['quick_on_your_feat']);
    assert.equal(client.sent.filter((m) => m.kind === 'feat_ack' && m.id === 'feat-f-8-7').length, 1);
    soloFeatsFeature.restore({}, fakeEngine());
  });
});
