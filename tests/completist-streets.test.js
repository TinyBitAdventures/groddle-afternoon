/**
 * hunt1203 (Austin 2026-12-03, for secret hunters): every region's Completist badge lists its
 * streets, each ticked once seen, like the v0.91.0 badge part lists (#920). Only the streets the
 * game can load are listed (js/exploration.js availableHubStreets, the top-up rule: seeing every
 * one of them earns the badge), and the list says how many of the region map's streets the archive
 * lost. Naraka's seven are js/hell.js's (it counts that hub itself).
 *
 * Run: node --test tests/completist-streets.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  achievementConditionParts,
  achievementOutOfReach,
  achievementPartsNote,
  createAchievementState,
  getAchievementProgress,
  seedAchievementNearCompletion,
} from '../public/js/achievements.js?v=5a4b9e58';
import { getAchievementCatalog, loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=77ef8470';
import { applyStreetVisit, availableHubStreets } from '../public/js/exploration.js?v=bbcf343c';
import { HUB_MAP_STREETS } from '../public/js/hub-maps-data.js?v=ffe222f1';
import { NARAKA_STREETS } from '../public/js/hell.js?v=500c9a3c';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const INDEX = JSON.parse(readFileSync(join(root, 'public/assets/streets/index.json'), 'utf8')).streets;

before(async () => { await loadContentCatalogsFromDir(join(root, 'public', 'assets', 'content')); });

const partsOf = (state, badge) => getAchievementProgress(state, badge).conditions.map((c) => achievementConditionParts(c, state));
const visit = (state, tsid) => applyStreetVisit({ state, tsid, hubId: INDEX[tsid].hubId, indexStreets: INDEX, apply: () => [] });
const hubOfBadge = (def) => {
  const c = def.conditions[0];
  return /^number_(\d+)$/.exec(c.name)?.[1] || /^streets_visited_in_hub_(\d+)$/.exec(c.group)?.[1] || null;
};

describe('hunt1203: a Completist badge lists its region\'s streets', () => {
  it('Groddle Forest Completist: its 42 playable streets, ticked as seen, and the 12 the archive lost', () => {
    const state = createAchievementState();
    visit(state, 'GLI23FELDHD1O3C'); // Middle Valley Clearing
    const [parts] = partsOf(state, 'groddle_forest_completist');
    assert.ok(parts, 'a parts list');
    assert.equal(parts.parts.length, 42);
    assert.deepEqual(parts.parts.filter((p) => p.done).map((p) => p.name), ['Middle Valley Clearing']);
    assert.equal(parts.done, 1);
    assert.equal(parts.lost, 12);
    assert.equal(parts.short, 0, 'never "can\'t be earned yet": the top-up finishes it');
    assert.equal(achievementPartsNote(parts), 'The archive lost 12 other streets on this region\'s map, so seeing these 42 earns it.');
    assert.equal(parts.parts.find((p) => p.name === 'Forest Community Machine Room'), undefined, 'a machine room is no Completist street');
  });

  it('every Completist gets a list of exactly the streets that can be played, named', () => {
    const cat = getAchievementCatalog();
    const state = createAchievementState();
    const ids = Object.keys(cat).filter((id) => /_completist$/.test(id) && id !== 'domestic_completist');
    assert.equal(ids.length, 50); // Glitch's 49, and the Vortex of Random's (I815)
    for (const id of ids) {
      const hub = hubOfBadge(cat[id]);
      const [parts] = partsOf(state, id);
      assert.ok(parts, `${id} lists its streets`);
      const expected = hub === '40' ? NARAKA_STREETS.map((s) => s.tsid) : availableHubStreets(hub, INDEX);
      assert.deepEqual(parts.parts.map((p) => p.label).sort(), [...expected].sort(), id);
      for (const p of parts.parts) assert.ok(p.name && !/^G[A-Z0-9]{8,}$/.test(p.name) && !/—/.test(p.name), `${id}: ${p.name}`);
      // I815: the Vortex of Random's list holds a nameless stand-in of Tiny Speck's, which was never a street.
      const lost = (HUB_MAP_STREETS[hub] || []).filter((t) => !INDEX[t] && t !== 'GA9Q52R0V4F3VQ9').length;
      assert.equal(parts.lost, lost, `${id} lost`);
      assert.equal(achievementOutOfReach(cat[id]), false, `${id} can be earned`);
      if (!lost) assert.doesNotMatch(achievementPartsNote(parts), /archive/, `${id}: nothing lost, nothing said`);
    }
  });

  it('Haraiva (a group count) says what the archive lost too', () => {
    const [parts] = partsOf(createAchievementState(), 'haraiva_completist');
    assert.equal(parts.parts.length, 19);
    assert.equal(parts.lost, 2);
    assert.equal(achievementPartsNote(parts), 'The archive lost 2 other streets on this region\'s map, so seeing these 19 earns it.');
  });

  it('Naraka ticks from the streets walked (js/hell.js counts the hub, locations_visited remembers them)', () => {
    const state = createAchievementState();
    state.groups.locations_visited = ['GA5PPFP86NF2FOS', 'GA5PV4T79OE2AOA'];
    const [parts] = partsOf(state, 'naraka_completist');
    assert.equal(parts.parts.length, 7);
    assert.deepEqual(parts.parts.filter((p) => p.done).map((p) => p.name).sort(), ['Hell One', 'Mahatam Audarika']);
  });

  it('one lost street reads in the singular', () => {
    const [parts] = partsOf(createAchievementState(), 'andra_completist');
    assert.equal(parts.lost, 1);
    assert.match(achievementPartsNote(parts), /^The archive lost 1 other street on this region's map, so seeing these 27 earns it\.$/);
  });

  it('the badge QA seed ticks as many streets as it counts', () => {
    const state = createAchievementState();
    seedAchievementNearCompletion(state, 'groddle_heights_completist', 2);
    const [parts] = partsOf(state, 'groddle_heights_completist');
    assert.equal(parts.done, 20);
  });
});
