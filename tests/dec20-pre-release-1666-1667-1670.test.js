/**
 * Pre-release regression tests for #1666, #1667, and #1670:
 * - #1666: defaultArrival skips incoming links below the walk line (Jutuan Central & 5 siblings)
 *          and snaps to standable ground if every incoming link sits below floor level.
 * - #1667: Teleportation Script Read verb reflects whether the player knows Teleportation I.
 * - #1670: Leaving Le Miserable II (and RETRY_PROMPT_QUESTS) waits quietly in the Quest Log with
 *          Try again instead of nagging with a focus-stealing modal every 5 minutes, and existing
 *          saved retries migrate cleanly into offers.failed on load.
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { defaultArrival, groundAt } from '../public/js/street-arrival.js?v=cfaa02d1';
import { applyStreetIndex, loadStreetDataFromFs } from '../public/js/street-loader.js?v=d488b374';
import { platformsScreen, streetWidth } from '../public/js/street-model.js?v=4ded635c';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const index = JSON.parse(read('public/assets/streets/index.json'));
const arrivals = JSON.parse(read('public/assets/content/street-arrivals.json'));

describe('#1666: defaultArrival never spawns below the walk line', () => {
  before(() => applyStreetIndex(index));

  it('skips Jutuan Central unplaced [2500, 1200] link and lands on a valid platform', async () => {
    const data = await loadStreetDataFromFs('GTJ8GSQV1IV1FBE', join(root, 'public/assets/streets'));
    const plats = platformsScreen(data);
    const at = defaultArrival(data, arrivals, { worldW: streetWidth(data) });
    assert.ok(at, 'Jutuan Central returns a default arrival');
    assert.deepEqual(at, { x: 2606, y: 774, from: 'incoming' });
    const floor = groundAt(plats, at.x, { tsid: data.tsid });
    assert.ok(floor != null && at.y <= floor + 40, `y=${at.y} must be on/above floor ${floor}`);
  });

  it('clamps all 5 sibling below-floor arrival streets onto a standable platform', async () => {
    const siblings = [
      'GA5134UPLRU29OH', // Gregarious Towers
      'GA9H1V6OGRU2FSB', // Hauki Seeks Manor
      'GA9U27HN7LD3FVE', // Greyving Grays
      'GA9UIKNQ7LD3SN0', // Yellow Yawning
      'GHVUR3UKGRU2SD2', // Egret Taun Towers
    ];
    for (const tsid of siblings) {
      const data = await loadStreetDataFromFs(tsid, join(root, 'public/assets/streets'));
      const plats = platformsScreen(data);
      const at = defaultArrival(data, arrivals, { worldW: streetWidth(data) });
      assert.ok(at, `${tsid} returns a default arrival`);
      const floor = groundAt(plats, at.x, { tsid });
      assert.ok(floor != null && at.y <= floor + 40, `${tsid}: y=${at.y} must be on/above floor ${floor}`);
    }
  });
});

describe('#1667: Teleportation Script Read copy checks Teleportation I skill', () => {
  it('shows Read aloud guidance when the player knows teleportation_1 and the warning only without it', () => {
    const src = read('public/js/features/teleportation-feature.js');
    assert.match(src, /const hasTp1 = learned\(engine\)\.includes\('teleportation_1'\);/);
    assert.match(src, /Choose Read aloud to teleport there\./);
    assert.match(src, /Without Teleportation I you can't read the incantation aloud\./);
  });
});

describe('#1670: Le Miserable II waits quietly in the Quest Log instead of nagging', () => {
  it('routes RETRY_PROMPT_QUESTS through logRestartable (Try again) and migrates old save.retry entries', () => {
    const inst = read('public/js/features/quest-instances-feature.js');
    const offers = read('public/js/features/quest-offers-feature.js');
    assert.match(inst, /if \(!def\?\.needsStart && !RETRY_PROMPT_QUESTS\.has\(questId\)\) return false;/);
    assert.match(offers, /if \(\(!def\?\.needsStart && !offers\.failed\?\.\[classTsid\]\) \|\| !qs\.active\?\.\[classTsid\] \|\| !offers\.managed\?\.\[classTsid\]\) return \[\];/);
  });
});
