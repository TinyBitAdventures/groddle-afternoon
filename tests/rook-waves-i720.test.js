/**
 * I720: the Rook's three waves hit about half, then three quarters, then everything, and the third
 * loses the fight. Online a player who fought can be knocked down for ten seconds at most; a friend can
 * get them up. js/rook-waves.js holds the rules, groddle-afternoon-server/rook_waves.go decides online.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { ROOK_WAVES, ROOK_WAVE_TEXT, downFromServer, nextWave, rookCard, waveChance } from '../public/js/rook-waves.js?v=6e0424ee';
import { ROOK_SOLO, createRookAttack, normalizeRookSave, rollWingBeat, rookTrantState, stepRookAttack } from '../public/js/rook-attack.js?v=6b72c65a';
import { attackFromServer } from '../public/js/rook-mp.js?v=8987f429';
import { rig } from './fixtures/rook-waves-rig.mjs';

const T0 = 1_700_000_000_000;
const go = readFileSync(new URL('../../groddle-afternoon-server/rook_waves.go', import.meta.url), 'utf8');

describe('the waves', () => {
  it('hit harder each time and there are as many as the solo fight has wing beats', () => {
    assert.deepEqual([1, 2, 3, 4, 0].map(waveChance), [0.5, 0.75, 1, 1, 0.5]);
    assert.equal(ROOK_WAVES.chances.length, ROOK_SOLO.maxWingBeats);
    const targets = Array.from({ length: 400 }, (_, i) => ({ key: `npc_piggy:${i}`, classId: 'npc_piggy' }));
    let n = 0;
    const rng = () => ((n += 1) % 100) / 100;
    assert.deepEqual([1, 2, 3].map((w) => rollWingBeat({ rooked: {} }, targets, T0, rng, waveChance(w)).length), [200, 300, 400]);
  });

  it('are counted for the pill while one is still to come', () => {
    assert.deepEqual([0, 1, 2].map((wingBeats) => nextWave({ phase: 'angry', wingBeats })), [1, 2, 3]);
    assert.equal(nextWave({ phase: 'stunned', wingBeats: 1 }), 2);
    for (const phase of ['herald', 'dead', 'departed']) assert.equal(nextWave({ phase, wingBeats: 1 }), 0, phase);
    assert.equal(nextWave(null), 0);
    const a = createRookAttack({ tsid: 'L1', now: T0, heraldMs: 0 });
    stepRookAttack(a, T0 + 600_000);
    assert.equal(ROOK_WAVE_TEXT.wave(nextWave(a)), 'Wave 2 of 3');
  });

  it('never kill a tree', () => {
    const tree = { fruitCount: 9, health: 1 };
    for (let i = 0; i < 5; i += 1) rookTrantState(tree);
    assert.deepEqual(tree, { fruitCount: 0, health: 1 });
  });
});

describe('the server and the page play by the same numbers', () => {
  const secs = (name) => Number(new RegExp(`${name}\\s*=\\s*([\\d.]+) \\* time\\.Second`).exec(go)[1]) * 1000;
  it('read from rook_waves.go', () => {
    assert.equal(secs('rookDownFor'), ROOK_WAVES.downMs);
    assert.equal(secs('rookDizzyFor'), ROOK_WAVES.dizzyMs);
    assert.equal(secs('rookHelpFor'), ROOK_WAVES.helpMs);
    assert.equal(secs('rookLoveFor'), ROOK_WAVES.loveMs);
    assert.equal(secs('rookLoveAdd'), ROOK_WAVES.loveAddMs);
    assert.equal(secs('rookLoveMax'), ROOK_WAVES.loveMaxMs);
    assert.match(go, new RegExp(`rookDownLevel = ${ROOK_WAVES.downLevel}\\b`));
    assert.match(go, new RegExp(`rookLoveEach\\s*= ${ROOK_WAVES.loveEach}\\b`));
    assert.match(go, new RegExp(`rookHelpReach = ${ROOK_WAVES.reach}\\b`));
    assert.match(go, /case n <= 1:\s*return 0\.5\s*case n == 2:\s*return 0\.75\s*\}\s*return 1/);
  });
});

describe('who is on the ground', () => {
  it('is never believed for longer than the rule, and junk is dropped', () => {
    const rows = downFromServer([{ id: 7, name: 'Ada', in: 99_999_999, by: 8, byName: 'Bo', done: 99_999 }, { id: 0, in: 5 }, { id: 9, in: 0 }, null], T0);
    assert.deepEqual(rows, [{ id: 7, name: 'Ada', until: T0 + 10_000, by: 8, byName: 'Bo', done: T0 + 3000 }]);
    assert.deepEqual(downFromServer(undefined, T0), [], 'an older server sends none');
  });

  it('is told on the card: you first, then the help, then a friend', () => {
    const me = { id: 1, name: 'Ada', until: T0 + 7400, by: 0, byName: '', done: 0 };
    const bo = { id: 2, name: 'Bo', until: T0 + 9000, by: 0, byName: '', done: 0 };
    assert.equal(rookCard({ now: T0, me: 1, down: [me, bo], near: [2] }).text, 'You are knocked down. Up in 8 s, or now if a friend helps you up.');
    const helped = rookCard({ now: T0, me: 1, down: [{ ...me, by: 2, byName: 'Bo', done: T0 + 1500 }] });
    assert.deepEqual(helped.bar, { text: 'Bo is helping you up', share: 0.5 });
    assert.deepEqual(rookCard({ now: T0, me: 1, down: [bo], near: [2] }).button, { act: 'help', id: 2, text: 'Help up' });
    const far = rookCard({ now: T0, me: 1, down: [bo], near: [] });
    assert.equal(far.button, null);
    assert.match(far.text, /Get closer/);
    assert.equal(rookCard({ now: T0, me: 1, down: [{ ...bo, by: 1, done: T0 + 3000 }], near: [2] }).bar.text, 'Helping Bo up');
    assert.equal(rookCard({ now: T0, me: 1, down: [{ ...bo, by: 3, done: T0 + 3000 }], near: [2] }), null, 'someone else has them');
    assert.equal(rookCard({ now: T0, me: 1, down: [], dizzyUntil: T0 + 12_000 }).text, 'You are dizzy and slow. 12 s');
    assert.equal(rookCard({ now: T0, me: 1, down: [] }), null);
  });

  it('needs plain words: no dashes, no digits left over', () => {
    const lines = JSON.stringify(ROOK_WAVE_TEXT) + Object.values(ROOK_WAVE_TEXT).map((f) => (typeof f === 'function' ? f('Ada') : '')).join(' ');
    assert.doesNotMatch(lines, /[\u2013\u2014]|undefined|NaN/);
  });
});

describe('knocked down online', () => {
  const down = (r, by = 0) => [{ id: 7, name: 'Ada', in: 10_000, by, byName: by ? 'Bo' : '', done: by ? 3000 : undefined }];
  const beat = (r, ev, list) => r.fire('msg:rook', { t: 'rook', street: r.tsid, attack: r.attack({ wingBeats: 1 }), rooked: {}, down: list, ev: { type: 'wing_beat', n: 1, hit: [], ...ev } });

  it('tells the server it knows about it, lies down, is held, and gets up by itself with no word from the server', () => {
    const r = rig();
    assert.equal(r.sent.find(([k]) => k === 'rook_sync')[1].w, 1);
    beat(r, { down: [7], dizzy: [] }, down(r));
    r.step(500);
    assert.equal(r.seat()?.pose, 'lie_sofa');
    assert.equal(r.feature.avatarHeld(r.engine), true);
    assert.equal(r.feature.physics(r.engine), null, 'only the pose holds you');
    r.step(9000);
    assert.equal(r.feature.avatarHeld(r.engine), true);
    r.step(1000);
    assert.equal(r.seat(), null, 'ten seconds at most, even if every message is lost');
    assert.equal(r.feature.avatarHeld(r.engine), null);
  });

  it('is slow for a while after, and so is who the wave only brushed', () => {
    const r = rig();
    beat(r, { down: [7] }, down(r));
    r.step(500);
    r.fire('msg:rook', { t: 'rook', street: r.tsid, attack: r.attack({ wingBeats: 1 }), rooked: {}, down: [], ev: { type: 'up', id: 7, name: 'Ada', by: 8, byName: 'Bo' } });
    r.step(500);
    assert.equal(r.seat(), null);
    assert.deepEqual(r.feature.physics(r.engine), { speed: 0.5, jump: 0.5 });
    assert.ok(r.lines.includes('Bo helped you up.'));
    r.step(30_000);
    assert.equal(r.feature.physics(r.engine), null);
    beat(r, { dizzy: [7], dizzyFor: 30_000 }, []);
    assert.deepEqual(r.feature.physics(r.engine), { speed: 0.5, jump: 0.5 });
    assert.equal(r.seat(), null);
  });

  it('ends with the street, the connection and the attack, and none of it is saved', () => {
    for (const end of ['street', 'socket', 'clear']) {
      const r = rig();
      beat(r, { down: [7] }, down(r));
      r.step(500);
      assert.ok(r.seat(), end);
      assert.doesNotMatch(JSON.stringify(r.feature.save()), /"down"|dizzy|felled/);
      if (end === 'street') r.feature.onStreetClear(r.engine);
      else if (end === 'socket') {
        r.fire('state', { state: 'offline' });
        r.step(500);
      } else {
        r.fire('msg:rook', { t: 'rook', street: r.tsid, attack: null, rooked: {}, down: [], ev: { type: 'clear' } });
        r.step(500);
      }
      assert.equal(r.seat(), null, end);
      assert.equal(r.feature.avatarHeld(r.engine), null, end);
    }
  });

  it('an older server (no down, no window) changes nothing', () => {
    const r = rig();
    r.fire('msg:rook', { t: 'rook', street: r.tsid, attack: r.attack({}), rooked: {}, ev: { type: 'wing_beat', n: 1, hit: [] } });
    r.step(500);
    assert.equal(r.seat(), null);
    assert.equal(r.feature.physics(r.engine), null);
    assert.equal(attackFromServer(r.attack({}), r.tsid, T0).love, null);
  });
});

describe('an old save', () => {
  it('loads with no window, and a fight under way keeps its wave', () => {
    const s = normalizeRookSave({ active: { tsid: 'L1', phase: 'stunned', wingBeats: 2, recoveryAt: T0 } });
    assert.equal(s.active.wingBeats, 2);
    assert.deepEqual([s.active.loveKind, s.active.loveAt, s.active.loveEndAt, s.active.loveUsed], ['', null, null, []]);
  });
});
