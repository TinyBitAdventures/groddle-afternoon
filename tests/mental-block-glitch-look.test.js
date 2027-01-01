/**
 * Mental Block quick fixes toward the Snaps (Austin 2026-12-19, after #1576): the grass along the
 * walkable tops is limbo1's own ground pieces (not drawn spikes), the ladders are Glitch's black
 * ones, and a billboard's face is one smooth pane, not two tones split by a hard line.
 * Since 2026-12-29 both levels are measured from the players' whole-level pictures (mackenzie's, cleops'
 * solved ones) by tools/room-pieces: these are the layouts' own pieces now, where the pictures show them,
 * and the code draws none of them.
 * Snaps: research/art-briefs/quest-rooms-pack3-2026-11-17/01-mental-block/ref/snap-114019.png,
 * snap-113711.png, snap-252621.png.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { levelGeometry, levelLadders, lineYAt, staticPlatforms } from '../public/js/quest-rooms/mental-block.js?v=fb428abc';
import { LAYOUT as MB1_LAYOUT } from '../public/js/quest-rooms/mental-block-art.js?v=fe54a92d';
import { LAYOUT as MB2_LAYOUT } from '../public/js/quest-rooms/mental-block-2-art.js?v=3db30074';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'public/js/quest-rooms/mental-block.js'), 'utf8');
const LAYOUTS = { mb1: MB1_LAYOUT, mb2: MB2_LAYOUT };
const pieces = (layout) => layout.layers.flatMap((l) => l.decos.map(([n, x, foot, w, h, r, flip, id]) => ({ n, x, foot, w, h, r, id })));

describe('Mental Block looks like the pictures (the layouts\' pieces)', () => {
  it('every piece the layouts use ships in assets/decos', () => {
    const manifest = new Set(JSON.parse(readFileSync(join(root, 'public/assets/decos/manifest.json'), 'utf8')));
    for (const layout of Object.values(LAYOUTS)) {
      for (const p of pieces(layout)) assert.ok(manifest.has(p.n) || existsSync(join(root, 'public/assets/decos/groddle', `${p.n}.webp`)), p.n);
    }
  });

  for (const stage of ['mb1', 'mb2']) {
    const geo = levelGeometry(stage);
    const all = pieces(LAYOUTS[stage]);

    it(`${stage}: the grass is limbo1's ground pieces, along the walk lines`, () => {
      const ground = all.filter((p) => /^ground_0[123]$/.test(p.n));
      assert.ok(ground.length >= 10, `${ground.length} ground pieces`);
      assert.doesNotMatch(src, /function groundEdge|function terrain|GROUND_EDGE/, 'no drawn ground');
      // Every walk line between stations has a ground piece over part of it.
      for (const line of geo.ground) {
        const [x1, x2] = [line[0][0], line[line.length - 1][0]];
        assert.ok(ground.some((p) => p.x + p.w / 2 > x1 && p.x - p.w / 2 < x2), `ground over ${x1}..${x2}`);
      }
    });

    it(`${stage}: the ladders are Glitch's striped black ladders where the room climbs`, () => {
      assert.doesNotMatch(src, /drawLadder/, 'no drawn ladders');
      const rungs = all.filter((p) => /^ladder_striped_(tile|base)_01a_newxpblack$/.test(p.n));
      for (const l of levelLadders(geo)) {
        assert.ok(rungs.some((p) => Math.abs(p.x - l.x) <= 4), `a ladder piece at x ${l.x}`);
      }
    });

    it(`${stage}: the boards are Tiny Speck's frame and pane, not drawn rectangles`, () => {
      assert.doesNotMatch(src, /function billboard|faceGradient/, 'no drawn boards');
      const frames = all.filter((p) => p.n === 'frame_cutout' && !p.id);
      assert.equal(frames.length, stage === 'mb1' ? 2 : 4, 'BLOCK DROP and CAUTION; Facts about Blocks and three Evaluations');
      if (stage === 'mb1') assert.equal(all.filter((p) => p.n === 'square_equilateral_01a_arbito_Transparency').length, 2);
    });
  }

  it('the walk lines sit on the pictures\' lit tops (6 px under the top of the black)', () => {
    // mackenzie's Mental Block: the ground at x 300, the second station's ledge at x 3100, the last ledge at x 5300.
    const geo = levelGeometry('mb1');
    assert.ok(Math.abs(lineYAt(geo.ground[0], 300) - 408) <= 4);
    assert.ok(Math.abs(lineYAt(geo.sections[1].plateau, 3100) - 167) <= 4);
    assert.ok(Math.abs(lineYAt(geo.sections[2].plateau, 5300) - 136) <= 4);
    for (const p of staticPlatforms(geo)) assert.ok(p.y1 > 0 && p.y1 < geo.H && p.y2 > 0 && p.y2 < geo.H, p.id);
  });
});
