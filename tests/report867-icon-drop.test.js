/**
 * Report #867: Icons set down in the house by Drop (the pack Drop row, a drag to the floor, or
 * Decoration Mode) lay there as a plain ground stack: no Ruminate/Revere/Reflect, no bestowing,
 * and online on a house floor a shared stack anyone there could take.
 * Glitch: items/include/icon.js canDrop 14-16 returns {ok: 0}, so takeable_drop_conditions
 * (takeable.js 104-115) hides Drop: Place (icon.js 18-46) is the only way down, and canPickup 1-12
 * keeps a placed Icon in a POL to its owner. Here Drop is greyed with a "Use Place" hint, as the
 * Garden Gnome's is (garden-gnome-feature.js packDropBlockReason).
 * Run: node --test tests/report867-icon-drop.test.js   (fails on v0.88.0, 921afb19e2e)
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { HAS_SITE, sitePath, skipWithoutSite } from '../tools/repos.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const g = { console, setTimeout, clearTimeout, navigator: { userAgent: 'node' }, performance };
g.window = g;
g.self = g;
g.globalThis = g;
vm.createContext(g);
vm.runInContext(readFileSync(join(ROOT, 'public/vendor/pixi/pixi-8.23.0.min.js'), 'utf8'), g);
globalThis.PIXI = g.PIXI;
globalThis.Image = class {
  constructor() {
    this.naturalWidth = 40;
    this.naturalHeight = 30;
    this.width = 40;
    this.height = 30;
  }
};

const { giantIconsFeature, PLACE_TEXT } = await import('../public/js/features/giant-icons-feature.js?v=8e9ff46e');
const { gardenGnomeFeature } = await import('../public/js/features/garden-gnome-feature.js?v=24f0736c');
const { ITEM_CATALOG } = await import('../public/js/inventory.js?v=3be7988a');
const { shareReason } = await import('../public/js/drops-mp.js?v=fc6511e5');
const { GIANT_ICON_DATA } = await import('../public/js/giant-icons-data.js?v=5026b09c');

const engine = { setData() {}, inv: {}, pc: {} };
giantIconsFeature._reset();
giantIconsFeature.init(engine);

const ICONS = Object.values(GIANT_ICON_DATA).map((d) => d.iconClass);

/** game.js packDropBlockReason: a feature's reason (or its own drop), else the quest-item / no_drop tags. */
function dropBlocked(cls) {
  for (const f of [giantIconsFeature, gardenGnomeFeature]) {
    const r = f.packDropBlockReason?.(cls, engine);
    if (r) return r;
    if (f.packOwnDrop?.(cls, engine)) return 'own drop';
  }
  const tags = ITEM_CATALOG[cls]?.tags || [];
  return tags.includes('quest-item') || tags.includes('no_drop') ? 'tag' : '';
}

describe('#867 Icons go down only by Place (icon.js canDrop {ok: 0})', () => {
  it('the Garden Gnome (the rule the home Icons copy) refuses Drop', () => {
    assert.ok(dropBlocked('npc_garden_gnome'));
  });

  it('all eleven Icons: the pack Drop row, a drag to the floor and Decoration Mode are refused with the Place hint', () => {
    assert.equal(ICONS.length, 11);
    for (const cls of ICONS) {
      assert.equal(dropBlocked(cls), PLACE_TEXT.useInstead, `${cls} can be dropped as a plain stack (game.js Drop row, dropPackItem, dropPackStackAt)`);
    }
    assert.equal(PLACE_TEXT.useInstead, 'Use Place to set the Icon down.');
  });

  it('nothing else is refused by the Icons (an Emblem still drops)', () => {
    assert.equal(giantIconsFeature.packDropBlockReason('emblem_lem'), null);
    assert.equal(giantIconsFeature.packDropBlockReason('cherry'), null);
  });

  it('an Icon never joins a house floor online as a stack anyone there may take (canPickup 1-12)', { skip: skipWithoutSite }, () => {
    const table = JSON.parse(readFileSync(sitePath('data/economy.json'), 'utf8'));
    for (const cls of ICONS) {
      // HOUSE_608_1: an upper house floor as the realtime server names it. '' = dropped for everyone.
      assert.notEqual(shareReason(cls, table, { street: 'HOUSE_608_1', ownHome: true }), '', cls);
      assert.notEqual(shareReason(cls, table, { street: 'HOME_608', ownHome: true }), '', cls);
    }
    // Other classes are as they were.
    assert.equal(shareReason('cherry', table, { street: 'HOUSE_608_1', ownHome: true }), '');
    assert.ok(HAS_SITE);
  });

  it('a ground stack of an Icon gets no Icon verbs (only Place-drawn views do), and stays the generic pickup', () => {
    const groundTarget = { classId: 'icon_lem', featureId: 'world-items' };
    assert.deepEqual(giantIconsFeature.verbsFor(groundTarget, engine), []);
  });
});
