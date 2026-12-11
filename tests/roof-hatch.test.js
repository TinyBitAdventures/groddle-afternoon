/**
 * #1008 / #1009, Austin 2026-12-05: "The escape hatch might be useful for large buildings, like towers that are too
 * high to jump up to. But I want it to be very small, not a ladder to the escape hatch, but just a small little
 * escape hatch up top that they can access"; then a one-floor flat house had no way up: the same hatch on every
 * flat-roofed house's top floor. Which homes get one (js/roof-hatch.js), where it sits, where climbing out stands
 * you, and that you stand there from the street's first frame (no frame at the door, no camera slide). Ours
 * (inventions roof-hatch). Run: node --test tests/roof-hatch.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { REACH_SPARE, ROOF_HATCH, TRIPLE_JUMP_RISE, houseHasFlatRoof, houseHatchX, roofHatchExit, towerHatchX, towerNeedsHatch, towerTopRise } from '../public/js/roof-hatch.js?v=884a9621';
import { TOWER_FLAT_TOPS, towerRoofLines } from '../public/js/home-tower.js?v=a9ba723c';
import { LOT_HOUSE_CHASSIS, LOT_HOUSE_ROOFS, QUARTER_HOUSES } from '../public/js/lot-houses.js?v=e9af4677';
import { houseLines } from '../public/js/home-house.js?v=2cf3365b';
import { runArc } from '../public/js/builder/reach-graph.js?v=9ee6ab7d';
import { NORMAL_BUFF, JUMP_SPEED } from '../public/js/avatar-step.js?v=8e037b52';
import { UNREACHED_JUMP } from '../tools/ecology/build-unreached-floors.mjs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const tower = (style, top, floors) => ({ built: true, style, floors, facingRight: true, config: { floor_top: top } });
const lot = (sprite, facingRight = false) => ({ chassis: LOT_HOUSE_CHASSIS, config: { sprite }, facingRight });

describe('which homes have a hatch', () => {
  it('TRIPLE_JUMP_RISE is the reach runs\' best triple jump, measured', () => {
    const m = UNREACHED_JUMP;
    const world = { buff: { ...NORMAL_BUFF, jump: m }, scale: 1, W: 4000, H: 5000, col: () => [], barriers: [], walls: [], tripleJump: true, ground: () => 4000 };
    const r = runArc(world, { x: 500, y: 4000, vx: 0, vy: JUMP_SPEED * m, onGround: false, tripleJumping: true }, { launch: true });
    assert.ok(Math.abs(4000 - r.minY - TRIPLE_JUMP_RISE) < 2, String(4000 - r.minY));
  });

  it('a flat Tower top exactly when it stands over a triple jump', () => {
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
    assert.equal(towerNeedsHatch(tower('adobe', 2, 9)), false, 'a pitched top');
    assert.equal(towerNeedsHatch({ ...tower('adobe', 1, 9), built: false }), false);
  });

  it('every flat-roofed house style, whatever its floors; a pitched one only with one floor (#1081)', () => {
    for (const sprite of Object.keys(QUARTER_HOUSES)) {
      const flat = Object.hasOwn(LOT_HOUSE_ROOFS, sprite);
      assert.equal(houseHasFlatRoof(lot(sprite)), flat, sprite);
      for (const floors of [1, 2, 3]) assert.equal(houseHatchX({ house: lot(sprite), floor: floors - 1, floors, width: 1050 }) != null, flat || floors === 1, `${sprite} ${floors}`);
    }
    assert.equal(houseHasFlatRoof({ chassis: 'cottage' }), false);
  });
});

describe('where the hatch sits', () => {
  it('a Tower: its top built floor only, the floor\'s middle', () => {
    const tall = tower('adobe', 1, 6);
    assert.equal(towerHatchX(tall, { floor: 5, width: 1178 }), 589);
    assert.equal(towerHatchX(tall, { floor: 4, width: 1178 }), null);
    assert.equal(towerHatchX(tall, { floor: 6, width: 1178, construction: true }), null);
  });
  it('a house: its top floor only (a one-floor house\'s ground floor), clear of Doors, the front door and ceiling pieces', () => {
    const house = lot('door_asset_alakol_2');
    assert.equal(houseHatchX({ house, floor: 0, floors: 1, width: 1050 }), 525);
    assert.equal(houseHatchX({ house, floor: 0, floors: 2, width: 1050 }), null);
    assert.equal(houseHatchX({ house, floor: 1, floors: 3, width: 1050 }), null);
    const avoidX = [525, 600, 966];
    const x = houseHatchX({ house, floor: 2, floors: 3, width: 1050, avoidX });
    assert.ok(avoidX.every((a) => Math.abs(x - a) >= ROOF_HATCH.clear) && x >= ROOF_HATCH.endGap && x <= 1050 - ROOF_HATCH.endGap, String(x));
  });
  it('is small (no ladder) and in reach from the floor under it (game.js interactReach: under 100 px)', () => {
    assert.ok(ROOF_HATCH.w <= 100 && ROOF_HATCH.h <= 50);
    // The box's bottom is reachTo over the floor plus its 6 px pad (js/pick.js spriteWorldHitBox).
    assert.ok(ROOF_HATCH.reachTo - 6 < 100);
  });
});

describe('climbing out', () => {
  it('stands you on the Tower\'s own top line, its middle', () => {
    const lines = [{ id: 'home-ground', x1: 0, y1: 870, x2: 3000, y2: 870 }, ...towerRoofLines('adobe', 4, { floor_top: 1 }, true, 1500, 870)];
    const top = lines[1];
    const at = roofHatchExit(lines, 0.5);
    assert.equal(at.y, top.y1);
    assert.ok(Math.abs(at.x - (top.x1 + top.x2) / 2) <= 1);
    assert.equal(roofHatchExit(lines.slice(0, 1), 0.5), null);
  });
  it('stands you on every flat house\'s roof (its terrace, the lower of two), never the street', () => {
    for (const sprite of Object.keys(LOT_HOUSE_ROOFS)) {
      for (const facingRight of [false, true]) {
        const lines = [{ id: 'home-ground', x1: 0, y1: 870, x2: 3000, y2: 870 }, ...houseLines(lot(sprite, facingRight), 1200, 870)];
        const roofs = lines.filter((l) => l.roof === true);
        const at = roofHatchExit(lines, 0.5);
        assert.ok(at.y < 870, sprite);
        assert.equal(at.y, Math.max(...roofs.map((l) => l.y1)), sprite);
      }
    }
  });
  it('the street is drawn with you already up there: the spot goes in before the first frame', () => {
    const game = read('public/game.js');
    // engine.enter hands a hatch's spot (spawnX, spawnY) to renderHomeScene, taken exactly...
    assert.match(game, /const at = Number\.isFinite\(opts\.spawnY\) && Number\.isFinite\(opts\.spawnX\) \? \{ spawnY: opts\.spawnY, arrive: 'exact' \} : \{\};\n\s+const load = \(\) => renderHomeScene\(homeState\.room, \{ spawnX: opts\.spawnX, \.\.\.at \}\);/);
    // ...which stands the avatar there before it sets the camera from the avatar and draws.
    const body = game.slice(game.indexOf('async function renderHomeScene('));
    // A hatch's spawnY comes first; treeyard's scene floor (the treehouse's yard) only when there is none.
    const placed = body.indexOf('player.y = Number.isFinite(opts.spawnY) ? opts.spawnY : Number.isFinite(sceneY) ? sceneY : GROUND_Y;');
    assert.ok(placed > 0 && placed < body.indexOf('camY = cameraTargetY(player?.y'), 'placed, then the camera');
    for (const f of ['public/js/features/home-tower-feature.js', 'public/js/features/homes-feature.js']) {
      assert.match(read(f), /engine\.enter\(HOME_STREET_TSID, \{ pol: \{ type: 'exterior' \}, spawnX: at\.x, spawnY: at\.y \}\)/, f);
    }
    // A visitor's: the visit scene's spawn is the roof spot (engine.enterScene places it, then snaps the camera).
    assert.match(read('public/js/features/neighbours-mp-feature.js'), /spawn: \{ x, y: onRoof \? onRoof\.y : built\.groundY \},/);
  });
});
