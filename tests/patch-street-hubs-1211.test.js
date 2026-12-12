/**
 * #1211 follow-up (Austin 2026-12-11): three of the 36 "And so it begins..." copies shipped with no hub
 * (hubId ""), so their Patch planted by hub 0 and refused every Seasoned Bean. Glitch's own location
 * objects (L<id>.xml game_object hubid="52") give them hub 52, as the other 33 copies have, which
 * plants as 56 (patches.js PLANT_HUB_ALIASES). build-street-names.mjs now gives a hubless copy its own
 * L*.xml hub when every other copy carries it. Abbasid Jail, Abbasid Walkway and Piano Party (hub 143,
 * Vortex of Random) keep refusing: patch.js can_plant_mappings names hub 143 for no tree, as Glitch.
 * Run: node --test tests/patch-street-hubs-1211.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { SEASONED_BEANS, canPlantBean, plantingHub } from '../public/js/patches.js?v=9a219d5b';
import { soilCountsForStreet } from '../public/js/features/patches-feature.js?v=e1da8d1f';
import { GAME_DIR, HAS_SERVER, serverPath } from '../tools/repos.mjs';

const INDEX = JSON.parse(readFileSync(join(GAME_DIR, 'public/assets/streets/index.json'), 'utf8')).streets;
const COPIES = ['GDOFNLU5E4D2GU8', 'GHF8VIHL8SD2L74', 'GHF9P0DP8SD2ARR'];
const VORTEX = { GA9R4OR505F3PSL: 'Abbasid Jail', GA9R3FG405F3B9P: 'Abbasid Walkway', GA96OS42D6F3M9P: 'Piano Party' };
const grows = (hub) => Object.keys(SEASONED_BEANS).filter((b) => canPlantBean(b, 'patch', String(hub)));

describe('every street with Patches plants by a hub', () => {
  it('the three hubless "And so it begins..." copies are hub 52 (The New Start), as their L*.xml and the other 33', () => {
    for (const t of COPIES) {
      assert.equal(INDEX[t].label, 'And so it begins...');
      assert.equal(INDEX[t].hubId, '52', t);
      assert.equal(INDEX[t].hubName, 'The New Start - May 2010', t);
      assert.equal(plantingHub(INDEX[t].hubId), 56);
      assert.ok(grows(56).length > 0, 'their Patch takes beans');
    }
    const all = Object.entries(INDEX).filter(([, m]) => m.label === 'And so it begins...');
    assert.equal(all.length, 36);
    assert.ok(all.every(([, m]) => m.hubId === '52'));
  });

  it('no street the game plants Patches on has hub 0 (the street index)', () => {
    const bad = [];
    for (const [t, m] of Object.entries(INDEX)) {
      const counts = soilCountsForStreet(t);
      if (!Object.values(counts).some((n) => n > 0)) continue;
      const hub = plantingHub(m.hubId);
      if (!Number.isFinite(hub) || hub === 0) bad.push(`${t} ${m.label}`);
    }
    assert.deepEqual(bad, []);
  });

  it('the server\'s shared streets with Patches: none with hub 0 (data/patches.json)', { skip: HAS_SERVER ? false : 'needs the server beside the game' }, () => {
    const streets = JSON.parse(readFileSync(serverPath('data', 'patches.json'), 'utf8')).streets;
    const bad = Object.entries(streets).filter(([, r]) => r.plots.length && !r.hub).map(([t]) => `${t} ${INDEX[t]?.label}`);
    assert.deepEqual(bad, []);
    for (const t of COPIES) assert.equal(streets[t].hub, 56, t);
  });

  it('hub 143 (Vortex of Random) still takes no bean, as Glitch: Abbasid Jail, Abbasid Walkway, Piano Party', () => {
    assert.deepEqual(grows(143), []);
    for (const [t, name] of Object.entries(VORTEX)) {
      assert.equal(INDEX[t].label, name);
      assert.equal(plantingHub(INDEX[t].hubId), 143, name);
    }
  });
});
