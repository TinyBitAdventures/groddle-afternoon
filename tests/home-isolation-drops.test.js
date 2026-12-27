/**
 * A stack dropped in an apartment, a treehouse or a model home lies on that very room's floor for everyone there, as
 * in the house (Austin 2026-12-26: "Every house needs a unique key and spaces. Doing something in one house shouldn't
 * affect the other house"). Before, a key holder's stayed in their own save under the room's number: nobody else saw
 * it, a key taken back left it out of reach, and planks left at 240 Gregarious Towers turned up at 290 (the
 * two-browser run, research/sessions/2026-12-26/home-isolation, leak 3). The server's side: drops_rooms_test.go.
 *
 * Run: node --test tests/home-isolation-drops.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
/** A module under the cache key the game's own files load it by, so this is the same instance. */
const keyed = (from, name) => new RegExp(`${name.replace(/[.]/g, '\\.')}\\?v=[0-9a-f]+`).exec(readFileSync(join(root, 'public/js', from), 'utf8'))[0];
const { DROP_TEXT, isFloorPlace, isSharedStreet } = await import(`../public/js/${keyed('features/drops-mp-feature.js', 'drops-mp.js')}`);
const { homeRoomKey, roomStreet, roomVisitScene, setHomeRoomNo } = await import(`../public/js/${keyed('homes.js', 'home-rooms.js')}`);
const { packMovingBox } = await import('../public/js/old-house-storage.js?v=d6c7b2bf');
const { dropsMpFeature } = await import('../public/js/features/drops-mp-feature.js?fresh=isolation');

const OP = 'drop-00000000000000d1';
const TABLE = { items: { plank: { max: 40 }, bag_bigger_green: { max: 1 } }, untradeable: { hat: 'soulbound' } };
const ROOMS = [['apartment', 0], ['apartment', 1], ['treehouse', 0], ['treehouse', 2], ['model', 1]];
const SCENE = { apartment: 'RH_HOME_APT', treehouse: 'RH_HOME_TREE', model: 'RH_HOME_MODEL' };

const handlers = {};
const client = {
  state: 'online', street: '', me: { id: 9, name: 'Bo' }, sent: [],
  on(ev, fn) { (handlers[ev] ||= []).push(fn); return () => {}; },
  send(kind, payload) { this.sent.push([kind, payload]); return true; },
  emit(ev, msg) { for (const fn of handlers[ev] || []) fn(msg); },
};
let boxes = [];
let applied = new Set();
let told = [];
const engine = {
  mode: 'multiplayer', started: false, streetTsid: '', dropTsid: '', inv: {}, player: { x: 900, y: 620 }, ownDrops: [], owned: true,
  droppedItems: { version: 1, nextId: 9, streets: {} },
  homeOwned: () => engine.owned,
  query(hook, a) {
    if (hook === 'realtimeClient') return client;
    if (hook === 'ledgerReceipt') return applied.has(a) ? false : (applied.add(a), true);
    if (hook === 'movingBoxPack') {
      const made = packMovingBox(a).boxes;
      if (!a.dryRun) boxes.push(...made);
      return made;
    }
    return null;
  },
  dropWorldStack(c, n) { engine.ownDrops.push([c, n]); return { ok: true }; },
  droppedItemsChanged() { engine.saved = (engine.saved || 0) + 1; },
  redrawDroppedStacks() {}, setData() {}, toast: (t) => told.push(t), pushActivity() {}, playSound() {}, floatText() {}, refreshPack() {}, save() {},
};
/** Each stand() is ten seconds on, so the client's rate (six, then one a second) is never what is tested. */
const realNow = Date.now;
let later = 0;
Date.now = () => realNow() + later;
const tick = () => new Promise((r) => setTimeout(r, 30));
/** As the visitor (Bo, 9) in Ada's (7) room, or its owner. */
function stand(kind, room, own = false) {
  later += 10_000;
  client.me = own ? { id: 7, name: 'Ada' } : { id: 9, name: 'Bo' };
  client.street = roomStreet(7, kind, room);
  if (own) setHomeRoomNo(kind, room);
  engine.streetTsid = own ? SCENE[kind] : roomVisitScene(7, kind, room);
  engine.dropTsid = own ? homeRoomKey(kind, room) : engine.streetTsid;
  client.emit('msg:ground_state', { street: client.street, stacks: [], notes: true });
}
const planks = (x = 500) => ({ id: OP, c: 'plank', n: 3, x, y: 620, by: { id: 9, name: 'Bo' }, at: 1 });

before(async () => {
  globalThis.document = { baseURI: 'https://groddle.localhost/' };
  globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
  globalThis.fetch = async (url) => {
    const body = String(url).includes('trade-items.json') ? TABLE : { drops: [] };
    return { status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
  };
  engine.started = true;
  dropsMpFeature.init(engine);
  dropsMpFeature.onTick(16, 0, engine);
  await tick();
});
after(() => { Date.now = realNow; for (const k of ['document', 'GRODDLE_MP_BOOT', 'fetch', 'groddleDrops']) delete globalThis[k]; });
beforeEach(() => {
  Object.assign(engine, { inv: { plank: 8, hat: 1 }, ownDrops: [], owned: true });
  boxes = [];
  told = [];
  applied = new Set();
  client.sent = [];
});

describe('a drop in a room of a friend\'s, or your own', () => {
  it('every kind\'s rooms are shared floors, where like stacks join', () => {
    for (const [kind, room] of ROOMS) assert.deepEqual([isSharedStreet(roomStreet(7, kind, room)), isFloorPlace(roomStreet(7, kind, room))], [true, true], `${kind} ${room}`);
    for (const s of ['MODEL_7', 'APT_7_0', 'APT_7_100', 'CABIN_7']) assert.equal(isSharedStreet(s), false, s);
  });

  it('goes to the server, leaves the pack on its answer and is drawn there for the friend and for the owner', async () => {
    for (const [kind, room] of ROOMS) {
      engine.inv.plank = 8;
      applied = new Set();
      stand(kind, room);
      assert.equal(dropsMpFeature.sharedDrop({ classTsid: 'plank', count: 3, x: 500, y: 620 }, engine), true, `${kind} ${room}`);
      await tick();
      const [what, sent] = client.sent.at(-1);
      assert.deepEqual([what, sent.item, sent.x, sent.ox], ['ground_drop', { c: 'plank', n: 3 }, 500, undefined]);
      client.emit('msg:ground_dropped', { op: OP, ref: sent.ref, status: 'settled', stack: planks() });
      assert.equal(engine.inv.plank, 5);
      assert.deepEqual(engine.ownDrops, [], 'nothing of it in the friend\'s own save');
      assert.equal(dropsMpFeature.sharedDroppedStacks(engine.dropTsid, engine)[0].x, 500);
      stand(kind, room, true);
      client.emit('msg:ground_added', { stack: planks() });
      assert.equal(dropsMpFeature.sharedDroppedStacks(homeRoomKey(kind, room), engine)[0].count, 3, 'the owner sees it');
      assert.equal(dropsMpFeature.homeStackMarks(engine), true);
      assert.equal(dropsMpFeature.moveSharedStack(OP, { x: 640, y: 620 }, engine).ok, true, 'and may move it in Decoration Mode');
      client.emit('msg:ground_moved', { id: OP, status: 'settled' });
      client.emit('msg:ground_gone', { id: OP });
    }
  });

  it('the room the server has me in and the one drawn must be the same', () => {
    stand('apartment', 1);
    engine.streetTsid = roomVisitScene(7, 'apartment', 2);
    assert.notEqual(dropsMpFeature.sharedDrop({ classTsid: 'plank', count: 1, x: 5, y: 5 }, engine), null, 'never the friend\'s own there');
    assert.equal(client.sent.length, 0);
    assert.equal(engine.inv.plank, 8);
    stand('apartment', 1, true);
    setHomeRoomNo('apartment', 0);
    assert.equal(dropsMpFeature.sharedDroppedStacks(engine.dropTsid, engine), null);
    setHomeRoomNo('apartment', 0);
  });

  it('what the shared floor can not take stays in a friend\'s pack, with plain words; at home it is still the owner\'s own', async () => {
    stand('treehouse', 2);
    assert.equal(dropsMpFeature.packDropBlockReason('hat', engine), DROP_TEXT.friendsRoom);
    assert.equal(dropsMpFeature.packDropBlockReason('plank', engine), null);
    assert.equal(dropsMpFeature.packBagContentBlockReason('plank', engine), DROP_TEXT.friendsRoomBag, 'a bag with things in it');
    assert.doesNotMatch(`${DROP_TEXT.friendsRoom} ${DROP_TEXT.friendsRoomBag}`, /[–—]/);
    // A server that will not share it after all: nothing goes down.
    dropsMpFeature.sharedDrop({ classTsid: 'plank', count: 2, x: 500, y: 620 }, engine);
    await tick();
    client.emit('msg:ground_dropped', { ref: client.sent.at(-1)[1].ref, status: 'refused', why: 'private', text: 'x' });
    assert.deepEqual([engine.inv.plank, engine.ownDrops, told.at(-1)], [8, [], DROP_TEXT.friendsRoom]);
    stand('treehouse', 2, true);
    assert.deepEqual([dropsMpFeature.packDropBlockReason('hat', engine), dropsMpFeature.packBagContentBlockReason('plank', engine)], [null, null]);
    assert.equal(dropsMpFeature.sharedDrop({ classTsid: 'hat', count: 1, x: 5, y: 5 }, engine), null);
  });

  it('a stack that comes back because the home was given up says so', () => {
    client.emit('msg:ground_back', { op: `${OP}-t`, id: OP, item: { c: 'plank', n: 3 }, why: 'home' });
    assert.equal(engine.inv.plank, 11);
    assert.match(told.at(-1), /home .* given up/);
  });
});

describe('what a friend\'s room already keeps out of reach', () => {
  const left = () => ({
    MPH_7_APT1: [{ id: 'w1', classTsid: 'plank', count: 9, x: 1, y: 1 }, { id: 'w2', classTsid: 'hoe', count: 1, points: [12], x: 1, y: 1 }],
    MPH_7_MODEL2: [{ id: 'w3', classTsid: 'bag_bigger_green', count: 1, name: 'Odds', contents: [{ classTsid: 'plank', count: 2 }], x: 1, y: 1 }],
    MPH_7_IN: [{ id: 'w4', classTsid: 'plank', count: 1, x: 1, y: 1 }],
    RH_HOME_APT_1: [{ id: 'w5', classTsid: 'plank', count: 5, x: 1, y: 1 }],
  });

  it('comes back in Moving Boxes on the next load, whole, once', () => {
    engine.droppedItems.streets = left();
    dropsMpFeature.restore(undefined, engine);
    dropsMpFeature.onTick(16, 0, engine);
    assert.deepEqual(boxes.map((b) => [b.label, b.items.map((i) => [i.classTsid, i.count, i.points, i.name, i.contents?.length])]), [
      ["Moving Box from a friend's apartment", [['plank', 9, undefined, undefined, undefined], ['hoe', 1, [12], undefined, undefined]]],
      ["Moving Box from a friend's model home", [['bag_bigger_green', 1, undefined, 'Odds', 1]]],
    ]);
    assert.deepEqual(Object.keys(engine.droppedItems.streets), ['MPH_7_IN', 'RH_HOME_APT_1'], 'a friend\'s house and your own rooms are left as they are');
    assert.ok(told.some((t) => /Moving Box/.test(t)));
    dropsMpFeature.onTick(16, 0, engine);
    dropsMpFeature.restore(undefined, engine);
    dropsMpFeature.onTick(16, 0, engine);
    assert.equal(boxes.length, 2, 'never twice');
  });

  it('waits where it is while there is no house for the box, or no room for one', () => {
    engine.owned = false;
    engine.droppedItems.streets = left();
    dropsMpFeature.restore(undefined, engine);
    dropsMpFeature.onTick(16, 0, engine);
    assert.deepEqual([boxes.length, Object.keys(engine.droppedItems.streets).length], [0, 4]);
    engine.owned = true;
    const query = engine.query;
    engine.query = (hook, ...a) => (hook === 'movingBoxPack' ? [] : query(hook, ...a));
    dropsMpFeature.restore(undefined, engine);
    dropsMpFeature.onTick(16, 0, engine);
    engine.query = query;
    assert.equal(engine.droppedItems.streets.MPH_7_APT1.length, 2, 'fifty boxes already: nothing lost');
  });
});
