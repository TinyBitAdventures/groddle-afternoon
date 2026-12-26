// #961: a Gameshow Ticket used on a rising street (the Stairs) put its wheel under the floor, out of
// sight: game.js looked for a floor under the feet 100 px ahead (avatar-step.js avatarGround reaches
// only a little above the feet) and, finding none, stood the wheel on the street's bottom.
// Glitch: gameshow_ticket.js 113-123 puts it at pc.x + 100, pc.y; npc_spinning_wheel.js 539
// obey_physics false leaves it there.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { wheelSpawnPoint } from '../public/js/spinning-wheel.js?v=e08c4cba';
import { platformsScreen, platformYAt, isStandable } from '../public/js/street-model.js?v=4ded635c';
import { streetBottomY } from '../public/js/avatar-step.js?v=91deacc2';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const streetsDir = path.join(root, 'public/assets/streets');
const readStreet = (f) => JSON.parse(fs.readFileSync(path.join(streetsDir, f), 'utf8'));
// The camera as it follows a standing player: 960 x 408 world px, feet three quarters down.
const viewAround = (x, y, worldW) => {
  const w = 960;
  const h = 408;
  return { x: Math.max(0, Math.min(x - w / 2, Math.max(0, worldW - w))), y: y - h * 0.75, w, h };
};

test('#961 game.js places the wheel with wheelSpawnPoint, never by a floor search', () => {
  const src = fs.readFileSync(path.join(root, 'public/game.js'), 'utf8');
  const at = src.indexOf('function spawnSpinningWheel(');
  const body = src.slice(at, src.indexOf('\n}\n', at));
  assert.match(body, /wheelSpawnPoint\(/);
  assert.doesNotMatch(body, /resolveGround|avatarGround|groundAt/);
});

test('#961 on the Stairs the wheel stands 100 px ahead at the feet, in sight', () => {
  const street = readStreet('GIFFUV4ATQ72I6D.json');
  const plats = platformsScreen(street);
  const W = street.bounds.r - street.bounds.l;
  let tried = 0;
  for (const p of plats) {
    if (!isStandable(p)) continue;
    for (let x = Math.ceil(Math.min(p.x1, p.x2)); x <= Math.max(p.x1, p.x2); x += 5) {
      const feet = platformYAt(p, x, 0);
      if (feet == null) continue;
      tried++;
      const view = viewAround(x, feet, W);
      const spot = wheelSpawnPoint({ x, y: feet, worldW: W, view });
      assert.equal(spot.y, feet, `feet ${feet} at x ${x}`);
      if (x + 100 <= W - 100 && x + 100 <= view.x + view.w - 60) assert.equal(spot.x, x + 100);
    }
  }
  assert.ok(tried > 100);
});

test('#961 on every street the wheel stands at the feet, in sight, never at the street bottom', () => {
  const bad = [];
  let streets = 0;
  for (const f of fs.readdirSync(streetsDir)) {
    if (!f.endsWith('.json') || f === 'index.json') continue;
    let s;
    try { s = readStreet(f); } catch { continue; }
    if (!s?.platforms?.length || !s.bounds) continue;
    streets++;
    const plats = platformsScreen(s);
    const W = s.bounds.r - s.bounds.l;
    const bottom = streetBottomY(s);
    for (const p of plats) {
      if (!isStandable(p)) continue;
      for (let x = Math.ceil(Math.min(p.x1, p.x2)); x <= Math.max(p.x1, p.x2); x += 60) {
        const feet = platformYAt(p, x, 0);
        if (feet == null) continue;
        const view = viewAround(x, feet, W);
        const spot = wheelSpawnPoint({ x, y: feet, worldW: W, view });
        const inSight = spot.x >= view.x && spot.x <= view.x + view.w && spot.y >= view.y && spot.y <= view.y + view.h;
        if (spot.y !== feet || !inSight || (spot.y === bottom && feet !== bottom)) bad.push(`${s.tsid} x ${x}`);
      }
    }
  }
  assert.ok(streets > 1000, `${streets} streets`);
  assert.deepEqual(bad.slice(0, 5), []);
});

test('#961 a wheel that would stand out of sight stands beside the player', () => {
  // Ahead is past the view's right edge (the camera at the street's end): behind instead.
  const view = { x: 0, y: 0, w: 960, h: 408 };
  assert.deepEqual(wheelSpawnPoint({ x: 900, y: 300, worldW: 5000, view }), { x: 800, y: 300, beside: true });
  // Neither side in sight: at the player.
  assert.deepEqual(wheelSpawnPoint({ x: 480, y: 300, worldW: 5000, view: { x: 400, y: 0, w: 160, h: 408 } }), { x: 480, y: 300, beside: true });
  // Glitch's own case: 100 px ahead, at the feet.
  assert.deepEqual(wheelSpawnPoint({ x: 400, y: 321, worldW: 5000, view }), { x: 500, y: 321, beside: false });
  // The street's right edge holds the wheel 100 px in.
  assert.equal(wheelSpawnPoint({ x: 4990, y: 300, worldW: 5000 }).x, 4900);
});

test('#1883 a Treehouse yard with negative worldLeft spawns the wheel in sight, never clamped to +95', () => {
  const view = { x: -1600, y: 200, w: 960, h: 408 };
  const spot = wheelSpawnPoint({ x: -1200, y: 500, worldLeft: -1860, worldW: 1600, view });
  assert.deepEqual(spot, { x: -1100, y: 500, beside: false });
  // Near the yard's far-left edge (-1860), clamp 95 px inside worldLeft (-1765), not +95.
  const farLeft = wheelSpawnPoint({ x: -1840, y: 500, worldLeft: -1860, worldW: 1600, view: { x: -1860, y: 200, w: 960, h: 408 } });
  assert.equal(farLeft.x, -1740);
  const src = fs.readFileSync(path.join(root, 'public/game.js'), 'utf8');
  const at = src.indexOf('function spawnSpinningWheel(');
  const body = src.slice(at, src.indexOf('\n}\n', at));
  assert.match(body, /worldLeft:\s*sceneWorldLeft\(\)/);
});
