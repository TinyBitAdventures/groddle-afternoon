/**
 * #1280: the Crafty Bot went to the magic rock when picked up with every top-level pack slot taken
 * (bags with room do not help). npc_crafty_bot is tagged no_bag (GSJS items/npc_crafty_bot.js
 * 3522-3526; every bag's canContain refuses hasTag('no_bag')), so only a top-level slot holds it,
 * and Glitch refused the pick up then: "Your inventory is full!" (include/takeable.js 47, 74-77).
 * The bot's own menu offered pick up always and pickUp added it with no room check; the shared
 * check (bags-feature pickupRoom) never runs for a feature-owned target.
 * Run: node --test tests/r1280-craftybot-pick-up-full.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const { layoutPack, roomFor, PACK_COPY } = await import('../public/js/pack-slots.js?v=e6d9c845');
const { NO_BAG_CLASSES } = await import('../public/js/pack-slots-data.js?v=27047263');
const { craftybotFeature } = await import('../public/js/features/craftybot-feature.js?v=dfa9fe9a');

// 16 top-level slots, all bags with room.
const fullOfBags = () => ({ bag_bigger_pink: 8, bag_bigger_blue: 7, bag_toolbox_red: 1, cherry: 5, pick: 1 });
// One top-level slot free.
const oneFree = () => ({ bag_bigger_pink: 8, bag_bigger_blue: 6, bag_toolbox_red: 1 });

function engineWith(inv, { query = true } = {}) {
  const toasts = [];
  return {
    inv,
    toasts,
    query: query ? (hook, cls, n) => (hook === 'packRoom' ? roomFor(inv, null, cls, n) : null) : undefined,
    toast: (t) => toasts.push(t),
    setData() {},
    refreshPack() {},
  };
}
const pickVerb = (engine) => (craftybotFeature.verbsFor({ classId: 'npc_crafty_bot' }, engine) || []).find((v) => v.id === 'pickup');

describe('#1280 the Crafty Bot needs a top-level pack slot', () => {
  it('the bot is no_bag and only a top-level slot holds it, as in Glitch', () => {
    assert.ok(NO_BAG_CLASSES.has('npc_crafty_bot'));
    const inv = fullOfBags();
    assert.ok(roomFor(inv, null, 'cherry', 1) > 0, 'a bag has room for Cherries');
    assert.equal(roomFor(inv, null, 'npc_crafty_bot', 1), 0);
    assert.equal(layoutPack({ ...inv, npc_crafty_bot: 1 }).rock.npc_crafty_bot, 1, 'added anyway, the rock holds it');
  });

  it('pick up is greyed with the main-pack-slot message when 16 bags fill the bar (#1654)', () => {
    for (const engine of [engineWith(fullOfBags()), engineWith(fullOfBags(), { query: false })]) {
      const pick = pickVerb(engine);
      assert.ok(pick, 'the bot on the floor offers pick up');
      assert.equal(pick.enabled, false);
      assert.equal(pick.reason, PACK_COPY.pickupMainPackFull("That can't go inside a bag"));
    }
  });

  it('pick up stays offered with a top-level slot free', () => {
    const pick = pickVerb(engineWith(oneFree()));
    assert.equal(pick.enabled, true);
    assert.equal(pick.reason, '');
  });

  it('pickUp itself refuses with a full pack: the bot stays out of the pack and off the rock', () => {
    const engine = engineWith(fullOfBags());
    craftybotFeature.runVerb({ classId: 'npc_crafty_bot' }, 'pickup', engine);
    assert.equal(engine.inv.npc_crafty_bot || 0, 0);
    // R64 / #1654: the pick up refuses via js/pickup-room.js using packFullMessage (explaining main-pack slot when bags have room).
    assert.deepEqual(engine.toasts, [PACK_COPY.pickupMainPackFull("That can't go inside a bag")]);
    assert.equal(pickVerb(engine)?.id, 'pickup', 'still on the floor');
  });
});
