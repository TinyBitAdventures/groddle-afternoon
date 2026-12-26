/**
 * Report #1569 follow-up: "can sno cone be made to toggle to be shift click eaten too?"
 *
 * Shift-click on a pack stack runs its own use (game.js getPackUseInfo: a feature's packUseInfo,
 * then a buff item's, then the food's Eat). Sno cones have no food use (sno_cone_base replaces
 * food's Eat; build-recipes leaves them out), and their Eat was only a feature pack verb, so
 * Shift-click opened the menu. Now Eat is the cones' own use (sno-cones-feature packUseInfo /
 * runPackUse), as Gandlevery's Munch became (tests/herb-shift-click-1569.test.js).
 *
 * Glitch: items/sno_cone_*.js verbs.eat (sno_cone_base): is_single 1, sort_on 55, no conditions
 * (the level check fails inside the handler), get_tooltip warns past three cones a day.
 * Run: node --test tests/sno-cone-shift-click-1569.test.js
 */
import { before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=14830a4a';
import { SNO_CONES, SNO_CONE_TEXT } from '../public/js/sno-cones.js?v=926481c9';
import { snoConesFeature } from '../public/js/features/sno-cones-feature.js?v=cffe3223';
import { getItemUseInfo } from '../public/js/inventory.js?v=f2b875a0';
import { FEATURES } from '../public/js/features/index.js?v=83ec900a';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { packRows } from './pack-rows-harness.js';

const ROOT = join(import.meta.dirname, '..');
const CONES = Object.keys(SNO_CONES);

function makeEngine({ level = 20, inv = {} } = {}) {
  const log = { toasts: [], achievements: [] };
  const base = {
    inv: { ...inv },
    pc: { level, xp: 0, imagination: 0, mood: 75, energy: 50, energyMax: 100, moodMax: 100 },
    player: { x: 0, y: 0 },
    achievement: (counter, amount = 1) => log.achievements.push(`${counter}:${amount}`),
    toast: (t) => log.toasts.push(t),
    pushActivity() {},
    refreshPack() {},
    updateHud() {},
    save() {},
    setData() {},
    param: () => null,
    log,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'string' ? () => undefined : undefined) });
}

describe('#1569 Shift-click eats a sno cone', () => {
  let host;
  before(async () => {
    await loadContentCatalogsFromDir(join(ROOT, 'public/assets/content'));
    host = createFeatureHost(FEATURES, { onError: () => {} });
  });
  beforeEach(() => snoConesFeature._reset());

  it('every flavour has a usable single Eat as its own use (no food Eat), so Shift-click eats one', () => {
    for (const cls of CONES) {
      assert.equal(getItemUseInfo(cls).usable, false, `${cls} has no food use`);
      const use = host.query('packUseInfo', cls, makeEngine({ inv: { [cls]: 2 } }));
      assert.equal(use?.verb, 'Eat', cls);
      assert.equal(use.usable, true, cls);
      assert.equal(use.singleAction, true, `${cls}: sno_cone_base eat is_single 1`);
      assert.deepEqual(use.effects, {}, `${cls}: no energy, so never a vitals snack`);
    }
    assert.equal(host.query('packUseInfo', 'sno_cone_blue', makeEngine()).usable, false, 'none in the pack');
  });

  it('Shift-click (runPackUse) eats one cone: iMG, the day counted, VERB:eat', () => {
    const engine = makeEngine({ inv: { sno_cone_red: 2 } });
    assert.equal(host.query('runPackUse', 'sno_cone_red', engine), true);
    assert.equal(engine.inv.sno_cone_red, 1);
    assert.equal(engine.pc.xp, SNO_CONES.sno_cone_red.xp);
    assert.equal(snoConesFeature._state().daily.eaten, 1);
    assert.ok(engine.log.achievements.includes('VERB:eat:sno_cone_red:1'));
    assert.equal(host.query('runPackUse', 'apple', engine), null, 'other items are not the feature\'s');
  });

  it('below the cone\'s level Shift-click eats nothing and says why, as the menu Eat did', () => {
    const engine = makeEngine({ level: 3, inv: { sno_cone_purple: 1 } });
    host.query('runPackUse', 'sno_cone_purple', engine);
    assert.equal(engine.inv.sno_cone_purple, 1);
    assert.ok(engine.log.toasts[0].includes(SNO_CONE_TEXT.level(11)));
  });

  it('the card and slot tooltip carry the Eat tooltip, the brain freeze warning past three cones', () => {
    const engine = makeEngine({ inv: { sno_cone_blue: 6 } });
    assert.equal(host.query('packKindNote', 'sno_cone_blue', engine), SNO_CONE_TEXT.eatTooltip);
    for (let i = 0; i < 4; i += 1) host.query('runPackUse', 'sno_cone_blue', engine);
    assert.equal(host.query('packKindNote', 'sno_cone_blue', engine), SNO_CONE_TEXT.eatTooltipRisky);
    assert.equal(snoConesFeature.packKindNote('apple'), null, 'other items are not the feature\'s');
  });

  it('the menu shows one Eat for each flavour', () => {
    for (const cls of CONES) {
      const labels = packRows(host, cls).map((r) => r.label);
      assert.equal(labels.filter((l) => l.startsWith('Eat')).length, 1, `${cls}: ${labels.join(', ')}`);
    }
  });
});
