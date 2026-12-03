/**
 * #920 (Austin 2026-12-02): a "collect them all" badge (a group_count condition) lists every part
 * it counts, each done or not yet, from the labels the save holds (state.groups) and the parts the
 * game has (public/js/badge-parts-data.js, written by tools/badge-parts/build.mjs). Before, the
 * Badges window showed one "Furniture Made: 3 / 27" row and never which.
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import {
  achievementConditionParts,
  achievementPartsNote,
  applyAchievementProgress,
  createAchievementState,
  getAchievementProgress,
  seedAchievementNearCompletion,
} from '../public/js/achievements.js?v=147d0017';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=b4cdcc48';
import { BADGE_PART_BADGES, BADGE_PART_GROUPS } from '../public/js/badge-parts-data.js?v=d56699e9';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const GSJS = join(root, '..', 'glitch-GameServerJS');

before(async () => { await loadContentCatalogsFromDir(join(root, 'public', 'assets', 'content')); });

const partsOf = (state, badge) => getAchievementProgress(state, badge).conditions.map((c) => achievementConditionParts(c, state));

describe('#920 badge part lists', () => {
  it('Domestic Completist lists all 30 pieces, the made ones ticked, and says any 27 earn it', () => {
    const state = createAchievementState();
    for (const c of ['furniture_chair', 'furniture_bench', 'furniture_table']) applyAchievementProgress(state, `furniture_made:${c}`, 1);
    const [parts] = partsOf(state, 'domestic_completist');
    assert.ok(parts, 'Domestic Completist has a parts list');
    assert.equal(parts.parts.length, 30);
    assert.deepEqual(parts.parts.filter((p) => p.done).map((p) => p.name).sort(), ['Bench', 'Chair', 'Table']);
    assert.equal(parts.parts.find((p) => p.name === 'Sofa')?.done, false);
    assert.ok(parts.parts.some((p) => p.name === 'Rug'), 'the Loomer’s Rug counts too (loomer.js:314)');
    assert.equal(achievementPartsNote(parts), 'Any 27 of these 30 earn it.');
  });

  it('Fox Tourist names the ten preserve regions and ticks the one brushed in', () => {
    const state = createAchievementState();
    applyAchievementProgress(state, 'fox_hubs:brushed_in_121', 1);
    const [parts] = partsOf(state, 'fox_tourist');
    assert.equal(parts.parts.length, 10);
    assert.deepEqual(parts.parts.filter((p) => p.done).map((p) => p.name), ['Sura']);
    assert.equal(achievementPartsNote(parts), '', 'all ten are needed');
  });

  it('Curious George lists the four machines under each of its two conditions', () => {
    const state = createAchievementState();
    applyAchievementProgress(state, 'machines_assembled:woodworker', 1);
    const [built, apart] = partsOf(state, 'curious_george');
    assert.deepEqual(built.parts.filter((p) => p.done).map((p) => p.name), ['Woodworker']);
    assert.equal(apart.parts.length, 4);
    assert.equal(apart.done, 0);
  });

  it('the badge QA seed (achievementdemo) ticks as many parts as it counts', () => {
    const state = createAchievementState();
    seedAchievementNearCompletion(state, 'domestic_completist', 3);
    const [parts] = partsOf(state, 'domestic_completist');
    assert.equal(parts.done, 24);
  });

  it('serves the seventeen collect-them-all badges, never an open-ended or secret one', () => {
    assert.equal(BADGE_PART_BADGES.length, 17);
    for (const id of ['fox_tourist', 'domestic_completist', 'giant_lover', 'all_giant_emblems', 'member_of_hi_society', 'pumpkin_carver',
      'curious_george', 'better_homes_and_gardens', 'haraiva_completist', 'student_of_artifactology', 'qualified_artifactologist',
      'bead_threader', 'threader_of_renown', 'epic_hero', 'epic_poet', 'epic_urian', 'covered_in_epic_win']) {
      assert.ok(BADGE_PART_BADGES.includes(id), id);
    }
    const state = createAchievementState();
    for (const id of ['wanderer', 'chowhound', 'gumflapper', 'eleven_secret_locations', 'tower_secret_areas', 'interested_party']) {
      assert.deepEqual(partsOf(state, id), [null], `${id} gets no list`);
    }
    for (const [group, rows] of Object.entries(BADGE_PART_GROUPS)) {
      for (const [label, name] of rows) {
        assert.ok(label && name && !/[_:]/.test(name), `${group} ${label}: a player's name, ${name}`);
      }
    }
  });

  it('the parts data is current (tools/badge-parts/build.mjs --check)', { skip: !existsSync(GSJS) && 'needs ../glitch-GameServerJS' }, () => {
    execFileSync(process.execPath, [join(root, 'tools', 'badge-parts', 'build.mjs'), '--check'], { cwd: root, stdio: 'pipe' });
  });
});
