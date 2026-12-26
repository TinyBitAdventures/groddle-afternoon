/**
 * Report #1144 (root R2, Austin 2026-12-10: "Move the board; door stays; yard ideas later"):
 * 1. Front-layer decorations (middleplus / foreground, z > 0) stood over Group Hall working
 *    objects because group-hall-template.js skipped any near-layer deco under 120 px tall (leaving
 *    bush_3 over hall 693 and 689's garden and bushes/grass over their mining rocks) and kept
 *    foreground bushes rising into the garden/mine/bookcase on forest-1 (694, 695) and trees over
 *    the shrine on meadow-1 (689, 693).
 * 2. On meadow-1 (689 Estevan Hummock and 693 Welldale), the Group Board (charter wall) stood
 *    2,350 px away from the hall building instead of beside it (~500 px on every other hall).
 *
 * Run: node --test tests/hall-front-decos-board-1144.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HALL_GROUND, HALL_PLACE_ROOM, HALL_TEMPLATE_HALLS, walkY } from '../public/js/group-hall-template.js?v=b27cd498';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=22ed396c';
import { BOOKCASE_ART, CHARTER_ART, HALL_BOOK_PLACES } from '../public/js/group-hall-books.js?v=2781a574';
import { HALL_SHRINE_SPOTS } from '../public/js/group-hall-shrine.js?v=67b64d35';
import { GOAL_PLACES_BY_HAND, boardArt, goalPlacesFrom } from '../public/js/hall-goals.js?v=839dbf8e';
import { HALL_BUILDINGS } from '../public/js/group-hall-upgrades.js?v=39c307d6';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));
const TEMPLATE_JOBS = Object.keys(HALL_TEMPLATE_HALLS).sort();
const ALL_JOBS = Object.keys(HALL_STREET_JOBS).sort();

function workingRooms(job) {
  const row = HALL_STREET_JOBS[job];
  const L = row.layout;
  const books = HALL_BOOK_PLACES[job];
  const shrine = HALL_SHRINE_SPOTS[job];
  const goals = GOAL_PLACES_BY_HAND[job] || goalPlacesFrom(L);
  const rooms = [
    { name: 'hut', x: L.hut.x, y: L.hut.y - 8, half: HALL_PLACE_ROOM.hut.half, up: HALL_PLACE_ROOM.hut.up },
    books?.charter && { name: 'charter', x: books.charter.x, y: books.charter.y, half: HALL_PLACE_ROOM.charter.half, up: HALL_PLACE_ROOM.charter.up },
    books?.bookcase && { name: 'bookcase', x: books.bookcase.x, y: books.bookcase.y, half: HALL_PLACE_ROOM.bookcase.half, up: HALL_PLACE_ROOM.bookcase.up },
    L.garden && { name: 'garden', x: L.garden.x, y: L.garden.y, half: HALL_PLACE_ROOM.garden.half, up: HALL_PLACE_ROOM.garden.up },
    L.mine && { name: 'mine', x: L.mine.x, y: L.mine.y, half: HALL_PLACE_ROOM.mine.half, up: HALL_PLACE_ROOM.mine.up },
    shrine && { name: 'shrine', x: shrine.x, y: shrine.nearY, half: 160, up: 360 },
    goals?.board && { name: 'goalBoard', x: goals.board.x, y: goals.board.y, half: 110, up: 220 },
    goals?.seed && { name: 'goalSeed', x: goals.seed.x, y: goals.seed.y, half: 100, up: 260 },
  ].filter(Boolean);
  return rooms;
}

describe('#1144: front-layer decorations stay off every hall working object', () => {
  for (const job of ALL_JOBS) {
    const row = HALL_STREET_JOBS[job];
    it(`hall ${job} (${row.lotName}): no front-layer non-ground deco covers any working object`, () => {
      const s = street(row.tsid);
      const B = s.bounds;
      const W = B.r - B.l;
      const H = B.b - B.t;
      const ground = HALL_GROUND[row.hubId === '58' ? 'meadow' : 'forest'];
      const rooms = workingRooms(job);
      const blockers = [];
      for (const layer of s.layers || []) {
        if ((Number(layer.z) || 0) <= 0 || !(layer.w > 0)) continue;
        const kx = W / layer.w;
        const ky = H / (layer.h || H);
        for (const d of layer.decos || []) {
          if (ground.test(d.sprite)) continue;
          const x = B.l + d.x * kx;
          const half = (d.w / 2) * kx;
          const bottom = B.t + d.y * ky;
          const top = bottom - d.h;
          for (const r of rooms) {
            if (x + half > r.x - r.half && x - half < r.x + r.half && top < r.y && bottom > r.y - r.up) {
              blockers.push(`${r.name}:${layer.name}:${d.sprite}@${Math.round(x)}(${d.w}x${d.h})`);
            }
          }
        }
      }
      assert.deepEqual(blockers, [], `hall ${job} front-layer blockers`);
    });
  }
});

describe('#1144: the Group Board stands next to the hall building on every hall', () => {
  const mansionHalf = Math.max(...Object.values(HALL_BUILDINGS).map((b) => b.w)) / 2;
  const boardHalf = boardArt(0, 1).w / 2;

  for (const job of ALL_JOBS) {
    const row = HALL_STREET_JOBS[job];
    it(`hall ${job} (${row.lotName}): charter wall is beside the hall, and charter, bookcase and request board stay clear of the mansion and rocks`, () => {
      const s = street(row.tsid);
      const L = row.layout;
      const books = HALL_BOOK_PLACES[job];
      const goals = GOAL_PLACES_BY_HAND[job] || goalPlacesFrom(L);
      const dist = Math.abs(books.charter.x - L.hut.x);
      assert.ok(dist <= 650, `hall ${job}: charter is ${dist} px from the hall (must be <= 650)`);
      // Charter and bookcase do not overlap each other or the upgraded mansion.
      assert.ok(Math.abs(books.charter.x - books.bookcase.x) > (CHARTER_ART.w + BOOKCASE_ART.w) / 2, `hall ${job}: charter and bookcase clear`);
      assert.ok(Math.abs(books.charter.x - L.hut.x) > mansionHalf + CHARTER_ART.w / 2, `hall ${job}: charter clear of mansion`);
      assert.ok(Math.abs(books.bookcase.x - L.hut.x) > mansionHalf + BOOKCASE_ART.w / 2, `hall ${job}: bookcase clear of mansion`);
      // Request board stays clear of the mansion, charter, bookcase and mining rocks, on level ground.
      const bx = goals.board.x;
      const by = walkY(s.platforms, bx, goals.board.y);
      assert.ok(by != null, `hall ${job}: request board on walk line`);
      assert.ok(Math.abs(bx - L.hut.x) > mansionHalf + boardHalf, `hall ${job}: request board clear of mansion`);
      assert.ok(Math.abs(bx - books.charter.x) > CHARTER_ART.w / 2 + boardHalf, `hall ${job}: request board clear of charter`);
      assert.ok(Math.abs(bx - books.bookcase.x) > BOOKCASE_ART.w / 2 + boardHalf, `hall ${job}: request board clear of bookcase`);
      for (const rock of L.rocks || []) {
        assert.ok(Math.abs(bx - rock.x) > 70 + boardHalf, `hall ${job}: request board (${bx}) clear of rock (${rock.x})`);
        assert.ok(Math.abs(books.charter.x - rock.x) > 70 + CHARTER_ART.w / 2, `hall ${job}: charter clear of rock (${rock.x})`);
        assert.ok(Math.abs(books.bookcase.x - rock.x) > 70 + BOOKCASE_ART.w / 2, `hall ${job}: bookcase clear of rock (${rock.x})`);
      }
    });
  }

  it('meadow-1 (689 and 693) keeps the hut and its door in place while moving the board next to it', () => {
    assert.equal(HALL_STREET_JOBS[689].layout.hut.x, -2000);
    assert.equal(HALL_STREET_JOBS[693].layout.hut.x, 2000);
    // 490 px from the hut, on its arrival side (live v0.106.1: on its other side it stood over the Library Annex).
    assert.equal(Math.abs(HALL_BOOK_PLACES[689].charter.x - HALL_STREET_JOBS[689].layout.hut.x), 490);
    assert.equal(Math.abs(HALL_BOOK_PLACES[693].charter.x - HALL_STREET_JOBS[693].layout.hut.x), 490);
    assert.equal(TEMPLATE_JOBS.length, 8);
  });
});
