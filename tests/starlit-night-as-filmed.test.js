// Austin 2026-12-25: Starlit Night pays what the three recorded runs show (2XcqG8eEdvs, LKRckPNHZWU,
// SrwP--bBO0s): 21 quoins, one on each of the street's 20 stars and a Qurazy in the moon. It had 22
// on a wavy line off the stars, with no 25 and no Qurazy, and cost more than it paid from x76 up.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PARADISE_COURSES,
  STARLIT_NIGHT_MOON,
  collectParadisePickup,
  createParadiseRun,
  paradiseFlightCollide,
  paradiseGeometryBarriers,
  paradiseGeometryLines,
  paradiseLowestFloor,
  paradisePickupTouches,
  paradiseSourceGeometry,
  paradiseSourcePoints,
  paradiseSpawnFeet,
  paradiseTicketCost,
} from '../public/js/paradise-flight.js?v=b74f64ce';
import { QUOIN_MULTIPLIER_LIMIT } from '../public/js/imagination.js?v=0ac9a0f1';
import { moodScaledXp } from '../public/js/mood-xp.js?v=ef83f02b';

const read = (rel) => readFileSync(new URL(`../public/${rel}`, import.meta.url), 'utf8');
const course = PARADISE_COURSES.starlit_night;
const data = JSON.parse(read(`assets/streets/${course.sourceStreetTsid}.json`));
const stars = paradiseSourcePoints(course, data);
const LOW = () => 0;
const HIGH = () => 0.999;
/** The star nearest a place the findings name (x, y in course space). */
const at = (x, y) => course.rewards[course.pickups.findIndex((p) => p.x === x && p.y === y)];

describe('Starlit Night as filmed', () => {
  it('quoin i hangs on star i, so taking it lights its own star, and the last hangs in the moon', () => {
    assert.equal(stars.length, 20);
    assert.equal(course.pickupCount, 21);
    assert.equal(course.pickups.length, 21);
    assert.equal(course.rewards.length, 21);
    stars.forEach((star, i) => assert.deepEqual({ ...course.pickups[i] }, { x: star.x, y: star.y }, star.id));
    assert.deepEqual({ ...course.pickups[20] }, { x: STARLIT_NIGHT_MOON.plain.x, y: STARLIT_NIGHT_MOON.plain.y });
    assert.match(course.objective, /^Collect 21 quoins/);
    // game.js draws a course's own pickups when the street's stars are not one for one with them.
    assert.match(read('game.js'), /: course\.pickups\s*\? course\.pickups\.map\(/);
  });

  it('the kinds and amounts are the recorded ones', () => {
    const count = {};
    for (const r of course.rewards) count[r.type] = (count[r.type] || 0) + 1;
    assert.deepEqual(count, { xp: 11, currants: 4, energy: 2, mood: 2, favor: 1, qurazy: 1 });
    assert.equal(at(603, 516).benefit, 25);
    assert.equal(course.rewards.filter((r) => r.benefit === 25).length, 1);
    assert.equal(at(383, 96).giantId, 'cosma');
    assert.equal(at(1309, 257).type, 'qurazy');
    for (const [x, y] of [[33, 424], [1157, 265], [794, 518], [1453, 458]]) assert.equal(at(x, y).type, 'currants');
    for (const [x, y] of [[281, 269], [1133, 452]]) assert.equal(at(x, y).type, 'energy');
    for (const [x, y] of [[416, 463], [1320, 375]]) assert.equal(at(x, y).type, 'mood');
  });

  it('three iMG stars roll 2 to 6 as they are taken, times the multiplier', () => {
    const random = course.rewards.flatMap((r, i) => (r.ceil ? [i] : []));
    assert.deepEqual(random.map((i) => [course.pickups[i].x, course.pickups[i].y]), [[1116, 109], [1021, 408], [627, 126]]);
    for (const i of random) {
      const paid = (rng) => collectParadisePickup(createParadiseRun('starlit_night'), i, 0, { multiplier: 100, rng }).reward;
      assert.deepEqual([paid(LOW).amount, paid(HIGH).amount], [200, 600]);
      assert.equal(paid(LOW).type, 'xp');
    }
  });

  it('a full run pays back its ticket at every multiplier, even on the lowest rolls', () => {
    const pays = (multiplier, mood, rng) => {
      const run = createParadiseRun('starlit_night', { now: 0 });
      const pc = { mood, moodMax: 100, energy: 100, energyMax: 100 };
      let total = 0;
      for (let i = 0; i < course.pickupCount; i += 1) {
        const { reward } = collectParadisePickup(run, i, 0, { multiplier, rng });
        if (reward.type === 'xp' && reward.quoin !== 'qurazy') total += moodScaledXp(pc, reward.amount);
      }
      return total;
    };
    assert.equal(pays(100, 100, LOW), 4560);
    assert.equal(pays(100, 100, HIGH), 6000);
    for (let m = 1; m <= QUOIN_MULTIPLIER_LIMIT; m += 0.25) {
      for (const mood of [100, 75]) assert.ok(pays(m, mood, LOW) > paradiseTicketCost(m), `x${m} at ${mood} mood`);
    }
  });

  it('every quoin is taken flying the course with Left, Right, Spacebar and Down', () => {
    const geometry = paradiseSourceGeometry(course, data);
    const lines = paradiseGeometryLines(geometry);
    const barriers = paradiseGeometryBarriers(geometry);
    const bottom = Math.max(course.height - 45, Math.min(course.height - 2, paradiseLowestFloor(lines)));
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    const feet = paradiseSpawnFeet(course, lines);
    const body = { x: feet.x, y: feet.y, vx: 0, vy: 0 };
    const left = new Set(course.pickups.keys());
    const touches = (i) => paradisePickupTouches(course, course.pickups[i], body, { typeId: course.rewards[i].type });
    for (const i of left) assert.equal(touches(i), false, 'nothing is taken standing at the start');
    let frame = 0;
    for (; left.size && frame < 2 * 60 * 60; frame += 1) {
      // Fly at the nearest quoin; the numbers are game.js handleParadiseFlightInput and paradiseFlightPhysics.
      const near = (i) => Math.hypot(course.pickups[i].x - body.x, course.pickups[i].y + 56 - body.y);
      const goal = course.pickups[[...left].sort((a, b) => near(a) - near(b))[0]];
      const dx = goal.x - body.x;
      const dy = goal.y + 56 - body.y;
      if (dx < -10) body.vx = Math.max(-5.8, body.vx - 0.34);
      else if (dx > 10) body.vx = Math.min(5.8, body.vx + 0.34);
      else body.vx *= 0.965;
      if (dy < -5) body.vy = Math.max(-5.4, body.vy - 0.46);
      else if (dy > 40) body.vy = Math.min(5.2, body.vy + 0.38);
      else body.vy = Math.min(3.1, body.vy + 0.16);
      body.vy *= 0.985;
      const prevX = body.x;
      const prevY = body.y;
      body.x = clamp(body.x + body.vx, 34, course.width - 34);
      body.y = clamp(body.y + body.vy, 72, bottom);
      paradiseFlightCollide(body, prevX, prevY, { lines, barriers, scale: 1 });
      for (const i of [...left]) if (touches(i)) left.delete(i);
    }
    assert.deepEqual([...left], [], `missed after ${frame} frames`);
  });
});
