/**
 * calls1203 (Austin 2026-12-02, card epic): Epic Poet, Epic Urian and Covered in Epic Win ask for 3, 7
 * and 13 completed epics, but only 2 epics exist (inc_data_feats_prod.js epic_id, as in Glitch's
 * archive), so nobody can earn them. #920's part lists showed them as if they could be: "0 / 3" over a
 * list of two. They stay shown (hiding them would change the badge list players compare with Glitch),
 * marked "Can't be earned yet" in the game's Badges window and on their encyclopedia pages.
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CANT_EARN_YET_TEXT,
  achievementConditionParts,
  achievementOutOfReach,
  achievementPartsNote,
  browseAchievementLog,
  createAchievementState,
} from '../public/js/achievements.js?v=147d0017';
import { getAchievementCatalog, loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=b4cdcc48';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe("calls1203: the epic badges nobody can earn yet are shown, marked", () => {
  before(async () => { await loadContentCatalogsFromDir(join(root, 'public', 'assets', 'content')); });

  it('Epic Poet, Epic Urian and Covered in Epic Win are out of reach; Epic Hero and the rest are not', () => {
    const cat = getAchievementCatalog();
    assert.deepEqual(Object.keys(cat).filter((id) => achievementOutOfReach(cat[id])).sort(), ['covered_in_epic_win', 'epic_poet', 'epic_urian']);
    assert.equal(CANT_EARN_YET_TEXT, "Can't be earned yet");
  });

  it('the part list says why under the two epics there are', () => {
    const cat = getAchievementCatalog();
    const parts = achievementConditionParts(cat.epic_urian.conditions[0], createAchievementState());
    assert.equal(parts.parts.length, 2);
    assert.equal(achievementPartsNote(parts), "Can't be earned yet: it needs 7 of these, and only 2 are in the game.");
    assert.equal(achievementPartsNote(achievementConditionParts(cat.epic_hero.conditions[0], createAchievementState())), 'Any 1 of these 2 earn it.', 'Epic Hero: one epic, earnable');
  });

  it('they stay in the Badges window, never hidden', () => {
    const rows = browseAchievementLog(createAchievementState(), { query: 'epic' });
    for (const id of ['epic_poet', 'epic_urian', 'covered_in_epic_win']) assert.ok(rows.some((r) => (r.def?.classTsid || r.classTsid) === id), id);
  });

  it('the badge card is marked (game.js drawAchieveCards)', () => {
    const game = read('public/game.js');
    assert.match(game, /const outOfReach = !row\.redacted && !row\.unlocked && achievementOutOfReach\(row\.def\);/);
    assert.match(game, /label\.textContent = CANT_EARN_YET_TEXT;/);
  });

  it('their encyclopedia pages and tiles say so; Epic Hero\'s still says it can be earned', () => {
    assert.match(read('public/encyclopedia/achievements/epic_poet/index.html'), /<span class="pill st-missing">Can’t be earned yet<\/span>[\s\S]*Can’t be earned yet: it needs 3 epics, and only 2 are in the game\./);
    assert.match(read('public/encyclopedia/achievements/covered_in_epic_win/index.html'), /it needs 13 epics, and only 2 are in the game/);
    const hero = read('public/encyclopedia/achievements/epic_hero/index.html');
    assert.doesNotMatch(hero, /Can’t be earned/);
    assert.match(hero, /You can earn this achievement in the remake\./);
    const index = read('public/encyclopedia/achievements/index.html');
    assert.match(index, /href="[^"]*achievements\/epic_urian\/"[\s\S]{0,600}?Can’t be earned yet/);
  });
});
