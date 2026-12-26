/**
 * An Old Fashioned B&E (quest-rooms/tile-puzzle.js): the EXIT by the door is Tiny Speck's
 * sign_exit_starter_01a, placed where players' Snaps show it (left of the door at half its
 * height). Austin 2026-12-19, quick fixes after #1576.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as mod from '../public/js/quest-rooms/tile-puzzle.js?v=2a5e4c44';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'public/js/quest-rooms/tile-puzzle.js'), 'utf8');

describe('B&E EXIT sign', () => {
  it('is the shipped starter.swf deco, not a drawn box and label', () => {
    assert.equal(mod.EXIT_SIGN.deco, 'sign_exit_starter_01a');
    for (const f of ['sign_exit_starter_01a.webp', 'sign_exit_starter_01a@1.5x.webp']) {
      assert.ok(existsSync(join(root, 'public/assets/decos/groddle', f)), f);
    }
    assert.doesNotMatch(src, /kit\.label\(PIXI, 'EXIT'/);
    assert.match(src, /kit\.deco\(PIXI, EXIT_SIGN\.deco, EXIT_SIGN\.dx, EXIT_SIGN\.dy/);
  });

  it('hangs left of the door at about half its height, near its XML size', () => {
    const w = 134 * mod.EXIT_SIGN.scale;
    const h = 78 * mod.EXIT_SIGN.scale;
    // About the 67x39 the location XML gives it.
    assert.ok(Math.abs(w - 67) < 12 && Math.abs(h - 39) < 8, `${w}x${h}`);
    // The door frame runs x -64..64, y -176..0 around DOOR; the plate sits just left of it.
    const right = mod.EXIT_SIGN.dx + w / 2;
    assert.ok(right < -64 && right > -64 - 40, `plate right edge ${right}`);
    assert.ok(mod.EXIT_SIGN.dy < -60 && mod.EXIT_SIGN.dy > -120, `plate centre ${mod.EXIT_SIGN.dy}`);
    // Inside the reward room, clear of its left wall.
    assert.ok(mod.DOOR.x + mod.EXIT_SIGN.dx - w / 2 > mod.END_X1);
  });
});
