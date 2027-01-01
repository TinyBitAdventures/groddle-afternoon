/**
 * I1407: what you gather flies to the pack, and a Super Harvest's bonus shows 4 s later while it is in the
 * pack at once (js/gather-flight.js; GSJS createItemFromSource, createItemFromOffsetDelayed(.., 4000, ..)).
 * Run: node --test tests/i1407-gather-flight.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BONUS_DELAY_MS, BONUS_GAP_MS, bonusPoint, createBonusQueue, flyOrFloat, gatherPlan, gathers, nodeFlies } from '../public/js/gather-flight.js?v=f5e753a5';
import { ordinaryItems, runVerb } from '../public/content.js?v=7998862b';
import { createTrantState } from '../public/js/trants.js?v=b9577da7';

const pc = () => ({ energy: 300, mood: 40, imagination: 0, xp: 0 });
const plan = (classId, verb, r) => gatherPlan(classId, verb, r, ordinaryItems(r.effects));

describe('what flies', () => {
  it('animals, trees, gardens and rocks, nothing else', () => {
    for (const [c, v] of [['npc_piggy', 'nibble'], ['npc_chicken', 'squeeze'], ['npc_butterfly', 'milk'], ['trant_gas', 'harvest'], ['wood_tree', 'harvest'], ['garden_plot', 'harvest'], ['rock_metal_1', 'mine'], ['rock_sparkly_1', 'mine']]) assert.equal(gathers(c, v), true, c);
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

describe('W573: nodes fly their yield too, as pc.createItemFromSource did', () => {
  it('a mined rock flies its chunks, and a gem found beside them floats', () => {
    const r = { ok: true, rock: { chunkId: 'sparkly' }, effects: { items: { showy_sapphire: 1, sparkly: 3 } } };
    assert.deepEqual(plan('rock_sparkly_1', 'mine', r).item, { id: 'sparkly', n: 3 });
  });

  it('dirt, peat, ice, barnacles, jellisacs, paper and Snails; not a Dust Trap or a Salmon', () => {
    for (const c of ['dirt_pile', 'peat_1', 'ice_knob', 'mortar_barnacle', 'jellisac', 'paper_tree', 'npc_sloth']) assert.equal(nodeFlies(c), true, c);
    for (const c of ['dust_trap', 'npc_salmon', '', undefined]) assert.equal(nodeFlies(c), false, String(c));
  });

  it('flies from the node, and floats the words where it cannot', () => {
    const sprite = { parent: {} };
    const flew = [];
    const words = [];
    flyOrFloat({ flyToPack: (...a) => flew.push(a) }, [['earth', 4]], sprite, (...a) => words.push(a));
    assert.deepEqual([flew, words], [[['earth', 4, sprite]], []]);
    flyOrFloat({ flyToPack: () => null }, [['earth', 4], ['loam', 2]], sprite, (...a) => words.push(a));
    flyOrFloat({}, [['peat', 1]], null, (...a) => words.push(a));
    assert.deepEqual(words, [['earth', 4, 0], ['loam', 2, 1], ['peat', 1, 0]]);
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
