/**
 * Report #1090: in Le Misérable the first crawl doorway let an unshrunk Glitch through; the second
 * stopped it. The lab (GIFM4BD43383DKV) has its own PhysicsSetting pc_scale 0.866, so the avatar's
 * normal size there is 0.866, and walls tested an 80 px body x scale (69.3 px) against a 69 px gap.
 * Glitch tested the head circle against walls as well as the feet (glitch-client
 * AvatarPhysicsHandler.as 1006-1016, the head at calcCircleGap 567): its top is about 110 x scale
 * over the feet (street-model.js avatarHeadReach), 96 px at 0.866, so only a shrunk avatar fits.
 * The same height closes one Camsteeple Strat gap a full-size avatar walked under (92 px).
 * On main: the first doorway passes at 0.866 and the Camsteeple Strat gap passes at scale 1.
 * Run: node --test tests/le-miserable-first-door-1090.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NORMAL_BUFF, avatarGround, stepAvatar } from '../public/js/avatar-step.js?v=b8520853';
import { barriersScreen, platformsScreen, streetWidth, worldToScreen } from '../public/js/street-model.js?v=b305b14d';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${tsid}.json`), 'utf8'));

/** Walk along the floor from world x `fromX` to `toX` at feet `floorY`; where the avatar ends up (world x). */
function walk(s, fromX, toX, floorY, bodyScale) {
  const platforms = platformsScreen(s);
  const barriers = barriersScreen(s);
  const start = worldToScreen(s, fromX, floorY);
  const end = worldToScreen(s, toX, floorY);
  const dir = Math.sign(end.x - start.x);
  const body = { x: start.x, y: start.y, vx: 0, vy: 0, onGround: true };
  const ground = (x, y, vy) => avatarGround(platforms, x, y, vy, { street: s, fallback: start.y });
  for (let f = 0; f < 600 && (end.x - body.x) * dir > 0; f += 1) {
    body.vx = 4 * dir;
    stepAvatar(body, { platforms, barriers, worldW: streetWidth(s), bodyScale, ground });
  }
  return body.x - (start.x - fromX);
}

describe('#1090 walls meet the head circle, as Glitch\'s did', () => {
  const lab = street('GIFM4BD43383DKV');
  const normal = lab.physics.setting.pc_scale;
  const doorways = { first: [-1114, -1086], second: [1850, 1910] };

  for (const [name, [a, b]] of Object.entries(doorways)) {
    it(`Le Misérable's ${name} doorway stops the unshrunk avatar (scale ${normal}) both ways`, () => {
      assert.equal(normal, 0.866);
      assert.ok(walk(lab, a - 60, b + 60, -109, normal) < b + 30, `${name}: unshrunk walks under going right`);
      assert.ok(walk(lab, b + 60, a - 60, -109, normal) > a - 30, `${name}: unshrunk walks under going left`);
    });
    it(`Le Misérable's ${name} doorway lets the shrunk avatar (0.5) through both ways`, () => {
      assert.ok(walk(lab, a - 60, b + 60, -109, 0.5) >= b + 59, `${name}: shrunk stopped going right`);
      assert.ok(walk(lab, b + 60, a - 60, -109, 0.5) <= a - 59, `${name}: shrunk stopped going left`);
    });
  }

  it('Camsteeple Strat\'s 92 px gap under wall_1293069416924 stops a full-size avatar, as in Glitch', () => {
    const s = street('GCR1356LOEM1NUI');
    const w = barriersScreen(s).find((b) => b.id === 'wall_1293069416924');
    assert.ok(w, 'the wall');
    const floor = platformsScreen(s).filter((p) => Math.min(p.x1, p.x2) < w.x && Math.max(p.x1, p.x2) > w.x)
      .map((p) => p.y1 + (p.y2 - p.y1) * ((w.x - p.x1) / (p.x2 - p.x1))).filter((y) => y > w.yBot).sort((a, b) => a - b)[0];
    assert.ok(floor - w.yBot > 80 && floor - w.yBot < 111, `gap ${floor - w.yBot}`);
    const platforms = platformsScreen(s);
    const barriers = barriersScreen(s);
    const ground = (x, y, vy) => avatarGround(platforms, x, y, vy, { street: s, fallback: floor });
    const crosses = (dir) => {
      const body = { x: w.x - 40 * dir, y: floor, vx: 0, vy: 0, onGround: true };
      for (let f = 0; f < 40; f += 1) { body.vx = 4 * dir; stepAvatar(body, { buff: NORMAL_BUFF, platforms, barriers, worldW: streetWidth(s), bodyScale: 1, ground }); }
      return (body.x - w.x) * dir > 0;
    };
    // The wall's pc_perm decides which ways it blocks; at least one way it must now stop the body.
    const ways = [w.fromLeft ? 1 : 0, w.fromRight ? -1 : 0].filter(Boolean);
    for (const dir of ways) assert.equal(crosses(dir), false, `walks under going ${dir > 0 ? 'right' : 'left'}`);
  });
});
