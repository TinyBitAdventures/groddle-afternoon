/**
 * Quick fixes toward players' Snaps (Austin 2026-12-19, after #1576):
 * - Top of the Tree stands on Tiny Speck's tree_stack_base (no hand-drawn root flare, no grey ellipse).
 * - Radiant Glare's EXIT is the striped door under the grey plank, drawn as Walk Toward the Light draws it.
 * - Walk Toward the Light's bottom floor is the ledges' stone block with its pale top edge.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as tree from '../public/js/quest-rooms/top-of-tree.js?v=fd372114';
import * as glare from '../public/js/quest-rooms/radiant-glare.js?v=b72a4718';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(root, 'public/js/quest-rooms', f), 'utf8');
const deco = (n) => path.join(root, 'public/assets/decos/groddle', `${n}.webp`);

test('Top of the Tree: the trunk stands in Tiny Speck\'s tree_stack_base, lined up with the trunk', () => {
  const src = read('top-of-tree.js');
  assert.ok(fs.existsSync(deco('tree_stack_base')));
  assert.equal(tree.TREE_BASE.name, 'tree_stack_base');
  // About stage scale (the file is the 2x render): 88 wide on GA53SMVHGD13MA5, TRUNK_W here.
  assert.ok(Math.abs(tree.TREE_BASE.scale - 0.5 * (tree.TRUNK_W / 88)) < 1e-9);
  // The base's trunk column (163 file px at the top) is about the trunk's width at that scale.
  assert.ok(Math.abs(163 * tree.TREE_BASE.scale - tree.TRUNK_W * (160 / 176)) < 4);
  assert.match(src, /kit\.deco\(PIXI, b\.name, TRUNK_X, GROUND \+ b\.below/);
  // The hand-drawn flare and the grey contact ellipse are gone.
  assert.doesNotMatch(src, /bezierCurveTo|Front claws|ellipse\(TRUNK_X/);
});

test('Radiant Glare: the EXIT is the striped door under the grey plank, not the lit box sign', () => {
  const src = read('radiant-glare.js');
  const lp = read('light-perspective.js');
  assert.ok(fs.existsSync(deco(glare.EXIT_DOOR.name)));
  assert.equal(glare.EXIT_DOOR.name, 'door_asset_striped_01a_newxpblack');
  assert.doesNotMatch(src, /kit\.deco\(PIXI, 'sign_exit_starter_01a'/);
  // The plank and its lettering match light-perspective.js's (whose plank is now the pictures' own, in light-perspective-art.js).
  const plank = "'firebog_sign_blank_plank'";
  assert.ok(src.includes(plank) && read('light-perspective-art.js').includes(plank));
  assert.ok(src.includes('scale: 0.24, rotation: -0.08'));
  const lettering = "{ size: 15, fill: 0xf4f1ea, stroke: { color: 0x1d1b22, width: 2 }, weight: '800' }";
  assert.ok(src.includes(lettering) && lp.includes(lettering));
  // Radiant Glare's Snaps show the plank mid grey (Walk Toward the Light's are dark): desaturated and lifted, no dark tint.
  assert.ok(glare.PLANK_BRIGHTNESS > 1);
  assert.match(src, /grey\.brightness\(PLANK_BRIGHTNESS, true\)/);
  assert.doesNotMatch(src, /'firebog_sign_blank_plank'[^\n]*tint: 0x4a474e/);
  // The click box is unchanged.
  assert.match(src, /doorHit\.rect\(-40, -116, 80, 116\)/);
});

test('Walk Toward the Light: the bottom floor is the ledge stone, not a flat rectangle and line', () => {
  // Since 2026-12-29 the pictures' own: Tiny Speck's ground_rail_1, the ledges' stone with its pale top, the room's width.
  const src = read('light-perspective.js');
  const art = read('light-perspective-art.js');
  assert.match(src, /measuredView\(ctx\.engine, LAYOUT,/);
  const floor = [...art.matchAll(/\['ground_rail_1', ([\d.]+), (8[34]\d(?:\.\d)?), ([\d.]+),/g)].map((m) => [Number(m[1]) - Number(m[3]) / 2, Number(m[1]) + Number(m[3]) / 2]);
  assert.ok(floor.length >= 9);
  assert.ok(Math.min(...floor.map((f) => f[0])) <= 0 && Math.max(...floor.map((f) => f[1])) >= 8000);
  assert.doesNotMatch(src, /g\.lineTo\(W, LOW \+ 1\)/);
});
