/**
 * #1169: in the treehouse yard (world x -1860 .. 390, left of 0) a verb on a far tree or the Back Gate
 * said "Could not get close enough :(" at once. game.js requestVerb -> walkOverStop -> dryRunWalk built
 * the walk with createUserPath, which clamped the goal to [0, worldW], so every goal left of 0 became
 * x 0: the dry run walked right, away from the thing, and the reach check failed.
 * R34: the left bound is the scene's left edge (game.js sceneWorldLeft) everywhere walks are planned.
 * Replays the planner with the real pure modules (walk-over.js, user-path.js, avatar-step.js, treehouse.js).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { TREEHOUSE, setTreehouseGround, treehouseFloorLines, treehouseYardWalls, treehouseBackGate } from '../public/js/treehouse.js?v=524d63b9';
import { walkOverGoals, DEFAULT_VERB_RANGE } from '../public/js/walk-over.js?v=2e13eecb';
import { createUserPath, stepUserPath } from '../public/js/user-path.js?v=219fb4e1';
import { NORMAL_BUFF, avatarGround, steerBody, stepAvatar } from '../public/js/avatar-step.js?v=8e037b52';
import { barriersScreen } from '../public/js/street-model.js?v=b305b14d';

const DECK = 620;
const Y = TREEHOUSE.yard;
setTreehouseGround(false);
const scene = { platforms: treehouseFloorLines(DECK), barriers: treehouseYardWalls(DECK), bounds: { l: 0, t: 0, r: TREEHOUSE.width, b: Y.bottom }, worldL: Y.left };
const street = { bounds: scene.bounds, barriers: scene.barriers };
const bars = barriersScreen(street);
const WORLD_W = TREEHOUSE.width;

/** game.js dryRunWalk with the yard's floors (worldL: sceneWorldLeft(), the yard's left edge). */
function dryRunWalk(from, goalX) {
  const body = { x: from.x, y: from.y, vx: 0, vy: 0, onGround: true };
  const path = createUserPath({ kind: 'point', x: goalX }, { fromX: body.x, tsid: 'T', worldW: WORLD_W, worldL: Y.left });
  const opts = () => ({ dt: 1, buff: NORMAL_BUFF, platforms: scene.platforms, barriers: bars, worldW: WORLD_W, worldL: Y.left, worldT: 0, worldH: Y.bottom, ground: (x, y) => avatarGround(scene.platforms, x, y, body.vy, { street, fallback: 0 }) });
  let end = null;
  for (let f = 0; f < 3600 && !end; f += 1) {
    const step = stepUserPath(path, { x: body.x, tsid: 'T' });
    if (step.end) { end = step.end; break; }
    steerBody(body, step.dir, NORMAL_BUFF);
    stepAvatar(body, opts());
  }
  for (let f = 0; f < 90 && (Math.abs(body.vx) > 0.05 || !body.onGround); f += 1) { steerBody(body, 0, NORMAL_BUFF); stepAvatar(body, opts()); }
  return { pathX: path.x, x: Math.round(body.x), y: Math.round(body.y), end };
}

/** A box's edge distance from the feet (game.js interactDistance), the box centred on cx, w wide, h tall from its foot. */
const dist = (feet, cx, w, h, footY) => Math.hypot(Math.max(0, Math.abs(feet.x - cx) - w / 2), Math.max(0, footY - h - feet.y, feet.y - footY));

describe('#1169 walk-over in the treehouse yard (left of x 0)', () => {
  const from = { x: -700, y: Y.floorY };
  for (const t of [
    { name: 'the Back Gate', cx: treehouseBackGate().x, w: 140, h: 210 },
    { name: 'a tree 600 px left', cx: from.x - 600, w: 200, h: 260 },
  ]) {
    it(`a verb on ${t.name} walks over and ends in reach`, () => {
      const goals = walkOverGoals({ targetX: t.cx, targetW: t.w, fromX: from.x, range: DEFAULT_VERB_RANGE });
      const runs = goals.map((g) => ({ g: Math.round(g), ...dryRunWalk(from, g) }));
      const best = runs.find((r) => dist(r, t.cx, t.w, t.h, Y.floorY) <= DEFAULT_VERB_RANGE);
      assert.ok(best, `no stop in reach: ${runs.map((r) => `goal ${r.g} -> path.x ${r.pathX}, stopped ${r.x},${r.y} (${r.end}), ${Math.round(dist(r, t.cx, t.w, t.h, Y.floorY))} px off`).join('; ')}`);
    });
  }

  it('a walk goal stays on the scene: left of 0 where the scene reaches there, never past its left edge', () => {
    assert.equal(createUserPath({ kind: 'point', x: -1700 }, { fromX: -700, worldW: WORLD_W, worldL: Y.left }).x, -1700);
    assert.equal(createUserPath({ kind: 'point', x: -5000 }, { fromX: -700, worldW: WORLD_W, worldL: Y.left }).x, Y.left);
    assert.equal(createUserPath({ kind: 'point', x: -50 }, { fromX: 100, worldW: 3000 }).x, 0, 'a street with no left reach still ends at 0');
  });

  it('game.js plans every walk with the scene\'s left edge (map walks, walk-overs, the game\'s walks)', () => {
    const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
    const calls = game.match(/createUserPath\([^\n]*\)/g) || [];
    assert.ok(calls.length >= 2, 'createUserPath calls found');
    for (const c of calls) assert.match(c, /worldL: sceneWorldLeft\(\)/, c);
    assert.match(game, /avatarWalk = \{\s*x: Math\.max\(sceneWorldLeft\(\), Math\.min\(WORLD_W/);
    // The dry run steps with avatarStepOptions: its feet must not stop at 0 either (they stalled there: far:wall).
    assert.match(game, /function avatarStepOptions\(dt = 1\) \{[\s\S]{0,400}worldL: sceneWorldLeft\(\),/);
  });
});
