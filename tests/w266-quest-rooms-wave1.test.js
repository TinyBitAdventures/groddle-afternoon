// W266 (Call #7): Quest Room Overhaul Wave 1 — Color Unblocking 14x11 felt grid, Operation Grow 4-stalk tunnel puzzle,
// Esquibeth Eastern & Western Grotto underwater lower half, and Winter Haven/Winter Walk panorama parity.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as cu from '../public/js/quest-rooms/color-unblocking.js?v=52e8a113';
import * as og from '../public/js/quest-rooms/operation-grow.js?v=86f7b43c';
import * as esq from '../public/js/quest-rooms/esquibeth.js?v=c5b17c93';
import * as ww from '../public/js/winter-walk-streets.js?v=c04353fc';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('W266 Wave 1: Color Unblocking 14x11 felt grid', () => {
  it('transcribes the authentic 14x11 grid with top-left spawn and bottom-right exit alcove', () => {
    assert.equal(cu.GRID_COLS, 14);
    assert.equal(cu.GRID_ROWS, 11);
    assert.equal(cu.COLOR_GRID.length, 11);
    for (const row of cu.COLOR_GRID) assert.equal(row.length, 14);
    // Top-left spawn pocket open, bottom-right door alcove open.
    assert.equal(cu.COLOR_GRID[0].slice(0, 3), '...');
    assert.equal(cu.COLOR_GRID[10].slice(12), '..');
    // Every square read off the middle of its square in the picture (W268: 13 had been copied wrong).
    assert.deepEqual([...cu.COLOR_GRID].slice(2, 7), ['KKBKBRYYBBRRBY', 'YYBBBYYRRYYRBY', 'RYYRYYRRRYBRRY', 'RKRRRKKKKYBYYY', 'RKBBYK.BBBBBRR']);
    assert.deepEqual([...cu.COLOR_GRID].slice(9), ['YBBKYBBRRKBB..', 'YYBRRRBYYYBK..']);
    // Blocks at the picture's size, 140 x 135: taller than a Glitch.
    const cell = cu.cellRect(0, 0);
    assert.deepEqual([cell.x2 - cell.x1, cell.y2 - cell.y1], [140, 135]);
  });

  it('pops connected colored groups while keeping solid charcoal walls intact', () => {
    const g0 = cu.initialGrid();
    const before = cu.remainingClearable(g0);
    // Solid charcoal K cannot be popped.
    const kRes = cu.clearGroup(g0, 2, 0);
    assert.equal(kRes.cleared.length, 0);
    // Connected red cluster at (0, 4..6) pops together.
    const rRes = cu.clearGroup(g0, 0, 4);
    assert.ok(rRes.cleared.length >= 3, `popped ${rRes.cleared.length} red cells`);
    assert.equal(rRes.color, 'red');
    assert.equal(cu.remainingClearable(rRes.grid), before - rRes.cleared.length);
  });
});

describe('W266 Wave 1: Operation Grow 4-stalk tunnel puzzle', () => {
  // Room pieces 2026-12-29: measured again from the AFTER and BEFORE pictures (mackenzie): the carving is 4, 2, 2 and 3
  // segments, the dark room's stalks 1, 3, 1 and 1 (tests/quest-room-operation-grow.test.js has the rest).
  it('matches Operation Grow BEFORE/AFTER pictures: 3 blue + 1 green stalk, carved diagram [4,2,2,3], retractable trunk', () => {
    const sceneSrc = readFileSync(join(root, 'public/js/operation-grow-scene.js'), 'utf8');
    assert.equal((sceneSrc.match(/colour: 'blue'/g) || []).length, 3);
    assert.equal((sceneSrc.match(/colour: 'green'/g) || []).length, 1);
    assert.deepEqual([...og.START_HEIGHTS, og.GREEN.start], [1, 3, 1, 1]);
    assert.deepEqual([...og.TARGET_HEIGHTS, og.GREEN.grown], [4, 2, 2, 3]);
    assert.ok(og.growBarriers(false).some((b) => b.id === 'og_trunk'));
    assert.ok(!og.growBarriers(true).some((b) => b.id === 'og_trunk'));
  });
});

describe('W266 Wave 1: Esquibeth underwater Eastern & Western Grottos', () => {
  it('sets underwater surface on waterfall_01 & waterfall_02 with buoyant swim physics below waterline', () => {
    const east = esq.stageLayout('waterfall_01');
    const west = esq.stageLayout('waterfall_02');
    const climb = esq.stageLayout('waterfall_03');
    assert.equal(east.waterY, esq.WATER_SURFACE_Y);
    assert.equal(west.waterY, esq.WATER_SURFACE_Y);
    assert.equal(climb.waterY, undefined);
    // Above water: default physics (null); below water: buoyant low-gravity swim physics.
    const dry = esq.room.physics({ data: { layout: east }, player: { y: east.waterY - 50 } });
    const wet = esq.room.physics({ data: { layout: east }, player: { y: east.waterY + 80 } });
    assert.equal(dry, null);
    assert.ok(wet && wet.gravity < 0.5 && wet.jump > 1);
  });
});

describe('W266 Wave 1: Winter Walk basalt arch & Winter Haven ceiling pipes + continuous boardwalk', () => {
  it('builds basalt rock arch legs + moon on Winter Walk and ceiling pipes + full-width boardwalk on Winter Haven', () => {
    // 2026-12-29: measured from mackenzie's picture (js/winter-walk-art.js): the basalt arch is the
    // picture's own cliffside pieces hung upside down from the top, and its white "moon" is the
    // passage to Winter Haven (game.js draws it at WINTER_WALK_PASSAGE), not a deco.
    const walk = ww.winterWalkStreet();
    const all = walk.layers.flatMap((l) => l.decos);
    const hung = all.filter((d) => /^cliffside_1[bcd]_al1$/.test(d.sprite) && Math.abs(Math.abs(d.r || 0) - 180) < 5);
    assert.ok(hung.length >= 4, `${hung.length} cliff pieces hung from the top`);
    assert.ok(!all.some((d) => d.id === 'walk_moon'));

    const haven = ww.winterHavenStreet();
    // 2026-12-29: measured from mackenzie's picture, wall to wall (js/winter-haven-art.js).
    assert.equal(ww.WINTER_HAVEN_BOARDWALK_BREAKS[0], haven.bounds.l);
    const ceil = haven.layers.flatMap((l) => l.decos);
    assert.ok(ceil.some((d) => d.id === 'haven_ceil_pipe_1'));
    assert.ok(ceil.some((d) => d.id === 'haven_ceil_pipe_2'));
  });
});
