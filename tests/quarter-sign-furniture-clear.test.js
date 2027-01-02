/**
 * Austin 2026-12-09 ("Mailbox is too close to the sign"): on Fairgower Lane (GCR103UREMK11MT) the
 * street Mailbox stood in front of the Fairgower Lane Treehouses QUARTER signpost, under its board.
 * The mailbox is one the 2012 snaps show (street-furniture.js measuredMailboxes, at 2478.5), and the
 * snaps' mailboxes and stones stood where they were measured, never checked against a signpost; the
 * QUARTER signposts are ours, set later (parentSignX -600, screen 2400: 79 px from it). The board
 * hangs right of the post (street-render.js addQuarterBoard), wider than the 150 px about the post
 * the planner reserved. Every QUARTER signpost on every quarter parent street now keeps the street's
 * Mailboxes, Visiting Stones and Notice Boards (the snaps' and the planned ones) clear of its art.
 *
 * Run: node --test tests/quarter-sign-furniture-clear.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyStreetIndex, loadStreetDataFromFs, setZoneStreetsShown } from '../public/js/street-loader.js?v=59ab0eb2';
import { platformsScreen, streetWidth } from '../public/js/street-model.js?v=f049b36b';
import { ecologyForStreet, planStreetPlacements, populationForStreet, setStreetEcologyCatalog, streetReservedSpots } from '../public/js/street-ecology.js?v=70b96171';
import { BOARD_ART, MAILBOX_HALF, QUARTER_BOARD_RIGHT, STONE_ART, boardSpotRow, furnitureFor, stoneSpotRow, streetFurnitureSpots } from '../public/js/street-furniture.js?v=5276c1a4';
import { QUARTERS } from '../public/js/quarter.js?v=ad7593a3';
import { TREEHOUSE_QUARTERS } from '../public/js/treehouse.js?v=9294dde3';
import { QUARTER_ARM_MIN_W } from '../public/js/street-render.js?v=2190874e';
import { creatureRequests, setCreatureEcology } from '../tools/build-realtime-objects.mjs';

const root = join(import.meta.dirname, '..');
const streetsDir = join(root, 'public/assets/streets');
const catalog = JSON.parse(readFileSync(join(root, 'public/assets/content/street-ecology.json'), 'utf8'));
setZoneStreetsShown(false);
applyStreetIndex(JSON.parse(readFileSync(join(streetsDir, 'index.json'), 'utf8')));
setStreetEcologyCatalog(catalog);
setCreatureEcology(catalog);

// A QUARTER board as drawn (street-render.js addQuarterBoard): an arm 2 px right of the post, at
// most QUARTER_ARM_MIN_W + 2 x 8 px of label padding wide, at the signpost's 0.8 scale.
const BOARD_RIGHT = Math.ceil((2 + QUARTER_ARM_MIN_W + 16) * 0.8);
// The post and its arms about it, as the planner always reserved a signpost (150 px wide).
const POST_LEFT = 75;
// A piece of furniture on the sign's floor, or near it, stands in front of the sign.
const SAME_FLOOR_PX = 150;

const PARENTS = [...new Map([
  ...QUARTERS.filter((q) => q.style !== 'apartment').map((q) => [q.parent, q.parentLabel]),
  ...TREEHOUSE_QUARTERS.map((q) => [q.parent, q.parentLabel]),
])];

async function layout(tsid) {
  const data = await loadStreetDataFromFs(tsid, streetsDir);
  const pop = populationForStreet(tsid, ecologyForStreet(tsid), {});
  const platforms = platformsScreen(data);
  const plan = planStreetPlacements(platforms, creatureRequests(pop, data, catalog), {
    worldW: streetWidth(data),
    seed: tsid,
    reserved: streetReservedSpots(data),
  });
  const row = stoneSpotRow(boardSpotRow(furnitureFor(catalog, tsid), data), data);
  const spots = streetFurnitureSpots(row, data, {
    planned: (key) => plan.groups[key] || [],
    trees: plan.groups.trees || [],
    platforms,
    worldW: streetWidth(data),
  });
  return { data, spots };
}

describe('QUARTER signposts keep the street furniture clear (Austin 2026-12-09, Fairgower Lane)', () => {
  it('covers all ten quarter parent streets', () => {
    assert.deepEqual(PARENTS.map(([, label]) => label).sort(), [
      'Doon Way', 'Fairgower Lane', 'Isalan Interval', 'Marylpole Mount', 'Mien Evoke', "Pasha's Place", 'Snullin Ballin', 'Tii Street', 'Torpan Cleft', 'Vuos Bosca',
    ]);
  });

  it('the planner knows how far a QUARTER board reaches right of its post', () => {
    assert.ok(QUARTER_BOARD_RIGHT >= BOARD_RIGHT, `${QUARTER_BOARD_RIGHT} >= ${BOARD_RIGHT}`);
  });

  for (const [tsid, label] of PARENTS) {
    it(`${label}: no Mailbox, Visiting Stone or Notice Board stands in front of its QUARTER signpost`, async () => {
      const { data, spots } = await layout(tsid);
      const signs = (data.signposts || []).filter((s) => s.quarter).map((s) => ({ id: s.id, x: s.x - data.bounds.l, y: s.y - data.bounds.t }));
      assert.ok(signs.length >= 1, `${label} has its QUARTER signpost`);
      const pieces = [
        ...spots.mailboxes.map((p) => ['Mailbox', p, MAILBOX_HALF]),
        ...spots.stones.map((p) => ['Visiting Stone', p, STONE_ART.w / 2]),
        ...spots.boards.map((p) => ['Notice Board', p, BOARD_ART.w / 2]),
      ];
      for (const sign of signs) {
        for (const [what, p, half] of pieces) {
          if (Math.abs(p.y - sign.y) > SAME_FLOOR_PX) continue;
          const clear = p.x + half <= sign.x - POST_LEFT || p.x - half >= sign.x + BOARD_RIGHT;
          assert.ok(clear, `${label}'s ${what} at ${Math.round(p.x)},${Math.round(p.y)} stands in front of ${sign.id} at ${sign.x} (art ${sign.x - POST_LEFT}..${sign.x + BOARD_RIGHT})`);
        }
      }
    });
  }

  it("Fairgower Lane's Mailbox is still on the street, on its floor beside the sign", async () => {
    const { data, spots } = await layout('GCR103UREMK11MT');
    assert.equal(spots.mailboxes.length, 1);
    const [m] = spots.mailboxes;
    const sign = data.signposts.find((s) => s.quarter);
    assert.ok(Math.abs(m.x - (sign.x - data.bounds.l)) < 400, `the mailbox stays near where the snaps show it (${m.x})`);
    assert.ok(Math.abs(m.y - 956) <= 60, `on the floor (${m.y})`);
  });
});
