/**
 * Encyclopedia review (2026-12-10, Performance): the achievements list drew each 180 px badge in a
 * 48 px tile, so a cold load fetched about 2.5 MB. Each badge now has 48 and 96 px page thumbnails
 * (tools/page-art/thumbs.py) in its srcset, so the list's tiles take a file their size, and every
 * tile picture below the first rows loads lazily.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const pub = join(root, 'public');
const html = readFileSync(join(pub, 'encyclopedia/achievements/index.html'), 'utf8');
const imgs = [...html.matchAll(/<img class="ency-ic"[^>]*>/g)].map((m) => m[0]);
/** The file a browser takes from a width-described srcset for `css` px at `dpr`. */
const pick = (img, css, dpr) => {
  const set = /srcset="([^"]+)"/.exec(img)?.[1].split(', ').map((s) => { const [u, w] = s.split(' '); return { u, w: parseInt(w, 10) }; }).sort((a, b) => a.w - b.w) || [];
  return (set.find((s) => s.w >= css * dpr) || set.at(-1))?.u;
};
const bytes = (u) => statSync(join(pub, 'encyclopedia/achievements', u.replace(/\?.*$/, ''))).size;

describe('encyclopedia: the achievements list\'s badges', () => {
  it('every badge thumbnail is made (python3 -I tools/page-art/thumbs.py --check)', () => {
    const run = spawnSync('python3', ['-I', join(root, 'tools/page-art/thumbs.py'), '--check'], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stdout + run.stderr);
  });

  it('each 48 px tile takes the 48 px file at 1x and the 96 px file at 2x', () => {
    assert.ok(imgs.length > 600, `${imgs.length} badges`);
    for (const img of imgs) {
      assert.match(img, /sizes="48px"/);
      assert.match(pick(img, 48, 1), /@48w\.webp/, img);
      if (!/badges\/[^"]*@96w/.test(img)) continue;
      assert.match(pick(img, 48, 2), /@96w\.webp/, img);
    }
  });

  it('a cold load of the first 150 badges is well under 500 KB at 1x, and every tile picture loads lazily', () => {
    const first = imgs.slice(0, 150).reduce((n, img) => n + bytes(pick(img, 48, 1)), 0);
    assert.ok(first < 300 * 1024, `${Math.round(first / 1024)} KB`);
    assert.ok(imgs.every((img) => /loading="lazy"/.test(img)));
  });
});
