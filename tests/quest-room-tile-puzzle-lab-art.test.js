/**
 * An Old Fashioned B&E (quest-rooms/tile-puzzle.js): the lab is redrawn closer to players' two Snaps
 * (research/wayback/raw/snaps/btc_room_3/*_o.png): thick glowing cyan maze bars, gold-trimmed shaft
 * frames lit with dashes, ledges as solid slabs, a dark rock band under the floor, a rocky ceiling and
 * circuit lines with rivets on the walls. Austin 2026-12-19, Explainer dec-19-rooms-vs-glitch call 6.
 * The redraw is drawing only: the walk lines, barriers, ceilings, buttons, quoins and the maze's logic
 * must stay exactly as they were (fingerprint taken before the redraw).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as m from '../public/js/quest-rooms/tile-puzzle.js?v=29916f2d';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'public/js/quest-rooms/tile-puzzle.js'), 'utf8');

function geometry() {
  let rots = m.startRotations();
  const states = [rots];
  for (const id of m.SOLUTION) {
    rots = { ...rots, [id]: (rots[id] + 1) % 4 };
    states.push(rots);
  }
  return {
    facts: m.TILE_PUZZLE_FACTS,
    consts: [m.TRAP, m.END_BOX, m.DOOR, m.EXIT_SIGN, m.SPAWN, m.HOLE, m.STEPS, m.TILES, m.SOLUTION],
    per: states.map((r) => [m.allPlatforms(r, false), m.allPlatforms(r, true), m.syncBarriers(m.makeBarriers(), r), m.ceilings(r), m.mazeEdges(r), m.mazeSolved(r)]),
    buttons: m.TILES.map((t) => [m.buttonSpot(t), m.ladderX(t.c)]),
    quoins: m.mazeQuoins(),
    fewest: m.fewestPresses(),
  };
}

describe('B&E lab art (Snap redraw)', () => {
  it('leaves every walk line, barrier, ceiling, button, quoin and the maze exactly as before', () => {
    const hash = createHash('sha256').update(JSON.stringify(geometry())).digest('hex');
    assert.equal(hash, '7d845f15f4d30ddb41293ab89f11d0f1306e88780f94e862dce395a774084ef6');
  });

  it('keeps the ladders, buttons and door hit box where they were', () => {
    assert.match(src, /walls: Array\.from\(\{ length: COLS \}, \(_, c\) => \(\{ id: `tp_ladder\$\{c\}`, x: ladderX\(c\), yTop: LINE, yBot: FLOOR \}\)\)/);
    assert.match(src, /c\.x = spot\.x - 10;\n\s+c\.y = spot\.y - 52;/);
    assert.match(src, /doorHit\.rect\(-64, -176, 128, 176\)/);
    assert.match(src, /kit\.deco\(PIXI, EXIT_SIGN\.deco, EXIT_SIGN\.dx, EXIT_SIGN\.dy/);
  });

  it('draws the Snap pieces, not the old thin lines and water bands', () => {
    for (const fn of ['function cyanBar(', 'function frameStrip(', 'function slab(', 'function circuits(', 'function drawFrames(', 'function hazardBand(']) {
      assert.ok(src.includes(fn), fn);
    }
    // The old swirl bands and thin glow lines are gone.
    assert.doesNotMatch(src, /Smoky swirls behind the glass/);
    assert.doesNotMatch(src, /function glowLine\(/);
    assert.doesNotMatch(src, /function lightLedge\(/);
    // Bars are thick: the solid core is at least 12 px.
    const w = Number(src.match(/function cyanBar\(g, x1, y1, x2, y2, w = (\d+)\)/)?.[1]);
    assert.ok(w >= 12, `bar width ${w}`);
    // Static frames are added to the world over the tiles, before the trapdoor.
    const build = src.slice(src.indexOf('  build(ctx) {'));
    const iTiles = build.indexOf('drawTile(g, t, tileOpen(ctx.data.rots, t.id));');
    const iFrames = build.indexOf('drawFrames(frames);');
    const iTrap = build.indexOf('drawTrap(trap, false);');
    assert.ok(iTiles > 0 && iFrames > iTiles && iTrap > iFrames);
    // Every slab call in the steps sits on the step's own walk line.
    assert.match(src, /for \(const s of STEPS\) slab\(g, r\.cx \+ s\.dx1, r\.cx \+ s\.dx2, r\.yBot - s\.rise\);/);
    assert.match(src, /slab\(g, END_X1 \+ 100, END_X1 \+ 220, FLOOR - 95\);/);
    assert.match(src, /slab\(g, END_X1 \+ 300, END_X1 \+ 420, FLOOR - 170\);/);
  });

  it('cites the Snaps and the call', () => {
    assert.ok(src.includes('PHF624MH10D2RFE_135683-13b9ab5f5b_o.png'));
    assert.ok(src.includes('PUVDK6773BJ2RF3_146335-6ccdeaf091_o.png'));
    assert.ok(src.includes('Explainer dec-19-rooms-vs-glitch call 6'));
  });
});
