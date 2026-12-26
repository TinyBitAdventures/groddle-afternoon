/**
 * A creature with a long body on a community map (js/map-long.js, The Decorative Dragon, 2026-12-24): it lies along its way,
 * its body follows its head, it goes where a mood sends it and says once that it got there, and its back can be walked on.
 * Run: node --test tests/map-long.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { backFloors, createLongMind, girthAt, longReach, longRows, normaliseLong, rollOf, smoothWay } from '../public/js/map-long.js?v=dbdf1f02';
import { normaliseCreature, otherSide } from '../public/js/map-creatures.js?v=c87fbc64';
import { creatureSprites, normaliseRoutine, routineProblems } from '../public/js/map-routines.js?v=6804c889';

const LONG = { skins: [{ name: 'old', sprite: 'gz_u1_old' }, { name: 'new', sprite: 'gz_u1_new' }], length: 1000, width: 100, back: true, strip: { w: 500, neck: 100, tail: 200, fin: 0.1 }, girth: [[0, 0.8], [1000, 0.2]], seat: { at: 200, w: 120 },
  limbs: { sprite: 'gz_u1_legs', w: 50, h: 50, on: [{ at: 300 }] },
  ways: { coil: { points: [[0, 0], [600, 0], [1200, 0]] }, up: { points: [[1500, -300], [1900, -600]], speed: 400, wait: 0.5, sets: ['map:there'] }, home: { points: [[0, -900], [1900, -610]], sets: ['map:home'] }, round: { points: [[0, 0], [800, 0], [800, 800], [0, 800]], loop: true } } };
const dragon = (more = {}) => ({ id: 'creature_1', sprite: 'gz_u1_head', name: 'Dragon', x: 0, y: 0, w: 200, h: 150, sheet: { cols: 4, rows: 1 }, clips: { idle: { from: 0, count: 2 }, idle_left: { from: 2, count: 2 }, walk: { from: 0, count: 1 } }, long: LONG, ...more });
const run = (mind, secs, each = () => {}) => { for (let t = 0; t < secs; t += 0.05) { mind.step(0.05); each(); } };

describe('a long body', () => {
  it('is read with every number in range, whole units of its strip, and nothing without a strip or a way', () => {
    const l = normaliseCreature(dragon()).long;
    assert.deepEqual([l.length, l.strip.units, l.seat.w, l.back], [1100, 4, 120, true]);
    assert.equal(normaliseLong({ ...LONG, skins: [] }), null);
    assert.equal(normaliseLong({ ...LONG, ways: { x: { points: [[0, 0]] } } }), null);
    const wild = normaliseLong({ ...LONG, width: 9e9, ways: { coil: { points: LONG.ways.coil.points, speed: 9e9, sway: -4 } } });
    assert.deepEqual([wild.width, wild.ways.coil.speed, wild.ways.coil.sway], [400, 900, 0]);
    assert.equal('long' in normaliseCreature({ ...dragon(), long: undefined }), false);
  });
  it('goes through its points in even steps, with no corner', () => {
    const w = smoothWay([[0, 0], [300, 0], [300, 300], [600, 300]]);
    for (const p of [[300, 0], [300, 300]]) assert.ok(Math.min(...w.map((q) => Math.hypot(q.x - p[0], q.y - p[1]))) < 9, String(p));
    for (let i = 2; i < w.length; i += 1) {
      const a = Math.atan2(w[i].y - w[i - 1].y, w[i].x - w[i - 1].x) - Math.atan2(w[i - 1].y - w[i - 2].y, w[i - 1].x - w[i - 2].x);
      assert.ok(Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.35, `bend at ${i}`);
    }
  });
  it('lies along its way as the street opens, and its body follows where its head has been', () => {
    const l = normaliseCreature(dragon()).long;
    const mind = createLongMind(l, { calm: true });
    mind.go('coil', true);
    assert.ok(Math.abs(mind.at(0).x - 1200) < 13 && Math.abs(mind.at(500).x - 700) < 13);
    assert.equal(mind.moving, false);
    mind.go('up');
    const trail = [];
    run(mind, 8, () => trail.push({ ...mind.at(0, {}) }));
    const neck = mind.at(300);
    assert.ok(Math.min(...trail.map((p) => Math.hypot(p.x - neck.x, p.y - neck.y))) < 14, 'the neck is where the head was');
    assert.ok(Math.hypot(mind.at(0).x - 1900, mind.at(0).y + 600) < 14, 'and the head has got there');
  });
  it('says once that it has got there, waits first when asked, and stays when it is there already', () => {
    const mind = createLongMind(normaliseCreature(dragon()).long);
    mind.go('coil', true);
    assert.deepEqual(mind.arrived(), []);
    mind.go('up');
    run(mind, 0.4);
    assert.ok(Math.abs(mind.at(0).x - 1200) < 16, 'not off yet');
    let said = 0;
    run(mind, 8, () => { if (mind.arrived()?.includes('map:there')) said += 1; });
    assert.equal(said, 1);
    const at = { ...mind.at(0, {}) };
    mind.go('home');
    assert.deepEqual(mind.arrived(), ['map:home']);
    run(mind, 1);
    assert.ok(Math.hypot(mind.at(0).x - at.x, mind.at(0).y - at.y) < 14, 'that way ends where it lies');
  });
  it('goes all the same on a trip, though it ends where it lies', () => {
    const l = normaliseLong({ ...LONG, ways: { home: { points: [[0, 0], [1200, 0]] }, tour: { points: [[1500, -300], [600, -700], [0, 0], [1200, 0]], trip: true, sets: ['map:flown'] } } });
    const mind = createLongMind(l, { calm: true });
    mind.go('home', true);
    mind.arrived();
    mind.go('tour');
    assert.equal(mind.arrived(), null);
    let high = 0; let said = 0;
    run(mind, 30, () => { high = Math.min(high, mind.at(0).y); if (mind.arrived()) said += 1; });
    assert.ok(high < -600 && said === 1 && Math.abs(mind.at(0).x - 1200) < 14, `${high} ${said}`);
    mind.go('home');
    assert.equal(mind.moving, false, 'and is home');
  });
  it('goes round and round without running out of road', () => {
    const mind = createLongMind(normaliseCreature(dragon()).long);
    mind.go('round', true);
    run(mind, 120, () => { const p = mind.at(0); assert.ok(p.x > -300 && p.x < 1100 && p.y > -300 && p.y < 1100); });
  });
  it('is never upside down: it has rolled half way round by the time it heads left', () => {
    assert.deepEqual([rollOf(1), rollOf(0), rollOf(-1)], [0, Math.PI / 2, Math.PI]);
    const l = normaliseCreature(dragon()).long;
    const rows = longRows(l);
    assert.equal(rows.at(-1).d, l.length);
    assert.ok(rows.every((r) => r.u >= 0 && r.u <= 1));
    assert.ok(girthAt(l.girth, 0) > girthAt(l.girth, 900));
  });
  it('can be walked on where it lies, in front of things and not too steep', () => {
    const l = normaliseCreature(dragon()).long;
    const mind = createLongMind(l, { calm: true });
    mind.go('coil', true);
    const f = backFloors(l, mind);
    assert.ok(f.length > 4 && f.every((p) => p.x1 < p.x2 && p.y1 < 0));
    assert.deepEqual(backFloors({ ...l, back: false }, mind), []);
    // A stair that comes up through a floor ends there.
    const up = createLongMind(normaliseLong({ ...LONG, ways: { coil: { points: [[0, 0], [1200, -600]] } } }), { calm: true });
    up.go('coil', true);
    const top = Math.min(...backFloors(l, up, [{ x1: 400, y1: -380, x2: 1100, y2: -380 }]).map((p) => p.y2));
    assert.ok(top < -300 && top > -420, String(top));
    assert.equal(longReach({ creatures: [dragon()] }, normaliseCreature).length, f.length);
  });
  it('shows its other side facing left, and its pictures are counted as its own', () => {
    const n = normaliseCreature(dragon());
    assert.deepEqual([otherSide(n, 0), otherSide(n, 1), otherSide(n, 3)], [2, 3, 3]);
    assert.deepEqual(creatureSprites(dragon()), ['gz_u1_head', 'gz_u1_old', 'gz_u1_new', 'gz_u1_legs']);
  });
  it('a mood names its way and its skin, and what a way sets counts as set', () => {
    const c = dragon({ moods: [{ when: ['map:there'], way: 'up', skin: 'new' }], verbs: [{ label: 'Climb on', pose: 'ride', needs: ['map:there'] }] });
    assert.deepEqual([normaliseRoutine(c, c.clips, { says: 8, line: 160, about: 60 }).moods[0].way, normaliseCreature(c).verbs[0].pose], ['up', 'ride']);
    assert.deepEqual(routineProblems([{ key: 'a', creatures: [c] }], normaliseCreature), []);
  });
});
