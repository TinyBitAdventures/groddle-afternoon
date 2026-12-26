/**
 * #1456 (I523): buying Wrappable Gift Boxes (`bag_gift_box`) when the 16-slot main pack bar
 * is full sends overflow Gift Boxes to the Magic Rock (up to GIFT_BOX_ROCK_CAP = 10) instead
 * of refusing the sale, while keeping Glitch's no-bag-in-bag rules intact.
 *
 * Run: node --test tests/gift-box-magic-rock-1456.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BAG_DEFS,
  GIFT_BOX_ROCK_CAP,
  PACK_COPY,
  bagAccepts,
  layoutPack,
  mainPackOnly,
  packFullMessage,
  roomFor,
  vendorRockAllowance,
} from '../public/js/pack-slots.js?v=6fbee0de';
import { bagsFeature } from '../public/js/features/bags-feature.js?v=6b62950c';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const game = readFileSync(join(ROOT, 'public/game.js'), 'utf8');

const singles = (n, prefix = 'zz_gift_single_') => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${prefix}${i}`, 1]));

describe('#1456 vendorRockAllowance', () => {
  it('allows up to GIFT_BOX_ROCK_CAP (10) unwrapped Gift Boxes and decreases as rock fills', () => {
    assert.equal(GIFT_BOX_ROCK_CAP, 10);
    const sixteenBags = { bag_bigger: 16 };
    const base = layoutPack(sixteenBags);

    // Room in main pack is still 0 (Gift Boxes never go inside bags).
    assert.equal(mainPackOnly('bag_gift_box'), true);
    assert.equal(bagAccepts(BAG_DEFS.bag_bigger, 'bag_gift_box'), false);
    assert.equal(roomFor(sixteenBags, base.prefs, 'bag_gift_box', 1), 0);

    // Rock allowance starts at 10 and caps at want.
    assert.equal(vendorRockAllowance(sixteenBags, base.prefs, 'bag_gift_box', 1), 1);
    assert.equal(vendorRockAllowance(sixteenBags, base.prefs, 'bag_gift_box', 10), 10);
    assert.equal(vendorRockAllowance(sixteenBags, base.prefs, 'bag_gift_box', 99), 10);
    assert.equal(vendorRockAllowance(sixteenBags, base.prefs, 'bag_gift_box', 0), 0);

    // Decreases as rock.bag_gift_box fills.
    const withThree = { ...sixteenBags, bag_gift_box: 3 };
    assert.equal(layoutPack(withThree, base.prefs).rock.bag_gift_box, 3);
    assert.equal(vendorRockAllowance(withThree, base.prefs, 'bag_gift_box', 10), 7);
    assert.equal(vendorRockAllowance(withThree, base.prefs, 'bag_gift_box', 4), 4);

    // Hits 0 at cap (and stays 0 above cap).
    const atCap = { ...sixteenBags, bag_gift_box: GIFT_BOX_ROCK_CAP };
    assert.equal(layoutPack(atCap, base.prefs).rock.bag_gift_box, 10);
    assert.equal(vendorRockAllowance(atCap, base.prefs, 'bag_gift_box', 1), 0);
    const overCap = { ...sixteenBags, bag_gift_box: GIFT_BOX_ROCK_CAP + 2 };
    assert.equal(vendorRockAllowance(overCap, base.prefs, 'bag_gift_box', 1), 0);

    // Slotted Gift Boxes in the main pack bar do not count against the rock cap.
    const slottedOne = { bag_bigger: 15, bag_gift_box: 1 };
    const slottedLayout = layoutPack(slottedOne);
    assert.equal(slottedLayout.rock.bag_gift_box || 0, 0);
    assert.equal(vendorRockAllowance(slottedOne, slottedLayout.prefs, 'bag_gift_box', 20), 10);
  });

  it('returns 0 for every class other than bag_gift_box', () => {
    const sixteenBags = { bag_bigger: 16 };
    for (const cls of ['apple', 'bag_bigger', 'bag_generic', 'bag_gift_box_wrapped', '']) {
      assert.equal(vendorRockAllowance(sixteenBags, null, cls, 10), 0, cls);
    }
  });
});

describe('#1456 packFullMessage and copy', () => {
  it('returns giftBoxRockFull on buy at rock cap, and buyMainPackFull below cap', () => {
    const sixteenBags = { bag_bigger: 16 };

    // Below cap: existing main-pack-only message stays intact.
    assert.equal(
      packFullMessage(sixteenBags, null, 'bag_gift_box', {}, 'buy'),
      "You can't buy that. Gift Boxes can't go inside bags, so you need an empty slot in your main pack bar.",
    );
    const nineInRock = { ...sixteenBags, bag_gift_box: GIFT_BOX_ROCK_CAP - 1 };
    assert.equal(
      packFullMessage(nineInRock, null, 'bag_gift_box', {}, 'buy'),
      "You can't buy that. Gift Boxes can't go inside bags, so you need an empty slot in your main pack bar.",
    );

    // At cap on buy: returns giftBoxRockFull (even if bags are full too).
    const atCap = { ...sixteenBags, bag_gift_box: GIFT_BOX_ROCK_CAP };
    assert.equal(
      packFullMessage(atCap, null, 'bag_gift_box', {}, 'buy'),
      PACK_COPY.giftBoxRockFull(GIFT_BOX_ROCK_CAP),
    );
    const allFullAtCap = { bag_generic: 16, ...singles(160), bag_gift_box: GIFT_BOX_ROCK_CAP };
    assert.equal(
      packFullMessage(allFullAtCap, null, 'bag_gift_box', {}, 'buy'),
      PACK_COPY.giftBoxRockFull(GIFT_BOX_ROCK_CAP),
    );

    // Pickup at cap still reports the main-pack-bar pickup message (not the buy rock-cap line).
    assert.equal(
      packFullMessage(atCap, null, 'bag_gift_box', {}, 'pickupDisabled'),
      "Gift Boxes can't go inside bags. Free a slot in your main pack bar.",
    );
  });

  it('new player-facing copy has no em-dashes or en-dashes', () => {
    const lines = [
      PACK_COPY.giftBoxToRockHint,
      PACK_COPY.giftBoxRockFull(),
      PACK_COPY.giftBoxBoughtToRock(1),
      PACK_COPY.giftBoxBoughtToRock(3),
    ];
    for (const line of lines) {
      assert.doesNotMatch(line, /[—–]/, line);
    }
    assert.equal(PACK_COPY.giftBoxBoughtToRock(1), ' It went to your magic rock until you free a main pack slot.');
    assert.equal(PACK_COPY.giftBoxBoughtToRock(3), ' 3 went to your magic rock until you free main pack slots.');
  });
});

describe('#1456 layoutPack + bagsFeature lifecycle', () => {
  it('16 bags -> buy 2 Gift Boxes -> wait in magic rock -> drop 1 bag -> 1 moves to main pack', () => {
    const notices = [];
    const engine = {
      mode: 'multiplayer',
      inv: { bag_bigger: 16 },
      started: true,
      setData() {},
      pushActivity(line) { notices.push(line); },
      toast() {},
      param: () => null,
    };

    bagsFeature.restore({ v: 1, migrated: true }, engine);
    const initial = bagsFeature.packLayout(engine);
    assert.equal(initial.used, 16);
    assert.equal(initial.free, 0);
    assert.equal(bagsFeature.packRoom('bag_gift_box', 2, engine), 0);
    assert.equal(bagsFeature.packVendorRockRoom('bag_gift_box', 10, engine), 10);

    // Buy 2 Gift Boxes while all 16 main slots hold Bigger Bags.
    engine.inv.bag_gift_box = 2;
    const afterBuy = bagsFeature.packLayout(engine);
    assert.equal(afterBuy.rock.bag_gift_box, 2);
    assert.equal(afterBuy.rockStacks, 2);
    assert.equal(afterBuy.slotted.bag_gift_box || 0, 0);
    for (const box of Object.values(afterBuy.bags)) {
      assert.ok(!box.slots.some((s) => s.cls === 'bag_gift_box'), 'Gift Boxes never go inside bags');
    }
    assert.equal(bagsFeature.packVendorRockRoom('bag_gift_box', 10, engine), 8);

    // Drop 1 Bigger Bag: 1 Gift Box automatically moves from the magic rock into the freed main pack slot.
    notices.length = 0;
    engine.inv.bag_bigger = 15;
    const afterDropOne = bagsFeature.packLayout(engine);
    assert.equal(afterDropOne.pack.slots.filter((s) => s.cls === 'bag_gift_box').length, 1);
    assert.equal(afterDropOne.slotted.bag_gift_box, 1);
    assert.equal(afterDropOne.rock.bag_gift_box, 1);
    assert.equal(bagsFeature.packVendorRockRoom('bag_gift_box', 10, engine), 9);
    assert.ok(notices.some((line) => line.startsWith('Your magic rock gave back ')), `expected magic rock return notice, got: ${JSON.stringify(notices)}`);

    // Drop a second Bigger Bag: the remaining Gift Box also moves into the main pack bar.
    engine.inv.bag_bigger = 14;
    const afterDropTwo = bagsFeature.packLayout(engine);
    assert.equal(afterDropTwo.pack.slots.filter((s) => s.cls === 'bag_gift_box').length, 2);
    assert.equal(afterDropTwo.slotted.bag_gift_box, 2);
    assert.deepEqual(afterDropTwo.rock, {});
  });
});

describe('#1456 game.js vendor wiring', () => {
  it('wires packVendorRockRoom, giftBoxToRockHint, and giftBoxBoughtToRock in vendor buy UI', () => {
    assert.match(game, /features\.query\('packVendorRockRoom', vendorSelected, VENDOR_MAX_BUY, engine\)/);
    assert.match(game, /features\.query\('packVendorRockRoom', vendorSelected, vendorQty - fit, engine\)/);
    assert.match(game, /vendor-slot-fit vendor-rock-hint/);
    assert.match(game, /PACK_COPY\.giftBoxToRockHint/);
    assert.match(game, /PACK_COPY\.giftBoxBoughtToRock\(toRock\)/);
    assert.match(game, /isBuy && totalFit === 0/);
    assert.match(game, /\? \{ ok: false, reason: 'pack_full', msgs: \[features\.query\('packFullMessage', vendorSelected, 'buy', engine\) \|\| PACK_COPY\.buyNone\] \}/);
  });
});
