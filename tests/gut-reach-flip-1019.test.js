/**
 * #1019: the reach model on the gut tubes turns gravity over as a player does. Since the tube
 * sides stop the avatar (gut-sloped-sides-1019.test.js), a walker who never flips reaches only the
 * bowls; on main it reached the rest only by walking through the walls. With `gravityFlip`
 * (reach-graph.js section 5: every jump key flips, reversed the head holds on the source ceilings
 * as puzzles-feature.js stepInverted does, gut-gravity.js pinToCeiling) the tubes' floors are reached again.
 * Run: node --test tests/gut-reach-flip-1019.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { flipArc, reachStreet, streetWorld } from '../public/js/builder/reach-graph.js?v=3348a254';
import { NORMAL_BUFF } from '../public/js/avatar-step.js?v=c29cd884';
import { gutCeilingIds, pinToCeiling } from '../public/js/gut-gravity.js?v=6f5a3b6a';
import { gravityFlipStreets } from '../tools/builder/validator-context.mjs';
import { shippedArrivals } from '../tools/builder/calibrate.mjs';
import { shippedStreetFiles } from '../tools/builder/validator-context.mjs';

const root = join(import.meta.dirname, '..');
const ORGANISH = 'GA9UCEFP7LD3523';
const street = JSON.parse(readFileSync(join(root, 'public/assets/streets', `${ORGANISH}.json`), 'utf8'));
const { byStreet } = shippedArrivals(shippedStreetFiles());
const arrivals = byStreet.get(ORGANISH.slice(1)) || [];
const reachedLines = (r) => new Set(r.surfaces.filter((s) => s.reached && s.line && !String(s.line).startsWith('floor@')).map((s) => s.line));

describe('#1019 the reach model flips gravity on the gut tubes', () => {
  it('the flip streets are the five gut tubes (puzzle-triggers.json gravityToggle)', () => {
    assert.deepEqual([...gravityFlipStreets()].sort(), ['GA931BPTNLD3E35', 'GA9TCL1H7LD37DC', 'GA9TKSRJ7LD3SGK', 'GA9U27HN7LD3FVE', 'GA9UCEFP7LD3523']);
  });

  it('Organish Chute: never flipping, the tubes\' top passages are out of reach; flipping, they are reached', () => {
    assert.ok(arrivals.length > 0);
    const plain = reachedLines(reachStreet(street, arrivals));
    const flip = reachedLines(reachStreet(street, arrivals, { gravityFlip: true }));
    // The top passage's floor over the first tube (plat_..046) and the upper passage's (plat_..017).
    for (const id of ['plat_1352148177046', 'plat_1352148177017']) {
      assert.ok(!plain.has(id), `${id} reached without a flip`);
      assert.ok(flip.has(id), `${id} not reached with the flip`);
    }
    for (const id of plain) assert.ok(flip.has(id), `${id}: the flip loses reach`);
  });

  it('a flip from the bowl rises head first and holds the head on a ceiling, as the game does', () => {
    const world = streetWorld(street, { gravityFlip: true });
    world.onLand = () => 0;
    const r = flipArc(world, { x: 2330, y: 2468, vx: 0, vy: 0, onGround: false }, { inverted: true });
    assert.ok(r.rest && r.pinned, 'held on a ceiling');
    assert.ok(r.rest.y < 2468 - 200, `rose to ${Math.round(r.rest.y)}`);
    // The same frame rule as the game's: the hold puts the head on a ceiling line at that x.
    const p = { x: r.rest.x, y: r.rest.y + 3, vy: -1 };
    const state = { pinned: true, prevY: r.rest.y };
    pinToCeiling(state, p, world.flip.height, world.lines, gutCeilingIds(street));
    assert.ok(state.pinned && Math.abs(p.y - r.rest.y) < 0.01);
  });

  it('a street with no gravityToggle steps as before (no ceiling points, no flip)', () => {
    const world = streetWorld(street);
    assert.equal(world.flip, null);
    assert.equal(NORMAL_BUFF.gravity ?? 1, 1);
  });

  it('the game\'s stepInverted is gut-gravity.js pinToCeiling, the one the reach model steps', () => {
    const src = readFileSync(join(root, 'public/js/features/puzzles-feature.js'), 'utf8');
    const body = src.slice(src.indexOf('function stepInverted('), src.indexOf('\n}\n', src.indexOf('function stepInverted(')));
    assert.match(body, /pinToCeiling\(run, p, height, engine\.platforms, run\.ceilings\)/);
    assert.match(src, /ceilings: def\.ceilings \? gutCeilingIds\(street\) : null/);
  });
});
