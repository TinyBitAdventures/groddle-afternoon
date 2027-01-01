/**
 * I1479: names in a crowd. A name is drawn only where it touches no other: party, buddies, then the nearest; the
 * rest show when pointed at. Run: node --test tests/crowd-names-i1479.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { CROWD_NAMES, NAME_RANK, createCrowdNames, namesTouch, namesWithRoom } from '../public/js/crowd-names.js?v=7050029d';

const me = { x: 0, y: 0 };
/** A player standing at x with a name `w` wide. */
const at = (id, x, { rank = NAME_RANK.other, w = 80, y = 0 } = {}) => ({ id, x, y: y - 170, w, h: 22, px: x, py: y, rank });
const crowd = (n, step = 20) => Array.from({ length: n }, (_, i) => at(i + 1, (i - n / 2) * step, { w: 50 + ((i * 37) % 70) }));
const ids = (s) => [...s].sort((a, b) => a - b);

describe('names in a crowd (I1479)', () => {
  it('with room for all, every name shows at once, as before', () => {
    const names = createCrowdNames();
    assert.deepEqual(ids(names.step(0, () => [at(1, -200), at(2, 0), at(3, 200)], { me })), [1, 2, 3]);
  });

  it('no two drawn names ever touch, and every name left out would touch one', () => {
    for (const n of [5, 14, 70]) {
      const rows = crowd(n);
      const got = namesWithRoom(rows, { me });
      const on = rows.filter((r) => got.has(r.id));
      for (const a of on) for (const b of on) if (a !== b) assert.equal(namesTouch(a, b), false);
      for (const off of rows.filter((r) => !got.has(r.id))) assert.ok(on.some((a) => namesTouch(a, off)), `${off.id} had room`);
    }
  });

  it('party first, then buddies, then the nearest', () => {
    const rows = [at(1, 5), at(2, 30, { rank: NAME_RANK.buddy }), at(3, 60, { rank: NAME_RANK.party }), at(4, -60), at(5, -90)];
    assert.deepEqual(ids(namesWithRoom(rows, { me })), [3, 4]);
    assert.deepEqual(ids(namesWithRoom(rows.filter((r) => r.id !== 3), { me })), [2, 4]);
    assert.deepEqual(ids(namesWithRoom(rows, { me, pointed: new Set([1]) })), [1, 5]);
  });

  it('two players side by side do not take turns as you walk between them', () => {
    const names = createCrowdNames();
    const rows = () => [at(1, -30), at(2, 30)];
    assert.deepEqual(ids(names.step(0, rows, { me: { x: -10, y: 0 } })), [1]);
    let t = 0;
    for (const x of [5, -5, 15, -15, 18]) {
      t += 1000;
      assert.deepEqual(ids(names.step(t, rows, { me: { x, y: 0 } })), [1], `at ${x}`);
    }
    assert.deepEqual(ids(names.step(9000, rows, { me: { x: 90, y: 0 } })), [], 'the other is well nearer: 1 makes room');
    assert.deepEqual(ids(names.step(9700, rows, { me: { x: 90, y: 0 } })), [2]);
  });

  it('a name left out comes back only after it has had room a while', () => {
    const names = createCrowdNames();
    let b = 30;
    const rows = () => [at(1, 0), at(2, b)];
    assert.deepEqual(ids(names.step(0, rows, { me })), [1]);
    b = 300;
    assert.deepEqual(ids(names.step(1000, rows, { me })), [1]);
    assert.deepEqual(ids(names.step(1400, rows, { me })), [1]);
    b = 30;
    assert.deepEqual(ids(names.step(1600, rows, { me })), [1]);
    b = 300;
    names.step(2000, rows, { me });
    assert.deepEqual(ids(names.step(2000 + CROWD_NAMES.backMs, rows, { me })), [1, 2]);
  });

  it('pointing shows a name at once, and it stays a moment after', () => {
    const names = createCrowdNames();
    const rows = () => [at(1, 0), at(2, 30)];
    names.step(0, rows, { me });
    assert.deepEqual(ids(names.step(16, rows, { me, point: 2 })), [2], 'no wait for the next look');
    assert.deepEqual(ids(names.step(40, rows, { me })), [2]);
    assert.deepEqual(ids(names.step(1000, rows, { me })), [2]);
    names.step(1300, rows, { me });
    assert.deepEqual(ids(names.step(1300 + CROWD_NAMES.backMs, rows, { me })), [1]);
    assert.deepEqual(ids(names.step(3000, rows, { me, point: 2 })), [2]);
    assert.deepEqual(ids(names.step(3016, rows, { me, point: 1 })), [1], 'the next one pointed at takes over at once');
  });

  it('is cheap: the boxes are asked for five times a second, and the same answer is the same Set', () => {
    const names = createCrowdNames();
    const rows = crowd(70);
    let asked = 0;
    let set = null;
    let changes = 0;
    for (let t = 0; t < 2000; t += 16) {
      const s = names.step(t, () => { asked += 1; return rows; }, { me });
      if (s !== set) { set = s; changes += 1; }
    }
    assert.ok(asked <= 11, `${asked}`);
    assert.equal(changes, 1);
  });

  it('the game measures a name once, and keeps bubbles and marks as they are', () => {
    const src = readFileSync(new URL('../public/js/features/realtime-feature.js', import.meta.url), 'utf8');
    const draw = src.slice(src.indexOf('function nameRows()'), src.indexOf('function drawRemotes(t)'));
    assert.doesNotMatch(draw, /\.width|\.height|getBounds|getBoundingClientRect/);
    assert.doesNotMatch(draw, /artHeight|typing/);
    assert.match(readFileSync(new URL('../public/js/features/party-feature.js', import.meta.url), 'utf8'), /partyMemberIds\(\) \{\n    return session\?\.party\?\.members\.map\(\(m\) => m\.id\) \|\| null;/);
  });
});
