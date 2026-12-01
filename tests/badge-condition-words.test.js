/**
 * #863 (root R65): a badge's progress row never shows a counter key, an id or code.
 *
 * Johnny Anyseed and Whiz-Bang Plantifier watch group_sum `VERB:plant`, whose condition name is
 * only its id ("182"); the row read "VERB:Plant: 13 / 37". Every row now takes its words from
 * public/js/achievement-words.js (or the item's name), and this test renders every condition in
 * the catalog: a row that would fall back to "Progress", or that shows a key, fails.
 * Run: node --test tests/badge-condition-words.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  achievementConditionLabel,
  achievementConditionText,
  achievementConditionWordKey,
  isPlayerWords,
} from '../public/js/achievements.js?v=ae427c3a';
import { ACHIEVEMENT_CONDITION_WORDS } from '../public/js/achievement-words.js?v=e7e0ed7d';
import { ITEM_CATALOG } from '../public/js/inventory.js?v=3be7988a';
import { getAchievementCatalog, loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=b4cdcc48';

const publicRoot = join(dirname(fileURLToPath(import.meta.url)), '../public');

before(async () => {
  await loadContentCatalogsFromDir(join(publicRoot, 'assets/content'));
});

// The row as the Badges window builds it (game.js renderAchievePanel), without the counts.
const row = (c, itemLabel = ITEM_CATALOG[c.name]?.label || '') =>
  achievementConditionText({ ...c, current: 0 }, itemLabel).replace(/: [\d.,]+ \/ [\d.,]+$/, '');

function everyCondition() {
  const out = [];
  for (const [id, def] of Object.entries(getAchievementCatalog())) {
    for (const c of def.conditions || []) out.push({ id, c });
  }
  return out;
}

describe('#863 badge progress rows', () => {
  it('Johnny Anyseed and Whiz-Bang Plantifier read like Basic Bean-Grower', () => {
    const cat = getAchievementCatalog();
    assert.equal(row(cat.basic_beangrower.conditions[0]), 'Beans Planted');
    assert.equal(row(cat.johnny_anyseed.conditions[0]), 'Beans Planted');
    assert.equal(row(cat.whizbang_plantifier.conditions[0]), 'Beans Planted');
    assert.equal(row(cat.mulcher.conditions[0]), 'Weedy Patches Tended');
    assert.equal(row(cat.lanternerer.conditions[1]), 'Lanterns Lit');
    assert.equal(row(cat.giant_lover.conditions[0]), 'Giants with an Icon');
    assert.equal(row(cat.order_of_the_seventh_seal.conditions[0]), 'Feats as a Top Contributor');
    assert.equal(row(cat.healthy_img_turnover.conditions[0]), 'Days with a 503 iMG Stipend');
  });

  it('no condition in the catalog shows a key, an id, a colon or an underscore', () => {
    const bad = [];
    for (const { id, c } of everyCondition()) {
      // With the item's name as the game passes it, and with none (an item not registered yet).
      for (const l of [row(c), row(c, '')]) {
        if (!isPlayerWords(l) || /\b[A-Z]{3,}\b/.test(l.replace(/\biMG\b/g, ''))) bad.push(`${id}: ${l}`);
      }
    }
    assert.deepEqual(bad, []);
  });

  it('every catalog condition has written words: none falls back to "Progress"', () => {
    const missing = everyCondition()
      .filter(({ c }) => achievementConditionLabel(c, '') === 'Progress')
      .map(({ id, c }) => `${id}: ${achievementConditionWordKey(c)}`);
    assert.deepEqual(missing, []);
  });

  it('a row never repeats its counter key in title case', () => {
    const titled = (s) => s.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
    const bad = [];
    for (const { id, c } of everyCondition()) {
      const l = row(c, '');
      for (const raw of [c.group, `${c.group}:${c.name}`]) {
        if (raw && raw.includes(':') && l === titled(raw)) bad.push(`${id}: ${l}`);
      }
    }
    assert.deepEqual(bad, []);
  });

  it('the words table holds only player words, and only for conditions the catalog has', () => {
    const used = new Set(everyCondition().map(({ c }) => achievementConditionWordKey(c)));
    for (const [key, words] of Object.entries(ACHIEVEMENT_CONDITION_WORDS)) {
      assert.ok(isPlayerWords(words), `${key}: ${words}`);
      assert.ok(used.has(key), `${key} matches no badge condition`);
    }
  });

  it('a condition with no written words reads "Progress", never its key', () => {
    assert.equal(achievementConditionLabel({ type: 'counter', group: 'made_up_group', name: 'made_up_name' }), 'Progress');
    assert.equal(achievementConditionLabel({ type: 'group_sum', group: 'VERB:made_up', id: '9', name: '9' }), 'Progress');
    assert.equal(achievementConditionLabel({ name: 'trant_bubble', desc: 'trant_bubble' }, 'trant_bubble'), 'Progress');
    assert.equal(achievementConditionLabel({ name: 'awesome_pot' }, 'Awesome Pot'), 'Awesome Pot');
  });
});
