/**
 * #753 (Austin 2026-11-28, Groddle Calls 28 Nov, crafty): a Crafty Bot set down in the house reads only
 * the house (floor, cabinets, display boxes); in the pack it reads the pack, as Glitch's bot did
 * (npc_crafty_bot.js). The player saw red Missing lines for things in their pack. Glitch's rule stays;
 * ours: the job panel says where the bot looks ("Looking in your house" / "Looking in your pack").
 *
 * Run: node --test tests/r753-craftybot-looks-where.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as C from '../public/js/craftybot.js?v=f599007e';
import { craftybotFeature } from '../public/js/features/craftybot-feature.js?v=25887004';
import { homesFeature } from '../public/js/features/homes-feature.js?v=934908c3';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FEATURE = readFileSync(join(ROOT, 'public/js/features/craftybot-feature.js'), 'utf8');

const floor = (cls, n, x) => ({ id: `world-item-${cls}`, streetTsid: 'RH_HOME_INT', classTsid: cls, count: n, x, y: 620 });
const engine = {
  mode: 'solo', started: true, streetTsid: 'RH_HOME_INT',
  inv: { onion: 40, saffron: 22, awesome_pot: 1 },
  pc: { xp: 0, imagination: 0 }, toolState: {}, groundY: 620,
  droppedItems: { version: 1, nextId: 10, streets: { RH_HOME_INT: [floor('onion', 1, 300), floor('spice_mill', 1, 380)] } },
  learnedSkills: [], questState: { completed: [] }, unlockedAchievements: [], player: { x: 700, y: 620 },
  param: () => null, homeContext: () => ({ inHome: true, owned: true }),
  query: () => null, collect: () => [], save() {}, refreshPack() {}, refreshHomeScene() {}, droppedItemsChanged() {},
  redrawDroppedStacks() {}, setData() {}, toast() {}, pushActivity() {}, playSound() {}, floatText() {}, say() {},
};

before(() => {
  C.setCraftybotSpecs(JSON.parse(readFileSync(join(ROOT, 'public/assets/content/craftybot-specs.json'), 'utf8')).specs);
  homesFeature.restore({});
});

describe('#753 the Crafty Bot says where it looks', () => {
  it('Glitch\'s rule stays: set down it counts the house only, in the pack the pack only', () => {
    craftybotFeature.restore({ owned: true, where: 'interior', x: 700, clock: 1000 });
    const house = craftybotFeature._world(engine);
    assert.equal(house.count('onion'), 1);
    assert.equal(house.count('saffron'), 0);
    craftybotFeature.restore({ owned: true, where: 'pack', x: 700, clock: 1000 });
    const pack = craftybotFeature._world(engine);
    assert.equal(pack.count('onion'), 40);
    assert.equal(pack.count('saffron'), 22);
  });

  it('the line reads "Looking in your house" set down and "Looking in your pack" in the pack', () => {
    assert.equal(typeof C.craftybotSourceLine, 'function');
    assert.equal(C.craftybotSourceLine('interior').text, 'Looking in your house');
    assert.equal(C.craftybotSourceLine('pack').text, 'Looking in your pack');
    assert.match(C.craftybotSourceLine('interior').title, /floor.*cabinets.*display boxes.*not your pack/);
    for (const where of ['interior', 'pack']) {
      const { text, title } = C.craftybotSourceLine(where);
      assert.doesNotMatch(text + title, /—/, 'no em dashes in player text');
    }
  });

  it('the job panel shows the line over the queue and a job\'s Missing lines, from where the bot is now', () => {
    assert.match(FEATURE, /<p class="cb-where" data-cb-where hidden><\/p>/);
    const render = FEATURE.slice(FEATURE.indexOf('function renderPanel('), FEATURE.indexOf('function jobRow('));
    assert.match(render, /craftybotSourceLine\(bot\.where\)/);
    assert.match(render, /panelState\.view === 'jobs' \|\| panelState\.view === 'details'/);
    // Picking the bot up or setting it down redraws the panel (the line is part of what it shows).
    assert.match(FEATURE, /function panelKey[\s\S]*?bot\.where\]\);/);
  });
});
