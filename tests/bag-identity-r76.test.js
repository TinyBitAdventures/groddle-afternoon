/**
 * R76 (#1086, #544): a bag is its own thing, never "the last row of its class".
 *
 * Before: a bag's identity lived only in the order of the saved rows (prefs.bags), and layoutPack kept a
 * class's FIRST n rows (pack-slots.js `savedByCls.get(cls).slice(0, n)`), so whenever a bag class's count
 * fell, whichever row was last by then vanished and what it held was laid out again over free slots,
 * other bags and the magic rock. Online the count falls only when the server answers (drops-mp-feature
 * apply), so a second Drop of the same still-shown bag, or a bag picked up before the answer, made a
 * different bag the one that went; a ledger correction did the same by count.
 *
 * Glitch: takeable_drop moves `this` itemstack, the bag the client named (items/include/takeable.js
 * 157-213; main.js doVerb). Now: the bag chosen is marked to leave (bags-feature packBagLeaves ->
 * layoutPack bagsLeave) and goes whenever the count lands; a count with no bag named takes empty plain
 * bags first and a bag that holds something only when no empty one is left (pack-slots.js bagsKept);
 * a bag whose drop waits is held in the pack's view and is not dropped again.
 *
 * The random sequences drop, pick up, store, take, give and sell bags, solo and online with server
 * answers that come late, out of turn, refused or after the page gave up, and corrections by count, and
 * check after every step that no bag's contents moved and the bag counts match.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { addItem, countItem, removeItem } from '../public/js/inventory.js?v=a765eb41';
import { bagsFeature } from '../public/js/features/bags-feature.js?v=09d789f3';
import { applyCorrection } from '../public/js/features/ledger-feature.js?v=9390568d';
import { bagToGo, bagsKept, layoutHeld, layoutPack, normalizePrefs } from '../public/js/pack-slots.js?v=be7cf866';

const GRAY = 'bag_bigger_gray';
const GREEN = 'bag_bigger_green';
const BAGS = [GRAY, GREEN];
const TABLE = { items: { [GRAY]: {}, [GREEN]: {}, cherry: { food: true } }, untradeable: {} };
const DRINKS = ['coffee', 'hot_chocolate', 'milk_butterfly', 'beer', 'orange_juice', 'lemon_juice'];
const TOOLS = ['plank', 'grain'];

/** A seeded random (mulberry32). */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fakeClient() {
  const handlers = {};
  return {
    state: 'online', street: 'HOUSE_7', sent: [],
    on(ev, fn) { (handlers[ev] ||= []).push(fn); return () => {}; },
    send(kind, payload) { this.sent.push([kind, payload]); return true; },
    emit(ev, msg) { for (const fn of handlers[ev] || []) fn(msg); },
  };
}

let clock = 1_800_000_000_000;
const realNow = Date.now;
const tick = () => new Promise((r) => setTimeout(r, 2));

function globalsUp() {
  globalThis.document = { baseURI: 'https://groddle.localhost/' };
  globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
  globalThis.fetch = async (url) => {
    const body = String(url).includes('trade-items.json') ? TABLE : { drops: [] };
    return { status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
  };
  Date.now = () => clock;
}
function globalsDown() {
  delete globalThis.document;
  delete globalThis.GRODDLE_MP_BOOT;
  delete globalThis.fetch;
  Date.now = realNow;
}

/**
 * The pack: grey b1 (empty), b2 "Beverages" (six drinks), b3 (empty); green b4 (plank, grain), b5 (empty,
 * named "Spare"); three cherries loose.
 */
function makeEngine(mode, client = null) {
  const inv = {};
  addItem(inv, GRAY, 3);
  addItem(inv, GREEN, 2);
  DRINKS.forEach((c) => addItem(inv, c, 5));
  TOOLS.forEach((c) => addItem(inv, c, 4));
  addItem(inv, 'cherry', 3);
  const applied = new Set();
  const engine = {
    mode, started: true, streetTsid: 'RH_HOME_INT', dropTsid: 'RH_HOME_INT', inv, pc: { currants: 0 },
    player: { x: 900, y: 620 }, data: {},
    query(hook, ...args) {
      if (hook === 'realtimeClient') return client;
      if (hook === 'homeDropOrigin') return { owner: 7, room: 'interior', floor: 0, houseX: 750, own: true };
      if (hook === 'ledgerReceipt') { if (applied.has(args[0])) return false; applied.add(args[0]); return true; }
      if (typeof bagsFeature[hook] === 'function') return bagsFeature[hook](...args);
      return null;
    },
    setData(k, v) { this.data[k] = v; }, param: () => null, updateHud() {},
    dropWorldStack: () => ({ ok: true }), redrawDroppedStacks() {}, toast() {}, pushActivity() {}, playSound() {}, floatText() {},
    refreshPack() { bagsFeature.packLayout(engine); }, save() {},
  };
  bagsFeature.restore({
    v: 1, migrated: true, starter: 'none', rock: {}, open: '',
    prefs: {
      bags: [{ key: 'b1', cls: GRAY }, { key: 'b3', cls: GRAY }, { key: 'b2', cls: GRAY, name: 'Beverages' }, { key: 'b4', cls: GREEN }, { key: 'b5', cls: GREEN, name: 'Spare' }],
      place: { pack: ['@b1', '@b2', '@b3', '@b4', '@b5', 'cherry'], b1: [], b2: DRINKS, b3: [], b4: TOOLS, b5: [] },
      n: { pack: [0, 0, 0, 0, 0, 3], b1: [], b2: DRINKS.map(() => 5), b3: [], b4: TOOLS.map(() => 4), b5: [] },
    },
  }, engine);
  return engine;
}

/** What a bag holds, as a sorted list (its slots may close up, but nothing goes in or out). */
const holding = (box) => box.slots.filter((s) => s.kind === 'stack').map((s) => `${s.cls}:${s.count}`).sort();

/** The pack's bags now: key -> { cls, name, contents }. */
function bagsNow(engine) {
  const layout = bagsFeature.packLayout(engine);
  return { layout, bags: new Map(Object.values(layout.bags).map((b) => [b.key, { cls: b.cls, name: b.name || '', contents: holding(b) }])) };
}

/** The invariants every step keeps (`model`: what the player has done to the bags they hold). */
function check(engine, model, why, gone = []) {
  const { layout, bags } = bagsNow(engine);
  assert.deepEqual(layout.rock, {}, `${why}: the magic rock holds nothing`);
  assert.deepEqual(layout.rockBags, [], `${why}: no bag in the rock`);
  const loose = layout.pack.slots.filter((s) => s.kind === 'stack').map((s) => `${s.cls}:${s.count}`);
  assert.deepEqual(loose, ['cherry:3'], `${why}: nothing spilled into the pack row`);
  for (const cls of BAGS) {
    assert.equal(countItem(engine.inv, cls), [...bags.values()].filter((b) => b.cls === cls).length, `${why}: ${cls} count matches its bags`);
  }
  for (const [key, want] of model) {
    const got = bags.get(key);
    if (!got) {
      if (gone.includes(key)) continue;
      assert.deepEqual(want.contents, [], `${why}: ${key} (${want.name || want.cls}) held ${want.contents.join(', ')} and left by a count`);
      continue;
    }
    assert.deepEqual(got.contents, want.contents, `${why}: ${key} holds what it held`);
    assert.equal(got.name, want.name, `${why}: ${key} keeps its name`);
  }
  return bags;
}

/** The model follows a step: `gone` keys must have left, `added` came in; count removals take empty bags. */
function settleModel(engine, model, why, { gone = [], added = [], byCount = 0 } = {}) {
  const bags = check(engine, model, why, gone);
  const left = [...model.keys()].filter((k) => !bags.has(k));
  for (const k of gone) assert.ok(left.includes(k), `${why}: the bag chosen (${k}) is the one that left`);
  assert.equal(left.length, gone.length + byCount, `${why}: ${gone.length + byCount} bag(s) left, not ${left.join(',')}`);
  for (const k of left) model.delete(k);
  for (const [k, v] of added) model.set(k, v);
  for (const [k, v] of bags) {
    if (model.has(k)) continue;
    // Only an empty bag arrives by a count (a pick up from the shared floor).
    assert.deepEqual(v.contents, [], `${why}: ${k} arrived holding ${v.contents.join(', ')}`);
    model.set(k, v);
  }
}

describe('R76 bagsKept: which bag a falling count takes', () => {
  const prefs = normalizePrefs({
    bags: [{ key: 'a', cls: GRAY }, { key: 'full', cls: GRAY }, { key: 'named', cls: GRAY, name: 'Mine' }, { key: 'b', cls: GRAY }],
    place: { pack: ['@a', '@full', '@named', '@b'], full: ['cherry'] },
    n: { pack: [0, 0, 0, 0], full: [3] },
  });
  const rows = prefs.bags;
  const left = (n, leave) => bagsKept(rows, n, prefs, leave).map((r) => r.key);
  it('empty plain bags first (last first), then empty named ones, a bag holding something last', () => {
    assert.deepEqual(left(3), ['a', 'full', 'named']);
    assert.deepEqual(left(2), ['full', 'named']);
    assert.deepEqual(left(1), ['full']);
    assert.deepEqual(left(0), []);
  });
  it('a bag chosen to leave goes first, an empty one only (a chosen bag that holds something never goes by a count)', () => {
    assert.deepEqual(left(3, ['named']), ['a', 'full', 'b']);
    assert.deepEqual(left(3, ['full']), ['a', 'full', 'named']);
  });
  it('bagToGo names the bag a count would take', () => {
    assert.equal(bagToGo(prefs, GRAY), 'b');
    assert.equal(bagToGo(prefs, GRAY, ['named']), 'named');
    assert.equal(bagToGo(prefs, GREEN), '');
  });
  it('layoutPack: the full bag last in the rows keeps its contents when the count falls (was: spilled)', () => {
    const inv = {};
    addItem(inv, GRAY, 4);
    addItem(inv, 'cherry', 3);
    const p = { ...prefs, bags: [rows[0], rows[2], rows[3], rows[1]] };
    const out = layoutPack({ ...inv, [GRAY]: 3 }, p);
    assert.deepEqual(holding(out.bags.full), ['cherry:3']);
    assert.deepEqual(out.bagsGone, ['b']);
  });
  it('layoutHeld holds the slot of a bag whose drop waits, and only while its count is held', () => {
    const inv = {};
    addItem(inv, GRAY, 4);
    addItem(inv, 'cherry', 3);
    const layout = layoutPack(inv, prefs);
    const marks = [{ cls: GRAY, bag: 'a', n: 1 }];
    const shown = layoutHeld(layout, { [GRAY]: 1 }, marks);
    assert.equal(shown.pack.slots.find((s) => s.key === 'a').held, true);
    assert.ok(!shown.pack.slots.some((s) => s.key !== 'a' && s.held));
    assert.ok(!layoutHeld(layout, { cherry: 1 }, marks).pack.slots.some((s) => s.kind === 'bag' && s.held));
  });
});

describe('R76 the #1086 cases, online (the player\'s own house, a shared drop place)', () => {
  let drops;
  let client;
  let engine;
  before(async () => {
    globalsUp();
    client = fakeClient();
    ({ dropsMpFeature: drops } = await import('../public/js/features/drops-mp-feature.js?fresh=r76-cases'));
    engine = makeEngine('multiplayer', client);
    drops.init(engine);
    drops.onTick(16, 0, engine);
    await tick();
  });
  after(globalsDown);

  /** game.js dropPackBag's empty-bag branch online: the bag is marked to leave and the drop names it. */
  const dropEmpty = (key, cls = GRAY) => {
    if (bagsFeature.packBagLeaving(key)) return 'refused';
    bagsFeature.packBagLeaves(key, engine, { drop: true });
    return drops.sharedDrop({ classTsid: cls, count: 1, x: 920, y: 620, bag: key }, engine);
  };
  let opN = 0;
  const answer = (status = 'settled', why = '') => {
    const i = client.sent.findIndex(([k]) => k === 'ground_drop');
    assert.ok(i >= 0, 'a drop was sent');
    const [, sent] = client.sent.splice(i, 1)[0];
    const op = `drop-${String((opN += 1)).padStart(16, '0')}`;
    client.emit('msg:ground_dropped', status === 'settled'
      ? { op, ref: sent.ref, status, stack: { id: op, c: sent.item.c, n: 1, x: 170, y: 620, by: { id: 7, name: 'A' }, at: 1 } }
      : { ref: sent.ref, status, why });
  };

  it('a second Drop of the same bag while its answer waits is refused; the bag is held in the pack\'s view', async () => {
    assert.equal(dropEmpty('b3'), true);
    await tick();
    const shown = layoutHeld(bagsFeature.packLayout(engine), drops.packHeld(engine), bagsFeature.packTakes());
    assert.equal(shown.pack.slots.find((s) => s.key === 'b3')?.held, true, 'b3 is held while its drop waits');
    assert.equal(dropEmpty('b3'), 'refused');
    assert.equal(drops.sharedDrop({ classTsid: GRAY, count: 1, x: 920, y: 620, bag: 'b3' }, engine), true, 'and the drop feature sends nothing more for it');
    assert.equal(client.sent.filter(([k]) => k === 'ground_drop').length, 1);
    answer();
    await tick();
    const now = bagsFeature.packLayout(engine);
    assert.ok(!now.bags.b3, 'b3 left');
    assert.equal(now.bags.b2?.name, 'Beverages');
    assert.deepEqual(holding(now.bags.b2), DRINKS.map((c) => `${c}:5`).sort());
    assert.equal(bagsFeature.packBagLeaving('b3'), false);
  });

  it('a full bag picked up before the answer is not the one that leaves', async () => {
    const out = bagsFeature.packTakeBag('b2', engine);
    assert.equal(out.ok, true);
    assert.equal(dropEmpty('b1'), true);
    await tick();
    const back = bagsFeature.packGiveBag(GRAY, out.contents, engine, out.name);
    assert.equal(back.ok, true);
    answer();
    await tick();
    const now = bagsFeature.packLayout(engine);
    assert.ok(!now.bags.b1, 'b1, the bag chosen, left');
    assert.equal(now.bags[back.key]?.name, 'Beverages');
    assert.deepEqual(holding(now.bags[back.key]), DRINKS.map((c) => `${c}:5`).sort());
  });

  it('a refused drop leaves its bag in the pack, shown and droppable again', async () => {
    assert.equal(dropEmpty('b5', GREEN), true);
    await tick();
    answer('refused', 'full');
    await tick();
    assert.equal(bagsFeature.packBagLeaving('b5'), false);
    assert.ok(bagsFeature.packLayout(engine).bags.b5);
  });

  it('a ledger correction of a bag class takes an empty bag, not the full one last in the rows', () => {
    // Green: b4 (plank, grain) and b5 "Spare" (empty, named). The full one is made last in the rows.
    bagsFeature.restore({ ...bagsFeature.save(), prefs: { ...bagsFeature.save().prefs, bags: [...bagsFeature.save().prefs.bags.filter((b) => b.key !== 'b4'), { key: 'b4', cls: GREEN }] } }, engine);
    const taken = applyCorrection(engine.inv, engine.pc, { items: { [GREEN]: 1 } });
    assert.deepEqual(taken.items, { [GREEN]: 1 });
    const now = bagsFeature.packLayout(engine);
    assert.ok(!now.bags.b5, 'the empty one went');
    assert.deepEqual(holding(now.bags.b4), TOOLS.map((c) => `${c}:4`).sort(), 'the full one keeps what it holds');
    assert.deepEqual(now.rock, {});
  });
});

/**
 * One random run. Online: drops of empty bags go to a fake server whose answers come later, in turn,
 * sometimes refused, sometimes after the page gave up (15 s); gifts wait for their answer too, and the
 * ledger corrects a class by count. Solo: everything lands at once.
 */
async function run(seed, mode) {
  const log = [];
  try {
    return await steps(seed, mode, log);
  } catch (err) {
    console.error(`seed ${seed} ${mode} steps: ${log.join(" ")}`);
    throw err;
  }
}

async function steps(seed, mode, log) {
  const rand = rng(seed);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const client = mode === 'multiplayer' ? fakeClient() : null;
  let drops = null;
  const engine = makeEngine(mode, client);
  if (client) {
    ({ dropsMpFeature: drops } = await import(`../public/js/features/drops-mp-feature.js?fresh=r76-${mode}-${seed}`));
    drops.init(engine);
    drops.onTick(16, 0, engine);
    await tick();
  }
  const model = new Map(bagsNow(engine).bags);
  check(engine, model, 'start');
  const floor = [];        // bags with things in them or a name, dropped whole (the player's own)
  const cabinet = [];      // bags stored whole
  const shared = { [GRAY]: 0, [GREEN]: 0 }; // empty bags on the shared floor
  const gifts = [];        // { key, cls } waiting for their answer
  const waiting = [];      // { key } drops sent or queued, in order
  let opN = 0;
  for (let step = 0; step < 60; step += 1) {
    clock += 400 + Math.floor(rand() * 2600);
    if (drops) drops.onTick(16, clock, engine);
    await tick();
    const { layout } = bagsNow(engine);
    const shown = drops ? layoutHeld(layout, drops.packHeld(engine), bagsFeature.packTakes()) : layout;
    const visible = shown.pack.slots.filter((s) => s.kind === 'bag' && !s.held).map((s) => layout.bags[s.key]);
    // A bag being given waits in the Give window (gifts-feature give.waiting): nothing else is done with it meanwhile.
    const emptyPlain = visible.filter((b) => !b.used && !b.name && !b.sort && !bagsFeature.packBagLeaving(b.key) && !gifts.some((g) => g.key === b.key));
    const holdsOrNamed = visible.filter((b) => b.used || b.name || b.sort);
    const ops = [];
    if (emptyPlain.length) ops.push('dropEmpty', 'dropEmpty', 'storeEmpty', 'sell');
    if (emptyPlain.length && client) ops.push('give');
    if (holdsOrNamed.length) ops.push('dropWhole', 'storeWhole');
    if (floor.length) ops.push('pickWhole', 'pickWhole');
    if (cabinet.length) ops.push('takeWhole');
    if (shared[GRAY] + shared[GREEN] > 0) ops.push('pickShared');
    if (client && client.sent.some(([k]) => k === 'ground_drop')) ops.push('answer', 'answer', 'answer', 'refuse');
    if (gifts.length) ops.push('giftAnswer');
    // A correction by count, of a class with an empty bag to spare after every leave still waiting (a count that
    // leaves fewer bags than hold things would empty one of them whichever bag it took: that is a real loss).
    const waitsOn = (cls) => waiting.filter((w) => w.cls === cls).length + gifts.filter((g) => g.cls === cls).length;
    const spare = BAGS.filter((c) => Object.values(layout.bags).filter((b) => b.cls === c && !b.used).length > waitsOn(c));
    if (client && spare.length) ops.push('correct');
    if (client) ops.push('again');
    if (!ops.length) continue;
    const op = pick(ops);
    const why = `seed ${seed} ${mode} step ${step} ${op}`;
    log.push(`${op}[${visible.map((b) => `${b.key}${b.used ? "*" : ""}${bagsFeature.packBagLeaving(b.key) ? "!" : ""}`).join(",")}]`);
    if (op === 'dropEmpty') {
      const b = pick(emptyPlain);
      log[log.length - 1] += `:${b.key}`;
      bagsFeature.packBagLeaves(b.key, engine, { drop: true });
      if (client) {
        assert.equal(drops.sharedDrop({ classTsid: b.cls, count: 1, x: 920, y: 620, bag: b.key }, engine), true, why);
        waiting.push({ key: b.key, cls: b.cls });
        await tick();
        settleModel(engine, model, why);
      } else {
        // game.js dropPackItem: the drop lands at once and names its bag (packBagGoes).
        removeItem(engine.inv, b.cls, 1);
        bagsFeature.packBagGoes(b.key, engine);
        shared[b.cls] += 1;
        settleModel(engine, model, why, { gone: [b.key] });
      }
    } else if (op === 'again') {
      // A second Drop of a bag whose answer waits (game.js refuses it; the drop feature sends nothing either).
      const w = waiting.find((x) => bagsFeature.packBagLeaving(x.key));
      if (!w) continue;
      const sent = client.sent.length;
      assert.equal(bagsFeature.packBagLeaving(w.key), true, why);
      assert.equal(drops.sharedDrop({ classTsid: w.cls, count: 1, x: 920, y: 620, bag: w.key }, engine), true, why);
      await tick();
      assert.equal(client.sent.length, sent, `${why}: nothing more sent`);
      settleModel(engine, model, why);
    } else if (op === 'storeEmpty' || op === 'sell') {
      // home-storage cabinetPutFromPack and a vendor sale: the bag chosen leaves at once, by its count.
      const b = pick(emptyPlain);
      bagsFeature.packBagLeaves(b.key, engine);
      removeItem(engine.inv, b.cls, 1);
      if (op === 'storeEmpty') cabinet.push({ cls: b.cls, contents: [], name: '' });
      settleModel(engine, model, why, { gone: [b.key] });
    } else if (op === 'give') {
      const b = pick(emptyPlain);
      log[log.length - 1] += `:${b.key}`;
      bagsFeature.packBagLeaves(b.key, engine);
      gifts.push({ key: b.key, cls: b.cls });
      settleModel(engine, model, why);
    } else if (op === 'giftAnswer') {
      const g = gifts.splice(Math.floor(rand() * gifts.length), 1)[0];
      const still = model.has(g.key);
      removeItem(engine.inv, g.cls, 1);
      settleModel(engine, model, why, still ? { gone: [g.key] } : { byCount: 1 });
    } else if (op === 'dropWhole' || op === 'storeWhole') {
      const b = pick(holdsOrNamed);
      const res = bagsFeature.packTakeBag(b.key, engine);
      assert.equal(res.ok, true, why);
      (op === 'dropWhole' ? floor : cabinet).push({ cls: res.cls, contents: res.contents, name: res.name || '' });
      settleModel(engine, model, why, { gone: [b.key] });
    } else if (op === 'pickWhole' || op === 'takeWhole') {
      const list = op === 'pickWhole' ? floor : cabinet;
      const at = Math.floor(rand() * list.length);
      const rec = list[at];
      const res = bagsFeature.packGiveBag(rec.cls, rec.contents, engine, rec.name);
      if (!res.ok) continue;
      list.splice(at, 1);
      settleModel(engine, model, why, { added: [[res.key, { cls: rec.cls, name: rec.name, contents: rec.contents.map((c) => `${c.cls}:${c.count}`).sort() }]] });
    } else if (op === 'pickShared') {
      // drops-mp apply 'took': the count goes up, a new empty bag.
      const cls = pick(BAGS.filter((c) => shared[c] > 0));
      shared[cls] -= 1;
      addItem(engine.inv, cls, 1);
      engine.refreshPack();
      settleModel(engine, model, why);
    } else if (op === 'answer' || op === 'refuse') {
      const i = client.sent.findIndex(([k]) => k === 'ground_drop');
      const [, sent] = client.sent.splice(i, 1)[0];
      const w = waiting.shift();
      const still = model.has(w.key);
      const marked = bagsFeature.packBagLeaving(w.key);
      if (op === 'answer') {
        const id = `drop-${String(seed).padStart(6, '0')}${String((opN += 1)).padStart(10, '0')}`;
        client.emit('msg:ground_dropped', { op: id, ref: sent.ref, status: 'settled', stack: { id, c: sent.item.c, n: 1, x: 170, y: 620, by: { id: 7, name: 'A' }, at: 1 } });
        await tick();
        shared[sent.item.c] += 1;
        // The bag chosen goes, while the page still waits on its drop; a late one (given up) takes an empty bag.
        settleModel(engine, model, why, still && marked ? { gone: [w.key] } : { byCount: 1 });
      } else {
        client.emit('msg:ground_dropped', { ref: sent.ref, status: 'refused', why: 'rate' });
        await tick();
        assert.equal(bagsFeature.packBagLeaving(w.key), false, `${why}: a refused drop's bag stays`);
        settleModel(engine, model, why);
      }
      // The drops behind it go now.
      await tick();
    } else if (op === 'correct') {
      const cls = pick(spare);
      applyCorrection(engine.inv, engine.pc, { items: { [cls]: 1 } });
      engine.refreshPack();
      settleModel(engine, model, why, { byCount: 1 });
    }
  }
  return log;
}

describe('R76 random sequences: no bag\'s contents ever move unless the player moved them', () => {
  before(globalsUp);
  after(globalsDown);
  for (const mode of ['solo', 'multiplayer']) {
    it(`${mode}: 12 runs of 60 steps`, async () => {
      const seen = new Set();
      for (let seed = 1; seed <= 12; seed += 1) for (const op of await run(seed * 7919, mode)) seen.add(op.split("[")[0]);
      // The runs reach every kind of step this mode has.
      const want = mode === 'solo'
        ? ['dropEmpty', 'storeEmpty', 'sell', 'dropWhole', 'storeWhole', 'pickWhole', 'takeWhole', 'pickShared']
        : ['dropEmpty', 'again', 'answer', 'refuse', 'give', 'giftAnswer', 'correct', 'dropWhole', 'pickWhole', 'pickShared'];
      for (const op of want) assert.ok(seen.has(op), `a run did ${op}`);
    });
  }
});
