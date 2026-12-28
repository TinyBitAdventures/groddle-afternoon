/**
 * Call 182 (#1609 follow-up, Austin 2026-12-20, option A "stop the floor at the opening"): at the outer ends of
 * each Bog apartment pod the walk floor ran on to the pod's inner wall, past the frame's opening, so walking to
 * the end of a room hid the avatar's legs (and more) behind the frame. bogStyleSpec now serves each level pod
 * floor's open ends stopped where an avatar there is still wholly inside the opening (bogFloorsInView), with
 * the wall at that end moved in too. #1894: past that end the walk goes on up the frame's own curve (bogPodRim,
 * tests/bog-rim-walk-1894.test.js); the furniture's bounds stay at the level floor's end. A ladder past that point keeps the floor running to the ladder's middle.
 * Furniture already placed past a new end is nudged back inside on load (bogAllPodBounds narrows with the
 * floor; home-decor.js fitBogApartmentFurniture runs on every load), and nothing is lost or copied.
 *
 * Run: node --test tests/bog-floor-opening-182.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  BOG_APARTMENT,
  BOG_APARTMENT_STYLES,
  BOG_AVATAR_BOXES,
  bogAllPodBounds,
  bogApartmentFloorLines,
  bogApartmentWalls,
  bogFloorsInView,
  bogPodFrameRow,
  bogPodViewSpan,
  bogStyleSpec,
} from '../public/js/bog-apartment.js?v=7f3a8f71';
import { furnitureSize, normalizeHomeDecorState, placeFurniture } from '../public/js/home-decor.js?v=3408091c';

const joinedAt = (floors, f, x, y) => floors.some((g) => g !== f && [[g.x1, g.y1], [g.x2, g.y2]].some(([gx, gy]) => Math.abs(gx - x) <= 1 && Math.abs(gy - y) <= 1));
const podAt = (spec, x, y) => spec.pods.find((p) => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h);
const ladderAt = (spec, f, x) => spec.ladders.some((l) => l.x === x && f.y1 >= l.yTop - 4 && f.y1 <= l.yBot);

const isRim = (f) => /-rim-(?:left|right)-\d+$/.test(f.id);

/** The level pod floors' open ends (no other floor joins them; #1894's rims aside) in `floors`: { f, x, side, pod }. */
function openEnds(spec, lines) {
  const floors = lines.filter((f) => !isRim(f));
  const out = [];
  for (const f of floors) {
    if (f.y1 !== f.y2) continue;
    for (const [x, side] of [[f.x1, 'left'], [f.x2, 'right']]) {
      const pod = joinedAt(floors, f, x, f.y1) ? null : podAt(spec, x, f.y1);
      if (pod) out.push({ f, x, side, pod });
    }
  }
  return out;
}

/** Avatar points (2 px grid, rows above the floor line) outside `pod`'s opening with the feet at (x, y). */
function hidden(pod, x, y) {
  const out = [];
  for (const b of BOG_AVATAR_BOXES) {
    for (let py = y - b.top; py <= y - Math.max(1, -b.bottom); py += 2) {
      const room = bogPodFrameRow(pod, py)?.opening;
      for (let px = x - b.left; px <= x + b.right; px += 2) {
        if (!room || px <= room[0] || px >= room[1]) out.push([px, py]);
      }
    }
  }
  return out;
}

describe('call 182: Bog apartment floors stop where each pod frame\'s opening ends', () => {
  it('as drawn, every layout\'s floors ran past an opening (the avatar at an end was partly hidden)', () => {
    // The layouts' own floors (bogFloorsInView takes them as given and returns them changed).
    for (const style of BOG_APARTMENT_STYLES) {
      const served = bogStyleSpec(style);
      assert.ok(served.walkEnds.length >= 2, `${style}: ${served.walkEnds.length} ends moved in`);
      for (const e of served.walkEnds) {
        const pod = served.pods.find((p) => p.id === e.podId);
        const f = served.floors.find((g) => g.id === e.floorId);
        assert.ok(hidden(pod, e.from, f.y1).length > 0, `${style} ${e.floorId} ${e.side}: the old end ${e.from} hid part of the avatar`);
      }
    }
  });

  for (const style of BOG_APARTMENT_STYLES) {
    it(`${style}: at every open floor end the avatar is wholly inside its pod's opening (or at a ladder)`, () => {
      const spec = bogStyleSpec(style);
      const floors = bogApartmentFloorLines(style);
      const ends = openEnds(spec, floors);
      assert.ok(ends.length >= 2, `${style}: ${ends.length} open ends`);
      for (const { f, x, side, pod } of ends) {
        if (ladderAt(spec, f, x)) {
          // A ladder past the opening: the floor runs to its middle and no further.
          const span = bogPodViewSpan(pod, f.y1);
          assert.ok(side === 'right' ? x > span.hi : x < span.lo, `${style} ${f.id}: stopped at the ladder only past the opening`);
          continue;
        }
        assert.deepEqual(hidden(pod, x, f.y1).slice(0, 3), [], `${style} ${f.id} ${side} end x ${x}: avatar shows past the frame`);
        // ...and it is the last such spot (bogPodViewSpan, to the px): the room is not cut shorter than it must be.
        const span = bogPodViewSpan(pod, f.y1);
        assert.equal(x, side === 'left' ? Math.ceil(span.lo) : Math.floor(span.hi), `${style} ${f.id} ${side}: stops at the opening, not short of it`);
      }
    });
  }

  it('the wall at each moved end moved in with it; seams, the cellar and every ladder, door and arrival stay reachable', () => {
    for (const style of BOG_APARTMENT_STYLES) {
      const spec = bogStyleSpec(style);
      const floors = bogApartmentFloorLines(style);
      const walls = bogApartmentWalls(style);
      for (const e of spec.walkEnds) {
        const f = floors.find((g) => g.id === e.floorId);
        const wall = walls.find((w) => Math.abs(w.x - e.top) <= 2 && f.y1 >= w.y && f.y1 <= w.y + w.h);
        assert.ok(wall, `${style} ${e.floorId} ${e.side}: a wall stops the avatar at ${e.top}`);
        assert.ok(e.side === 'left' ? wall.x <= e.top : wall.x >= e.top, `${style}: the wall stands past the walk's end`);
      }
      const cellar = floors.find((f) => f.id === 'bog-apt-cellar');
      assert.deepEqual([cellar.x1, cellar.x2], [BOG_APARTMENT.cellar.left, BOG_APARTMENT.cellar.right], `${style}: the root cellar is unchanged`);
      for (const f of floors.filter((g) => g.y1 !== g.y2 && !isRim(g))) {
        assert.ok(joinedAt(floors, f, f.x1, f.y1) && joinedAt(floors, f, f.x2, f.y2), `${style} ${f.id}: the steps between pods still join both floors`);
      }
      const on = (x, y) => floors.some((f) => f.y1 === f.y2 && Math.abs(f.y1 - y) <= 4 && x >= f.x1 && x <= f.x2);
      // Every pod floor a ladder ran through still reaches it (climb on, step off at the top).
      for (const l of spec.ladders) {
        for (const f of floors.filter((g) => g.id !== 'bog-apt-cellar' && g.y1 === g.y2 && g.y1 >= l.yTop - 4 && g.y1 <= l.yBot && podAt(spec, l.x, g.y1) && podAt(spec, l.x, g.y1) === podAt(spec, (g.x1 + g.x2) / 2, g.y1))) {
          assert.ok(l.x >= f.x1 && l.x <= f.x2, `${style} ${l.id}: x ${l.x} on ${f.id} [${f.x1}, ${f.x2}]`);
        }
      }
      if (!spec.door.ceilingExit) assert.ok(on(spec.door.x, spec.door.y < spec.floorY ? spec.floorY : spec.door.y), `${style}: the door at x ${spec.door.x} is on the floor`);
      assert.ok(on(spec.arriveX, spec.floorY), `${style}: arriving at x ${spec.arriveX} lands on the floor`);
      assert.ok(on(spec.wallSwitch.x, spec.wallSwitch.y + 60) || on(spec.wallSwitch.x, spec.floorY), `${style}: the light switch is in reach`);
    }
  });

  it('bogFloorsInView leaves a layout with no open ends alone, and the served spec is the same object each time', () => {
    const spec = bogStyleSpec('twin');
    assert.equal(bogStyleSpec('twin'), spec);
    const none = bogFloorsInView({ ...spec, floors: spec.floors.filter((f) => f.id === 'bog-apt-cellar') });
    assert.deepEqual(none.walkEnds, []);
  });

  for (const style of BOG_APARTMENT_STYLES) {
    it(`${style}: furniture saved past a new end is nudged back onto the floor on load, never lost or copied`, () => {
      const spec = bogStyleSpec(style);
      const pods = bogAllPodBounds(style);
      const { w } = furnitureSize('furniture_chair');
      const half = Math.ceil(w / 2);
      const state = normalizeHomeDecorState({ place: 'apartment', starterKit: true, bogLayout: style, storage: { furniture_chair: spec.walkEnds.length } });
      const pieces = [];
      for (const e of spec.walkEnds) {
        const pod = pods.find((p) => p.podId === e.podId);
        assert.equal(e.side === 'left' ? pod.standLeft : pod.standRight, Math.round(e.x - spec.x0), `${style} ${e.podId}: the pod's ${e.side} stand bound is the floor's end`);
        const row = placeFurniture(state, {}, 'furniture_chair', { x: Math.round((pod.left + pod.right) / 2), y: pod.floorY }).item;
        assert.ok(row, `${style} ${e.podId}: placed`);
        // Where a save made before this change could hold it: standing on the floor's old end.
        const old = Math.round(e.side === 'left' ? Math.max(e.from - spec.x0, pod.left + half) : Math.min(e.from - spec.x0, pod.right - half));
        row.x = old;
        row.y = pod.floorY;
        pieces.push({ id: row.id, e, pod, old });
      }
      const saved = JSON.parse(JSON.stringify(state));
      const counts = (s) => [s.placed.length, JSON.stringify(s.storage)];
      const loaded = normalizeHomeDecorState(saved);
      assert.deepEqual(counts(loaded), counts(saved), `${style}: nothing lost or copied (placed and storage the same)`);
      assert.deepEqual(loaded.placed.map((r) => r.id).sort(), saved.placed.map((r) => r.id).sort());
      for (const { id, e, pod, old } of pieces) {
        const row = loaded.placed.find((r) => r.id === id);
        assert.notEqual(row.x, old, `${style} ${e.podId} ${e.side}: moved`);
        assert.ok(row.x - half >= pod.left - 1 && row.x + half <= pod.right + 1, `${style} ${e.podId}: x ${row.x} ± ${half} inside [${pod.left}, ${pod.right}]`);
        assert.ok(e.side === 'left' ? row.x >= pod.standLeft : row.x <= pod.standRight, `${style} ${e.podId}: stands on the floor (x ${row.x}, ${e.side} end ${e.side === 'left' ? pod.standLeft : pod.standRight})`);
      }
      // Loading again moves nothing.
      const again = normalizeHomeDecorState(JSON.parse(JSON.stringify(loaded)));
      assert.deepEqual(again.placed.map((r) => [r.id, r.x, r.y]), loaded.placed.map((r) => [r.id, r.x, r.y]));
    });
  }
});
