/**
 * I815 (Austin 2026-12-29): a Completist badge for the Vortex of Random (hub 143), which Glitch never had
 * (no achievements/*_completist.js counts number_143). It works as the other regions' do.
 * Remake: js/vortex-completist.js, tools/achievement-overrides.mjs, js/exploration.js, js/badge-parts-data.js.
 * Run: node --test tests/vortex-completist-i815.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { achievementConditionParts, achievementPartsNote, applyAchievementProgress, completistHubOf, createAchievementState, getAchievementProgress, unlockAchievement } from '../public/js/achievements.js?v=1de7e184';
import { getAchievementCatalog, loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=d68f2301';
import { applyStreetVisit, availableHubStreets, topUpCompletists } from '../public/js/exploration.js?v=c8a72fc5';
import { imageSize } from '../tools/image-size.mjs';
import { VORTEX_BADGES, VORTEX_COMPLETIST, VORTEX_HUB } from '../public/js/vortex-completist.js?v=af6dfa3b';

const pub = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const INDEX = JSON.parse(readFileSync(join(pub, 'assets/streets/index.json'), 'utf8')).streets;
const NAMELESS = 'GA9Q52R0V4F3VQ9'; // "main street for hub 143", inc_data_maps_prod.js 17858
const STREETS = availableHubStreets(VORTEX_HUB, INDEX);

before(async () => { await loadContentCatalogsFromDir(join(pub, 'assets/content')); });

const walk = (state, streets, index = INDEX) => streets.flatMap((tsid) => applyStreetVisit({ state, tsid, hubId: VORTEX_HUB, indexStreets: index, apply: (c, n) => applyAchievementProgress(state, c, n) }));
const load = (state, index = INDEX) => topUpCompletists({ state, catalog: getAchievementCatalog(), indexStreets: index, unlock: (id) => unlockAchievement(state, id, null) });
const earned = (state) => state.unlocked.includes(VORTEX_COMPLETIST);

describe('I815: the Vortex of Random Completist', () => {
  it('is in the badge list as the module writes it, and counts the 22 streets that can be walked', () => {
    const def = getAchievementCatalog()[VORTEX_COMPLETIST];
    assert.deepEqual(def, JSON.parse(JSON.stringify(VORTEX_BADGES[VORTEX_COMPLETIST])));
    assert.equal(completistHubOf(def.conditions[0]), VORTEX_HUB);
    assert.equal(STREETS.length, 22);
    assert.equal(def.conditions[0].num, 22);
    assert.equal(STREETS.includes(NAMELESS), false);
    assert.doesNotMatch(`${def.name} ${def.desc} ${def.statusText}`, /glitch|[–—]/i);
  });
  it('lists every street by name, with none said to be lost', () => {
    const state = createAchievementState();
    walk(state, STREETS.slice(0, 9));
    const [parts] = getAchievementProgress(state, VORTEX_COMPLETIST).conditions.map((c) => achievementConditionParts(c, state));
    assert.equal(parts.parts.length, 22);
    assert.equal(parts.done, 9);
    assert.equal(achievementPartsNote(parts), '');
    assert.ok(parts.parts.every((p) => p.name && !/^G[A-Z0-9]{8,}$/.test(p.name)));
  });
  it('is earned on the last street and not before; the same street twice counts once', () => {
    const state = createAchievementState();
    walk(state, [...STREETS.slice(0, 21), ...STREETS.slice(0, 21)]);
    assert.equal(earned(state), false);
    walk(state, STREETS.slice(21));
    assert.ok(earned(state));
    assert.deepEqual(load(state), [], 'not a second time on load');
  });
  it('streets seen before the badge existed count when the game loads', () => {
    const some = createAchievementState();
    some.groups[`streets_visited_in_hub_${VORTEX_HUB}`] = STREETS.slice(0, 5);
    load(some);
    assert.equal(some.progress[VORTEX_COMPLETIST].progress.number_143, 5);
    const all = createAchievementState();
    all.groups[`streets_visited_in_hub_${VORTEX_HUB}`] = STREETS.slice();
    const rows = load(all);
    assert.ok(earned(all));
    assert.ok(rows.some((r) => r.classTsid === VORTEX_COMPLETIST && r.unlocked));
  });
  it('a street that closes for good is passed over, as in the other regions', () => {
    const index = { ...INDEX };
    delete index[STREETS[3]];
    const open = STREETS.filter((t) => t !== STREETS[3]);
    const state = createAchievementState();
    walk(state, open.slice(0, 20), index);
    assert.equal(earned(state), false);
    walk(state, open.slice(20), index);
    assert.ok(earned(state));
  });
  it('pays what the Completists of regions its size pay', () => {
    const cat = getAchievementCatalog();
    for (const id of ['balzare_completist', 'cauda_completist', 'fenneq_completist', 'nottis_completist']) assert.deepEqual(cat[id].rewards, cat[VORTEX_COMPLETIST].rewards, id);
    const pc = { level: 8, xp: 0, currants: 0 };
    assert.equal(unlockAchievement(createAchievementState(), VORTEX_COMPLETIST, pc).rewards.xp, 300, 'times level / 4 past level 4');
  });
  it('has its picture', () => {
    const row = JSON.parse(readFileSync(join(pub, 'assets/content/badge-icons-generated.json'), 'utf8'))[VORTEX_COMPLETIST];
    const size = imageSize(readFileSync(join(pub, row.path)));
    assert.deepEqual([size.w, size.h, size.format], [180, 180, 'webp']);
  });
});
