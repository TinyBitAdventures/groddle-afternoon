/**
 * The Annex of A Summer's Day (game.js drawSummersDayBonusBackground), Austin 2026-12-19, quick fixes
 * after #1576: the veil's rim and the bowl's slopes are limbo1's ground pieces (ground_01, ground_02),
 * not drawn spikes, in the white light pinned to the surround's pale; cattails (willow_02) stand on
 * the left slope where a spiral fern stood. Snaps: research/coverage/round5-tribute-blog/images/
 * 37303553830_*, 37343946886_*.
 *
 * Run: node --test tests/summers-day-annex-ground.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  SUMMERS_DAY_ANNEX_BOWL,
  SUMMERS_DAY_ANNEX_FLOOR_Y,
  SUMMERS_DAY_ANNEX_REVEAL,
  SUMMERS_DAY_ANNEX_SHELVES,
  SUMMERS_DAY_ANNEX_VEIL_Y,
  SUMMERS_DAY_ANNEX_WALLS,
} from '../public/js/summers-day.js?v=7f4e5783';
import { glitchLayerMatrix } from '../public/js/street-render.js?v=66bc8c93';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const game = fs.readFileSync(path.join(root, 'public/game.js'), 'utf8');

/** The source between two markers of game.js. */
function slice(from, to) {
  const at = game.indexOf(from);
  assert.ok(at >= 0, from);
  const end = game.indexOf(to, at);
  assert.ok(end > at, to);
  return game.slice(at, end + to.length);
}

const drawBody = slice('function drawSummersDayBonusBackground() {', '\n}\n');
const layout = new Function(
  'SUMMERS_DAY_ANNEX_VEIL_Y',
  'SUMMERS_DAY_ANNEX_BOWL',
  `${slice('const SUMMERS_DAY_ANNEX_GROUND_ART =', '\n});\n')}
${slice('function summersDayAnnexGroundSpots() {', '\n}\n')}
return { art: SUMMERS_DAY_ANNEX_GROUND_ART, spots: summersDayAnnexGroundSpots() };`
)(SUMMERS_DAY_ANNEX_VEIL_Y, SUMMERS_DAY_ANNEX_BOWL);
const { art, spots } = layout;

/** The walk line's y at x on the bowl. */
function bowlY(x) {
  const b = SUMMERS_DAY_ANNEX_BOWL;
  for (let i = 1; i < b.length; i += 1) {
    if (x <= b[i].x) return b[i - 1].y + ((b[i].y - b[i - 1].y) * (x - b[i - 1].x)) / (b[i].x - b[i - 1].x);
  }
  return b.at(-1).y;
}

test('the rim and the slopes are shipped limbo1 ground pieces', () => {
  assert.ok(spots.rim.length >= 3);
  assert.ok(spots.sides.length >= 2);
  for (const spot of [...spots.rim, ...spots.sides]) {
    assert.match(spot.name, /^ground_0[12]$/);
    assert.ok(fs.existsSync(path.join(root, 'public/assets/decos/groddle', `${spot.name}.webp`)), spot.name);
    for (const k of ['x', 'y', 'w', 'h', 'rot']) assert.ok(Number.isFinite(spot[k]), `${spot.name} ${k}`);
  }
});

test('the rim hangs from the veil across the whole cavity, turned over, the shelves hidden behind it', () => {
  const { left, right } = SUMMERS_DAY_ANNEX_WALLS;
  const vy = SUMMERS_DAY_ANNEX_VEIL_Y;
  const pair = SUMMERS_DAY_ANNEX_SHELVES.find((s) => s.id === 'pair1_left');
  // No gap along the veil's foot, wall to wall and past (the veil's pale runs 24 px past each wall).
  const spans = spots.rim.map((s) => [s.x - s.w / 2, s.x + s.w / 2]).sort((a, b) => a[0] - b[0]);
  assert.ok(spans[0][0] <= left - 24);
  let reach = spans[0][1];
  for (const [a, b] of spans.slice(1)) {
    assert.ok(a < reach - 20, 'pieces overlap');
    reach = Math.max(reach, b);
  }
  assert.ok(reach >= right + 24);
  for (const s of spots.rim) {
    assert.equal(s.rot, Math.PI, 'grass hangs down');
    const sy = s.h / art[s.name].h;
    // The piece's highest ground, turned over, is its deepest point: under the lowest pair's shelf art
    // (drawn to y1 + 12), over the bubble on its string.
    const deepest = s.y + s.h / 2 - art[s.name].top * sy;
    assert.ok(deepest > pair.y1 + 12 && deepest < SUMMERS_DAY_ANNEX_REVEAL.y, `${s.name} at ${s.x}: ${deepest}`);
    assert.ok(Math.abs(deepest - vy) <= 20);
    // Its solid back reaches up under the veil's pale (which ends vy - 40): no slit between them.
    assert.ok(s.y - s.h / 2 < vy - 40 - 20);
  }
});

test('the slopes are fringed along the walk line, the flat floor left to its tufts', () => {
  const floor = SUMMERS_DAY_ANNEX_BOWL.filter((p) => p.y === SUMMERS_DAY_ANNEX_FLOOR_Y);
  const left = spots.sides.filter((s) => s.x < floor[0].x);
  const right = spots.sides.filter((s) => s.x > floor[1].x - 30);
  assert.ok(left.length >= 1 && right.length >= 1);
  assert.equal(left.length + right.length, spots.sides.length);
  for (const s of spots.sides) {
    // Upright (the grass up), turned to the slope: down to the right on the left, up on the right.
    assert.ok(Math.abs(s.rot) < Math.PI / 3, `${s.name} ${s.rot}`);
    assert.ok(s.x < floor[0].x ? s.rot > 0 : s.rot < 0);
    // Its body is in the ground: the centre is under the walk line.
    assert.ok(s.y > bowlY(s.x), `${s.name} at ${s.x}`);
  }
});

test('the pieces are lit the surround\'s own pale, so the veil and the ground show no seam', () => {
  // contrast -100 leaves the light's offsets alone, so pinning them gives exactly the surround.
  const m = glitchLayerMatrix({ contrast: -100, brightness: 100, saturation: -100 });
  for (const row of [0, 5, 10]) for (let c = 0; c < 4; c += 1) assert.equal(Math.abs(m[row + c]), 0);
  const ground = slice('function summersDayAnnexGround(spots, label) {', '\n}\n');
  assert.match(ground, /glitchLayerMatrix\(SUMMERS_DAY_DECO_LIGHT\)/);
  for (const [i, shift] of [[4, '>> 16'], [9, '>> 8']]) {
    assert.ok(ground.includes(`m[${i}] = ((SUMMERS_DAY_ANNEX_SURROUND ${shift}) & 0xff) / 255`), `m[${i}]`);
  }
  assert.ok(ground.includes('m[14] = (SUMMERS_DAY_ANNEX_SURROUND & 0xff) / 255'));
  assert.match(ground, /flashColorMatrixFilter\(PIXI, m\)/);
});

test('the Annex draws the pieces, hangs the rim in the veil, and has cattails, not a fern or spikes', () => {
  assert.match(drawBody, /summersDayAnnexGround\(sides, 'summers-day-annex-fringe'\)/);
  assert.match(drawBody, /veil\.addChild\(summersDayAnnexGround\(rim, 'summers-day-annex-rim'\)\)/);
  assert.match(drawBody, /root\.summersDayAnnexVeil = veil/);
  assert.match(drawBody, /summersDayAnnexDeco\('willow_02'/);
  assert.doesNotMatch(drawBody, /plant_fern_4/);
  // #1576's spikes: the code-drawn blade loop is gone.
  assert.doesNotMatch(drawBody, /wobble|rim\.push|blade/);
});
