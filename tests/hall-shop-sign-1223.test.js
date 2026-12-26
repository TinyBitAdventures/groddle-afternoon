/**
 * #1223: a hall's shop sign ("<group>'s shop" and who stocks the boxes) hung on the first box, in the
 * background band (z 10), so the trees (16) and a Piggy (37) drew over it, and the lot fit counted
 * only the boxes' 80 px strip, not the sign's ~275 x 136 box. The group's name plate over a lot's
 * sign had the same two gaps. Now both draw over the street's items, trees and animals (WORLD_LABEL_Z)
 * and the fit keeps their whole box clear (LOT_SHOP_H, lotLayout `plate`). Austin's words
 * (2026-12-12): the sign says who stocks ("Members chosen to decorate"), and a member who may not
 * decorate is told, on an empty box, who can stock it.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import * as lot from '../public/js/group-hall-lot.js?v=69600f67';
import * as bands from '../public/js/item-bands.js?v=ef8603a4';
import { HALL_TEXT, shopBoxVerbs } from '../public/js/group-hall-social.js?v=93fd607a';

const src = (p) => readFileSync(join(import.meta.dirname, '../public', p), 'utf8');

describe('#1223 the shop sign and the name plate stand in front', () => {
  const z = bands.WORLD_LABEL_Z;
  it('over trees and every animal, under other players and your avatar', () => {
    assert.ok(Number.isFinite(z), 'WORLD_LABEL_Z');
    for (const [cls, off] of [['trant_bubble', 9], ['wood_tree', 9], ['npc_piggy', 2], ['npc_chicken', 1], ['npc_butterfly', 5], ['npc_streetspirit', 9]]) {
      assert.ok(z > bands.itemZ(cls, off), `${cls} ${bands.itemZ(cls, off)} under ${z}`);
    }
    assert.ok(z < 49, 'other players are 49.x');
  });
  it('the shop sign is its own label at that z, not a child of the first box', () => {
    const f = src('js/features/group-hall-social-feature.js');
    const at = f.indexOf("sign.label = 'group-hall-shop-sign'");
    assert.ok(at > 0);
    const near = f.slice(at - 1200, at + 200);
    assert.match(near, /sign\.zIndex = WORLD_LABEL_Z;/);
    assert.match(near, /sign\.x = signX;/);
    assert.match(near, /wordWrapWidth: LOT_SHOP_SIGN\.wrap/);
    assert.doesNotMatch(f, /box\.addChild\(sign\)/);
    assert.match(f, /engine\.entityLayer\.addChild\(sign\);\n {2}shop\.sign = sign;/);
  });
  it('the lot name plate too, wrapped to the width the fit keeps clear', () => {
    const f = src('js/features/street-jobs-feature.js');
    assert.match(f, /plate\.zIndex = WORLD_LABEL_Z;/);
    assert.match(f, /wordWrapWidth: LOT_OWNER_PLATE\.wrap/);
    assert.match(f, /const layout = lotLayout\(null, \{ plate: Boolean\(owner\) \}\);/);
  });
});

describe('#1223 the lot fit counts the sign and the plate', () => {
  it('the shop piece is as tall as its sign at its most lines, and the sign wraps inside the stretch', () => {
    const s = lot.LOT_SHOP_SIGN;
    assert.ok(s && lot.LOT_SHOP_H >= s.lift + s.lines * s.lineH);
    assert.ok(s.wrap < lot.LOT_SHOP_SPAN.to - lot.LOT_SHOP_SPAN.from, 'the sign fits over the four boxes');
    for (const layout of [lot.lotLayout(), lot.lotLayout(lot.lotBuilding(2))]) {
      const shop = lot.lotPieces(1000, 900, 1, layout).find((p) => p.piece === 'shop');
      assert.equal(shop.b - shop.t, lot.LOT_SHOP_H);
    }
    // Before: the 80 px strip of the boxes alone, under the ~136 px the two-line sign reached.
    assert.ok(lot.LOT_SHOP_H >= 136);
  });
  it('the sign stands over the middle of the row, so it stays inside the shop stretch', () => {
    const layout = lot.lotLayout(lot.lotBuilding(2));
    for (const side of [1, -1]) {
      const xs = lot.lotShopXs(1000, side, layout);
      const span = lot.lotShopSpan(1000, side, layout);
      const x = lot.shopSignX(xs);
      assert.ok(x - lot.LOT_SHOP_SIGN.wrap / 2 >= span.l && x + lot.LOT_SHOP_SIGN.wrap / 2 <= span.r, `side ${side}`);
    }
  });
  it('a tree over the sign (above the boxes) moves the lot now', () => {
    const layout = lot.lotLayout(lot.lotBuilding(2));
    const fit = lot.lotFit({ x: 2000, y: 900, run: lot.lotRun([{ x1: 0, y1: 900, x2: 4000, y2: 900 }], 2000, 900) }, {}, [], layout, { blocks: [] });
    const shop = fit.pieces.find((p) => p.piece === 'shop');
    // Something hanging 100-130 px over the floor across the shop: clear of the boxes, not of the sign.
    const hanging = { key: 'trees:0', l: shop.l + 20, r: shop.r - 20, t: 900 - 130, b: 900 - 100 };
    assert.deepEqual(lot.lotHits([shop], [hanging]).map((h) => h.piece), ['shop']);
  });
  it('an owned lot counts its name plate as part of its sign', () => {
    const plain = lot.lotLayout();
    const owned = lot.lotLayout(null, { plate: true });
    const p = lot.LOT_OWNER_PLATE;
    assert.ok(owned.sign.w >= p.wrap);
    assert.equal(owned.sign.h, plain.sign.h + p.gap + p.lines * p.lineH);
    assert.equal(owned.sign.x, plain.sign.x);
  });
});

describe("#1223 Austin's words", () => {
  it('the sign says who stocks the boxes', () => {
    assert.equal(HALL_TEXT.shopSignSub, 'Members chosen to decorate stock these boxes; anyone may buy.');
  });
  it('a member who may not decorate is told who can stock an empty box', () => {
    const [v, ...rest] = shopBoxVerbs({ uid: 2 }, { member: true });
    assert.deepEqual(rest, []);
    assert.equal(v.id, 'hall_stock');
    assert.equal(v.enabled, false);
    assert.equal(v.showReason, true);
    assert.match(v.reason, /founder or an officer can stock this box/);
    assert.doesNotMatch(v.reason, /—|–/);
    // A decorator stocks it; a visitor sees nothing to do; a box someone stocked offers no Stock.
    assert.equal(shopBoxVerbs({ uid: 2 }, { member: true, decorate: true })[0].enabled, true);
    assert.deepEqual(shopBoxVerbs({ uid: 2 }), []);
    assert.deepEqual(shopBoxVerbs({ uid: 2, class: 'plum', stock: 3, stocker: { id: 9, name: 'x' } }, { member: true }), []);
  });
});
