/**
 * Report #1569: "toggle herbs to be able to shift click to be eaten like normal food".
 *
 * Shift-click on a pack stack runs its own use (game.js getPackUseInfo: a feature's packUseInfo,
 * then a buff item's, js/buffs.js BUFF_ITEM_CATALOG, then the food's Eat). Six herbs are buff items
 * and Shift-click munched them; Gandlevery's Munch was only a feature pack verb
 * (features/buff-triggers-feature.js packVerbs), so Shift-click opened its menu instead.
 * Now its Munch is its pack use (buff-triggers.js gandleveryPackUse, the feature's packUseInfo /
 * runPackUse), with herb_base's conditions and Glitch's Gandlevery Boost.
 *
 * Glitch: items/gandlevery.js verbs.munch (herb_base, is_single 1, sort_on 55), herb_buff
 * 'gandlevery'; catalog_buffs.js 822-840 Gandlevery Boost: 120 s, -5 mood on apply, +3 energy every
 * 15 s. No herb had Eat (items/include/food.js 8-11: is_herb hides it).
 * Run: node --test tests/herb-shift-click-1569.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=a2436346';
import { PACK_BUFF_ITEMS, applyBuff, createBuffState, getBuffItemInfo, hasBuff } from '../public/js/buffs.js?v=452de8c8';
import { getBuffCatalog } from '../public/js/content-catalogs.js?v=a2436346';
import { GANDLEVERY_MUNCH, gandleveryPackUse } from '../public/js/buff-triggers.js?v=161df41b';
import { getItemUseInfo } from '../public/js/inventory.js?v=f2b875a0';
import { FEATURES } from '../public/js/features/index.js?v=ca2d1d96';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { packRows } from './pack-rows-harness.js';

const ROOT = join(import.meta.dirname, '..');
const HERBS = ['gandlevery', 'hairball_flower', 'purple_flower', 'rookswort', 'rubeweed', 'silvertongue', 'yellow_crumb_flower'];

/** The parts of game.js's engine the buff-triggers feature touches, over a real buff state. */
function makeEngine({ mood = 50, energy = 50, count = 3 } = {}) {
  const state = createBuffState();
  const pc = { energy, mood, energyMax: 100, moodMax: 100, imagination: 0, xp: 0, imaginationUpgrades: [] };
  const log = { toasts: [], achievements: [], sounds: [] };
  const base = {
    started: true,
    inv: { gandlevery: count },
    pc,
    learnedSkills: [],
    skills: { learned: [] },
    hasBuff: (id) => hasBuff(state, id, Date.now()),
    activeBuffIds: () => Object.keys(state.active),
    applyBuff: (id) => applyBuff(state, id, pc, Date.now()),
    toast: (m) => log.toasts.push(m),
    achievement: (counter, amount = 1) => log.achievements.push(`${counter}:${amount}`),
    playSound: (k) => log.sounds.push(k),
    pushActivity() {},
    refreshPack() {},
    updateHud() {},
    save() {},
    setData() {},
    param: () => null,
    busy: () => false,
    state,
    log,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'string' ? () => undefined : undefined) });
}

/** game.js getPackUseInfo's order: a feature's packUseInfo, a buff item's, else the food's. */
function packUse(host, cls, engine) {
  const feature = host.query('packUseInfo', cls, engine);
  if (feature) return feature;
  const buff = getBuffItemInfo(cls);
  if (buff?.def) return { usable: true, verb: buff.verb, buff };
  return getItemUseInfo(cls);
}

describe('#1569 Shift-click munches every herb', () => {
  let host;
  before(async () => {
    await loadContentCatalogsFromDir(join(ROOT, 'public/assets/content'));
    host = createFeatureHost(FEATURES, { onError: () => {} });
  });

  it('no herb has a food Eat (include/food.js 8-11 is_herb)', () => {
    for (const cls of HERBS) assert.equal(getItemUseInfo(cls).usable, false, cls);
  });

  it('every herb, Gandlevery too, has a usable Munch as its own use, so Shift-click eats one', () => {
    for (const cls of HERBS) {
      const use = packUse(host, cls, makeEngine());
      assert.equal(use?.verb, 'Munch', `${cls}: ${JSON.stringify(use)}`);
      assert.equal(use.usable, true, `${cls}: ${use.reason}`);
    }
  });

  it("Glitch's Gandlevery Boost: 120 s, a tick every 15 s", () => {
    const def = getBuffCatalog()[GANDLEVERY_MUNCH.buff];
    assert.equal(def?.name, 'Gandlevery Boost');
    assert.equal(Number(def.duration), 120);
    assert.equal(Number(def.tickDuration), 15);
  });

  it('Shift-click Gandlevery (runPackUse) munches one: Gandlevery Boost on, -5 mood, gandlevery:munch counted', () => {
    const engine = makeEngine({ mood: 40, count: 3 });
    assert.equal(host.query('runPackUse', 'gandlevery', engine), true);
    assert.equal(engine.inv.gandlevery, 2);
    assert.equal(engine.hasBuff('gandlevery'), true);
    assert.equal(engine.pc.mood, 35);
    assert.ok(engine.log.achievements.includes('gandlevery:munch:1'), engine.log.achievements.join(','));
    assert.ok(engine.log.toasts.includes(GANDLEVERY_MUNCH.message));
    // herb_base: refused while the buff runs; Shift-click then opens the menu, Munch greyed with the reason.
    const again = packUse(host, 'gandlevery', engine);
    assert.equal(again.usable, false);
    assert.equal(again.showDisabled, true);
    assert.equal(again.reason, 'The effects of eating too much of this herb could be serious!');
  });

  it("herb_base's refusals stay: under 5 mood it is greyed with Glitch's line and nothing is eaten", () => {
    const engine = makeEngine({ mood: 4 });
    const use = packUse(host, 'gandlevery', engine);
    assert.equal(use.usable, false);
    assert.equal(use.reason, 'Loss of appetite is a common side-effect of depression.');
    assert.equal(gandleveryPackUse({ mood: 50 }, false).usable, false);
    assert.equal(gandleveryPackUse({ mood: 50 }).singleAction, true, 'herb_base munch is_single 1');
  });

  it('the menu shows one Munch for Gandlevery, after Shuck (#1263), as on the other herbs', () => {
    for (const cls of HERBS) {
      const labels = packRows(host, cls).map((r) => r.label);
      assert.equal(labels.filter((l) => l.startsWith('Munch')).length, 1, `${cls}: ${labels.join(', ')}`);
      assert.ok(labels.findIndex((l) => l.startsWith('Shuck')) < labels.findIndex((l) => l.startsWith('Munch')), `${cls}: ${labels.join(', ')}`);
    }
  });

  it("the Buffs window's From your pack Munch uses it as the pack does (by verb id supply's Shuck handler took it)", () => {
    const row = PACK_BUFF_ITEMS.find((r) => r.classTsid === 'gandlevery');
    assert.equal(row.use, 'pack');
    // game.js renderBuffsPanel: use 'pack' -> usePackItem -> features.query('runPackUse') first.
    const engine = makeEngine({ mood: 40, count: 1 });
    assert.equal(host.query('runPackUse', row.classTsid, engine), true);
    assert.equal(engine.inv.gandlevery, 0);
    assert.equal(engine.hasBuff('gandlevery'), true);
  });
});
