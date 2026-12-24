/**
 * I755: the Crafty Bot set down on a floor of your Tower. It is in one place only, it takes what it holds with it,
 * an older game finds it in the house, and it reads the Tower and the pack, never the house as well. The site's
 * half is tests/craftybot-whole-house-i572.test.js (the Tower by the same tests).
 * Run: node --test tests/craftybot-tower-i755.test.js
 */
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as C from '../public/js/craftybot.js?v=6db47606';
import { craftybotFeature } from '../public/js/features/craftybot-feature.js?v=f5cbf697';
import { homesFeature, towerDropTsid } from '../public/js/features/homes-feature.js?v=d588f952';
import { homeTowerFeature } from '../public/js/features/home-tower-feature.js?v=8da0064d';
import { loadRecipeCatalogFromFile } from '../public/js/making.js?v=cb476086';

const PUB = join(import.meta.dirname, '..', 'public');
const BOT = 'npc_crafty_bot';
const bot = () => craftybotFeature._state().bot;
const cabinet = (id, x, cls, count) => ({ id, classTsid: 'bag_furniture_cabinet', x, y: 560, contents: [{ classTsid: cls, count }] });
const wait = () => new Promise((r) => setTimeout(r, 15));

let scene = null;
const realState = homesFeature._state;

function engineAt(at, extra = {}) {
  scene = at;
  return {
    mode: 'solo', started: true, streetTsid: 'RH_HOME_INT', dropTsid: 'RH_HOME_INT', inv: {}, pc: { xp: 0, imagination: 0 }, toolState: {}, groundY: 620,
    droppedItems: { version: 1, nextId: 10, streets: {} }, learnedSkills: [], questState: { completed: [] }, unlockedAchievements: [], player: { x: 700, y: 620 },
    param: () => null, homeContext: () => ({ inHome: true, owned: true }), query: () => null, collect: () => [], said: [],
    save() {}, refreshPack() {}, refreshHomeScene() {}, droppedItemsChanged() {}, redrawDroppedStacks() {}, setData() {}, toast() {}, playSound() {}, floatText() {}, say() {}, prompt() {}, achievement() {},
    pushActivity(t) { this.said.push(t); },
    ...extra,
  };
}

const floor = (n) => ({ room: 'interior', tower: n });
const onStreet = (engine, tsid, cls, n, x) => { (engine.droppedItems.streets[tsid] ||= []).push({ id: `world-item-${engine.droppedItems.nextId++}`, streetTsid: tsid, classTsid: cls, count: n, x, y: 620 }); };

function home({ floors = 3, built = true, towerDecor = [] } = {}) {
  homeTowerFeature.restore({ built, floors });
  homesFeature.restore({ decor: { starterKit: true, placed: [cabinet(9, 700, 'cherry', 50)] }, towerDecor });
}

function run(engine, until, maxMs = 120_000) {
  for (let t = bot().clock + 200, end = t + maxMs; t < end; t += 200) {
    const w = craftybotFeature._world(engine);
    C.advanceCraftybot(bot(), t, w);
    w.flush();
    if (until()) return true;
  }
  return false;
}

before(async () => {
  C.setCraftybotSpecs(JSON.parse(readFileSync(join(PUB, 'assets/content/craftybot-specs.json'), 'utf8')).specs);
  await loadRecipeCatalogFromFile(join(PUB, 'assets/content/recipes.json'));
  homesFeature._state = () => ({ ...realState.call(homesFeature), scene });
});
beforeEach(() => { scene = null; craftybotFeature._resetRemoteHouse(); home(); });
after(() => { homesFeature._state = realState; homesFeature.restore({}); homeTowerFeature.restore({}); });

describe('I755 where it stands, in the save', () => {
  it('keeps its Tower floor, in a form an older game reads as the house', () => {
    const state = C.normalizeCraftybotState({ owned: true, where: 'tower', floor: 5, x: 640 });
    assert.deepEqual([state.where, state.floor], ['tower', 5]);
    const saved = C.serializeCraftybotState(state);
    assert.deepEqual([saved.where, saved.floor, saved.tower], ['interior', 0, 5]);
    const back = C.normalizeCraftybotState(JSON.parse(JSON.stringify(saved)));
    assert.deepEqual([back.where, back.floor, back.x], ['tower', 5, 640]);
    assert.equal(back.tower, undefined, 'one place, said once');
    // The older game drops the field it does not know, so what it saves is the house.
    const { tower, ...older } = saved;
    assert.deepEqual([C.normalizeCraftybotState(older).where, C.normalizeCraftybotState(older).floor], ['interior', 0]);
  });

  it('old saves read as they did, and a bad floor is brought in range', () => {
    for (const [s, want] of [
      [{ where: 'interior', floor: 2 }, ['interior', 2]], [{ where: 'interior', floor: 7 }, ['interior', 2]], [{ where: 'pack', floor: 1 }, ['pack', 0]], [{ where: 'pack', tower: 3 }, ['pack', 0]],
      [{ where: 'street' }, ['street', 0]], [{ where: 'moon' }, ['street', 0]], [{ where: 'interior', tower: null }, ['interior', 0]], [{ where: 'interior', tower: -1 }, ['interior', 0]], [{ where: 'interior', tower: 40 }, ['tower', 8]],
    ]) {
      const b = C.normalizeCraftybotState({ owned: true, x: 1, ...s });
      assert.deepEqual([b.where, b.floor], want, JSON.stringify(s));
    }
  });
});

describe('I755 setting it down and picking it up', () => {
  it('goes down on a finished floor and comes back up: one bot, always', () => {
    const engine = engineAt(floor(2), { inv: { [BOT]: 1 } });
    craftybotFeature.restore({ owned: true, where: 'pack', x: 0 });
    const res = craftybotFeature.packDrop(BOT, { x: 812, y: 300 }, engine);
    assert.deepEqual([res.ok, res.count], [true, 1]);
    assert.deepEqual([bot().where, bot().floor, bot().x, engine.inv[BOT] || 0], ['tower', 2, 812, 0]);
    assert.equal(craftybotFeature.packDrop(BOT, null, engine).ok, false, 'already out');
    // Off the pack, a reload finds it there.
    craftybotFeature.restore(JSON.parse(JSON.stringify(craftybotFeature.save())));
    assert.deepEqual([bot().where, bot().floor], ['tower', 2]);
    assert.match(craftybotFeature.save().where, /^interior$/);
  });

  it('not on the floor going up, a floor past the last, an unbuilt Tower or the home street, and says why', () => {
    const tries = [
      [{ ...floor(3), construction: true }, C.CRAFTYBOT_COPY.dropUnfinished, {}],
      [floor(3), C.CRAFTYBOT_COPY.dropOutside, {}],
      [null, C.CRAFTYBOT_COPY.dropOutside, { streetTsid: 'RH_HOME_EXT' }],
      [floor(0), C.CRAFTYBOT_COPY.dropOutside, { homeContext: () => ({ inHome: false }) }],
    ];
    for (const [at, why, extra] of tries) {
      const engine = engineAt(at, { inv: { [BOT]: 1 }, ...extra });
      craftybotFeature.restore({ owned: true, where: 'pack', x: 0 });
      assert.deepEqual(craftybotFeature.packDrop(BOT, { x: 500 }, engine), { ok: false, reason: 'blocked', msg: why });
      assert.deepEqual([bot().where, engine.inv[BOT]], ['pack', 1]);
    }
    home({ built: false });
    const engine = engineAt(floor(0), { inv: { [BOT]: 1 } });
    assert.equal(craftybotFeature.packDrop(BOT, { x: 500 }, engine).ok, false);
  });
});

describe('I755 what it reads', () => {
  it('every finished Tower floor and the pack; not the house, not the floor going up', () => {
    home({ floors: 2, towerDecor: [{ placed: [cabinet(1, 300, 'cherry', 4)] }, { placed: [cabinet(1, 400, 'cherry', 2)] }, { placed: [cabinet(1, 400, 'cherry', 100)] }] });
    const engine = engineAt(floor(0));
    onStreet(engine, towerDropTsid(1), 'cherry', 3, 500);
    onStreet(engine, 'RH_HOME_INT', 'cherry', 200, 500);
    craftybotFeature.restore({ owned: true, where: 'interior', tower: 0, x: 300 });
    assert.equal(craftybotFeature._world(engine).count('cherry'), 9);
    // In the house: the house's, and none of the Tower's.
    craftybotFeature.restore({ owned: true, where: 'interior', floor: 0, x: 300 });
    assert.equal(craftybotFeature._world(engine).count('cherry'), 250);
    // Carried: the building you stand in.
    craftybotFeature.restore({ owned: true, where: 'pack' });
    assert.equal(craftybotFeature._world(engine).count('cherry'), 9);
    scene = { room: 'interior' };
    assert.equal(craftybotFeature._world(engine).count('cherry'), 250);
  });

  it('makes from a cabinet two floors up with the machine beside it, and every Cherry is accounted for', () => {
    home({ towerDecor: [{ placed: [] }, { placed: [] }, { placed: [cabinet(1, 400, 'cherry', 7)] }] });
    const engine = engineAt(floor(0));
    onStreet(engine, towerDropTsid(0), 'fruit_changing_machine', 1, 340);
    craftybotFeature.restore({ owned: true, where: 'interior', tower: 0, x: 300, clock: 1000 });
    C.advanceCraftybot(bot(), 1200, craftybotFeature._world(engine));
    C.setJobTotal(bot(), craftybotFeature._world(engine), 'apple', 2);
    assert.ok(run(engine, () => bot().queue[0]?.crafted === 2), 'made');
    const spec = JSON.parse(readFileSync(join(PUB, 'assets/content/craftybot-specs.json'), 'utf8')).specs.apple;
    const per = JSON.stringify(spec).match(/"cherry"[^}]*?"count":(\d+)/)?.[1];
    const left = homesFeature._state().towerDecor[2].placed[0].contents[0]?.count || 0;
    const held = bot().queue[0].holder?.general?.cherry?.count || 0;
    if (per) assert.equal(left + held, 7 - 2 * Number(per));
    assert.ok(left + held < 7);
    assert.equal(homesFeature._state().houseDecor.placed[0].contents[0].count, 50, "the house's stay in the house");
  });

  it('says where it looks', () => {
    assert.equal(C.craftybotSourceLine('tower').text, 'Looking in your Tower and pack');
    assert.equal(C.craftybotSourceLine('pack', false, true).text, 'Looking in your Tower and pack');
    assert.equal(C.craftybotSourceLine('pack', false, false).text, 'Looking in your pack');
    craftybotFeature.restore({ owned: true, where: 'interior', tower: 1 });
    assert.equal(craftybotFeature._world(engineAt(floor(1))).places, 'Tower or pack');
    for (const k of ['dropOutside', 'dropUnfinished', 'towerGone', 'looksInTower', 'looksInTowerTip']) assert.doesNotMatch(C.CRAFTYBOT_COPY[k], /[—–]/);
  });
});

describe('I755 nothing lost when it moves or the Tower is not there', () => {
  const holding = () => ({
    owned: true, where: 'interior', tower: 2, x: 900, clock: 5000,
    queue: [{ id: 1, classTsid: 'apple', item: 'apple', total: 3, crafted: 0, seq: [], holder: { general: { cherry: { count: 5 } }, complete: { apple: { count: 1 } } } }],
  });
  const heldOf = (b) => b.queue.reduce((n, r) => n + Object.values(r.holder?.general || {}).concat(Object.values(r.holder?.complete || {})).reduce((a, h) => a + (h.count || 0), 0), 0);

  it('a save with the bot in a Tower that is gone puts it back in the house with all it holds', () => {
    home({ floors: 2, towerDecor: [] });
    craftybotFeature.restore(holding());
    const had = heldOf(bot());
    const engine = engineAt(null, { homeContext: () => ({ inHome: false }), streetTsid: 'LA5101HF7F429V5' });
    assert.equal(craftybotFeature._homeFromTower(engine), true);
    assert.deepEqual([bot().where, bot().floor], ['interior', 0]);
    assert.deepEqual([heldOf(bot()), engine.inv.cherry || 0, engine.inv.apple || 0], [had, 0, 0]);
    assert.deepEqual(engine.said, [C.CRAFTYBOT_COPY.towerGone]);
    assert.equal(craftybotFeature._homeFromTower(engine), false, 'once');
    // With its floor there it stays put.
    home({ floors: 3 });
    craftybotFeature.restore(holding());
    assert.equal(craftybotFeature._homeFromTower(engine), false);
    assert.equal(bot().where, 'tower');
  });

  it('what it holds goes through the save either way, once', () => {
    craftybotFeature.restore(holding());
    const had = heldOf(bot());
    const saved = JSON.parse(JSON.stringify(craftybotFeature.save()));
    craftybotFeature.restore(saved);
    assert.equal(heldOf(bot()), had);
    const { tower, ...older } = saved;
    craftybotFeature.restore(older);
    assert.equal(heldOf(bot()), had);
  });
});

describe('I755 online', () => {
  const was = { doc: globalThis.document, boot: globalThis.GRODDLE_MP_BOOT, fetch: globalThis.fetch };
  const reply = (body, status = 200) => ({ ok: status < 400, status, headers: { get: () => null }, json: async () => body });
  beforeEach(() => { globalThis.document = { baseURI: 'https://groddle.localhost/', hidden: true }; globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' }; });
  after(() => {
    for (const [k, v] of [['document', was.doc], ['GRODDLE_MP_BOOT', was.boot], ['fetch', was.fetch]]) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; }
  });

  it("asks for the Tower's own list and takes from it by name", async () => {
    let left = 6;
    const asked = [];
    globalThis.fetch = async (url, opts = {}) => {
      const u = new URL(String(url));
      if (u.pathname.endsWith('/homes/crafty/storage')) {
        assert.equal(u.searchParams.get('place'), 'tower');
        return reply({ owner: 7, place: 'tower', floors: 3, version: 5, items: left ? [{ kind: 'cab', id: 'cab:1:0@t2', floor: 2, pid: 1, slot: 0, cls: 'cherry', count: left, x: 400 }] : [] });
      }
      const body = JSON.parse(opts.body);
      asked.push(body);
      left -= body.n;
      return reply({ status: 'settled', kind: 'cab', id: body.id, cls: body.cls, taken: body.n, remaining: left });
    };
    home({ towerDecor: [{ placed: [] }, { placed: [] }, { placed: [cabinet(1, 400, 'cherry', 6)] }] });
    const engine = engineAt(floor(0), { mode: 'multiplayer' });
    onStreet(engine, towerDropTsid(0), 'fruit_changing_machine', 1, 340);
    craftybotFeature.restore({ owned: true, where: 'interior', tower: 0, x: 300, clock: 1000 });
    assert.equal(await craftybotFeature._syncHouseStorage(engine, { force: true }), true);
    C.advanceCraftybot(bot(), 1200, craftybotFeature._world(engine));
    C.setJobTotal(bot(), craftybotFeature._world(engine), 'apple', 1);
    assert.ok(run(engine, () => Boolean(bot().awaiting)));
    await wait();
    assert.deepEqual([asked.length, asked[0].place, asked[0].floor, asked[0].id], [1, 'tower', 2, 'cab:1:0@t2']);
    const local = homesFeature._state().towerDecor[2].placed[0].contents[0]?.count || 0;
    assert.equal(local, left, 'the Tower cabinet in the game follows the site');
    assert.equal(local + (bot().queue[0].holder.general.cherry?.count || 0), 6);
  });

  it("a site that knows only the house is not believed about the Tower: the game's own floors are read", async () => {
    globalThis.fetch = async () => reply({ owner: 7, floors: 2, version: 5, items: [{ kind: 'cab', id: 'cab:9:0', floor: 0, pid: 9, slot: 0, cls: 'cherry', count: 50, x: 700 }] });
    home({ towerDecor: [{ placed: [cabinet(1, 300, 'cherry', 4)] }] });
    const engine = engineAt(floor(0), { mode: 'multiplayer' });
    craftybotFeature.restore({ owned: true, where: 'interior', tower: 0, x: 300 });
    assert.equal(await craftybotFeature._syncHouseStorage(engine, { force: true }), false);
    assert.equal(craftybotFeature._world(engine).count('cherry'), 4);
  });

  it('a list still on its way when the bot changes building is dropped', async () => {
    let answer;
    globalThis.fetch = () => new Promise((r) => { answer = () => r(reply({ owner: 7, floors: 2, version: 5, items: [{ kind: 'cab', id: 'cab:9:0', floor: 1, pid: 9, slot: 0, cls: 'cherry', count: 50, x: 700 }] })); });
    const engine = engineAt(floor(0), { mode: 'multiplayer' });
    craftybotFeature.restore({ owned: true, where: 'interior', floor: 0, x: 300 });
    const first = craftybotFeature._syncHouseStorage(engine, { force: true });
    craftybotFeature.restore({ owned: true, where: 'interior', tower: 0, x: 300 });
    answer();
    assert.equal(await first, false);
    assert.equal(craftybotFeature._remoteHouse().items.length, 0);
    assert.equal(craftybotFeature._world(engine).count('cherry'), 0);
  });
});
