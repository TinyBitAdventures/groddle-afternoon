/**
 * The Last Pilgrimage of Esquibeth: the Eastern and Western Grottos and the Waterfall Climb measured from players'
 * whole-street pictures (research/eleven-snaps/Quest Locations, mackenzie's and cleops'),
 * public/js/quest-rooms/esquibeth-east-art.js, -west-art.js and -climb-art.js. Run: node --test tests/esquibeth-grottos-measured.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as kit from '../public/js/quest-rooms/kit.js?v=81079b39';
import { LAYOUT as EAST } from '../public/js/quest-rooms/esquibeth-east-art.js?v=9e046b91';
import { LAYOUT as WEST } from '../public/js/quest-rooms/esquibeth-west-art.js?v=705bd4d1';
import { LAYOUT as CLIMB } from '../public/js/quest-rooms/esquibeth-climb-art.js?v=6a7260b0';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const mod = await import('../public/js/quest-rooms/esquibeth.js?v=1fa6e8de');
const src = readFileSync(join(root, 'public/js/quest-rooms/esquibeth.js'), 'utf8');
const pieces = (layout) => layout.layers.flatMap((l) => l.decos);
const WET = [['waterfall_01', EAST], ['waterfall_02', WEST]];
const GROTTOS = [...WET, ['waterfall_03', CLIMB]];
/** Pieces that are not in the game yet (work/NOT-SHIPPED.md of the room pieces hunt): shipped with the next art run. */
const NOT_SHIPPED_YET = new Set(['cliff_face_roof_01a_al1']);

// The client's own jump (clientJump: true): about 142 px high, 150 px across with margin.
const RISE = 130;
const GAP = 150;
// Below the water line the room's physics (W266: gravity x0.36, jump x1.18) carries a jump from the cavern floor
// through the surface: v0^2 = 1.18^2 * 2g * 142, less 2 * 0.36g over the depth, then the rest at plain gravity.
const swimPeak = (floorY, waterY) => {
  const left = 1.18 * 1.18 * 142 - 0.36 * (floorY - waterY);
  return left > 0 ? waterY - left : floorY - (1.18 * 1.18 * 142) / 0.36;
};

/** Each walk line's segments, as the room lays them. */
function segments(L) {
  return L.lines.flatMap((l) => l.pts.slice(1).map((p, i) => ({ id: `${l.id}${i}`, x1: l.pts[i][0], y1: l.pts[i][1], x2: p[0], y2: p[1] })));
}
const yAt = (s, x) => s.y1 + ((x - s.x1) / (s.x2 - s.x1 || 1)) * (s.y2 - s.y1);
/** Points along a segment every 10 px, ends included. */
const along = (s) => {
  const out = [];
  for (let x = s.x1; x < s.x2; x += 10) out.push([x, yAt(s, x)]);
  out.push([s.x2, s.y2]);
  return out;
};
/** How high a jump from a line at y lifts the feet: the plain jump, or the swim from under the water. */
const lift = (y, waterY) => (y > waterY ? y - swimPeak(y, waterY) : RISE);

/** Segments reachable from `start` by walking, dropping, plain jumps and, under the water, the swim. */
function reachable(L, start) {
  const list = segments(L);
  const pts = new Map(list.map((s) => [s.id, along(s)]));
  // From a point of a: walk on (joined lines), drop to a line below, or jump to one within the jump's rise and reach.
  const step = (a, b) => pts.get(a.id).some(([xa, ya]) => pts.get(b.id).some(([xb, yb]) => {
    const dx = Math.abs(xa - xb);
    const rise = ya - yb;
    if (dx <= 1 && Math.abs(rise) <= 1) return true;
    // Up the ladder rocks (Tiny Speck's ladder pieces set in the Climb's right wall).
    if ((L.ladders || []).some((l) => Math.abs(xa - l.x) <= 12 && Math.abs(xb - l.x) <= 12 && Math.abs(ya - l.bottom) <= 12 && Math.abs(yb - l.top) <= 12)) return true;
    return rise <= 0 ? dx <= GAP + 60 : rise <= lift(ya, L.waterY) && dx <= GAP;
  }));
  const first = list.filter((s) => start.x >= s.x1 && start.x <= s.x2 && Math.abs(yAt(s, start.x) - start.y) < 3);
  const seen = new Set(first.map((s) => s.id));
  const queue = [...first];
  while (queue.length) {
    const a = queue.shift();
    for (const b of list) {
      if (seen.has(b.id) || !step(a, b)) continue;
      seen.add(b.id);
      queue.push(b);
    }
  }
  return list.filter((s) => seen.has(s.id));
}
const on = (list, x, y, tol = 3) => list.some((s) => x >= s.x1 - 2 && x <= s.x2 + 2 && Math.abs(yAt(s, x) - y) < tol);

describe('Esquibeth\'s grottos are the pictures\' own', () => {
  it('each is built of Tiny Speck\'s pieces, every one shipped, and nothing drawn', () => {
    for (const [stage, art] of GROTTOS) {
      const L = mod.stageLayout(stage);
      assert.deepEqual(art.size, stage === 'waterfall_03' ? [2500, 3000] : [4000, 1250], stage);
      assert.deepEqual([L.width, L.height], art.size, stage);
      const all = pieces(art);
      assert.ok(all.length > 150, `${stage} ${all.length} pieces`);
      for (const [name] of all) assert.ok(NOT_SHIPPED_YET.has(name) || existsSync(join(root, 'public/assets/decos/groddle', `${name}.webp`)), name);
    }
    // The grottos are the street renderer's: no rock, water, rays or shimmer drawn in code for them.
    const at = src.indexOf('function buildGrotto(');
    const body = src.slice(at, src.indexOf('\n}\n', at));
    assert.match(body, /measuredView\(/);
    assert.doesNotMatch(body, /Graphics|\.rect\(|\.moveTo\(|radial\(|basaltPiece\(/);
    assert.doesNotMatch(src, /waterShimmer|caustic light columns/);
  });

  it('the water is Tiny Speck\'s haze sheet, turned over and tinted, from the surface down', () => {
    for (const [stage, art] of WET) {
      const L = mod.stageLayout(stage);
      const sheets = pieces(art).filter(([n, , b, w, , r]) => n === 'haze_gradient_01' && Math.abs(Math.abs(r) - 180) < 1 && w >= 4000 && Math.abs(b - L.waterY) <= 6);
      assert.ok(sheets.length >= 3, `${stage} ${sheets.length} water sheets`);
    }
  });

  it('the rubble over the passage is pieces of its own, named, and goes when the song is played', () => {
    for (const [stage, art] of GROTTOS) {
      const L = mod.stageLayout(stage);
      const rubble = pieces(art).filter((d) => /^rocks/.test(d[7] || ''));
      assert.ok(rubble.length >= 3, `${stage} ${rubble.length} rubble pieces`);
      for (const d of rubble) assert.ok(Math.abs(d[1] - L.exit.x) < 450, `${stage} rubble at ${d[1]}`);
      // Its wall stands in the passage until then.
      const wall = mod.stageBarriers(stage).find((b) => b.id === L.rocks.id);
      // The way out is lower left in the grottos, right of the glyph on the Climb: end wall, way out, rubble, glyph.
      const order = [L.walls[0].x, L.exit.x, wall?.x, L.glyph.x];
      if (stage === 'waterfall_03') order.reverse();
      for (let i = 1; i < 4; i++) assert.ok(order[i] > order[i - 1], `${stage} ${order}`);
    }
    assert.match(src, /walls\.filter\(\(b\) => b\.id !== wall\)/);
  });
});

describe('Esquibeth\'s grottos play at the pictures\' scale', () => {
  it('take the client\'s own jump, and the Hollow keeps the room jump', () => {
    const ctx = { PIXI: null, kit, data: {}, param: () => null, engine: {}, state: {} };
    for (const [stage] of GROTTOS) assert.ok(mod.stageLayout(stage).measured, stage);
    assert.ok(!mod.stageLayout('waterfall_04_wider')?.measured);
    // The flag follows the stage built last (quest-instances reads room.clientJump each frame).
    const desc = Object.getOwnPropertyDescriptor(mod.room, 'clientJump');
    assert.equal(typeof desc.get, 'function');
    void ctx;
  });

  it('the spawn, notes, glyph, button and way out are on walk lines you can reach, swimming included', () => {
    for (const [stage] of GROTTOS) {
      const L = mod.stageLayout(stage);
      const list = segments(L);
      const reach = reachable(L, L.spawn);
      assert.ok(on(list, L.spawn.x, L.spawn.y), `${stage} spawn on a line`);
      // A note is taken where the avatar's box meets its orb (drawn 52 over note.y): from a line under it, by a jump.
      for (const n of L.notes) {
        const orb = n.y - 52;
        assert.ok(reach.some((s) => n.x >= s.x1 - 40 && n.x <= s.x2 + 40 && yAt(s, Math.min(s.x2, Math.max(s.x1, n.x))) - orb >= -24 && yAt(s, Math.min(s.x2, Math.max(s.x1, n.x))) - orb <= 120 + lift(yAt(s, Math.min(s.x2, Math.max(s.x1, n.x))), L.waterY)), `${stage} note ${n.n} at ${n.x},${n.y}`);
      }
      for (const q of L.quoins) assert.ok(reach.some((s) => q.x >= s.x1 && q.x <= s.x2 && yAt(s, q.x) - q.y <= 100 && yAt(s, q.x) >= q.y), `${stage} quoin ${q.x}`);
      assert.ok(on(reach, L.glyph.x, L.glyph.y, 8), `${stage} glyph`);
      // The Playback button is set in the wall beside the glyph, within an arm's reach of the floor.
      assert.ok(reach.some((s) => L.button.x >= s.x1 && L.button.x <= s.x2 && yAt(s, L.button.x) - L.button.y >= 0 && yAt(s, L.button.x) - L.button.y <= 40), `${stage} button`);
      assert.ok(on(reach, L.exit.x, L.exit.y, 8), `${stage} exit`);
      // Every line is reached: no ledge drawn that nobody stands on.
      assert.deepEqual(list.filter((s) => !reach.some((r) => r.id === s.id)).map((s) => s.id), [], stage);
    }
  });

  it('the water line is the pictures\' surface, and the swim is only below it', () => {
    for (const stage of ['waterfall_01', 'waterfall_02']) {
      const L = mod.stageLayout(stage);
      assert.ok(Math.abs(L.waterY - (stage === 'waterfall_01' ? 729 : 722)) <= 5, stage);
      // The floor under the surface is under it, and the islands' tops over it.
      assert.ok(L.lines.some((l) => l.pts.every(([, y]) => y > L.waterY + 300)), `${stage} cavern floor`);
      assert.ok(L.lines.some((l) => l.pts.every(([, y]) => y < L.waterY)), `${stage} island tops`);
      assert.equal(mod.room.physics({ data: { layout: L }, player: { y: L.waterY - 10 } }), null);
      assert.ok(mod.room.physics({ data: { layout: L }, player: { y: L.waterY + 10 } }).gravity < 1);
    }
  });
});

describe('Esquibeth\'s grottos draw every layer in front of the sky', () => {
  it('the back layers stand between the sky (-1100) and the middleground, in their order', () => {
    for (const [, art] of GROTTOS) {
      const n = art.layers.filter((l) => !l.front).length;
      // As the renderer stands them (zIndex = z * 10, z from -(n + 1)): too many to all clear the sky by themselves.
      const view = { layerContainers: art.layers.map((l, i) => ({ label: `T_measured_${i}`, inFront: Boolean(l.front), zIndex: (l.front ? 1 : -n - 1 + i + 1) * 10 })) };
      const order = view.layerContainers.filter((lc) => !lc.inFront).map((lc) => lc.label);
      assert.equal(mod.stackMeasured(view), n);
      const back = view.layerContainers.filter((lc) => !lc.inFront);
      for (const lc of back) assert.ok(lc.zIndex > -1100 && lc.zIndex < 0, `${lc.label} at ${lc.zIndex}`);
      assert.deepEqual([...back].sort((a, b) => a.zIndex - b.zIndex).map((lc) => lc.label), order);
    }
  });
});
