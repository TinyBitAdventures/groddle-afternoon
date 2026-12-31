/**
 * own-a-model-home: the empty homes behind the doors of Alakol Estates (public/assets/home-interiors, written by
 * tools/model-home/interior.mjs from the model homes' own layouts).
 *
 * - Each is the model home less its furniture: the same walls, floors, sky and yard to the piece, whatever is changed later.
 * - What it says of itself holds on its own picture: rooms on the walk line, walls clear of the doors, stairs that meet,
 *   gardens on the ground and out of each other's way, a flat pen, and no way in it to a street.
 *
 * Run: node --test tests/model-home-interior.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { MODEL_HOMES } from '../public/js/model-home.js?v=2026cc31';
import { QUARTERS, WAITING_QUARTERS } from '../public/js/quarter.js?v=ff72be2a';
import { avatarGround } from '../public/js/avatar-step.js?v=7d051e08';
import { assertStreetGeometry, platformsScreen } from '../public/js/street-model.js?v=d92cdb5d';
import { streetDecoSeats } from '../public/js/deco-seats.js?v=df7bc42c';
import { buildInteriors, readLayout } from '../tools/model-home/build.mjs';
import { INTERIORS, WAITING_INTERIORS, emptied } from '../tools/model-home/interior.mjs';
import { pieceDeco } from '../tools/model-home/furniture.mjs';
import { floorAt } from '../tools/model-home/street.mjs';
import { modelHomePods, modelRoomX } from '../public/js/model-home-rooms.js?v=417b734e';

const root = join(import.meta.dirname, '..');
const text = (rel) => readFileSync(join(root, 'public', rel), 'utf8');
const built = buildInteriors();

it('there is one for each layout a model street sells, and no other', () => {
  const sold = [...QUARTERS, ...WAITING_QUARTERS].filter((q) => q.kind === 'model').flatMap((q) => q.blocks.map((b) => b.layout));
  assert.deepEqual([...new Set(sold)].sort(), Object.keys({ ...INTERIORS, ...WAITING_INTERIORS }).sort());
  // The snow one an owner would live in is a development site's alone (tests/winter-block.test.js): public/ has only the
  // pictures of its walls, which the Testers' Lab's model homes stand in.
  assert.deepEqual(readdirSync(join(root, 'public/assets/home-interiors')).filter((f) => f.endsWith('.json')).sort(), Object.keys(INTERIORS).map((n) => `${n}.json`).sort());
});

for (const [name, file] of Object.entries(INTERIORS)) {
  const rel = `assets/home-interiors/${name}.json`;
  const inside = JSON.parse(text(rel));
  const home = MODEL_HOMES.find((h) => h.layout === file);
  const layout = readLayout(home);
  const show = JSON.parse(text(`assets/streets/${home.tsid}.json`));
  const H = inside.home;
  const [W, HT] = H.size;
  const yard = layout.floors.yard;
  /** The walk line nearest `y` at x. */
  const line = (x, y) => Object.values(layout.floors).filter((p) => x >= p[0][0] && x <= p.at(-1)[0]).map((p) => floorAt(p, x)).sort((a, b) => Math.abs(a - y) - Math.abs(b - y))[0];
  const overlap = (a, b) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]);

  describe(`${name}: the model home, empty`, () => {
    it('is what the builder writes (node tools/model-home/build.mjs)', () => {
      assert.equal(text(rel), built[rel]);
    });

    it('is the model home\'s own street less its furniture, piece for piece and in the same order', () => {
      for (const k of ['bounds', 'gradient', 'platforms', 'barriers', 'ladders', 'hubId', 'swf_file']) assert.deepEqual(inside[k], show[k], k);
      const key = ({ z, seat, ...d }) => JSON.stringify(d);
      const gone = [];
      assert.deepEqual(inside.layers.map((l) => ({ ...l, decos: 0 })), show.layers.map((l) => ({ ...l, decos: 0 })));
      show.layers.forEach((l, i) => {
        const left = inside.layers[i].decos.map(key);
        for (const d of l.decos) if (left[0] === key(d)) left.shift(); else gone.push(d.sprite);
        assert.deepEqual(left, [], `${l.name}: something in it that the model home has not`);
      });
      const taken = [...layout.furniture, ...layout.decos.filter((d) => layout.loose.includes(d.n))].map((d) => pieceDeco(d).sprite);
      assert.deepEqual(gone.sort(), taken.sort(), 'only the furniture is gone');
      assert.deepEqual(H.doors, show.doors.map(({ connect, ...d }) => d));
    });

    it('nothing to sit on, open or keep is left in it: what is drawn is the house and its yard', () => {
      assert.deepEqual(streetDecoSeats(inside), []);
      assert.ok(!('seats' in inside));
      for (const d of inside.layers.flatMap((l) => l.decos)) assert.doesNotMatch(d.sprite, /^(?:deco_|furniture_|bag_|placeholder_|bench$)/, d.sprite);
      assert.throws(() => emptied({ ...layout, loose: ['deco_no_such_thing'] }), /no deco_no_such_thing/);
    });

    it('leads nowhere: no signpost, no door to a street, and no street\'s id', () => {
      assert.deepEqual([inside.signposts, inside.doors], [[], []]);
      assert.equal(inside.tsid, 'RH_HOME_MODEL');
      assert.doesNotMatch(JSON.stringify({ ...inside, source: 0, why: 0 }), /[GL](?:HV|CR|IF|QR)[A-Z0-9]{9,}|connect/);
      assert.doesNotThrow(() => assertStreetGeometry(inside));
    });

    it('its rooms are on the walk line, 6 px off at most, and lie clear of each other', () => {
      assert.equal(new Set(H.rooms.map((r) => r.id)).size, H.rooms.length);
      for (const r of H.rooms) {
        assert.ok(r.l >= 0 && r.r <= W && r.r - r.l >= 100 && r.ceil >= 0 && r.floor - r.ceil > 200, r.id);
        for (let x = r.l; x <= r.r; x += 5) assert.ok(Math.abs(line(x, r.floor) - r.floor) <= 6, `${r.id} at ${x}: ${line(x, r.floor)} is not ${r.floor}`);
        for (const o of H.rooms) if (o !== r) assert.ok(overlap([r.l, r.r], [o.l, o.r]) <= 0 || overlap([r.ceil, r.floor], [o.ceil, o.floor]) <= 0 || r.outdoors || o.outdoors, `${r.id} and ${o.id}`);
        assert.equal(r.outdoors, home.openAir.some(([x1, y1, x2, y2]) => (r.l + r.r) / 2 >= x1 && (r.l + r.r) / 2 < x2 && r.floor - 60 >= y1 && r.floor - 60 < y2), `${r.id}: snow falls there or it does not`);
        assert.ok(!r.outdoors || (!r.ceiling && !r.walls.length));
        assert.match(r.label, /^[A-Z][A-Za-z ]+$/);
      }
    });

    it('walls to hang on lie in their room, never over a door', () => {
      assert.ok(H.rooms.some((r) => r.walls.some(([l, r2]) => r2 - l > 300)), 'one wall is wide enough for a big picture');
      for (const r of H.rooms) for (const w of r.walls) {
        assert.ok(w[0] >= r.l && w[1] <= r.r && w[1] - w[0] >= 50, `${r.id} ${w}`);
        for (const d of H.stairs) if (Math.abs(d.y - r.floor) < 20) assert.ok(overlap(w, [d.x - d.w / 2, d.x + d.w / 2]) <= 0, `${r.id} ${w} is over ${d.id}`);
      }
    });

    it('its stairs meet each other, on the floor, and the way in is on it too', () => {
      const ground = (x, y) => avatarGround(platformsScreen(inside), x, y, 0, { bottom: HT });
      assert.equal(H.stairs.length, name === 'alakol-large' ? 4 : 2);
      for (const s of H.stairs) {
        const to = H.stairs.find((o) => o.id === s.to);
        assert.equal(to.to, s.id);
        assert.deepEqual([s.toX, s.toY], [to.x, to.y]);
        assert.ok(Math.abs(line(s.x, s.y) - s.y) < 1);
        assert.ok(ground(s.x, s.y) != null);
      }
      assert.ok(Math.abs(line(H.entry.x, H.entry.y) - H.entry.y) < 1);
    });

    it('its gardens stand on the ground, apart, off the stairs, the pen and the fence; a tree only under the sky', () => {
      assert.equal(new Set(H.gardens.map((s) => s.x)).size, H.gardens.length, 'a garden is known by its x');
      const box = (s) => { const half = s.plots[0] * 34 + 12; return [s.x - half, s.x + half]; };
      for (const s of H.gardens) {
        assert.ok(['yard', 'roof'].includes(s.kind));
        if (s.kind === 'yard') assert.ok(Math.abs(floorAt(yard, s.x) - s.y) <= 1, s.id);
        // I1323: the place behind lies further back in the same bed.
        else assert.ok(line(s.x, s.y) - s.y > 25 && line(s.x, s.y) - s.y < (s.behind ? 95 : 50), `${s.id} lies in the bed drawn behind the walk line`);
        for (const o of H.gardens) if (o !== s && o.kind === s.kind && s.behind !== o.id && o.behind !== s.id && Boolean(s.behind) === Boolean(o.behind)) assert.ok(overlap(box(s), box(o)) <= 0, `${s.id} and ${o.id}`);
        for (const d of H.stairs) if (Math.abs(d.y - s.y) < 60) assert.ok(overlap(box(s), [d.x - d.w / 2, d.x + d.w / 2]) <= 0, `${s.id} is before the stairs`);
        assert.ok(s.kind === 'roof' || box(s)[0] > H.pen.r + 200);
        // Under the house there is no sky for a tree.
        const under = H.rooms.some((r) => !r.outdoors && r.ceil < s.y && s.x + 100 > r.l - 160 && s.x - 100 < r.r && r.floor < s.y);
        assert.equal(s.tall, !under && !s.behind, `${s.id}: ${under ? 'under the house' : 'open sky'}`);
      }
      assert.equal(H.gardens.filter((s) => s.kind === 'roof' && !s.behind).length, name === 'alakol-large' ? 2 : 0);
    });

    it('its pen is flat; its rooms\' night outlines hold their floors; its snow is the model home\'s', () => {
      for (let x = H.pen.l; x <= H.pen.r; x += 10) assert.ok(Math.abs(floorAt(yard, x) - H.pen.y) < 2, `at ${x}`);
      assert.ok(H.pen.l >= 24 && H.pen.r - H.pen.l > 400);
      assert.deepEqual(H.openAir, home.openAir.map((r) => [...r]));
      for (const p of H.night.rooms) assert.ok(p.length >= 8 && p.length % 2 === 0 && p.every((v) => v >= 0));
      for (const r of H.rooms.filter((q) => q.ceiling)) {
        const has = H.night.rooms.some((p) => { const xs = p.filter((_, i) => i % 2 === 0); const ys = p.filter((_, i) => i % 2); return Math.min(...xs) <= r.l + 40 && Math.max(...xs) >= r.r && Math.min(...ys) <= r.ceil && Math.max(...ys) >= r.floor; });
        assert.ok(has, `${r.id} is lit by its lamps at night`);
      }
    });
  });
}

describe('#2160: the wall between the bedroom stairs and the rock is as wide as it is drawn', () => {
  it('the large Alakol house hangs a Snap Frame where its model home has two pictures', () => {
    const file = JSON.parse(readFileSync(new URL('../public/assets/home-interiors/alakol-large.json', import.meta.url), 'utf8'));
    const pod = modelHomePods(file.home).find((p) => p.standLeft === 3470 && p.walls.some(([l]) => l === 4028));
    const x = modelRoomX(pod, 3955, { half: 87, slot: 'wall', top: 200, bottom: 300 });
    assert.ok(x > 4028 && x < 4226, `the frame hangs at ${x}`);
  });
});
