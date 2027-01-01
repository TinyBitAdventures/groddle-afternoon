// I1393: fetch with the giant cat in the Giant Living Room (js/cat-fetch.js, features/cat-fetch-feature.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  CAT_FETCH, CAT_FETCH_BADGES, CAT_FETCH_DECOS, CAT_FETCH_LINES, CAT_FETCH_MOOD, CAT_FETCH_NAPPED, CAT_FETCH_STREET, GOOD_FETCH,
  ballPose, byTheCat, canPick, catPose, flightX, givenPose, restState, soloDrop, soloDue, soloGive, soloPick, stateFromMsg, throwMood,
} from '../public/js/cat-fetch.js?v=0bd67d82';
import { CAT_PARTS, CAT_POSES, easeParts } from '../public/js/cat-fetch-view.js?v=4c42af73';
import { catFetchFeature } from '../public/js/features/cat-fetch-feature.js?v=31880168';
import { jumpApex } from '../public/js/avatar-step.js?v=69c3b8bb';
import { nearestSurfaceY } from '../public/js/walk-surface.js?v=b3938bb1';

const room = JSON.parse(readFileSync(new URL(`../public/assets/streets/${CAT_FETCH_STREET}.json`, import.meta.url), 'utf8'));
const lines = room.platforms.map((p) => ({ ...p, x1: p.x1 - room.bounds.l, x2: p.x2 - room.bounds.l, y1: p.y1 - room.bounds.t, y2: p.y2 - room.bounds.t }));
const floorAt = (x, y) => nearestSurfaceY(lines, x, y) ?? y;

test('a whole round: three throws, each farther, then the cat keeps the ball and it rolls out again', () => {
  let s = restState();
  let now = 1000;
  let last = CAT_FETCH.paw.x;
  for (let i = 0; i < CAT_FETCH.throws; i += 1) {
    s = soloGive(soloPick(s, 1, now), 1420, 709, now);
    assert.equal(soloDue(s, now + CAT_FETCH.answerMs - 1), null);
    now += CAT_FETCH.answerMs;
    const due = soloDue(s, now, () => 0.5);
    assert.equal(due.what, 'throw');
    s = due.state;
    assert.equal(s.throws, i + 1);
    assert.ok(s.x1 > last, `throw ${i + 1} lands at ${s.x1}`);
    last = s.x1;
    now += 10_000;
  }
  s = soloGive(soloPick(s, 1, now), 1420, 709, now);
  now += CAT_FETCH.answerMs;
  const nap = soloDue(s, now);
  assert.equal(nap.what, 'nap');
  assert.deepEqual(nap.state.round, [1]);
  assert.equal(soloDue(nap.state, now + CAT_FETCH.napMs - 1), null);
  const roll = soloDue(nap.state, now + CAT_FETCH.napMs, () => 0);
  assert.equal(roll.what, 'roll');
  assert.equal(roll.state.throws, 0);
  assert.deepEqual(roll.state.round, []);
});

test('a ball held or left lying goes home; one at home stays', () => {
  const held = soloPick(restState(), 1, 0);
  assert.equal(soloDue(held, CAT_FETCH.holdMs - 1), null);
  assert.deepEqual(soloDue(held, CAT_FETCH.holdMs), { what: 'home', state: restState(), by: 1 });
  const left = soloDrop(held, 9999, 930, 0);
  assert.equal(left.x1, CAT_FETCH.maxX);
  assert.equal(soloDue(left, CAT_FETCH.awayMs).what, 'home');
  assert.equal(soloDue(restState(), 1e12), null);
});

test('every throw lands and rests on the room\'s floor, where a player can stand', () => {
  for (const spot of [...CAT_FETCH.spots, CAT_FETCH.roll]) {
    for (let x = spot[0]; x <= spot[1]; x += 25) {
      const y = floorAt(x, CAT_FETCH.home.y);
      assert.ok(y > 900 && y < 960, `x ${x}: ${y}`);
      const s = { ...restState(), k: 'throw', x0: CAT_FETCH.paw.x, y0: CAT_FETCH.paw.y, x1: x, y1: CAT_FETCH.home.y, t0: 0, ms: 2000 };
      for (let t = 0; t <= 2000; t += 50) {
        const p = ballPose(s, t, floorAt);
        assert.ok(p.y <= floorAt(p.x, CAT_FETCH.home.y) + 1 && p.y > 150, `x ${x} at ${t}: ${p.y}`);
      }
      assert.deepEqual(ballPose(s, 2000, floorAt), { x, y, turn: 0, moving: false });
    }
  }
});

test('the flight has no jumps in it', () => {
  const s = { ...restState(), k: 'throw', x0: 1290, y0: 617, x1: 3200, y1: 925, t0: 0, ms: 2455 };
  let was = ballPose(s, 0, floorAt);
  for (let t = 8; t <= 2455; t += 8) {
    const p = ballPose(s, t, floorAt);
    assert.ok(Math.hypot(p.x - was.x, p.y - was.y) < 24, `at ${t}`);
    was = p;
  }
});

test('the cat can be climbed to with one plain jump at a time, and sits where the table and the sofa reach it', () => {
  const H = Math.abs(jumpApex(1)) - 6;
  const G = 1190;
  const at = (p, x) => p.y1 + ((p.y2 - p.y1) * (Math.min(Math.max(x, p.x1), p.x2) - p.x1)) / (p.x2 - p.x1 || 1);
  const P = lines.filter((p) => p.pc_perm !== 0).map((p) => (p.x1 <= p.x2 ? p : { ...p, x1: p.x2, y1: p.y2, x2: p.x1, y2: p.y1 }));
  const reach = (p, q) => {
    const l = Math.max(p.x1, q.x1);
    const r = Math.min(p.x2, q.x2);
    let gap = 0;
    let up;
    if (l <= r) up = Math.min(...[0, 0.25, 0.5, 0.75, 1].map((u) => at(p, l + (r - l) * u) - at(q, l + (r - l) * u)));
    else if (q.x1 > p.x2) { gap = q.x1 - p.x2; up = p.y2 - q.y1; } else { gap = p.x1 - q.x2; up = p.y1 - q.y2; }
    return up <= H && gap <= 280 * (Math.sqrt((2 * H) / G) + Math.sqrt((2 * (H - up)) / G));
  };
  const seen = new Set(P.filter((p) => p.x1 <= CAT_FETCH.home.x && p.x2 >= CAT_FETCH.home.x && Math.abs(at(p, CAT_FETCH.home.x) - 925) < 30));
  assert.ok(seen.size, 'the ball lies on the floor');
  const queue = [...seen];
  while (queue.length) {
    const p = queue.pop();
    for (const q of P) if (!seen.has(q) && reach(p, q)) { seen.add(q); queue.push(q); }
  }
  const there = [...seen].filter((p) => p.x1 <= 1450 && p.x2 >= 1450 && byTheCat(1450, at(p, 1450)));
  assert.ok(there.length, 'somewhere to stand by the cat');
});

test('who can reach what', () => {
  const s = restState();
  assert.ok(canPick(s, 0, 2150, 915, 925));
  assert.ok(!canPick(s, 0, 1900, 930, 925));
  assert.ok(!canPick(s, 0, 2206, 700, 925), 'not from the table over it');
  assert.ok(!canPick(soloPick(s, 1, 0), 0, 2206, 925, 925));
  assert.ok(byTheCat(1420, 709) && byTheCat(1290, 640));
  assert.ok(!byTheCat(1420, 937), 'not from the floor');
  assert.ok(!byTheCat(1800, 709));
});

test('the cat\'s poses follow the ball', () => {
  const s = restState();
  assert.equal(catPose(s, 0), 'sleep');
  const held = soloPick(s, 1, 0);
  assert.equal(catPose(held, 0, 2206), 'sleep');
  assert.equal(catPose(held, 0, 1500), 'peek');
  const give = soloGive(held, 1420, 709, 0);
  assert.deepEqual([100, 1200, 2100].map((t) => catPose(give, t)), ['look', 'wiggle', 'wind']);
  const thrown = soloDue(give, CAT_FETCH.answerMs, () => 0).state;
  const t0 = thrown.t0;
  assert.deepEqual([10, 1000, 5000].map((t) => catPose(thrown, t0 + t)), ['bat', 'look', 'sleep']);
  assert.equal(catPose({ ...give, throws: CAT_FETCH.throws }, 1200), 'pleased');
  assert.deepEqual([10, 9000].map((t) => catPose({ ...give, mode: 'nap', t0: 0 }, t)), ['pleased', 'nap']);
  for (const name of Object.keys(CAT_POSES)) for (const v of Object.values(easeParts(easeParts({ hx: 0, hy: 0, hr: 0, arm: 0, ax: 0, ay: 0, tail: 0, lid: 1, pup: 9, wig: 0 }, name, 0.1), name, 5))) assert.ok(Number.isFinite(v));
  const g = givenPose(give, 450);
  assert.ok(Math.abs(g.x - CAT_FETCH.paw.x) < 10 && !g.moving);
  assert.equal(Object.keys(CAT_PARTS).length, 10);
});

test('mood for the day\'s first few throws, and none after', () => {
  let slice = null;
  let total = 0;
  for (let i = 0; i < 20; i += 1) {
    const r = throwMood(slice, '9-1-1');
    slice = r.slice;
    total += r.mood;
  }
  assert.equal(total, CAT_FETCH_MOOD.mood * CAT_FETCH_MOOD.perDay);
  assert.equal(throwMood(slice, '9-1-2').mood, CAT_FETCH_MOOD.mood);
});

test('the server\'s words: nonsense is dropped, and the numbers are the same on both sides', () => {
  assert.equal(stateFromMsg(null), null);
  assert.equal(stateFromMsg({ mode: 'gone', x1: 5 }), null);
  assert.equal(stateFromMsg({ mode: 'free', x1: 'x' }), null);
  assert.deepEqual(stateFromMsg({ mode: 'nap', k: 'odd', x1: 5, throws: '3', round: [7, 'x', -1] }).round, [7]);
  const go = new URL('../../groddle-afternoon-server/cat_fetch.go', import.meta.url);
  if (!existsSync(go)) return;
  const src = readFileSync(go, 'utf8');
  const n = (name) => Number(src.match(new RegExp(`\\b${name}\\s*=\\s*([\\d.]+)`))[1]);
  assert.ok(src.includes(`"${CAT_FETCH_STREET.slice(1)}"`));
  assert.deepEqual(
    [n('catFetchThrows'), n('catFetchReach'), n('catFetchCatX'), n('catFetchCatY'), n('catFetchNear'), n('catFetchUpY'), n('catFetchHomeX'), n('catFetchFloorY'), n('catFetchHead'), n('catFetchMinX'), n('catFetchMaxX'), n('catFetchAnswer'), n('catFetchNap') * 60_000, n('catFetchHold') * 60_000, n('catFetchAway') * 60_000, n('catFetchDropMs')],
    [CAT_FETCH.throws, CAT_FETCH.reach, CAT_FETCH.paw.x, CAT_FETCH.paw.y, CAT_FETCH.near, CAT_FETCH.upY, CAT_FETCH.home.x, CAT_FETCH.home.y, CAT_FETCH.head, CAT_FETCH.minX, CAT_FETCH.maxX, CAT_FETCH.answerMs, CAT_FETCH.napMs, CAT_FETCH.holdMs, CAT_FETCH.awayMs, CAT_FETCH.dropMs],
  );
  const spots = JSON.parse(`[${src.match(/catFetchSpots = [^{]*\{(.*)\}\n/)[1].replace(/\{/g, '[').replace(/\}/g, ']')}]`);
  assert.deepEqual(spots, CAT_FETCH.spots);
  assert.ok(src.includes('math.Pow(1-t, 1.7)') && Math.abs(flightX({ x0: 0, x1: 100, t0: 0, ms: 100 }, 50) - 100 * (1 - 0.5 ** 1.7)) < 1e-9);
});

test('the scenery\'s cat and ball make room on that street alone', () => {
  const copy = structuredClone(room);
  const all = (r) => r.layers.flatMap((l) => l.decos);
  const was = all(copy).length;
  assert.deepEqual(CAT_FETCH_DECOS.map((d) => all(copy).filter((o) => o.sprite === d).length), [1, 1]);
  const cat = all(copy).find((o) => o.sprite === CAT_FETCH_DECOS[0]);
  assert.deepEqual([cat.x, cat.y, cat.w, cat.h], [CAT_FETCH.cat.x, CAT_FETCH.cat.y, CAT_FETCH.cat.w, CAT_FETCH.cat.h]);
  catFetchFeature.prepareStreet({ ...copy, tsid: 'GHVDIELDQQ7228K' });
  assert.equal(all(copy).length, was);
  catFetchFeature.prepareStreet(copy);
  assert.equal(all(copy).length, was - 2);
});

test('the badge is for a nap, and no line has a dash in it', () => {
  const b = CAT_FETCH_BADGES[GOOD_FETCH];
  assert.equal(`${b.conditions[0].group}:${b.conditions[0].name}`, CAT_FETCH_NAPPED);
  const words = [b.name, b.desc, b.statusText, ...Object.values(CAT_FETCH_LINES).flat().map((l) => (typeof l === 'function' ? l('Ada') : l))];
  for (const w of words) assert.ok(!/[–—]/.test(w), w);
});

test('the Encyclopedia says whose badge it is', () => {
  const html = (id) => readFileSync(new URL(`../public/encyclopedia/achievements/${id}/index.html`, import.meta.url), 'utf8');
  for (const id of [GOOD_FETCH, 'bacon_saver']) {
    assert.match(html(id), /About this badge/);
    assert.ok(!html(id).includes('From Tiny Speck’s game code'), id);
  }
});

test('the Encyclopedia says how to play, with the game\'s own numbers', () => {
  const html = (p) => readFileSync(new URL(`../public/encyclopedia/${p}/index.html`, import.meta.url), 'utf8');
  const street = html('streets/giant-living-room');
  const words = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
  assert.match(street, /Play fetch with the giant cat/);
  assert.ok(street.includes(`${words[CAT_FETCH.throws]} times, farther each time`));
  assert.ok(street.includes(`After ${words[CAT_FETCH.napMs / 60_000]} minutes`));
  assert.ok(street.includes(`${CAT_FETCH_MOOD.mood} mood, for your first ${words[CAT_FETCH_MOOD.perDay]} throws`));
  assert.match(street, /achievements\/good_fetch\//);
  assert.match(html('achievements/good_fetch'), /How to get it: in the Giant Living Room/);
  assert.ok(!/Play fetch with the giant cat/.test(html('streets/giant-kitchen')));
});
