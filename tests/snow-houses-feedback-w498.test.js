/**
 * Austin's and players' notes on the four winter model houses (2027-01-01, W498): nobody floats on a roof, every house can be
 * climbed from the street with the smallest Triple Jump, a roof slides from high up, and the Gingerbread House's ladders are candy canes.
 * Run: node --test tests/snow-houses-feedback-w498.test.js
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { JUMP_SPEED, NORMAL_BUFF, avatarGround, stepAvatar, steerBody } from '../public/js/avatar-step.js?v=d8fed002';
import { seatsFeature } from '../public/js/features/seats-feature.js?v=43212402';
import { floorBetween } from '../public/js/reach.js?v=1cb48301';
import { laidRoofMarks } from '../public/js/lot-houses.js?v=8c5e4115';
import { TRIPLE_JUMP_UPGRADES, rawTripleJumpMultiplier, scaledTripleJumpMultiplier } from '../public/js/movement.js?v=701da055';
import { roofLean, slideUnder } from '../public/js/roof-slide.js?v=120b6918';
import { CANDY_LADDERS, SNOW_MODEL_STREET, SNOW_ROOFS, SNOW_SHOW_HOMES } from '../public/js/snow-homes.js?v=6689d338';
import { barriersScreen, platformYAt, platformsScreen } from '../public/js/street-model.js?v=baab7932';

const pub = join(import.meta.dirname, '../public');
const read = (tsid) => JSON.parse(readFileSync(join(pub, `assets/streets/${tsid}.json`), 'utf8'));
const street = read(SNOW_MODEL_STREET.tsid);
const lines = platformsScreen(street);
const barriers = barriersScreen(street);
const [W, H] = [street.bounds.r - street.bounds.l, street.bounds.b - street.bounds.t];
const baby = scaledTripleJumpMultiplier(rawTripleJumpMultiplier(50, 1), TRIPLE_JUMP_UPGRADES[0].multiplier);

/** The roof line a jump from (x, y) lands on, going `dir`, or null. */
function jumpTo(x, y, dir, mul) {
  const b = { x, y, vx: dir * 5, vy: JUMP_SPEED * mul, onGround: false, tripleJumping: mul > 1 };
  const ground = (px, py, vy) => avatarGround(lines, px, py, vy, { bottom: H });
  for (let i = 0; i < 500 && !(i && b.onGround); i += 1) {
    steerBody(b, dir, NORMAL_BUFF);
    stepAvatar(b, { platforms: lines, barriers, worldW: W, worldH: H, ground });
  }
  return lines.find((l) => l.roof && b.x >= l.x1 && b.x <= l.x2 && Math.abs(platformYAt(l, b.x) - b.y) < 4) || null;
}

describe('up every house on the street of model houses', () => {
  for (const { house } of SNOW_SHOW_HOMES) {
    it(`${house}: with the smallest Triple Jump, a step at a time`, () => {
      const mine = lines.filter((l) => l.id.startsWith(`plat_snowroof_${house}_`));
      const top = mine.reduce((a, b) => (Math.min(b.y1, b.y2) < Math.min(a.y1, a.y2) ? b : a));
      const seen = new Set();
      const todo = [];
      const add = (p) => { if (!seen.has(p)) { seen.add(p); todo.push(p); } };
      const from = (x, y) => {
        for (const dir of [-1, 0, 1]) for (const mul of [1, baby]) {
          const on = jumpTo(x, y, dir, mul);
          if (on && mine.includes(on)) add(on);
        }
      };
      const [l, r] = [Math.min(...mine.map((p) => p.x1)), Math.max(...mine.map((p) => p.x2))];
      for (let x = l - 200; x < r + 200; x += 16) from(x, 1090);
      assert.ok(seen.size, 'the street itself reaches some of it');
      while (todo.length) { const p = todo.pop();
        for (const q of mine) if ((q.x1 === p.x2 && q.y1 === p.y2) || (q.x2 === p.x1 && q.y2 === p.y1)) add(q); // joined: you walk on
        for (const k of [0.1, 0.5, 0.9]) { const x = p.x1 + (p.x2 - p.x1) * k; from(x, platformYAt(p, x)); }
      }
      assert.ok(seen.has(top), `the top, ${top.id}, from ${[...seen].map((p) => p.id)}`);
    });
  }
});

describe('sitting on a roof', () => {
  it('you lean with it: the way it falls, never far enough to topple, and not at all off a roof', () => {
    for (const { tsid, house } of SNOW_SHOW_HOMES) {
      const home = platformsScreen(read(tsid));
      const at = (x) => Math.min(...home.filter((l) => l.roof && x >= l.x1 && x <= l.x2).map((l) => platformYAt(l, x)));
      if (house === 'castle') { // its battlements are level (I1620)
        for (let x = 2360; x < 3420; x += 20) assert.equal(roofLean(home, x, at(x)), 0, `${house} at ${x}`);
        continue;
      }
      assert.ok(roofLean(home, 2400, at(2400)) < -0.2, `${house}: up to the right`);
      assert.ok(roofLean(home, 3200, at(3200)) > 0.15, `${house}: down to the right`);
      assert.ok(Math.abs(roofLean(home, 2860, at(2860))) < 0.1, `${house}: level on the ridge`);
      assert.equal(roofLean(home, 2700, 870), 0, `${house}: the loft's floor`);
      for (let x = 2300; x < 3460; x += 20) assert.ok(Math.abs(roofLean(home, x, at(x))) <= 0.75);
    }
  });

  it('you and everyone else sitting there lean, and straighten up on getting up', () => {
    class Node { constructor() { this.children = []; } addChild(c) { this.children.push(c); return c; } destroy() {} }
    const home = platformsScreen(read(SNOW_SHOW_HOMES[2].tsid));
    const y = Math.min(...home.filter((l) => l.roof && l.x1 <= 3200 && l.x2 >= 3200).map((l) => platformYAt(l, 3200)));
    const handlers = new Map();
    const other = { x: 3200, y, _cullAnimSprite: { rotation: 0 } };
    const client = { street: 'S', send: () => true, on: (ev, fn) => handlers.set(ev, fn) };
    let seat = { id: 'ground', pose: 'sit_ground', x: 3200, y, facing: 1, active: true };
    const engine = {
      mode: 'multiplayer', streetTsid: 'S', platforms: home, PIXI: { Container: Node, Graphics: Node }, entityLayer: new Node(), player: { x: 3200, y, rotation: 0, zIndex: 50 },
      pc: {}, register: (t) => t, unregister() {}, setData() {}, save() {}, updateHud() {}, seatBody: () => ({}), homeContext: () => ({ inHome: false }), standPlayer() {},
      query: (name) => (name === 'realtimeClient' ? client : name === 'remoteAvatar' ? other : null), playerSeat: () => seat,
    };
    seatsFeature.restore(null);
    seatsFeature.onTick(16, 1000, engine);
    handlers.get('msg:seated')({ id: 9, seat: { f: 'ground', pose: 'sit_ground', side: 1 } });
    seatsFeature.onTick(16, 1016, engine);
    assert.ok(engine.player.rotation > 0.15, 'you');
    assert.equal(other._cullAnimSprite.rotation, engine.player.rotation, 'and them, by the same slope');
    seat = null;
    handlers.get('msg:seated')({ id: 9, seat: null });
    seatsFeature.onTick(16, 1032, engine);
    assert.deepEqual([engine.player.rotation, other._cullAnimSprite.rotation], [0, 0]);
    seatsFeature.onStreetClear(engine);
  });

  it('a home\'s own roof is a ceiling: nothing in the rooms is in reach through it; a house\'s on the street is not', () => {
    const home = platformsScreen(read(SNOW_SHOW_HOMES[1].tsid));
    const over = home.filter((l) => l.roof);
    assert.ok(over.length && over.every((l) => l.reachOpen !== true));
    assert.ok(lines.filter((l) => l.roof).every((l) => l.reachOpen === true));
    assert.deepEqual(laidRoofMarks('plat_snowroof_ginger_over_3'), { roof: true, slide: true });
    assert.equal(laidRoofMarks('plat_snowroof_barn_3'), null);
    assert.equal(typeof floorBetween, 'function');
  });
});

describe('sliding over the rooms', () => {
  it('starts a third of the way down either side of the two pitched roofs, and never on the ridge', () => {
    for (const { tsid, house } of SNOW_SHOW_HOMES.filter((h) => ['cabin', 'ginger'].includes(h.house))) {
      const home = platformsScreen(read(tsid));
      const at = (x) => Math.min(...home.filter((l) => l.roof && x >= l.x1 && x <= l.x2).map((l) => platformYAt(l, x)));
      for (const [x, dir] of [[2660, -1], [3020, 1]]) assert.equal(slideUnder(home, x, at(x))?.dir, dir, `${house} at ${x}`);
      assert.equal(slideUnder(home, 2860, at(2860)), null);
    }
  });
});

describe('the Gingerbread House\'s ladders', () => {
  it('are two candy canes as tall as the climb, where the wooden ones were; the other three keep theirs', () => {
    for (const { tsid, house } of SNOW_SHOW_HOMES) {
      const file = read(tsid);
      const decos = file.layers.flatMap((l) => l.decos || []);
      const wood = decos.filter((d) => /^ladder_interior_/.test(d.sprite));
      const cane = decos.filter((d) => /^snow_home_ladder_/.test(d.sprite));
      if (house !== 'ginger') { assert.deepEqual([wood.length, cane.length], [6, 0], house); continue; }
      assert.deepEqual([wood.length, cane.length], [0, 2]);
      for (const c of cane) {
        assert.ok(existsSync(join(pub, c.src)), c.src);
        const climb = file.ladders.find((l) => l.x === c.x);
        assert.ok(c.h > climb.h && c.y >= climb.y, `${c.sprite} ${c.h} over a climb of ${climb.h}`);
      }
      assert.deepEqual(cane.map((c) => c.h), CANDY_LADDERS.map((c) => c.h));
    }
    assert.ok(SNOW_ROOFS.ginger);
  });
});
