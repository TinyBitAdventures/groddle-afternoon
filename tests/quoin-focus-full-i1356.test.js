/**
 * I1356 (Austin 2026-12-31): Quoin Focus's switch that leaves energy and mood quoins while that meter
 * is full. Off to begin with, each kind by its own meter, 95 percent is full until it falls below 90.
 * Run: node --test tests/quoin-focus-full-i1356.test.js
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import * as QF from '../public/js/quoin-focus.js?v=bbaa46fd';
import { quoinFocusFeature as feature } from '../public/js/features/quoin-focus-feature.js?v=6fcbf126';

const none = QF.normalizeQuoinFocus();
const on = QF.setLeaveFull(none, true);

describe('the rule', () => {
  it('is off to begin with, and in a save from before it', () => {
    assert.equal(none.leaveFull, undefined);
    assert.equal(QF.normalizeQuoinFocus({ ignored: ['mood'], leaveFull: 'yes' }).leaveFull, undefined);
    assert.deepEqual(on, { ignored: [], leaveFull: true });
    assert.deepEqual(QF.setLeaveFull(on, false), none);
  });

  it('full from 95 percent, and until it falls below 90', () => {
    assert.equal(QF.FULL_AT, 0.95);
    assert.deepEqual([94.9, 95, 100, 130].map((v) => QF.meterFull(v, 100)), [false, true, true, true]);
    assert.deepEqual([94, 90, 89.9].map((v) => QF.meterFull(v, 100, true)), [true, true, false]);
    assert.equal(QF.meterFull(1900, 2000), true, 'a large tank by its own size');
    for (const bad of [undefined, NaN, null]) assert.equal(QF.meterFull(bad, 100), false);
    assert.equal(QF.meterFull(100, undefined), false);
  });

  it('each kind looks at its own meter; mystery and the rest are always collected', () => {
    const left = (full) => QF.FOCUS_KINDS.filter((typeId) => QF.quoinIgnored(on, { typeId }, { owned: true, full }));
    assert.deepEqual(left({ energy: true, mood: false }), ['energy']);
    assert.deepEqual(left({ energy: false, mood: true }), ['mood']);
    assert.deepEqual(left({ energy: true, mood: true }), ['mood', 'energy']);
    assert.deepEqual(left(null), []);
    assert.equal(QF.quoinIgnored(none, { typeId: 'energy' }, { owned: true, full: { energy: true } }), false, 'only with the switch');
    assert.equal(QF.quoinIgnored(on, { typeId: 'energy' }, { owned: false, full: { energy: true } }), false, 'only with the card');
    assert.equal(QF.quoinIgnored(on, { typeId: 'energy' }, { owned: true, here: false, full: { energy: true } }), false, 'not where every quoin counts');
  });

  it('stays as it is while kinds are chosen', () => {
    for (const s of [QF.setIgnored(on, 'xp', true), QF.focusOn(on, 'xp'), QF.collectEveryKind(QF.focusOn(on, 'xp')), QF.applyQuoinRow(QF.focusOn(on, 'xp'), 'mood', 'all')]) assert.equal(s.leaveFull, true);
  });
});

describe('the feature', () => {
  afterEach(() => feature.restore(null));
  let clock = 5e6;
  const tick = (e) => feature.onTick(16, (clock += 1000), e);
  function street(kinds, pc, over = {}) {
    const quoins = kinds.map((typeId, i) => ({ typeId, x: i * 100, y: 0, alpha: 1, filters: null }));
    return {
      PIXI: { GlProgram: { from: () => ({}) }, GpuProgram: { from: () => ({}) }, UniformGroup: class { constructor(u) { this.uniforms = u; } update() {} }, Filter: class {} },
      pc: { imaginationUpgrades: ['quoin_focus'], energyMax: 100, ...pc }, quoins, streetTsid: 'LTEST', data: {}, transientInstance: () => null, query: () => null, save() {}, setData(k, v) { this.data[k] = v; }, ...over,
    };
  }
  const asked = (e) => e.quoins.map((q) => feature.quoinIgnored(q, e));

  it('greys and leaves them while full, and lets go once there is room', () => {
    const e = street(['energy', 'mood', 'xp', 'mystery'], { energy: 100, mood: 60 });
    feature.restore({ ignored: [], leaveFull: true });
    feature.onStreetEnter({}, e);
    tick(e);
    assert.deepEqual(e.quoins.map((q) => q.alpha), [QF.GREY_ALPHA, 1, 1, 1]);
    assert.equal(e.data.quoinFocusFull, 'energy');
    assert.deepEqual(asked(e), [true, null, null, null]);
    e.pc.energy = 92;
    tick(e);
    assert.deepEqual(asked(e), [true, null, null, null], 'no flicker on the way down');
    e.pc.energy = 89;
    assert.deepEqual(asked(e), [null, null, null, null], 'collected from the same moment, before the next look');
    tick(e);
    assert.deepEqual(e.quoins.map((q) => q.alpha), [1, 1, 1, 1]);
    e.pc.energy = 92;
    assert.deepEqual(asked(e), [null, null, null, null], 'nor on the way up');
    assert.deepEqual(feature.save(), { ignored: [], leaveFull: true });
  });

  it('rests in Paradise, a race or a game, and in the quest about quoins', () => {
    feature.restore({ ignored: [], leaveFull: true });
    for (const over of [{ transientInstance: () => ({ kind: 'paradise' }) }, { query: (h) => (h === 'questRoomQuoins' ? 'all' : null) }]) {
      const e = street(['energy', 'mood'], { energy: 100, mood: 100 }, over);
      tick(e);
      assert.deepEqual(asked(e), [null, null]);
      assert.deepEqual(e.quoins.map((q) => q.alpha), [1, 1]);
    }
  });
});
