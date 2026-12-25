/**
 * Every item Glitch kept from going down or coming back up by its own rule has the remake's rule,
 * a reasoned difference, or an open row (root R64; report #867).
 *
 * tools/items/drop-pickup-rules.mjs reads every GameServerJS items/*.js (and the includes it names)
 * for a canDrop / canPickup of its own or drop / pickup verb conditions written for the class, and
 * holds each to an entry of RULES. Before this lane the remake had copied these by hand one class at
 * a time (G576 elements, G650 Crafty Bot, G1333 machines, the Garden Gnome), and the Icons (#867),
 * the Hog-tied Piggy, carved and lit pumpkins, the Note Pole and fox bait and brushes in a Preserve
 * could all be dropped as plain stacks. The rest of the file runs those refusals.
 * Run: node --test tests/item-drop-pickup-rules.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import { GSJS_ITEMS, RULES, dropPickupReport, entryMatches, marksHold } from '../tools/items/drop-pickup-rules.mjs';
import { NO_SLOT_CLASSES } from '../public/js/pack-slots-data.js?v=27047263';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const skip = existsSync(GSJS_ITEMS) ? false : `needs tinyspeck's glitch-GameServerJS beside the game (${GSJS_ITEMS})`;

const g = { console, setTimeout, clearTimeout, navigator: { userAgent: 'node' }, performance };
g.window = g;
g.self = g;
g.globalThis = g;
vm.createContext(g);
vm.runInContext(readFileSync(join(ROOT, 'public/vendor/pixi/pixi-8.23.0.min.js'), 'utf8'), g);
globalThis.PIXI = g.PIXI;
globalThis.Image = class {
  constructor() {
    this.width = 1;
    this.height = 1;
  }
};

describe('every Glitch drop and pickup rule has an answer in the remake (R64)', { skip }, () => {
  const rows = skip ? [] : dropPickupReport();

  it('finds the rules (canDrop, canPickup, the drop and pickup verbs, include/icon.js)', () => {
    assert.ok(rows.length > 250, `${rows.length} rows`);
    for (const [cls, kind] of [['icon_lem', 'drop'], ['icon_lem', 'pickup'], ['still', 'drop'], ['npc_garden_gnome', 'drop'], ['element_red', 'drop'], ['npc_crafty_bot', 'drop'], ['machine_stand', 'drop'], ['bag_moving_box', 'drop']]) {
      assert.ok(rows.some((r) => r.cls === cls && r.kind === kind), `${cls} ${kind}`);
    }
    // A class whose verbs are takeable's own has no row.
    assert.ok(!rows.some((r) => r.cls === 'cherry'));
  });

  it('each class with a rule has a RULES entry (remake, difference or open)', () => {
    const missing = rows.filter((r) => !r.entry).map((r) => `${r.kind} ${r.cls} (${r.by}): ${r.glitch}`);
    assert.deepEqual(missing, [], `Glitch rules with nothing in the remake and no entry:\n${missing.join('\n')}`);
  });

  it("each remake entry's words still stand in its file", () => {
    for (const e of RULES.filter((x) => x.status === 'remake')) {
      assert.ok(e.marks?.length || e.noSlot, `${e.kind} ${e.classes}: no marks`);
      assert.deepEqual(marksHold(e, ROOT), [], `${e.kind} ${e.classes}`);
    }
  });

  it('a noSlot class has no pack slot (nothing in the pack to drop)', () => {
    for (const r of rows.filter((x) => x.entry?.noSlot)) assert.ok(NO_SLOT_CLASSES.has(r.cls), r.cls);
  });

  it('an unbuilt class is not in the game (the item catalog)', () => {
    const items = JSON.parse(readFileSync(join(ROOT, 'public/encyclopedia/items/data.json'), 'utf8')).items;
    const status = new Map(items.map((i) => [i.id, i.status]));
    for (const r of rows.filter((x) => x.entry?.unbuilt)) {
      assert.ok(!['source', 'multiplayer'].includes(status.get(r.cls)), `${r.cls} is ${status.get(r.cls)}`);
    }
  });

  it('differences give a reason and open rows say what Glitch did', () => {
    for (const e of RULES) {
      if (e.status === 'difference') assert.ok(e.reason, `${e.classes}`);
      else if (e.status === 'open') assert.ok(e.glitch, `${e.classes}`);
      else assert.equal(e.status, 'remake');
    }
  });

  it('no stale entry: each names classes Glitch really gave that kind of rule', () => {
    for (const e of RULES) {
      const hit = rows.filter((r) => r.kind === e.kind && entryMatches(e, r.cls));
      assert.ok(hit.length, `${e.kind} ${e.classes} matches no Glitch rule`);
      for (const c of (Array.isArray(e.classes) ? e.classes : [e.classes]).filter((x) => typeof x === 'string')) {
        assert.ok(rows.some((r) => r.kind === e.kind && r.cls === c), `${e.kind} ${c}: Glitch has no such rule`);
      }
    }
  });

  it('the earlier one-offs and #867 are remake rules, not excused', () => {
    for (const [cls, kind] of [['icon_alph', 'drop'], ['icon_alph', 'pickup'], ['element_red', 'drop'], ['npc_crafty_bot', 'drop'], ['machine_stand', 'drop'], ['npc_garden_gnome', 'drop'], ['still', 'drop'], ['still', 'pickup'], ['bag_moving_box', 'drop'], ['hogtied_piggy', 'drop'], ['note_pole', 'drop'], ['fox_bait', 'drop'], ['pumpkin_carved_2', 'drop']]) {
      assert.equal(rows.find((r) => r.cls === cls && r.kind === kind)?.entry?.status, 'remake', `${cls} ${kind}`);
    }
  });
});

describe('the drop refusals this lane added (R64), as game.js asks them (packDropBlockReason)', () => {
  it('Hog-tied Piggy: Release is its way down (hogtied_piggy.js verbs.drop {state: null})', async () => {
    const { animalHusbandryFeature } = await import('../public/js/features/animal-husbandry-feature.js?v=47949701');
    assert.equal(animalHusbandryFeature.packDropBlockReason('hogtied_piggy'), 'Use Release to set the Piggy down. For OMG, Bacon!, carry it and be in the photo yourself.');
    assert.equal(animalHusbandryFeature.packDropBlockReason('piglet'), null);
  });

  it('carved and lit pumpkins go down by Place; a plain one drops', async () => {
    const { seasonsFeature } = await import('../public/js/features/seasons-feature.js?v=b7683731');
    for (const cls of ['pumpkin_carved_1', 'pumpkin_carved_5', 'pumpkin_lit_1', 'pumpkin_lit_5']) {
      assert.equal(seasonsFeature.packDropBlockReason(cls), 'Use Place to set the pumpkin down.', cls);
    }
    assert.equal(seasonsFeature.packDropBlockReason('pumpkin'), null, 'not while nothing is being carved');
  });

  it('Note Pole: Place is its way down (note_pole.js canDrop {ok: 0})', async () => {
    const { homeStreetMpFeature } = await import('../public/js/features/home-street-mp-feature.js?v=c78da893');
    assert.equal(homeStreetMpFeature.packDropBlockReason('note_pole'), 'Use Place to set the Note Pole down.');
    assert.equal(homeStreetMpFeature.packDropBlockReason('note'), null);
  });

  it('fox bait and brushes drop anywhere but a Preserve', async () => {
    const { foxesFeature } = await import('../public/js/features/foxes-feature.js?v=4251ff82');
    // No street loaded: not a Preserve.
    assert.equal(foxesFeature.packDropBlockReason('fox_bait'), null);
    assert.equal(foxesFeature.packDropBlockReason('fox_brush'), null);
    const { FOX_TEXT } = await import('../public/js/foxes.js?v=93e051d2');
    assert.equal(FOX_TEXT.noLittering, 'No littering in the Preserve');
  });
});
