/**
 * #1019: the reach model on the gut tubes turns gravity over as a player does. Since the tube
 * sides stop the avatar (gut-sloped-sides-1019.test.js), a walker who never flips reaches only the
 * bowls; on main it reached the rest only by walking through the walls. With `gravityFlip`
 * (reach-graph.js section 5: every jump key flips, the head holds on the source ceilings inside
 * avatar-step.js stepAvatar as the game's step does, gut-gravity.js pinToCeiling) the tubes' floors
 * are reached again.
 * Run: node --test tests/gut-reach-flip-1019.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { flipArc, reachStreet, streetWorld } from '../public/js/builder/reach-graph.js?v=6f94240b';
import { NORMAL_BUFF } from '../public/js/avatar-step.js?v=91deacc2';
import { gutCeilingIds, pinToCeiling } from '../public/js/gut-gravity.js?v=a4f3939b';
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
    // #1019 (second review): the tube wall under the report's spot at x 747 (..980) and the step
    // over plat_..005 (..003) were reached only by the slide through ..005 into the rock; no flip
    // from a floor lands on them now (gut-sweep-1019.test.js). Without the flip they are a plain
    // jump's, which a gut street has not (Space and Up turn gravity over there).
    const leakOnly = ['plat_1352148176980', 'plat_1352148177003'];
    for (const id of plain) if (!leakOnly.includes(id)) assert.ok(flip.has(id), `${id}: the flip loses reach`);
    for (const id of leakOnly) assert.ok(!flip.has(id), `${id} reached again: drop it from leakOnly`);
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

  it('the game and the reach model step the same hold: stepAvatar\'s `hold` (gut-gravity.js pinToCeiling), in every sub-step', () => {
    const src = readFileSync(join(root, 'public/js/features/puzzles-feature.js'), 'utf8');
    const body = src.slice(src.indexOf('function gutHold('), src.indexOf('\n}\n', src.indexOf('function gutHold(')));
    assert.match(body, /ceilings: reversed \? run\.ceilings : run\.uprightCeilings/);
    assert.match(src, /ceilings: def\.ceilings \? gutCeilingIds\(street\) : null/);
    assert.doesNotMatch(src, /pinToCeiling\(/, 'the feature no longer holds the head once a tick');
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.equal(game.match(/(?:hold:|stepOpts\.hold =) features\.query\('gutHold', engine\)/g)?.length, 2, 'physics() and avatarStepOptions');
    const step = readFileSync(join(root, 'public/js/avatar-step.js'), 'utf8');
    assert.match(step, /pinToCeiling\(state, body, hold\.height, platforms, hold\.ceilings, \{ reversed \}\)/);
    const reach = readFileSync(join(root, 'public/js/builder/reach-graph.js'), 'utf8');
    assert.match(reach, /hold: inverted \? holdUp : holdUpright/);
  });
});
