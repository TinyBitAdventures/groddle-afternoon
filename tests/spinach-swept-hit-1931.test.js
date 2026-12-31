/**
 * #1931 (Yen 2026-12-27): running with Spinach (570 px/s) on Ancestral Lands skipped
 * passing quoins and dust traps because both collision checks tested only the final
 * point (player.x, player.y) instead of sweeping the per-frame segment, and
 * sharedTrapTrigger sent obj_act without flushing throttled move frames first.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { quoinTouches } from '../public/js/quoins.js?v=42ba405b';
import { dustTrapHit } from '../public/js/resource-nodes.js?v=d10e661e';

const SPIKE = join(import.meta.dirname, '..', 'public');

describe('#1931: Spinach speed bursts never tunnel past quoins or Dust Traps', () => {
  it('quoinTouches catches a quoin crossed during a fast Spinach / low-FPS frame step', () => {
    const q = { x: 1000, y: 540, typeId: 'xp' };
    const feetY = 600;
    // Standing 60 px past the quoin does not touch at a single point:
    assert.equal(quoinTouches(q, 1060, feetY), false);
    // Sweeping from x=940 to x=1060 (120 px step, e.g. Spinach on a slow frame) catches it:
    assert.equal(quoinTouches(q, 1060, feetY, { prevX: 940, prevY: feetY }), true);
    // Moving in the opposite direction (right-to-left) also catches it:
    assert.equal(quoinTouches(q, 940, feetY, { prevX: 1060, prevY: feetY }), true);
  });

  it('quoinTouches still preserves jump-over clearance and ignores street teleports', () => {
    const q = { x: 1000, y: 542, typeId: 'xp' };
    // High jump clearing well above the standing quoin still misses:
    assert.equal(quoinTouches(q, 1060, 420, { prevX: 940, prevY: 420 }), false);
    // A 1000 px teleport across the street never sweeps quoins in between:
    assert.equal(quoinTouches(q, 1500, 600, { prevX: 500, prevY: 600 }), false);
  });

  it('dustTrapHit catches a Dust Trap crossed during a fast Spinach / low-FPS frame step', () => {
    const trap = { x: 1000, y: 600 };
    // Single-point check at 1030 misses the 36 px-wide (+/-18 px) trap hitbox:
    assert.equal(dustTrapHit(trap, 1030, 600), false);
    // Sweeping from x=970 to x=1030 (60 px Spinach frame step) triggers it:
    assert.equal(dustTrapHit(trap, 1030, 600, 970, 600), true);
    assert.equal(dustTrapHit(trap, 970, 600, 1030, 600), true);
    // Jumping over the 200 px tall trap box still misses:
    assert.equal(dustTrapHit(trap, 1030, 380, 970, 380), false);
    // Teleports (>350 px) do not sweep traps in between:
    assert.equal(dustTrapHit(trap, 1500, 600, 500, 600), false);
  });

  it('game.js, resource-nodes-feature.js, and street-objects-feature.js wire swept checks and move flush', () => {
    const game = readFileSync(join(SPIKE, 'game.js'), 'utf8');
    const nodes = readFileSync(join(SPIKE, 'js/features/resource-nodes-feature.js'), 'utf8');
    const objs = readFileSync(join(SPIKE, 'js/features/street-objects-feature.js'), 'utf8');
    assert.match(game, /player\.prevX\s*=\s*prevPlayerX/);
    assert.match(game, /quoinTouches\(q,\s*player\.x,\s*player\.y,\s*\{[^}]*prevX:\s*stepPrevX,\s*prevY:\s*stepPrevY/);
    assert.match(nodes, /dustTrapHit\(entity,\s*player\.x,\s*player\.y,\s*player\.prevX,\s*player\.prevY\)/);
    assert.match(objs, /sharedTrapTrigger\(key, go, engine\)[\s\S]{0,900}flushMove/);
  });
});
