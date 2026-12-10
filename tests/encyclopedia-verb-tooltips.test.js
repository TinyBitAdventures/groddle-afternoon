/**
 * Encyclopedia review (2026-12-10, B5): verb tooltips printed the original's unfilled values
 * ("Help this … escape the effects of The Rook. Costs … energy") and food's eat verbs showed no
 * words at all. Now the thing's name and the food's energy are filled in (items/include/food.js
 * food_eat_tooltip), a sentence with a value the page can't know is left out, and a verb with no
 * tooltip shows its name alone.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fillTooltip, foodEatTooltip } from '../tools/encyclopedia/parts.mjs';

const ency = join(import.meta.dirname, '..', 'public', 'encyclopedia');
const page = (rel) => readFileSync(join(ency, rel, 'index.html'), 'utf8');

describe('encyclopedia: verb tooltips', () => {
  it('fills the name, leaves out sentences with values it cannot know', () => {
    assert.equal(fillTooltip('Help this $itemclass escape the effects of The Rook. Costs $energy_cost energy', { name: 'Piggy' }), 'Help this Piggy escape the effects of The Rook.');
    assert.equal(fillTooltip('Or, drag food to $itemclass', { name: 'Piggy' }), 'Or, drag food to the Piggy');
    assert.equal(fillTooltip('The full repair takes $total_energy energy and $time seconds'), '');
    assert.equal(fillTooltip('Gives $energy energy. Grants a buff', { vars: { energy: 12 } }), 'Gives 12 energy. Grants a buff');
    assert.equal(foodEatTooltip('eat', 5), 'Eating gives 5 energy');
    assert.equal(foodEatTooltip('eat_bonus_img', 5), 'Eating gives 5 energy and 3 iMG');
    assert.equal(foodEatTooltip('lick', 5), null);
  });

  it('the Piggy and the Apple read in full', () => {
    const piggy = page('animals/npc_piggy');
    assert.match(piggy, /<dt>revive<\/dt><dd>Help this Piggy escape the effects of The Rook\.<\/dd>/);
    assert.match(piggy, /<dt>feed<\/dt><dd>Or, drag food to the Piggy<\/dd>/);
    assert.match(piggy, /<dt>pet<\/dt><dd>Make it feel better\.<\/dd>/);
    const apple = page('items/apple');
    assert.match(apple, /<dt>eat<\/dt><dd>Eating gives 5 energy<\/dd>/);
    assert.match(apple, /<dt>Eat • Super Bonus iMG<\/dt><dd>Eating gives 5 energy and 3 iMG<\/dd>/);
  });

  it('no page prints an unfilled value or an empty tooltip', () => {
    const bad = [];
    for (const s of readdirSync(ency)) {
      const dir = join(ency, s);
      let ids;
      try { ids = readdirSync(dir); } catch { continue; }
      for (const id of ids) {
        const f = join(dir, id, 'index.html');
        if (!existsSync(f)) continue;
        const html = readFileSync(f, 'utf8');
        const verbs = /<dl class="cat-verbs">([\s\S]*?)<\/dl>/.exec(html)?.[1] || '';
        if (/<dd>[^<]*…|<dd><\/dd>|\$[a-z_]+/.test(verbs)) bad.push(`${s}/${id}`);
      }
    }
    assert.deepEqual(bad, []);
  });
});
