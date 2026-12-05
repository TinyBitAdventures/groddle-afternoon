/**
 * #1009, Austin 2026-12-05: "The escape hatch might be useful for large buildings, like towers that are too high
 * to jump up to. But I want it to be very small, not a ladder to the escape hatch, but just a small little escape
 * hatch up top that they can access." Which Towers get one (js/tower-hatch.js: a flat top no triple jump
 * reaches, by the reach runs' own jump), where it sits, and where climbing out stands you. Ours (inventions
 * tower-roof-hatch). Run: node --test tests/tower-roof-hatch.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { REACH_SPARE, TOWER_HATCH, TRIPLE_JUMP_RISE, towerHatchExit, towerHatchX, towerNeedsHatch, towerTopRise } from '../public/js/tower-hatch.js?v=a8b6a431';
import { TOWER_FLAT_TOPS, towerRoofLines } from '../public/js/home-tower.js?v=2a1baf3c';
import { LOT_HOUSE_ROOFS, QUARTER_HOUSES, lotHouseRoofLines } from '../public/js/lot-houses.js?v=db1ede49';
import { runArc } from '../public/js/builder/reach-graph.js?v=e9938eba';
import { NORMAL_BUFF, JUMP_SPEED } from '../public/js/avatar-step.js?v=fbed9b80';
import { UNREACHED_JUMP } from '../tools/ecology/build-unreached-floors.mjs';

const tower = (style, top, floors) => ({ built: true, style, floors, facingRight: true, config: { floor_top: top } });

describe('too tall to jump onto', () => {
  it('TRIPLE_JUMP_RISE is the reach runs\' best triple jump, measured', () => {
    const m = UNREACHED_JUMP;
    const world = { buff: { ...NORMAL_BUFF, jump: m }, scale: 1, W: 4000, H: 5000, col: () => [], barriers: [], walls: [], tripleJump: true, ground: () => 4000 };
    const r = runArc(world, { x: 500, y: 4000, vx: 0, vy: JUMP_SPEED * m, onGround: false, tripleJumping: true }, { launch: true });
    assert.ok(Math.abs(4000 - r.minY - TRIPLE_JUMP_RISE) < 2, String(4000 - r.minY));
  });

  it('a flat Tower top gets a hatch exactly when it stands over a triple jump', () => {
    for (const [style, tops] of Object.entries(TOWER_FLAT_TOPS)) {
      for (const top of Object.keys(tops).map(Number)) {
        for (let floors = 2; floors <= 9; floors += 1) {
          const t = tower(style, top, floors);
          assert.equal(towerNeedsHatch(t), towerTopRise(t) > TRIPLE_JUMP_RISE - REACH_SPARE, `${style} ${top} ${floors}`);
        }
        assert.equal(towerNeedsHatch(tower(style, top, 2)), false, 'two floors: a jump gets there');
        assert.equal(towerNeedsHatch(tower(style, top, 9)), true, 'nine floors: out of reach');
      }
    }
  });

  it('no hatch for a pitched top, an unbuilt Tower, or any house roof (all within a jump)', () => {
    assert.equal(towerNeedsHatch(tower('adobe', 2, 9)), false);
    assert.equal(towerNeedsHatch({ ...tower('adobe', 1, 9), built: false }), false);
    for (const sprite of Object.keys(LOT_HOUSE_ROOFS)) {
      const [w, h] = QUARTER_HOUSES[sprite];
      const rise = -Math.min(...lotHouseRoofLines(sprite, w, h).map((l) => l.y1));
      assert.ok(rise <= TRIPLE_JUMP_RISE - REACH_SPARE, `${sprite} ${rise}`);
    }
  });
});

describe('the hatch', () => {
  const tall = tower('adobe', 1, 6);
  it('only on the top built floor, never the floor going up, in the floor\'s middle', () => {
    assert.equal(towerHatchX(tall, { floor: 5, width: 1178 }), 589);
    assert.equal(towerHatchX(tall, { floor: 4, width: 1178 }), null);
    assert.equal(towerHatchX(tall, { floor: 6, width: 1178, construction: true }), null);
    assert.equal(towerHatchX(tower('adobe', 1, 3), { floor: 2, width: 1178 }), null);
  });
  it('is small (no ladder) and in reach from the floor under it (game.js interactReach: under 100 px)', () => {
    assert.ok(TOWER_HATCH.w <= 100 && TOWER_HATCH.h <= 50);
    // The box's bottom is reachTo over the floor plus its 6 px pad (js/pick.js spriteWorldHitBox).
    assert.ok(TOWER_HATCH.reachTo - 6 < 100);
  });
  it('climbing out stands you on the Tower\'s own top line, its middle', () => {
    const lines = [{ id: 'street-1', x1: 0, y1: 870, x2: 3000, y2: 870 }, ...towerRoofLines('adobe', 4, { floor_top: 1 }, true, 1500, 870)];
    const top = lines[1];
    const at = towerHatchExit(lines, 0.5);
    assert.equal(at.y, top.y1);
    assert.ok(Math.abs(at.x - (top.x1 + top.x2) / 2) <= 1);
    assert.ok(at.x >= top.x1 + TOWER_HATCH.edge && at.x <= top.x2 - TOWER_HATCH.edge);
    assert.equal(towerHatchExit(lines.slice(0, 1), 0.5), null);
  });
});
