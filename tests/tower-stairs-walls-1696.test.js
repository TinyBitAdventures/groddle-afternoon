/**
 * Report #1696: at the low end of Jethimadh Tower's Stairs (GIFFUV4ATQ72I6D) a player walked out past
 * the tube's frame and stood in the dark outside it; the high end was the same, 290 px past the frame.
 * The room's only walls stood 32 px inside the street's bounds, and the wood backdrop and the steps
 * were drawn on past the frame. Austin (2026-12-21): stop just behind the frame at both ends, as in
 * Corridor Four (GTJ10K7P3812R8F), the archived corridor the Stairs are built from, and nothing drawn
 * outside the frame.
 *
 * RIM and BLOB are outlines measured from the two art files, so the checks need no image reader.
 *
 * Run: node --test tests/tower-stairs-walls-1696.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { stepAvatar, WALK_MAX } from '../public/js/avatar-step.js?v=91deacc2';
import { streetWorld } from '../public/js/builder/reach-graph.js?v=aeffb979';
import { doorAt } from '../public/js/doors.js?v=c68aff30';

const pub = join(dirname(fileURLToPath(import.meta.url)), '../public');
const read = (tsid) => JSON.parse(readFileSync(join(pub, 'assets/streets', `${tsid}.json`), 'utf8'));
const stairs = read('GIFFUV4ATQ72I6D');
const world = streetWorld(stairs);
const W = world.W;
const doorOut = stairs.doors.find((d) => d.connect.label === 'Tower St West');
const doorUp = stairs.doors.find((d) => d.connect.label === 'Mezzanine');
const frame = stairs.layers.flatMap((l) => l.decos).find((d) => d.sprite === 'jethimadh_int_frame_50percent');
const frameLayer = stairs.layers.find((l) => l.decos.includes(frame));
const middle = stairs.layers.find((l) => l.id === 'middleground');

/** jethimadh_int_frame_50percent.webp: [share of its width, then shares of its height: outer top, inner top, inner bottom, outer bottom]; null where the rounded end is solid. */
const RIM = [
  [0.002, 0.434, null, null, 0.606], [0.006, 0.364, null, null, 0.66], [0.0125, 0.301, null, null, 0.71], [0.02, 0.249, 0.426, 0.628, 0.752],
  [0.03, 0.202, 0.328, 0.699, 0.79], [0.045, 0.151, 0.254, 0.757, 0.832], [0.065, 0.104, 0.193, 0.805, 0.873], [0.09, 0.065, 0.147, 0.844, 0.908],
  [0.13, 0.029, 0.104, 0.879, 0.94], [0.18, 0.008, 0.08, 0.9, 0.959], [0.25, 0.002, 0.071, 0.911, 0.97], [0.35, 0, 0.066, 0.92, 0.982],
  [0.5, 0, 0.062, 0.929, 0.991], [0.65, 0.006, 0.062, 0.934, 0.998], [0.75, 0.023, 0.073, 0.929, 0.994], [0.82, 0.039, 0.089, 0.924, 0.994],
  [0.87, 0.06, 0.11, 0.909, 0.98], [0.91, 0.097, 0.148, 0.887, 0.955], [0.935, 0.136, 0.193, 0.852, 0.924], [0.955, 0.184, 0.252, 0.801, 0.888],
  [0.97, 0.239, 0.325, 0.745, 0.849], [0.98, 0.292, 0.414, 0.683, 0.811], [0.9875, 0.347, null, null, 0.772], [0.994, 0.418, null, null, 0.724], [0.998, 0.495, null, null, 0.669],
];
/** blotch_outer.webp: [share of its height, solid from, solid to (shares of its width)]. */
const BLOB = [[0, 0.221, 0.776], [0.05, 0.136, 0.86], [0.1, 0.099, 0.897], [0.2, 0.051, 0.945], [0.3, 0.022, 0.974], [0.5, 0, 0.996], [0.7, 0.018, 0.978], [0.8, 0.048, 0.949], [0.9, 0.096, 0.901], [0.95, 0.129, 0.868], [1, 0.213, 0.783]];

/** A row of a table at `at`, between its neighbours; null outside the table. */
function rowAt(table, at) {
  const i = table.findIndex((r) => r[0] >= at);
  if (i < 0 || (i === 0 && table[0][0] > at)) return null;
  if (i === 0) return table[0].slice(1);
  const [a, b] = [table[i - 1], table[i]];
  const t = (at - a[0]) / (b[0] - a[0]);
  return a.slice(1).map((v, k) => (v == null || b[k + 1] == null ? null : v + (b[k + 1] - v) * t));
}
/** A middleground deco (world px) in the street's own px. */
const onStreet = (d) => ({ ...d, x: d.x - stairs.bounds.l, y: d.y - stairs.bounds.t });
/** Street px to a deco's own shares (0..1 across and down). Decos stand on their bottom middle and turn about it. */
function intoDeco(d, x, y) {
  const a = ((d.r || 0) * Math.PI) / 180;
  const dx = x - d.x;
  const dy = y - d.y;
  return { u: (dx * Math.cos(a) + dy * Math.sin(a)) / d.w + 0.5, v: (dy * Math.cos(a) - dx * Math.sin(a)) / d.h + 1 };
}
function outOfDeco(d, u, v) {
  const a = ((d.r || 0) * Math.PI) / 180;
  const lx = (u - 0.5) * d.w;
  const ly = (v - 1) * d.h;
  return { x: d.x + lx * Math.cos(a) - ly * Math.sin(a), y: d.y + lx * Math.sin(a) + ly * Math.cos(a) };
}
/** Where a street point is against the frame: 'outside', 'rim' (behind the frame's art) or 'inside'. */
function against(x, y) {
  const { u, v } = intoDeco(frame, x, y);
  const rim = rowAt(RIM, u);
  if (!rim || v < rim[0] || v > rim[3]) return 'outside';
  return rim[1] == null || v < rim[1] || v > rim[2] ? 'rim' : 'inside';
}

/** Hold a direction key (-1 left, 1 right) from x until the avatar stands still; every x it passes. */
function walk(x, feetY, dir, until = () => false) {
  const body = { x, y: feetY, vx: 0, vy: 0, onGround: true };
  const path = [];
  for (let i = 0; i < 4000; i += 1) {
    const before = body.x;
    body.vx = dir * WALK_MAX;
    stepAvatar(body, { buff: world.buff, platforms: world.lines, barriers: world.barriers, worldW: W, worldH: world.H, bodyScale: world.scale, ground: world.ground });
    path.push({ x: body.x, y: body.y });
    if (until(body) || (i > 5 && Math.abs(body.x - before) < 0.01)) break;
  }
  return { body, path };
}
const opens = (door) => (b) => doorAt(stairs.doors, b.x, b.y)?.id === door.id;

describe('#1696: the Stairs end at their frame', () => {
  for (const [side, door, dir] of [['low', doorOut, -1], ['high', doorUp, 1]]) {
    it(`walking out past the door at the ${side} end stops just behind the frame`, () => {
      const { body } = walk(door.x, door.y, dir);
      assert.ok(Math.abs(body.y - door.y) < 8, `on the lip (${body.x},${body.y})`);
      assert.equal(against(body.x, body.y - 60), 'rim', `the avatar's middle is behind the frame at x ${body.x}`);
      // Not far short of the end either: a little back toward the door it is in plain view.
      assert.equal(against(body.x - dir * 130, body.y - 90), 'inside', 'and no further in than that');
    });

    it(`a spot saved outside the ${side} end walks back in and does not get out again`, () => {
      const start = dir < 0 ? 34 : W - 34;
      assert.equal(against(start, door.y - 60), 'outside');
      const { body } = walk(start, door.y, -dir, opens(door));
      assert.equal(doorAt(stairs.doors, body.x, body.y)?.id, door.id, `reaches the door (${body.x},${body.y})`);
      const back = walk(body.x, body.y, dir).body;
      assert.equal(against(back.x, back.y - 60), 'rim', `then stops behind the frame (${back.x})`);
    });
  }

  it('both doors open from either side, and each arrival stands between the walls at its door', () => {
    for (const door of stairs.doors) {
      for (const dir of [-1, 1]) {
        const away = walk(door.x, door.y, dir, (b) => Math.abs(b.x - door.x) >= 400).body;
        assert.equal(against(away.x, away.y - 60) === 'outside', false, `${door.id}: ${Math.round(away.x)} is in the tube`);
        assert.equal(opens(door)(away), false, `${door.id}: clear of the door at ${Math.round(away.x)}`);
        const { body } = walk(away.x, away.y, -dir, opens(door));
        assert.equal(doorAt(stairs.doors, body.x, body.y)?.id, door.id, `${door.id} from x ${Math.round(away.x)}`);
      }
    }
    // Where the doors that lead here put you (Tower St West's tower door, the Mezzanine's door back down).
    for (const [tsid, door] of [['GIF5UU8FO3029OK', doorOut], ['GIFGJ2246R72LJL', doorUp]]) {
      const link = read(tsid).doors.find((d) => /FFUV4ATQ72I6D$/.test(d.connect?.tsid || ''));
      const at = link.connect.arrive;
      assert.equal(doorAt(stairs.doors, at.x, at.y)?.id, door.id);
      assert.equal(against(at.x, at.y - 60), 'inside', `${tsid} arrives inside the tube`);
      const out = walk(at.x, at.y, door === doorOut ? -1 : 1).body;
      assert.equal(against(out.x, out.y - 60), 'rim');
    }
  });

  it('walks from one end wall to the other and never leaves the tube', () => {
    const low = walk(doorOut.x, doorOut.y, -1).body;
    const { body, path } = walk(low.x, low.y, 1);
    assert.ok(body.x > doorUp.x && Math.abs(body.y - doorUp.y) < 8, `climbs to the high end (${body.x},${body.y})`);
    const out = path.filter((p) => against(p.x, p.y - 60) === 'outside');
    assert.deepEqual(out.slice(0, 3), []);
  });

  it('draws no wood or steps outside the frame', () => {
    const black = stairs.layers.find((l) => l.decos.some((d) => d.sprite === 'blotch_outer'));
    assert.ok(black, 'the black pieces Corridor Four hides its steps with');
    assert.equal(black.filters.brightness, -100, 'turned black');
    assert.ok(black.z > middle.z && black.z < frameLayer.z, 'over the steps and the avatar, behind the frame');
    const covered = (x, y) => black.decos.some((d) => {
      const { u, v } = intoDeco(d, x, y);
      const row = rowAt(BLOB, v);
      return Boolean(row) && u >= row[0] && u <= row[1];
    });
    const bare = [];
    for (const m of middle.decos.filter((o) => o.sprite === 'jethimadh_int_steps_1')) {
      const d = onStreet(m);
      for (let u = 0.02; u <= 0.98; u += 0.01) {
        for (let v = 0.5; v <= 0.98; v += 0.04) {
          const p = outOfDeco(d, u, v);
          // 6 px of slack: the outlines are read between measured columns.
          if (against(p.x, p.y) === 'outside' && against(p.x, p.y - 6) === 'outside' && !covered(p.x, p.y)) bare.push(`${Math.round(p.x)},${Math.round(p.y)}`);
        }
      }
    }
    assert.deepEqual(bare.slice(0, 5), [], `${bare.length} points of the steps show outside the frame`);
    // The wood behind each rounded end stops short of the frame's own ends.
    for (const d of middle.decos.filter((m) => /^jethimadh_int_bg_(left|right)$/.test(m.sprite))) {
      const foot = onStreet(d);
      const l = intoDeco(frame, outOfDeco(foot, 0, 0.5).x, outOfDeco(foot, 0, 0.5).y).u;
      const r = intoDeco(frame, outOfDeco(foot, 1, 0.5).x, outOfDeco(foot, 1, 0.5).y).u;
      assert.ok(l >= 0 && r <= 1, `${d.sprite} at ${d.x} runs from ${l.toFixed(3)} to ${r.toFixed(3)} of the frame`);
    }
  });
});
