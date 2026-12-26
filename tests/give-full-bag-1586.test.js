/**
 * #1586 (Austin 2026-12-19, Explainer dec-19-evening-check call 3, A): a bag given with the pack's Give
 * goes whole, with what it holds, as Glitch's Give moved the bag's own itemstack (takeable.js 276
 * targetPC.addItemStack(this)), refused when anything inside is soulbound (takeable_give_conditions
 * 225-233). Before, the frame carried only { c, n: 1 } of the bag class: the receiver got an empty bag,
 * the giver's contents were laid out again over the pack, and of two bags of a class the empty one left
 * (pack-slots.js bagsKept). The giver's game (features/gifts-feature.js), the pure rules (js/gifts.js)
 * and the site's ledger and load-time apply (src/LedgerGift.php, through php -r) run here; the server's
 * rules are gifts_bag_1586_test.go.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const root = join(import.meta.dirname, '..');
const TABLE = JSON.parse(readFileSync(join(root, 'public/assets/content/trade-items.json'), 'utf8'));

const { page } = await import('./social-fake-dom.js');
globalThis.document = page().doc;
globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
let listed = [];
globalThis.fetch = async (url) => {
  const body = String(url).includes('trade-items.json') ? TABLE : { gifts: listed };
  return { status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
};
globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 0);

const { bagsFeature } = await import('../public/js/features/bags-feature.js?v=676fff06');
const { giftsFeature } = await import('../public/js/features/gifts-feature.js?v=001254ff');
const { addItem, countItem, removeItem } = await import('../public/js/inventory.js?v=f2b875a0');
const { GIFT_TEXT, bagGiveReason, giftEffects, normalizeGift } = await import('../public/js/gifts.js?v=5e1297bd');

const GREEN = 'bag_bigger_green';
const NEWBIE = { id: 9, name: 'Newbie' };

const handlers = {};
const client = {
  state: 'online', street: 'LA5', players: [NEWBIE], sent: [],
  on(ev, fn) { (handlers[ev] ||= []).push(fn); return () => {}; },
  off() {},
  send(kind, payload) { this.sent.push([kind, payload]); return true; },
  emit(ev, msg) { for (const fn of handlers[ev] || []) fn(msg); },
};

const applied = new Set();
const engine = {
  mode: 'multiplayer', started: true, streetTsid: 'LA5', inv: {}, pc: { currants: 0 }, data: {},
  query(hook, ...args) {
    if (hook === 'realtimeClient') return client;
    if (hook === 'ledgerReceipt') { if (applied.has(args[0])) return false; applied.add(args[0]); return true; }
    if (typeof bagsFeature[hook] === 'function') return bagsFeature[hook](...args);
    return null;
  },
  setData(k, v) { this.data[k] = v; }, param: () => null, updateHud() {},
  toast() {}, pushActivity() {}, playSound() {}, achievement() {},
  refreshPack() { bagsFeature.packLayout(engine); }, save() {},
};

/** A fresh pack: inv counts and the bags slice's arrangement. */
function pack(inv, prefs) {
  engine.inv = {};
  for (const [c, n] of Object.entries(inv)) addItem(engine.inv, c, n);
  bagsFeature.restore({ v: 1, migrated: true, starter: 'none', rock: {}, open: '', prefs }, engine);
}

/** What each bag of a class holds, by key: { key: ['cls:n', ...] }. */
function bagsOf(cls) {
  const layout = bagsFeature.packLayout(engine);
  return Object.fromEntries(Object.values(layout.bags).filter((b) => b.cls === cls).map((b) => [b.key, b.slots.filter((s) => s.kind === 'stack').map((s) => `${s.cls}:${s.count}`).sort()]));
}

giftsFeature.init(engine);
giftsFeature.restore(null, engine);
giftsFeature.onTick(16, 0, engine);
const session = globalThis.groddleGifts;
await session.sync();
await new Promise((r) => setTimeout(r, 5));

let opN = 0;
const nextOp = () => `gift-${(0xb000 + (opN += 1)).toString(16).padStart(16, '0')}`;

/** Two green bags, the empty one first: g1 holds the greeter things, g2 holds nothing. */
function twoGreens() {
  pack({ [GREEN]: 2, cherry: 5, apple: 3, plain_bubble: 4, pick: 1 }, {
    bags: [{ key: 'g2', cls: GREEN }, { key: 'g1', cls: GREEN }],
    place: { pack: ['@g2', '@g1', 'pick'], g1: ['cherry', 'apple', 'plain_bubble'], g2: [] },
    n: { pack: [0, 0, 1], g1: [5, 3, 4], g2: [] },
  });
}

/** Opens Give on the bag in pack slot `index` and clicks Give: the frame sent, or null. */
function giveFrom(index) {
  client.sent.length = 0;
  session.open({ to: NEWBIE, classTsid: GREEN, from: { cls: GREEN, container: 'pack', index, count: 1 } });
  document.querySelector('[data-gift-go]').click();
  return client.sent.find(([k]) => k === 'gift_give')?.[1] || null;
}

/** The server's settled answer to a frame, as gifts.go sends it (bag and bagKey echoed). */
function settled(frame, op = nextOp()) {
  return { status: 'settled', op, ref: frame.ref, to: NEWBIE, item: frame.item, box: null, ...(frame.bag ? { bag: frame.bag, bagKey: frame.bagKey } : {}), note: false, level: 4 };
}

describe('#1586: the giver gives the very bag chosen, whole', () => {
  it('sends the bag with every slot it holds, named by its key', () => {
    twoGreens();
    assert.deepEqual(bagsOf(GREEN), { g1: ['apple:3', 'cherry:5', 'plain_bubble:4'], g2: [] });
    const frame = giveFrom(1);
    assert.ok(frame, 'a gift_give was sent');
    assert.deepEqual(frame.item, { c: GREEN, n: 1 });
    assert.equal(frame.bagKey, 'g1');
    assert.deepEqual(frame.bag, [{ c: 'cherry', n: 5 }, { c: 'apple', n: 3 }, { c: 'plain_bubble', n: 4 }]);
    // Nothing leaves before the server answers.
    assert.equal(countItem(engine.inv, GREEN), 2);
    client.emit('msg:gift_given', settled(frame));
    assert.equal(countItem(engine.inv, GREEN), 1);
    for (const c of ['cherry', 'apple', 'plain_bubble']) assert.equal(countItem(engine.inv, c), 0, `${c} went with the bag`);
    assert.deepEqual(bagsOf(GREEN), { g2: [] }, 'the empty bag stays, the chosen one went (never the empty one)');
    assert.equal(countItem(engine.inv, 'pick'), 1);
    session.close();
  });

  it('of two empty bags, the one chosen is the one that leaves (R76)', () => {
    pack({ [GREEN]: 2, pick: 1 }, { bags: [{ key: 'e1', cls: GREEN }, { key: 'e2', cls: GREEN }], place: { pack: ['@e1', '@e2', 'pick'] }, n: { pack: [0, 0, 1] } });
    const frame = giveFrom(0);
    assert.deepEqual(frame.item, { c: GREEN, n: 1 });
    assert.equal(frame.bag, undefined, 'an empty bag goes by its count');
    client.emit('msg:gift_given', settled(frame));
    assert.deepEqual(Object.keys(bagsOf(GREEN)), ['e2'], 'e1 was chosen, e1 left (before: the last, e2)');
    session.close();
  });

  it('sends once on a double click, and applies a settled answer once', () => {
    twoGreens();
    client.sent.length = 0;
    session.open({ to: NEWBIE, classTsid: GREEN, from: { cls: GREEN, container: 'pack', index: 1, count: 1 } });
    const go = document.querySelector('[data-gift-go]');
    go.click();
    go.click();
    const frames = client.sent.filter(([k]) => k === 'gift_give');
    assert.equal(frames.length, 1, 'one frame');
    // The bag being given can't be picked again while it goes.
    assert.equal(session.givables().some((t) => t.kind === 'bag' && t.bagKey === 'g1'), false);
    const answer = settled(frames[0][1]);
    client.emit('msg:gift_given', answer);
    client.emit('msg:gift_given', answer);
    // The site's list brings the same op again: nothing more leaves.
    assert.equal(countItem(engine.inv, GREEN), 1);
    assert.deepEqual(bagsOf(GREEN), { g2: [] });
    session.close();
  });

  it('keeps the bag and all it holds when the give is refused, and after a cancel the answer still lands once', () => {
    twoGreens();
    const frame = giveFrom(1);
    client.emit('msg:gift_given', { status: 'refused', why: 'short', text: "You don't have enough of that item.", ref: frame.ref, to: NEWBIE });
    assert.deepEqual(bagsOf(GREEN), { g1: ['apple:3', 'cherry:5', 'plain_bubble:4'], g2: [] });
    assert.equal(countItem(engine.inv, GREEN), 2);
    // Cancel mid-flight: the window closes, the give is still the server's to answer.
    const again = giveFrom(1);
    session.close();
    client.emit('msg:gift_given', settled(again));
    assert.deepEqual(bagsOf(GREEN), { g2: [] });
    assert.equal(countItem(engine.inv, 'cherry'), 0);
  });

  it('ends short exactly what the ledger moved when the bag changed on the way', () => {
    twoGreens();
    const frame = giveFrom(1);
    // While the give waits: two cherries eaten, seven more apples arrive.
    removeItem(engine.inv, 'cherry', 2);
    addItem(engine.inv, 'apple', 7);
    client.emit('msg:gift_given', settled(frame));
    assert.equal(countItem(engine.inv, 'cherry'), 0, 'never more than the pack held');
    assert.equal(countItem(engine.inv, 'apple'), 7, 'the apples that came later stay');
    assert.equal(countItem(engine.inv, 'plain_bubble'), 0);
    assert.equal(countItem(engine.inv, GREEN), 1);
    session.close();
  });

  it('a reload during the send: the site\'s list applies it by the bag\'s key', () => {
    twoGreens();
    const op = nextOp();
    // The list as LedgerGift::mine gives it to the giver.
    const row = { op, side: 'gave', with: NEWBIE, items: [{ c: GREEN, n: 1 }, { c: 'cherry', n: 5 }, { c: 'apple', n: 3 }, { c: 'plain_bubble', n: 4 }], box: false, bag: true, bagKey: 'g1', note: null, ref: 'gx1' };
    const g = normalizeGift(row);
    assert.equal(g.bagKey, 'g1');
    assert.equal(g.bag.length, 3);
    listed = [row];
    return session.sync().then(() => {
      listed = [];
      assert.deepEqual(bagsOf(GREEN), { g2: [] });
      assert.equal(countItem(engine.inv, 'cherry'), 0);
    });
  });
});

describe('#1586: what a bag holds decides whether it can go', () => {
  it('refuses a soulbound thing inside with Glitch\'s words, anything else the ledger can\'t carry with ours', () => {
    assert.equal(bagGiveReason([{ c: 'cherry' }, { c: 'greeter_twig' }], TABLE), "This contains items locked to you and can't be given to another player.");
    assert.equal(bagGiveReason([{ c: 'bag_moving_box' }, { c: 'play_cube' }], TABLE), GIFT_TEXT.bagLocked, 'soulbound says so first');
    assert.equal(bagGiveReason([{ c: 'bag_generic' }], TABLE), GIFT_TEXT.bagCant, 'a bag inside a bag');
    assert.equal(bagGiveReason([{ c: 'bag_gift_box_wrapped' }], TABLE), GIFT_TEXT.bagCant);
    assert.equal(bagGiveReason([{ c: 'note' }], TABLE), GIFT_TEXT.bagNote);
    assert.equal(bagGiveReason([{ c: 'cherry' }], TABLE, () => ['quest-item']), GIFT_TEXT.bagCant);
    assert.equal(bagGiveReason([{ c: 'cherry' }, { c: 'pick' }, { c: 'element_red' }], TABLE), '');
    assert.equal(bagGiveReason(Array.from({ length: 17 }, () => ({ c: 'cherry' })), TABLE, () => [], null, GREEN), GIFT_TEXT.bagCant);
  });

  it('opens on a locked bag saying why, and sends nothing', () => {
    pack({ [GREEN]: 1, greeter_twig: 1, cherry: 2 }, { bags: [{ key: 'g1', cls: GREEN }], place: { pack: ['@g1'], g1: ['greeter_twig', 'cherry'] }, n: { pack: [0], g1: [1, 2] } });
    client.sent.length = 0;
    session.open({ to: NEWBIE, classTsid: GREEN, from: { cls: GREEN, container: 'pack', index: 0, count: 1 } });
    assert.equal(session.give.pick, null);
    assert.equal(document.querySelector('[data-gift-status]').textContent, GIFT_TEXT.bagLocked);
    document.querySelector('[data-gift-go]').click();
    assert.equal(client.sent.length, 0);
    session.close();
  });
});

describe('#1586: the receiver gets the bag holding what it held', () => {
  it('reads the server\'s message and makes one bag of it', () => {
    const g = normalizeGift({ op: 'gift-000000000000c001', from: { id: 7, name: 'Ada' }, item: { c: GREEN, n: 1 }, bag: [{ c: 'cherry', n: 5 }, { c: 'cherry', n: 2 }] }, 'got');
    const fx = giftEffects(g, { table: TABLE });
    assert.deepEqual(fx.pack, {}, 'the bag moves as one, not as counts');
    assert.deepEqual(fx.giveBag, { c: GREEN, contents: [{ c: 'cherry', n: 5 }, { c: 'cherry', n: 2 }] });
    assert.equal(fx.line, 'Ada gave you a Bigger Green Bag.');
    assert.deepEqual(fx.counters, [{ counter: `items_received:${GREEN}`, amount: 1, detail: { from: 7, count: 1 } }]);
    // A Gift Box or a non-bag never carries a bag's slots.
    assert.equal(normalizeGift({ op: 'gift-000000000000c001', item: { c: 'bag_gift_box', n: 1 }, bag: [{ c: 'cherry', n: 1 }] }, 'got').bag, undefined);
    assert.equal(normalizeGift({ op: 'gift-000000000000c001', item: { c: 'cherry', n: 1 }, bag: [{ c: 'cherry', n: 1 }] }, 'got').bag, undefined);
    assert.equal(normalizeGift({ op: 'gift-000000000000c001', item: { c: GREEN, n: 2 }, bag: [{ c: 'cherry', n: 1 }] }, 'got').bag, undefined);
  });

  it('puts the bag in the pack with its slots, once', () => {
    pack({ pick: 1 }, { bags: [], place: { pack: ['pick'] }, n: { pack: [1] } });
    const msg = { op: nextOp(), from: { id: 7, name: 'Ada' }, item: { c: GREEN, n: 1 }, bag: [{ c: 'cherry', n: 5 }, { c: 'apple', n: 3 }], box: null, note: null };
    client.emit('msg:gift_got', msg);
    client.emit('msg:gift_got', msg);
    assert.deepEqual(Object.values(bagsOf(GREEN)), [['apple:3', 'cherry:5']]);
    assert.equal(countItem(engine.inv, GREEN), 1);
    assert.equal(countItem(engine.inv, 'cherry'), 5);
  });

  it('with no room for the bag, it all still arrives (the ledger moved it)', () => {
    const inv = {};
    const place = [];
    const n = [];
    for (const c of ['pick', 'hoe', 'watering_can', 'axe', 'shovel', 'knife_and_board', 'frying_pan', 'saucepan', 'blender', 'cocktail_shaker', 'grinder', 'bean_seasoner', 'egg_seasoner', 'spindle', 'loomer', 'tinkertool']) {
      inv[c] = 1;
      place.push(c);
      n.push(1);
    }
    pack(inv, { bags: [], place: { pack: place }, n: { pack: n } });
    client.emit('msg:gift_got', { op: nextOp(), from: { id: 7, name: 'Ada' }, item: { c: GREEN, n: 1 }, bag: [{ c: 'cherry', n: 5 }], box: null, note: null });
    assert.equal(countItem(engine.inv, GREEN), 1);
    assert.equal(countItem(engine.inv, 'cherry'), 5);
  });
});

const skipSite = !HAS_SITE ? 'no groddle-afternoon-site checkout' : !HAS_PHP ? 'no php' : false;

function php(body) {
  const code = `foreach (['Economy', 'LedgerMath', 'WordFilter', 'CopyTags', 'LedgerDrop', 'LedgerGift'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\LedgerGift; ${body}`;
  return JSON.parse(execFileSync(PHP, ['-r', code]).toString());
}

describe('#1586: the site moves a bag whole or not at all', { skip: skipSite }, () => {
  const OP = 'gift-000000000000d001';
  const call = (gave, extra = {}) => php(`echo json_encode(LedgerGift::call(json_decode(${JSON.stringify(JSON.stringify({ op: OP, from: 7, to: 9, gave: { items: gave, currants: 0 }, ...extra }))}, true)));`);

  it('checks the server\'s call', () => {
    const bag = [{ c: GREEN, n: 1 }, { c: 'cherry', n: 5 }, { c: 'cherry', n: 2 }, { c: 'pick', n: 1, r: 40 }];
    const ok = call(bag, { bag: { key: 'g1' } });
    assert.equal(ok.bag, 'g1');
    assert.equal(ok.items.length, 4, 'the bag, then each slot (a class may fill two)');
    assert.equal(call(bag), null, 'without a bag named, one class twice is no give');
    const bad = [
      call([{ c: GREEN, n: 1 }], { bag: { key: 'g1' } }),
      call([{ c: GREEN, n: 1 }, { c: 'bag_generic', n: 1 }], { bag: { key: 'g1' } }),
      call([{ c: GREEN, n: 1 }, { c: 'note', n: 1 }], { bag: { key: 'g1' } }),
      call([{ c: GREEN, n: 1 }, { c: 'furniture_chair', n: 1 }], { bag: { key: 'g1' } }),
      call([{ c: GREEN, n: 1 }, { c: 'cherry', n: -5 }], { bag: { key: 'g1' } }),
      call([{ c: GREEN, n: 1 }, { c: 'cherry', n: 1e12 }], { bag: { key: 'g1' } }),
      call([{ c: GREEN, n: 2 }, { c: 'cherry', n: 1 }], { bag: { key: 'g1' } }),
      call([{ c: 'bag_gift_box', n: 1 }, { c: 'cherry', n: 1 }], { bag: { key: 'g1' } }),
      call([{ c: 'bag_furniture_cabinet', n: 1 }, { c: 'cherry', n: 1 }], { bag: { key: 'g1' } }),
      call([{ c: GREEN, n: 1 }, { c: 'cherry', n: 1 }], { bag: { key: 'pack' } }),
      call([{ c: GREEN, n: 1 }, { c: 'cherry', n: 1 }], { bag: { key: 'a/b' } }),
      call([{ c: GREEN, n: 1 }, { c: 'cherry', n: 1 }], { bag: 'g1' }),
      call([{ c: 'bag_gift_box', n: 1 }, { c: 'cherry', n: 1 }], { bag: { key: 'g1' }, box: true }),
      call([{ c: GREEN, n: 1 }, ...Array.from({ length: 17 }, () => ({ c: 'cherry', n: 1 }))], { bag: { key: 'g1' } }),
      call([{ c: 'note', n: 1 }], { bag: { key: 'g1' }, note: { title: 'x', body: 'y' } }),
    ];
    bad.forEach((b, i) => assert.equal(b, null, `bad call ${i}`));
  });

  const save = {
    inventory: { [GREEN]: 2, cherry: 5, apple: 3, pick: 1 },
    player: { currants: 0, level: 3 },
    systems: { features: { bags: { v: 1, migrated: true, rock: {}, open: '', prefs: {
      bags: [{ key: 'g2', cls: GREEN }, { key: 'g1', cls: GREEN }],
      place: { pack: ['@g2', '@g1', 'pick'], g1: ['cherry', 'apple'], g2: [] },
      n: { pack: [0, 0, 1], g1: [5, 3], g2: [] },
    } } } },
  };
  const gift = { op: OP, from: 7, to: 9, items: [{ c: GREEN, n: 1 }, { c: 'cherry', n: 5 }, { c: 'apple', n: 3 }], box: false, ref: 'gx1', note: null, at: 0, bag: 'g1', fromName: 'Ada' };
  const apply = (state, side, twice = false) => php(`$e = ['playerState' => ${JSON.stringify(JSON.stringify(state))}]; $g = json_decode(${JSON.stringify(JSON.stringify(gift))}, true); $o = LedgerGift::apply($e, '${side}', $g);${twice ? ` $o = LedgerGift::apply($o, '${side}', $g);` : ''} echo $o['playerState'];`);

  it('takes the giver\'s very bag out of a save that missed the answer (a reload during the send)', () => {
    const out = apply(save, 'gave', true);
    assert.deepEqual(out.inventory, { [GREEN]: 1, cherry: 0, apple: 0, pick: 1 }, 'once, however often it is applied');
    const prefs = out.systems.features.bags.prefs;
    assert.deepEqual(prefs.bags, [{ key: 'g2', cls: GREEN }], 'g1 went, never the empty g2');
    assert.deepEqual(prefs.place.pack, ['@g2', '', 'pick'], 'its slot stays empty');
    assert.equal(prefs.place.g1, undefined);
    assert.equal(prefs.n.g1, undefined);
  });

  it('gives a receiver who was offline the bag holding its slots', () => {
    const theirs = { inventory: { pick: 1 }, player: { currants: 0, level: 3 }, systems: { features: { bags: { v: 1, migrated: true, prefs: { bags: [{ key: 'b1', cls: 'bag_generic' }], place: { pack: ['@b1', '', 'pick'], b1: [] }, n: { pack: [0, 0, 1], b1: [] } } } } } };
    theirs.inventory.bag_generic = 1;
    const out = apply(theirs, 'got', true);
    assert.deepEqual(out.inventory, { pick: 1, bag_generic: 1, [GREEN]: 1, cherry: 5, apple: 3 });
    const prefs = out.systems.features.bags.prefs;
    assert.deepEqual(prefs.bags.map((b) => b.key), ['b1', 'b2']);
    assert.deepEqual(prefs.place.pack, ['@b1', '@b2', 'pick'], 'the first empty pack slot');
    assert.deepEqual(prefs.place.b2, ['cherry', 'apple']);
    assert.deepEqual(prefs.n.b2, [5, 3]);
    // A save with no arrangement yet takes the counts alone.
    const bare = apply({ inventory: {}, player: { currants: 0 }, systems: { features: {} } }, 'got');
    assert.deepEqual(bare.inventory, { [GREEN]: 1, cherry: 5, apple: 3 });
  });

  it('keeps the bag on the gift row and lists it to both', () => {
    const src = readFileSync(join(SITE_DIR, 'src/LedgerGift.php'), 'utf8');
    assert.match(src, /\$kept\[0\]\['bag'\] = \$gift\['bag'\]/);
    assert.match(src, /\$entry\['bagKey'\] = \$g\['bag'\]/);
  });
});
