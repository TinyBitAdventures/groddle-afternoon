/**
 * #777: the spice stacks that lay on the ground of Glitch's streets lie there again
 * (tools/build-spice-stacks.mjs -> js/spice-stacks-data.js, rules js/spice-stacks.js, feature
 * features/spice-stacks-feature.js). Like the door keys (G610): solo a ground stack that comes back,
 * online one shared stack per spot held by the realtime server (spices.go; spices_test.go has its
 * rules). The respawn is one game day (Glitch's spawner timers were lost; ours, inventions).
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it, mock } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  SPICE_LEFT_OUT,
  SPICE_RESPAWN_MS,
  SPICE_STACKS,
  normalizeSpiceState,
  spiceBackIn,
  spiceSpotId,
  spiceSpotIndex,
  spiceStacksOn,
} from '../public/js/spice-stacks.js?v=2c9916b7';
import { resetSpiceStacksForTest, sharedSpiceStacks, spiceStacksFeature } from '../public/js/features/spice-stacks-feature.js?v=e62d7869';
import { GAME_DAY_MS } from '../public/js/game-day.js?v=72598839';
import { PARTY_SPACES } from '../public/js/party-spaces.js?v=91ce15c5';
import { SPICE_CLASSES } from '../public/js/pack-slots-data.js?v=800f664c';
import { createDroppedItemState, dropInventoryStack, listDroppedStacks, pickupDroppedStack } from '../public/js/world-items.js?v=e3643d5f';
import { isStandable, platformYAt, platformsScreen, streetWidth, streetHeight } from '../public/js/street-model.js?v=a9a05f9d';
import { spiceStacksData } from '../tools/build-realtime-spice-stacks.mjs';
import { serverPath, skipWithoutServer } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const loadStreet = (tsid) => JSON.parse(read(`public/assets/streets/${tsid}.json`));
const locations = join(root, '../streets/mnt/stos/location_data');
const gsjs = join(root, '../glitch-GameServerJS/items');

const EAST_SPICE = 'GM413SQ6LRN58';
const FLIPSIDE = 'GM410QQ0CHARO';

afterEach(() => {
  resetSpiceStacksForTest();
  mock.restoreAll();
});

describe('the spice table', () => {
  it('lays East Spice\'s five and Flipside\'s two stacks, the archived ones', () => {
    const on = (t) => spiceStacksOn(t).map((s) => s.classTsid).sort();
    assert.deepEqual(on(EAST_SPICE), ['all_spice', 'camphor', 'camphor', 'camphor', 'older_spice']);
    assert.deepEqual(on(FLIPSIDE), ['turmeric', 'turmeric']);
    assert.equal(SPICE_STACKS.length, 7);
  });

  it('accounts for all 25 archived spice stacks: 7 laid, 17 already Party Space goods, 1 a junk-pile drop', () => {
    const party = SPICE_LEFT_OUT.filter((r) => r.why === 'party-space');
    const drops = SPICE_LEFT_OUT.filter((r) => r.why === 'no-spawner');
    assert.equal(party.length, 17);
    assert.deepEqual(drops.map((r) => [r.street, r.classTsid]), [['GDOU1UON87E3K2T', 'all_spice']]);
    assert.equal(SPICE_STACKS.length + SPICE_LEFT_OUT.length, 25);
    // Each Party Space already lays its spices as goods on its spawners (js/party-spaces.js).
    for (const space of Object.values(PARTY_SPACES)) {
      const want = {};
      for (const r of party.filter((p) => p.street === space.streetTsid)) want[r.classTsid] = (want[r.classTsid] || 0) + 1;
      const have = {};
      for (const g of space.goods) if (SPICE_CLASSES.has(g.classTsid)) have[g.classTsid] = g.count;
      assert.deepEqual(have, want, space.label);
    }
  });

  it('puts each stack on a floor of its street, by a plant, clear of the signposts', () => {
    const ids = new Set();
    for (const s of SPICE_STACKS) {
      assert.ok(SPICE_CLASSES.has(s.classTsid), s.classTsid);
      assert.equal(s.count, 1, 'spawner.js spawn_count 1');
      const street = loadStreet(s.street);
      assert.equal(street.label, s.label);
      assert.ok(s.x > 0 && s.x < streetWidth(street) && s.y > 0 && s.y < streetHeight(street) + 80, `${s.label} off the street`);
      const floor = platformsScreen(street).filter((p) => isStandable(p) && s.x >= Math.min(p.x1, p.x2) && s.x <= Math.max(p.x1, p.x2))
        .map((p) => platformYAt(p, s.x)).find((y) => Math.abs(y - s.y) <= 3);
      assert.ok(floor != null, `${s.label} (${s.x}, ${s.y}) is not on a floor`);
      for (const post of street.signposts || []) assert.ok(Math.abs(post.x - street.bounds.l - s.x) >= 300, `${s.label} spot by a signpost`);
      assert.ok(s.by && s.item && s.line, `${s.label}: name the plant, the item and its line`);
      const at = `${s.street}:${s.x}`;
      assert.ok(!ids.has(at), `two stacks at ${at}`);
      ids.add(at);
    }
  });

  it('cites the archived item lines and a spawner on each laid street', { skip: !existsSync(locations) && 'no ../streets location files' }, () => {
    for (const s of SPICE_STACKS) {
      const lines = readFileSync(join(locations, `L${s.street.slice(1)}.xml`), 'utf8').split('\n');
      assert.match(lines[s.line - 1], new RegExp(`tsid="${s.item}"`), `${s.label} line ${s.line}`);
      assert.ok(lines.some((l) => /label="spawner"/.test(l)), `${s.label} lists no spawner`);
    }
  });

  it('is what the generator writes', { skip: (!existsSync(locations) || !existsSync(gsjs)) && 'no ../streets or ../glitch-GameServerJS' }, async () => {
    const { spiceStacksModule } = await import('../tools/build-spice-stacks.mjs');
    assert.equal(read('public/js/spice-stacks-data.js'), await spiceStacksModule(), 'run node tools/build-spice-stacks.mjs');
  });

  it('brings a stack back one game day after a pickup (ours: Glitch\'s timer was lost)', () => {
    assert.equal(SPICE_RESPAWN_MS, GAME_DAY_MS);
    assert.equal(SPICE_RESPAWN_MS, 4 * 60 * 60 * 1000);
    const inv = JSON.parse(read('tools/inventions/inventions.json'));
    assert.ok(inv.entries.some((e) => e.id === 'spice-stack-spots'), 'an inventions entry for the spots and the respawn');
  });

  it('keeps spot ids and save state', () => {
    assert.equal(spiceSpotIndex(spiceSpotId(3)), 3);
    assert.equal(spiceSpotIndex('dkey-3'), -1);
    assert.equal(spiceSpotIndex(`spice-${SPICE_STACKS.length}`), -1);
    assert.deepEqual(normalizeSpiceState({ spots: { 2: { stack: 'world-item-4', takenAt: 0 }, 99: { stack: 'x' } } }), { spots: { 2: { stack: 'world-item-4', takenAt: 0 } } });
    assert.equal(spiceBackIn({ takenAt: 1000 }, 61000), SPICE_RESPAWN_MS - 60000);
  });
});

describe('solo: a ground stack that comes back a game day later', () => {
  function soloEngine(street) {
    const data = {};
    return {
      mode: 'solo',
      started: true,
      player: { x: 0, y: 0 },
      streetTsid: street,
      droppedItems: createDroppedItemState(),
      drops: 0,
      dropWorldStack(cls, n, x, y) {
        this.drops += 1;
        return dropInventoryStack(this.droppedItems, { [cls]: n }, street, cls, n, { x, y }, { merge: false });
      },
      save() {},
      setData(k, v) { data[k] = v; },
      param: () => null,
      transientInstance: () => false,
      homeContext: () => ({ inHome: false }),
      data,
    };
  }

  it('lays East Spice\'s five, one each, and one comes back a game day after its pickup', () => {
    let clock = 1_800_000_000_000;
    mock.method(Date, 'now', () => clock);
    const engine = soloEngine(EAST_SPICE);
    spiceStacksFeature.onStreetEnter({ tsid: EAST_SPICE }, engine);
    let tick = 0;
    const step = () => spiceStacksFeature.onTick(16, (tick += 1000), engine);
    step();
    let stacks = listDroppedStacks(engine.droppedItems, EAST_SPICE);
    assert.equal(stacks.length, 5);
    assert.deepEqual(stacks.map((s) => s.classTsid).sort(), ['all_spice', 'camphor', 'camphor', 'camphor', 'older_spice']);
    assert.equal(engine.data.spiceMode, 'solo');
    assert.equal(engine.data.spiceSpots, '5/5');
    for (let n = 0; n < 4; n++) step();
    assert.equal(listDroppedStacks(engine.droppedItems, EAST_SPICE).length, 5, 'nothing piles up');

    const taken = stacks.find((s) => s.classTsid === 'older_spice');
    const inv = {};
    assert.ok(pickupDroppedStack(engine.droppedItems, inv, EAST_SPICE, taken.id).ok);
    assert.equal(inv.older_spice, 1);
    step();
    assert.match(engine.data.spiceLast, /^taken:/);
    clock += SPICE_RESPAWN_MS - 1000;
    step();
    assert.equal(listDroppedStacks(engine.droppedItems, EAST_SPICE).length, 4);
    clock += 1000;
    step();
    stacks = listDroppedStacks(engine.droppedItems, EAST_SPICE);
    assert.equal(stacks.length, 5, 'back after a game day');
    assert.equal(engine.drops, 6);
    // The save round trip keeps every spot's stack.
    spiceStacksFeature.restore(JSON.parse(JSON.stringify(spiceStacksFeature.save())));
    step();
    assert.equal(listDroppedStacks(engine.droppedItems, EAST_SPICE).length, 5);
  });

  it('puts nothing down in a private place or in multiplayer', () => {
    const engine = soloEngine(FLIPSIDE);
    engine.transientInstance = () => true;
    spiceStacksFeature.onStreetEnter({ tsid: FLIPSIDE }, engine);
    spiceStacksFeature.onTick(16, 1000, engine);
    assert.equal(engine.drops, 0);
    const mp = soloEngine(FLIPSIDE);
    mp.mode = 'multiplayer';
    mp.query = () => null;
    spiceStacksFeature.onStreetEnter({ tsid: FLIPSIDE }, mp);
    spiceStacksFeature.onTick(16, 2000, mp);
    assert.equal(mp.drops, 0);
  });
});

describe('multiplayer: one shared stack per spot', () => {
  function fakeClient() {
    const handlers = {};
    return {
      state: 'online',
      sent: [],
      on(kind, fn) { (handlers[kind] ||= []).push(fn); return () => {}; },
      send(kind, payload) { this.sent.push([kind, payload]); return true; },
      emit(kind, msg) { for (const fn of handlers[kind] || []) fn(msg); },
    };
  }
  function mpEngine(street, client) {
    const data = {};
    return {
      mode: 'multiplayer',
      started: true,
      player: { x: 400, y: 1900 },
      streetTsid: street,
      inv: {},
      redraws: 0,
      toasts: [],
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      redrawDroppedStacks() { this.redraws += 1; },
      toast(t) { this.toasts.push(t); },
      pushActivity() {},
      floatText() {},
      playSound() {},
      refreshPack() {},
      save() {},
      setData(k, v) { data[k] = v; },
      param: () => null,
      transientInstance: () => false,
      homeContext: () => ({ inHome: false }),
      data,
    };
  }

  it('asks the server, draws what lies there, takes a stack through it, sees it go and come back', () => {
    const [a, b] = spiceStacksOn(FLIPSIDE);
    const client = fakeClient();
    const engine = mpEngine(FLIPSIDE, client);
    spiceStacksFeature.onStreetEnter({ tsid: FLIPSIDE }, engine);
    client.emit('roster', { street: FLIPSIDE });
    assert.deepEqual(client.sent.at(-1), ['spice_sync', { street: FLIPSIDE }]);
    assert.equal(spiceStacksFeature.sharedDroppedStacks(FLIPSIDE, engine), null, 'nothing drawn before the answer');

    client.emit('msg:spices', { street: FLIPSIDE, spices: [{ i: a.i, here: true }, { i: b.i, here: false, back: 5000 }] });
    const drawn = spiceStacksFeature.sharedDroppedStacks(FLIPSIDE, engine);
    assert.equal(drawn.length, 1);
    assert.equal(drawn[0].id, spiceSpotId(a.i));
    assert.equal(drawn[0].classTsid, 'turmeric');
    assert.equal(drawn[0].shared, true);
    assert.equal(engine.data.spiceMode, 'shared');
    assert.equal(engine.data.spiceSpots, '1/2');

    assert.equal(spiceStacksFeature.sharedPickup({ state: { id: drawn[0].id } }, engine), true);
    assert.deepEqual(client.sent.at(-1), ['spice_take', { street: FLIPSIDE, i: a.i }]);
    assert.equal(engine.inv.turmeric, undefined, 'the pack changes only on the answer');
    client.emit('msg:spice_got', { street: FLIPSIDE, i: a.i, c: 'turmeric', n: 1 });
    assert.equal(engine.inv.turmeric, 1);
    assert.equal(spiceStacksFeature.sharedDroppedStacks(FLIPSIDE, engine), null);

    client.emit('msg:spice_back', { street: FLIPSIDE, i: b.i });
    assert.equal(sharedSpiceStacks(FLIPSIDE).length, 1);
    client.emit('msg:spice_taken', { street: FLIPSIDE, i: b.i, id: 7, name: 'Ada' });
    assert.equal(sharedSpiceStacks(FLIPSIDE).length, 0);
    client.emit('msg:spice_refused', { street: FLIPSIDE, i: b.i, why: 'gone' });
    assert.match(engine.toasts.at(-1), /first/);
    // A door key or someone's drop is not ours to pick up.
    assert.equal(spiceStacksFeature.sharedPickup({ state: { id: 'dkey-4' } }, engine), null);
    client.state = 'reconnecting';
    client.emit('msg:spice_back', { street: FLIPSIDE, i: a.i });
    assert.equal(spiceStacksFeature.sharedPickup({ state: { id: spiceSpotId(a.i) } }, engine), false);
  });

  it('asks nothing on a street with no spices', () => {
    const client = fakeClient();
    const engine = mpEngine('GLI2V0UN7RD1T2J', client);
    spiceStacksFeature.onStreetEnter({ tsid: 'GLI2V0UN7RD1T2J' }, engine);
    client.emit('roster', { street: 'GLI2V0UN7RD1T2J' });
    assert.equal(client.sent.length, 0);
  });
});

describe('wiring', () => {
  it('registers the feature before the street objects', () => {
    const index = read('public/js/features/index.js');
    const at = index.indexOf('spiceStacksFeature');
    assert.ok(at > 0 && at < index.indexOf('streetObjectsFeature'));
  });

  it('writes the server\'s data from the table', { skip: skipWithoutServer }, () => {
    const want = `${JSON.stringify(spiceStacksData())}\n`;
    assert.equal(readFileSync(serverPath('data', 'spice-stacks.json'), 'utf8'), want, 'run node tools/build-realtime-spice-stacks.mjs');
    assert.equal(spiceStacksData().spots.length, SPICE_STACKS.length);
    assert.equal(spiceStacksData().respawn, 14400);
  });
});
