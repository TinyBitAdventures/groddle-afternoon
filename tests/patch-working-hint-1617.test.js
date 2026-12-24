/**
 * #1617 part B: Patch Working keeps Tiny Speck's "Tend as many Patches" and gains a hint of ours on its card
 * (as Seeker of the Shiny's and The Unbearable Lightness of Bean's): tend Patches with a Hoe; digging Dirt
 * Piles (Loam only) won't find the Music Block.
 * Run: node --test tests/patch-working-hint-1617.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  PATCH_WORKING_HINT,
  PATCH_WORKING_QUEST,
  createPlot,
  performPlotVerb,
  resolveTendPackage,
} from '../public/js/patches.js?v=ed7482fa';
import { createToolConditionState } from '../public/js/tools.js?v=485be1b4';
import { eventCounters } from '../public/js/quest-offers.js?v=e2ee9eef';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const QUESTS = JSON.parse(read('public/assets/content/quests.json'));
const SA = ['soil_appreciation_1', 'soil_appreciation_2', 'soil_appreciation_3', 'soil_appreciation_4', 'soil_appreciation_5'];
const ctx = (inv, rng) => ({
  inv,
  pc: { energy: 100, mood: 50, xp: 0, imagination: 0, currants: 0 },
  skills: SA,
  upgrades: [],
  buffs: [],
  toolState: createToolConditionState(),
  now: 1000,
  rng,
});

describe('#1617 Patch Working hint', () => {
  it('the quest keeps Tiny Speck\'s words', () => {
    const def = QUESTS[PATCH_WORKING_QUEST];
    assert.equal(def.title, 'Patch Working');
    assert.match(def.desc, /^Tend as many <a href="event:item\|patch">Patches<\/a>/);
    assert.equal(def.requirements[0].name, 'patch_music_block');
  });

  it('the hint says tend Patches with a Hoe, and that digging Dirt Piles won\'t find one, in plain words', () => {
    for (const w of [/tend Patches/, /Hoe/, /Music Block/, /Digging Dirt Piles won't find one/]) assert.match(PATCH_WORKING_HINT, w);
    assert.doesNotMatch(PATCH_WORKING_HINT, /[–—]/);
  });

  it('what the hint says is what the game does: a Hoe tend can turn up a block that counts for the quest', () => {
    assert.equal(resolveTendPackage(SA).drop_class_id, 'soil_appreciation_large');
    const rolls = [0.01, 0.5]; // drop roll under 10%, table roll 50: musicblock_b_brown_02
    const r = performPlotVerb(createPlot('patch'), 'tend', ctx({ hoe: 1 }, () => rolls.shift() ?? 0.5));
    assert.equal(r.ok, true, r.msg);
    assert.ok(r.outputs.some((o) => o.classTsid.startsWith('musicblock_')));
    const ev = r.counters.find((c) => c.counter === 'skill_package_drop:patch');
    assert.ok(ev);
    assert.ok(eventCounters(ev.counter).some((c) => c.counter === 'patch_music_block'));
  });

  it('no Hoe, no tend', () => {
    const r = performPlotVerb(createPlot('patch'), 'tend', ctx({}, () => 0.01));
    assert.equal(r.ok, false);
  });

  it('a dug Dirt Pile counts nothing toward the quest (Patch Working counts only patch drops)', () => {
    assert.ok(!eventCounters('soil_dug:loam').some((c) => c.counter === 'patch_music_block'));
    assert.ok(!eventCounters('soil_dug:earth').some((c) => c.counter === 'patch_music_block'));
  });

  it('the quest card draws the hint while the quest is active (game.js drawQuestLogCard)', () => {
    const card = read('public/game.js');
    const start = card.indexOf('\nfunction drawQuestLogCard(');
    const fn = card.slice(start, card.indexOf('\n}\n', start));
    const drawn = /p\.active && p\.def\.classTsid === PATCH_WORKING_QUEST\) \{[\s\S]*?hint\.className = 'q-req q-hint';[\s\S]*?hint\.textContent = PATCH_WORKING_HINT;/;
    assert.ok(drawn.test(fn), 'drawQuestLogCard draws PATCH_WORKING_HINT as a q-hint row');
  });
});
