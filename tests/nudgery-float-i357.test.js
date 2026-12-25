/**
 * I357 (W10, Austin Option B + Note): Mid-air item placement added to Nudgery III
 * (`nudgery_3`, Steward), restricted to owned home streets and interiors only with
 * strong anti-abuse balance.
 *
 * Run: node --test tests/nudgery-float-i357.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  NUDGERY_3,
  NUDGERY_3_SKILL,
  NUDGERY_FLOAT_MAX_PER_ROOM,
  NUDGERY_FLOAT_ROOMS,
  NUDGERY_FLOAT_TEXT,
  STEWARD_DESCRIPTION,
  canFloatDrop,
  countFloatedStacks,
  isOwnedHomeFloatStreet,
} from '../public/js/nudgery.js?v=50f81283';
import { floatsWhereDropped } from '../public/js/item-floats-data.js?v=9e0726de';
import {
  createDroppedItemState,
  dropInventoryStack,
  listDroppedStacks,
  parseDroppedItemState,
  placeDroppedBag,
  serializeDroppedItemState,
  setDownStack,
} from '../public/js/world-items.js?v=09176fcf';
import { restingStackYAt } from '../public/js/walk-surface.js?v=a5f17b4c';
import { settleStacksOntoFloor } from '../public/js/features/homes-feature.js?v=ddf41a76';
import { DROP_TEXT, dropRefusalText, likeSharedStack, normalizeGroundStack } from '../public/js/drops-mp.js?v=ee0c9f48';
import { dropsMpFeature } from '../public/js/features/drops-mp-feature.js?fresh=i357';
import { ownerStacksFor } from '../public/js/neighbours-mp.js?v=624fbe67';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

describe('I357 Nudgery III skill gate, copy, and owned-home scope', () => {
  it('lives directly inside Nudgery III (no new skill level) with zero em-dashes and cap 40', () => {
    assert.equal(NUDGERY_3, 'nudgery_3');
    assert.equal(NUDGERY_3_SKILL.level, 3);
    assert.equal(NUDGERY_FLOAT_MAX_PER_ROOM, 40);
    assert.match(STEWARD_DESCRIPTION, /mid-air/i);
    assert.match(STEWARD_DESCRIPTION, /40/);
    assert.ok(!/—/.test(STEWARD_DESCRIPTION), 'STEWARD_DESCRIPTION must have zero em-dashes');
    for (const text of Object.values(NUDGERY_FLOAT_TEXT)) {
      assert.ok(!/—/.test(text), `NUDGERY_FLOAT_TEXT must have zero em-dashes: ${text}`);
    }
    assert.ok(NUDGERY_FLOAT_ROOMS.includes('street'));
    assert.ok(NUDGERY_FLOAT_ROOMS.includes('interior'));
    assert.ok(NUDGERY_FLOAT_ROOMS.includes('tower'));
    assert.ok(NUDGERY_FLOAT_ROOMS.includes('apartment'));
    assert.ok(NUDGERY_FLOAT_ROOMS.includes('treehouse'));
  });

  it('canFloatDrop allows only Nudgery III in owned home streets and interiors', () => {
    const ownedStreets = [
      ['HOME_7', 'street'],
      ['HOUSE_7', 'interior'],
      ['HOUSE_7_1', 'interior'],
      ['HOUSE_7_2', 'interior'],
      ['HOUSE_7-1', 'interior'],
      ['HOUSE_7-2', 'interior'],
      ['APT_7', 'apartment'],
      ['TREE_7', 'treehouse'],
      ['TOWER_7_0', 'tower'],
      ['TOWER_7_8', 'tower'],
      ['RH_HOME_EXT', 'street'],
      ['RH_HOME_INT', 'interior'],
      ['RH_HOME_FLOOR_1', 'interior'],
      ['RH_HOME_FLOOR_2', 'interior'],
      ['RH_HOME_TOWER_0', 'tower'],
      ['RH_HOME_APT', 'apartment'],
      ['RH_HOME_TREE', 'treehouse'],
    ];
    for (const [street, room] of ownedStreets) {
      assert.equal(isOwnedHomeFloatStreet(street), true, `${street} should match owned home street`);
      assert.equal(canFloatDrop({ skills: ['nudgery_3'], isOwnHome: true, street, room }), true, `${street} (${room}) allowed with nudgery_3`);
      assert.equal(canFloatDrop({ skills: new Set(['nudgery_3']), isOwnHome: true, street, room }), true, `${street} Set allowed`);
      assert.equal(canFloatDrop({ skills: ['nudgery_1', 'nudgery_2'], isOwnHome: true, street, room }), false, `${street} refused without nudgery_3`);
      assert.equal(canFloatDrop({ skills: ['nudgery_3'], isOwnHome: false, street, room }), false, `${street} refused when not owner`);
    }
  });

  it('canFloatDrop strictly refuses public streets, Group Halls, other players homes, and quest rooms', () => {
    const blocked = [
      ['LA5101HF7F429V', ''],
      ['GIF12PMQ5121D68', 'street'],
      ['MPH_9', 'street'],
      ['MPH_9_IN', 'interior'],
      ['MPH_9_APT', 'apartment'],
      ['HALL_7', 'hall'],
      ['HALLCLUB_5', 'hall'],
      ['HALLLIB_5', 'library'],
      ['PARTY_AB12', ''],
      ['RACE_R1', ''],
      ['QI_ROOM', 'quest'],
      ['QUEST_1', 'quest'],
    ];
    for (const [street, room] of blocked) {
      assert.equal(isOwnedHomeFloatStreet(street), false, `${street} must not match owned home street`);
      assert.equal(canFloatDrop({ skills: ['nudgery_3'], isOwnHome: true, street, room }), false, `${street} must be refused even if isOwnHome is spoofed`);
    }
    assert.equal(canFloatDrop({ skills: ['nudgery_3'], isOwnHome: true, room: 'hall' }), false);
    assert.equal(canFloatDrop({ skills: ['nudgery_3'], isOwnHome: true, room: 'quest' }), false);
    assert.equal(canFloatDrop({ skills: [], isOwnHome: true, street: 'HOME_7' }), false);
  });

  it('countFloatedStacks counts only floated non-physics-exempt stacks', () => {
    const stacks = [
      { id: 'a', classTsid: 'apple', float: true },
      { id: 'b', classTsid: 'plank', float: true },
      { id: 'c', classTsid: 'apple', float: false },
      { id: 'd', classTsid: 'apple' },
      { id: 'e', classTsid: 'npc_cubimal_fox', float: true },
      { id: 'f', classTsid: 'furniture_chair', float: true },
    ];
    assert.equal(countFloatedStacks(stacks, floatsWhereDropped), 2);
  });
});

describe('I357 solo persistence and reload physics (world-items, walk-surface, homes-feature)', () => {
  const FLOOR = 620;
  const platforms = [{ id: 'floor', x1: 0, y1: FLOOR, x2: 2000, y2: FLOOR }];

  it('persists float: true and mid-air y across serialize/parse and never falls on settleStacksOntoFloor', () => {
    const state = createDroppedItemState();
    const inv = { apple: 5, plank: 2 };
    const floated = dropInventoryStack(state, inv, 'RH_HOME_INT', 'apple', 2, { x: 400, y: 360 }, { float: true, now: 100 });
    assert.equal(floated.ok, true);
    assert.equal(floated.stack.float, true);
    assert.equal(floated.stack.y, 360);

    // A standard drop near the floated stack does NOT merge into it.
    const normal = dropInventoryStack(state, inv, 'RH_HOME_INT', 'apple', 1, { x: 402, y: 365 }, { now: 101 });
    assert.equal(normal.ok, true);
    assert.equal(normal.merged, false);
    assert.equal(normal.stack.float, undefined);

    // Floated bags and setDownStack also preserve float: true.
    const bag = placeDroppedBag(state, 'RH_HOME_INT', 'bag_generic', [{ classTsid: 'apple', count: 1 }], { x: 500, y: 390 }, { float: true, now: 102 });
    assert.equal(bag.stack.float, true);
    const placed = setDownStack(state, 'RH_HOME_INT', 'plank', 1, { x: 550, y: 410 }, { float: true, now: 103 });
    assert.equal(placed.ok, true);

    // Round-trip save/reload preserves float: true and y.
    const reloaded = parseDroppedItemState(serializeDroppedItemState(state));
    const rows = listDroppedStacks(reloaded, 'RH_HOME_INT');
    assert.equal(rows.length, 4);
    const liveRows = reloaded.streets.RH_HOME_INT;
    const moved = settleStacksOntoFloor(liveRows, platforms);
    assert.equal(moved, 1, 'only the non-floated apple falls onto the floor');

    const byClass = (c, fl) => liveRows.find((r) => r.classTsid === c && Boolean(r.float) === fl);
    assert.equal(byClass('apple', true).y, 360, 'floated apple stays mid-air after reload');
    assert.equal(byClass('apple', false).y, FLOOR, 'standard apple still falls to floor');
    assert.equal(byClass('bag_generic', true).y, 390, 'floated bag stays mid-air after reload');
    assert.equal(byClass('plank', true).y, 410, 'floated plank stays mid-air after reload');

    // restingStackYAt also keeps floated stacks mid-air and snaps standard ones.
    assert.equal(restingStackYAt(platforms, 400, 360, { place: 'room', floats: true }), 360);
    assert.equal(restingStackYAt(platforms, 400, 360, { place: 'room', floats: false }), FLOOR);
  });

  it('ownerStacksFor preserves float: true for visitors viewing owner-saved stacks', () => {
    const view = {
      owner: { id: 7, name: 'Ada' },
      stacks: [
        { id: 'w1', place: 'house', c: 'apple', n: 1, x: 200, y: 380, float: true },
        { id: 'w2', place: 'house', c: 'apple', n: 1, x: 240, y: 620 },
      ],
    };
    const out = ownerStacksFor(view, 'interior', { floor: 0, roomX: 640, tsid: 'MPH_7_IN' });
    assert.equal(out[0].float, true);
    assert.equal(out[0].y, 380);
    assert.equal(out[1].float, undefined);
  });
});

describe('I357 multiplayer protocol (drops-mp.js and drops-mp-feature.js)', () => {
  it('normalizeGroundStack preserves float: true and likeSharedStack never merges floated stacks', () => {
    const OP1 = 'drop-00000000000000a1';
    const OP2 = 'drop-00000000000000a2';
    const s1 = normalizeGroundStack({ id: OP1, c: 'apple', n: 1, x: 300, y: 380, float: true, by: { id: 7, name: 'Ada' }, at: 1 }, 'HOUSE_7', 7);
    const s2 = normalizeGroundStack({ id: OP2, c: 'apple', n: 1, x: 300, y: 620, by: { id: 7, name: 'Ada' }, at: 2 }, 'HOUSE_7', 7);
    assert.equal(s1.float, true);
    assert.equal(s2.float, undefined);

    const row = { max: 50 };
    assert.equal(likeSharedStack([s2], 'HOUSE_7', { c: 'apple', x: 300, y: 380, by: 7, float: true }, row), null, 'floated drop must not merge into floor stack');
    assert.equal(likeSharedStack([s1], 'HOUSE_7', { c: 'apple', x: 300, y: 380, by: 7 }, row), null, 'normal drop must not merge into floated stack');
    assert.equal(likeSharedStack([s2], 'HOUSE_7', { c: 'apple', x: 305, y: 620, by: 7 }, row)?.id, OP2, 'normal drops still merge normally');

    assert.equal(dropRefusalText({ why: 'float_place' }), DROP_TEXT.floatPlace);
    assert.equal(dropRefusalText({ why: 'float_cap' }), DROP_TEXT.floatCap);
    assert.equal(dropRefusalText({ why: 'float_bounds' }), DROP_TEXT.floatBounds);
    assert.equal(dropRefusalText({ why: 'float_skill' }), DROP_TEXT.floatSkill);
  });

  function fakeClient(street = 'HOUSE_7') {
    const handlers = {};
    return {
      state: 'online',
      street,
      me: { id: 7, name: 'Ada' },
      sent: [],
      on(ev, fn) { (handlers[ev] ||= []).push(fn); return () => {}; },
      send(kind, payload) { this.sent.push([kind, payload]); return true; },
      emit(ev, msg) { for (const fn of handlers[ev] || []) fn(msg); },
    };
  }

  it('sends float: true on ground_drop only when opted in at own home and keeps pack intact on server refusal', async () => {
    const client = fakeClient('HOUSE_7');
    const toasts = [];
    const applied = new Set();
    let ownHome = true;
    const engine = {
      mode: 'multiplayer',
      started: true,
      streetTsid: 'RH_HOME_INT',
      dropTsid: 'RH_HOME_INT',
      inv: { apple: 3 },
      player: { x: 940, y: 420 },
      query(hook, a) {
        if (hook === 'realtimeClient') return client;
        if (hook === 'homeDropOrigin') return { owner: 7, room: 'interior', floor: 0, houseX: 640, own: ownHome };
        if (hook === 'ledgerReceipt') {
          if (applied.has(a)) return false;
          applied.add(a);
          return true;
        }
        return null;
      },
      redrawDroppedStacks: () => {},
      setData: () => {},
      toast: (m) => toasts.push(m),
      pushActivity: () => {},
      playSound: () => {},
      floatText: () => {},
      refreshPack: () => {},
      save: () => {},
    };
    globalThis.document = { baseURI: 'https://groddle.localhost/' };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.fetch = async (url) => {
      const body = String(url).includes('trade-items.json') ? { items: { apple: { max: 50 } }, untradeable: {} } : { drops: [] };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
    };
    try {
      dropsMpFeature.init(engine);
      dropsMpFeature.onTick(16, 0, engine);
      await new Promise((r) => setTimeout(r, 30));
      client.emit('msg:ground_state', { street: 'HOUSE_7', stacks: [] });

      // Explicit opt-in float drop in own home sends float: true on the wire.
      assert.equal(dropsMpFeature.sharedDrop({ classTsid: 'apple', count: 1, x: 940, y: 400, float: true }, engine), true);
      await new Promise((r) => setTimeout(r, 30));
      const sent = client.sent.find(([k]) => k === 'ground_drop');
      assert.ok(sent, 'ground_drop sent');
      assert.equal(sent[1].float, true);
      assert.equal(sent[1].y, 400);

      // Optimistic pending stack carries float: true while waiting.
      const drawn = dropsMpFeature.sharedDroppedStacks('RH_HOME_INT', engine);
      assert.equal(drawn.length, 1);
      assert.equal(drawn[0].float, true);

      // Server refusal (e.g. float_cap) keeps item in pack and does NOT fall back to dropOwn.
      client.emit('msg:ground_dropped', { ref: sent[1].ref, status: 'refused', why: 'float_cap', text: DROP_TEXT.floatCap, stack: null });
      assert.equal(engine.inv.apple, 3, 'item remains in pack on float_cap refusal');
      assert.equal(toasts.at(-1), DROP_TEXT.floatCap);

      // Visitor (ownHome === false) is refused locally before sending.
      ownHome = false;
      const beforeCount = client.sent.length;
      assert.equal(dropsMpFeature.sharedDrop({ classTsid: 'apple', count: 1, x: 940, y: 400, float: true }, engine), true);
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(client.sent.length, beforeCount, 'non-owner float drop is not sent');
      assert.equal(toasts.at(-1), DROP_TEXT.floatPlace);
    } finally {
      delete globalThis.document;
      delete globalThis.GRODDLE_MP_BOOT;
      delete globalThis.fetch;
      delete globalThis.groddleDrops;
    }
  });
});

describe('I357 game.js opt-in UX and rendering wiring', () => {
  const game = read('public/game.js');

  it('offers explicit Float here verb gated by canFloatDropHere and honors stack.float in restingStackY', () => {
    assert.match(game, /attrs:\s*'data-pack-float-drop'/);
    assert.match(game, /function canFloatDropHere\(\)/);
    assert.match(game, /floats: floatsWhereDropped\(stack\?\.classTsid\) \|\| stack\?\.float === true/);
    assert.match(game, /countFloatedStacks\(groundStacks\(engine\), floatsWhereDropped\) >= NUDGERY_FLOAT_MAX_PER_ROOM/);
  });
});

describe('I357 site LedgerDrop.php float wire, persistence, and skill check', { skip: skipWithoutSite || phpSkip() }, () => {
  const OP = 'drop-000000000000f107';
  const runPhp = (body) => JSON.parse(execFileSync(PHP, ['-r', `require ${JSON.stringify(SITE_DIR)} . '/src/LedgerDrop.php'; use Groddle\\Minn\\LedgerDrop; ${body}`], { encoding: 'utf8' }));

  it('call preserves float: true only when opted in, and stacksOut emits float: true when floated is set', () => {
    const out = runPhp(`echo json_encode([
      'floatCall' => LedgerDrop::call(['op' => '${OP}', 'id' => 7, 'street' => 'HOUSE-7', 'x' => 300, 'y' => 380, 'item' => ['c' => 'apple', 'n' => 1], 'float' => true]),
      'plainCall' => LedgerDrop::call(['op' => '${OP}', 'id' => 7, 'street' => 'HOUSE-7', 'x' => 300, 'y' => 620, 'item' => ['c' => 'apple', 'n' => 1]]),
      'stacks' => LedgerDrop::stacksOut([
        ['id' => '${OP}', 'dropper_id' => 7, 'street' => 'HOUSE-7', 'x' => 300, 'y' => 380, 'floated' => 1, 'class_tsid' => 'apple', 'count' => 1, 'points' => null, 'tag' => null, 'created_at' => '2026-12-20 00:00:00'],
        ['id' => 'drop-000000000000f108', 'dropper_id' => 7, 'street' => 'HOUSE-7', 'x' => 320, 'y' => 620, 'floated' => 0, 'class_tsid' => 'apple', 'count' => 1, 'points' => null, 'tag' => null, 'created_at' => '2026-12-20 00:00:00'],
      ], [7 => 'Ada']),
      'skillConst' => LedgerDrop::FLOAT_SKILL,
    ]);`);
    assert.equal(out.floatCall.float, true);
    assert.equal('float' in out.plainCall, false, 'non-float call omits float key');
    assert.equal(out.stacks[0].float, true);
    assert.equal(out.stacks[0].y, 380);
    assert.equal('float' in out.stacks[1], false);
    assert.equal(out.skillConst, 'nudgery_3');
  });
});
