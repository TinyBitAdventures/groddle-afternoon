/**
 * Tower floors end at their walls (lane aptedge, Austin 2026-12-13 on live v0.107.0,
 * Gregarious Towers floor 3 with the Social drawer open: "Can you fix these edges"). The camera stops
 * with a street's end left of the drawer (game.js syncCameraSafeArea, up to 0.42 of the view), so
 * beside it the view reaches past the hall's right end wall: the floor's planks ran on into the #914
 * fade to black there, and the walk ran on to the bounds under the slanted end walls. The boarded
 * floors (the same hall kit) showed sky over a mirrored floor there, or a street extension.
 *
 * Glitch drew nothing past a street's ends (glitch-client LocationRenderer.as recomputeParallax
 * 1134-1150 keeps the view within loc.l .. loc.r - vp_w; TSMainView.as 1231 sets the location
 * viewport beside the right column), so for every one of the fifteen floors:
 * - the walk stops at each end wall's foot (tower-floors.js towerEndWalls, the hall kit's walls as in
 *   js/rebuilt-rooms.js hallEndWalls; Hauki Seeks Manor floor 3's closed-off left end at its own wall);
 * - past each end wall the floor draws its own section stone (endFillDecos) over everything the
 *   camera can show there at any window and zoom (0.42 of stageFor's widest view), from above the
 *   ceiling to below the floor, in front of the planks and ceiling that run past the wall, and nothing
 *   of the hall is drawn in front of it;
 * - the street asks for its own ends (`ownEnds`): no fade to black, no mirror, no street extension.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as tf from '../public/js/tower-floors.js?v=f3c6975a';
import { apartmentQuarterField } from '../public/js/quarter.js?v=9277bcdc';
import { stageFor } from '../public/js/location-view.js?v=68229b53';
import { barriersScreen, blockBarrierCrossing, worldToScreen } from '../public/js/street-model.js?v=df7f514c';
import { hallEndWalls } from '../public/js/rebuilt-rooms.js?v=b4dafbff';

const root = join(import.meta.dirname, '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${tsid}.json`), 'utf8'));
const extIndex = JSON.parse(readFileSync(join(root, 'public/assets/street-ext/index.json'), 'utf8')).streets;
const vetoed = JSON.parse(readFileSync(join(root, 'tools/street-ext/vetoed.json'), 'utf8')).streets;

/** game.js: the most of the view the drawer's reserve takes, and the rail clearance on top. */
const RESERVE_SHARE = 0.42;
const RAIL_CLEARANCE = 6;
/** The widest view any window gets on a floor (computer stages, Wide to Original, up to a 7680 px wall). */
const WINDOWS = [[390, 844], [1352, 802], [2000, 1323], [2560, 1440], [3440, 1440], [7680, 1440]];
const widestView = Math.max(...WINDOWS.flatMap(([width, height]) => [0, 0.5, 1].map((zoom) => stageFor({ width, height, zoom, sceneWidth: 3110, sceneHeight: 642 }).viewW)));
const REACH = Math.ceil(widestView * RESERVE_SHARE + RAIL_CLEARANCE);

const SIDE = 'apartment_hall_wall_side';
const FILE = { w: 380, h: 1178, footIn: 379, footRows: 308 };
/** World x where a side wall deco's foot meets walk line y (its inner edge there). */
function wallFootX(d, y) {
  const rows = ((d.y - y) * FILE.h) / d.h;
  const inward = ((FILE.footIn * Math.min(rows, FILE.footRows)) / FILE.footRows) * (d.w / FILE.w);
  return d.flip ? d.x + d.w / 2 - inward : d.x - d.w / 2 + inward;
}
const middleground = (s) => s.layers.find((l) => l.id === 'middleground').decos;
const box = (d) => ({ l: d.x - d.w / 2, r: d.x + d.w / 2, t: d.y - d.h, b: d.y });
/** The parts of [a, b] that none of `spans` covers. */
function uncovered(spans, a, b) {
  const sorted = [...spans].sort((p, q) => p[0] - q[0]);
  const gaps = [];
  let at = a;
  for (const [l, r] of sorted) {
    if (l > at + 0.5) gaps.push([at, Math.min(l, b)]);
    at = Math.max(at, r);
    if (at >= b) break;
  }
  if (at < b - 0.5) gaps.push([at, b]);
  return gaps.filter(([l, r]) => r > a && l < b);
}

const FLOORS = tf.TOWER_FLOORS;

it('all sixteen floors, the eleven with apartments among them', () => {
  assert.equal(FLOORS.length, 16);
  assert.equal(FLOORS.filter((f) => apartmentQuarterField(f.tsid)).length, 11);
  assert.ok(FLOORS.some((f) => f.tsid === 'GDOBROOMU2V2GCK'), 'Gregarious Towers, floor 3 (the report\'s)');
});

describe('tower floors end at their walls (aptedge)', () => {
  for (const floor of FLOORS) {
    const closed = tf.towerFloorLayout(floor).closed;
    const s = street(floor.tsid);
    const B = s.bounds;
    const y = floor.arrive.y;
    const walls = middleground(s).filter((d) => d.sprite === SIDE);
    const left = walls.find((d) => !d.flip);
    const right = walls.find((d) => d.flip);

    it(`${floor.label}: the walk stops at each end wall's foot`, () => {
      assert.ok(left && right, 'both end walls drawn');
      const walk = (to) => {
        const a = worldToScreen(s, floor.arrive.x, y);
        const b = worldToScreen(s, to, y);
        return blockBarrierCrossing(barriersScreen(s), a.x, b.x, a.y) + B.l;
      };
      const r = walk(B.r + 400);
      const l = walk(B.l - 400);
      const footR = wallFootX(right, y);
      const footL = wallFootX(left, y);
      assert.ok(r <= footR && footR - r <= 40, `walking right stops at ${r}, at the right wall's foot ${Math.round(footR)}`);
      if (closed) assert.ok(l >= closed[1], `walking left stops at ${l}, at the closed-off end's wall ${closed[1]}`);
      else assert.ok(l >= footL && l - footL <= 40, `walking left stops at ${l}, at the left wall's foot ${Math.round(footL)}`);
      assert.deepEqual({ ...tf.towerEndWalls(y) }, { ...hallEndWalls(y) }, 'the same walls as the rebuilt halls\' (one hall kit)');
    });

    it(`${floor.label}: past each end wall its own section stone covers all the camera can show`, () => {
      const F = tf.TOWER_END_FILL;
      const fill = middleground(s).filter((d) => d.sprite === F.sprite && /^end_(left|right)_/.test(d.id || ''));
      const outerR = right.x + right.w / 2;
      const outerL = left.x - left.w / 2;
      for (const [side, from, to] of [['right', outerR - 1, B.r + REACH], ['left', B.l - REACH, outerL + 1]]) {
        const mine = fill.filter((d) => d.id.startsWith(`end_${side}_`));
        // Rows of stone from above the view's top to below the floor's front, side by side with no gap.
        const cols = uncovered(mine.map((d) => [box(d).l, box(d).r]), from, to);
        assert.deepEqual(cols, [], `${side}: stone across ${Math.round(from)}..${Math.round(to)} (reach ${REACH})`);
        const rows = uncovered(mine.map((d) => [box(d).t, box(d).b]), B.t - 200, B.b + 400);
        assert.deepEqual(rows, [], `${side}: stone from above the top to under the floor`);
        // The section band on end at the wall's outer edge, over the stone's edge, down to the floor band's foot.
        const E = tf.TOWER_END_BAND;
        const band = middleground(s).find((d) => d.id === `end_${side}_band`);
        assert.ok(band && band.sprite === E.sprite && band.r === (side === 'right' ? 90 : -90), `${side}: the band on end`);
        // Turned about its bottom middle: +90 lies over x .. x + h, -90 over x - h .. x; y - w/2 .. y + w/2.
        const bandL = side === 'right' ? band.x : band.x - band.h;
        const bandR = bandL + band.h;
        assert.ok(bandL < (side === 'right' ? outerR : outerL) && bandR > (side === 'right' ? outerR : outerL), `${side}: the band (${bandL}..${bandR}) over the wall's outer edge`);
        assert.ok(band.y - band.w / 2 <= B.t - 200 && band.y + band.w / 2 >= -14, `${side}: the band from above the top to the floor band's foot`);
        assert.ok(mine.every((d) => middleground(s).indexOf(d) < middleground(s).indexOf(band)) && band.z === F.z, `${side}: the band drawn over the stone`);
        // In front of every hall piece that runs on past the right wall. (The camera never shows past the
        // left end, game.js cameraTargetForPlayer keeping it at 0, so the panoramas' ivy may hang over the
        // left wall's outer px there.)
        const past = side === 'right' ? middleground(s).filter((d) => !/^end_/.test(d.id || '') && d.sprite !== SIDE && box(d).r > outerR) : [];
        for (const d of past) assert.ok((d.z ?? 0) < F.z, `${side}: ${d.sprite} (z ${d.z}) runs past the wall in front of the stone`);
        assert.ok(mine.every((d) => (side === 'right' ? box(d).l < outerR : box(d).r > outerL)), `${side}: the stone starts under the wall's outer edge`);
      }
      // The front layer draws nothing past the walls either.
      for (const l of s.layers.filter((x) => x.id !== 'middleground')) {
        for (const d of l.decos || []) assert.ok(d.x - d.w / 2 >= 0 && d.x + d.w / 2 <= B.r - B.l, `${l.id}: ${d.sprite} inside the hall`);
      }
    });

    it(`${floor.label}: its own ends, no fade to black, mirror or extension`, () => {
      assert.equal(s.ownEnds, true);
      assert.equal(s.endShade, undefined);
      assert.equal(extIndex[floor.tsid], undefined, 'not in assets/street-ext/index.json');
      assert.ok(vetoed[floor.tsid], 'on tools/street-ext/vetoed.json, so a later gate run cannot bring one back');
    });
  }
});

it('street-render: a street with ownEnds gets no end shade and no edge mirror', () => {
  const src = readFileSync(join(root, 'public/js/street-render.js'), 'utf8');
  const at = src.indexOf('if (street.ownEnds) {');
  assert.ok(at > 0, 'the ownEnds branch');
  const branch = src.slice(at, src.indexOf('root.decoDrawn = drawn;', at));
  assert.match(branch, /^if \(street\.ownEnds\) \{\n {4}root\.ownEnds = true;\n {2}\} else if \(street\.endShade && opts\.edgeMirror && opts\.renderer\) \{/);
});
