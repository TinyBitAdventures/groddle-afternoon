/**
 * #921 (Austin 2026-12-02): collecting from a machine logged only "You collected from a Fuelmaker."
 * (machine-rooms.js collectLine). Now the line names what came out: "You collected 6 Fuel Cells from
 * a Fuelmaker." Ours: Glitch's collect handler (fuelmaker.js, buildVerbMessage 'collect from') named
 * only the machine. Both callers pass what came out: a machine room (machine-rooms-feature collect,
 * driven in tests/machine-rooms.test.js) and a home machine, solo (the row's contents) and online
 * (the ledger receipt's got).
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { collectLine } from '../public/js/machine-rooms.js?v=c28c28b6';
import { setMakingItemMeta } from '../public/js/making.js?v=68533948';

const root = join(import.meta.dirname, '..');
// The game loads the item names from making-items.json at boot (making.js loadRecipeCatalog).
setMakingItemMeta(JSON.parse(readFileSync(join(root, 'public/assets/content/making-items.json'), 'utf8')));

it('#921: the collect line names what was collected', () => {
  assert.equal(collectLine('fuelmaker', { fuel_cell: 6 }), 'You collected 6 Fuel Cells from a Fuelmaker.');
  assert.equal(collectLine('fuelmaker', { fuel_cell: 1 }), 'You collected 1 Fuel Cell from a Fuelmaker.');
  assert.equal(collectLine('metalmaker', { metal_rod: 2, tin: 1 }), 'You collected 2 Metal Rods and 1 Tin Ingot from a Metal Machine.');
  assert.equal(collectLine('woodworker', {}), 'You collected from a Woodworker.', 'nothing named, the old line');
});

it('#921: a home machine passes what came out, solo and online', () => {
  const src = readFileSync(join(root, 'public/js/features/home-machines-feature.js'), 'utf8');
  assert.match(src, /function collected\(m, items\)[\s\S]{0,200}collectLine\(m\.classTsid, items\)/);
  assert.match(src, /collected\(row, items\);/, 'solo: the row contents just added to the pack');
  assert.match(src, /collected\(m, goodsCounts\(msg\.receipt\?\.got\)\);/, 'online: the receipt');
});
