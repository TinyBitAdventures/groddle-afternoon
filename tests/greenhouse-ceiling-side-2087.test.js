/**
 * Report #2087 (a Tower floor with the greenhouse ceiling and the Greenhouse Wall: "I don't love the way the ceiling
 * meets the wall here"): the ceiling's bottom beam ran on past the corner over the side wall. Over a side wall the
 * greenhouse ceiling's tile is now its beamless side piece (js/home-wallpaper.js GREENHOUSE_CEILING_SIDE,
 * tools/greenhouse-ceiling-side/build.py), and on a Tower floor its tiles line up with the walls.
 *
 * Run: node --test tests/greenhouse-ceiling-side-2087.test.js
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { GREENHOUSE_CEILING, GREENHOUSE_CEILING_SIDE, SEG, TOWER_FRAME, hasPiece, pieceUrl, roomPieces } from '../public/js/home-wallpaper.js?v=95782d61';
import { isGreenhouseCeiling } from '../public/js/features/homes-feature.js?v=f7c84c2a';

const PUB = join(import.meta.dirname, '../public');
const room = (layout, extra = {}) => ({ layout, walls: Array(7).fill('greenhouse_wall'), wall: 'greenhouse_wall', floor: 'woodpanel', ceiling: GREENHOUSE_CEILING, wallSegments: 7, ...extra });
const ceilings = (r) => r.pieces.filter((p) => p.target === 'ceiling' && !p.above).map((p) => [p.piece === GREENHOUSE_CEILING_SIDE ? 'side' : p.piece === GREENHOUSE_CEILING ? 'glass' : p.piece, p.x, Boolean(p.flip)]);
const endWall = (r) => r.pieces.find((p) => p.layer === 'wall' && /_end$|_right$|_left$/.test(p.piece) && !p.view && !p.above);

describe('#2087: the greenhouse ceiling meets a side wall at its corner', () => {
  it('the side piece is drawn as greenhouse glass, from its own files', () => {
    assert.equal(hasPiece(GREENHOUSE_CEILING_SIDE), true);
    assert.equal(isGreenhouseCeiling(GREENHOUSE_CEILING_SIDE), true, 'its panes go clear over the ceiling\'s sky');
    for (const hires of [false, true]) assert.ok(existsSync(join(PUB, pieceUrl(GREENHOUSE_CEILING_SIDE, hires))), pieceUrl(GREENHOUSE_CEILING_SIDE, hires));
  });

  it('a Tower floor: the tiles stand on the walls\' posts, the last one over the side wall from the corner, beamless', () => {
    const r = roomPieces(room('tower', { walls: Array(TOWER_FRAME.wallSegments + 1).fill('greenhouse_wall'), wallSegments: TOWER_FRAME.wallSegments }));
    const corner = TOWER_FRAME.leftOffset + TOWER_FRAME.wallSegments * SEG;
    const tiles = ceilings(r);
    assert.deepEqual(tiles.map(([, x]) => x), tiles.map((_, i) => TOWER_FRAME.leftOffset + (i - 1) * SEG));
    assert.deepEqual(tiles.at(-1), ['side', corner, false]);
    assert.ok(tiles.slice(0, -1).every(([p]) => p === 'glass'));
    // The side wall stands from the corner (less its seam) to the room's end.
    const end = endWall(r);
    assert.ok(end && end.x <= corner && end.x + end.w >= corner + SEG - 2, JSON.stringify(end));
  });

  it('the top floor and a floor with one over it alike', () => {
    const walls = Array(TOWER_FRAME.wallSegments + 1).fill('greenhouse_wall');
    const st = room('tower', { walls, wallSegments: TOWER_FRAME.wallSegments });
    for (const opts of [{ cap: true }, { above: st }]) assert.deepEqual(ceilings(roomPieces(st, opts)).at(-1)[0], 'side', JSON.stringify(Object.keys(opts)));
  });

  it('a house: both ends, the left one turned round; the open end of a ground floor too', () => {
    for (const leftOpen of [false, true]) {
      const tiles = ceilings(roomPieces(room('house'), { leftOpen }));
      assert.deepEqual(tiles[0], ['side', 0, true]);
      assert.deepEqual(tiles.at(-1), ['side', 6 * SEG, false]);
      assert.ok(tiles.slice(1, -1).every(([p, x], i) => p === 'glass' && x === (i + 1) * SEG));
    }
  });

  it('any other ceiling, and a Tower with another ceiling, are tiled as Glitch tiled them', () => {
    const tiles = ceilings(roomPieces(room('tower', { ceiling: 'whitewood_ceiling', walls: Array(7).fill('greenhouse_wall'), wallSegments: 6 })));
    assert.deepEqual(tiles.map(([, x]) => x), tiles.map((_, i) => i * SEG));
    assert.ok(tiles.every(([p]) => p !== 'side'));
  });

  it('the side piece is the greenhouse tile with its beam band open, nothing else changed', () => {
    const src = readFileSync(join(import.meta.dirname, '../tools/greenhouse-ceiling-side/build.py'), 'utf8');
    assert.match(src, /BEAM_TOP = 45/);
    assert.match(readFileSync(join(PUB, 'js/home-wallpaper.js'), 'utf8'), /ours, inventions greenhouse-ceiling-sides/);
  });
});
