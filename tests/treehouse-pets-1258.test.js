// #1258: animals on a Treehouse block were never sent to the realtime server (petBlockOf and LOT_BLOCKS
// knew only the Quarter's tsids), so only their owner saw them. The server keeps animals on every block
// its quarters.json lists but an apartment floor (home_pets.go newHomePets), treehouses included.
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { petBlockOf, LOT_BLOCKS, PET_BLOCK_KINDS, connectPuts } from '../public/js/quarter-pets-mp.js?v=13247afb';
import { TREEHOUSE_BLOCKS, LEGACY_TREEHOUSE_TSID } from '../public/js/treehouse.js?v=16600f17';
import { quartersData } from '../tools/build-realtime-quarters.mjs';

it('a Quarter lot block is a pet block; an apartment floor is not', () => {
  assert.equal(petBlockOf('GQRMM1100BLOCK1'), 'GQRMM1100BLOCK1');
  assert.equal(petBlockOf('LQRMM1100BLOCK1'), 'GQRMM1100BLOCK1');
  const apt = Object.entries(quartersData().streets).find(([, s]) => s.kind === 'apartment')[0];
  assert.equal(petBlockOf(apt), '');
});
it('#1258: Fairgower Lane Treehouses, 1100 block is a pet block, and round 2\'s one street is the 1100 block', () => {
  assert.equal(petBlockOf('GTRFL1100BLOCK1'), 'GTRFL1100BLOCK1');
  assert.equal(petBlockOf('LTRFL1100BLOCK1'), 'GTRFL1100BLOCK1');
  assert.equal(petBlockOf(LEGACY_TREEHOUSE_TSID), 'GTRDW1100BLOCK1');
});
it('every treehouse block is in LOT_BLOCKS, so a connect sends its animals', () => {
  const missing = TREEHOUSE_BLOCKS.map((b) => b.tsid).filter((t) => !LOT_BLOCKS.includes(t));
  assert.deepEqual(missing, []);
});
it("a connect sends the owner's Piggy on the treehouse block", () => {
  const own = new Map([['GTRFL1100BLOCK1', [{ id: 'a1', class: 'npc_piggy', x: 900, homeX: 900 }]]]);
  assert.ok(connectPuts(own).some((p) => p.street === 'GTRFL1100BLOCK1' && p.rows.length === 1));
});
it('every kind of block the server keeps animals on is a pet block kind, and every block of it is sent', () => {
  // The server's list (tools/build-realtime-quarters.mjs writes data/quarters.json from the same streets).
  const streets = Object.entries(quartersData().streets).filter(([, s]) => s.kind !== 'apartment');
  const kinds = [...new Set(streets.map(([, s]) => s.kind))].sort();
  assert.deepEqual(kinds, PET_BLOCK_KINDS.map((k) => k.kind).sort(), 'a block kind the server keeps animals on is missing from PET_BLOCK_KINDS');
  const unsent = streets.map(([tsid]) => tsid).filter((t) => petBlockOf(t) !== `G${t.slice(1)}` || !LOT_BLOCKS.includes(`G${t.slice(1)}`));
  assert.deepEqual(unsent, []);
  assert.deepEqual(LOT_BLOCKS.filter((b) => !streets.some(([t]) => t === b)), [], 'a pet block the server does not keep animals on');
});
