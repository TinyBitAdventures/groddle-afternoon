// Issue #3 (lane smooth2, 2026-12-03): street decos and house wallpaper were rendered again with
// FFDec's MSAA renderer, each on its exact old canvas, so no street placement can move.
// tools/deco-pipeline/sizes.json holds every deco and wallpaper file's size (and each animated
// deco's frame rects) as main had them at v0.92.0 (3a2eb830cb3); this fails when one changed.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { OUT, ROOT, imageSize, sizeDrift } from '../tools/deco-pipeline/sizes.mjs';

describe('deco and wallpaper canvases (issue #3 re-render)', () => {
  it('lists the street decos, the animated strips and the wallpaper', () => {
    const files = JSON.parse(readFileSync(OUT, 'utf8')).files;
    const keys = Object.keys(files);
    assert.ok(keys.filter((k) => k.startsWith('decos/groddle/')).length > 5000);
    assert.ok(keys.filter((k) => k.startsWith('homes/wallpaper/')).length > 900);
    assert.ok(keys.some((k) => k.startsWith('decos/animated/') && k.endsWith('.json')));
    assert.deepEqual(files['decos/groddle/ground_01.webp'], [1112, 422]);
  });

  it('reads WebP and PNG sizes from their headers', () => {
    assert.deepEqual(imageSize(join(ROOT, 'public/assets/decos/groddle/ground_01.webp')), [1112, 422]);
    assert.equal(imageSize(join(ROOT, 'public/assets/decos/sign/signpost_base.png')), null);
  });

  it('no deco, strip or wallpaper file changed size, anchoring or went missing', () => {
    const drift = sizeDrift();
    assert.deepEqual(drift.slice(0, 20), [], `${drift.length} changed (tools/deco-pipeline/sizes.mjs --check)`);
  });
});
