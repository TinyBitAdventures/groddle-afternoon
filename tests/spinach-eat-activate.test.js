/**
 * Spinach has both of its verbs (GameServerJS items/spinach.js): eat, the default one (sort_on 55,
 * include/food.js: energy like any food), and activate (sort_on 56: High Jumper for 7 seconds).
 * One Spinach does one of them.
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { BUFF_ITEM_CATALOG, PACK_BUFF_ITEMS, activateBuffItem, createBuffState, hasBuff, packOwnBuff } from '../public/js/buffs.js?v=b8ef5499';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=6d0bf013';
import { itemVerbsFeature } from '../public/js/features/item-verbs-feature.js?fresh=spinach';
import { consumeTakesCount } from '../public/js/eat-many.js?v=383b30bc';
import { getItemUseInfo, registerItemUse, useItem } from '../public/js/inventory.js?v=f2b875a0';
import { ROOK_WOODS_STREET_ID } from '../public/js/rook-woods.js?v=e735bcda';
import { stockUseVerb } from '../public/js/stock-use.js?v=e97ea224';
import { VERB_SORT_CLASS } from '../public/js/verb-sort-data.js?fresh=spinach';

const root = join(import.meta.dirname, '..');
const gsjs = join(root, '../glitch-GameServerJS/items');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');

before(async () => {
  await loadContentCatalogsFromDir(join(root, 'public/assets/content'));
  // The item's own row, as the game registers it at boot (js/making.js).
  const items = JSON.parse(readFileSync(join(root, 'public/assets/content/making-items.json'), 'utf8'));
  registerItemUse('spinach', (items.items || items).spinach.use);
});

describe('Spinach: Eat and Activate', () => {
  it("the pack's own use is Eat: 3 energy (base_cost 3 x energy_factor 1), a count allowed", () => {
    assert.equal(packOwnBuff('spinach'), null);
    const info = getItemUseInfo('spinach');
    assert.deepEqual([info.usable, info.kind, info.verb, info.effects.energy], [true, 'food', 'Eat', 3]);
    assert.equal(consumeTakesCount('spinach', info), true);
    assert.equal(stockUseVerb('spinach').id, 'eat');
  });

  it('Activate starts High Jumper, asked for by its verb', () => {
    assert.equal(packOwnBuff('spinach', 'activate').buffId, 'high_jumper');
    const row = PACK_BUFF_ITEMS.find((r) => r.classTsid === 'spinach');
    assert.deepEqual([row.verb, row.use, row.verbId], ['Activate', 'verb', 'activate']);
  });

  it('one Spinach gives the energy or the jump, never both', () => {
    const eaten = { inv: { spinach: 1 }, pc: { energy: 50, mood: 50 }, buffs: createBuffState() };
    useItem(eaten.inv, eaten.pc, 'spinach');
    assert.deepEqual([eaten.inv.spinach || 0, eaten.pc.energy, hasBuff(eaten.buffs, 'high_jumper', 1000)], [0, 53, false]);
    assert.equal(activateBuffItem(eaten.buffs, eaten.inv, eaten.pc, 'spinach', 1000).ok, false, 'none left to activate');

    const used = { inv: { spinach: 1 }, pc: { energy: 50, mood: 50 }, buffs: createBuffState() };
    assert.equal(activateBuffItem(used.buffs, used.inv, used.pc, 'spinach', 1000).ok, true);
    assert.deepEqual([used.inv.spinach || 0, used.pc.energy, hasBuff(used.buffs, 'high_jumper', 1000)], [0, 50, true]);
    assert.equal(useItem(used.inv, used.pc, 'spinach').ok, false, 'none left to eat');
  });

  it("the pack card's Activate runs its verb, greyed with the reason where Glitch refused it", () => {
    const calls = [];
    const engine = { inv: { spinach: 2 }, streetTsid: 'GIF', hasBuff: () => false, usePackItem: (...a) => calls.push(a) };
    const [verb] = itemVerbsFeature.packVerbs('spinach', engine);
    assert.deepEqual([verb.id, verb.label, verb.enabled], ['activate', 'Activate', true]);
    assert.equal(itemVerbsFeature.runPackVerb('spinach', 'activate', engine), true);
    assert.deepEqual(calls, [['spinach', 'activate']]);
    const rook = { ...engine, streetTsid: ROOK_WOODS_STREET_ID };
    const [off] = itemVerbsFeature.packVerbs('spinach', rook);
    assert.equal(off.enabled, false);
    assert.match(off.reason, /Rook/);
    assert.equal(itemVerbsFeature.packUseGate('spinach', rook, 'activate').ok, false);
    assert.equal(itemVerbsFeature.packUseGate('spinach', rook), null, 'eating is never refused for it');
    assert.deepEqual(itemVerbsFeature.packVerbs('spinach', { ...engine, inv: {} }), []);
  });

  it('Eat comes first: the source sorts Activate after it', () => {
    assert.equal(VERB_SORT_CLASS.spinach.activate, 56);
  });

  it('the game asks for the verb it runs', () => {
    assert.match(game, /const useGate = features\.query\('packUseGate', classTsid, engine, verbId\);/);
    assert.match(game, /const buffInfo = packOwnBuff\(classTsid, verbId\);/);
    assert.match(game, /const buff = packOwnBuff\(classTsid\);/);
    assert.match(game, /usePackItem: \(classTsid, verbId = ''\) => usePackItem\(classTsid, 1, null, verbId\),/);
  });
});

describe('no other buff item hides an Eat it had', { skip: !existsSync(gsjs) && 'no GameServerJS checkout' }, () => {
  it('the herbs hide it in the source, the Essences have none', () => {
    const files = new Set(readdirSync(gsjs));
    const both = Object.entries(BUFF_ITEM_CATALOG).filter(([cls]) => {
      if (!files.has(`${cls}.js`)) return false;
      const src = readFileSync(join(gsjs, `${cls}.js`), 'utf8');
      // include/food.js 8-11: food_eat_conditions gives a herb no Eat.
      return /\nverbs\.eat = \{/.test(src) && !/this\.is_herb = 1|"herb_base"/.test(src);
    });
    assert.deepEqual(both.map(([cls]) => cls), ['spinach']);
    for (const [cls, item] of both) assert.ok(item.sideVerb, cls);
  });
});
