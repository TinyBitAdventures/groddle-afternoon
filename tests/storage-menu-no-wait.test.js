/**
 * A row picked in a storage box's menu waited 800 ms (js/action-timing.js's default for a verb it does
 * not know) before its window opened. Glitch sent the verb as the row was picked (InteractionMenuController.as,
 * TSFrontController.as doVerb 674-689); bag_furniture_sdb.js and bag_furniture_cabinet.js play nothing first.
 *
 * Run: node --test tests/storage-menu-no-wait.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { actionDurationFor } from '../public/js/action-timing.js?v=3dff5dbb';
import { cabinetVerbs, sdbVerbs } from '../public/js/home-storage.js?v=75a53827';
import { saleVerbs } from '../public/js/home-street-mp.js?v=da081497';

const read = (p) => readFileSync(join(import.meta.dirname, '../public', p), 'utf8');

describe('a storage box answers at once', () => {
  it('its class is the one the feature registers', () => {
    assert.match(read('js/features/home-storage-feature.js'), /const CLASS_STORAGE = 'home_storage';/);
  });

  it('every row of a cabinet, a box, a trophy case and their sale rows has no wait', () => {
    const box = { classTsid: 'bag_furniture_sdb', display: { classTsid: 'cherry', count: 3 } };
    const rows = [
      ...cabinetVerbs({ canOpen: true }),
      ...sdbVerbs(box, { owner: true, income: 5, online: true }),
      ...sdbVerbs({ ...box, selling: true, price: 4 }, { owner: true, income: 5, online: true }),
      ...sdbVerbs({ ...box, selling: true, price: 4 }, { owner: false }),
      ...saleVerbs({ owner: true }),
      { id: 'case_open' },
    ];
    const ids = new Set(rows.map((v) => v.id));
    for (const id of ['cabinet_open', 'sdb_deposit', 'sdb_remove', 'sdb_set_price', 'sdb_edit_price', 'sdb_stop', 'sdb_collect', 'sdb_purchase']) assert.ok(ids.has(id), id);
    for (const v of rows) assert.equal(v.durationMs ?? actionDurationFor('home_storage', v.id), 0, v.id);
  });

  it('a real action keeps its time', () => {
    assert.equal(actionDurationFor('npc_piggy', 'nibble'), 1300);
    assert.equal(actionDurationFor('wood_tree', 'harvest'), 4000);
    assert.equal(actionDurationFor('some_thing', 'poke'), 800);
  });

  it('a second press finds no menu: it closes before the verb runs', () => {
    assert.match(read('game.js'), /\} else \{\n\s+closeVerbMenu\(\);\n(?:\s*\/\/[^\n]*\n)?(?:\s+if \(typeof v\.on === 'boolean'\) beginVerbAction\(target, v\);\n)?\s+(?:else )?requestVerb\(target, v\);/);
  });
});
