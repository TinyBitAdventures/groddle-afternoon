/**
 * Rebuilt rooms end at their drawn walls (lane snowedge, Austin 2026-12-13 on live v0.106.1: "Can you
 * fix this street edge?"). Snowed In's walk line ran from bound to bound under the hall's slanted
 * side walls (apartment_hall_wall_side) with no wall, so the avatar walked out past the right wall's
 * foot, and its generated street extension (tools/street-ext/build.mjs) carried the room's snow
 * drifts, clothesline and pale sky on past the wall beside the Social rail. Growing Stuff is the same
 * hall.
 *
 * For every room rebuilt from players' pictures (js/rebuilt-rooms.js REBUILT_ROOMS):
 * - walking out from the middle along each walk line stops on the floor the art draws: in the halls
 *   at a wall standing at or inside the side wall's foot (read from the wall decos in the street
 *   file), in Ethereal Endeavour in the oval at its door (the template's floor ended at the membrane;
 *   the floor run on to the bound took the avatar in behind it), elsewhere inside the bounds;
 * - every walkable platform lies on drawn floor (the halls' plank pieces) and inside the bounds;
 * - the art reaches the bounds: the halls' middleground decos cover the room from its left bound to
 *   its right at the walk line and at the top, so the camera, which stops at the bounds, shows no sky
 *   inside them;
 * - past a hall's side walls nothing of the room is drawn again: no generated street extension
 *   (vetoed, so a later gate run cannot bring one back) and an end shade solid from the end on
 *   (street-render END SHADE, endShadeFor).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { barriersScreen, blockBarrierCrossing, platformYAt, worldToScreen } from '../public/js/street-model.js?v=4ded635c';
import * as rooms from '../public/js/rebuilt-rooms.js?v=b4dafbff';
import * as render from '../public/js/street-render.js?v=1963a241';

const { ETHEREAL_EXIT_DOOR, ETHEREAL_TSID, GROWING_STUFF_TSID, REBUILT_ROOMS, SNOWED_IN_TSID } = rooms;
const { END_SHADE, endShadeAlpha } = render;
// Read through the namespaces, so on a checkout without them each check fails on its own.
/** The membrane's inner edge at the oval's foot (the template's floor ended at x -1116, mirrored). */
const ETHEREAL_MEMBRANE_X = rooms.ETHEREAL_MEMBRANE_X ?? rooms.etherealX(-1116);
const HALL_SIDE_WALL_W = 200;
const endShadeFor = (s) => render.endShadeFor?.(s) ?? null;

const spike = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(spike, 'public');
const street = (tsid) => JSON.parse(readFileSync(join(pub, 'assets/streets', `${tsid}.json`), 'utf8'));
const extIndex = JSON.parse(readFileSync(join(pub, 'assets/street-ext/index.json'), 'utf8')).streets;
const vetoed = JSON.parse(readFileSync(join(spike, 'tools/street-ext/vetoed.json'), 'utf8')).streets;

/** The hall rooms (Snowed In's plan): their side walls are apartment_hall_wall_side. */
const HALLS = new Set([SNOWED_IN_TSID, GROWING_STUFF_TSID]);
const SIDE = 'apartment_hall_wall_side';
const PLANKS = 'apartment_hall_floor_piece_1';
/** apartment_hall_wall_side's file is 380 x 1178; its foot slants from 379 px in at row 870 to 0 at the bottom row. */
const FILE = { w: 380, h: 1178, footIn: 379, footRows: 308 };

/** World x where a side wall deco's foot meets walk line y (its inner edge there). */
function wallFootX(d, y) {
  const rows = ((d.y - y) * FILE.h) / d.h;
  const inward = ((FILE.footIn * Math.min(rows, FILE.footRows)) / FILE.footRows) * (d.w / FILE.w);
  // Drawn as is, the wall is the left one (outer edge left); flipped, the right one.
  return d.flip ? d.x + d.w / 2 - inward : d.x - d.w / 2 + inward;
}

const walkable = (s) => s.platforms.filter((p) => p.pc_perm !== 1);
const middleground = (s) => s.layers.find((l) => l.id === 'middleground');
/** Middleground decos (world x/y, bottom-centre) whose box spans world y. */
const decosAtY = (s, y) => (middleground(s)?.decos || []).filter((d) => d.y - d.h <= y && d.y >= y);
/** The parts of [l, r] that none of `boxes` covers. */
function uncovered(boxes, l, r) {
  const spans = boxes.map((d) => [d.x - d.w / 2, d.x + d.w / 2]).sort((a, b) => a[0] - b[0]);
  const gaps = [];
  let at = l;
  for (const [a, b] of spans) {
    if (a > at + 1) gaps.push([at, Math.min(a, r)]);
    at = Math.max(at, b);
    if (at >= r) break;
  }
  if (at < r - 1) gaps.push([at, r]);
  return gaps.filter(([a, b]) => b > l && a < r && b - a > 1);
}
/** The avatar's middle keeps this far inside a street's ends (the walk's clamp: at Snowed In's right end it stood at W - 24). */
const EDGE = 24;
/** World x where an avatar walking from world x `from` toward `to` along walk line y stops (walls, then the street's ends). */
function walkStop(s, from, to, y) {
  const a = worldToScreen(s, from, y);
  const b = worldToScreen(s, to, y);
  const W = s.bounds.r - s.bounds.l;
  const stop = Math.min(W - EDGE, Math.max(EDGE, blockBarrierCrossing(barriersScreen(s), a.x, b.x, a.y)));
  return stop + s.bounds.l;
}

describe('rebuilt rooms end at their drawn walls (snowedge)', () => {
  for (const room of REBUILT_ROOMS) {
    const s = street(room.tsid);
    const B = s.bounds;
    const hall = HALLS.has(room.tsid);
    const walls = (middleground(s)?.decos || []).filter((d) => d.sprite === SIDE);
    const leftWall = walls.find((d) => !d.flip);
    const rightWall = walls.find((d) => d.flip);

    it(`${room.label}: walking out along each walk line stops on the floor the art draws`, () => {
      if (hall) assert.ok(leftWall && rightWall, 'both side walls drawn');
      for (const p of walkable(s)) {
        const lo = Math.max(B.l, Math.min(p.x1, p.x2));
        const hi = Math.min(B.r, Math.max(p.x1, p.x2));
        const mid = (lo + hi) / 2;
        const y = platformYAt(p, mid, 0);
        const right = walkStop(s, mid, B.r + 400, y);
        const left = walkStop(s, mid, B.l - 400, y);
        assert.ok(right <= B.r && left >= B.l, `${p.id}: stops inside the bounds (${left}..${right})`);
        if (room.tsid === ETHEREAL_TSID && lo <= ETHEREAL_MEMBRANE_X) {
          // The oval: the walk stops in it, at its door, not on in behind the membrane.
          const door = s.doors.find((d) => d.id === ETHEREAL_EXIT_DOOR);
          const doorX = door.x + B.l;
          assert.ok(left >= ETHEREAL_MEMBRANE_X, `${p.id}: walking left stops at ${left}, at the membrane ${ETHEREAL_MEMBRANE_X}`);
          assert.ok(Math.abs(left - doorX) <= door.w / 2, `${p.id}: ...in front of the oval's door at ${doorX}`);
        }
        if (!hall) continue;
        const footR = wallFootX(rightWall, y);
        const footL = wallFootX(leftWall, y);
        assert.ok(right <= footR, `${p.id}: walking right stops at ${right}, at or inside the right wall's foot ${Math.round(footR)}`);
        assert.ok(left >= footL, `${p.id}: walking left stops at ${left}, at or inside the left wall's foot ${Math.round(footL)}`);
        // ...and not far short of it (the whole floor between the walls is walkable).
        assert.ok(footR - right <= 40 && left - footL <= 40, `${p.id}: the walk reaches the walls (${left}..${right} of ${Math.round(footL)}..${Math.round(footR)})`);
      }
    });

    it(`${room.label}: every walkable platform lies on drawn floor inside the bounds`, () => {
      for (const p of walkable(s)) {
        for (const x of [p.x1, p.x2]) assert.ok(x >= B.l && x <= B.r, `${p.id} end ${x} inside the bounds ${B.l}..${B.r}`);
        if (!hall) continue;
        const planks = (middleground(s)?.decos || []).filter((d) => d.sprite === PLANKS);
        assert.deepEqual(uncovered(planks, Math.min(p.x1, p.x2), Math.max(p.x1, p.x2)), [], `${p.id} on the plank floor`);
      }
    });

    if (!hall) continue;

    it(`${room.label}: the art reaches the bounds (no sky inside them)`, () => {
      const floor = Math.max(...walkable(s).map((p) => Math.max(p.y1, p.y2)));
      for (const y of [floor - 40, B.t + 40]) {
        assert.deepEqual(uncovered(decosAtY(s, y), B.l, B.r), [], `middleground covers ${B.l}..${B.r} at y ${y}`);
      }
    });

    it(`${room.label}: nothing of the room is drawn again past its side walls`, () => {
      assert.equal(extIndex[room.tsid], undefined, 'not in assets/street-ext/index.json');
      assert.ok(vetoed[room.tsid], 'on tools/street-ext/vetoed.json, so a later gate run cannot bring it back');
      const shade = endShadeFor(s);
      assert.ok(shade, 'the end shade, not the edge mirror, past its ends');
      assert.equal(endShadeAlpha(0, shade), 1, 'solid black from the end on: no sky or ground skirt through a ramp past the wall');
      assert.ok(shade.inside <= HALL_SIDE_WALL_W, 'the darkening stays on the side wall\'s own px');
    });
  }
});

it('endShadeFor: true is the tower floors\' shade, an object a room\'s own, nothing none', () => {
  assert.equal(endShadeFor({ endShade: true }), END_SHADE);
  assert.equal(endShadeFor({}), null);
  assert.deepEqual({ ...endShadeFor({ endShade: { inside: 160, ramp: 0 } }) }, { inside: 160, ramp: 0, far: END_SHADE.far });
  assert.deepEqual({ ...endShadeFor({ endShade: { inside: -5 } }) }, { ...END_SHADE }, 'a bad number keeps the default');
});
