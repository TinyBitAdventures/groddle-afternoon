/**
 * #1050: online, fox bait showed on the lower floor of Samga Preserve, far from where the player lit it
 * and where the foxes walk. Every page placed a server bait on the line nearest the fox spawner's height;
 * the bait now falls from 1000 px over the player who lit it onto the highest line under that point
 * (location.js dropFoxBaits 4347-4362: createAndReturnItem at pc.y - 1000), solo and online alike.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nearestSurfaceY } from '../public/js/walk-surface.js?v=fa5ff992';
import { baitLandY, preserveLayout } from '../public/js/foxes.js?v=1e9ad592';
import { normalizeBaits } from '../public/js/foxes-mp.js?v=a25e356e';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// Samga Preserve: the entrance is far left on the upper path, so the spawner (and every fox) is on the
// upper path; mid-street the upper path climbs and the lower line is nearer the spawner's height.
const s = JSON.parse(read('public/assets/streets/GDOKTFQ22DT2OEL.json'));
const { l, t } = s.bounds;
const plats = s.platforms.map((p) => ({ ...p, x1: p.x1 - l, x2: p.x2 - l, y1: p.y1 - t, y2: p.y2 - t }));
const sp = s.signposts[0];
const lay = preserveLayout({ worldW: s.bounds.r - l, entranceX: sp.x - l, markerCount: 3 });
const arriveY = nearestSurfaceY(plats, sp.x - l, sp.y - t);
const spawnerY = nearestSurfaceY(plats, lay.spawnerX, nearestSurfaceY(plats, lay.rangerX, arriveY));

/** Every line's height at x, top first. */
const linesAt = (x) => plats
  .filter((p) => x >= Math.min(p.x1, p.x2) && x <= Math.max(p.x1, p.x2))
  .map((p) => p.y1 + ((x - p.x1) / (p.x2 - p.x1)) * (p.y2 - p.y1))
  .sort((a, b) => a - b);

describe('#1050 fox bait lands on the floor of the player who lit it', () => {
  it('on Samga Preserve a bait lit on the upper path lands on the upper path at every x', () => {
    const bad = [];
    let wasWrong = 0;
    for (let wx = -2900; wx <= 2900; wx += 50) {
      const x = wx - l;
      const lines = linesAt(x);
      if (!lines.length) continue;
      const upper = lines[0];
      // The lighter stands on the upper path a little way off (the baits land up to 600 px from them).
      const lighterY = nearestSurfaceY(plats, Math.max(0, x - 200), upper) ?? upper;
      const y = baitLandY(plats, x, lighterY);
      if (Math.abs(y - upper) > 2) bad.push(`world x ${wx}: upper ${Math.round(upper + t)}, bait ${Math.round(y + t)}`);
      if (Math.abs(nearestSurfaceY(plats, x, spawnerY) - upper) > 2) wasWrong += 1;
    }
    assert.deepEqual(bad, []);
    assert.ok(wasWrong >= 10, `the old rule (nearest the spawner) put ${wasWrong} spots on the lower line`);
  });

  it('falls from 1000 px over the lighter onto the highest line under that point, else stays near them', () => {
    const flat = [
      { x1: 0, y1: 800, x2: 1000, y2: 800 },
      { x1: 0, y1: 500, x2: 1000, y2: 500 },
      { x1: 0, y1: -600, x2: 1000, y2: -600 }, // over 1000 px up: never reached
    ];
    assert.equal(baitLandY(flat, 100, 800), 500); // a line within 1000 px over the lighter catches it
    assert.equal(baitLandY(flat, 100, 500), 500);
    assert.equal(baitLandY(flat, 100, 1700), 800);
    assert.equal(baitLandY(flat, 2000, 640), 640); // no line at x: the lighter's height
    assert.equal(baitLandY(flat, 100, Number.NaN), null);
  });

  it('online, the server sends the lighter height and every page drops the bait from it', () => {
    assert.deepEqual(normalizeBaits([{ id: 'b-1', x: 10, y: 700 }, { id: 'b-2', x: 20 }]), [{ id: 'b-1', x: 10, y: 700 }, { id: 'b-2', x: 20, y: null }]);
    const feature = read('public/js/features/foxes-feature.js');
    assert.match(feature, /send\('fox_ignite', \{ baits: igniteBaitXs\([^)]*\), y: Math\.round\(p\.y\) \}\)/);
    assert.equal((feature.match(/baitLandY\(engine\.platforms/g) || []).length, 3, 'solo, online and the QA demo use one rule');
    assert.doesNotMatch(feature, /nearestSurfaceY\(engine\.platforms, x, preserve\.spawnerY\)/);
  });
});
