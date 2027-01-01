// W535: the Encyclopedia's region pictures are made from the big Map paintings (tools/encyclopedia/region-thumbs.mjs).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REGION_THUMBS_DIR, regionThumb, regionThumbs } from '../tools/encyclopedia/region-thumbs.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');

describe('sharp region pictures (W535)', () => {
  it('every region with a painting or a place crop has one, at its own size and three times it', () => {
    const all = regionThumbs();
    assert.ok(all.length >= 55);
    for (const t of all) for (const at of ['', '@3x']) assert.ok(existsSync(join(pub, `${REGION_THUMBS_DIR}/${t.name}${at}.webp`)), t.name + at);
    assert.equal(regionThumb('/assets/maps/art/thumbs/sm_nottis.jpg'), `${REGION_THUMBS_DIR}/nottis.webp`);
    assert.equal(regionThumb('/assets/maps/art/thumbs/sm_abbasid.jpg'), '', 'no painting: it keeps the original');
  });

  it('they are current (region-thumbs.mjs --check)', () => {
    const r = spawnSync(process.execPath, ['tools/encyclopedia/region-thumbs.mjs', '--check'], { cwd: root, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  });

  it('a region page draws the sharp one', () => {
    const html = readFileSync(join(pub, 'encyclopedia/places/nottis/index.html'), 'utf8');
    // I1636: its whole Map painting, twice as wide for a sharp screen.
    assert.match(html, /region-art" src="[^"]*art\/bg\/nottis\.webp[^>]* 760w, [^>]*art\/bg\/nottis@2x\.webp[^>]* 1520w/);
    assert.match(readFileSync(join(pub, 'encyclopedia/places/index.html'), 'utf8'), /ency-place-pic" src="[^"]*region-thumbs\/nottis\.webp[^>]*region-thumbs\/nottis@3x\.webp[^>]* 450w/);
    assert.doesNotMatch(html, /maps\/art\/thumbs\/sm_(?!abbasid)/);
  });
});
