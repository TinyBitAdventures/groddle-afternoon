/**
 * #882: every Encyclopedia place has a picture. The eight regions Tiny Speck's world map drew no
 * thumbnail for get one cropped from their own street's loading strip (tools/encyclopedia/place-crops.mjs),
 * at the thumbnails' size, and their pages say it is ours, cropped from that street.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { imageSize } from '../tools/image-size.mjs';
import { PLACE_CROPS, THUMB_H, THUMB_W, cropFile, thumblessRegions } from '../tools/encyclopedia/place-crops.mjs';
import { regionThumb } from '../tools/encyclopedia/region-thumbs.mjs'; // W535: the pages draw the sharp one

const spike = join(import.meta.dirname, '..');
const pub = join(spike, 'public');
const read = (rel) => readFileSync(join(pub, rel), 'utf8');
const EIGHT = ['Gentle Island', 'Ilmenskie Caverns', 'Ilmenskie Deeps', 'Moshi Moshi Oshilatis', 'Naraka', 'Party Locations', 'The Seams', 'Underground Puzzles'];

describe('#882 place pictures cropped from their streets', () => {
  it('has a crop row for each of the eight thumbless regions, from one of its own streets', () => {
    const want = thumblessRegions();
    assert.deepEqual([...want.values()].map((h) => h.hubName).sort(), EIGHT);
    for (const [id, hub] of want) {
      const row = PLACE_CROPS.regions[id];
      assert.ok(row, hub.hubName);
      assert.ok(hub.streets.some((st) => `G${st.tsid.slice(1)}` === row.street), `${hub.hubName}: ${row.street}`);
    }
  });

  it('makes each picture at the thumbnails\' size', () => {
    const tiny = imageSize(join(pub, 'assets/maps/art/thumbs/sm_alakol.jpg'));
    assert.deepEqual([tiny.w, tiny.h], [THUMB_W, THUMB_H]);
    for (const row of Object.values(PLACE_CROPS.regions)) {
      const s = imageSize(join(pub, cropFile(row)));
      assert.deepEqual([s.w, s.h], [THUMB_W, THUMB_H], row.region);
    }
  });

  it('draws no empty box on the Places page', () => {
    const index = read('encyclopedia/places/index.html');
    assert.doesNotMatch(index, /ency-tile-pic"><span class="ency-ic cat-ph"/);
    for (const row of Object.values(PLACE_CROPS.regions)) {
      assert.match(index, new RegExp(`href="\\.\\./\\.\\./encyclopedia/places/${row.slug}/"><span class="ency-tile-pic"><img class="ency-place-pic" src="\\.\\./\\.\\./${regionThumb(row.slug)}`), row.region);
    }
  });

  it('says on each region page that the picture is ours', () => {
    for (const row of Object.values(PLACE_CROPS.regions)) {
      const page = read(`encyclopedia/places/${row.slug}/index.html`);
      // I1636: its Map painting as the banner, or the small picture where there is none.
      assert.match(page, new RegExp(`<img class="(?:region-art" src="\\.\\./\\.\\./\\.\\./assets/maps/art/bg/|cat-hero-icon" src="\\.\\./\\.\\./\\.\\./${regionThumb(row.slug)})`), row.region);
      assert.match(page, /Painted for the remake’s Map; Glitch drew no picture of this region\.|Glitch had no picture of this region; this one is cropped from /, row.region);
    }
  });

  it('keeps the pictures current (place-crops.mjs --check)', () => {
    const r = spawnSync(process.execPath, ['tools/encyclopedia/place-crops.mjs', '--check'], { cwd: spike, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  });
});
