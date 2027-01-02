/**
 * The roofs, the back gate and the chimneys of the four winter homes (W464; Austin 2026-12-31: "I would expect to be able to
 * jump up on to the roof from here ... Similarly I would expect to be able to walk down here ... On the back, can we have an exit
 * fence? Can we make sure smoke comes from the chimney?"), by the game's own step.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { JUMP_SPEED, NORMAL_BUFF, avatarGround, stepAvatar, steerBody } from '../public/js/avatar-step.js?v=69c3b8bb';
import { TRIPLE_JUMP_UPGRADES, rawTripleJumpMultiplier, scaledTripleJumpMultiplier } from '../public/js/movement.js?v=701da055';
import { barriersScreen, platformsScreen, wallsScreen } from '../public/js/street-model.js?v=f049b36b';
import { modelChimneys } from '../public/js/features/model-home-feature.js?v=b80afee6';
import { SNOW_ROOFS, SNOW_SHOW_HOMES, SNOW_MODEL_STREET, snowChimney, withSnowHome } from '../public/js/snow-homes.js?v=2b7b128e';
import { MODEL_GATE_CLASS, isModelHomeDoor, modelHomeBarriers, modelHomeVerbs } from '../public/js/model-home-scene.js?v=c5c5245e';
import { slideUnder } from '../public/js/roof-slide.js?v=120b6918';
import { CHIMNEYS } from '../public/js/chimney-smoke.js?v=6c2d53f1';

const read = (tsid) => JSON.parse(readFileSync(join(import.meta.dirname, `../public/assets/streets/${tsid}.json`), 'utf8'));
const yOn = (pts, x) => {
  const i = Math.max(1, pts.findIndex(([q]) => q >= x));
  const [[x1, y1], [x2, y2]] = [pts[i - 1], pts[i]];
  return y1 + ((y2 - y1) * (x - x1)) / (x2 - x1);
};

for (const { tsid, house, label } of SNOW_SHOW_HOMES) {
  describe(`${label}: its roofs`, () => {
    const street = read(tsid);
    const [W, H] = [street.bounds.r - street.bounds.l, street.bounds.b - street.bounds.t];
    const platforms = platformsScreen(street);
    const barriers = barriersScreen(street);
    const roofs = SNOW_ROOFS[house];
    const ground = (x, y, vy) => avatarGround(platforms, x, y, vy, { bottom: H });
    const drive = (x, y, keys, frames = 900, until = () => false) => {
      const body = { x, y, vx: 0, vy: 0, onGround: true };
      const trail = [];
      for (let i = 0; i < frames; i += 1) {
        const k = keys(body, i);
        steerBody(body, k.dir || 0, NORMAL_BUFF);
        if (k.jump && body.onGround) Object.assign(body, { vy: JUMP_SPEED * Number(k.jump), onGround: false, tripleJumping: Number(k.jump) > 1 });
        stepAvatar(body, { platforms, barriers, worldW: W, worldH: H, ground });
        trail.push({ x: body.x, y: body.y, on: body.onGround });
        if (until(body)) return { ...body, trail, done: true };
      }
      return { ...body, trail, done: false };
    };

    it('walk out on the balcony and on down the lower roof, over its eave and down in the yard: nothing in the way', () => {
      const off = drive(2240, 866, () => ({ dir: -1 }), 900, (b) => b.onGround && b.y === 1285);
      assert.ok(off.done, `stopped at ${off.x}, ${off.y}`);
      assert.ok(off.x < roofs.low[0][0], 'off the eave, not through the roof');
      for (const p of off.trail) if (p.on && p.x < 2020 && p.x > roofs.low[0][0] + 9) assert.ok(Math.abs(p.y - yOn(roofs.low, p.x)) < 12, `off the snow at ${p.x}, ${p.y}`);
      const back = drive(roofs.low[1][0], roofs.low[1][1], () => ({ dir: 1 }), 900, (b) => b.x > 2200);
      assert.ok(back.done, `could not walk back up: ${back.x}, ${back.y}`);
    });

    // Austin 2026-12-31: "We don't need to extra artwork for steps. I want to keep it an easter egg that you can jump on the roof."
    it('with High Jumper II a quick third jump of the smallest Triple Jump upgrade gets you up on the roof, a plain jump never does, and nothing there says so', () => {
      const hop = (x, high) => drive(x, 866, (_, i) => ({ dir: 1, jump: i === 0 && high }), 400, (b) => b.onGround);
      const third = scaledTripleJumpMultiplier(rawTripleJumpMultiplier(50, 1), TRIPLE_JUMP_UPGRADES[0].multiplier);
      const starts = [];
      for (let x = 2030; x <= 2250; x += 10) {
        assert.ok(hop(x, 1).y >= 860, `a plain jump from ${x}`);
        const up = hop(x, third);
        const on = [roofs.up, ...(roofs.more || [])].filter((pts) => up.x >= pts[0][0] - 9 && up.x <= pts.at(-1)[0] + 9);
        if (up.y < 700 && on.some((pts) => Math.abs(up.y - yOn(pts, up.x)) < 3)) starts.push(x);
      }
      assert.ok(starts.length >= 5, `only from ${starts}`);
      assert.ok(!street.layers.some((l) => (l.decos || []).some((d) => /snowcube/.test(d.sprite) && d.y - street.bounds.t < 1000)), 'no blocks of snow on the balcony');
      assert.equal(platforms.some((p) => /step/.test(p.id)), false);
    });

    if (house !== 'castle') it('along the roof to its far end and back: a pitched one stops you before its eave, at a walk or the highest jump', () => {
      const [x, y] = roofs.up[2];
      const end = roofs.end || W - 26;
      const far = drive(x, y, () => ({ dir: 1 }), 900);
      assert.ok(Math.abs(far.x - end) < 30 && far.onGround && Math.abs(far.y - yOn(roofs.up, far.x)) < 4, `stopped at ${far.x}, ${far.y}`);
      if (roofs.end) {
        for (let from = 2700; from < 3480; from += 60) {
          const over = drive(from, yOn(roofs.up, from), (b, i) => ({ dir: 1, jump: i === 0 && 1.8 }), 500);
          assert.ok(over.x <= end && over.y < 660, `a triple jump from ${from} came down at ${over.x}, ${over.y}`);
        }
        assert.equal(wallsScreen(street).some((w) => w.id.includes('far_side')), false, 'no ladder on the far side');
      }
      const back = drive(3300, yOn(roofs.up, 3300), () => ({ dir: -1 }), 1500, (b) => b.onGround && b.y === 1285);
      assert.ok(back.done, `never came down in the yard: ${back.x}, ${back.y}`);
    });

    it('a plain jump in the loft stays under the roof, and its end walls reach it', () => {
      for (let x = 2320; x < 3290; x += 60) assert.equal(Math.round(drive(x, 870, (_, i) => ({ jump: i === 0 }), 200, (b) => b.onGround).y), 870, `from ${x}`);
      if (house === 'castle') return; // tests/snow-castle-roof-i1620.test.js
      for (const [id, floor] of [['loft_end', 870], ['great_end', 1285]]) {
        const w = barriers.find((b) => b.id === `wall_model_home_${id}`);
        const roof = yOn(roofs.up, w.x);
        assert.ok(w.yTop > roof && w.yTop < roof + 25 && w.yBot === floor, `${id} ${w.yTop} under ${roof}`);
      }
    });

    it('the pitched ones are slid down, the snowy ones not (I1391)', () => {
      const x = 3300;
      assert.equal(Boolean(slideUnder(platforms, x, yOn(roofs.up, x))), house === 'cabin' || house === 'ginger');
    });

    it('the way out by the fence at the far end of the yard, its arm to the left', () => {
      const [post] = street.signposts;
      assert.deepEqual([post.id, post.x - street.bounds.l, post.connects.map((c) => c.label)], ['signpost_model_home_left', 170, ['Model Houses']]);
      assert.ok(street.layers.find((l) => l.name === 'middleground').decos.some((d) => d.sprite === 'fence_wood1'));
    });

    it('the chimney over its rooms smokes, where it has one', () => {
      assert.deepEqual(modelChimneys(street), snowChimney(house) ? [snowChimney(house)] : []);
      assert.equal(snowChimney(house) === null, house === 'ginger');
    });
  });
}

describe('the log cabin on the street of model houses smokes too', () => {
  it('from the stocking on its roof', () => {
    const street = read(SNOW_MODEL_STREET.tsid);
    const door = street.doors.find((d) => d.sprite === 'k03_logcabin_01');
    const [[x, y]] = CHIMNEYS.k03_logcabin_01;
    assert.deepEqual(modelChimneys(street).map((c) => [c.x, c.y]), [[Math.round(door.x - door.w / 2 + x), Math.round(door.y - door.h + y)]]);
  });

  it('any other layout, and a file with none of the snow art, is left as it was', () => {
    const file = read('GHV38BSD7G32CMQ');
    assert.equal(withSnowHome(file, 'cabin'), file);
  });
});

describe('an owner\'s home has them too, by the house they picked', () => {
  const file = JSON.parse(readFileSync(join(import.meta.dirname, '../public/assets/home-interiors/snow-home.json'), 'utf8'));

  it('the same roofs and walls as the model home of that house', () => {
    for (const { tsid, house } of SNOW_SHOW_HOMES) {
      const own = withSnowHome(file, house);
      const show = read(tsid);
      assert.deepEqual(own.platforms, show.platforms, house);
      assert.deepEqual(own.ladders, show.ladders, house);
      assert.deepEqual(modelHomeBarriers(own).map((b) => b.id), show.barriers.map((b) => b.id), house);
    }
    assert.deepEqual(withSnowHome(file, '').platforms, withSnowHome(file, 'igloo').platforms, 'one of no house has the igloo\'s');
  });

  it('a Back Gate where the model home has its sign: Leave, as by the front door', () => {
    assert.deepEqual(file.home.gate, { x: 170, y: 1285 });
    const target = { classId: MODEL_GATE_CLASS, subtitle: 'Out to the street' };
    assert.equal(isModelHomeDoor(target), true);
    assert.deepEqual(modelHomeVerbs(target, 'snow-home').map((v) => [v.id, v.label]), [['model_leave', 'Leave']]);
  });
});
