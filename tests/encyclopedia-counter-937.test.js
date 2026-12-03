/**
 * #937: the Mini Me, Mini You! encyclopedia page read "x7 Chick Cubimal" under its one step, so a player looked for
 * seven Chicks, and it never said who takes which cubimal. The Chick is only the picture Tiny Speck's quest log drew
 * beside a counter step (quests/mini_me_mini_you.js r471 class_id npc_cubimal_chick, type counter): the step counts
 * any 7 different cubimals given to the characters they depict (street_spirit.js hasCubimal 880-919). Butlers take
 * none, as in Glitch (bag_butler.js has no hasCubimal), and the remake keeps that (Austin 2026-12-03).
 * R35: other counter steps showed the same kind of picture as if it were the thing to collect (Harvest 50 Potatoes
 * under a Potato Seed, Mine 15 times under x15 Pick, Make an Icon of your choice under an Icon of Friendly).
 * Run: node --test tests/encyclopedia-counter-937.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { CUBIMAL_LIKENESS } from '../public/js/features/quest-verbs-feature.js?v=dae1f2ec';

const ROOT = join(import.meta.dirname, '..');
const page = (id) => readFileSync(join(ROOT, 'public/encyclopedia/quests', id, 'index.html'), 'utf8');
/** The page's Steps list, as text with each tile's count kept ("×7 Butterfly"). */
const steps = (id) => {
  const html = page(id);
  const at = html.indexOf('ency-step-title');
  const list = html.slice(at, html.indexOf('</ol>', at));
  return list.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
};
/** The page's "Things it involves" tiles. */
const involves = (id) => {
  const html = page(id);
  const at = html.indexOf('Things it involves');
  return at < 0 ? '' : html.slice(at, html.indexOf('</ul>', at)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
};

describe('#937 Mini Me, Mini You!', () => {
  it('drops the x7 Chick Cubimal Tiny Speck\'s counter picture put under the step', () => {
    assert.doesNotMatch(steps('mini_me_mini_you'), /×\s*7\s+Chick Cubimal/);
    assert.doesNotMatch(involves('mini_me_mini_you'), /Chick Cubimal/);
  });

  it('lists which characters take which cubimal', () => {
    const text = steps('mini_me_mini_you');
    assert.match(text, /Any 7 different cubimals count, each given to the character it looks like/);
    assert.match(text, /Piggy Cubimal : give it to Piggy/);
    assert.match(text, /JuJu Cubimal : give it to Black Juju, Green Juju, Red Juju or Yellow Juju/);
    assert.match(text, /Firebog Street Spirit Cubimal : give it to a Firebog Street Spirit/);
    // One line per cubimal the characters take.
    const kinds = new Set(Object.values(CUBIMAL_LIKENESS)).size;
    assert.equal((text.match(/: give it to /g) || []).length, kinds);
  });

  it('says a Butler takes none, as in Glitch', () => {
    assert.ok(!Object.keys(CUBIMAL_LIKENESS).includes('bag_butler'));
    assert.match(steps('mini_me_mini_you'), /A Butler takes none\./);
  });
});

describe('#937 (R35) other counter steps fed by the same quest log pictures', () => {
  it('a picture the step does not name is not shown as a thing to collect', () => {
    assert.doesNotMatch(steps('croppery_harvest_and_sell_at_auction'), /Seed/, 'Harvest 50 Potatoes, not Potato Seeds');
    assert.doesNotMatch(steps('mining_mine_in_time_period'), /×\s*15\s+Pick/);
    assert.doesNotMatch(steps('create_giant_icon'), /Icon of Friendly/, 'an Icon of your choice');
    assert.doesNotMatch(steps('donate_1000_favor_every_giant_one_day'), /×\s*1,000\s+Emblem/, '1,000 favor, not 1,000 emblems');
    assert.doesNotMatch(steps('meditativearts_meditate_for_time_period'), /×\s*60/, '60 seconds, not 60 Focusing Orbs');
  });

  it('a picture the step names keeps its count', () => {
    assert.match(steps('animalkinship_massage_butterflies'), /×7 Butterfly/);
    assert.match(steps('animalkinship_nibble_meat'), /×13 Meat/);
    assert.match(steps('refining_grind_ore_to_elements'), /×50 Red Element/);
  });
});
