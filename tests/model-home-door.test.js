/**
 * A model home's front on its street, bought and sold (own-a-model-home, ours, 2026-12-26; plan C2, K 18, 20 to 24, 32, E):
 * features/quarter-feature.js on a street of WAITING_QUARTERS, played as the game would once it opens. Solo the save's
 * purse pays, online the site's ledger does and the page follows its answer once.
 *
 * Run: node --test tests/model-home-door.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { MODEL_TEXT } from '../public/js/quarter.js?v=4de23e97';
import { drawnHouse, frontOf, quarterFeature, _quarterAnswered, _quarterState, _resetQuarter } from '../public/js/features/quarter-feature.js?v=ddcede9f';
import { homesFeature } from '../public/js/features/homes-feature.js?v=e8053734';
import { buildWaiting } from '../tools/waiting-streets.mjs';
import { Display, fakePixi } from './fake-scene.js';

const { streets } = buildWaiting();
const LARGE = 'GQRAM1100BLOCK1';
const MEDIUM = 'GQRAM2100BLOCK1';
const BLOCK = 'GQRMM1100BLOCK1';
const street = (tsid) => {
  const s = JSON.parse(JSON.stringify(streets[tsid] || JSON.parse(readFileSync(join(import.meta.dirname, '..', `public/assets/streets/${tsid}.json`), 'utf8'))));
  // Exercise open-for-sale estate buying/selling even while Alakol Estates ships Coming Soon (W184).
  if (s.quarter?.kind === 'model') delete s.quarter.soon;
  return s;
};
const copy = (v) => JSON.parse(JSON.stringify(v));

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.destroyed = false; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });

/** What homes-feature is asked: the packing and the trip in, stood in for here (their own tests hold them). */
const packed = [];
const entered = [];
let packAnswer = { ok: true, pieces: 2, items: 1 };
const own = {};
let savedPixi;
before(() => {
  savedPixi = globalThis.PIXI;
  globalThis.PIXI = testPixi;
  for (const k of ['homeModelGiveBack', 'enterModelHome', 'homeBuybackKeep', 'homeBuybackRestore']) own[k] = homesFeature[k];
  homesFeature.homeModelGiveBack = (engine, opts) => { packed.push(opts); return { ...packAnswer }; };
  homesFeature.enterModelHome = (at) => { entered.push(at); return true; };
  homesFeature.homeBuybackKeep = () => null;
  homesFeature.homeBuybackRestore = () => null;
});
after(() => {
  globalThis.PIXI = savedPixi;
  Object.assign(homesFeature, own);
});
beforeEach(() => {
  _resetQuarter();
  packed.length = 0;
  entered.length = 0;
  packAnswer = { ok: true, pieces: 2, items: 1 };
});

function fakeEngine({ mode = 'solo', currants = 0, client = null, at = LARGE, dialogue = false } = {}) {
  const targets = new Set();
  const applied = [];
  const log = { toasts: [], asks: [], data: {} };
  const engine = {
    log, targets, applied, mode, started: true, PIXI: testPixi, entityLayer: new Display(), streetTsid: at, street: street(at),
    pc: { name: 'Ur', currants }, player: { x: 10, y: 0 },
    setData: (k, v) => { log.data[k] = v; },
    param: () => null,
    save() {},
    toast: (t) => log.toasts.push(t),
    pushActivity() {},
    updateHud() {},
    // A house style turned round: no model home may ever show either.
    homeContext: () => ({ owned: true, style: 'firebog', house: { chassis: 'frog', config: {}, facingRight: true } }),
    homeTravel: () => Promise.resolve(true),
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: (hook, ...args) => {
      if (hook === 'realtimeClient') return client;
      if (hook === 'ledgerReceipt') { if (applied.includes(args[0])) return false; applied.push(args[0]); return true; }
      if (hook === 'visitModelHome') { log.visits = [...(log.visits || []), args.filter((a) => a !== engine)]; return true; }
      if (hook === 'modelHomeDoorVerbs') return [{ id: args[0] === 12 ? 'enter' : 'knock', label: args[0] === 12 ? 'Go inside' : 'Knock on the door', enabled: true, room: args[3] }];
      return null;
    },
  };
  if (dialogue) engine.scriptedDialogue = (opts) => log.asks.push(opts);
  return engine;
}
const at = (engine, lot) => [...engine.targets].find((t) => t.quarterLot === lot);
const verbs = (engine, lot) => quarterFeature.verbsFor(at(engine, lot), engine);
const verb = (engine, lot, id) => verbs(engine, lot).find((v) => v.id === id);
const run = (engine, lot, id) => quarterFeature.runVerb(at(engine, lot), id, engine);
function goTo(engine, tsid) {
  quarterFeature.onStreetClear(engine);
  engine.street = street(tsid);
  engine.streetTsid = tsid;
  quarterFeature.onStreetEnter(engine.street, engine);
}
const start = (engine, saved) => {
  quarterFeature.restore(saved, engine);
  quarterFeature.onStreetEnter(engine.street, engine);
  return engine;
};

describe('the front is always the lot\'s own house (the style is locked)', () => {
  it('whoever owns it and however they turned their own house', () => {
    const spot = street(LARGE).quarter.lots[0];
    const row = { owner: { id: 7, name: 'Ada' }, style: 'firebog', house: { chassis: 'frog', config: {}, facingRight: true }, homeHouse: false };
    assert.deepEqual(drawnHouse(spot, frontOf(LARGE, row)), { sprite: 'door_asset_alakol_1', house: null });
    assert.equal(frontOf(LARGE, row).house, null, 'and nothing of theirs to turn it by');
    assert.equal(frontOf(BLOCK, row), row, 'a Quarter lot stays as it is');
    assert.equal(frontOf(LARGE, null), null);
  });

  it('for sale it says so with its price, and the question says what half back means before a currant moves', () => {
    const engine = start(fakeEngine({ currants: 200000, dialogue: true }), { bonusUnlocked: 1 });
    const [buy] = verbs(engine, 1116);
    assert.deepEqual([buy.id, buy.label, buy.enabled, buy.tooltip], ['quarter_claim', 'Buy this home', true, 'Purchase location for 200,000 currants. Its size is fixed, and selling it later gives you half back.']);
    assert.equal(verbs(engine, 1116).some((v) => v.id.startsWith('quarter_move')), false, 'nobody moves house into one');
    run(engine, 1116, 'quarter_claim');
    const ask = engine.log.asks.at(-1);
    assert.match(ask.beats[0].text, /200,000 currants/);
    assert.match(ask.beats[0].text, /half back: 100,000 currants/);
    assert.match(ask.beats[0].text, /this large home[\s\S]*can't be made bigger later[\s\S]*doesn't replace your house or your Quarter lot/);
    assert.equal(engine.pc.currants, 200000);
    assert.deepEqual(quarterFeature.save(), { bonusUnlocked: 1 });
  });
});

describe('solo', () => {
  it('bought, it is a home with a number of its own: in by its door, never your home street', () => {
    const engine = start(fakeEngine({ currants: 200000 }), { bonusUnlocked: 1 });
    run(engine, 1138, 'quarter_claim');
    assert.equal(engine.pc.currants, 0);
    assert.deepEqual(quarterFeature.save(), { bonusUnlocked: 1, model: { street: LARGE, lot: 1138, paid: 200000, room: 1 } });
    assert.deepEqual(verbs(engine, 1138).map((v) => v.id), ['quarter_model_enter', 'quarter_sign', 'quarter_release']);
    run(engine, 1138, 'quarter_model_enter');
    assert.equal(entered.length, 1);
    assert.deepEqual({ ...entered[0], hall: '' }, { street: LARGE, lot: 1138, label: '1138 Alakol Estates', hall: '', room: 1, layout: 'alakol-large' });
    // Saved and read back, the same home.
    const saved = copy(quarterFeature.save());
    _resetQuarter();
    const again = start(fakeEngine({}), saved);
    assert.deepEqual(copy(quarterFeature.save()), saved);
    assert.deepEqual(quarterFeature.modelHomeHeld(again), [{ street: LARGE, lot: 1138, room: 1, label: '1138 Alakol Estates', layout: 'alakol-large' }]);
  });

  it('its sign shows your name or not, by itself', () => {
    const engine = start(fakeEngine({ currants: 200000 }), { bonusUnlocked: 1 });
    run(engine, 1138, 'quarter_claim');
    assert.equal(verb(engine, 1138, 'quarter_sign').label, 'Hide my name on the sign');
    run(engine, 1138, 'quarter_sign');
    assert.equal(quarterFeature.save().model.showName, false);
    assert.equal(verb(engine, 1138, 'quarter_sign').label, 'Show my name on the sign');
    const saved = copy(quarterFeature.save());
    _resetQuarter();
    start(fakeEngine({}), saved);
    assert.equal(_quarterState().lots.get(1138).showName, false);
  });

  it('a purse one currant short buys nothing', () => {
    const engine = start(fakeEngine({ currants: 199999 }), { bonusUnlocked: 1 });
    assert.equal(verbs(engine, 1116)[0].enabled, false);
    run(engine, 1116, 'quarter_claim');
    assert.equal(engine.pc.currants, 199999);
    assert.deepEqual(quarterFeature.save(), { bonusUnlocked: 1 });
  });

  it('with no price on its street it is not for sale, never free', () => {
    const engine = fakeEngine({ currants: 500000 });
    engine.street = copy(street(LARGE));
    delete engine.street.quarter.price;
    start(engine, { bonusUnlocked: 1 });
    const [buy] = verbs(engine, 1116);
    assert.equal(buy.enabled, false);
    assert.match(buy.reason, /Nothing on this street is for sale/);
    run(engine, 1116, 'quarter_claim');
    assert.deepEqual(quarterFeature.save(), { bonusUnlocked: 1 });
  });

  it('needs an extra abode slot beyond your starter house; owning an estate still allows your 1st Quarter lot', () => {
    const engine = start(fakeEngine({ currants: 900000 }), { street: BLOCK, lot: 1105, paid: 4000 });
    const [buy] = verbs(engine, 1116);
    assert.equal(buy.enabled, false);
    assert.ok(buy.reason.startsWith(MODEL_TEXT.needSlot), buy.reason);
    run(engine, 1116, 'quarter_claim');
    assert.equal(engine.pc.currants, 900000);
    // With 1 extra slot: 1 estate fits (2 houses total), 2nd estate is refused, 1st Quarter lot still fits!
    _resetQuarter();
    const other = start(fakeEngine({ currants: 900000 }), { bonusUnlocked: 1 });
    run(other, 1116, 'quarter_claim');
    const second = verbs(other, 1138)[0];
    assert.ok(second.reason.startsWith(MODEL_TEXT.hasOther), second.reason);
    goTo(other, BLOCK);
    const lot = verbs(other, 1115)[0];
    assert.equal(lot.enabled, true, '1st Quarter lot places starter house alongside estate');
    // Starter house + 1 estate = 2 houses (1 extra slot used); apartment and treehouse stay free.
    assert.equal(quarterFeature.abodeSlots(other).counts.lot, 2);
    assert.equal(quarterFeature.abodeSlots(other).bonusUsed, 1);
    assert.equal(quarterFeature.abodeSlots(other).counts.apartment, 0);
  });

  it('sold: half back, that home packed on a copy first, by its own number', () => {
    const engine = start(fakeEngine({ currants: 200000, dialogue: true }), { bonusUnlocked: 1 });
    run(engine, 1116, 'quarter_claim');
    engine.log.asks.at(-1).onComplete();
    assert.deepEqual(packed.map((p) => [p.dryRun === true, p.room]), [[false, 1]], 'anything an old home left under its number is packed before it is bought');
    packed.length = 0;
    const sell = verb(engine, 1116, 'quarter_release');
    assert.deepEqual([sell.label, sell.danger, sell.tooltip], ['Sell this home', true, 'Sell it back for 100,000 currants, half of the 200,000 you paid.']);
    run(engine, 1116, 'quarter_release');
    const ask = engine.log.asks.at(-1);
    assert.equal(ask.danger, true);
    assert.match(ask.beats[0].text, /You lose, and it can't be undone/);
    assert.match(ask.beats[0].text, /<b>[^<]*100,000[^<]*200,000[^<]*<\/b>/, 'the half that is lost, in red');
    assert.equal(engine.pc.currants, 0);
    assert.equal(packed.length, 0);
    ask.onComplete();
    assert.equal(engine.pc.currants, 100000);
    assert.deepEqual(quarterFeature.save(), { bonusUnlocked: 1 });
    assert.deepEqual(packed.map((p) => [p.dryRun === true, p.room, p.street]), [[true, 1, LARGE], [false, 1, LARGE]]);
    assert.deepEqual(packed[1].keep, { street: LARGE, lot: 1116, settings: { showName: true } });
    assert.match(engine.log.toasts.join('\n'), /Its furniture is back in your Furniture tab/);
  });

  it('nothing is sold when one thing in it would be lost, or when this page can\'t pack it', () => {
    const engine = start(fakeEngine({ currants: 200000 }), { bonusUnlocked: 1 });
    run(engine, 1116, 'quarter_claim');
    const held = copy(quarterFeature.save());
    packAnswer = { ok: false, msg: 'Something would be lost.' };
    run(engine, 1116, 'quarter_release');
    assert.equal(engine.log.toasts.at(-1), 'Something would be lost.');
    assert.deepEqual(copy(quarterFeature.save()), held);
    assert.equal(engine.pc.currants, 0);
    const pack = homesFeature.homeModelGiveBack;
    homesFeature.homeModelGiveBack = undefined;
    try {
      run(engine, 1116, 'quarter_release');
      assert.match(engine.log.toasts.at(-1), /wasn't sold/);
      assert.deepEqual(copy(quarterFeature.save()), held);
    } finally {
      homesFeature.homeModelGiveBack = pack;
    }
  });

  it('two at once: each its own number, sign and sale; giving up one leaves the other byte for byte', () => {
    const engine = start(fakeEngine({ currants: 500000 }), { bonusUnlocked: 2 });
    run(engine, 1116, 'quarter_claim');
    goTo(engine, MEDIUM);
    run(engine, 2137, 'quarter_claim');
    assert.equal(engine.pc.currants, 180000);
    assert.deepEqual(quarterFeature.modelHomeHeld(engine).map((h) => [h.lot, h.room, h.layout]), [[1116, 1, 'alakol-large'], [2137, 2, 'alakol-medium']]);
    run(engine, 2137, 'quarter_sign');
    assert.equal(quarterFeature.save().model.showName, undefined, 'the first one\'s sign is as it was');
    assert.equal(quarterFeature.save().extra[0].showName, false);
    run(engine, 2137, 'quarter_model_enter');
    assert.deepEqual([entered.at(-1).room, entered.at(-1).layout], [2, 'alakol-medium']);
    // The Places window: a row each, with its own door.
    const rows = quarterFeature.abodePlaces(engine).filter((r) => r.kind === 'model');
    assert.deepEqual(rows.map((r) => [r.label, r.room, r.sprite]), [['1116 Alakol Estates', 1, 'door_asset_alakol_1'], ['2137 Alakol Estates', 2, 'door_asset_alakol_5']]);
    const kept = copy(quarterFeature.modelHomeHeld(engine)[1]);
    goTo(engine, LARGE);
    packed.length = 0;
    run(engine, 1116, 'quarter_release');
    assert.ok(packed.every((p) => p.room === 1));
    assert.deepEqual(copy(quarterFeature.modelHomeHeld(engine)), [kept]);
    goTo(engine, MEDIUM);
    assert.equal(_quarterState().lots.get(2137).showName, false);
    // Its number is free again, and the next home bought takes it, never the other's.
    goTo(engine, LARGE);
    engine.pc.currants = 200000;
    run(engine, 1184, 'quarter_claim');
    assert.deepEqual(quarterFeature.modelHomeHeld(engine).map((h) => [h.lot, h.room]).sort(), [[1184, 1], [2137, 2]]);
  });
});

describe('online', () => {
  function fakeClient() {
    const handlers = {};
    const add = (kind, fn) => { (handlers[kind] ||= []).push(fn); return () => {}; };
    return {
      sent: [], me: { id: 9 }, on: add, owed: (kind, fn) => add(`owed:${kind}`, fn),
      send(kind, p = {}) { this.sent.push({ t: kind, ...p }); return true; },
      emit(kind, msg) { for (const fn of handlers[kind] || []) fn(msg); },
    };
  }
  const saved = {};
  let site = {};
  let looks = [];
  before(() => {
    Object.assign(saved, { document: globalThis.document, fetch: globalThis.fetch });
    globalThis.document = { baseURI: 'https://example.test/play/online/' };
    globalThis.fetch = async (url, init = {}) => {
      if (init.method === 'POST') looks.push(JSON.parse(init.body));
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => copy(site) };
    };
  });
  after(() => {
    for (const k of ['document', 'fetch']) if (saved[k] === undefined) delete globalThis[k]; else globalThis[k] = saved[k];
  });
  const settle = () => new Promise((r) => setTimeout(r, 15));
  const mine = { street: LARGE, lot: 1116, paid: 200000, room: 1 };
  const answer = (lots, held = {}, bonusUnlocked = 1) => ({
    street: LARGE, lots, mine: held.model || null, held: { lot: null, apartment: null, ...held },
    holdings: Object.entries(held).map(([kind, h]) => ({ ...h, kind, showName: true })),
    slots: { bonusUnlocked, counts: { lot: 1 + (held.model ? 1 : 0), apartment: held.apartment ? 1 : 0, treehouse: held.treehouse ? 1 : 0 }, bonusUsed: held.model ? 1 : 0, bonusRemaining: Math.max(0, bonusUnlocked - (held.model ? 1 : 0)) },
    signKinds: ['lot', 'apartment', 'treehouse', 'model'], moves: true,
  });
  const front = (lot, id, name, room, more = {}) => ({ lot, owner: { id, name }, house: null, style: 'meadow', homeHouse: true, showName: true, room, ...more });
  async function online(first, opts = {}) {
    site = first;
    looks = [];
    const client = fakeClient();
    const engine = start(fakeEngine({ mode: 'multiplayer', client, ...opts }));
    await settle();
    return { client, engine };
  }

  it('the server is sent the lot and never a price; its answer moves the purse once', async () => {
    const { client, engine } = await online(answer([]), { currants: 250000 });
    run(engine, 1116, 'quarter_claim');
    assert.deepEqual(client.sent.at(-1), { t: 'quarter_claim', lot: 1116 });
    assert.equal(engine.pc.currants, 250000, 'nothing before the site\'s word');
    site = answer([front(1116, 9, 'Ur', 1)], { model: mine });
    const settled = { t: 'quarter_claimed', op: 'quarter-1', lot: 1116, status: 'settled', currants: 200000, room: 1 };
    client.emit('msg:quarter_claimed', settled);
    assert.equal(engine.pc.currants, 50000);
    client.emit('msg:quarter_claimed', settled);
    client.emit('owed:quarter_claimed', settled);
    assert.equal(engine.pc.currants, 50000, 'the same answer again moves nothing');
    await settle();
    assert.deepEqual(_quarterState().held.model, { ...mine, homeHouse: null });
    assert.deepEqual(quarterFeature.modelHomeHeld(engine).map((h) => h.room), [1]);
  });

  it('a give-up names its kind and its very address, packs that home once, and brings half', async () => {
    const { client, engine } = await online(answer([front(1116, 9, 'Ur', 1)], { model: mine }));
    run(engine, 1116, 'quarter_release');
    assert.deepEqual(client.sent.at(-1), { t: 'quarter_release', kind: 'model', street: LARGE, lot: 1116 });
    assert.deepEqual(packed.map((p) => [p.dryRun === true, p.room]), [[true, 1]], 'tried on a copy, nothing moved yet');
    site = answer([]);
    const gone = { t: 'quarter_released', op: 'quarter-2', lot: 1116, status: 'settled', currants: 100000, room: 1 };
    client.emit('msg:quarter_released', gone);
    assert.equal(engine.pc.currants, 100000);
    client.emit('msg:quarter_released', gone);
    assert.equal(engine.pc.currants, 100000);
    assert.deepEqual(packed.filter((p) => !p.dryRun).map((p) => p.room), [1], 'an answer heard again packs nothing: the number may be another home\'s by then');
    await settle();
    assert.deepEqual(quarterFeature.modelHomeHeld(engine), []);
  });

  it('refused by the site: its words, and nothing moved or packed', async () => {
    const { client, engine } = await online(answer([]), { currants: 250000 });
    run(engine, 1116, 'quarter_claim');
    client.emit('msg:quarter_claimed', { t: 'quarter_claimed', op: 'q3', lot: 1116, status: 'refused', why: 'taken', text: 'Someone else has just claimed that home.' });
    assert.equal(engine.log.toasts.at(-1), 'Someone else has just claimed that home.');
    assert.equal(engine.pc.currants, 250000);
    assert.deepEqual(packed.map((p) => p.room), [1], 'only what an old home left under the number asked for');
  });

  it('the first home sold on the street is heard by everyone there, though no list names it', async () => {
    const { client, engine } = await online(answer([]));
    site = answer([front(1116, 7, 'Ada', 1)]);
    client.emit('msg:quarter_lots', { t: 'quarter_lots', street: LARGE, lots: [{ lot: 1116, owner: { id: 7, name: 'Ada' } }] });
    await settle();
    assert.equal(_quarterState().lots.get(1116)?.owner.name, 'Ada');
  });

  it("someone else's: their door by that home's key, their name or none, and never a way into another home", async () => {
    const { engine } = await online(answer([front(1116, 12, 'Di', 2), front(1138, 7, 'Ada', 1), { ...front(1162, 2026111, '', 1), owner: { id: 2026111, hidden: true }, showName: false }, { ...front(1184, 30, 'Cy', 0), room: undefined }]));
    assert.deepEqual(verbs(engine, 1116).map((v) => [v.id, v.room]), [['quarter_model_in', 2]]);
    assert.deepEqual(verbs(engine, 1138).map((v) => [v.id, v.room]), [['quarter_model_knock', 1]]);
    assert.equal(at(engine, 1162).subtitle, 'Already owned');
    run(engine, 1116, 'quarter_model_in');
    assert.deepEqual(engine.log.visits.at(-1), [12, 'Di', { door: '1116 Alakol Estates', lot: 1116, roomNo: 2, layout: 'alakol-large' }]);
    run(engine, 1162, 'quarter_model_knock');
    assert.equal(engine.log.visits.at(-1)[1], '', 'a hidden owner is never named');
    // A home the site sent without its number is nobody's to walk into.
    assert.equal(verbs(engine, 1184)[0].enabled, false);
    const n = engine.log.visits.length;
    run(engine, 1184, 'quarter_model_knock');
    assert.equal(engine.log.visits.length, n);
  });

  it('its sign is changed at the site for that very home', async () => {
    const { engine } = await online(answer([front(1116, 9, 'Ur', 1)], { model: mine }));
    site = { showName: false };
    run(engine, 1116, 'quarter_sign');
    await settle();
    assert.deepEqual(looks.at(-1), { kind: 'model', street: LARGE, lot: 1116, showName: false });
  });

  it('what you hold is not known until the site says: null, never "none" (nothing is packed on a guess)', () => {
    const engine = fakeEngine({ mode: 'multiplayer', client: fakeClient(), at: BLOCK });
    quarterFeature.restore(undefined, engine);
    assert.equal(quarterFeature.modelHomeHeld(engine), null);
    _quarterAnswered('');
  });
});
