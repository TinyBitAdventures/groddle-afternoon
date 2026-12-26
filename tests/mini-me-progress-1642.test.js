/**
 * #1642 (flask): Mini Me, Mini You's card names the cubimals you have given and folds away the ones a
 * character still takes. Glitch's log showed only the count, so a player could not tell "no one takes
 * this one" from "I already gave it".
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { CUBIMAL_LIKENESS, CUBIMAL_QUEST, cubimalGiftProgress, questVerbsFeature } from '../public/js/features/quest-verbs-feature.js?v=89059c3e';
import { itemName } from '../public/js/item-names.js?v=02574403';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('#1642 Mini Me, Mini You shows what you have given', () => {
  it('splits every cubimal a character takes into given and not yet, from the save', () => {
    const takers = new Set(Object.values(CUBIMAL_LIKENESS));
    questVerbsFeature.restore({ given: ['npc_cubimal_piggy', 'npc_cubimal_juju', 'npc_cubimal_not_a_taker'] });
    try {
      const { given, left } = cubimalGiftProgress();
      assert.deepEqual(new Set(given), new Set(['npc_cubimal_piggy', 'npc_cubimal_juju']), 'only cubimals someone takes');
      assert.equal(given.length + left.length, takers.size, 'every taker once (the four JuJus share one cubimal)');
      assert.ok(!left.includes('npc_cubimal_piggy'));
      for (const c of left) assert.ok(takers.has(c));
    } finally {
      questVerbsFeature.restore({});
    }
    assert.equal(cubimalGiftProgress().given.length, 0);
  });

  it('every cubimal on the card has its name', () => {
    for (const c of new Set(Object.values(CUBIMAL_LIKENESS))) assert.match(itemName(c), / Cubimal$/, c);
  });

  it('the quest card draws the two lines, under the quest\'s own step', () => {
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /import \{ CUBIMAL_QUEST, cubimalGiftProgress \} from '\.\/js\/features\/quest-verbs-feature\.js/);
    assert.match(game, /if \(p\.active && p\.def\.classTsid === CUBIMAL_QUEST\) \{\s*const \{ given, left \} = cubimalGiftProgress\(\);/);
    assert.match(game, /line\.textContent = given\.length \? `Given: \$\{names\(given\)\}` : 'Given: none yet';/);
    assert.match(game, /summary\.textContent = `Not given yet \(\$\{left\.length\}\)`;/);
    assert.equal(CUBIMAL_QUEST, 'mini_me_mini_you');
  });
});
