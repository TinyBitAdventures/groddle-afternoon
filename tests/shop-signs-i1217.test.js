/**
 * I1217: white price signs, and what a sold-out Storage Display Box remembers (js/shop-signs.js,
 * js/home-storage.js sdbSoldOut). The source: GSJS bag_furniture_sdb.js checkEmpty 896-907 and getExtraConfig
 * 909-941 (previous_class_type at opacity .4), glitch-client InLocationAnnouncementOverlay.as 269-314.
 *
 * What is remembered is a picture: never stock, never for sale, never counted, and nothing once the box holds
 * something or its owner took the last one out.
 * Run: node --test tests/shop-signs-i1217.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  applyOwnerOp, homeHeldCounts, sdbCheckEmpty, sdbForSaleCount, sdbSelling, sdbSoldOut, sdbStoreItem, sdbVerbs, storageHasContents, storagePickupLock,
} from '../public/js/home-storage.js?v=d3661ed9';
import { createHomeDecorState, displayDeposit, displayWithdraw, normalizeHomeDecorState } from '../public/js/home-decor.js?v=08d31b27';
import { SHOP_SIGN, createShopSign, signOutline } from '../public/js/shop-signs.js?v=1d269fc8';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const SDB = 'bag_furniture_sdb';
const selling = (extra = {}) => ({ id: 4, classTsid: SDB, slot: 'wall', x: 300, y: 500, display: { classTsid: 'cheese', count: 2 }, selling: true, price: 40, ...extra });
const sale = (n, extra = {}) => ({ kind: 'buy', uid: 4, classTsid: 'cheese', n, ...extra });

describe('a box that sold out remembers what it sold', () => {
  it('only once the last one is bought', () => {
    const decor = { placed: [selling()] };
    applyOwnerOp(decor, sale(1));
    assert.equal(sdbSoldOut(decor.placed[0]), '');
    assert.equal('soldOut' in decor.placed[0], false);
    applyOwnerOp(decor, sale(1));
    assert.equal(sdbSoldOut(decor.placed[0]), 'cheese');
    assert.equal(decor.placed[0].display, undefined);
    assert.equal(decor.placed[0].selling, undefined);
  });

  it('and a box of things with their own words too', () => {
    const decor = { placed: [selling({ display: { classTsid: 'cheese', count: 1, tags: [{ name: 'Bo' }] } })] };
    applyOwnerOp(decor, sale(1, { tags: [{ name: 'Bo' }] }));
    assert.equal(sdbSoldOut(decor.placed[0]), 'cheese');
  });

  it('its owner taking the last one out leaves nothing to show', () => {
    const row = selling({ soldOut: 'plank', display: { classTsid: 'cheese', count: 0 } });
    assert.equal(sdbCheckEmpty(row), true);
    assert.equal(sdbSoldOut(row), '');
    assert.equal('soldOut' in row, false);
  });

  it('shows nothing while the box holds something, and only on the box that sells', () => {
    assert.equal(sdbSoldOut(selling({ soldOut: 'plank' })), '');
    assert.equal(sdbSoldOut({ classTsid: 'bag_sdb', soldOut: 'plank' }), '');
    assert.equal(sdbSoldOut({ classTsid: SDB }), '');
    assert.equal(sdbSoldOut({ classTsid: SDB, soldOut: { cls: 'x' } }), '');
    assert.equal(sdbSoldOut({ classTsid: SDB, soldOut: '../../evil?x' }), 'evilx');
    assert.equal(sdbSoldOut(null), '');
  });

  it('is never stock: not full, not for sale, not counted, and the box can be put away', () => {
    const row = { id: 4, classTsid: SDB, soldOut: 'cheese', price: 40, selling: true };
    assert.equal(sdbSelling(row), false);
    assert.equal(sdbStoreItem(row), null);
    assert.equal(sdbForSaleCount(row), 0);
    assert.equal(storageHasContents(row), false);
    assert.equal(storagePickupLock(row), '');
    assert.deepEqual(homeHeldCounts([{ placed: [row] }]), {});
    assert.equal(sdbVerbs(row, { owner: false }).find((v) => v.id === 'sdb_purchase').enabled, false);
    const mine = sdbVerbs(row, { owner: true }).map((v) => v.id);
    assert.ok(!mine.includes('sdb_remove') && !mine.includes('sdb_set_price') && mine.includes('sdb_deposit'));
    assert.deepEqual(applyOwnerOp({ placed: [row] }, sale(1)), { take: 1, give: 0, });
  });
});

describe('the memory is saved with the house (js/home-decor.js)', () => {
  const room = (row) => normalizeHomeDecorState({ ...createHomeDecorState({}), placed: [row] }).placed.find((p) => p.id === 4);

  it('comes back with the save, and a save without it has none', () => {
    assert.equal(room({ id: 4, classTsid: SDB, x: 300, y: 500, soldOut: 'cheese', price: 40 }).soldOut, 'cheese');
    assert.equal('soldOut' in room({ id: 4, classTsid: SDB, x: 300, y: 500 }), false);
    assert.equal('soldOut' in room(selling({ soldOut: 'plank' })), false);
  });

  it('goes when something is put in from Decorate, and does not come back when that is taken out', () => {
    const state = normalizeHomeDecorState({ ...createHomeDecorState({}), placed: [{ id: 4, classTsid: SDB, x: 300, y: 500, soldOut: 'cheese' }] });
    const inv = { plank: 3 };
    assert.equal(displayDeposit(state, inv, 4, 'plank', 3).ok, true);
    assert.equal(displayWithdraw(state, inv, 4, 3).ok, true);
    assert.equal(sdbSoldOut(state.placed.find((p) => p.id === 4)), '');
  });
});

/** Just enough of Pixi to draw a sign. */
function fakePixi() {
  class Node {
    constructor() { Object.assign(this, { children: [], x: 0, y: 0, scale: { x: 1, y: 1 } }); }
    addChild(...c) { this.children.push(...c); }
  }
  class Text extends Node {
    constructor({ text, style }) { super(); Object.assign(this, { text, style, width: text.length * 8, anchor: { set() {} } }); }
  }
  class Graphics extends Node {
    constructor() { super(); this.calls = []; }
    poly(pts) { this.calls.push(['poly', pts]); return this; }
    circle(...a) { this.calls.push(['circle', ...a]); return this; }
    fill(f) { this.calls.at(-1).push(f); return this; }
  }
  return { Container: Node, Text, Graphics };
}

describe('the white signs', () => {
  it('a box\'s is narrower at the top and stands on the box; furniture\'s has a cut end', () => {
    const [x0, y0, x1, , x2, y2, x3] = signOutline('sign', 40);
    assert.ok(x0 > x3 && x1 < x2, 'the top is narrower');
    assert.deepEqual([y0, y2], [-SHOP_SIGN.height, 0]);
    assert.equal(signOutline('tag', 40).length, 12);
  });

  it('a sign has its shadow under it all round, a tag its hole, and neither is ever turned over', () => {
    for (const kind of ['sign', 'tag']) {
      const sign = createShopSign(fakePixi(), 1250, kind);
      const [g, text] = sign.children;
      assert.equal(text.text, '1,250₡');
      assert.equal(sign.scale.x, 1);
      const white = g.calls.findIndex((c) => c.at(-1).color === 0xffffff);
      assert.equal(white, SHOP_SIGN.shadow.length, 'the shadow is drawn first');
      assert.ok(Math.min(...g.calls[0][1]) < Math.min(...g.calls[white][1]), 'and reaches past the sign');
      assert.equal(g.calls.some((c) => c[0] === 'circle'), kind === 'tag');
    }
  });

  it('the signs stand beside the piece, not in it, so a turned piece never mirrors its price', () => {
    assert.match(read('public/js/features/home-storage-feature.js'), /engine\.entityLayer\.addChild\(tag\);/);
    assert.match(read('public/js/features/home-street-mp-feature.js'), /engine\.entityLayer\.addChild\(tag\);/);
  });
});
