/**
 * #2151: nobody could find the way out of Winter Walk. The way home was one invisible spot on the floor
 * inside the blizzard, 62 px round, and every step or jump off the tall pillar flew over it and landed
 * past it; the oval was the same kind of spot, and every jump off the upper step missed it. As the
 * recording 2Xko9Hy-cLE shows, the blizzard takes you at any height as you leave the pillar (2:56-3:00)
 * and the oval takes you when any of you meets it (1:32-1:34).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { jumpArc, runArc, streetWorld } from '../public/js/builder/reach-graph.js?v=f932e235';
import { NORMAL_BUFF } from '../public/js/avatar-step.js?v=a8bbd053';
import { WINTER_HOME_FADE_PX, WINTER_WALK_BOUNDS, WINTER_WALK_LEDGES, WINTER_WALK_PILLARS, WINTER_WALK_TSID, WINTER_WAY_HOME_X, inWinterBlizzard, winterWalkFloorAt, winterWayOut } from '../public/js/winter-walk-streets.js?v=ee822dff';
import { WINTER_BLIZZARD_EARLY_NOTICE, createWinterWalkState, enterWinterHaven, returnToWinterWalk, winterBlizzardEarlyNotice, winterWalkObjective } from '../public/js/winter-walk.js?v=42d94f39';

const pub = join(import.meta.dirname, '..', 'public');
const game = readFileSync(join(pub, 'game.js'), 'utf8');
const walk = { ...JSON.parse(readFileSync(join(pub, 'assets/streets', `${WINTER_WALK_TSID}.json`), 'utf8')), layers: [] };
const sx = (x) => x - WINTER_WALK_BOUNDS.l;
const sy = (y) => y - WINTER_WALK_BOUNDS.t;
const JUMPS = [
  ['no upgrades (the walk gives everybody the classic jump)', { ...NORMAL_BUFF, jump: 1 }, false],
  ['the best plain jump', { ...NORMAL_BUFF, jump: 1.05 }, false],
];
const TRIPLE = ['a triple jump', { ...NORMAL_BUFF, jump: 1.4 }, true];

/** Stepping off, jumping from a stand and jumping at a run, to the right: the path of the feet, up to where it lands. */
function waysOff(buff, tripleJump, from) {
  const world = streetWorld(walk, { buff, tripleJump });
  return {
    'stepping off': runArc(world, { ...from, vx: 0, vy: 0, onGround: true }, { dir: 1, record: true }),
    'a jump': jumpArc(world, from, { dir: 1, record: true }),
    'a running jump': jumpArc(world, from, { dir: 1, run: true, record: true }),
  };
}

describe('#2151 the way home', () => {
  const tall = WINTER_WALK_PILLARS[2];

  it('leaving the tall pillar for the blizzard any way at all is the way home, before you fall to the floor', () => {
    for (const [name, buff, triple] of [...JUMPS, TRIPLE]) {
      for (const x of [tall.x - 60, tall.x, tall.x + tall.half - 20]) {
        for (const [how, arc] of Object.entries(waysOff(buff, triple, { x: sx(x), y: sy(tall.top) }))) {
          const hit = arc.points.find((p) => winterWayOut('return', p.x, p.y));
          assert.ok(hit, `${name}, ${how} from ${x}`);
          assert.ok(hit.y < sy(winterWalkFloorAt(tall.x)) - 200, `${name}, ${how} from ${x}: up at the cap, not down on the floor (${hit.y})`);
        }
      }
    }
  });

  it('walking into the blizzard along the floor is too, up to the end of the street', () => {
    const y = sy(winterWalkFloorAt(2900));
    for (let x = sx(WINTER_WAY_HOME_X); x <= sx(WINTER_WALK_BOUNDS.r); x += 10) assert.ok(winterWayOut('return', x, y), `x ${x}`);
  });

  it('you can stand anywhere on the three pillars, and fade only near the tall one\'s edge', () => {
    for (const p of WINTER_WALK_PILLARS) for (const x of [p.x - p.half, p.x, p.x + p.half]) assert.ok(!winterWayOut('return', sx(x), sy(p.top)), `${p.id} ${x}`);
    assert.ok(WINTER_WAY_HOME_X - WINTER_HOME_FADE_PX > tall.x, 'solid in the middle of the cap, where the mote is');
  });
});

describe('#2151 the white oval', () => {
  const [, ledge, step] = WINTER_WALK_LEDGES;

  it('stepping or jumping off the upper step meets it, as Lily does', () => {
    for (const [name, buff, triple] of JUMPS) {
      for (const x of [step.x1 + 4, step.x2 - 4]) {
        for (const [how, arc] of Object.entries(waysOff(buff, triple, { x: sx(x), y: sy(step.y) }))) {
          assert.ok(arc.points.some((p) => winterWayOut('surface', p.x, p.y)), `${name}, ${how} from ${x}`);
        }
      }
    }
    // A triple jump goes high over it from here; stepping off is always enough.
    const off = waysOff(TRIPLE[1], true, { x: sx(step.x2 - 4), y: sy(step.y) })['stepping off'];
    assert.ok(off.points.some((p) => winterWayOut('surface', p.x, p.y)));
  });

  it('a jump off the ledge\'s end still reaches it, and the floor and the ledges are clear of it', () => {
    for (const [name, buff, triple] of JUMPS) {
      const arcs = waysOff(buff, triple, { x: sx(ledge.x2 - 2), y: sy(ledge.y) });
      for (const how of ['a jump', 'a running jump']) assert.ok(arcs[how].points.some((p) => winterWayOut('surface', p.x, p.y)), `${name}, ${how}`);
    }
    for (const l of WINTER_WALK_LEDGES) for (const x of [l.x1, l.x2]) assert.ok(!winterWayOut('surface', sx(x), sy(l.y)), l.id);
    for (let x = 0; x <= 6000; x += 20) assert.ok(!winterWayOut('surface', x, sy(winterWalkFloorAt(x + WINTER_WALK_BOUNDS.l))), `floor ${x}`);
  });

  it('is gone on the way home, and the blizzard is no way out before it', () => {
    assert.ok(!winterWayOut('return', 4665, 140));
    assert.ok(!winterWayOut('surface', 5900, 603));
    assert.ok(!winterWayOut('haven', 5900, 603));
  });
});

describe('#2151 the walk says where to go', () => {
  it('each leg names its own way out', () => {
    const state = createWinterWalkState();
    assert.match(winterWalkObjective(state), /jump into the white oval/);
    enterWinterHaven(state);
    assert.match(winterWalkObjective(state), /EXIT sign.*back to Winter Walk/);
    returnToWinterWalk(state);
    assert.match(winterWalkObjective(state), /jump off the tall pillar into the blizzard/);
  });

  it('the blizzard met on the way out says once that it is not the way yet', () => {
    const state = createWinterWalkState();
    assert.equal(winterBlizzardEarlyNotice(state), WINTER_BLIZZARD_EARLY_NOTICE);
    assert.equal(winterBlizzardEarlyNotice(state), '');
    const home = createWinterWalkState();
    enterWinterHaven(home);
    returnToWinterWalk(home);
    assert.equal(winterBlizzardEarlyNotice(home), '');
    assert.ok(inWinterBlizzard(5800) && !inWinterBlizzard(5700));
  });

  it('game.js asks winterWayOut on the walk, and keeps the spot for the ladder top only', () => {
    const body = game.slice(game.indexOf('function updateWinterWalk('), game.indexOf("qaParam('winterautoplay')"));
    assert.match(body, /winterWalkState\.stage === 'haven'\s*\? [^:]*< 62\s*: winterWayOut\(winterWalkState\.stage, player\.x, player\.y\)/);
  });
});
