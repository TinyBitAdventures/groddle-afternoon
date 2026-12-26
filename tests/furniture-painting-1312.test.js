/**
 * Report #1312 (I321 / G683): Enable Painting (furniture_painting, framed Glitch Mona Lisa)
 * as an obtainable, wall-mountable furniture piece sold at the Furniture Store, while keeping
 * the 8 deferred old cabinets disabled under I321/G683.
 *
 * Run: node --test tests/furniture-painting-1312.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PAINTING_ART, PAINTING_CLASS, PAINTING_DESC, PAINTING_OFFER } from '../public/js/furniture-painting.js?v=7fcee232';
import { SNAP_FRAME_OFFER } from '../public/js/snap-frame.js?v=c0ad0a82';
import { FURNITURE_CATALOG, FURNITURE_STORE } from '../public/js/homes-catalog.js?v=4c14cf75';
import {
  createHomeDecorState,
  flipFurniture,
  listPlaceable,
  pickUpFurniture,
  placeFurniture,
  snapPlacement,
} from '../public/js/home-decor.js?v=2dc34e8d';
import { furniturePane } from '../public/js/ui/home-builder.js?v=51e69495';
import { layoutPack, stackMaxOf, takesNoSlot } from '../public/js/pack-slots.js?v=6fbee0de';
import { vendorBuy } from '../public/js/vendor.js?v=c05ad0b4';
import { HOUSE_FURNISHINGS } from '../public/js/old-house-storage.js?v=d6c7b2bf';
import { HIRES_ICONS } from '../public/js/icon-hires.js?v=f658ae16';
import { buildCatalog, readInventory, staleOverrideNotes } from '../tools/catalog/build.mjs';
import { loadWhyNot } from '../tools/catalog/why-not.mjs';

const ROOT = join(import.meta.dirname, '..');

/** The 7 old cabinets kept deferred under I321/G683 (bag_cabinet_bottletree_3_3 is granted in FV Bog Apartments #1324/#1328 and cabinet-styles.js #1333). */
const DEFERRED_CABINETS = [
  'bag_cabinet_heights_3_3',
  'bag_cabinet_fancy_4_4',
  'bag_cabinet_nice_3_4',
  'bag_cabinet_nice_4_4',
  'bag_cabinet_ok_2_3',
  'bag_cabinet_ok_3_4',
  'bag_cabinet_ok_4_4',
];

describe('#1312 (I321/G683): Painting (furniture_painting)', () => {
  it('has catalog metadata and rendered 1x/@3x furniture, icon, and page art', () => {
    const def = FURNITURE_CATALOG[PAINTING_CLASS];
    assert.ok(def, 'furniture_painting is in FURNITURE_CATALOG');
    assert.equal(def.label, 'Painting');
    assert.equal(def.desc, PAINTING_DESC);
    assert.equal(PAINTING_OFFER.desc, PAINTING_DESC);
    assert.match(PAINTING_DESC, /Wall Decoration/);
    assert.match(PAINTING_DESC, /Change Style/);
    assert.doesNotMatch(PAINTING_DESC, /[—–]/, 'no em-dashes or en-dashes in Painting hint');
    assert.equal(def.slot, 'wall');
    assert.deepEqual(def.placementSet, ['wall']);
    assert.equal(def.canFlip, false);
    assert.equal(def.art.path, PAINTING_ART);
    assert.deepEqual([def.art.w, def.art.h], [77, 113]);

    for (const rel of [
      'public/assets/sprites/furniture/furniture_painting.webp',
      'public/assets/sprites/furniture/furniture_painting@3x.webp',
      'public/assets/sprites/icons/furniture_painting.webp',
      'public/assets/sprites/icons/furniture_painting@3x.webp',
      'public/assets/page-art/sprites/icons/furniture_painting@9x.webp',
    ]) {
      assert.ok(existsSync(join(ROOT, rel)), `missing art asset: ${rel}`);
    }
    assert.ok(HIRES_ICONS.has(PAINTING_CLASS), 'icon-hires lists furniture_painting');
    const spriteHires = readFileSync(join(ROOT, 'public/js/sprite-hires.js'), 'utf8');
    assert.ok(spriteHires.includes('furniture_painting@3x.webp'), 'sprite-hires registers @3x art');
  });

  it('is obtainable via Furniture Store offer without taking a backpack slot', () => {
    assert.equal(PAINTING_CLASS, 'furniture_painting');
    assert.equal(PAINTING_OFFER.classTsid, PAINTING_CLASS);
    assert.equal(PAINTING_OFFER.cost, 350);
    assert.equal(PAINTING_OFFER.cost, SNAP_FRAME_OFFER.cost, 'matches wall frame store price');
    assert.equal(
      FURNITURE_STORE.offers.some((o) => o.classTsid === PAINTING_CLASS),
      false,
      'store 23 FURNITURE_STORE.offers stays Tiny Speck’s original four',
    );

    const offers = [...FURNITURE_STORE.offers, SNAP_FRAME_OFFER, PAINTING_OFFER].map((o) => ({
      classTsid: o.classTsid,
      label: FURNITURE_CATALOG[o.classTsid].label,
      buyPrice: o.cost,
      sellPrice: Math.max(1, Math.floor(o.cost * FURNITURE_STORE.buyMultiplier)),
    }));
    const pc = { currants: 1000, imaginationUpgrades: [] };
    const inv = {};
    const bought = vendorBuy(pc, inv, offers, PAINTING_CLASS, 1);
    assert.equal(bought.ok, true);
    assert.equal(pc.currants, 650);
    assert.equal(inv[PAINTING_CLASS], 1);
    assert.deepEqual(bought.msgs, ['You bought a Painting.']);

    assert.equal(takesNoSlot(PAINTING_CLASS), true, 'Painting takes no pack slot');
    assert.equal(stackMaxOf(PAINTING_CLASS), 1, 'Painting stackmax is 1');
    const pack = layoutPack(inv);
    assert.equal(pack.pack.slots.filter((s) => s.kind !== 'empty').length, 0, 'occupies zero pack slots');
    assert.equal(furniturePane(PAINTING_CLASS), 'decorations');
  });

  it('mounts on home walls, clamps bounds, refuses flip, and returns to storage on pickup', () => {
    const state = createHomeDecorState();
    const inv = { [PAINTING_CLASS]: 1 };

    const tray = listPlaceable(state, inv);
    assert.ok(tray.some((r) => r.classTsid === PAINTING_CLASS && r.total === 1), 'shown in Decorate tray');

    const placed = placeFurniture(state, inv, PAINTING_CLASS, { x: 400, y: 440 });
    assert.equal(placed.ok, true, placed.reason);
    assert.equal(placed.item.classTsid, PAINTING_CLASS);
    assert.equal(placed.item.slot, 'wall');
    assert.equal(inv[PAINTING_CLASS] || 0, 0, 'consumed from inv on place');

    const snapped = snapPlacement(state, PAINTING_CLASS, { x: -999, y: 440 });
    assert.ok(snapped.x > 0, 'clamps inside left wall bound');

    const flipped = flipFurniture(state, placed.item.id);
    assert.equal(flipped.ok, false);
    assert.equal(flipped.reason, 'cannot_flip');

    const picked = pickUpFurniture(state, placed.item.id);
    assert.equal(picked.ok, true);
    assert.equal(state.placed.length, 0);
    assert.equal(state.storage[PAINTING_CLASS], 1);
  });

  it('keeps the 7 remaining deferred old cabinets disabled under I321/G683 (bottletree cabinet enabled for FV Bog Apartments #1324/#1328/#1333)', () => {
    const overrides = JSON.parse(readFileSync(join(ROOT, 'tools/inventory/overrides.json'), 'utf8'));
    const furnished = new Set(Object.values(HOUSE_FURNISHINGS).flat());
    assert.ok(HOUSE_FURNISHINGS.FV?.includes('bag_cabinet_bottletree_3_3'), 'FV Bog Apartments intentionally grants bag_cabinet_bottletree_3_3');
    for (const cls of DEFERRED_CABINETS) {
      assert.equal(furnished.has(cls), false, `${cls} must not be handed out in HOUSE_FURNISHINGS`);
      assert.equal(
        FURNITURE_STORE.offers.some((o) => o.classTsid === cls),
        false,
        `${cls} must not be in FURNITURE_STORE`,
      );
      assert.notEqual(overrides[`item:${cls}`]?.status, 'source', `${cls} must stay deferred in overrides.json`);
    }
  });

  it('marks Painting live in inventory overrides and catalog build (sold by Furniture Store)', async () => {
    const overrides = JSON.parse(readFileSync(join(ROOT, 'tools/inventory/overrides.json'), 'utf8'));
    const ov = overrides[`item:${PAINTING_CLASS}`];
    assert.ok(ov, 'item:furniture_painting has an inventory override');
    assert.equal(ov.status, 'source');
    assert.equal(ov.register, 'G683');

    const stale = staleOverrideNotes().filter((p) => p.includes(PAINTING_CLASS));
    assert.deepEqual(stale, [], 'override references valid files and symbols');

    // Simulate the rebuilt inventory + why-not without rewriting the 1,000+ Encyclopedia pages yet.
    const inventory = readInventory();
    inventory.set(PAINTING_CLASS, { status: 'source', register: 'G683' });
    const whyNot = { ...loadWhyNot() };
    delete whyNot[PAINTING_CLASS];

    const built = await buildCatalog({ inventory, whyNot });
    const paintingProblems = built.problems.filter((p) => p.includes(PAINTING_CLASS));
    assert.deepEqual(paintingProblems, [], 'no catalog build problems for furniture_painting');

    const entry = built.data.items.find((i) => i.id === PAINTING_CLASS);
    assert.ok(entry, 'furniture_painting is listed in catalog data');
    assert.equal(entry.status, 'source', 'marked live in Groddle');
    assert.deepEqual(entry.sold, ['furniture'], 'sold by Furniture Store');
    assert.ok(entry.get.includes('sold'), 'has a live way to obtain it');

    const html = built.files['encyclopedia/items/furniture_painting/index.html'];
    assert.ok(html, 'item page generated');
    assert.doesNotMatch(html, /Not in Groddle/);
    assert.match(html, /Furniture Store/);
    assert.match(html, /350/);
  });
});
