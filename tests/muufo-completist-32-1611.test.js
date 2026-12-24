/**
 * #1611 + #1724 (Austin Option A 2026-12-22, reconciling #441 and #1611):
 * The three secret hidden floors (The lost floor in Tamila, The forgotten floor in Muufo, The
 * missing floor in Uralia) are excluded from Completist hub counting (exploration.js
 * HIDDEN_FLOOR_STREETS), while every non-secret street (drawn + ordinary off-map places like
 * Afar Cleft, Hakusan Heaps Towers/Basement, Symphonious Maximus) counts 1:1:
 *   - muufo_completist: 34 of 34
 *   - tamila_completist: 32 of 32
 *   - uralia_completist: 5 of 5
 * No player ever misses a Completist for a secret hidden floor, AND visiting an ordinary off-map
 * place like Afar Cleft can never unlock Tamila Completist while Awagni Walk is still unvisited.
 * Run: node --test tests/muufo-completist-32-1611.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createAchievementState, applyAchievementProgress, unlockAchievement, achievementConditionParts, achievementPartsNote,
} from '../public/js/achievements.js?v=d8d01c98';
import { loadContentCatalogsFromDir, getAchievementCatalog } from '../public/js/content-catalogs.js?v=86521b97';
import { applyStreetVisit, availableHubStreets, countsTowardHub, isNonCountingStreet, topUpCompletists } from '../public/js/exploration.js?v=a3d4c57f';
import { HIDDEN_FLOOR_TSIDS } from '../public/js/hidden-floors.js?v=f63cd83e';
import { ACHIEVEMENT_CONDITION_OVERRIDES } from '../tools/achievement-overrides.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const publicRoot = join(root, 'public');
const index = JSON.parse(readFileSync(join(publicRoot, 'assets/streets/index.json'), 'utf8')).streets;

before(async () => {
  await loadContentCatalogsFromDir(join(publicRoot, 'assets/content'));
});

const FORGOTTEN = 'GDOOSA8V29J24I3';
const LOST = 'GA9QUBPI49J2MOB';
const MISSING = 'GUV1CSSE49J2P2C';
const HIDDEN = {
  muufo_completist: ['97', 34, FORGOTTEN],
  tamila_completist: ['92', 32, LOST],
  uralia_completist: ['51', 5, MISSING],
};
const hubCondition = (def) => (def.conditions || []).find((c) => c.group === 'streets_visited_in_hub' && /^number_\d+$/.test(c.name));
const walk = (state, hub, streets) => streets.flatMap((tsid) => applyStreetVisit({ state, tsid, hubId: hub, indexStreets: index, apply: (c, n) => applyAchievementProgress(state, c, n) }));
const load = (state) => topUpCompletists({ state, catalog: getAchievementCatalog(), indexStreets: index, unlock: (id) => unlockAchievement(state, id, null) });

describe('#1611/#1724 Hidden-floor Completists: secret floors excluded, every other street required 1:1', () => {
  it('excludes all 3 hidden floors from isNonCountingStreet, countsTowardHub, and availableHubStreets', () => {
    const floorHubs = new Set(HIDDEN_FLOOR_TSIDS.map((t) => index[t.replace(/^L/, 'G')]?.hubId));
    assert.deepEqual([...floorHubs].sort(), ['51', '92', '97']);
    for (const [id, [hub, num, floorTsid]] of Object.entries(HIDDEN)) {
      assert.equal(isNonCountingStreet(floorTsid), true, `${floorTsid} is non-counting`);
      assert.equal(countsTowardHub(floorTsid, hub), false, `${floorTsid} does not count toward hub ${hub}`);
      const all = availableHubStreets(hub, index);
      assert.equal(all.includes(floorTsid), false, `${floorTsid} absent from availableHubStreets(${hub})`);
      assert.equal(all.length, num, `${id} available count`);
      const c = hubCondition(getAchievementCatalog()[id]);
      assert.equal(c.num, num, `${id} asks ${num}`);
      assert.ok(ACHIEVEMENT_CONDITION_OVERRIDES[id], `${id} override present`);
    }
  });

  it('parts list matches 1:1 (no "Any N of M" shortfall) for Muufo, Tamila, and Uralia', () => {
    for (const [id, [, num]] of Object.entries(HIDDEN)) {
      const parts = achievementConditionParts(hubCondition(getAchievementCatalog()[id]), null);
      assert.equal(parts.parts.length, num, `${id} parts length`);
      assert.equal(parts.any, 0, `${id} requires all ${num}`);
      assert.equal(achievementPartsNote(parts).startsWith('Any '), false, `${id} has no Any-N-of-M shortfall`);
    }
  });

  it('visiting every non-secret street (never the hidden floor) earns Muufo, Tamila, and Uralia Completists', () => {
    for (const [id, [hub, num, floorTsid]] of Object.entries(HIDDEN)) {
      const streets = availableHubStreets(hub, index);
      const state = createAchievementState();
      // Visiting the hidden floor + all but 1 counting street must NOT unlock early (#1724)
      walk(state, hub, [floorTsid, ...streets.slice(0, num - 1)]);
      assert.equal(state.unlocked.includes(id), false, `${id} must not unlock with 1 street missing`);
      const updates = walk(state, hub, streets.slice(num - 1));
      assert.ok(state.unlocked.includes(id), `${id} unlocks on last counting street`);
      assert.ok(updates.some((u) => u.classTsid === id && u.unlocked));

      // Existing save with all non-secret streets walked unlocks on load; earned badges stay
      const saved = createAchievementState();
      saved.groups[`streets_visited_in_hub_${hub}`] = streets.slice(0, num);
      saved.progress[id] = { progress: { [`number_${hub}`]: num } };
      load(saved);
      assert.ok(saved.unlocked.includes(id), `${id} on load`);
    }
  });

  it('previously earned badges stay unlocked on load', () => {
    const earned = createAchievementState();
    unlockAchievement(earned, 'tamila_completist', null);
    load(earned);
    assert.ok(earned.unlocked.includes('tamila_completist'));
  });
});
