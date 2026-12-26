/**
 * R64 (#1280, Austin 2026-12-13 "fix every feature-owned pick up"): the pack-room check every
 * feature's own Pick up goes through. A feature that owns its target answers verbsFor, so the shared
 * check on the plain stacks' menu (bags-feature decorateVerbs pickupRoom) never runs for it; each one
 * asks here instead, for its menu row and again in its action.
 *
 * Glitch's rule (items/include/takeable.js): the pick up verb is disabled "Your inventory is full!"
 * when not one of the stack fits (takeable_pickup_conditions 48, pc.isBagFull: a free slot that can
 * contain it, a bag with room, or a stack of its class under its stackmax, bag.js 443-462), and the
 * pick up itself refuses "Your bag is full!" with the PACK_FULL sound (takeable_pickup 76-79); a part
 * that fits is taken and the rest stays down (addItemStack's remainder, 84-93).
 *
 * Room comes from the bags feature (packRoom: bags, sorting and no_bag classes, a stack that tops up
 * one already held needs no free slot), else pack-slots roomFor. A dropped bag with things in it needs
 * room for itself with them inside (packBagRoom), as the plain stacks' pick up asks.
 *
 * `take` names what comes into the pack: a class id, or { cls, count, contents, extra }; `extra` is
 * more stacks that come with it ([{ cls, count }], a Note Pole's note), each judged on the pack with
 * what came before it added.
 *
 * tests/r64-feature-pickup-room.test.js finds every feature-owned pick up verb and fails on one that
 * does not go through packPickupVerb / packPickupRow (menu) and packPickupRefused (action).
 */

import { isBagClass, packFullMessage, roomFor } from './pack-slots.js?v=6fbee0de';

const whole = (n, min = 1) => Math.max(min, Math.floor(Number(n) || 0));

function takeSpec(take) {
  if (typeof take === 'string') return { cls: take, count: 1, contents: null, extra: [] };
  return {
    cls: String(take?.cls || ''),
    count: whole(take?.count),
    contents: Array.isArray(take?.contents) && take.contents.length ? take.contents : null,
    extra: (Array.isArray(take?.extra) ? take.extra : []).filter((e) => e?.cls).map((e) => ({ cls: String(e.cls), count: whole(e.count) })),
  };
}

/** How many of `count` of `cls` the pack (engine.inv, or `inv`) can take now. */
function roomOf(engine, cls, count, inv = engine?.inv) {
  // packRoom reads only the pack: a trial pack goes as { inv }, as street-furniture's paper check does.
  const on = inv === engine?.inv ? engine : { inv };
  const asked = engine?.query?.('packRoom', cls, count, on);
  if (typeof asked === 'number' && Number.isFinite(asked)) return Math.max(0, Math.floor(asked));
  return roomFor(inv || {}, null, cls, count);
}

/**
 * How many of the stack come into the pack now: 0 when none fits (or what comes with it does not),
 * else up to its count. A bag with things in it comes whole or not at all.
 */
export function packPickupRoom(engine, take) {
  const t = takeSpec(take);
  if (!t.cls) return 0;
  if (isBagClass(t.cls) && t.contents) {
    const asked = engine?.query?.('packBagRoom', t.cls, t.contents, engine);
    if (asked === false) return 0;
    if (asked !== true && roomOf(engine, t.cls, 1) < 1) return 0;
    return 1;
  }
  const room = Math.min(t.count, roomOf(engine, t.cls, t.count));
  if (room < 1 || !t.extra.length) return room;
  // What comes with it is judged on the pack with the stack in.
  let inv = { ...(engine?.inv || {}), [t.cls]: (Number(engine?.inv?.[t.cls]) || 0) + room };
  for (const e of t.extra) {
    if (roomOf(engine, e.cls, e.count, inv) < e.count) return 0;
    inv = { ...inv, [e.cls]: (Number(inv[e.cls]) || 0) + e.count };
  }
  return room;
}

/** Which class (and trial pack) in `take` ran out of room, or null when the whole take fits. */
function missingTake(engine, take) {
  const t = takeSpec(take);
  if (!t.cls) return null;
  if (isBagClass(t.cls) && t.contents) {
    const asked = engine?.query?.('packBagRoom', t.cls, t.contents, engine);
    if (asked === false) return { cls: t.cls, inv: engine?.inv };
    if (asked !== true && roomOf(engine, t.cls, 1) < 1) return { cls: t.cls, inv: engine?.inv };
    return null;
  }
  const room = Math.min(t.count, roomOf(engine, t.cls, t.count));
  if (room < 1) return { cls: t.cls, inv: engine?.inv };
  if (!t.extra.length) return null;
  let inv = { ...(engine?.inv || {}), [t.cls]: (Number(engine?.inv?.[t.cls]) || 0) + room };
  for (const e of t.extra) {
    if (roomOf(engine, e.cls, e.count, inv) < e.count) return { cls: e.cls, inv };
    inv = { ...inv, [e.cls]: (Number(inv[e.cls]) || 0) + e.count };
  }
  return null;
}

/**
 * Why `cls` did not fit: bags-feature packFullMessage (with its prefs) when present, else pack-slots
 * packFullMessage (#1654: a no_bag item like npc_crafty_bot explains that it needs a main-pack slot
 * when bags still have room, instead of the generic "Your inventory is full!" / "Your bag is full!").
 */
function fullMessageOf(engine, miss, kind) {
  const on = miss.inv === engine?.inv ? engine : { inv: miss.inv };
  const asked = engine?.query?.('packFullMessage', miss.cls, kind, on);
  if (typeof asked === 'string' && asked) return asked;
  return packFullMessage(miss.inv || {}, null, miss.cls, {}, kind);
}

/** The menu's reason: '' when some of it fits, else packFullMessage ('pickupDisabled'). */
export function packPickupFull(engine, take) {
  const miss = missingTake(engine, take);
  return miss ? fullMessageOf(engine, miss, 'pickupDisabled') : '';
}

/**
 * A pick up row with the room check on it: greyed with `full` (packPickupFull) when the pack can't
 * take the stack. A row its feature already refuses keeps its own reason (canPickup comes first in
 * takeable_pickup_conditions). Pure: modules with no engine take `full` from their feature.
 */
export function packPickupRow(full, row) {
  if (!full || row?.enabled === false) return row;
  return { ...row, enabled: false, reason: full };
}

/** packPickupRow with the room asked of the engine's pack now. */
export function packPickupVerb(engine, take, row) {
  return packPickupRow(row?.enabled === false ? '' : packPickupFull(engine, take), row);
}

/**
 * The pick up's own check, for a menu opened before the pack filled (or a drag onto the pack): true
 * when nothing of the stack fits, after saying so with PACK_FULL and packFullMessage ('pickupFull')
 * on screen and in the log. False when it may go ahead (packPickupRoom says how much).
 */
export function packPickupRefused(engine, take) {
  const miss = missingTake(engine, take);
  if (!miss) return false;
  const msg = fullMessageOf(engine, miss, 'pickupFull');
  engine?.playSound?.('PACK_FULL', { volume: 0.6 });
  engine?.toast?.(msg, 2600);
  engine?.pushActivity?.(msg);
  engine?.setData?.('packLast', msg);
  return true;
}
