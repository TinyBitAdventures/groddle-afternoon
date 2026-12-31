/**
 * #1136 part 1 (Austin 2026-12-10: "Make attic stacks owner-only, like furniture"):
 * in Glitch, takeable_drop set house_lock only on furniture plats (plats[i].source,
 * items/include/takeable.js 179-198), so attic stacks went to the shared floor and visitors
 * could pick them up. Now attic stacks are owner-only like furniture:
 * - Pack drops and moves into the attic stay in the owner's save (decor: true, never shared),
 *   and moving a shared stack into the attic claims it into the save.
 * - Pre-existing shared stacks already in an attic refuse visitor pickups (verbs greyed,
 *   groundPickupRefused blocks them, server drops.go refuses with "locked"), while the owner
 *   still sees them marked as locked to them and can pick them up.
 * - Non-attic spots (room floor, back yard, roof, home street, Tower floors, public streets)
 *   stay shared as before.
 *
 * Run: node --test tests/attic-owner-only-1136.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { dropsMpFeature } from '../public/js/features/drops-mp-feature.js?fresh=attic1136';
import * as dropsMp from '../public/js/drops-mp.js?v=d9236de7';
import { homeStackMark } from '../public/js/home-stack-marks.js?v=34aa6132';
import { likeStackAt } from '../public/js/world-items.js?v=48d94802';

const SPIKE = join(import.meta.dirname, '..');
const { DROP_TEXT, isHouseAtticStack, atticPickupRule } = dropsMp;
const TABLE = { items: { apple: { max: 50 } }, untradeable: {} };
const settle = () => new Promise((r) => setTimeout(r, 30));

function fakeClient(meId, street) {
  const handlers = {};
  return {
    state: 'online',
    street,
    me: { id: meId, name: meId === 7 ? 'Ada' : 'Bo' },
    sent: [],
    on(ev, fn) { (handlers[ev] ||= []).push(fn); return () => {}; },
    send(kind, payload) { this.sent.push([kind, payload]); return true; },
    emit(ev, msg) { for (const fn of handlers[ev] || []) fn(msg); },
  };
}

describe('#1136 part 1: attic stacks are owner-only, like furniture', () => {
  it('pure attic band matches house attics only (not floor, yard, roof, home street, Tower or public street)', () => {
    assert.equal(typeof isHouseAtticStack, 'function', 'isHouseAtticStack exported from drops-mp.js');
    assert.equal(typeof atticPickupRule, 'function', 'atticPickupRule exported from drops-mp.js');

    for (const st of ['HOUSE_7', 'HOUSE_7_1', 'HOUSE_7_2']) {
      assert.equal(isHouseAtticStack(st, 300, 153), true, `${st} attic floor`);
      assert.equal(atticPickupRule(st, 300, 153, 9), DROP_TEXT.locked, `${st} visitor refused`);
      assert.equal(atticPickupRule(st, 300, 153, 7), '', `${st} owner allowed`);
    }
    // Non-attic coordinates inside a house
    for (const [label, x, y] of [
      ['room floor', 300, 620],
      ['ceiling height', 300, 207],
      ['ceiling float', 300, 197],
      ['back yard ground', -200, 680],
      ['back yard air at attic y', -200, 153],
      ['plain roof', 300, -16],
      ['roof top', 300, -66],
    ]) {
      assert.equal(isHouseAtticStack('HOUSE_7', x, y), false, label);
      assert.equal(atticPickupRule('HOUSE_7', x, y, 9), '', `${label} visitor allowed`);
    }
    // Other street types at attic y
    for (const st of ['HOME_7', 'TOWER_7_0', 'TOWER_7_9', 'LLI32G3NUTD100I', 'APT_7', 'TREE_7', 'RH_HOME_INT']) {
      assert.equal(isHouseAtticStack(st, 300, 153), false, st);
      assert.equal(atticPickupRule(st, 300, 153, 9), '', `${st} visitor allowed`);
    }
  });

  describe('pre-existing shared stacks in an attic: refused to visitors, locked-marked for owner', () => {
    const client = fakeClient(9, 'HOUSE_7');
    let own = false;
    let host;
    const engine = {
      mode: 'multiplayer',
      started: true,
      streetTsid: 'VISIT_HOUSE_7',
      dropTsid: 'VISIT_HOUSE_7',
      inv: {},
      player: { x: 1050, y: 220 },
      query(hook, ...args) {
        if (hook === 'realtimeClient') return client;
        if (hook === 'homeDropOrigin') return { owner: 7, room: 'interior', floor: 0, houseX: 750, own };
        return host.query(hook, ...args);
      },
      collect: () => [],
      redrawDroppedStacks: () => {},
      setData: () => {},
      toast: () => {},
      pushActivity: () => {},
      playSound: () => {},
      floatText: () => {},
      refreshPack: () => {},
      save: () => {},
    };
    const ATTIC_ID = 'drop-000000000000aa01';
    const FLOOR_ID = 'drop-000000000000bb01';
    const ROOF_ID = 'drop-000000000000cc01';

    before(async () => {
      globalThis.document = { baseURI: 'https://groddle.localhost/' };
      globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
      globalThis.fetch = async (url) => {
        const body = String(url).includes('trade-items.json') ? TABLE : { drops: [] };
        return { status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
      };
      host = createFeatureHost([dropsMpFeature]);
      dropsMpFeature.init(engine);
      dropsMpFeature.onTick(16, 0, engine);
      await settle();
      client.emit('msg:ground_state', {
        street: 'HOUSE_7',
        stacks: [
          { id: ATTIC_ID, c: 'apple', n: 5, x: 300, y: 153, by: { id: 7, name: 'Ada' }, at: 1 },
          { id: FLOOR_ID, c: 'apple', n: 5, x: 300, y: 620, by: { id: 7, name: 'Ada' }, at: 1 },
          { id: ROOF_ID, c: 'apple', n: 5, x: 300, y: -16, by: { id: 7, name: 'Ada' }, at: 1 },
        ],
      });
    });

    after(() => {
      delete globalThis.document;
      delete globalThis.GRODDLE_MP_BOOT;
      delete globalThis.fetch;
      delete globalThis.groddleDrops;
    });

    it('visitor sees Pick up greyed and groundPickupRefused on an attic stack, not on room floor or roof', () => {
      own = false;
      client.me = { id: 9, name: 'Bo' };
      const shown = dropsMpFeature.sharedDroppedStacks('VISIT_HOUSE_7', engine);
      const attic = shown.find((s) => s.id === ATTIC_ID);
      const floor = shown.find((s) => s.id === FLOOR_ID);
      const roof = shown.find((s) => s.id === ROOF_ID);
      assert.ok(attic && floor && roof);

      const verbs = [{ id: 'pickup', label: 'Pick up', enabled: true }];
      const atticTarget = { classId: 'dropped_item', worldItemId: ATTIC_ID, state: attic };
      const floorTarget = { classId: 'dropped_item', worldItemId: FLOOR_ID, state: floor };
      const roofTarget = { classId: 'dropped_item', worldItemId: ROOF_ID, state: roof };

      const decAttic = dropsMpFeature.decorateVerbs(atticTarget, verbs, engine);
      assert.equal(decAttic?.[0]?.enabled, false, 'attic Pick up disabled for visitor');
      assert.equal(decAttic?.[0]?.reason, DROP_TEXT.locked);
      assert.equal(dropsMpFeature.groundPickupRefused(atticTarget, engine), DROP_TEXT.locked);

      assert.equal(dropsMpFeature.decorateVerbs(floorTarget, verbs, engine), null, 'room floor stays enabled');
      assert.equal(dropsMpFeature.groundPickupRefused(floorTarget, engine), null);
      assert.equal(dropsMpFeature.decorateVerbs(roofTarget, verbs, engine), null, 'roof stays enabled');
      assert.equal(dropsMpFeature.groundPickupRefused(roofTarget, engine), null);
    });

    it('W396: Pick up waits while the player who dropped it stands by it: the place comes from its picture, not its state', () => {
      own = false;
      client.me = { id: 9, name: 'Bo' };
      const verbs = [{ id: 'pickup', label: 'Pick up', enabled: true }];
      // As the game makes it (dropped_item): its state has no x or y.
      const state = { id: FLOOR_ID, classTsid: 'apple', count: 5, shared: true, by: { id: 7, name: 'Ada' } };
      const target = { classId: 'dropped_item', worldItemId: FLOOR_ID, state, sprite: { x: 2140, y: 830 } };
      const says = DROP_TEXT.lockedBeside('Ada');
      try {
        globalThis.groddleRealtime = { remotes: new Map([[7, { root: { x: 2200, y: 904 } }]]) };
        const [pick] = dropsMpFeature.decorateVerbs(target, verbs, engine);
        assert.deepEqual([pick.enabled, pick.reason], [false, says]);
        assert.equal(dropsMpFeature.groundPickupRefused(target, engine), says);
        globalThis.groddleRealtime.remotes.get(7).root.x = 2300;
        assert.equal(dropsMpFeature.groundPickupRefused(target, engine), null, 'they walked off');
      } finally { delete globalThis.groddleRealtime; }
    });

    it('owner can pick up their own attic stack and sees it marked as locked (decor), not shared', () => {
      own = true;
      client.me = { id: 7, name: 'Ada' };
      engine.streetTsid = 'RH_HOME_INT';
      engine.dropTsid = 'RH_HOME_INT';
      const shown = dropsMpFeature.sharedDroppedStacks('RH_HOME_INT', engine);
      const attic = shown.find((s) => s.id === ATTIC_ID);
      const floor = shown.find((s) => s.id === FLOOR_ID);
      assert.ok(attic && floor);

      const verbs = [{ id: 'pickup', label: 'Pick up', enabled: true }];
      const atticTarget = { classId: 'dropped_item', worldItemId: ATTIC_ID, state: attic };
      assert.equal(dropsMpFeature.decorateVerbs(atticTarget, verbs, engine), null, 'owner can pick up');
      assert.equal(dropsMpFeature.groundPickupRefused(atticTarget, engine), null);
      assert.equal(attic.atticLocked, true, 'marked atticLocked for owner');
      assert.equal(floor.atticLocked, undefined, 'room floor stays shared');
      assert.equal(homeStackMark({ ownHome: true, fromSave: attic.atticLocked === true, shared: attic.shared === true }), 'decor');
    });
  });

  it('new placements and moves into the attic stay in the owner save (not shared), and never merge with the room floor below', () => {
    const homes = readFileSync(join(SPIKE, 'public/js/features/homes-feature.js'), 'utf8');
    const opts = homes.slice(homes.indexOf('function packDropOpts('), homes.indexOf('function sharedLikeAt('));
    assert.match(opts, /floor: target\?\.on == null && !target\?\.attic(?: && !target\?\.builtInShelf)?,/);
    const sharedLike = homes.slice(homes.indexOf('function sharedLikeAt('), homes.indexOf('let dropTargetsEngine'));
    assert.match(sharedLike, /target\.on != null \|\| target\.attic/);
    const claim = homes.slice(homes.indexOf('function claimShared('), homes.indexOf('function moveSharedOnFloor('));
    assert.match(claim, /if \(target\.on == null && !target\.attic(?: && !target\.builtInShelf)?(?: && !posed)?\) return moveSharedOnFloor\(engine, row, target\);/);
    const mv = homes.slice(homes.indexOf('function moveStack('), homes.indexOf('function shareOwnStack('));
    assert.match(mv, /const locked = target\.on != null \|\| Boolean\(target\.attic\) \|\| Boolean\(target\.builtInShelf\) \|\| posed \|\| floating;/);

    // Attic stack at y=153 does not merge with a floor stack at y=620 at the same x, and does merge with another attic stack.
    const rows = [
      { id: 'floor', classTsid: 'apple', count: 2, x: 500, y: 620 },
      { id: 'attic', classTsid: 'apple', count: 3, x: 505, y: 153 },
    ];
    const moving = { id: 'new', classTsid: 'apple', count: 1, x: 900, y: 620 };
    assert.equal(likeStackAt(rows, moving, 502, null, 12, 153)?.id, 'attic', 'attic merges with attic');
    assert.equal(likeStackAt(rows, moving, 502, null, 12, 620)?.id, 'floor', 'floor merges with floor');
    assert.equal(likeStackAt([rows[0]], moving, 502, null, 12, 153), null, 'attic does not merge with floor below');
  });
});
