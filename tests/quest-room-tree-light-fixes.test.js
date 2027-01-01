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

import * as tree from '../public/js/quest-rooms/top-of-tree.js?v=197deb67';
import { LAYOUT } from '../public/js/quest-rooms/top-of-tree-art.js?v=72ebe229';
import { LAYOUT as glareLayout } from '../public/js/quest-rooms/radiant-glare-layout.js?v=a87e978f';
import * as glare from '../public/js/quest-rooms/radiant-glare.js?v=32d862cc';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(root, 'public/js/quest-rooms', f), 'utf8');
const deco = (n) => path.join(root, 'public/assets/decos/groddle', `${n}.webp`);

test('Top of the Tree: the trunk stands in Tiny Speck\'s tree_stack_base, lined up with the trunk', () => {
  const src = read('top-of-tree.js');
  assert.ok(fs.existsSync(deco('tree_stack_base')));
  // Its place is players' whole picture's now, in front of the lowest trunk piece's foot.
  const base = LAYOUT.layers.flatMap((l) => l.decos).find((d) => d[0] === 'tree_stack_base');
  assert.ok(Math.abs(base[1] - tree.TRUNK_X) < 8 && Math.abs(base[2] - tree.GROUND) < 8);
  // The hand-drawn flare and the grey contact ellipse are gone.
  assert.doesNotMatch(src, /bezierCurveTo|Front claws|ellipse\(TRUNK_X/);
});

test('Radiant Glare: the EXIT is the striped door under the grey plank, not the lit box sign', () => {
  const src = read('radiant-glare.js');
  // Both are the pictures' own pieces since 2026-12-30 (radiant-glare-layout.js), greyed as the pictures have them.
  const layer = (name) => glareLayout.layers.find((l) => l.decos.some((d) => d[0] === name));
  for (const name of ['door_asset_striped_01a_newxpblack', 'firebog_sign_blank_plank']) {
    assert.ok(fs.existsSync(deco(name)));
    assert.equal(layer(name).filters.saturation, -100, name);
    assert.ok(!layer(name).filters.tintAmount, `${name}: no dark tint`);
  }
  assert.equal(layer('sign_exit_starter_01a'), undefined);
  const door = layer('door_asset_striped_01a_newxpblack').decos.find((d) => d[0].startsWith('door_'));
  const plank = layer('firebog_sign_blank_plank').decos.find((d) => d[0].startsWith('firebog'));
  assert.ok(Math.abs(door[1] - plank[1]) < 20 && plank[2] < door[2] - door[4] + 25, 'the plank hangs over the door');
  assert.match(src, /kit\.label\(PIXI, 'EXIT', EXIT_WORD\.x/);
  // The click box is the door.
  assert.match(src, /doorHit\.rect\(-47, -130, 94, 130\)/);
  assert.ok(Math.abs(glare.radiantLayout().door.x - door[1]) < 3);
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
