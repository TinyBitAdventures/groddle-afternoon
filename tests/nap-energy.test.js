/**
 * A nap at home gives a little energy back (ours, an invention; Austin approved 2026-12-10).
 *
 * Napping on a bed: +1% of max energy every 2 minutes; lying on a sofa or a bed: half that (+1% every
 * 4 minutes); sitting: none. At most 20% of max energy a game day, naps and lying together, kept in
 * the nap state beside the mood. Only in your own homes (a visitor's bed gives nothing), only while
 * the tab is visible. While napping or lying the periodic energy loss pauses (energy-decay skip
 * 'resting'). The nap's +1 mood stays as it was.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { NAP_MOOD, NAP_EVERY_MS, REST_ENERGY, REST_ENERGY_TEXT, napStep, normalizeNapState, restEnergyCap, restEnergyStep, restKind } from '../public/js/sit-lie.js?v=dc7cabc7';
import { energyLossSkip } from '../public/js/energy-decay.js?v=99298048';

const DAY = '2026-12-10';
const MIN = 60 * 1000;

/** Runs the clock for `ms` in steps of `step`, returning the energy given and the last state. */
function run(state, ms, opts, step = 1000) {
  let s = state;
  let energy = 0;
  let capped = 0;
  for (let t = 0; t < ms; t += step) {
    const r = restEnergyStep(s, { day: DAY, dtMs: step, energyMax: 100, own: true, visible: true, ...opts });
    s = r.state;
    energy += r.energy;
    if (r.capped) capped += 1;
  }
  return { state: s, energy, capped };
}

describe('the rest energy rates (js/sit-lie.js restEnergyStep)', () => {
  it('napping on a bed: +1% of max energy every 2 minutes', () => {
    assert.equal(REST_ENERGY.share, 0.01);
    assert.equal(REST_ENERGY.napEveryMs, 2 * MIN);
    assert.equal(run(null, 2 * MIN - 1000, { pose: 'nap_bed' }).energy, 0, 'not before 2 minutes');
    assert.equal(run(null, 2 * MIN, { pose: 'nap_bed' }).energy, 1);
    assert.equal(run(null, 10 * MIN, { pose: 'nap_bed' }).energy, 5);
    // A bigger tank gains its 1%, fractions banked: 250 max is 2.5 every 2 minutes, 5 in 4.
    assert.equal(run(null, 2 * MIN, { pose: 'nap_bed', energyMax: 250 }).energy, 2);
    assert.equal(run(null, 4 * MIN, { pose: 'nap_bed', energyMax: 250 }).energy, 5);
  });

  it('lying on a sofa or a bed: half that, +1% every 4 minutes; sitting: none', () => {
    assert.equal(run(null, 2 * MIN, { pose: 'lie_sofa' }).energy, 0);
    assert.equal(run(null, 4 * MIN, { pose: 'lie_sofa' }).energy, 1);
    assert.equal(run(null, 8 * MIN, { pose: 'lie_bed' }).energy, 2);
    for (const pose of ['sit_chair', 'sit_sofa', 'sit_armchair', 'sit_ground', '', null]) assert.equal(run(null, 30 * MIN, { pose }).energy, 0, String(pose));
    assert.deepEqual(['nap_bed', 'lie_bed', 'lie_sofa', 'sit_ground'].map(restKind), ['nap', 'lie', 'lie', '']);
  });

  it('at most 20% of max energy a game day, naps and lying together; a new day starts again', () => {
    assert.equal(REST_ENERGY.dayCap, 0.2);
    assert.equal(restEnergyCap(100), 20);
    const a = run(null, 30 * MIN, { pose: 'nap_bed' });
    assert.equal(a.energy, 15);
    const b = run(a.state, 60 * MIN, { pose: 'lie_bed' });
    assert.equal(a.energy + b.energy, 20, 'capped across naps and lying');
    assert.equal(b.capped, 1, 'the cap is said once');
    assert.equal(run(b.state, 60 * MIN, { pose: 'nap_bed' }).energy, 0);
    const next = restEnergyStep(b.state, { day: '2026-12-11', dtMs: 2 * MIN, pose: 'nap_bed', energyMax: 100, own: true, visible: true });
    assert.equal(next.energy, 1, 'tomorrow');
    assert.equal(REST_ENERGY_TEXT.rested, "You feel rested. Napping won't give more energy until tomorrow.");
  });

  it("only in your own home: a visitor's bed gives nothing", () => {
    assert.equal(run(null, 30 * MIN, { pose: 'nap_bed', own: false }).energy, 0);
  });

  it('a hidden tab gives nothing (the clock runs only while the game is seen)', () => {
    assert.equal(run(null, 30 * MIN, { pose: 'nap_bed', visible: false }).energy, 0);
    const half = run(null, MIN, { pose: 'nap_bed' });
    assert.equal(run(half.state, 30 * MIN, { pose: 'nap_bed', visible: false }).state.restMs, half.state.restMs, 'not banked while hidden');
  });

  it('a full tank takes nothing and banks no more than a point', () => {
    const r = run(null, 30 * MIN, { pose: 'nap_bed', room: 0 });
    assert.equal(r.energy, 0);
    assert.ok(r.state.bank <= 1);
    assert.equal(r.state.energy, 0, 'nothing counted toward the cap');
  });

  it("keeps the nap's mood as it was, in the same state, saved beside it", () => {
    const m = napStep(null, { day: DAY, dtMs: NAP_EVERY_MS, napping: true });
    assert.equal(m.mood, NAP_MOOD);
    const e = restEnergyStep(m.state, { day: DAY, dtMs: 2 * MIN, pose: 'nap_bed', energyMax: 100, own: true, visible: true });
    assert.equal(e.state.got, 1, 'the mood kept');
    assert.equal(e.state.energy, 1);
    const saved = normalizeNapState({ day: DAY, got: 3, energy: 7, bank: 0.5 });
    assert.deepEqual(saved, { day: DAY, got: 3, ms: 0, energy: 7, bank: 0.5, restMs: 0 });
    assert.equal(normalizeNapState({ energy: -4, bank: 'x' }).energy, 0);
  });
});

describe('the periodic energy loss pauses while resting (js/energy-decay.js)', () => {
  it("adds one more skip, 'resting', beside the others", () => {
    assert.equal(energyLossSkip({ resting: true }), 'resting');
    assert.equal(energyLossSkip({}), null);
    assert.equal(energyLossSkip({ decoMode: true, resting: true }), 'deco');
  });

  it('the feature reads it from the seat: lying or napping, not sitting', async () => {
    const { energyDecayContext } = await import('../public/js/features/energy-decay-feature.js?v=1dfb4b23');
    const ctx = (pose, id = 'h:1') => energyDecayContext({ streetTsid: 'LA5101', playerSeat: () => (pose ? { pose, id } : null) }).resting;
    assert.equal(ctx('nap_bed'), true);
    assert.equal(ctx('lie_sofa'), true);
    assert.equal(ctx('sit_chair'), false);
    assert.equal(ctx('sit_ground'), false);
    assert.equal(ctx('lie_sofa', 'ground'), false, 'I918: lying on the ground is no rest, or /lie anywhere would stop the loss');
    assert.equal(ctx(null), false);
  });
});

describe('the seats feature gives it (features/seats-feature.js)', async () => {
  const { seatsFeature } = await import('../public/js/features/seats-feature.js?v=e6c7da98');
  const { homesFeature } = await import('../public/js/features/homes-feature.js?v=90586b71');
  const bed = { id: 3, classTsid: 'furniture_bed', upgradeId: '', x: 400, y: 600, facingRight: true };

  function fakeEngine({ own = true } = {}) {
    class Node { constructor() { this.children = []; this.destroyed = false; } addChild(c) { this.children.push(c); return c; } destroy() { this.destroyed = true; } }
    class Graphics extends Node { rect() { return this; } fill() { return this; } }
    let held = null;
    const floats = [];
    const toasts = [];
    const engine = {
      mode: own ? 'solo' : 'multiplayer',
      started: true,
      streetTsid: own ? 'LA_HOME_1' : 'MPH_7_IN',
      PIXI: { Container: Node, Graphics },
      entityLayer: new Node(),
      player: { x: 330, y: 600 },
      pc: { energy: 50, energyMax: 100, mood: 50, moodMax: 100 },
      registered: [],
      register(t) { this.registered.push(t); return t; },
      unregister() {},
      data: {},
      setData(k, v) { this.data[k] = v; },
      toast(t) { toasts.push(t); },
      floatText(x, y, text) { floats.push(text); },
      save() {},
      updateHud() {},
      homeContext: () => ({ inHome: own }),
      query: () => null,
      seatPlayer: (at) => { held = { ...at }; return true; },
      standPlayer: () => { held = null; return true; },
      playerSeat: () => held,
    };
    return { engine, floats, toasts };
  }

  async function napFor(engine, minutes) {
    seatsFeature.onTick(16, Date.now(), engine);
    const target = engine.registered.find((t) => t.state.itemClass === 'furniture_bed');
    seatsFeature.runVerb(target, 'seat_nap', engine);
    assert.equal(engine.playerSeat()?.pose, 'nap_bed');
    for (let i = 0; i < minutes * 60; i += 1) seatsFeature.onTick(1000, Date.parse('2026-12-10T12:00:00Z'), engine);
  }

  it('napping in your own home floats "+1 energy" every 2 minutes, without a toast each time', async () => {
    const was = homesFeature._state;
    homesFeature._state = () => ({ scene: { room: 'interior', background: { houseX: 0 } }, decor: { placed: [bed] }, mode: null });
    try {
      const { engine, floats, toasts } = fakeEngine({ own: true });
      seatsFeature.restore(null);
      await napFor(engine, 4);
      assert.equal(engine.pc.energy, 52);
      assert.deepEqual(floats, ['+1 energy', '+1 energy']);
      assert.ok(!toasts.some((t) => /energy/.test(t)), 'no toast per gain');
      assert.equal(seatsFeature.save().nap.energy, 2, 'saved beside the mood');
      seatsFeature.onStreetClear(engine);
    } finally {
      homesFeature._state = was;
    }
  });

  it("a visitor's bed gives nothing", async () => {
    const { engine, floats } = fakeEngine({ own: false });
    seatsFeature.restore(null);
    seatsFeature.homeStorageVisit({ owner: 7, name: 'Host', room: 'interior', floor: 0, spots: { roomX: 0, pieces: [{ item: bed }] } }, engine);
    await napFor(engine, 6);
    assert.equal(engine.pc.energy, 50);
    assert.deepEqual(floats, []);
    seatsFeature.onStreetClear(engine);
  });
});
