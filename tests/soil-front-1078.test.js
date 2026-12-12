/**
 * #1078 (R2, Pielis Pass): the loading card said "1 Dark Patch" and the Dark Patch was there
 * (patch_dark:0 at 2088.5, 912.5), but behind a front vine. Soil groups (`soil:*`,
 * patches-feature soilPlacementGroups) had no FRONT_BOXES entry, so reseatHiddenNodes never checked
 * them: 10 of 183 shared soil plots on 9 streets stood 30% or more behind front art (9 of them 60% or
 * more), among them Abbasid Jail, Matsua Mossy, Old Main Street (2) and Musta Hafsum. Now a soil
 * plot has its mound's box (SOIL_FRONT_BOX, 80 x 32) and moves off the art at FRONT_FIND_SHARE.
 * Cover is measured by the art's rectangle (frontDecoCovers' boxes, as for every other node).
 * A plot that moved carries where it stood (`was`): the realtime server keeps a plot planted there
 * where it was (R57: only unplanted plots move).
 *
 * Run: node --test tests/soil-front-1078.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  FRONT_BOXES,
  FRONT_FIND_SHARE,
  SOIL_FRONT_BOX,
  SOIL_FRONT_KEYS,
  frontCoverShare,
  hiddenBehindFront,
  setStreetEcologyCatalog,
  streetReservedSpots,
} from '../public/js/street-ecology.js?v=b4d3e3b2';
import { applyStreetIndex, loadStreetDataFromFs, setZoneStreetsShown } from '../public/js/street-loader.js?v=7ce163c8';
import { isZoneTsid } from '../public/js/zone-streets.js?v=b40010d5';
import { keepPlantedSpots } from '../public/js/features/patches-feature.js?v=67a5ec64';
import { setCreatureEcology } from '../tools/build-realtime-objects.mjs';
import { streetPatchLayout } from '../tools/build-realtime-patches.mjs';

const root = join(import.meta.dirname, '..');
const streetsDir = join(root, 'public/assets/streets');
const index = JSON.parse(readFileSync(join(streetsDir, 'index.json'), 'utf8'));
const ecology = JSON.parse(readFileSync(join(root, 'public/assets/content/street-ecology.json'), 'utf8'));
setStreetEcologyCatalog(ecology);
setCreatureEcology(ecology);
// As the realtime builders and a multiplayer page load streets.
setZoneStreetsShown(false);
applyStreetIndex(index);

const PIELIS_PASS = 'GTJ1057EEQU17G1';
const keyOf = (cls) => `soil:${cls}`;

/** Every shared street's soil plots as the page and the server lay them out, with its front art. */
async function layouts() {
  const out = [];
  for (const tsid of Object.keys(index.streets).filter((t) => !isZoneTsid(t)).sort()) {
    if (!ecology.soil?.[tsid]) continue;
    let data;
    try { data = await loadStreetDataFromFs(tsid, streetsDir); } catch { continue; }
    const row = streetPatchLayout(data, ecology);
    if (!row) continue;
    out.push({ tsid, label: data.label, row, fronts: streetReservedSpots(data).filter((p) => p?.front && p.block) });
  }
  return out;
}
const all = await layouts();

describe('#1078: soil plots stand clear of the front art', () => {
  it('a Patch and a Dark Patch have their mound\'s box, found and clicked (FRONT_FIND_SHARE)', () => {
    assert.deepEqual(SOIL_FRONT_KEYS, ['soil:patch', 'soil:patch_dark']);
    for (const key of SOIL_FRONT_KEYS) assert.deepEqual(FRONT_BOXES[key], SOIL_FRONT_BOX);
    assert.deepEqual([...SOIL_FRONT_BOX], [80, 32]);
  });

  it('Pielis Pass: the Dark Patch moved out from behind the vine, and carries where it stood', () => {
    const street = all.find((s) => s.tsid === PIELIS_PASS);
    assert.ok(street, 'Pielis Pass has shared Patches');
    const [, , x, y] = street.row.plots.find(([key]) => key === 'patch_dark:0');
    const before = { x: 2088.5, y: 912.5 };
    assert.ok(hiddenBehindFront(before, keyOf('patch_dark'), street.fronts), 'the old spot is behind the front vine');
    assert.ok(!hiddenBehindFront({ x, y }, keyOf('patch_dark'), street.fronts), `${x},${y} is clear`);
    assert.deepEqual(street.row.was['patch_dark:0'], [before.x, before.y]);
  });

  it('every shared soil plot: under FRONT_FIND_SHARE of its mound behind front art', () => {
    const hidden = [];
    let plots = 0;
    for (const { tsid, label, row, fronts } of all) {
      for (const [key, cls, x, y] of row.plots) {
        if (!SOIL_FRONT_KEYS.includes(keyOf(cls))) continue;
        plots += 1;
        if (hiddenBehindFront({ x, y }, keyOf(cls), fronts, FRONT_FIND_SHARE)) {
          hidden.push(`${tsid} ${label} ${key} @${x},${y} ${Math.round(frontCoverShare({ x, y }, ...SOIL_FRONT_BOX, fronts) * 100)}%`);
        }
      }
    }
    // Census (2026-12-07): before, 10 of 183 (9 at FRONT_HIDE_SHARE or more); after, none.
    assert.ok(plots >= 180, `${plots} shared Patches`);
    assert.deepEqual(hidden, []);
  });

  it('only the covered plots moved: each `was` was behind the art, and the rest carry none', () => {
    let moved = 0;
    for (const { tsid, row, fronts } of all) {
      for (const [key, spot] of Object.entries(row.was || {})) {
        moved += 1;
        const cls = row.plots.find(([k]) => k === key)?.[1];
        assert.ok(SOIL_FRONT_KEYS.includes(keyOf(cls)), `${tsid} ${key} is a Patch`);
        assert.ok(hiddenBehindFront({ x: spot[0], y: spot[1] }, keyOf(cls), fronts), `${tsid} ${key} stood behind the art`);
      }
    }
    // 10 plots on 9 streets (2026-12-07): Doon Way's one Patch took the roomiest crowded spot (no clear one left).
    // 12 on 10 since #1205 (2026-12-11): off the piano keys, Piano Party's two Patches were first planned behind its art.
    assert.ok(moved > 0 && moved <= 12, `${moved} moved`);
  });
});

describe('#1078 (R57): a plot planted before it moved stays where it was (solo saves)', () => {
  const seedling = () => ({ classTsid: 'patch', kind: 'patch', stage: 'seedling', seedling: { trantClass: 'trant_bean', beanClass: 'bean_bean' } });
  const plan = () => [
    { key: 'patch:0', classTsid: 'patch', x: 3813, y: 941.8, was: { x: 3982.1, y: 910.9 } },
    { key: 'patch:1', classTsid: 'patch', x: 500, y: 900 },
    { key: 'patch:3', classTsid: 'patch', x: 1892.4, y: 990, was: { x: 1752.9, y: 990 } },
  ];

  it('a save from before the move keeps its planted plot at the old spot; an unplanted one moves', () => {
    const slot = { plots: { 'patch:0': seedling(), 'patch:1': seedling(), 'patch:3': { classTsid: 'patch', kind: 'patch', stage: 'clean' } } };
    const out = keepPlantedSpots(slot, plan());
    assert.deepEqual(out.map((i) => [i.key, i.x, i.y]), [['patch:0', 3982.1, 910.9], ['patch:1', 500, 900], ['patch:3', 1892.4, 990]]);
    assert.equal(slot.soilFront, 1);
    assert.deepEqual(slot.kept, { 'patch:0': { x: 3982.1, y: 910.9 } });
    // Again next visit, while it grows.
    assert.equal(keepPlantedSpots(slot, plan())[0].x, 3982.1);
    // Withered or cleared: nothing grows there any more, so it goes to the layout's spot.
    slot.plots['patch:0'] = { classTsid: 'patch', kind: 'patch', stage: 'dirty' };
    assert.equal(keepPlantedSpots(slot, plan())[0].x, 3813);
    assert.equal(slot.kept, undefined);
  });

  it('a plot planted after the move (the save already laid out since) stays at the new spot', () => {
    const slot = { soilFront: 1, plots: { 'patch:3': seedling() } };
    assert.equal(keepPlantedSpots(slot, plan())[2].x, 1892.4);
    assert.equal(slot.kept, undefined);
    const fresh = {};
    keepPlantedSpots(fresh, plan());
    assert.deepEqual(fresh, { soilFront: 1 });
  });
});
