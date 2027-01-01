/**
 * An Old Fashioned B&E (quest-rooms/tile-puzzle.js): the EXIT by the door is Tiny Speck's
 * sign_exit_starter_01a, placed where players' Snaps show it (left of the door at half its
 * height). Austin 2026-12-19, quick fixes after #1576. Since the room is measured from
 * mackenzie's picture it is that picture's piece, in the art beside the doorway2 door.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as mod from '../public/js/quest-rooms/tile-puzzle.js?v=c4f2d142';
import { LAYOUT } from '../public/js/quest-rooms/tile-puzzle-art.js?v=e6bf4a0b';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'public/js/quest-rooms/tile-puzzle.js'), 'utf8');
const deco = (id) => LAYOUT.layers.flatMap((l) => l.decos).find((d) => d[7] === id);
const box = (d) => ({ x1: d[1] - d[3] / 2, x2: d[1] + d[3] / 2, y1: d[2] - d[4], y2: d[2] });

describe('B&E EXIT sign', () => {
  it('is the shipped starter.swf deco, not a drawn box and label', () => {
    assert.equal(mod.EXIT_SIGN.deco, 'sign_exit_starter_01a');
    assert.equal(deco('exit_sign')[0], 'sign_exit_starter_01a');
    for (const f of ['sign_exit_starter_01a.webp', 'sign_exit_starter_01a@1.5x.webp']) {
      assert.ok(existsSync(join(root, 'public/assets/decos/groddle', f)), f);
    }
    assert.doesNotMatch(src, /kit\.label\(PIXI, 'EXIT'/);
  });

  it('hangs left of the door at about half its height, near its XML size', () => {
    const s = box(deco('exit_sign'));
    const d = box(deco('door'));
    // About the 67x39 the location XML gives it.
    assert.ok(Math.abs(mod.EXIT_SIGN.w - 67) < 6 && Math.abs(mod.EXIT_SIGN.h - 39) < 6, `${mod.EXIT_SIGN.w}x${mod.EXIT_SIGN.h}`);
    // Just left of the door frame.
    assert.ok(s.x2 < d.x1 + 8 && s.x2 > d.x1 - 30, `plate right ${s.x2}, door left ${d.x1}`);
    // At about half the door's height.
    const mid = (d.y1 + d.y2) / 2;
    assert.ok(Math.abs((s.y1 + s.y2) / 2 - mid) < 25, `plate ${(s.y1 + s.y2) / 2}, door middle ${mid}`);
    // Inside the room by the door, clear of its left wall; the door is what you click.
    assert.ok(s.x1 > mod.SHAFT.right + 20);
    assert.ok(Math.abs(mod.DOOR.x - deco('door')[1]) < 4);
  });
});
