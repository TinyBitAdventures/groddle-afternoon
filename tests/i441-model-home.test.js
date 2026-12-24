/**
 * I441: the Large Alakol Model Home (js/model-home.js, tools/model-home, features/model-home-feature.js).
 *
 * - The street file is what the builder writes from the measured layout, and says it is a rebuild.
 * - Every floor, by the game's own avatar step: walked end to end both ways, no hole, no way out of
 *   the world, and from every place you can stand you can still reach the way out.
 * - The stairs lead to each other, the front doors and Torpan Cleft's arm lead both ways.
 * - Nothing spawns, and it is left out of Alakol's Completist (Glitch's map never listed it).
 *
 * Run: node --test tests/i441-model-home.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { JUMP_SPEED, NORMAL_BUFF, avatarGround, stepAvatar, steerBody } from '../public/js/avatar-step.js?v=91deacc2';
import { assertStreetGeometry, barriersScreen, platformsScreen } from '../public/js/street-model.js?v=4ded635c';
import { arrivalInTarget } from '../public/js/location-navigation.js?v=e9221d85';
import { checkDoorEntry, doorAt, doorDestination } from '../public/js/doors.js?v=c68aff30';
import { exemptForEveryone } from '../public/js/open-roads.js?v=47e24943';
import { populationForStreet } from '../public/js/street-ecology.js?v=7fb8fe74';
import { MODEL_HOME_TEXT, MODEL_HOME_TSID, WAY_TSID, isModelHome, modelHomeCard, modelHomeEcology } from '../public/js/model-home.js?v=008ba9cc';
import { buildModelHome } from '../tools/model-home/build.mjs';
import { BOUNDS, DOORS, FLOORS, WAY_POST, floorAt } from '../tools/model-home/street.mjs';

const dir = join(import.meta.dirname, '../public/assets/streets');
const read = (tsid) => JSON.parse(readFileSync(join(dir, `${tsid}.json`), 'utf8'));
const home = read(MODEL_HOME_TSID);
const way = read(WAY_TSID);
const W = BOUNDS.r - BOUNDS.l;
const H = BOUNDS.b - BOUNDS.t;
const platforms = platformsScreen(home);
const barriers = barriersScreen(home);
const ground = (x, y, vy) => avatarGround(platforms, x, y, vy, { bottom: H });

/** Drive a body from (x, y): `keys(body, frame)` gives { dir, jump }; stops when `until` says. */
function drive(x, y, keys, frames, until = () => false) {
  const body = { x, y, vx: 0, vy: 0, onGround: true };
  for (let i = 0; i < frames; i += 1) {
    const k = keys(body, i);
    steerBody(body, k.dir || 0, NORMAL_BUFF);
    if (k.jump && body.onGround) {
      body.vy = JUMP_SPEED;
      body.onGround = false;
    }
    stepAvatar(body, { platforms, barriers, worldW: W, worldH: H, ground });
    assert.ok(body.x >= 24 && body.x <= W - 24 && body.y >= 0 && body.y <= H, `out of the world at ${body.x}, ${body.y}`);
    if (until(body)) return { ...body, frames: i + 1, done: true };
  }
  return { ...body, frames, done: false };
}
const settle = (x, y) => drive(x, y, () => ({ dir: 0 }), 400);
/** Which floor the feet are on. */
const floorOf = (b) => Object.keys(FLOORS).find((name) => {
  const p = FLOORS[name];
  return b.onGround && b.x >= p[0][0] - 1 && b.x <= p.at(-1)[0] + 1 && Math.abs(floorAt(name, b.x) - b.y) < 2;
}) || null;
/** Walk one way until stopped; every frame's floor is collected. */
function walk(x, y, dir) {
  const floors = new Set();
  let still = 0;
  let last = x;
  const end = drive(x, y, () => ({ dir }), 3000, (b) => {
    if (b.onGround) floors.add(floorOf(b));
    still = Math.abs(b.x - last) < 0.01 ? still + 1 : 0;
    last = b.x;
    return still > 30;
  });
  return { ...end, floors: [...floors] };
}

describe('I441: the street file', () => {
  it('is what the builder writes, marked as a rebuild, with nothing owned or for sale on it', () => {
    const { street, files } = buildModelHome();
    assert.deepEqual(home, street);
    assert.deepEqual(way, JSON.parse(files[`${WAY_TSID}.json`]));
    assert.equal(home.reconstructed, true);
    assert.ok(home.why.guessed);
    assert.doesNotThrow(() => assertStreetGeometry(home));
    assert.deepEqual(home.signposts, []);
    assert.equal(home.layers.flatMap((l) => l.decos).length, home.stats.decoCount);
  });

  it('nothing spawns there: no plots, trees, animals or quoins', () => {
    const eco = modelHomeEcology(MODEL_HOME_TSID);
    assert.deepEqual([eco.exact, eco.counts, eco.quoins, eco.companions], [true, {}, 0, false]);
    assert.equal(modelHomeEcology(WAY_TSID), null);
    const pop = populationForStreet({ ...home, ecology: eco }, eco);
    if (Array.isArray(pop)) assert.equal(pop.length, 0);
    assert.ok(isModelHome('LHV38BSD7G32CMQ'));
  });
});

describe('I441: every floor, walked with the game\'s own step', () => {
  it('the yard from end to end and back, from the pen to the cliff', () => {
    const right = walk(30, 1288, 1);
    assert.deepEqual(right.floors, ['yard']);
    assert.ok(right.x > W - 30, `stopped at ${right.x}`);
    const left = walk(right.x, right.y, -1);
    assert.deepEqual(left.floors, ['yard']);
    assert.ok(left.x < 30, `stopped at ${left.x}`);
  });

  it('the living room and balcony: the front doors to the rail, where a walk stops', () => {
    const left = walk(4445, 912, -1);
    assert.deepEqual(left.floors, ['main']);
    assert.ok(left.x > 1870 && left.x < 1885, `stopped at ${left.x}`);
    const right = walk(left.x, left.y, 1);
    assert.deepEqual(right.floors, ['main']);
    assert.ok(right.x > 4470);
  });

  it('a jump over the rail stands on it, and off its low end is a drop into the yard', () => {
    const on = drive(1900, 912, (b, i) => ({ dir: 0, jump: i === 0 }), 200, (b) => b.onGround && b.y < 905);
    assert.equal(floorOf(on), 'rail');
    const off = walk(on.x, on.y, -1);
    assert.ok(off.floors.includes('yard'), String(off.floors));
    // Up the rail and off its top end lands back on the balcony.
    const up = walk(on.x, on.y, 1);
    assert.ok(up.floors.includes('main'), String(up.floors));
  });

  it('the top floor out to the roof garden, stopped by the cliff, and off the edge onto the balcony', () => {
    const right = walk(3955, 407, 1);
    assert.deepEqual(right.floors, ['top']);
    assert.ok(right.x > 4300 && right.x < 4330, `stopped at ${right.x}`);
    const seen = walk(right.x, right.y, -1);
    assert.ok(seen.floors.includes('top') && !seen.floors.includes(null), String(seen.floors));
    const garden = drive(3955, 407, () => ({ dir: -1 }), 3000, (b) => b.x < 1990);
    assert.equal(floorOf(garden), 'top');
    assert.ok(seen.x < 2000);
  });

  it('jumping anywhere, either way, never leaves the world or a floor', () => {
    for (const [name, pts] of Object.entries(FLOORS)) {
      for (let x = Math.max(30, pts[0][0] + 12); x < Math.min(W - 30, pts.at(-1)[0] - 4); x += 90) {
        for (const dir of [-1, 0, 1]) {
          const b = drive(x, floorAt(name, x), (_, i) => ({ dir: i < 60 ? dir : 0, jump: i === 0 }), 400);
          assert.ok(floorOf(b), `${name} ${x} ${dir}: ended at ${b.x}, ${b.y}`);
        }
      }
    }
  });
});

describe('I441: the ways in, up, down and out', () => {
  const doorOf = (key) => home.doors.find((d) => d.id === DOORS[key].id);
  /** Every door in reach, by a walk along the floor from (x, y). */
  const reach = (x, y) => {
    const out = new Set();
    for (const dir of [-1, 1]) {
      drive(x, y, () => ({ dir }), 2500, (b) => {
        const d = b.onGround ? doorAt(home.doors, b.x, b.y) : null;
        if (d) out.add(d.id);
        return false;
      });
    }
    // Standing in front of each door's middle, feet on the floor.
    for (const d of home.doors) {
      const f = Object.keys(FLOORS).find((name) => Math.abs(floorAt(name, x) - y) < 2);
      const at = FLOORS[f] && floorAt(f, d.x);
      if (f && d.x >= FLOORS[f][0][0] && d.x <= FLOORS[f].at(-1)[0] && doorAt(home.doors, d.x, at, 60)?.id === d.id) out.add(d.id);
    }
    return out;
  };

  it('each flight of stairs comes out in front of the one it must meet, and back', () => {
    for (const [key, d] of Object.entries(DOORS)) {
      if (!d.to) continue;
      const dest = doorDestination(doorOf(key));
      assert.equal(dest.street, MODEL_HOME_TSID);
      assert.equal(checkDoorEntry(doorOf(key), { destination: dest }).ok, true);
      const at = arrivalInTarget(home, doorOf(key).connect.x, doorOf(key).connect.y);
      assert.deepEqual({ x: at.x, y: at.y }, dest.arrive);
      const b = settle(dest.arrive.x, dest.arrive.y);
      assert.equal(floorOf(b), DOORS[d.to].floor);
      assert.equal(DOORS[d.to].to, key);
    }
  });

  it('from any floor you can walk and take stairs to the front doors', () => {
    const floors = { yard: [30, 1288], main: [1900, 912], top: [2000, 446] };
    for (const [name, [x, y]] of Object.entries(floors)) {
      let at = { name, x, y };
      for (let hop = 0; hop < 4 && !reach(at.x, at.y).has(DOORS.front.id); hop += 1) {
        const next = [...reach(at.x, at.y)].map((id) => home.doors.find((d) => d.id === id)).find((d) => (at.name === 'top' ? d.id === DOORS.topDown.id : d.id === DOORS.yardUp.id));
        assert.ok(next, `no stairs from ${at.name}`);
        at = { name: 'main', ...next.connect.arrive };
      }
      assert.ok(reach(at.x, at.y).has(DOORS.front.id), `${name}: no way out`);
    }
  });

  it('Torpan Cleft\'s east post leads in by the front doors, and they lead back beside it', () => {
    const post = way.signposts.find((s) => s.id === WAY_POST);
    const arm = post.connects.filter((c) => c.tsid === 'LHV38BSD7G32CMQ');
    assert.equal(arm.length, 1);
    assert.equal(post.connects.length, 3);
    assert.equal(floorOf(settle(arm[0].arrive.x, arm[0].arrive.y)), 'main');
    assert.equal(doorAt(home.doors, arm[0].arrive.x, arm[0].arrive.y)?.id, DOORS.front.id);
    // Its road is open to everyone from the start, so nobody is shut in or out.
    const jobs = JSON.parse(readFileSync(join(dir, '../content/street-jobs.json'), 'utf8')).jobs;
    for (const job of Object.values(jobs).filter((j) => j.kind === 'street' && j.street === WAY_TSID)) assert.ok(exemptForEveryone(job));
    const out = doorDestination(doorOf('front'));
    assert.equal(out.street, WAY_TSID);
    const at = arrivalInTarget(way, post.x, post.y);
    assert.ok(at.snapped);
    assert.deepEqual(out.arrive, { x: at.x, y: at.y });
  });
});

describe('I441: the card on the Map', () => {
  it('shows on Alakol only, says the way, and drops the button once you are there', () => {
    assert.equal(modelHomeCard({ hubId: '75', streetTsid: WAY_TSID }), null);
    assert.deepEqual(modelHomeCard({ hubId: 76, streetTsid: WAY_TSID }), { title: MODEL_HOME_TEXT.title, text: MODEL_HOME_TEXT.way, go: true });
    assert.equal(modelHomeCard({ hubId: '76', streetTsid: MODEL_HOME_TSID }).go, false);
    assert.doesNotMatch(Object.values(MODEL_HOME_TEXT).join(' '), /[\u2013\u2014]/);
  });
});

describe('Glitchmas snow stays out of the rooms', () => {
  it('falls on the yard, the house front and the roof garden, never under a roof', async () => {
    const { modelHomeSnow, MODEL_HOME_TSID } = await import('../public/js/model-home.js?v=008ba9cc');
    assert.equal(modelHomeSnow({ tsid: 'GCR241CP4Q129I1' }), null);
    const { rects } = modelHomeSnow({ tsid: MODEL_HOME_TSID });
    const wet = (x, y) => rects.some(([l, t, w, h]) => x + 2250 >= l && x + 2250 < l + w && y + 1400 >= t && y + 1400 < t + h);
    assert.deepEqual([wet(-1500, -300), wet(200, -1000), wet(1200, -150)], [true, true, true]);
    assert.deepEqual([wet(300, -600), wet(2000, -600), wet(1500, -1100)], [false, false, false]);
  });
});
