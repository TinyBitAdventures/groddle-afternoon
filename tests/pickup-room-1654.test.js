/**
 * #1654 (The Catface, R5/R79): Craftybot pickup showed the generic "Your inventory is full!" /
 * "Your bag is full!" message even when the player had plenty of free space inside bags.
 *
 * npc_crafty_bot is a Glitch no_bag item (must sit in a 16-slot main pack bar slot, never inside a
 * bag). js/pickup-room.js previously hardcoded PACK_COPY.pickupDisabled / PACK_COPY.pickupFull
 * instead of using packFullMessage (bags-feature query / pack-slots helper), which explains clearly
 * when a main-pack-only item needs an open slot in the main pack bar.
 *
 * Run: node --test tests/pickup-room-1654.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PACK_COPY, packFullMessage, roomFor } from '../public/js/pack-slots.js?v=38502498';
import { NO_BAG_CLASSES } from '../public/js/pack-slots-data.js?v=27047263';
import { packPickupFull, packPickupRefused, packPickupRoom, packPickupVerb } from '../public/js/pickup-room.js?v=e0863824';
import { craftybotFeature } from '../public/js/features/craftybot-feature.js?v=3ebc62bf';

/** 16 main pack slots occupied by bags that still have empty interior slots. */
const sixteenBagsWithRoom = () => ({ bag_bigger_pink: 8, bag_bigger_blue: 7, bag_toolbox_red: 1, cherry: 5, pick: 1 });

/** All 16 main pack slots occupied by non-bag items (no bag room anywhere). */
const totallyFullPack = () => Object.fromEntries(Array.from({ length: 16 }, (_, i) => [`item_slot_${i}`, 1]));

function makeEngine(inv, { withPackFullQuery = false } = {}) {
  const log = [];
  const data = {};
  return {
    inv,
    log,
    data,
    query(hook, a, b, on) {
      if (hook === 'packRoom') return roomFor(on?.inv || inv, null, a, b);
      if (hook === 'packFullMessage' && withPackFullQuery) return packFullMessage(on?.inv || inv, null, a, {}, b);
      return null;
    },
    playSound: (name) => log.push(`sound:${name}`),
    toast: (msg) => log.push(`toast:${msg}`),
    pushActivity: (msg) => log.push(`activity:${msg}`),
    setData: (k, v) => { data[k] = v; },
    refreshPack() {},
  };
}

describe('#1654 pickup-room uses packFullMessage for main-pack-only items like Craftybot', () => {
  const expectedCraftyMsg = PACK_COPY.pickupMainPackFull("That can't go inside a bag");

  it('npc_crafty_bot with 16 full main slots and open bag slots shows the main-pack-slot message', () => {
    assert.ok(NO_BAG_CLASSES.has('npc_crafty_bot'));
    for (const withPackFullQuery of [false, true]) {
      const engine = makeEngine(sixteenBagsWithRoom(), { withPackFullQuery });

      // Menu disabled reason (packPickupFull / packPickupVerb)
      assert.equal(packPickupRoom(engine, 'npc_crafty_bot'), 0);
      assert.equal(packPickupFull(engine, 'npc_crafty_bot'), expectedCraftyMsg);
      const row = packPickupVerb(engine, 'npc_crafty_bot', { id: 'pickup', label: 'pick up', enabled: true, reason: '' });
      assert.equal(row.enabled, false);
      assert.equal(row.reason, expectedCraftyMsg);
      assert.notEqual(row.reason, PACK_COPY.pickupDisabled);

      // Pickup failure toast / activity / packLast (packPickupRefused)
      assert.equal(packPickupRefused(engine, 'npc_crafty_bot'), true);
      assert.deepEqual(engine.log, [
        'sound:PACK_FULL',
        `toast:${expectedCraftyMsg}`,
        `activity:${expectedCraftyMsg}`,
      ]);
      assert.equal(engine.data.packLast, expectedCraftyMsg);
    }
  });

  it('craftybotFeature verbsFor and runVerb surface the clear main-pack-slot message', () => {
    const engine = makeEngine(sixteenBagsWithRoom(), { withPackFullQuery: true });
    const pick = (craftybotFeature.verbsFor({ classId: 'npc_crafty_bot' }, engine) || []).find((v) => v.id === 'pickup');
    assert.ok(pick);
    assert.equal(pick.enabled, false);
    assert.equal(pick.reason, expectedCraftyMsg);

    craftybotFeature.runVerb({ classId: 'npc_crafty_bot' }, 'pickup', engine);
    assert.equal(engine.inv.npc_crafty_bot || 0, 0);
    assert.ok(engine.log.includes(`toast:${expectedCraftyMsg}`));
    assert.ok(engine.log.includes(`activity:${expectedCraftyMsg}`));
  });

  it('normal items still fit into open bag slots while main pack is full of bags', () => {
    const engine = makeEngine(sixteenBagsWithRoom(), { withPackFullQuery: true });
    assert.ok(packPickupRoom(engine, 'cherry') > 0);
    assert.equal(packPickupFull(engine, 'cherry'), '');
    assert.equal(packPickupRefused(engine, 'cherry'), false);
    assert.deepEqual(engine.log, []);
  });

  it('bags and Gift Boxes also get their specific main-pack-slot message when bags have room', () => {
    const engine = makeEngine(sixteenBagsWithRoom(), { withPackFullQuery: true });
    assert.equal(packPickupFull(engine, 'bag_bigger_pink'), PACK_COPY.pickupMainPackFull("Bags can't go inside other bags"));
    assert.equal(packPickupFull(engine, 'bag_gift_box_wrapped'), PACK_COPY.pickupMainPackFull("Gift Boxes can't go inside bags"));
  });

  it('keeps Glitch standard full-pack copy when no bag has room (all slots genuinely full)', () => {
    const engine = makeEngine(totallyFullPack(), { withPackFullQuery: true });
    assert.equal(packPickupFull(engine, 'npc_crafty_bot'), PACK_COPY.pickupDisabled);
    assert.equal(packPickupFull(engine, 'cherry'), PACK_COPY.pickupDisabled);
    assert.equal(packPickupRefused(engine, 'npc_crafty_bot'), true);
    assert.deepEqual(engine.log, [
      'sound:PACK_FULL',
      `toast:${PACK_COPY.pickupFull}`,
      `activity:${PACK_COPY.pickupFull}`,
    ]);
  });

  it('queries bags-feature packFullMessage hook when available', () => {
    const seen = [];
    const engine = {
      inv: sixteenBagsWithRoom(),
      query(hook, cls, arg) {
        seen.push([hook, cls, arg]);
        if (hook === 'packRoom') return 0;
        if (hook === 'packFullMessage') return 'Custom prefs-aware main-pack message.';
        return null;
      },
      playSound() {},
      toast() {},
      pushActivity() {},
      setData() {},
    };
    assert.equal(packPickupFull(engine, 'npc_crafty_bot'), 'Custom prefs-aware main-pack message.');
    assert.ok(seen.some(([h, c, k]) => h === 'packFullMessage' && c === 'npc_crafty_bot' && k === 'pickupDisabled'));
    assert.equal(packPickupRefused(engine, 'npc_crafty_bot'), true);
    assert.ok(seen.some(([h, c, k]) => h === 'packFullMessage' && c === 'npc_crafty_bot' && k === 'pickupFull'));
  });
});
