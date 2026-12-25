/**
 * I788, I790, I791 (Austin 2026-12-25): the meditation count, a shrine's Emblem offer, Pooped's sign.
 * Run: node --test tests/four-ideas-w136.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { MEDITATE_TOGETHER, MEDITATE_TOGETHER_QUEST, MP_QUEST_COUNTERS, meditateTogetherSign } from '../public/js/quests-mp.js?v=8b71bb8c';
import { POOPED_SIGN, poopedSign } from '../public/js/hell.js?v=ffd50723';

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
const DASH = /[—–]/;

describe('I788: how many are meditating', () => {
  it('counts you, and says how many the quest still wants', () => {
    assert.equal(MEDITATE_TOGETHER, 10);
    assert.deepEqual(meditateTogetherSign(6), { title: '7 of 11 meditating', line: '4 more for your quest' });
    assert.deepEqual(meditateTogetherSign(0), { title: '1 of 11 meditating', line: '10 more for your quest' });
    assert.deepEqual(meditateTogetherSign(undefined), meditateTogetherSign(0));
  });
  it('says so once there were enough, even when some have left since', () => {
    assert.deepEqual(meditateTogetherSign(10, 10), { title: '11 meditating', line: 'Enough for your quest!' });
    assert.deepEqual(meditateTogetherSign(7, 10), { title: '8 meditating', line: 'Enough for your quest!' });
  });
  it('reads the quest and the counter the catalogue has', () => {
    const q = JSON.parse(read('assets/content/quests.json'));
    const find = (o) => { if (!o || typeof o !== 'object') return null; if (o[MEDITATE_TOGETHER_QUEST]) return o[MEDITATE_TOGETHER_QUEST]; for (const v of Object.values(o)) { if (v?.classTsid === MEDITATE_TOGETHER_QUEST) return v; } for (const v of Object.values(o)) { const r = Array.isArray(v) || Object.keys(v || {}).length > 50 ? find(v) : null; if (r) return r; } return null; };
    assert.match(JSON.stringify(find(q)), new RegExp(`"${MP_QUEST_COUNTERS.meditateTen}"`));
  });
});

describe('I791: Pooped says what it means', () => {
  it('only Pooped and Super Pooped have words; food is no help to Super Pooped', () => {
    assert.equal(poopedSign('pooped'), 'No more croaking today. Eat something');
    assert.equal(poopedSign('super_pooped'), 'No more croaking today');
    for (const k of ['purple_flower', 'lead', '', undefined]) assert.equal(poopedSign(k), '');
    assert.doesNotMatch(JSON.stringify(POOPED_SIGN), DASH);
  });
});

describe('I790: what an Emblem buys, at its shrine', () => {
  const game = read('game.js');
  const box = game.slice(game.indexOf('function renderShrineLearnFaster('), game.indexOf('function confirmShrineFavorSpend('));
  it('asks with the Emblem\'s own question, only for one you hold that would speed a study', () => {
    assert.match(box, /countItem\(inv, `emblem_\$\{giantId\}`\) > 0/);
    assert.match(box, /quote\.mode === 'speed'/);
    assert.match(box, /confirmEmblemSpend\(`emblem_\$\{giantId\}`, /);
    assert.doesNotMatch(box, /performEmblemSpend|spendEmblemOnStudy/);
    assert.doesNotMatch(box.replace(/\/\/.*$/gm, ''), DASH);
  });
});
