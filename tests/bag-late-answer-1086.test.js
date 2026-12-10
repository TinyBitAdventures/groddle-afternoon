/**
 * #1086 trace 12-09: a drop the client gives up on (WAIT_MS, no answer in 15 s) shows its bag in the pack
 * again, droppable, while the server still settles it. The late answer is applied with no bag named
 * (and nulls the drop then in flight). One green bag is now dropped twice: the count falls once more
 * than there are empty green bags, and bagsKept takes the bag that holds something.
 * Fixed: each ref keeps its drop (lateDrops in drops-mp-feature.js): a late answer names its bag and leaves the drop
 * in flight alone, and a bag's drop given up stays marked, out of the pack, until its answer or refusal.
 * Failed on main 8697a88294b: 5 drops sent for 4 empty bags, b5 gone and its stacks spread over the pack.
 * Base text below from the 12-08 check:
 * #1086 reopened (live v0.99.0): four green Bigger Bags come back in a letter (the clamp refund, collected
 * at the mailbox: player-mail-feature applyReceipt addItem by count), the player drops the empty ones
 * on her house floor (a shared drop place; each drop joins the pile: ground_dropped with item + into),
 * and the first green bag, which holds two stacks, is the one that leaves; its stacks spread over the pack.
 * Run: node --test tests/bag-late-answer-1086.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { addItem } from '../public/js/inventory.js?v=a765eb41';
import { bagsFeature } from '../public/js/features/bags-feature.js?v=22edd28d';
import { layoutHeld } from '../public/js/pack-slots.js?v=be7cf866';

const GREEN = 'bag_bigger_green';
const GRAY = 'bag_bigger_gray';
const TABLE = { items: { [GREEN]: {}, [GRAY]: {} }, untradeable: {} };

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

/** Pack: green b5 first (guano 13, sapphire 3: "only two stacks"), then grey "Beverages" b1 (drinks). */
function makeEngine(client) {
  const inv = {};
  addItem(inv, GREEN, 1);
  addItem(inv, GRAY, 1);
  addItem(inv, 'guano', 13);
  addItem(inv, 'gem_sapphire', 3);
  addItem(inv, 'hooch', 24);
  const applied = new Set();
  const engine = {
    mode: 'multiplayer', started: true, streetTsid: 'RH_HOME_INT', dropTsid: 'RH_HOME_INT', inv, pc: { currants: 0 },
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
      bags: [{ key: 'b5', cls: GREEN }, { key: 'b1', cls: GRAY, name: 'Beverages' }],
      place: { pack: ['@b5', '@b1'], b5: ['guano', 'gem_sapphire'], b1: ['hooch'] },
      n: { pack: [0, 0], b5: [13, 3], b1: [24] },
    },
  }, engine);
  return engine;
}

const holding = (box) => box.slots.filter((s) => s.kind === 'stack').map((s) => `${s.cls}:${s.count}`).sort();

describe('#1086 reopened: empty green bags from a letter, dropped one by one on the house floor', () => {
  let drops;
  let client;
  let engine;
  before(async () => {
    globalThis.document = { baseURI: 'https://groddle.localhost/' };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.fetch = async (url) => {
      const body = String(url).includes('trade-items.json') ? TABLE : { drops: [] };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
    };
    Date.now = () => clock;
    client = fakeClient();
    ({ dropsMpFeature: drops } = await import('../public/js/features/drops-mp-feature.js?fresh=t1086late'));
    engine = makeEngine(client);
    drops.init(engine);
    drops.onTick(16, 0, engine);
    await tick();
  });
  after(() => {
    delete globalThis.document;
    delete globalThis.GRODDLE_MP_BOOT;
    delete globalThis.fetch;
    Date.now = realNow;
  });

  /** game.js dropPackBag (18731-18765): a leaving key refused; an empty plain bag marked + shared drop; else whole. */
  function dropPackBag(key) {
    const layout = bagsFeature.packLayout(engine);
    const leaving = (k) => bagsFeature.packBagLeaving(k) === true;
    if (key && layout.bags[key]?.cls === GREEN && leaving(key)) return 'leaving';
    const bagKey = layout.bags[key]?.cls === GREEN ? key : layout.pack.slots.find((s) => s.kind === 'bag' && s.cls === GREEN && !leaving(s.key))?.key;
    const box = bagKey ? layout.bags[bagKey] : null;
    if (!box) return 'none';
    if (box.used || box.name || box.sort) return `whole:${bagKey}`;
    bagsFeature.packBagLeaves(bagKey, engine, { drop: true });
    drops.sharedDrop({ classTsid: GREEN, count: 1, x: 920, y: 620, bag: bagKey }, engine);
    return `shared:${bagKey}`;
  }
  let opN = 0;
  /** drops.go 1076: a drop that joins the pile on a house floor (stack null, item + into). */
  function answerJoined() {
    const i = client.sent.findIndex(([k]) => k === 'ground_drop');
    assert.ok(i >= 0, 'a drop was sent');
    const [, sent] = client.sent.splice(i, 1)[0];
    const op = `drop-${String((opN += 1)).padStart(16, '0')}`;
    client.emit('msg:ground_dropped', { op, ref: sent.ref, status: 'settled', why: '', text: '', stack: null, item: { c: GREEN, n: 1 }, into: 'drop-2210b1722c9a6136' });
  }
  /** What the player sees: the pack as game.js draws it (layoutHeld over the drops shown). */
  const shown = () => layoutHeld(bagsFeature.packLayout(engine), drops.packHeld(engine), bagsFeature.packTakes());

  let ops = 0;
  const answered = new Set();
  function sentDrops() { return client.sent.filter(([k]) => k === 'ground_drop').map(([, p]) => p); }
  function answer(ref) {
    const op = `drop-${String((ops += 1)).padStart(16, '0')}`;
    client.emit('msg:ground_dropped', { op, ref, status: 'settled', why: '', text: '', stack: null, item: { c: GREEN, n: 1 }, into: 'drop-2210b1722c9a6136' });
  }
  const visibleEmpties = () => shown().pack.slots.filter((s) => s.kind === 'bag' && s.cls === GREEN && !s.held && !s.used && bagsFeature.packBagLeaving(s.key) !== true).map((s) => s.key);

  it('a drop given up after 15 s and answered late does not cost the bag that holds two stacks', async () => {
    addItem(engine.inv, GREEN, 4); // the letter's four
    engine.refreshPack();
    const first = visibleEmpties();
    assert.equal(first.length, 4, 'four empty green bags to drop');
    // 1. The first empty bag goes; the site is slow (dropAsk 3 tries x 5 s): no answer for 16 s.
    dropPackBag(first[0]);
    await tick();
    const slow = sentDrops()[0];
    assert.ok(slow, 'first drop sent');
    clock += 16000;
    // 2. 16 s on she drops the next empty bag: drop() gives the slow one up first, so its bag shows
    // in the pack again, droppable. She drops every empty green bag she sees, the given-up one too,
    // a few seconds apart, before the slow answer lands (one drop in flight, the rest wait their turn).
    const clicked = [];
    for (let step = 0; step < 6; step += 1) {
      const left = visibleEmpties();
      if (!left.length) break;
      clicked.push(left[0]);
      dropPackBag(left[0]);
      await tick();
      clock += 3000;
    }
    // 3. The answers come in order: the slow one first (late, ref no longer in flight), then the rest.
    answer(slow.ref);
    await tick();
    for (let i = 0; i < 8; i += 1) {
      const waiting = sentDrops().filter((d) => d.ref !== slow.ref && !answered.has(d.ref));
      if (!waiting.length) { clock += 3000; drops.onTick(16, 0, engine); await tick(); continue; }
      for (const d of waiting) { answered.add(d.ref); answer(d.ref); await tick(); }
      clock += 3000;
      await tick();
    }
    const greens = engine.inv[GREEN] || 0;
    const b5 = bagsFeature.packLayout(engine).bags.b5;
    assert.equal(sentDrops().length, 4, `one drop per empty green bag (clicked ${clicked.join(' ')})`);
    assert.equal(greens, 1, 'only the full green bag is left');
    assert.ok(b5, `clicked ${clicked.join(' ')}, green count ${greens}, sent ${sentDrops().length}: the first green bag b5 left the pack`);
    assert.deepEqual(holding(b5), ['gem_sapphire:3', 'guano:13'], 'b5 still holds its two stacks');
  });
});
