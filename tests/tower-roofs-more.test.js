/**
 * More Tower tops to stand on (#1009 follow-up). A player in Global: only some Towers' tops could be stood on.
 * Austin 2026-12-19: "Yes, let's make more towers able to stand on." Every Top Floor with a level surface drawn on
 * it now stands a line there (home-tower.js TOWER_FLAT_TOPS): the plain Tower's railed walks over its mansard domes
 * (1, 2, 5, 6), the Quarry Tower's level wall stones by its rope fence (2), every Spaceship Tower funnel rim
 * (1-4) and the Adobe Tower's level mud top (2); pitched roofs, rounded caps and pointed tops still stand none.
 * Ours (inventions: tower-flat-top-line). Run: node --test tests/tower-roofs-more.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TOWER_FLAT_TOPS, TOWER_PART_CHOICES, composeTower, towerBounds, towerRoofLines } from '../public/js/home-tower.js?v=05a12416';
import { towerNeedsHatch, towerTopRise } from '../public/js/roof-hatch.js?v=ccee86c9';
import { JUMP_SPEED, NORMAL_BUFF, avatarGround, stepAvatar, steerBody } from '../public/js/avatar-step.js?v=3ace8bc7';

const G = 870;
const ground = () => ({ id: 'ground', x1: -8000, y1: G, x2: 8000, y2: G, pc_perm: -1 });
const mid = (l) => Math.round((l.x1 + l.x2) / 2);
/** movement.js TRIPLE_JUMP_UPGRADES: 1 + 0.8 x the upgrade (Baby 0.7, Medium 0.82, Big 'Un 1); High Jumper III a plain jump. */
const HIGH_JUMPER_III = 1.11;
const BABY_TRIPLE = 1.56;
const MEDIUM_TRIPLE = 1.656;
const BIG_UN_TRIPLE = 1.8;
const towerAt = (style, top, floors, facingRight = true) => ({ built: true, style, floors, facingRight, config: { floor_top: top } });
const linesOf = (style, top, floors, facingRight = true) => towerRoofLines(style, Math.max(0, floors - 2), { floor_top: top }, facingRight, 0, G);

/** Jump straight up at x from the floor at y; where the feet come to rest. */
function jumpOn(lines, x, y, multiplier, triple) {
  const body = { x, y, vx: 0, vy: JUMP_SPEED * multiplier, onGround: false, tripleJumping: triple };
  const groundAt = (bx, by, vy) => avatarGround(lines, bx, by, vy, { fallback: G });
  for (let i = 0; i < 240; i += 1) {
    steerBody(body, 0, NORMAL_BUFF);
    stepAvatar(body, { platforms: lines, worldW: 8000, worldL: -8000, ground: groundAt });
  }
  return body;
}
const lands = (lines, x, y, line, m, triple = true) => Math.abs(jumpOn(lines, x, y, m, triple).y - line.y1) <= 1.5;
/** Jumping up under `line` from the street lands on one of the top's lines (a higher one over it counts too). */
const landsOnTop = (ls, line, m, triple = true) => {
  const y = jumpOn([ground(), ...ls], mid(line), G, m, triple).y;
  return ls.some((l) => Math.abs(y - l.y1) <= 1.5);
};

describe('more Tower tops stand a line (Austin 2026-12-19)', () => {
  it('the newly standable tops, and the ones that still stand none', () => {
    const on = (style, top) => linesOf(style, top, 2).length > 0;
    for (const top of [1, 2, 5, 6]) assert.ok(on('base', top), `Tower ${top}: the railed walk`);
    for (const top of [3, 4, 7]) assert.ok(!on('base', top), `Tower ${top}: a pitched slate roof`);
    assert.ok(on('quarry', 2), 'Quarry 2: the wall stones right of the middle post');
    for (const top of [1, 2, 3, 4]) assert.ok(on('spaceship', top), `Spaceship ${top}: its funnel rims`);
    for (const top of [1, 2, 3, 4]) assert.ok(!on('mushroom', top), `Mushroom ${top}: a rounded cap`);
    for (const top of [1, 2, 3, 4, 6, 7, 8]) assert.ok(!on('tree', top), `Tree ${top}`);
    assert.ok(on('adobe', 2), 'Adobe 2: its level mud top');
    assert.equal(TOWER_PART_CHOICES.base.floor_top, 7);
  });

  it("the Tower's railed walk: the railing's width, at the walk's floor, a shade under the rail", () => {
    const [l] = linesOf('base', 1, 2);
    const top = towerBounds([composeTower('base', 0, { floor_top: 1 }, true).find((op) => op.part === 'floor_top')]);
    const share = (l.y1 - G - top.t) / top.h;
    assert.ok(share > 0.1 && share < 0.15, `feet ${share.toFixed(3)} of the top down: on the walk's boards, under the top rail`);
    assert.ok((l.x2 - l.x1) / top.w > 0.6, 'the railing runs most of the dome');
    for (const top2 of [2, 5, 6]) assert.deepEqual(linesOf('base', top2, 2), [l], `Tower ${top2} is drawn the same`);
  });

  it('a top with several surfaces stands one line each (Spaceship 1 and 4), the lower ones a hop up to the higher', () => {
    assert.equal(linesOf('spaceship', 1, 2).length, 3);
    assert.equal(linesOf('spaceship', 4, 2).length, 4);
    for (const [top, from, to] of [[1, 1, 0], [1, 2, 0], [4, 2, 0], [4, 3, 1]]) {
      const ls = linesOf('spaceship', top, 4);
      const lo = ls[from];
      const hi = ls[to];
      assert.ok(lo.y1 > hi.y1, 'the front rim is the lower');
      const x = Math.round((Math.max(lo.x1, hi.x1) + Math.min(lo.x2, hi.x2)) / 2);
      assert.ok(x > lo.x1 && x < lo.x2 && x > hi.x1 && x < hi.x2, 'one over the other');
      assert.ok(lands([ground(), ...ls], x, lo.y1, hi, 1, false), `Spaceship ${top}: a plain jump from rim ${from} to rim ${to}`);
    }
  });

  it('every standable top at two floors is a Baby Triple Jump from the street, not a plain one', () => {
    for (const [style, tops] of Object.entries(TOWER_FLAT_TOPS)) {
      for (const top of Object.keys(tops).map(Number)) {
        const ls = linesOf(style, top, 2);
        for (const l of ls) {
          assert.ok(landsOnTop(ls, l, BABY_TRIPLE), `${style} ${top}`);
          assert.ok(!landsOnTop(ls, l, HIGH_JUMPER_III, false), `${style} ${top}: High Jumper III alone falls short`);
        }
        for (const facing of [true, false]) assert.equal(towerNeedsHatch(towerAt(style, top, 2, facing)), false);
      }
    }
  });

  it("the plain Tower's walk at four floors wants a Medium Triple Jump; at five it has the hatch; no height is out of reach", () => {
    const ls = linesOf('base', 1, 4);
    assert.ok(!landsOnTop(ls, ls[0], BABY_TRIPLE), 'Baby Triple Jump falls short');
    assert.ok(landsOnTop(ls, ls[0], MEDIUM_TRIPLE), 'Medium reaches it');
    assert.equal(towerNeedsHatch(towerAt('base', 1, 4)), false);
    assert.equal(towerNeedsHatch(towerAt('base', 1, 5)), true);
    for (const [style, tops] of Object.entries(TOWER_FLAT_TOPS)) {
      for (const top of Object.keys(tops).map(Number)) {
        for (let floors = 1; floors <= 9; floors += 1) {
          const t = towerAt(style, top, floors);
          if (towerNeedsHatch(t)) continue;
          const ls2 = linesOf(style, top, floors);
          assert.ok(ls2.some((l) => landsOnTop(ls2, l, BIG_UN_TRIPLE)), `${style} ${top} at ${floors} floors (rise ${towerTopRise(t)}): no hatch, so a jump must reach`);
        }
      }
    }
  });
});
