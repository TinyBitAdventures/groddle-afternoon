/**
 * Grimssea Hollow (GDODG1KQLOS2GNO), seen on live 2026-12-01: two Wood Trees on the top left shelf
 * looked to float over their cap. The hollows' walk lines and tree feet are measured off the
 * Tribute Blog panoramas (js/enchanted-forests.js HOLLOW_LAYOUTS), but the fungus caps under them
 * were laid by the builder's rule: each piece level, its walkable top FUNGUS_TOP of its height up,
 * at the shelf's height at the piece's middle. A cap is drawn from above (a pale top face from its
 * far rim down to its front lip; the rim high in the middle, low at the ends), and the measured
 * line rises and falls between piece middles, so a tree near a piece's end, or on a rise of the
 * line, stood on the far rim or over it. On the base build Grimssea's second and third trees stood
 * 5 px over and 4 px into the rim; of the 47 trees in the three hollows 16 stood under 12 px into a
 * cap and 6 under 5 px (Magha Pleat's lower middle tree 4 px over it, Afar Cleft's second 1 px in).
 *
 * This reads the caps as the street draws them (each deco's own alpha, through dwebp, stamped at its
 * x, y, w, h, flip and turn: tools/ground-line/build.mjs stampDeco) and asks that every tree's foot
 * stand TREE_SINK px into the cap's top face across its trunk, and that the walk line along each
 * piece's middle run lies in the face too (the avatar stands on it).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stampDeco } from '../tools/ground-line/build.mjs';
import * as hollows from '../public/js/enchanted-forests.js?v=f280df86';

const { ENCHANTED_FORESTS, HOLLOW_LAYOUTS, hollowGeometry, hollowTreeSpots, polylineY } = hollows;

const spike = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (tsid) => JSON.parse(readFileSync(join(spike, 'public/assets/streets', `${tsid}.json`), 'utf8'));

let dwebp = true;
try { execFileSync('dwebp', ['-version'], { stdio: 'ignore' }); } catch { dwebp = false; }

/** A tree's foot this far into the cap's top face, at least, across its trunk (world px). */
const TREE_SINK = 12;
/** The walk line along a piece's middle run lies at least this far into the face. */
const WALK_SINK = 3;
/** Half the width of a Wood Tree's trunk foot (world px). */
const TRUNK_HALF = 8;
/** The enchanted tree sprite stands 2 px under its spot (enchanted-forest-feature.js buildView). */
const SPRITE_DROP = 2;

const alphaCache = new Map();
function alpha(sprite) {
  if (alphaCache.has(sprite)) return alphaCache.get(sprite);
  const pam = execFileSync('dwebp', ['-quiet', '-pam', join(spike, 'public/assets/decos/groddle', `${sprite}.webp`), '-o', '-'], { maxBuffer: 1 << 28 });
  const end = pam.indexOf('ENDHDR\n') + 7;
  const head = pam.subarray(0, end).toString('latin1');
  const w = Number(/WIDTH (\d+)/.exec(head)[1]);
  const h = Number(/HEIGHT (\d+)/.exec(head)[1]);
  const depth = Number(/DEPTH (\d+)/.exec(head)[1]);
  const data = new Uint8Array(w * h);
  for (let k = 0; k < w * h; k += 1) data[k] = depth === 4 ? (pam[end + k * 4 + 3] >= 128 ? 1 : 0) : 1;
  const out = { w, h, data };
  alphaCache.set(sprite, out);
  return out;
}

/** The hollow's caps as drawn: a 1 px grid of the shelves layer, and the art's top at a world x under y0. */
function caps(street) {
  const { l, t, r, b } = street.bounds;
  const grid = { cell: 1, top: 0, cols: r - l, rows: b - t };
  grid.data = new Uint8Array(grid.cols * grid.rows);
  for (const d of street.layers.find((x) => x.id === 'T_ench_shelves').decos) stampDeco(grid, d, d.x, d.y, alpha(d.sprite));
  /** The first art row at or under world y0 - 80 in column world x (world y), or Infinity. */
  const topAt = (x, y0) => {
    const i = Math.round(x - l);
    for (let j = Math.max(0, Math.round(y0 - t - 80)); j < grid.rows; j += 1) if (grid.data[j * grid.cols + i]) return j + t;
    return Infinity;
  };
  return topAt;
}

describe('Enchanted Forest trees stand in the caps, not on their far rim', () => {
  for (const forest of ENCHANTED_FORESTS) {
    it(`${forest.label}: every Wood Tree's foot is ${TREE_SINK} px into the cap's top face`, (t) => {
      if (!dwebp) { t.skip('no dwebp'); return; }
      const topAt = caps(read(forest.tsid));
      const over = [];
      hollowTreeSpots(forest).forEach((tree, i) => {
        const foot = tree.y + SPRITE_DROP;
        let art = -Infinity;
        for (let dx = -TRUNK_HALF; dx <= TRUNK_HALF; dx += 1) art = Math.max(art, topAt(tree.x + dx, foot));
        if (foot - art < TREE_SINK) over.push(`tree ${i} (${tree.shelf}, x ${tree.x}): foot ${foot}, cap top ${art} (${(foot - art).toFixed(1)} px into it)`);
      });
      assert.deepEqual(over, [], `trees on the far rim or over it:\n${over.join('\n')}`);
    });

    it(`${forest.label}: the walk line runs in the caps' top face along each piece's middle`, (t) => {
      if (!dwebp) { t.skip('no dwebp'); return; }
      const street = read(forest.tsid);
      const topAt = caps(street);
      const g = hollowGeometry(forest, HOLLOW_LAYOUTS[forest.id]);
      const over = [];
      for (const s of g.shelves) {
        if (!s.walk) continue;
        const [x1, x2] = s.drawn || [s.pts[0][0], s.pts[s.pts.length - 1][0]];
        const n = s.pieces || Math.max(1, Math.round((x2 - x1) / 250));
        const step = (x2 - x1) / n;
        for (let i = 0; i < n; i += 1) {
          for (let x = x1 + (i + 0.2) * step; x <= x1 + (i + 0.8) * step; x += 4) {
            const y = polylineY(s.pts, x);
            const sink = y - topAt(x, y);
            if (sink < WALK_SINK) over.push(`${s.id} x ${Math.round(x)}: line ${y.toFixed(1)}, ${sink.toFixed(1)} px into the cap`);
          }
        }
      }
      assert.deepEqual(over, [], `walk line over the caps' far rim:\n${over.slice(0, 20).join('\n')}`);
    });
  }

  it('FUNGUS_TOP_PROFILES is each cap\'s drawn top, measured off its art', (t) => {
    if (!dwebp) { t.skip('no dwebp'); return; }
    assert.ok(hollows.FUNGUS_TOP_PROFILES, 'js/enchanted-forests.js exports FUNGUS_TOP_PROFILES');
    for (const [sprite, profile] of Object.entries(hollows.FUNGUS_TOP_PROFILES)) {
      const a = alpha(sprite);
      const n = profile.length - 1;
      profile.forEach((share, k) => {
        const x = Math.min(a.w - 1, Math.round((k * (a.w - 1)) / n));
        let y = 0;
        while (y < a.h && !a.data[y * a.w + x]) y += 1;
        assert.ok(Math.abs(share - y / a.h) <= 0.006, `${sprite} at ${k}/${n}: ${share} vs the art's ${(y / a.h).toFixed(3)}`);
      });
    }
  });
});
