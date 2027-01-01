/**
 * An Old Fashioned B&E (quest-rooms/tile-puzzle.js): the lab is built of Tiny Speck's own pieces, measured from
 * mackenzie's picture (tile-puzzle-art.js, tools/room-pieces), and every walk line sits on the piece it walks on.
 * The look keeps Austin 2026-12-19, Explainer dec-19-rooms-vs-glitch call 6 (the two Snaps of this room): thick glowing
 * cyan bars in a deep teal shaft, gold-trimmed frames lit with dashes, ledges with grey tops, a dark rock band under the
 * floor, a rocky ceiling and pale walls with light circuit lines and rivets.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as m from '../public/js/quest-rooms/tile-puzzle.js?v=439ce621';
import { LAYOUT } from '../public/js/quest-rooms/tile-puzzle-art.js?v=e6bf4a0b';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'public/js/quest-rooms/tile-puzzle.js'), 'utf8');
const layers = LAYOUT.layers;
const decos = layers.flatMap((l) => l.decos.map((d) => ({ n: d[0], x: d[1], b: d[2], w: d[3], h: d[4], r: d[5], flip: d[6], id: d[7], f: l.filters })));
const byId = (id) => decos.find((d) => d.id === id);
const STRIP = 'platform_crosssection_horizontal_small_01a_starter';

describe('B&E lab, built of pieces', () => {
  it('is the picture at 1:1 and draws nothing by hand but the end box', () => {
    assert.deepEqual(LAYOUT.size, [m.W, m.H]);
    assert.match(src, /measuredView\(ctx\.engine, LAYOUT/);
    for (const gone of ['function drawLab(', 'function drawTile(', 'function drawGlyph(', 'function cyanBar(', 'function frameStrip(', 'function drawDoor(', 'new PIXI.Graphics();\n    drawLab']) {
      assert.ok(!src.includes(gone), gone);
    }
    // The one drawn thing: the glowing "end" box, no piece of which survives.
    assert.equal((src.match(/new PIXI\.Graphics\(\)/g) || []).length, 2, 'the end box and the door\'s click box');
    assert.match(src, /import \{ LAYOUT \} from '\.\/tile-puzzle-art\.js\?v=[0-9a-f]{8}';/);
  });

  it('has every bar of every tile in every state, at the maze\'s own lines', () => {
    for (const t of m.TILES) {
      for (let s = 0; s < m.STATES; s++) {
        const patterns = m.TILES.map((q) => q.states[q === t ? s : 0]);
        const { h, v } = m.barsOf(patterns);
        const mine = [...h, ...v].filter((b) => b.tile === t.id);
        const ids = m.pieceIds(t.id, s).filter((id) => id.startsWith('b'));
        assert.equal(ids.length, mine.length, `${t.id} state ${s}`);
        for (const b of h.filter((q) => q.tile === t.id)) {
          assert.ok(decos.some((d) => d.id?.startsWith(`b${t.r}_${s}_`) && Math.abs(d.b - 5 - b.y) <= 2.5 && Math.abs(d.x - d.w / 2 - b.x1) < 1 && Math.abs(d.x + d.w / 2 - b.x2) < 1), `${t.id} bar at ${b.y}`);
        }
        // Each has its glyph on the screen.
        assert.equal(m.pieceIds(t.id, s).filter((id) => id.startsWith('g')).length, mine.length);
      }
    }
  });

  it('keeps the call 6 look as pieces', () => {
    const bars = decos.filter((d) => /^b\d_/.test(d.id || ''));
    // Thick glowing cyan bars: a white piece under a full cyan tint, 10 px.
    assert.ok(bars.every((d) => d.n === 'mask_white' && d.f.tintColor === 0x00ffff && d.f.tintAmount === 100));
    assert.ok(bars.every((d) => Math.min(d.w, d.h) >= 10));
    // A deep teal shaft.
    assert.ok(byId('shaft').f.tintColor >> 16 < 0x10 && (byId('shaft').f.tintColor & 0xff) > 0x50);
    // Gold-trimmed frames lit with dashes: the crosssection strips, upright ones turned a quarter.
    assert.ok(decos.filter((d) => d.n === STRIP && d.r === 90).length >= 10);
    assert.ok(decos.some((d) => d.n === 'platform_crosssection_joint_l_01a_starter'));
    // Slabs and ledges with grey tops, a dark rock band, a rocky ceiling, circuit lines with rivets, the white pipe.
    assert.ok(decos.filter((d) => d.n === 'platform_angled_close_01_starter').length >= 9);
    assert.ok(byId('rock_r').f.tintColor < 0x303030);
    assert.ok(decos.filter((d) => d.n === 'ceiling').length >= 2);
    assert.ok(decos.filter((d) => d.n === 'wall_seam_separated_01a_starter').length >= 6);
    assert.ok(decos.filter((d) => d.n === 'pillar').length === 2);
    // The screens and the ladder.
    assert.equal(decos.filter((d) => d.n === 'window_cutout').length, 3);
    assert.ok(decos.filter((d) => d.n === 'ladder_lemiserable_01a_starter').length >= 1);
  });

  it('puts every walk line along the middle of its lit top', () => {
    // A ledge's grey top is 24 px over its strip; the line runs 12 px over the strip.
    const top = (id) => byId(`${id}_top`);
    for (const [id, line] of [['ledge_u', m.LEDGES[0]], ['ledge_l', m.LEDGES[1]], ['ledge_r1', m.ROOM.ledges[3]], ['ledge_r2', m.ROOM.ledges[2]], ['ledge_r3', m.ROOM.ledges[1]], ['ledge_r4', m.ROOM.ledges[0]]]) {
      const d = top(id);
      assert.ok(Math.abs(d.b - d.h / 2 - line.y) <= 1.5, `${id}: top ${d.b - d.h} to ${d.b}, line ${line.y}`);
      assert.ok(line.x1 >= d.x - d.w / 2 - 20 && line.x2 <= d.x + d.w / 2 + 20, `${id} ends`);
    }
    // The end ledge's line is the top row's floor, on its top.
    const e = top('ledge_end');
    assert.ok(m.END_LEDGE.y > e.b - e.h && m.END_LEDGE.y < e.b);
    // Slabs: their tops are 15 px.
    for (const [i, s] of m.SLABS.entries()) {
      const d = byId(`${['slab_u', 'slab_l'][i]}_top_l`);
      assert.ok(s.y > d.b - d.h - 1 && s.y <= d.b, `${s.id}`);
    }
    // The floors: left and the room by the door.
    const fl = byId('floor_l_top');
    // #2158: the lab's line climbs the drawn floor, from its front edge to its back one at the frame.
    for (const x of [0, m.SPAWN.x, m.LADDER.x, m.BUTTONS.t2.x, 570]) assert.ok(m.floorAt(x) > fl.b - fl.h && m.floorAt(x) < fl.b, `on the floor at ${x}`);
    // Both floors reach the frames, slant and all, behind them.
    const slant = (d) => (d.w * 226) / 1686;
    assert.ok(fl.x + fl.w / 2 - slant(fl) >= m.SHAFT.step);
    const fr = byId('floor_r_top');
    assert.ok(Math.abs(fr.b - fr.h / 2 - m.ROOM.floor.y) <= 4);
    assert.ok(fr.x - fr.w / 2 + slant(fr) <= m.SHAFT.outer + 5);
    // The shaft's frames are where its walls are.
    const left = decos.filter((d) => d.id?.startsWith('frame_left_'));
    assert.ok(left.every((d) => d.x <= m.SHAFT.left && d.x + d.h >= m.SHAFT.left));
    const right = decos.filter((d) => d.id?.startsWith('frame_right_'));
    assert.ok(right.every((d) => d.x <= m.SHAFT.right && d.x + d.h >= m.SHAFT.right));
    // The ladder piece covers the climb.
    const lad = decos.filter((d) => d.n === 'ladder_lemiserable_01a_starter');
    assert.ok(Math.min(...lad.map((d) => d.b - d.h)) <= m.LADDER.top + 25 && Math.max(...lad.map((d) => d.b)) >= m.LADDER.bottom - 50);
    assert.ok(lad.every((d) => Math.abs(d.x - m.LADDER.x) < 3));
  });

  it('cites the Snaps and the call', () => {
    assert.ok(src.includes('PHF624MH10D2RFE_135683-13b9ab5f5b_o.png'));
    assert.ok(src.includes('PUVDK6773BJ2RF3_146335-6ccdeaf091_o.png'));
    assert.ok(src.includes('Explainer dec-19-rooms-vs-glitch call 6'));
  });
});
