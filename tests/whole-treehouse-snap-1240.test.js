/**
 * #1240 (Austin 2026-12-12: "Snap the whole place: the button draws every room of the treehouse or apartment"):
 * in your treehouse or apartment Camera Mode's whole-place button was "Snap the whole house" and drew the
 * house's floors from saved decor (homeShotState read only ctx.room, 'interior' there too; homeShotSource
 * took any interior that was not a Tower for the house). Now it names the place and draws that place live:
 * the treehouse's room, landing, steps and yard; the apartment's room and balcony.
 * Rules: js/home-shot.js homeShotState; js/treehouse.js treehouseShotFrame; js/apartment.js apartmentShotFrame;
 * js/home-shot-render.js renderHomeShot (one live frame); features/homes-feature.js homeShotSource.
 * Run: node --test tests/whole-treehouse-snap-1240.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { HOME_SHOT_COPY, HOME_SHOT_FRAME_KINDS, homeShotState } from '../public/js/home-shot.js?v=d093837b';
import { prepareHomeShot, renderHomeShot } from '../public/js/home-shot-render.js?v=0cb77d8c';
import { TREEHOUSE, TREEHOUSE_GROUND_YARD, treehouseShotFrame } from '../public/js/treehouse.js?v=51237b2f';
import { APARTMENT, apartmentShotFrame } from '../public/js/apartment.js?v=7c202b70';

const here = dirname(fileURLToPath(import.meta.url));
const read = (f) => readFileSync(join(here, '..', f), 'utf8');
const own = { inHome: true, owned: true, room: 'interior' };

describe('#1240 the button names the place you stand in', () => {
  it('treehouse and apartment get their own words; the house and Tower keep theirs', () => {
    assert.deepEqual(homeShotState({ ctx: own, place: 'treehouse' }), { kind: 'treehouse', label: 'Snap the whole treehouse' });
    assert.deepEqual(homeShotState({ ctx: own, place: 'apartment' }), { kind: 'apartment', label: 'Snap the whole apartment' });
    assert.deepEqual(homeShotState({ ctx: own, place: 'house' }), { kind: 'house', label: HOME_SHOT_COPY.house });
    assert.deepEqual(homeShotState({ ctx: own, place: 'tower' }), { kind: 'tower', label: HOME_SHOT_COPY.tower });
    assert.deepEqual(homeShotState({ ctx: own, tower: true }), { kind: 'tower', label: HOME_SHOT_COPY.tower });
    assert.deepEqual(homeShotState({ ctx: { ...own, owned: false }, place: 'treehouse' }), { refused: HOME_SHOT_COPY.refusedVisit });
    for (const line of Object.values(HOME_SHOT_COPY)) assert.doesNotMatch(line, /—/);
  });

  it('camera mode asks with the source\'s own kind', () => {
    assert.match(read('public/js/features/snaps-feature.js'), /homeShotState\(\{ ctx: engine\.homeContext\?\.\(\) \|\| null, place: source\?\.kind \|\| null, visiting \}\)/);
  });
});

describe('#1240 the whole place, one frame', () => {
  it('the treehouse: the yard\'s far end to the room\'s right end, the roof\'s top to the yard\'s foot', () => {
    const f = treehouseShotFrame(false);
    assert.equal(f.x, TREEHOUSE.yard.left);
    assert.equal(f.x + f.w, TREEHOUSE.width);
    assert.ok(f.y <= TREEHOUSE.roof.cy - TREEHOUSE.roof.ry, 'the roof is in');
    assert.equal(f.y + f.h, TREEHOUSE.yard.bottom, 'down to the yard\'s foot');
    assert.ok(f.y + f.h > TREEHOUSE.yard.floorY, 'the yard\'s floor is in');
    const g = treehouseShotFrame(true);
    assert.equal(g.x, TREEHOUSE_GROUND_YARD.left);
    assert.ok(g.y + g.h >= TREEHOUSE_GROUND_YARD.bottom, 'a Ground treehouse\'s yard too');
  });

  it('the apartment: its room and balcony, the art\'s whole size', () => {
    assert.deepEqual(apartmentShotFrame(), { x: 0, y: 0, w: APARTMENT.width, h: APARTMENT.height });
  });

  it('homes-feature draws them live, only from inside, never as the house\'s floors', () => {
    const src = read('public/js/features/homes-feature.js');
    const fn = src.slice(src.indexOf('export function homeShotSource('), src.indexOf('const count = floorCount(floors);', src.indexOf('export function homeShotSource(')));
    assert.match(fn, /inTreehouse\(\) \? 'treehouse' : inApartment\(\) \? 'apartment' : inModelHome\(\) \? 'model' : inLotHome\(\) \? 'lot' : 'house'/); // #2071: a Quarter lot's home is one place too
    assert.match(fn, /if \(want === 'treehouse'\) return here === 'treehouse' \? \{ kind: 'treehouse', frame: treehouseShotFrame\(\) \} : null;/);
    assert.match(fn, /if \(want === 'apartment'\) return here === 'apartment' \? \{ kind: 'apartment', frame: inBogApartment\(\) \? bogApartmentShotFrame\(\) : apartmentShotFrame\(\) \} : null;/);
    assert.deepEqual([...HOME_SHOT_FRAME_KINDS], ['street', 'treehouse', 'apartment', 'model', 'lot']);
  });

  for (const [kind, frame] of [['treehouse', treehouseShotFrame(false)], ['apartment', apartmentShotFrame()]]) {
    it(`renderHomeShot draws the ${kind} as one live read over the whole frame, the camera put back`, async () => {
      const world = { children: [], x: -100, y: -50 };
      const views = [];
      const reads = [];
      const engine = {
        worldW: 1353,
        entityLayer: { parent: world },
        collect: () => { throw new Error('no floors to fetch for one place'); },
        viewAt(f, fn) {
          const was = { x: world.x, y: world.y };
          world.x = -f.x;
          world.y = -f.y;
          views.push({ ...f });
          try { return fn(); } finally { Object.assign(world, was); }
        },
      };
      const io = {
        read(container, o) {
          reads.push({ live: container === world, at: { x: world.x, y: world.y }, ...o });
          return { width: Math.round(o.width * o.resolution), height: Math.round(o.height * o.resolution) };
        },
        canvas: () => { throw new Error('no stacking'); },
      };
      await prepareHomeShot(engine, { kind, frame }, 0);
      const shot = await renderHomeShot(engine, { kind, frame }, { resolution: 1, io, timeoutMs: 0 });
      assert.equal(shot.kind, kind);
      assert.equal(shot.floors, 1);
      assert.equal(reads.length, 1);
      assert.deepEqual([reads[0].live, reads[0].x, reads[0].y, reads[0].width, reads[0].height], [true, frame.x, frame.y, frame.w, frame.h]);
      assert.deepEqual(reads[0].at, { x: -frame.x, y: -frame.y }, 'the camera over the whole place');
      assert.deepEqual({ x: world.x, y: world.y }, { x: -100, y: -50 });
      assert.ok(shot.w <= 1920 && shot.h <= 1200);
      assert.deepEqual([shot.placeW, shot.placeH], [frame.w, frame.h]);
    });
  }
});
