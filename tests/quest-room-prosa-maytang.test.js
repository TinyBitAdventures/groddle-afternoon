/**
 * Pintura Prosa (quest-rooms/clubhouse.js buildProsa) is built from maytang.swf, as Glitch built it:
 * the waterlilies_leaves pads on their root-footed stalks, flying_light puffs, light_middle glows,
 * May Soup's evenground_patch / transition_hill ground, tree_canopy_1 trees and the blur_purple_flower
 * bells (Snaps research/coverage/snaps-round3-2026-10-31/pintura_prosa/, best PIFC9L6RU463IE3_123652).
 * The pads keep the PADS walk lines; the puzzle and its steps are not touched.
 * Austin 2026-12-19, Explainer dec-19-rooms-vs-glitch call 2.
 * Run: node --test tests/quest-room-prosa-maytang.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as club from '../public/js/quest-rooms/clubhouse.js?v=8366d141';
import { PINTURA_PROSA_FILES } from '../public/js/quest-rooms/pintura-prosa-art.js?v=b66e584b';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'public/js/quest-rooms/clubhouse.js'), 'utf8');
const prosa = src.slice(src.indexOf('/* Drawing Pintura Prosa'), src.indexOf('/* Room '));

describe('Pintura Prosa from maytang.swf', () => {
  it('keeps the walk lines the room had', () => {
    assert.deepEqual(club.PADS.map((p) => [p.x, p.half, p.y, p.step]), [
      [420, 70, 970, false], [600, 75, 880, false], [790, 75, 790, false], [1000, 100, 700, false], [1210, 75, 790, false],
      [1400, 75, 880, false], [1520, 55, 970, true], [1640, 75, 790, false], [1840, 90, 700, false], [2060, 100, 620, false],
      [2280, 80, 700, false], [2470, 75, 790, false], [2660, 75, 880, false], [2850, 65, 970, false],
    ]);
    assert.equal(club.PROSA_FLOOR, 1060);
    assert.deepEqual({ ...club.SIGNPOST }, { x: 3120, y: 1060 });
  });

  it('ships the pintura_prosa set: every piece built, every file there', () => {
    const plan = JSON.parse(readFileSync(join(root, 'tools/room-art/pintura_prosa.json'), 'utf8'));
    for (const [name, [file, w, h]] of Object.entries(PINTURA_PROSA_FILES)) {
      assert.ok(existsSync(join(root, 'public/assets/sprites/quest-rooms/pintura_prosa', file)), file);
      assert.equal(plan.pieces[name].swf, `bundle:maytang.swf#${name}`);
      assert.ok(w > 0 && h > 0);
    }
    for (const n of ['waterlilies_leaves_1_maytang', 'waterlilies_leaves_2_maytang', 'waterlilies_leaves_3_maytang', 'waterlilies_leaves_bunch_maytang',
      'blur_purple_flower_1_maytang', 'blur_purple_flower_bunch_maytang', 'evenground_patch_1_maytang', 'transition_hill_1_maytang']) {
      assert.ok(PINTURA_PROSA_FILES[n], n);
    }
  });

  it('draws the maytang pieces, not the code-drawn pads and floor band', () => {
    for (const n of ['flying_light_maytang', 'light_middle_', 'evenground_patch_4_maytang', 'evenground_patch_5_maytang', 'transition_hill_6_maytang',
      'tree_canopy_1_maytang', 'waterlilies_leaves_bunch_maytang', 'transition_hill_1_maytang', 'evenground_patch_1_maytang']) {
      assert.ok(prosa.includes(n), n);
    }
    assert.ok(!/function drawPad\b/.test(src), 'the drawn lily pads are gone');
    assert.ok(!prosa.includes('glowing_orb_bright') && !prosa.includes('bling_branchflowerbrush_purple_1') && !prosa.includes('purple_mushroom_1'));
    // Shipped decos the room asks for by name are in assets/decos/groddle.
    for (const d of ['flying_light_maytang', 'light_middle_1_maytang', 'light_middle_2_maytang', 'light_middle_3_maytang', 'evenground_patch_4_maytang',
      'evenground_patch_5_maytang', 'transition_hill_6_maytang', 'tree_canopy_1_maytang', 'tree_group_bg_4_maytang', 'blur_purple_flower_2_maytang', 'tree_dark_1', 'sky_stars_1']) {
      assert.ok(existsSync(join(root, 'public/assets/decos/groddle', `${d}.webp`)), d);
    }
    for (const [, name] of club.PROSA_FLOWERS) assert.ok(name.startsWith('blur_purple_flower_'), name);
  });

  it('stands each pad leaf on its walk line and its roots on the ground', () => {
    for (const p of club.PADS) {
      const a = club.padArt(p);
      const art = club.PAD_ART[a.name];
      const [, , h] = PINTURA_PROSA_FILES[a.name];
      // The leaf's walk row on the line, its leaf a little wider than the line.
      assert.ok(Math.abs(a.top + art.walk * a.s - p.y) < 1e-9, `${p.id} walk row`);
      assert.ok(art.half * a.s > p.half && art.half * a.s < p.half + 30, `${p.id} leaf ${art.half * a.s} over half ${p.half}`);
      // The stalk is never inverted, and leaf + stalk + roots end on the roots line.
      assert.ok(a.stalk > 0, `${p.id} stalk ${a.stalk}`);
      const bottom = a.top + art.cap * a.s + a.stalk + (h - art.foot) * a.s;
      assert.ok(Math.abs(bottom - club.PAD_ROOTS_Y) < 1e-6, `${p.id} roots at ${bottom}`);
      assert.ok(club.PAD_ROOTS_Y < club.PROSA_FLOOR, 'roots behind the walk line');
    }
    // The wide pads take the big leaf, the narrow ones the small.
    assert.equal(club.padArt(club.PADS.find((p) => p.half === 100)).name, 'waterlilies_leaves_3_maytang');
    assert.equal(club.padArt(club.PADS.find((p) => p.half === 55)).name, 'waterlilies_leaves_1_maytang');
  });

  it('pad rows match the pieces: the cap ends where the leaf narrows to the stalk', () => {
    for (const [name, art] of Object.entries(club.PAD_ART)) {
      const [, w, h] = PINTURA_PROSA_FILES[name];
      assert.ok(art.walk < art.cap && art.cap < art.foot && art.foot < h, name);
      assert.ok(Math.abs(art.half * 2 - w) <= 2, `${name}: leaf ${art.half * 2} spans the file's ${w}`);
    }
  });

  it('cites its sources', () => {
    assert.match(prosa, /PIFC9L6RU463IE3_123652/);
    assert.match(prosa, /Explainer dec-19-rooms-vs-glitch call 2/);
    assert.match(prosa, /GA9QQQ8LV4F3TJ2/);
  });
});
