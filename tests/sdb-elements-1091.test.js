/**
 * #1091 (desktop 1710x970, Mac, own house, live v0.98.0): "In my house I have four SDBs, each containing
 * quantities of one of the four elements ... I withdrew more than I needed, so I was going to put my
 * excess back, but now the game won't allow me to do so."
 *
 * Cause: 549e072e27b (#1055, v0.98.0) added ELEMENT_CLASSES to the display box's `blocked`
 * (features/homes-feature.js displayMeta, features/home-storage-feature.js displayBlocked).
 * Glitch never let an element into a box: element_base canDrop {ok:0} (items/element_red.js 143-145)
 * -> takeable_drop_conditions state null (items/include/takeable.js 110-115) -> bag_furniture_sdb.js
 * drop_ok_code 627-628 false. Austin 2026-12-08: "Allow elements again, in v0.99.0" (ours, inventions
 * sdb-elements). The rest of #1055 stays: the Crafty Bot and trophies are still refused.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import '../public/js/features/index.js?v=5f534b3a'; // the item catalog
import { ensureMiningItems } from '../public/js/mining.js?v=412a569e';
import { displayRefusal, displayWithdraw, normalizeHomeDecorState } from '../public/js/home-decor.js?v=b2eeb569';
import { depositChoices } from '../public/js/features/home-storage-feature.js?v=01e4a398';

// The game registers the elements at boot (game.js ensureMiningItems).
ensureMiningItems();

const ELEMENTS = ['element_red', 'element_green', 'element_blue', 'element_shiny'];
const engine = (inv) => ({ inv, questState: { completed: [] }, query: () => null });
const box = (display) => normalizeHomeDecorState({ placed: [{ id: 8, classTsid: 'bag_furniture_sdb', x: 700, y: 500, ...(display ? { display } : {}) }] }).placed.find((p) => p.id === 8);

describe('#1091: a display box of elements takes its own element back', () => {
  for (const cls of ELEMENTS) {
    it(`${cls}: a box already showing ${cls} offers it in Add an item (play mode)`, () => {
      const choices = depositChoices(engine({ [cls]: 25 }), box({ classTsid: cls, count: 400 })).map((c) => c.cls);
      assert.ok(choices.includes(cls), `${cls} offered (got ${JSON.stringify(choices)})`);
    });

    it(`${cls}: an empty box offers it too, and displayRefusal lets it in`, () => {
      const row = box();
      assert.ok(depositChoices(engine({ [cls]: 25 }), row).map((c) => c.cls).includes(cls));
      assert.equal(displayRefusal(row, cls, {}), null);
    });
  }

  it('the Crafty Bot and trophies are still refused (#1055 stays)', () => {
    const row = box();
    for (const cls of ['npc_crafty_bot', 'trophy_cubimal_series_1']) {
      assert.equal(displayRefusal(row, cls, {})?.reason, 'bad_item', cls);
      assert.ok(!depositChoices(engine({ [cls]: 1 }), row).map((c) => c.cls).includes(cls), `${cls} not offered`);
    }
  });
});

describe('#1091: what is already boxed is safe', () => {
  for (const cls of ELEMENTS) {
    it(`${cls}: loads unchanged and comes back out whole`, () => {
      const decor = normalizeHomeDecorState({ placed: [{ id: 8, classTsid: 'bag_furniture_sdb', x: 700, y: 500, display: { classTsid: cls, count: 400 } }] });
      const row = decor.placed.find((p) => p.id === 8);
      assert.deepEqual(row.display, { classTsid: cls, count: 400 });
      const inv = {};
      const out = displayWithdraw(decor, inv, 8, 30);
      assert.equal(out.ok, true);
      assert.equal(inv[cls], 30);
      assert.equal(row.display.count, 370);
      assert.equal(displayRefusal(row, cls, {}), null, 'and it takes more back');
    });
  }
});
