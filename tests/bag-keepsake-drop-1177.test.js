/**
 * #1177: a bag holding the Ancestral Paperweight (Carry That Weight II's reward) could not be dropped
 * or set on a shelf: "This contains items locked to you and can't be dropped."
 * Glitch: takeable_drop_conditions (items/include/takeable.js 122-130) refused a bag only for a
 * SOULBOUND content (it.isSoulbound(), items/item.js 658-661: set by greeter_twig.js, play_cube.js and
 * starter furniture). The Paperweight is never soulbound; its canDrop() false (items/juju_paperweight.js
 * 140-142) hides its own Drop only. Austin (2026-12-11): match Glitch, and the remake's own no_drop
 * keepsakes go down inside a bag too.
 * Runs game.js's own packDropBlockReason + packBagDropBlockReason (sliced from source) with the real
 * catalogs, keepsakes.js and tradeable.js.
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=289bb045';
import { ITEM_CATALOG, ensureItem } from '../public/js/inventory.js?v=f2b875a0';
import { ROOM_ITEMS } from '../public/js/quest-rooms/catalog.js?v=c1d5dc9c';
import { keepsakeReason } from '../public/js/keepsakes.js?v=71c1b6d2';
import { PACK_COPY, isElementClass } from '../public/js/pack-slots.js?v=faee49b7';
import { tradeRefusal } from '../public/js/tradeable.js?v=74913b08';
import { KEEPSAKE_CLASS, KEEPSAKE_ITEM } from '../public/js/glitchmas-keepsake.js?v=d540a171';
import { CONTRABAND as CONTRABAND_CLASS, CONTRABAND_ITEM } from '../public/js/smuggling.js?v=0c9a3870';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const game = readFileSync(join(ROOT, 'public/game.js'), 'utf8');
const slice = (start, end) => game.slice(game.indexOf(start), game.indexOf(end, game.indexOf(start)));
const src = [
  // I881: nothing is kept here (js/kept-items.js has its own tests).
  "const keptWhy = () => ''; const packSelected = null;",
  slice('function packDropBlockReason(', '\n}\n') + '\n}\n',
  slice('const PACK_BAG_LOCKED', '\nfunction dropPackBag('),
].join('\n');

/** The two functions over one bag `b1` holding `bagHolds`; `reasons[hook](cls)` are the features' answers. */
function build({ bagHolds, questState, reasons = {} }) {
  const layout = { bags: { b1: { cls: 'bag_generic', used: bagHolds.length, slots: bagHolds.map((cls) => ({ kind: 'stack', cls, count: 1 })) } } };
  const features = { query: (q, a) => (q === 'packLayout' ? layout : reasons[q] ? reasons[q](a) || null : null) };
  // eslint-disable-next-line no-new-func
  return new Function('features', 'engine', 'ITEM_CATALOG', 'keepsakeReason', 'questState', 'PACK_COPY', 'isElementClass', 'tradeRefusal',
    `${src}\nreturn { packDropBlockReason, packBagDropBlockReason };`)(features, {}, ITEM_CATALOG, keepsakeReason, questState, PACK_COPY, isElementClass, tradeRefusal);
}

const DONE = { active: {}, offers: {}, completed: ['help_juju_bandits', 'help_juju_bandits_2'] };
const ACTIVE = { active: { help_juju_bandits_2: {} }, offers: {}, completed: ['help_juju_bandits'] };

before(async () => {
  await loadContentCatalogsFromDir(join(ROOT, 'public/assets/content'));
  // As quest-instances-feature.js does at boot.
  for (const [c, meta] of Object.entries(ROOM_ITEMS)) ensureItem(c, meta);
  ensureItem(KEEPSAKE_CLASS, KEEPSAKE_ITEM);
  ensureItem(CONTRABAND_CLASS, CONTRABAND_ITEM);
});

describe('#1177 a bag holding the Ancestral Paperweight', () => {
  it('the Paperweight alone still has no Drop (Glitch canDrop false)', () => {
    const g = build({ bagHolds: ['juju_paperweight'], questState: DONE });
    assert.ok(ITEM_CATALOG.juju_paperweight?.tags?.includes('quest-item'), 'catalog loaded');
    assert.notEqual(g.packDropBlockReason('juju_paperweight'), '');
  });

  it('the bag holding it drops, as in Glitch (only soulbound contents lock a bag)', () => {
    const g = build({ bagHolds: ['juju_paperweight', 'paper'], questState: DONE });
    assert.equal(g.packBagDropBlockReason('bag_generic', 'b1'), '', 'Glitch let this bag down (takeable.js 122-130)');
  });

  it('and while Carry That Weight II still wants it (a quest item in a bag is not soulbound)', () => {
    const g = build({ bagHolds: ['juju_paperweight'], questState: ACTIVE });
    assert.equal(g.packBagDropBlockReason('bag_generic', 'b1'), '');
  });
});

describe('#1177 siblings: quest items, no_drop keepsakes and Place-only things go down inside a bag', () => {
  const placeOnly = (c) => (['garden_gnome', 'note_pole', 'icon_of_alph', 'pumpkin_carved_1'].includes(c) ? 'Use Place instead.' : '');
  for (const cls of ['juju_trowel', CONTRABAND_CLASS, KEEPSAKE_CLASS, 'furniture_house_radio', 'garden_gnome', 'note_pole', 'icon_of_alph', 'pumpkin_carved_1', 'conch']) {
    it(cls, () => {
      const g = build({ bagHolds: [cls, 'paper'], questState: DONE, reasons: { packDropBlockReason: placeOnly } });
      assert.equal(g.packBagDropBlockReason('bag_generic', 'b1'), '');
    });
  }
  it('the Glitchmas keepsake alone still has no Drop (no_drop)', () => {
    assert.notEqual(build({ bagHolds: [], questState: DONE }).packDropBlockReason(KEEPSAKE_CLASS), '');
  });
});

describe('#1177 what still keeps a bag in the pack', () => {
  for (const cls of ['greeter_twig', 'play_cube']) {
    it(`a soulbound ${cls}`, () => {
      assert.equal(tradeRefusal(cls), 'soulbound');
      const g = build({ bagHolds: ['paper', cls], questState: DONE });
      assert.equal(g.packBagDropBlockReason('bag_generic', 'b1'), "This contains items locked to you and can't be dropped.");
    });
  }
  it("a content a feature is busy with (a Game being played), in the feature's own words", () => {
    const g = build({ bagHolds: ['game_box'], questState: DONE, reasons: { packBagContentBlockReason: (c) => (c === 'game_box' ? 'Not while playing.' : '') } });
    assert.equal(g.packBagDropBlockReason('bag_generic', 'b1'), 'Not while playing.');
  });
});
