/**
 * Planned Qurazy Quoin foreground occlusion fix (Global Chat, montuos):
 * Paodoo Lets (GDOTQ8JCOCD20TU) placed its Qurazy Quoin behind foreground `stalagmite_1`.
 * Adding `'qurazy'` to `FRONT_BOXES` (with its floating box: 38 x 36 lifted 40 px above the floor,
 * spanning spot.y - 76 to spot.y - 40) and `FRONT_FIND_KEYS` moves occluded Qurazies into the open
 * while leaving every other street object's spot unchanged.
 *
 * Run: node --test tests/qurazy-front-occlusion.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { platformsScreen, streetWidth } from '../public/js/street-model.js?v=4ded635c';
import {
  FRONT_BOXES,
  FRONT_FIND_KEYS,
  FRONT_FIND_SHARE,
  NODE_FRONT_KEYS,
  ecologyForStreet,
  frontCoverShare,
  frontDecoCovers,
  hiddenBehindFront,
  planStreetPlacements,
  populationForStreet,
  setStreetEcologyCatalog,
  streetReservedSpots,
} from '../public/js/street-ecology.js?v=c5988860';
import { applyStreetIndex, loadStreetDataFromFs, setZoneStreetsShown } from '../public/js/street-loader.js?v=d2ec8002';
import { qurazyFeature } from '../public/js/features/qurazy-feature.js?v=94f018ba';
import { placementRequests } from '../tools/build-realtime-objects.mjs';

const root = join(import.meta.dirname, '..');
const streetsDir = join(root, 'public/assets/streets');
const index = JSON.parse(readFileSync(join(streetsDir, 'index.json'), 'utf8'));
setStreetEcologyCatalog(JSON.parse(readFileSync(join(root, 'public/assets/content/street-ecology.json'), 'utf8')));
setZoneStreetsShown(false);
applyStreetIndex(index);

const PAODOO_LETS = 'GDOTQ8JCOCD20TU';

describe('qurazy foreground occlusion check (FRONT_BOXES + lift)', () => {
  it('registers qurazy in FRONT_BOXES and FRONT_FIND_KEYS with its floating 38x36 box lifted 40 px', () => {
    assert.deepEqual(FRONT_BOXES.qurazy, { w: 38, h: 36, lift: 40 });
    assert.ok(FRONT_FIND_KEYS.includes('qurazy'));
    assert.equal(NODE_FRONT_KEYS.includes('qurazy'), false, 'ranked directly at its turn, not reseated as a node');
  });

  it('respects the 40 px vertical lift in hiddenBehindFront without changing floor-standing keys', () => {
    const spot = { x: 500, y: 800 };
    // Low foreground rock covering only the floor (y = 770..800): covers a low box, NOT a floating Qurazy (y = 724..760).
    const lowDeco = [{ x: 500, y: 800, key: 'front:low:0', front: true, block: { l: 460, r: 540, t: 770, b: 800 } }];
    assert.equal(hiddenBehindFront(spot, 'qurazy', lowDeco), false);
    assert.equal(frontCoverShare(spot, 38, 36, lowDeco, 40), 0);

    // Mid-height foreground stalagmite covering y = 720..765: covers the floating Qurazy (y = 724..760).
    const midDeco = [{ x: 500, y: 765, key: 'front:mid:0', front: true, block: { l: 460, r: 540, t: 720, b: 765 } }];
    assert.equal(hiddenBehindFront(spot, 'qurazy', midDeco), true);
    assert.equal(frontCoverShare(spot, 38, 36, midDeco, 40), 1);

    // Existing floor-standing key ('vendor') keeps its floor-anchored box [105, 127].
    const tallDeco = [{ x: 500, y: 800, key: 'front:tall:0', front: true, block: { l: 440, r: 560, t: 670, b: 800 } }];
    assert.equal(hiddenBehindFront(spot, 'vendor', tallDeco), true);
    assert.equal(frontCoverShare(spot, ...FRONT_BOXES.vendor, tallDeco), 1);
  });

  it('places Paodoo Lets Qurazy Quoin out from behind stalagmite_1 with zero regression on non-qurazy objects', async () => {
    const data = await loadStreetDataFromFs(PAODOO_LETS, streetsDir);
    const pop = populationForStreet(data.tsid, ecologyForStreet(data.tsid));
    const baseReqs = placementRequests(pop);
    const qurazyReqs = qurazyFeature.placementGroups(pop, data);
    assert.equal(qurazyReqs.length, 1);

    const plats = platformsScreen(data);
    const worldW = streetWidth(data);
    const reserved = streetReservedSpots(data);
    const fronts = frontDecoCovers(data);

    // The old spot (324.5, 1319.5) was 100% hidden behind stalagmite_1.
    assert.equal(hiddenBehindFront({ x: 324.5, y: 1319.5 }, 'qurazy', fronts), true);

    const basePlan = planStreetPlacements(plats, baseReqs, { worldW, seed: data.tsid, reserved });
    const fullPlan = planStreetPlacements(plats, [...baseReqs, ...qurazyReqs], { worldW, seed: data.tsid, reserved });

    const q = fullPlan.groups.qurazy?.[0];
    assert.ok(q, 'Paodoo Lets plans a Qurazy spot');
    assert.equal(hiddenBehindFront(q, 'qurazy', fronts), false, `Qurazy at ${q.x},${q.y} must not be occluded`);
    assert.ok(frontCoverShare(q, 38, 36, fronts, 40) < FRONT_FIND_SHARE);

    // Confirm zero regression on all non-qurazy street objects (vendor, rocks, trees, shrine, etc.).
    for (const [key, pts] of Object.entries(basePlan.groups)) {
      assert.deepEqual(fullPlan.groups[key], pts, `non-qurazy group ${key} must keep identical spots`);
    }
  });
});
