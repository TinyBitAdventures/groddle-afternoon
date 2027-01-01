/**
 * A creature that swoops on a community map (js/map-swoop.js, Attack of the Buzzards, 2026-12-24): whom it goes for, the way
 * it flies, what a peck costs, and that it goes back to what it was doing. Run: node --test tests/map-swoop.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SWOOP_MERCY, divePoint, diveSecs, peckCost, swoopAim } from '../public/js/map-swoop.js?v=6d79f4f5';
import { createCreatureMind, normaliseCreature } from '../public/js/map-creatures.js?v=7bb75c31';
import { MAP_CONDITION, createVisit, plainWorld, routineProblems } from '../public/js/map-routines.js?v=10922ab7';

const bird = (more = {}, swoop = {}) => ({ id: 'creature_1', sprite: 'gz_u1_x', name: 'Buzzard', x: 100, y: -400, w: 80, h: 70, clips: { idle: { from: 0, count: 1 }, dive: { from: 0, count: 1 } }, swoop: { range: 700, clip: 'dive', mood: -3, ...swoop }, ...more });
const run = (mind, secs, each = () => {}) => { for (let t = 0; t < secs; t += 0.05) each({ ...mind.step(0.05) }); };

describe('a swoop', () => {
  it('is read with every number in range', () => {
    const s = normaliseCreature(bird({}, { range: 9e9, every: [9, 2], speed: 1, energy: -400, mood: 7, clip: 'nope', at: 'you', foiled: { when: ['nonsense here'] } })).swoop;
    assert.deepEqual([s.range, s.every, s.speed, s.energy, s.mood, s.clip, s.at, s.foiled], [1500, [2, 9], 100, -20, 0, null, '', null]);
    assert.equal(normaliseCreature({ ...bird(), swoop: undefined }).swoop, undefined);
  });
  it('passes right through whom it means, and ends where it should', () => {
    const [a, b, c] = [{ x: 0, dy: -300 }, { x: 200, dy: 0 }, { x: 400, dy: -300 }];
    for (const [u, p] of [[0, a], [0.5, b], [1, c]]) { const q = divePoint(a, b, c, u); assert.ok(Math.abs(q.x - p.x) < 1e-6 && Math.abs(q.dy - p.dy) < 1e-6, String(u)); }
    assert.ok(diveSecs(a, b, c, 400) > diveSecs(a, b, c, 700));
  });
  it('leaves alone whoever is busy, far off, sitting down, or being dived at already', () => {
    const s = normaliseCreature(bird()).swoop;
    const you = { dx: 100, seated: false, busy: false };
    assert.equal(swoopAim(s, { you }), 'you');
    for (const [k, v] of [['busy', true], ['seated', true], ['dx', 900]]) assert.equal(swoopAim(s, { you: { ...you, [k]: v } }), '', k);
    assert.equal(swoopAim(s, { you, soon: true }), '');
    assert.equal(swoopAim({ ...s, sitting: true }, { you: { ...you, seated: true } }), 'you');
    assert.equal(swoopAim(s, { you: { ...you, seated: true }, them: true }), 'them', 'and turns to its bystander');
    assert.deepEqual([0.1, 0.9].map((toss) => swoopAim(s, { you, them: true, toss })), ['you', 'them']);
  });
  it('never takes the last of anybody', () => {
    const s = { energy: -5, mood: -3 };
    assert.deepEqual(peckCost(s, { energy: 80, mood: 80 }), s);
    assert.deepEqual(peckCost(s, { energy: SWOOP_MERCY + 4, mood: SWOOP_MERCY }), { energy: 0, mood: 0 });
  });
  it('dives, says once that it got there, and is back on its perch', () => {
    const mind = createCreatureMind(normaliseCreature(bird()), 's');
    let to = { x: 300, dy: 330 };
    assert.equal(mind.dive(() => to, { clip: 'dive', speed: 600 }), true);
    assert.equal(mind.dive(() => to), false, 'one at a time');
    let hits = 0; let low = -1e9; let at = null;
    run(mind, 3, (o) => { if (mind.struck()) { hits += 1; at = o; } low = Math.max(low, o.dy); });
    assert.equal(hits, 1);
    assert.ok(Math.abs(at.x - 300) < 40 && Math.abs(at.dy - 330) < 30, JSON.stringify(at));
    assert.deepEqual([mind.mode === 'dive', mind.out.x, mind.out.dy], [false, 100, 0]);
    // It corrects for where you are going at first, and then no more.
    to = { x: 300, dy: 330 };
    mind.dive(() => to, { speed: 300 });
    run(mind, 0.2); to = { x: 380, dy: 330 };
    let near = 1e9;
    run(mind, 5, (o) => { if (mind.struck()) near = Math.abs(o.x - 380); });
    assert.ok(near < 40, String(near));
  });
  it('a flier comes up on the other side and goes on; under reduced motion there is none of it', () => {
    const n = normaliseCreature(bird({ move: { kind: 'float', from: -500, to: 900, speed: 60, rise: 10 } }));
    const mind = createCreatureMind(n, 's');
    mind.dive(() => ({ x: 300, dy: 330 }), { speed: 700 });
    let end = null;
    run(mind, 3, (o) => { if (mind.mode === 'dive') end = o; });
    assert.ok(end.x > 400, String(end.x));
    assert.equal(createCreatureMind(n, 's', { calm: true }).dive(() => ({ x: 0, dy: 0 })), false);
  });
  it('something you wear is a condition', () => {
    const on = new Set(['saucepan']);
    const v = createVisit({ world: { ...plainWorld(), wearing: (id) => on.has(id) } });
    assert.deepEqual(['wearing:saucepan', '!wearing:saucepan', 'wearing:leaf-hat'].map((c) => v.has('', c)), [true, false, false]);
    assert.match('wearing:leaf-hat', MAP_CONDITION);
  });
  it('what you wear breaks after so many knocks, from anybody, and is whole again once mended', () => {
    const foiled = { when: ['wearing:saucepan'], says: ['BONG.'], lasts: 3, breaks: { says: ['CRUNCH.'], sets: ['map:flat'] } };
    const n = normaliseCreature(bird({}, { foiled }));
    assert.deepEqual([n.swoop.foiled.lasts, n.swoop.foiled.breaks], [3, { says: ['CRUNCH.'], sound: '', sets: ['map:flat'] }]);
    assert.equal(normaliseCreature(bird({}, { foiled: { ...foiled, when: ['buff:helmet'] } })).swoop.foiled.lasts, undefined, 'only something worn wears out');
    assert.equal(normaliseCreature(bird({}, { foiled: { ...foiled, lasts: 9e9 } })).swoop.foiled.lasts, 99);
    const make = () => { const v = createVisit(); v.know('S/creature_1', n); v.know('S/creature_2', n); return v; };
    const v = make();
    assert.deepEqual(v.knocked(n, 'S/creature_1'), { left: 2, broke: '' });
    assert.deepEqual(v.knocked(n, 'S/creature_2'), { left: 1, broke: '' });
    assert.equal(v.has('', 'map:flat'), false);
    // A reload does not mend it.
    const again = make();
    again.load(JSON.parse(JSON.stringify(v.save())), Date.now());
    assert.deepEqual(again.knocked(n, 'S/creature_1'), { left: 0, broke: 'saucepan' });
    assert.equal(again.has('', 'map:flat'), true);
    assert.deepEqual([again.worn('saucepan'), again.knocked(n, 'S/creature_1').left], [0, 2]);
    assert.equal(v.knocked(normaliseCreature(bird({}, { foiled: { when: ['wearing:saucepan'] } })), 'S/creature_1'), null, 'without lasts it never does');
    // Nonsense in a kept visit is left out.
    const odd = make();
    odd.load({ v: 2, knocks: [['saucepan', -4], ['../x', 3], 'no', ['saucepan', 1e9]] }, Date.now());
    assert.deepEqual([odd.worn('../x'), odd.worn('saucepan')], [0, 99]);
    assert.equal(odd.knocked(n, 'S/creature_1').broke, 'saucepan');
  });
  it('the checks know what it waits for and what it sets', () => {
    const say = (swoop) => routineProblems([{ key: 'a', creatures: [bird({ verbs: [{ label: 'Tell it off', needs: ['pecked'] }] }, swoop)] }], normaliseCreature).map((p) => p.words).join(' ');
    assert.match(say({}), /needs "pecked"/);
    assert.equal(say({ sets: ['pecked'] }), '');
    assert.equal(say({ foiled: { when: ['wearing:saucepan'], lasts: 2, breaks: { sets: ['pecked'] } } }), '');
    assert.match(say({ sets: ['pecked'], when: ['map:never'] }), /swooping needs "map:never"/);
  });
});
