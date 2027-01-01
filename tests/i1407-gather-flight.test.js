/**
 * I1407: what you gather flies to the pack, and a Super Harvest's bonus shows 4 s later while it is in the
 * pack at once (js/gather-flight.js; GSJS createItemFromSource, createItemFromOffsetDelayed(.., 4000, ..)).
 * Run: node --test tests/i1407-gather-flight.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BONUS_DELAY_MS, BONUS_GAP_MS, bonusPoint, createBonusQueue, gatherPlan, gathers } from '../public/js/gather-flight.js?v=5a90d3b8';
import { ordinaryItems, runVerb } from '../public/content.js?v=6182c662';
import { createTrantState } from '../public/js/trants.js?v=b9577da7';

const pc = () => ({ energy: 300, mood: 40, imagination: 0, xp: 0 });
const plan = (classId, verb, r) => gatherPlan(classId, verb, r, ordinaryItems(r.effects));

describe('what flies', () => {
  it('animals, trees and gardens, nothing else', () => {
    for (const [c, v] of [['npc_piggy', 'nibble'], ['npc_chicken', 'squeeze'], ['npc_butterfly', 'milk'], ['trant_gas', 'harvest'], ['wood_tree', 'harvest'], ['garden_plot', 'harvest']]) assert.equal(gathers(c, v), true, c);
    for (const [c, v] of [['npc_piggy', 'feed'], ['mineable_rock', 'mine'], ['garden_plot', 'plant'], ['dropped_item', 'pickup'], ['', '']]) assert.equal(gathers(c, v), false, c);
  });

  it('a plain harvest: one flight of exactly what the pack got', () => {
    const inv = {};
    const r = runVerb({ classId: 'trant_bubble', state: createTrantState('trant_bubble', { fruitCount: 20 }) }, 'harvest', { pc: pc(), inv, skills: { learned: [] }, rng: () => 0.9 });
    assert.deepEqual(plan('trant_bubble', 'harvest', r), { item: { id: 'plain_bubble', n: inv.plain_bubble }, bonus: null });
    assert.equal(r.effects.gatherLine, `Harvested ${inv.plain_bubble} Plain Bubbles.`);
  });

  it('a Super Harvest: the whole yield is in the pack at once, and the two flights add up to it', () => {
    const inv = {};
    const r = runVerb({ classId: 'trant_fruit', state: createTrantState('trant_fruit', { fruitCount: 20 }) }, 'harvest', { pc: pc(), inv, skills: { learned: ['arborology_1'] }, imaginationUpgrades: ['gardening_tree_super_harvest_1'], rng: () => 0 });
    assert.equal(r.harvest.superHarvest, true);
    const p = plan('trant_fruit', 'harvest', r);
    assert.equal(p.bonus.line, r.effects.superLine);
    assert.equal(p.item.n + p.bonus.n, inv.cherry);
  });

  it('a Piggy: the Meat flies, and a find beside it floats as before', () => {
    const r = { ok: true, animalKinship: { itemClassTsid: 'meat' }, effects: { items: { bacon: 1, meat: 2 } } };
    assert.deepEqual(plan('npc_piggy', 'nibble', r).item, { id: 'meat', n: 2 });
    assert.equal(plan('npc_piggy', 'nibble', { ...r, ok: false }), null);
    assert.equal(plan('npc_piggy', 'nibble', { ok: true, effects: { items: {} } }), null);
  });
});

describe('the bonus, later', () => {
  it('4 s after the harvest, and never two at once', () => {
    let t = 1000;
    const timers = [];
    const shown = [];
    const q = createBonusQueue({ show: (b) => shown.push(b.id), now: () => t, setTimer: (fn, ms) => timers.push([t + ms, fn]) });
    q.add({ id: 'a' });
    t += 200;
    q.add({ id: 'b' });
    assert.deepEqual(timers.map(([at]) => at), [1000 + BONUS_DELAY_MS, 1000 + BONUS_DELAY_MS + BONUS_GAP_MS]);
    t += 60000;
    q.add({ id: 'c' });
    assert.equal(timers[2][0], t + BONUS_DELAY_MS);
    timers.forEach(([, fn]) => fn());
    assert.deepEqual(shown, ['a', 'b', 'c'], 'each once');
  });

  it('beside the player, on the side with room', () => {
    assert.ok(bonusPoint({ x: 500, y: 0 }, 300, 1280).x > 500);
    assert.ok(bonusPoint({ x: 500, y: 0 }, 1200, 1280).x < 500);
  });

  it('game.js: the line is logged once, and the delayed part only draws and logs', () => {
    const src = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
    const queue = src.slice(src.indexOf('const harvestBonuses ='), src.indexOf('/** The HUD point a slug'));
    assert.match(queue, /logGain\(line\)/);
    assert.doesNotMatch(queue, /\binv\b|addItem|save/, 'nothing is granted late');
    assert.match(src, /if \(gathered\?\.bonus\) harvestBonuses\.add\([^\n]+\n\s+else if \(result\.ok && result\.effects\?\.superLine\) logGain/);
  });
});
